// Carrito de cotizacion: precios calculados por el servidor y asistente de IA sobre el catalogo.
const express = require('express');
const v = require('../validate');
const cot = require('../services/cotizaciones');
const asistente = require('../services/asistente');
const { limitar } = require('./_comun');

module.exports = (db) => {
  const r = express.Router();
  // Vista previa del carrito: solo ids y cantidades entran; precios, margen minimo y disponibilidad los calcula el servidor.
  r.post('/carrito/cotizar', limitar(60, 10 * 60e3), async (req, res) => {
    const tipo = req.body.tipo_cliente === undefined ? 'particular' : v.opcion(req.body.tipo_cliente, 'tipo_cliente', v.TIPOS);
    const pedidas = v.items(req.body.items);
    const ids = pedidas.map((x) => x.referencia_id);
    const existen = new Set((await db.all(`SELECT id FROM referencias WHERE id IN (${ids.map(() => '?').join(',')})`, ids)).map((x) => x.id));
    const validas = pedidas.filter((x) => existen.has(x.referencia_id));
    const calc = validas.length ? await cot.cotizarLineas(db, validas, tipo) : [];
    const lineas = calc.map((x) => ({ referencia_id: x.ref.id, codigo: x.ref.codigo, nombre: x.ref.nombre, marca: x.ref.marca, linea: x.ref.linea, anio: x.ref.anio,
      cantidad: x.cantidad, precio_unitario: x.precio_unitario, subtotal: x.subtotal, disponible: x.disponible }));
    res.json({ lineas, total: lineas.reduce((a, l) => a + l.subtotal, 0), todo_disponible: lineas.every((l) => l.disponible),
      no_encontradas: pedidas.filter((x) => !existen.has(x.referencia_id)).map((x) => x.referencia_id) });
  });
  r.post('/asistente/mensaje', limitar(20, 10 * 60e3), async (req, res) => {
    res.json(await asistente.responder(db, { mensaje: req.body.mensaje, historial: req.body.historial, carrito: Array.isArray(req.body.carrito) ? req.body.carrito.slice(0, 20) : [] }));
  });
  return r;
};
