// Inicio y cierre de sesion. Un solo login para todos los roles.
const express = require('express');
const bcrypt = require('bcryptjs');
const auth = require('../auth');
const v = require('../validate');
const { ErrorHttp, auditar } = require('../util');
const { limitar } = require('./_comun');

const HASH_FALSO = bcrypt.hashSync('no-existe', 10);

module.exports = (db) => {
  const r = express.Router();
  r.post('/auth/login', limitar(10, 15 * 60e3), async (req, res) => {
    const usuario = v.texto(req.body.usuario, 'usuario', 2, 40);
    const clave = v.texto(req.body.clave, 'clave', 1, 100);
    const u = await db.get('SELECT * FROM usuarios WHERE usuario = ?', [usuario]);
    const ok = bcrypt.compareSync(clave, u ? u.hash : HASH_FALSO) && !!u && u.activo !== 0;
    await auditar(db, usuario, ok ? 'login_ok' : 'login_fallido', 'sesion', null, { ip: req.ip });
    if (!ok) throw new ErrorHttp(401, 'Usuario o clave incorrectos');
    auth.poner(res, u);
    res.json({ usuario: u.usuario, nombre: u.nombre, rol: u.rol });
  });
  r.post('/auth/logout', (_req, res) => { auth.quitar(res); res.json({ ok: true }); });
  r.get('/auth/me', (req, res) => (req.sesion ? res.json(req.sesion) : res.status(401).json({ error: 'Inicie sesion' })));
  return r;
};
