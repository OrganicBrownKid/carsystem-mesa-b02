// Chat cliente <-> asesor ligado a una cotizacion. Acceso del cliente: pase de conversacion firmado (HMAC con SESSION_SECRET)
// o sesion de cliente con el mismo correo de la cotizacion. Un cliente jamas ve conversaciones ajenas.
const crypto = require('node:crypto');
const cfg = require('../config');
const v = require('../validate');
const { ahora, ErrorHttp, auditar } = require('../util');
const cot = require('./cotizaciones');

const MAX_MENSAJES = 500; // por conversacion (freno de spam)
const firma = (id) => crypto.createHmac('sha256', cfg.sessionSecret).update(`chat:${id}`).digest('base64url');
const crearPase = (id) => `${id}.${firma(id)}`;
// Devuelve el id de la conversacion si el pase es autentico, o null.
function leerPase(p) {
  if (typeof p !== 'string' || p.length > 120) return null;
  const [id, f, ...resto] = p.split('.');
  if (!/^\d{1,12}$/.test(id || '') || !f || resto.length) return null;
  const esperado = firma(id);
  if (f.length !== esperado.length || !crypto.timingSafeEqual(Buffer.from(f), Buffer.from(esperado))) return null;
  return Number(id);
}
const igual = (a, b) => { const x = crypto.createHash('sha256').update(String(a).toLowerCase()).digest(); const y = crypto.createHash('sha256').update(String(b).toLowerCase()).digest(); return crypto.timingSafeEqual(x, y); };

async function correoDeSesion(db, sesion) {
  if (!sesion || sesion.rol !== 'cliente') return null;
  const c = await db.get('SELECT c.correo FROM clientes c JOIN usuarios u ON u.id = c.usuario_id WHERE u.usuario = ? AND u.activo = 1', [sesion.usuario]);
  return c ? c.correo : null;
}
const publicos = (xs) => xs.map((m) => ({ id: m.id, autor: m.autor, texto: m.texto, creado_en: m.creado_en }));

// Abre (o reanuda) la conversacion de una cotizacion. Requiere probar que es suya: pase vigente, correo de la cotizacion o sesion del mismo correo.
async function iniciar(db, { codigo, email, pase, sesion }) {
  const c = await db.get('SELECT id, email FROM cotizaciones WHERE codigo = ?', [v.texto(codigo, 'codigo', 3, 20)]);
  if (!c) throw new ErrorHttp(404, 'Cotizacion no encontrada');
  const abierta = await db.get("SELECT id, estado FROM conversaciones WHERE cotizacion_id = ? AND estado = 'abierta' ORDER BY id DESC LIMIT 1", [c.id]);
  const ultima = abierta || await db.get('SELECT id, estado FROM conversaciones WHERE cotizacion_id = ? ORDER BY id DESC LIMIT 1', [c.id]);
  const mail = await correoDeSesion(db, sesion);
  const ok = (ultima && leerPase(pase) === ultima.id) || (mail && igual(mail, c.email))
    || (typeof email === 'string' && email.length <= 120 && igual(email.trim(), c.email));
  if (!ok) throw new ErrorHttp(403, 'Escriba el correo con el que pidió la cotización para abrir el chat');
  let conv = abierta;
  if (!conv) {
    const t = ahora();
    const { ultimoId } = await db.run('INSERT INTO conversaciones (cotizacion_id, estado, creada_en, ultimo_mensaje_en) VALUES (?,?,?,?)', [c.id, 'abierta', t, t]);
    await db.run('INSERT INTO mensajes (conversacion_id, autor, texto, creado_en) VALUES (?,?,?,?)',
      [ultimoId, 'sistema', 'Conversación iniciada. Un asesor le responderá en cuanto esté disponible.', t]);
    conv = { id: ultimoId, estado: 'abierta' };
  }
  const mensajes = await db.all('SELECT id, autor, texto, creado_en FROM mensajes WHERE conversacion_id = ? ORDER BY id LIMIT 200', [conv.id]);
  return { id: conv.id, pase: crearPase(conv.id), estado: conv.estado, mensajes: publicos(mensajes) };
}

// Verifica que quien llama es el dueño de la conversacion. 404 tanto si no existe como si es ajena (no revela existencia).
async function exigirCliente(db, id, { pase, sesion }) {
  const conv = await db.get('SELECT c.id, c.estado, q.email FROM conversaciones c LEFT JOIN cotizaciones q ON q.id = c.cotizacion_id WHERE c.id = ?', [id]);
  const mail = await correoDeSesion(db, sesion);
  if (!conv || !(leerPase(pase) === conv.id || (mail && conv.email && igual(mail, conv.email)))) throw new ErrorHttp(404, 'Conversacion no encontrada');
  return conv;
}
async function mensajesDesde(db, id, despues) {
  const d = despues == null || despues === '' ? 0 : v.entero(despues, 'despues', 0, 1e12);
  const conv = await db.get('SELECT estado FROM conversaciones WHERE id = ?', [id]);
  if (!conv) throw new ErrorHttp(404, 'Conversacion no encontrada');
  const xs = await db.all('SELECT id, autor, texto, creado_en FROM mensajes WHERE conversacion_id = ? AND id > ? ORDER BY id LIMIT 100', [id, d]);
  return { estado: conv.estado, mensajes: publicos(xs) };
}
async function enviar(db, id, autor, usuario, texto) {
  const t = v.texto(texto, 'mensaje', 1, 1000);
  const conv = await db.get('SELECT estado FROM conversaciones WHERE id = ?', [id]);
  if (!conv) throw new ErrorHttp(404, 'Conversacion no encontrada');
  if (conv.estado !== 'abierta') throw new ErrorHttp(409, 'La conversación está cerrada');
  const n = await db.get('SELECT COUNT(*) n FROM mensajes WHERE conversacion_id = ?', [id]);
  if (Number(n.n) >= MAX_MENSAJES) throw new ErrorHttp(429, 'La conversación alcanzó el máximo de mensajes');
  const ts = ahora();
  const { ultimoId } = await db.run('INSERT INTO mensajes (conversacion_id, autor, usuario, texto, creado_en) VALUES (?,?,?,?,?)', [id, autor, usuario, t, ts]);
  await db.run('UPDATE conversaciones SET ultimo_mensaje_en = ? WHERE id = ?', [ts, id]);
  return { id: ultimoId, autor, texto: t, creado_en: ts };
}
// El cliente solo escribe preguntas en palabras (sin codigos, enlaces ni archivos).
const enviarCliente = (db, id, texto) => enviar(db, id, 'cliente', null, v.pregunta(texto, 'mensaje', 500));

// Chat abierto desde el asistente de IA: sin codigo ni correo. El resumen del chat con la IA (hasta 6 turnos) + la lista actual
// quedan como primer mensaje y la conversacion aparece destacada en el panel.
async function iniciarDesdeAsistente(db, { historial = [], carrito = [] }) {
  const h = require('./asistente').historial(historial);
  const ids = (Array.isArray(carrito) ? carrito : []).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 20);
  const refs = ids.length ? await db.all(`SELECT nombre, marca, linea, anio FROM referencias WHERE id IN (${ids.map(() => '?').join(',')})`, ids) : [];
  const lineas = ['Resumen del chat con el asistente de IA:', ...(h.length ? h.map((x) => `${x.rol === 'usuario' ? 'Cliente' : 'Asistente'}: ${x.texto}`) : ['(sin mensajes previos)'])];
  if (refs.length) lineas.push(`Lista del cliente: ${refs.map((r) => `${r.nombre} (${r.marca} ${r.linea} ${r.anio})`).join('; ')}`);
  const t = ahora();
  const { ultimoId } = await db.run("INSERT INTO conversaciones (cotizacion_id, estado, creada_en, ultimo_mensaje_en, origen, destacada) VALUES (NULL,'abierta',?,?,'asistente',1)", [t, t]);
  await db.run('INSERT INTO mensajes (conversacion_id, autor, texto, creado_en) VALUES (?,?,?,?)', [ultimoId, 'sistema', lineas.join('\n').slice(0, 1800), t]);
  await db.run('INSERT INTO mensajes (conversacion_id, autor, texto, creado_en) VALUES (?,?,?,?)', [ultimoId, 'sistema', 'Un asesor le responderá en cuanto esté disponible.', t]);
  const mensajes = await db.all('SELECT id, autor, texto, creado_en FROM mensajes WHERE conversacion_id = ? ORDER BY id', [ultimoId]);
  return { id: ultimoId, pase: crearPase(ultimoId), estado: 'abierta', mensajes: publicos(mensajes) };
}

// ---- Asesor ----
async function listarAsesor(db, estado) {
  const e = estado === 'cerradas' ? 'cerrada' : 'abierta';
  const xs = await db.all(`SELECT c.id, c.estado, c.creada_en, c.ultimo_mensaje_en, c.primera_respuesta_en, c.atendida_por, c.destacada, c.origen, q.codigo, q.nombre cliente,
      (SELECT m.autor FROM mensajes m WHERE m.conversacion_id = c.id AND m.autor != 'sistema' ORDER BY m.id DESC LIMIT 1) ultimo_autor,
      (SELECT m.texto FROM mensajes m WHERE m.conversacion_id = c.id AND m.autor != 'sistema' ORDER BY m.id DESC LIMIT 1) ultimo_texto
    FROM conversaciones c LEFT JOIN cotizaciones q ON q.id = c.cotizacion_id WHERE c.estado = ? ORDER BY c.destacada DESC, c.ultimo_mensaje_en DESC LIMIT 200`, [e]);
  // Las del asistente no tienen ultimo mensaje del cliente hasta que escribe: cuentan como pendientes mientras no haya respuesta del asesor.
  return xs.map((x) => ({ ...x, destacada: x.destacada === 1, sin_responder: x.ultimo_autor === 'cliente' || (x.destacada === 1 && !x.primera_respuesta_en) }));
}
async function detalleAsesor(db, id) {
  const c = await db.get(`SELECT c.id, c.estado, c.creada_en, c.primera_respuesta_en, c.atendida_por, c.cotizacion_id, c.destacada, c.origen, q.codigo, q.nombre cliente, q.tipo_cliente
    FROM conversaciones c LEFT JOIN cotizaciones q ON q.id = c.cotizacion_id WHERE c.id = ?`, [id]);
  if (!c) throw new ErrorHttp(404, 'Conversacion no encontrada');
  const { cotizacion_id: cid, ...conv } = c;
  const q = cid ? await cot.obtener(db, cid) : { total: null, estado: null, lineas: [] };
  const mensajes = await db.all('SELECT id, autor, usuario, texto, creado_en FROM mensajes WHERE conversacion_id = ? ORDER BY id LIMIT 500', [id]);
  return { ...conv, destacada: conv.destacada === 1, total: q.total, cotizacion_estado: q.estado, lineas: q.lineas.map((l) => ({ nombre: l.nombre, marca: l.marca, linea: l.linea, anio: l.anio, cantidad: l.cantidad, subtotal: l.subtotal })), mensajes };
}
async function responderAsesor(db, id, usuario, texto) {
  const m = await enviar(db, id, 'asesor', usuario, texto);
  // La primera respuesta del asesor fija el "tiempo de primera respuesta" de la conversacion.
  await db.run('UPDATE conversaciones SET primera_respuesta_en = COALESCE(primera_respuesta_en, ?), atendida_por = COALESCE(atendida_por, ?) WHERE id = ?', [m.creado_en, usuario, id]);
  await auditar(db, usuario, 'responder_chat', 'conversacion', id, { mensaje_id: m.id });
  return m;
}
async function cerrar(db, id, usuario) {
  const ts = ahora();
  const r = await db.run("UPDATE conversaciones SET estado = 'cerrada', cerrada_en = ?, cerrada_por = ? WHERE id = ? AND estado = 'abierta'", [ts, usuario, id]);
  if (!r.cambios) throw new ErrorHttp(409, 'La conversación no existe o ya está cerrada');
  await db.run('INSERT INTO mensajes (conversacion_id, autor, texto, creado_en) VALUES (?,?,?,?)', [id, 'sistema', 'El asesor cerró la conversación. Si necesita algo más, puede abrir una nueva.', ts]);
  await auditar(db, usuario, 'cerrar_chat', 'conversacion', id, null);
  return { ok: true };
}

module.exports = { iniciarDesdeAsistente, iniciar, exigirCliente, mensajesDesde, enviarCliente, listarAsesor, detalleAsesor, responderAsesor, cerrar, crearPase, leerPase };
