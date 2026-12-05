// Inicio y cierre de sesion. Un solo login para todos los roles.
const express = require('express');
const bcrypt = require('bcryptjs');
const auth = require('../auth');
const v = require('../validate');
const { ErrorHttp, auditar } = require('../util');
const otp = require('../services/otp');
const { limitar } = require('./_comun');

const HASH_FALSO = bcrypt.hashSync('no-existe', 10);

module.exports = (db) => {
  const r = express.Router();
  // Paso 1: usuario + clave. Para el equipo con OTP activo no se crea sesion: se devuelve un reto y se envia el codigo.
  r.post('/auth/login', limitar(10, 15 * 60e3), limitar(8, 15 * 60e3, (req) => `u|${String(req.body.usuario).toLowerCase().slice(0, 40)}`), async (req, res) => {
    const usuario = v.texto(req.body.usuario, 'usuario', 2, 40);
    const clave = v.texto(req.body.clave, 'clave', 1, 100);
    const u = await db.get('SELECT * FROM usuarios WHERE usuario = ?', [usuario]);
    const ok = bcrypt.compareSync(clave, u ? u.hash : HASH_FALSO) && !!u && u.activo !== 0;
    await auditar(db, usuario, ok ? 'login_ok' : 'login_fallido', 'sesion', null, { ip: req.ip, ...(ok && otp.requiere(u) ? { paso: 'clave' } : {}) });
    if (!ok) throw new ErrorHttp(401, 'Usuario o clave incorrectos');
    if (otp.requiere(u)) {
      if (await otp.bloqueado(db, u.usuario)) throw new ErrorHttp(429, 'Cuenta bloqueada temporalmente por intentos fallidos');
      return res.json({ requiere_otp: true, ...(await otp.emitir(db, u)) });
    }
    auth.poner(res, u);
    res.json({ usuario: u.usuario, nombre: u.nombre, rol: u.rol });
  });
  // Paso 2: codigo de 6 digitos (TTL 60 s, un solo uso, 3 intentos).
  r.post('/auth/otp', limitar(20, 15 * 60e3), async (req, res) => {
    const usuario = await otp.verificar(db, req.body.reto, req.body.codigo);
    const u = await db.get('SELECT * FROM usuarios WHERE usuario = ?', [usuario]);
    if (!u || u.activo === 0) throw new ErrorHttp(401, 'Código incorrecto o vencido');
    await auditar(db, usuario, 'login_ok', 'sesion', null, { ip: req.ip, paso: 'otp' });
    auth.poner(res, u);
    res.json({ usuario: u.usuario, nombre: u.nombre, rol: u.rol });
  });
  r.post('/auth/logout', (_req, res) => { auth.quitar(res); res.json({ ok: true }); });
  r.get('/auth/me', (req, res) => (req.sesion ? res.json(req.sesion) : res.status(401).json({ error: 'Inicie sesion' })));
  return r;
};
