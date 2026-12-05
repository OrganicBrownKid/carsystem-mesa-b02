// Rutas publicas (visitante): catalogo, solicitud de cotizacion, estado y baja.
const express = require('express');
const v = require('../validate');
const cot = require('../services/cotizaciones');
const { limitar } = require('./_comun');

module.exports = (db) => {
  const r = express.Router();
  r.get('/catalogo/filtros', async (_req, res) => res.json(await cot.filtros(db)));
  r.get('/catalogo', async (req, res) => res.json(await cot.catalogo(db, req.query)));
  r.post('/solicitudes', limitar(15, 10 * 60e3), async (req, res) => {
    res.status(201).json(await cot.crear(db, v.solicitud(req.body)));
  });
  r.get('/solicitudes/:codigo', async (req, res) => {
    res.json(await cot.estadoPublico(db, v.texto(req.params.codigo, 'codigo', 3, 20)));
  });
  r.post('/baja', limitar(15, 10 * 60e3), async (req, res) => {
    const t = req.body.token;
    res.json(await cot.baja(db, t ? { token: v.texto(t, 'token', 10, 200) } : { codigo: v.texto(req.body.codigo, 'codigo', 3, 20) }));
  });
  return r;
};
