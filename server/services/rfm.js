// Cartera RFM (solo gerencia): recencia, frecuencia y valor por correo de cliente, sobre cotizaciones ganadas.
const REGLAS = {
  campeon: 'Compro en los ultimos 30 dias y tiene 3 o mas compras: priorizar con trato directo y precios de lista.',
  leal: '2 o mas compras recientes: ofrecer venta cruzada y recordatorio al vencer la cotizacion.',
  nuevo: 'Una sola compra reciente: confirmar satisfaccion y sugerir una segunda referencia.',
  en_riesgo: '2 o mas compras pero sin comprar hace mas de 90 dias: contactar un asesor.',
  dormido: 'Una compra hace mas de 90 dias: campana de reactivacion.',
  ocasional: 'Otros casos: seguimiento estandar.',
};
function segmento(r, f) {
  if (r <= 30 && f >= 3) return 'campeon';
  if (r <= 90 && f >= 2) return 'leal';
  if (r <= 30) return 'nuevo';
  if (r > 90 && f >= 2) return 'en_riesgo';
  if (r > 90) return 'dormido';
  return 'ocasional';
}
async function calcular(db) {
  const filas = await db.all(`SELECT LOWER(email) email, MAX(nombre) nombre, MAX(COALESCE(cerrada_en, creada_en)) ultima, COUNT(*) frecuencia, SUM(total) valor
    FROM cotizaciones WHERE cierre_resultado = 'ganada' GROUP BY LOWER(email)`);
  const clientes = filas.map((x) => {
    const recencia = Math.max(0, Math.floor((Date.now() - new Date(x.ultima)) / 864e5));
    return { email: x.email, nombre: x.nombre, recencia_dias: recencia, frecuencia: x.frecuencia, valor: x.valor, segmento: segmento(recencia, x.frecuencia) };
  }).sort((a, b) => b.valor - a.valor);
  const segmentos = Object.keys(REGLAS).map((s) => {
    const xs = clientes.filter((c) => c.segmento === s);
    return { segmento: s, clientes: xs.length, valor: xs.reduce((a, c) => a + c.valor, 0), regla: REGLAS[s] };
  });
  return { clientes, segmentos };
}
module.exports = { calcular, segmento, REGLAS };
