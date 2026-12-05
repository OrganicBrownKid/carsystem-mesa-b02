// Oferta de inauguración: la regla de tipo `oferta` vigente de reglas_precio (solo título y fecha, sin porcentajes internos).
const express = require('express');

module.exports = (db) => {
  const r = express.Router();
  r.get('/oferta', async (_req, res) => {
    const hoy = new Date().toISOString().slice(0, 10);
    const o = await db.get(`SELECT aplica_a, porcentaje, fecha_fin FROM reglas_precio WHERE tipo = 'oferta' AND activa = 1
      AND (fecha_inicio IS NULL OR fecha_inicio <= ?) AND (fecha_fin IS NULL OR fecha_fin >= ?) AND porcentaje < 0 ORDER BY porcentaje LIMIT 1`, [hoy, hoy]);
    if (!o) return res.status(404).json({ error: 'No hay oferta vigente' });
    const alcance = o.aplica_a === 'todas' ? 'en todo el catálogo' : `en ${o.aplica_a}`;
    res.json({ titulo: `Oferta de inauguración: ${Math.abs(Math.round(o.porcentaje * 10) / 10)} % de descuento ${alcance}`, hasta: o.fecha_fin });
  });
  return r;
};
