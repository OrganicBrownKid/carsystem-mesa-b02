// Rutas solo de gerencia: precios, existencias, campanas, auditoria y respaldo.
const path = require('node:path');
const fs = require('node:fs');
const express = require('express');
const v = require('../validate');
const { ErrorHttp, auditar, ahora } = require('../util');
const { gerencia, id } = require('./_comun');

module.exports = (db) => {
  const r = express.Router();
  r.put('/referencias/:id/precio', gerencia, async (req, res) => {
    const precio = v.numero(req.body.precio, 'precio', 1, 1e9);
    await require('../services/precio').cambiarPrecioCosto(db, req.sesion.usuario, id(req), { precio });
    res.json({ ok: true });
  });
  r.put('/referencias/:id/existencias', gerencia, async (req, res) => {
    const existencias = v.entero(req.body.existencias, 'existencias', 0, 1e6);
    const antes = await db.get('SELECT existencias FROM referencias WHERE id = ?', [id(req)]);
    if (!antes) throw new ErrorHttp(404, 'Referencia no encontrada');
    const motivo = v.texto(req.body.motivo, 'motivo', 3, 200);
    await db.tx(async (tx) => {
      await tx.run('UPDATE referencias SET existencias = ? WHERE id = ?', [existencias, id(req)]);
      await require('../services/precio').registrarMovimiento(tx, { referencia_id: id(req), tipo: 'ajuste', cantidad: existencias - antes.existencias, motivo, usuario: req.sesion.usuario });
    });
    await auditar(db, req.sesion.usuario, 'ajustar_existencias', 'referencia', id(req), { antes: antes.existencias, despues: existencias, motivo });
    res.json({ ok: true });
  });
  r.get('/campanas', gerencia, async (_req, res) => res.json(await db.all('SELECT * FROM campanas ORDER BY codigo')));
  r.put('/campanas/:codigo', gerencia, async (req, res) => {
    const codigo = v.texto(req.params.codigo, 'codigo', 3, 30).toUpperCase();
    if (!/^[A-Z0-9_-]+$/.test(codigo)) throw new ErrorHttp(400, 'codigo invalido');
    const nombre = v.texto(req.body.nombre, 'nombre', 2, 80); const costo = v.numero(req.body.costo, 'costo', 0, 1e12);
    await db.run('INSERT INTO campanas (codigo,nombre,costo) VALUES (?,?,?) ON CONFLICT(codigo) DO UPDATE SET nombre=excluded.nombre, costo=excluded.costo', [codigo, nombre, costo]);
    await auditar(db, req.sesion.usuario, 'guardar_campana', 'campana', codigo, { nombre, costo });
    res.json({ ok: true });
  });
  r.get('/auditoria', gerencia, async (_req, res) => res.json(await db.all('SELECT * FROM auditoria ORDER BY id DESC LIMIT 200')));
  r.post('/admin/respaldo', gerencia, async (req, res) => {
    if (db.dialecto === 'postgres') await db.respaldar(''); // responde 501: en Supabase el respaldo lo hace la plataforma
    const dir = path.join(__dirname, '..', '..', 'backups'); fs.mkdirSync(dir, { recursive: true });
    const archivo = path.join(dir, `carsystem-${ahora().replace(/[:.]/g, '-')}.db`);
    await db.respaldar(archivo);
    await auditar(db, req.sesion.usuario, 'respaldo', 'base', null, { archivo: path.basename(archivo) });
    res.json({ ok: true, archivo: path.basename(archivo) });
  });
  return r;
};
