// Semilla de precios: parametros, costo de referencias y reglas de ejemplo (solo si estan vacias).
const path = require('node:path');
const fs = require('node:fs');
const { leerMapeado, MAPEO } = require('../services/cargaCsv');

module.exports = async (db) => {
  if (!(await db.get('SELECT 1 x FROM parametros LIMIT 1'))) {
    for (const [k, v] of Object.entries({ margen_minimo: 15, dias_vigencia: 3, plazo_seguimiento_min: 2880, umbral_roas: 3, costo_max_venta: 2000000 })) {
      await db.run('INSERT INTO parametros (clave, valor) VALUES (?,?)', [k, v]);
    }
  }
  // Costo, descripcion y foto: del CSV si trae esas columnas; si no, costo = 70 % del precio.
  const csv = path.join(__dirname, '..', '..', 'data', 'referencias.csv');
  const extra = new Map(fs.existsSync(csv) ? leerMapeado(csv, MAPEO.referencias).map((r) => [r.codigo, r]) : []);
  for (const r of await db.all('SELECT id, codigo, nombre, precio FROM referencias WHERE costo IS NULL')) {
    const e = extra.get(r.codigo) || {};
    const costo = Number(e.costo) > 0 ? Number(e.costo) : Math.round(r.precio * 0.7);
    await db.run('UPDATE referencias SET costo=?, descripcion=COALESCE(descripcion,?), foto=COALESCE(foto,?) WHERE id=?', [costo, e.descripcion || r.nombre, e.foto || null, r.id]);
  }
  if (!(await db.get('SELECT 1 x FROM reglas_precio LIMIT 1'))) {
    const regla = (tipo, aplica, pct, ini = null, fin = null) =>
      db.run('INSERT INTO reglas_precio (tipo,aplica_a,porcentaje,fecha_inicio,fecha_fin,activa) VALUES (?,?,?,?,?,1)', [tipo, aplica, pct, ini, fin]);
    await regla('tipo_cliente', 'taller_recurrente', 0);   // precio de lista para talleres
    await regla('tipo_cliente', 'taller_credito', 5);      // recargo por financiacion
    await regla('tipo_cliente', 'particular', 10);         // precio publico
    await regla('segmento', 'campeon', -5);
    await regla('segmento', 'en_riesgo', -3);
    await regla('oferta', 'todas', -10, '2026-01-01', '2026-01-31'); // oferta de inauguracion (de ejemplo)
  }
};
