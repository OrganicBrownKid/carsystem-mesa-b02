// Power BI: endpoint de SOLO LECTURA protegido con token.
const crypto = require('node:crypto');
const express = require('express');
const cfg = require('../config');
const tablero = require('../services/tablero');
const { ErrorHttp } = require('../util');

module.exports = (db) => {
  const r = express.Router();
  r.get('/reporte', async (req, res) => {
    if (!cfg.reportToken) throw new ErrorHttp(404, 'No disponible');
    const t = String(req.headers['x-report-token'] || req.query.token || '');
    const a = crypto.createHash('sha256').update(t).digest(); const b = crypto.createHash('sha256').update(cfg.reportToken).digest();
    if (!crypto.timingSafeEqual(a, b)) throw new ErrorHttp(401, 'Token invalido');
    res.json(await tablero.calcular(db));
  });
  return r;
};
