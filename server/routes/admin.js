// Administracion (solo gerencia): usuarios, auditoria, respaldos, configuracion y tareas.
const path = require('node:path');
const fs = require('node:fs');
const express = require('express');
const bcrypt = require('bcryptjs');
const v = require('../validate');
const tareas = require('../tareas');
const { ErrorHttp, auditar, ahora } = require('../util');
const { gerencia, id } = require('./_comun');

const ROLES = ['asesor', 'gerencia'];
const DIR_RESPALDOS = path.join(__dirname, '..', '..', 'backups');
// Solo estas claves se pueden ver y editar. Las claves secretas viven en variables de entorno.
const CONFIG = {
  plazo_seguimiento_min: (x) => v.entero(x, 'plazo_seguimiento_min', 1, 525600),
  umbral_roas: (x) => v.numero(x, 'umbral_roas', 0, 1000),
  costo_max_venta: (x) => v.numero(x, 'costo_max_venta', 0, 1e12),
  correo_gerencia: (x) => v.email(x),
  meta_tiempo_respuesta: (x) => v.numero(x, 'meta_tiempo_respuesta', 0, 1e6),
  meta_respuestas_auto: (x) => v.numero(x, 'meta_respuestas_auto', 0, 100),
  meta_tasa_cierre: (x) => v.numero(x, 'meta_tasa_cierre', 0, 100),
  meta_recuperadas: (x) => v.numero(x, 'meta_recuperadas', 0, 1e6),
  meta_venta_cruzada: (x) => v.numero(x, 'meta_venta_cruzada', 0, 100),
  meta_conversion_segmento: (x) => v.numero(x, 'meta_conversion_segmento', 0, 100),
  meta_roas: (x) => v.numero(x, 'meta_roas', 0, 1000),
};
const publico = (u) => ({ id: u.id, usuario: u.usuario, nombre: u.nombre, rol: u.rol, activo: !!u.activo, creado_en: u.creado_en });

module.exports = (db) => {
  const r = express.Router();

  r.get('/admin/usuarios', gerencia, async (_req, res) => {
    res.json((await db.all('SELECT id,usuario,nombre,rol,activo,creado_en FROM usuarios ORDER BY id')).map(publico));
  });
  r.post('/admin/usuarios', gerencia, async (req, res) => {
    const usuario = v.texto(req.body.usuario, 'usuario', 3, 30).toLowerCase();
    if (!/^[a-z0-9._-]+$/.test(usuario)) throw new ErrorHttp(400, 'usuario invalido');
    const nombre = v.texto(req.body.nombre, 'nombre', 2, 80);
    const rol = v.opcion(req.body.rol, 'rol', ROLES);
    const clave = v.texto(req.body.clave, 'clave', 8, 100);
    if (await db.get('SELECT 1 x FROM usuarios WHERE usuario = ?', [usuario])) throw new ErrorHttp(409, 'El usuario ya existe');
    const { ultimoId } = await db.run('INSERT INTO usuarios (usuario,nombre,rol,hash,creado_en) VALUES (?,?,?,?,?)', [usuario, nombre, rol, bcrypt.hashSync(clave, 10), ahora()]);
    await auditar(db, req.sesion.usuario, 'crear_usuario', 'usuario', ultimoId, { antes: null, despues: { usuario, nombre, rol } });
    res.status(201).json({ ok: true, id: ultimoId });
  });
  r.put('/admin/usuarios/:id', gerencia, async (req, res) => {
    const u = await db.get('SELECT * FROM usuarios WHERE id = ?', [id(req)]);
    if (!u) throw new ErrorHttp(404, 'Usuario no encontrado');
    const antes = { rol: u.rol, activo: !!u.activo };
    const rol = req.body.rol === undefined ? u.rol : v.opcion(req.body.rol, 'rol', ROLES);
    const activo = req.body.activo === undefined ? !!u.activo : req.body.activo === true;
    if (req.body.activo !== undefined && typeof req.body.activo !== 'boolean') throw new ErrorHttp(400, 'activo debe ser true o false');
    if (u.usuario === req.sesion.usuario && (!activo || rol !== 'gerencia')) throw new ErrorHttp(409, 'No puede desactivarse ni quitarse su propio rol de gerencia');
    // Desactivar invalida el hash (prefijo '!'): el login falla sin tocar el codigo de sesion.
    const hash = activo ? u.hash.replace(/^!+/, '') : (u.hash.startsWith('!') ? u.hash : `!${u.hash}`);
    await db.run('UPDATE usuarios SET rol = ?, activo = ?, hash = ? WHERE id = ?', [rol, activo ? 1 : 0, hash, u.id]);
    await auditar(db, req.sesion.usuario, 'actualizar_usuario', 'usuario', u.id, { antes, despues: { rol, activo } });
    res.json({ ok: true });
  });

  r.get('/admin/auditoria', gerencia, async (req, res) => {
    const w = []; const p = [];
    if (req.query.usuario) { w.push('usuario = ?'); p.push(v.texto(String(req.query.usuario), 'usuario', 1, 60)); }
    if (req.query.desde) { w.push('fecha >= ?'); p.push(v.texto(String(req.query.desde), 'desde', 4, 30)); }
    if (req.query.hasta) { w.push('fecha <= ?'); p.push(`${v.texto(String(req.query.hasta), 'hasta', 4, 30)}${String(req.query.hasta).length <= 10 ? 'T23:59:59.999Z' : ''}`); }
    if (req.query.accion) { w.push('accion = ?'); p.push(v.texto(String(req.query.accion), 'accion', 1, 60)); }
    const filas = await db.all(`SELECT * FROM auditoria ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY id DESC LIMIT 500`, p);
    res.json(filas.map((f) => {
      let d = null; try { d = f.detalle ? JSON.parse(f.detalle) : null; } catch { d = f.detalle; }
      return { ...f, detalle: d, antes: d && typeof d === 'object' ? d.antes ?? null : null, despues: d && typeof d === 'object' ? d.despues ?? null : null };
    }));
  });

  r.get('/admin/respaldos', gerencia, (_req, res) => {
    if (!fs.existsSync(DIR_RESPALDOS)) return res.json([]);
    res.json(fs.readdirSync(DIR_RESPALDOS).filter((f) => f.endsWith('.db')).sort().reverse()
      .map((f) => ({ archivo: f, bytes: fs.statSync(path.join(DIR_RESPALDOS, f)).size })));
  });
  r.get('/admin/respaldos/:archivo', gerencia, async (req, res) => {
    const f = String(req.params.archivo);
    if (!/^[\w.-]+\.db$/.test(f) || f.includes('..')) throw new ErrorHttp(400, 'Archivo invalido');
    const ruta = path.join(DIR_RESPALDOS, f);
    if (!fs.existsSync(ruta)) throw new ErrorHttp(404, 'Respaldo no encontrado');
    await auditar(db, req.sesion.usuario, 'descargar_respaldo', 'base', null, { archivo: f });
    res.download(ruta, f);
  });

  r.get('/admin/configuracion', gerencia, async (_req, res) => {
    const filas = await db.all('SELECT clave, valor FROM configuracion');
    res.json(Object.fromEntries(filas.filter((f) => f.clave in CONFIG).map((f) => [f.clave, f.valor])));
  });
  r.put('/admin/configuracion', gerencia, async (req, res) => {
    const cambios = Object.entries(req.body || {});
    if (!cambios.length) throw new ErrorHttp(400, 'Nada que guardar');
    for (const [k] of cambios) if (!(k in CONFIG)) throw new ErrorHttp(400, `Clave no editable: ${k}`);
    const validos = cambios.map(([k, x]) => [k, String(CONFIG[k](x))]);
    for (const [k, nuevo] of validos) {
      const a = await db.get('SELECT valor FROM configuracion WHERE clave = ?', [k]);
      await db.run('INSERT INTO configuracion (clave,valor,actualizado_en) VALUES (?,?,?) ON CONFLICT(clave) DO UPDATE SET valor=excluded.valor, actualizado_en=excluded.actualizado_en', [k, nuevo, ahora()]);
      await auditar(db, req.sesion.usuario, 'cambiar_configuracion', 'configuracion', k, { antes: a ? a.valor : null, despues: nuevo });
    }
    res.json({ ok: true });
  });

  r.post('/admin/tareas/ejecutar', gerencia, async (req, res) => {
    const out = await tareas.ejecutar(db);
    await auditar(db, req.sesion.usuario, 'ejecutar_tareas', 'tareas', null, { enviados: out.seguimientos_enviados });
    res.json(out);
  });
  return r;
};
