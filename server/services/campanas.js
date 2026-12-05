// Campanas: resumen con ROAS, costo por venta, escenario con 20 % menos de inversion y alerta por correo.
const cfg = require('../config');
const mail = require('../mail');
const seg = require('./seguimiento');
const { ahora } = require('../util');

const r1 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 100) / 100);

async function resumen(db) {
  const umbralGlobal = Number(await seg.config(db, 'umbral_roas', 2));
  const costoMaxGlobal = Number(await seg.config(db, 'costo_max_venta', 0)) || null;
  const camps = await db.all('SELECT * FROM campanas ORDER BY codigo');
  const ventas = await db.all("SELECT campana, COUNT(*) n, SUM(total) ingresos FROM cotizaciones WHERE cierre_resultado='ganada' AND campana IS NOT NULL GROUP BY campana");
  const cots = await db.all('SELECT campana, COUNT(*) n FROM cotizaciones WHERE campana IS NOT NULL GROUP BY campana');
  return camps.map((k) => {
    const v = ventas.find((x) => x.campana === k.codigo) || { n: 0, ingresos: 0 };
    const inversion = k.costo; const umbral = k.umbral_roas ?? umbralGlobal; const maxVenta = k.costo_max_venta ?? costoMaxGlobal;
    const roas = inversion > 0 ? r1(v.ingresos / inversion) : null;
    const costoVenta = v.n ? r1(inversion / v.n) : null;
    const inv20 = inversion * 0.8;
    return {
      codigo: k.codigo, nombre: k.nombre, canal: k.canal, inversion, cotizaciones: (cots.find((x) => x.campana === k.codigo) || { n: 0 }).n,
      ventas: v.n, ingresos: v.ingresos || 0, roas, umbral_roas: umbral, bajo_umbral: roas != null && roas < umbral,
      costo_por_venta: costoVenta, costo_max_venta: maxVenta, supera_costo_max: maxVenta && costoVenta != null ? costoVenta > maxVenta : null,
      // Escenario: 20 % menos de inversion manteniendo las mismas ventas atribuidas.
      escenario_menos_20: { inversion: inv20, roas: inv20 > 0 ? r1(v.ingresos / inv20) : null, costo_por_venta: v.n ? r1(inv20 / v.n) : null },
    };
  });
}

// Envia alerta a gerencia (maximo una cada 24 h por campana) cuando el ROAS cae bajo el umbral.
async function evaluarRoas(db) {
  const enviadas = [];
  for (const c of (await resumen(db)).filter((x) => x.bajo_umbral)) {
    const k = await db.get('SELECT ultima_alerta_en FROM campanas WHERE codigo = ?', [c.codigo]);
    if (k.ultima_alerta_en && Date.now() - new Date(k.ultima_alerta_en) < 864e5) continue;
    const para = (await seg.config(db, 'correo_gerencia', '')) || process.env.GERENCIA_EMAIL || cfg.mail.user || 'gerencia@carsystem.local';
    await db.run('UPDATE campanas SET ultima_alerta_en = ? WHERE codigo = ?', [ahora(), c.codigo]);
    await db.run('INSERT INTO alertas_roas (campana, roas, umbral, creada_en) VALUES (?,?,?,?)', [c.codigo, c.roas, c.umbral_roas, ahora()]);
    await mail.enviar(db, { para, asunto: `Alerta de ROAS: campana ${c.codigo}`,
      cuerpo: `El ROAS de la campana ${c.codigo} (${c.nombre}) es ${c.roas}, por debajo del umbral ${c.umbral_roas}.\nInversion: $${Math.round(c.inversion).toLocaleString('es-CO')}. Ventas atribuidas: ${c.ventas}.\n\nCarsystem` });
    enviadas.push({ campana: c.codigo, roas: c.roas, umbral: c.umbral_roas });
  }
  return enviadas;
}
module.exports = { resumen, evaluarRoas };
