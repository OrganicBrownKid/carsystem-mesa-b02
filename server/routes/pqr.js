// PQR: formulario público y bandeja del equipo.
const express = require('express');
const ai = require('../ai');
const pqr = require('../services/pqr');
const { limitar, asesor, id } = require('./_comun');

module.exports = (db) => {
  ai.usarDb(db);
  const r = express.Router();
  r.post('/pqr', limitar(8, 10 * 60e3), async (req, res) => res.status(201).json(await pqr.crear(db, req.body, req.ip)));
  r.get('/pqr', asesor, async (req, res) => res.json(await pqr.listar(db, req.query.estado || 'pendiente')));
  r.get('/pqr/:id', asesor, async (req, res) => res.json(await pqr.obtener(db, id(req))));
  r.post('/pqr/:id/responder', asesor, async (req, res) => res.json(await pqr.responder(db, id(req), req.sesion.usuario, req.body.mensaje)));
  return r;
};
