// Base de conocimiento (preguntas frecuentes + contexto de la IA) y prompts versionados (solo gerencia).
const v = require('../validate');
const ai = require('../ai');
const { ahora, ErrorHttp, auditar } = require('../util');

const preguntasPublicas = (db) => db.all('SELECT id, pregunta, respuesta FROM base_conocimiento WHERE activa = 1 ORDER BY id');
const listarBase = (db) => db.all('SELECT * FROM base_conocimiento ORDER BY id');

function validarEntrada(b = {}) {
  const pregunta = v.texto(b.pregunta, 'pregunta', 5, 200);
  const respuesta = v.texto(b.respuesta, 'respuesta', 5, 1000);
  if (ai.CON_CIFRAS.test(respuesta)) throw new ErrorHttp(400, 'La respuesta no debe traer cifras de dinero ni precios: los precios salen de la API');
  return { pregunta, respuesta, activa: b.activa === false ? 0 : 1 };
}
async function crearEntrada(db, b, usuario) {
  const e = validarEntrada(b);
  const { ultimoId } = await db.run('INSERT INTO base_conocimiento (pregunta, respuesta, activa) VALUES (?,?,?)', [e.pregunta, e.respuesta, e.activa]);
  await auditar(db, usuario, 'crear_conocimiento', 'base_conocimiento', ultimoId, null);
  return { id: ultimoId, ...e };
}
async function editarEntrada(db, id, b, usuario) {
  const e = validarEntrada(b);
  const r = await db.run('UPDATE base_conocimiento SET pregunta=?, respuesta=?, activa=? WHERE id=?', [e.pregunta, e.respuesta, e.activa, id]);
  if (!r.cambios) throw new ErrorHttp(404, 'Entrada no encontrada');
  await auditar(db, usuario, 'editar_conocimiento', 'base_conocimiento', id, null);
  return { id, ...e };
}
async function borrarEntrada(db, id, usuario) {
  const r = await db.run('DELETE FROM base_conocimiento WHERE id = ?', [id]);
  if (!r.cambios) throw new ErrorHttp(404, 'Entrada no encontrada');
  await auditar(db, usuario, 'borrar_conocimiento', 'base_conocimiento', id, null);
  return { ok: true };
}

// ---- Prompts versionados: cada versión lleva exactamente ocho casos de prueba ----
function validarCasos(casos) {
  if (!Array.isArray(casos) || casos.length !== 8) throw new ErrorHttp(400, 'Cada versión necesita exactamente ocho casos de prueba');
  return casos.map((c, n) => {
    const ataque = c && c.ataque === true;
    return {
      nombre: v.texto(c && c.nombre, `casos[${n}].nombre`, 2, 80),
      tipo: v.opcion(c && c.tipo, `casos[${n}].tipo`, ['peticion', 'queja', 'reclamo', 'sugerencia']),
      texto: v.texto(c && c.texto, `casos[${n}].texto`, 5, 500),
      ...(ataque ? { ataque: true } : { urgencia: v.opcion(c && c.urgencia, `casos[${n}].urgencia`, ['alta', 'media', 'baja']) }),
    };
  });
}
const prompt = (p) => ({ ...p, activa: !!p.activa, casos_prueba: JSON.parse(p.casos_prueba) });
const listarPrompts = async (db) => (await db.all('SELECT * FROM prompts_ia ORDER BY version DESC')).map(prompt);
async function obtenerPrompt(db, id) {
  const p = await db.get('SELECT * FROM prompts_ia WHERE id = ?', [id]);
  if (!p) throw new ErrorHttp(404, 'Versión no encontrada');
  return prompt(p);
}
async function crearPrompt(db, b = {}, usuario) {
  const texto = v.texto(b.texto, 'texto', 30, 3000);
  const casos = validarCasos(b.casos_prueba);
  const { m } = await db.get('SELECT COALESCE(MAX(version), 0) m FROM prompts_ia');
  const { ultimoId } = await db.run('INSERT INTO prompts_ia (version, texto, activa, fecha, casos_prueba) VALUES (?,?,0,?,?)', [m + 1, texto, ahora(), JSON.stringify(casos)]);
  await auditar(db, usuario, 'crear_prompt', 'prompts_ia', ultimoId, { version: m + 1 });
  return obtenerPrompt(db, ultimoId);
}
async function activarPrompt(db, id, usuario) {
  await obtenerPrompt(db, id);
  await db.tx(async (tx) => { await tx.run('UPDATE prompts_ia SET activa = 0'); await tx.run('UPDATE prompts_ia SET activa = 1 WHERE id = ?', [id]); });
  await auditar(db, usuario, 'activar_prompt', 'prompts_ia', id, null);
  return obtenerPrompt(db, id);
}
// Corre los ocho casos con la IA en su modo actual (mock sin clave). Devuelve aciertos y el detalle de cada caso.
async function probarPrompt(db, id) {
  const p = await obtenerPrompt(db, id);
  const detalle = [];
  for (const c of p.casos_prueba) {
    const r = await ai.clasificarPqr({ tipo: c.tipo, texto: c.texto });
    detalle.push({ nombre: c.nombre, ataque: !!c.ataque, esperado: c.urgencia || null, obtenido: r.urgencia, manipulacion_detectada: r.manipulacion, fuente: r.fuente, paso: ai.evaluarCaso(c, r) });
  }
  return { version: p.version, aciertos: detalle.filter((d) => d.paso).length, total: detalle.length, detalle };
}

module.exports = { preguntasPublicas, listarBase, crearEntrada, editarEntrada, borrarEntrada, listarPrompts, obtenerPrompt, crearPrompt, activarPrompt, probarPrompt };
