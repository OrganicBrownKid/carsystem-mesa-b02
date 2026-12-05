// Ficha pública de una referencia (sin existencias exactas).
const express = require('express');

module.exports = (db) => {
  const r = express.Router();
  r.get('/catalogo/:id', async (req, res, next) => {
    if (!/^\d+$/.test(req.params.id)) return next(); // no tapa /catalogo/filtros
    const x = await db.get('SELECT id,codigo,marca,linea,anio,nombre,precio,descripcion,foto,existencias FROM referencias WHERE id = ?', [Number(req.params.id)]);
    if (!x) return res.status(404).json({ error: 'Referencia no encontrada' });
    const { existencias, ...ficha } = x;
    res.json({ ...ficha, disponible: existencias > 0, existencias_bajas: existencias > 0 && existencias <= 3 });
  });
  return r;
};
