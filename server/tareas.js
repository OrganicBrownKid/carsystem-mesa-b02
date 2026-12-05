// Tareas periodicas. En Vercel no hay temporizadores: tambien se disparan por POST /api/admin/tareas/ejecutar.
const seg = require('./services/seguimiento');
const campanas = require('./services/campanas');

async function ejecutar(db) {
  const enviados = []; const errores = [];
  for (const { id } of await seg.pendientes(db)) {
    try { const r = await seg.enviar(db, id, 'sistema'); enviados.push({ id, version: r.version }); }
    catch (e) { errores.push({ id, error: e.message }); }
  }
  let alertas = [];
  try { alertas = await campanas.evaluarRoas(db); } catch (e) { errores.push({ error: e.message }); }
  return { seguimientos_enviados: enviados.length, enviados, alertas_roas: alertas, errores };
}

function iniciar(db, cadaMs = 60e3) {
  if (process.env.VERCEL) return null;
  const t = setInterval(() => ejecutar(db).catch((e) => console.error('[tareas]', e.message)), cadaMs);
  t.unref();
  return t;
}
module.exports = { ejecutar, iniciar };
