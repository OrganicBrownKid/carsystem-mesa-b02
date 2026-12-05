// Anti-bot (C8). Pregunta simple en espanol; la respuesta correcta solo existe en el servidor (como HMAC),
// con TTL corto y un solo uso (se borra al primer intento, acierte o no).
const crypto = require('node:crypto');
const cfg = require('../config');

const norm = (s) => String(s ?? '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ');
const hmac = (id, resp) => crypto.createHmac('sha256', cfg.sessionSecret).update(`antibot|${id}|${norm(resp)}`).digest('hex');
const n = (a, b) => crypto.randomInt(a, b + 1);
const PALABRAS = ['carro', 'motor', 'llanta', 'freno', 'filtro', 'bujia', 'aceite', 'cambio', 'volante', 'chasis'];
const NUM = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve'];

function pregunta() {
  switch (n(0, 4)) {
    case 0: { const a = n(2, 9); const b = n(1, 9); return [`¿Cuánto es ${a} + ${b}?`, String(a + b)]; }
    case 1: { const a = n(10, 20); const b = n(1, 9); return [`¿Cuánto es ${a} - ${b}?`, String(a - b)]; }
    case 2: { const a = n(2, 5); const b = n(2, 5); return [`¿Cuánto es ${a} x ${b}?`, String(a * b)]; }
    case 3: { const w = PALABRAS[n(0, PALABRAS.length - 1)]; const i = n(1, 3); return [`Escriba la letra número ${i} de la palabra «${w}».`, w[i - 1]]; }
    default: { const d = n(0, 9); return [`Escriba con letras el número ${d}.`, NUM[d]]; }
  }
}

async function generar(db) {
  const [texto, respuesta] = pregunta();
  const id = crypto.randomBytes(18).toString('base64url');
  const ahora = Date.now();
  await db.run('DELETE FROM antibot WHERE expira_en < ?', [new Date(ahora).toISOString()]);
  await db.run('INSERT INTO antibot (id, respuesta_hash, expira_en) VALUES (?,?,?)', [id, hmac(id, respuesta), new Date(ahora + cfg.antibot.ttlSeg * 1000).toISOString()]);
  return { session_id: id, pregunta: texto };
}

async function verificar(db, id, respuesta) {
  if (typeof id !== 'string' || id.length < 10 || id.length > 64 || (typeof respuesta !== 'string' && typeof respuesta !== 'number')) return false;
  const fila = await db.get('SELECT * FROM antibot WHERE id = ?', [id]);
  if (!fila) return false;
  const borrado = await db.run('DELETE FROM antibot WHERE id = ?', [id]); // un solo uso, aun si la respuesta es mala
  if (borrado.cambios !== 1 || fila.expira_en < new Date().toISOString()) return false;
  const a = Buffer.from(hmac(id, respuesta)); const b = Buffer.from(fila.respuesta_hash);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
module.exports = { generar, verificar };
