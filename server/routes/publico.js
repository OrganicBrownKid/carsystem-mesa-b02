// Rutas publicas (visitante): catalogo, solicitud de cotizacion, estado y baja.
const express = require('express');
const v = require('../validate');
const cot = require('../services/cotizaciones');
const cuentas = require('../services/cuentas');
const disp = require('../services/dispositivo');
const { limitar } = require('./_comun');

module.exports = (db) => {
  const r = express.Router();
  r.get('/catalogo/filtros', async (_req, res) => res.json(await cot.filtros(db)));
  r.get('/catalogo', async (req, res) => res.json(await cot.catalogo(db, req.query)));
  r.post('/solicitudes', limitar(15, 10 * 60e3), async (req, res) => {
    const datos = v.solicitud(req.body);
    const out = await cot.crear(db, datos);
    // Autorizaciones SEPARADAS (datos y seguimiento) y vínculo con el cliente. Un fallo aquí no tumba la cotización ya creada.
    try { await cuentas.registrarSolicitud(db, out.codigo, datos, req.ip); } catch (e) { console.error('[consentimientos]', e); }
    disp.recordar(req, res, out.codigo); // cookie cs_cot solo con cs_cookies=todas
    res.status(201).json(out);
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
