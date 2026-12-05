// Cotizaciones de este dispositivo (visitante sin sesion): cookie firmada cs_cot, solo con consentimiento. Contrato: docs/api.md.
const express = require('express');
const v = require('../validate');
const disp = require('../services/dispositivo');
const { limitar } = require('./_comun');
const { auditar } = require('../util');

module.exports = (db) => {
  const r = express.Router();
  r.get('/mis-cotizaciones-dispositivo', limitar(60, 10 * 60e3), async (req, res) => res.json(await disp.listar(db, req, res)));
  r.get('/mis-cotizaciones-dispositivo/:codigo', limitar(60, 10 * 60e3), async (req, res) => {
    res.json(await disp.detalle(db, req, res, v.texto(req.params.codigo, 'codigo', 3, 20)));
  });
  // «Olvidar este dispositivo»: borra la cookie. No toca las cotizaciones (siguen consultables por codigo y por correo).
  r.delete('/mis-cotizaciones-dispositivo', limitar(20, 10 * 60e3), async (req, res) => {
    const n = disp.codigos(req).length;
    disp.quitar(res);
    await auditar(db, 'visitante', 'olvidar_dispositivo', 'cookie', null, { codigos: n });
    res.json({ ok: true });
  });
  return r;
};
