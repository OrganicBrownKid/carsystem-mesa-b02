// Power BI: endpoint de SOLO LECTURA protegido con token.
const crypto = require('node:crypto');
const express = require('express');
const cfg = require('../config');
const tablero = require('../services/tablero');
const { ErrorHttp } = require('../util');
const { limitar } = require('./_comun');

module.exports = (db) => {
  const r = express.Router();
  r.get('/reporte', limitar(30, 10 * 60e3), async (req, res) => {
    if (!cfg.reportToken) throw new ErrorHttp(404, 'No disponible');
    // Solo por cabecera: un token en la URL queda en registros e historiales.
    const t = String(req.headers['x-report-token'] || '');
    const a = crypto.createHash('sha256').update(t).digest(); const b = crypto.createHash('sha256').update(cfg.reportToken).digest();
    if (!crypto.timingSafeEqual(a, b)) throw new ErrorHttp(401, 'Token invalido');
    const base = await tablero.calcular(db);
    const cots = await db.all(`SELECT c.id, c.codigo, c.estado, c.canal, c.campana, c.tipo_cliente segmento, c.cantidad, c.total, c.respuesta_auto,
      c.creada_en, c.respondida_en, c.cerrada_en, c.cierre_resultado, c.cierre_motivo, c.venta_cruzada, r.codigo referencia
      FROM cotizaciones c JOIN referencias r ON r.id = c.referencia_id ORDER BY c.id`);
    const segs = await db.all('SELECT cotizacion_id, version FROM seguimientos ORDER BY id');
    res.json({
      ...base,
      cotizaciones: cots.map(({ id, ...c }) => {
        const s = segs.filter((x) => x.cotizacion_id === id);
        return { ...c, tiempo_respuesta_min: tablero.minutos(c), recordatorios: s.length, version_ab: s.length ? s[0].version : null, recuperada: c.cierre_resultado === 'ganada' && s.length > 0 };
      }),
      campanas: await db.all('SELECT codigo, nombre, canal, costo inversion, umbral_roas, costo_max_venta FROM campanas ORDER BY codigo'),
      inventario_detalle: await db.all('SELECT codigo, nombre, marca, linea, anio, precio, existencias, punto_reorden FROM referencias ORDER BY codigo'),
    });
  });
  return r;
};
