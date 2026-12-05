// Rutas del equipo (asesor y gerencia): bandeja, cotizaciones, cierre, seguimiento, tablero e inventario (consulta).
const express = require('express');
const cfg = require('../config');
const v = require('../validate');
const cot = require('../services/cotizaciones');
const tablero = require('../services/tablero');
const { asesor, id } = require('./_comun');

module.exports = (db) => {
  const r = express.Router();
  r.get('/cotizaciones', asesor, async (req, res) => {
    const estados = ['abiertas', 'pendiente_asesor', 'respondida_auto', 'respondida_asesor', 'cerrada'];
    res.json(await cot.listar(db, req.query.estado ? v.opcion(req.query.estado, 'estado', estados) : 'abiertas'));
  });
  r.post('/cotizaciones/:id/responder', asesor, async (req, res) => {
    res.json(await cot.responder(db, id(req), req.sesion.usuario, v.texto(req.body.mensaje, 'mensaje', 20, 1500)));
  });
  r.post('/cotizaciones/:id/cerrar', asesor, async (req, res) => {
    res.json(await cot.cerrar(db, id(req), req.sesion.usuario, v.opcion(req.body.resultado, 'resultado', ['ganada', 'perdida']), v.motivoCierre(req.body.motivo), req.body.venta_cruzada === true || req.body.venta_cruzada === 1));
  });
  r.post('/cotizaciones/:id/seguimiento', asesor, async (req, res) => {
    res.json(await cot.seguimiento(db, id(req), req.sesion.usuario));
  });
  r.get('/tablero', asesor, async (_req, res) => res.json(await tablero.calcular(db)));
  r.get('/inventario', asesor, async (_req, res) => {
    res.json(await db.all('SELECT * FROM referencias ORDER BY marca, linea, anio, nombre'));
  });
  r.get('/motivos', asesor, (_req, res) => res.json(cfg.motivosCierre));
  return r;
};
