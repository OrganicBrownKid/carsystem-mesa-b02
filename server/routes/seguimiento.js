// Gerencia: cartera RFM y parametros de campanas (canal, umbral de ROAS, costo maximo por venta).
const express = require('express');
const v = require('../validate');
const rfm = require('../services/rfm');
const campanas = require('../services/campanas');
const { ErrorHttp, auditar } = require('../util');
const { gerencia } = require('./_comun');

module.exports = (db) => {
  const r = express.Router();
  r.get('/rfm', gerencia, async (_req, res) => res.json(await rfm.calcular(db)));
  r.get('/campanas/resumen', gerencia, async (_req, res) => {
    await campanas.evaluarRoas(db);
    res.json(await campanas.resumen(db));
  });
  r.put('/campanas/:codigo/parametros', gerencia, async (req, res) => {
    const codigo = v.texto(req.params.codigo, 'codigo', 3, 30).toUpperCase();
    const a = await db.get('SELECT canal, umbral_roas, costo_max_venta FROM campanas WHERE codigo = ?', [codigo]);
    if (!a) throw new ErrorHttp(404, 'Campana no encontrada');
    const canal = req.body.canal == null ? a.canal : v.opcion(req.body.canal, 'canal', v.CANALES);
    const umbral = req.body.umbral_roas == null ? a.umbral_roas : v.numero(req.body.umbral_roas, 'umbral_roas', 0, 1000);
    const max = req.body.costo_max_venta == null ? a.costo_max_venta : v.numero(req.body.costo_max_venta, 'costo_max_venta', 0, 1e12);
    await db.run('UPDATE campanas SET canal=?, umbral_roas=?, costo_max_venta=? WHERE codigo=?', [canal, umbral, max, codigo]);
    await auditar(db, req.sesion.usuario, 'parametros_campana', 'campana', codigo, { antes: a, despues: { canal, umbral_roas: umbral, costo_max_venta: max } });
    res.json({ ok: true });
  });
  return r;
};
