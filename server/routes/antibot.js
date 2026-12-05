// GET /api/antibot -> { session_id, pregunta }. La respuesta correcta nunca sale del servidor.
const express = require('express');
const antibot = require('../services/antibot');
const { limitar } = require('./_comun');

module.exports = (db) => {
  const r = express.Router();
  r.get('/antibot', limitar(40, 10 * 60e3), async (_req, res) => res.json(await antibot.generar(db)));
  return r;
};
