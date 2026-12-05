// Precios, reglas y parametros: solo gerencia. La IA nunca interviene en el precio.
const express = require('express');
const v = require('../validate');
const precio = require('../services/precio');
const { ErrorHttp, auditar } = require('../util');
const { gerencia, id } = require('./_comun');

const TIPOS_REGLA = ['tipo_cliente', 'segmento', 'oferta'];
const fechaOpc = (x, c) => {
  if (x == null || x === '') return null;
  if (typeof x !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x) || Number.isNaN(Date.parse(x))) throw new ErrorHttp(400, `${c} debe ser una fecha AAAA-MM-DD`);
  return x;
};
function regla(b = {}) {
  const r = {
    tipo: v.opcion(b.tipo, 'tipo', TIPOS_REGLA), aplica_a: v.texto(b.aplica_a, 'aplica_a', 1, 60),
    porcentaje: v.numero(b.porcentaje, 'porcentaje', -99.9, 500), fecha_inicio: fechaOpc(b.fecha_inicio, 'fecha_inicio'),
    fecha_fin: fechaOpc(b.fecha_fin, 'fecha_fin'), activa: b.activa === false || b.activa === 0 ? 0 : 1,
  };
  if (r.fecha_inicio && r.fecha_fin && r.fecha_fin < r.fecha_inicio) throw new ErrorHttp(400, 'fecha_fin no puede ser anterior a fecha_inicio');
  return r;
}

module.exports = (db) => {
  const r = express.Router();
  r.get('/reglas-precio', gerencia, async (_req, res) => res.json(await db.all('SELECT * FROM reglas_precio ORDER BY tipo, id')));
  r.post('/reglas-precio', gerencia, async (req, res) => {
    const x = regla(req.body);
    const { ultimoId } = await db.run('INSERT INTO reglas_precio (tipo,aplica_a,porcentaje,fecha_inicio,fecha_fin,activa) VALUES (?,?,?,?,?,?)', Object.values(x));
    await auditar(db, req.sesion.usuario, 'crear_regla_precio', 'regla_precio', ultimoId, x);
    res.status(201).json({ ok: true, id: ultimoId });
  });
  r.put('/reglas-precio/:id', gerencia, async (req, res) => {
    const antes = await db.get('SELECT * FROM reglas_precio WHERE id = ?', [id(req)]);
    if (!antes) throw new ErrorHttp(404, 'Regla no encontrada');
    const x = regla(req.body);
    await db.run('UPDATE reglas_precio SET tipo=?, aplica_a=?, porcentaje=?, fecha_inicio=?, fecha_fin=?, activa=? WHERE id=?', [...Object.values(x), id(req)]);
    await auditar(db, req.sesion.usuario, 'cambiar_regla_precio', 'regla_precio', id(req), { antes, despues: x });
    res.json({ ok: true });
  });
  r.get('/parametros', gerencia, async (_req, res) => res.json(await precio.parametros(db)));
  r.put('/parametros', gerencia, async (req, res) => {
    const antes = await precio.parametros(db); const cambios = {};
    for (const k of Object.keys(precio.PARAM_DEF)) {
      if (req.body[k] === undefined) continue;
      cambios[k] = v.numero(req.body[k], k, 0, k === 'margen_minimo' ? 95 : 1e12);
    }
    if (!Object.keys(cambios).length) throw new ErrorHttp(400, 'No hay parámetros para actualizar');
    await db.tx(async (tx) => {
      for (const [k, val] of Object.entries(cambios)) await tx.run('INSERT INTO parametros (clave,valor) VALUES (?,?) ON CONFLICT(clave) DO UPDATE SET valor=excluded.valor', [k, val]);
    });
    await auditar(db, req.sesion.usuario, 'cambiar_parametros', 'parametros', null, { antes, cambios });
    res.json({ ok: true, parametros: await precio.parametros(db) });
  });
  // Precio y costo por referencia; el error explica el margen mínimo.
  r.put('/referencias/:id/precio', gerencia, async (req, res) => {
    res.json(await precio.cambiarPrecioCosto(db, req.sesion.usuario, id(req), { precio: v.numero(req.body.precio, 'precio', 1, 1e9) }));
  });
  r.put('/referencias/:id/costo', gerencia, async (req, res) => {
    res.json(await precio.cambiarPrecioCosto(db, req.sesion.usuario, id(req), { costo: v.numero(req.body.costo, 'costo', 1, 1e9) }));
  });
  r.get('/precio/simular', gerencia, async (req, res) => {
    const tipo = req.query.tipo_cliente ? v.opcion(req.query.tipo_cliente, 'tipo_cliente', v.TIPOS || ['taller_recurrente', 'taller_credito', 'particular']) : undefined;
    const segmento = req.query.segmento ? v.texto(String(req.query.segmento), 'segmento', 1, 40) : undefined;
    const fecha = req.query.fecha ? fechaOpc(String(req.query.fecha), 'fecha') : undefined;
    res.json(await precio.calcularPrecio(db, { referencia: v.entero(req.query.referencia_id, 'referencia_id', 1, 1e9), tipo_cliente: tipo, segmento, fecha }));
  });
  return r;
};
