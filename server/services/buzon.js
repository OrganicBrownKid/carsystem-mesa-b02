// Lector del buzon de Gmail (IMAP) para aceptar cotizaciones por RESPUESTA al correo.
// Solo funciona con MAIL_MODE=smtp y GMAIL_USER / GMAIL_APP_PASSWORD (la misma contrasena de aplicacion del envio).
// Se apaga con MAIL_IMAP=false. Lee los NO leidos de los ultimos dias sin marcarlos como leidos (el equipo los sigue viendo
// en Gmail); cada mensaje queda en `buzon_procesados` y nunca se reprocesa.
// Regla de aceptacion: codigo de la cotizacion en el asunto o el texto, remitente = correo de la cotizacion y la palabra
// «acepto» en lo que la persona escribio (sin el texto citado). «no acepto» se registra como rechazo y no acepta.
const cfg = require('../config');
const { ahora, ErrorHttp } = require('../util');
const venta = require('./venta');

const DIAS = 14; // ventana de busqueda en el buzon
const LIMITE = 40; // mensajes nuevos por revision (cabe en los 30 s de una funcion de Vercel)
const MAX_FUENTE = 512 * 1024; // bytes que se descargan de cada mensaje (el texto va antes de los adjuntos)

const bool = (v, def) => (v === undefined || v === '' ? def : !['0', 'false', 'no', 'off'].includes(String(v).toLowerCase()));
const credenciales = () => !!(cfg.mail.user && cfg.mail.pass);
const activo = () => cfg.mail.mode === 'smtp' && credenciales() && bool(process.env.MAIL_IMAP, true);

// ---------- Analisis del texto (funciones puras) ----------
const normalizar = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const CORTE_UNA = [
  /^\s*(el|on)\s.+(escribi[oó]|wrote)\s*:\s*$/i, // «El lun, 5 dic 2026 ... escribió:» / «On Mon ... wrote:»
  /^\s*-{2,}\s*(original message|mensaje original|forwarded message|mensaje reenviado)/i,
  /^\s*_{5,}\s*$/, // separador de Outlook
  /^\s*(de|from)\s*:\s*\S.*$/i, // encabezado citado de Outlook («De: ... / Enviado: ...»)
];
// Quita el texto citado: lineas con «>» y todo lo que sigue a la linea de cita («El ... escribió:», «On ... wrote:», «De:»).
function sinCitas(texto) {
  const ls = String(texto || '').replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  for (let i = 0; i < ls.length; i++) {
    const l = ls[i];
    const dos = i + 1 < ls.length ? `${l} ${ls[i + 1]}` : l; // Gmail parte la linea de cita en dos cuando es larga
    if (CORTE_UNA.some((re) => re.test(l)) || (/^\s*(el|on)\s/i.test(l) && CORTE_UNA[0].test(dos))) break;
    if (/^\s*>/.test(l)) continue;
    out.push(l);
  }
  return out.join('\n').trim();
}
const RE_CODIGO = /\bCS-[A-Z0-9]{4,10}\b/i;
const buscarCodigo = (s) => { const m = RE_CODIGO.exec(String(s || '')); return m ? m[0].toUpperCase() : null; };
// 'acepta' | 'rechaza' | null. Una negacion pegada («no acepto», «no la acepto») gana sobre cualquier «acepto».
function decision(texto) {
  const t = normalizar(texto);
  if (/\b(no|nunca|tampoco)\s+(?:(?:lo|la|los|las|le|les|se)\s+)?acepto\b/.test(t)) return 'rechaza';
  return /\bacepto\b/.test(t) ? 'acepta' : null;
}
const direccion = (de) => { const s = String(de || ''); const m = /<([^<>\s]+@[^<>\s]+)>/.exec(s) || /([^\s<>"']+@[^\s<>"']+)/.exec(s); return m ? m[1].toLowerCase() : null; };

// Procesa UN mensaje ya leido (lo usan el lector IMAP, la simulacion del panel y las pruebas).
// Devuelve { resultado, aceptada, codigo }. resultado: aceptada | ya_aceptada | rechazo | sin_acepto | sin_codigo |
// codigo_desconocido | remitente_distinto | no_aceptable | autenticacion_fallida | repetido.
async function procesarMensaje(db, { messageId, de, asunto, texto, fecha, autenticado = true }) {
  const id = String(messageId || '').trim().slice(0, 300);
  if (!id) throw new ErrorHttp(400, 'Mensaje sin identificador');
  const remitente = direccion(de);
  const recibido = fecha ? new Date(fecha).toISOString() : ahora();
  // Se reserva el mensaje antes de procesarlo: dos revisiones a la vez (cron y panel) no lo procesan dos veces.
  const r = await db.run('INSERT INTO buzon_procesados (message_id, remitente, asunto, recibido_en, resultado) VALUES (?,?,?,?,?) ON CONFLICT (message_id) DO NOTHING',
    [id, remitente, String(asunto || '').slice(0, 200), recibido, 'procesando']);
  if (!r.cambios) return { resultado: 'repetido', aceptada: false, codigo: null };
  let resultado; let cotId = null; let codigo = null;
  try {
    const limpio = sinCitas(texto);
    codigo = buscarCodigo(asunto) || buscarCodigo(limpio);
    const c = codigo ? await db.get('SELECT id, email FROM cotizaciones WHERE codigo = ?', [codigo]) : null;
    if (!codigo) resultado = 'sin_codigo';
    else if (!c) resultado = 'codigo_desconocido';
    else {
      cotId = c.id;
      const d = decision(limpio);
      if (!remitente || remitente !== String(c.email).toLowerCase()) resultado = 'remitente_distinto';
      else if (!autenticado) resultado = 'autenticacion_fallida';
      else if (d === 'rechaza') resultado = 'rechazo';
      else if (!d) resultado = 'sin_acepto';
      else {
        const extracto = limpio.replace(/\s+/g, ' ').slice(0, 300);
        try {
          const a = await venta.aceptar(db, c.id, 'correo', `Correo de ${remitente} recibido el ${recibido}: «${extracto}» (Message-ID ${id})`);
          resultado = a.ya ? 'ya_aceptada' : 'aceptada';
        } catch (e) { if (e instanceof ErrorHttp) resultado = 'no_aceptable'; else throw e; }
      }
    }
  } catch (e) { // error inesperado (p. ej. la base): se libera para reintentar en la proxima revision
    await db.run("DELETE FROM buzon_procesados WHERE message_id = ? AND resultado = 'procesando'", [id]);
    throw e;
  }
  await db.run('UPDATE buzon_procesados SET resultado = ?, cotizacion_id = ? WHERE message_id = ?', [resultado, cotId, id]);
  return { resultado, aceptada: resultado === 'aceptada', codigo };
}

// Fuente MIME (parcial) -> { de, asunto, texto, fecha, autenticado }. «autenticado» es falso si Gmail marco DMARC como fallido.
async function analizarFuente(fuente) {
  const { simpleParser } = require('mailparser');
  const p = await simpleParser(fuente, { skipImageLinks: true, skipTextToHtml: true });
  const auth = [].concat(p.headers.get('authentication-results') || []).map(String).join(' ');
  const texto = p.text || String(p.html || '').replace(/<(blockquote)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/p>/gi, '\n').replace(/<[^>]+>/g, ' ');
  const de = p.from && p.from.value && p.from.value[0] ? p.from.value[0].address : p.from && p.from.text;
  return { de, asunto: p.subject || '', texto, fecha: p.date || null, autenticado: !/dmarc=fail/i.test(auth) };
}

// ---------- Lectura de Gmail por IMAP ----------
let enCurso = null;
// { revisados, aceptadas, modo, imap }. Sin IMAP configurado responde en cero (no es un error).
function revisar(db) {
  const base = { modo: cfg.mail.mode, imap: activo() };
  if (!base.imap) return Promise.resolve({ revisados: 0, aceptadas: 0, ...base });
  if (!enCurso) enCurso = leerGmail(db).then((r) => ({ ...r, ...base })).finally(() => { enCurso = null; });
  return enCurso;
}

async function leerGmail(db) {
  const { ImapFlow } = require('imapflow');
  const cliente = new ImapFlow({
    host: 'imap.gmail.com', port: 993, secure: true, auth: { user: cfg.mail.user, pass: cfg.mail.pass },
    logger: false, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 20000,
  });
  let revisados = 0; let aceptadas = 0;
  await cliente.connect();
  try {
    const candado = await cliente.getMailboxLock('INBOX');
    try {
      const uids = (await cliente.search({ seen: false, since: new Date(Date.now() - DIAS * 864e5) }, { uid: true })) || [];
      if (!uids.length) return { revisados, aceptadas };
      // 1) Solo sobres (barato) para descartar los ya procesados. 2) Fuente parcial de los nuevos, sin marcarlos como leidos.
      const nuevos = [];
      for await (const m of cliente.fetch(uids.slice(-200), { uid: true, envelope: true }, { uid: true })) {
        const id = (m.envelope && m.envelope.messageId) || `uid:${cliente.mailbox.uidValidity}:${m.uid}`;
        if (!(await db.get('SELECT 1 x FROM buzon_procesados WHERE message_id = ?', [id.slice(0, 300)]))) nuevos.push({ uid: m.uid, id });
      }
      for (const n of nuevos.slice(-LIMITE)) {
        const m = await cliente.fetchOne(String(n.uid), { uid: true, source: { start: 0, maxLength: MAX_FUENTE } }, { uid: true });
        if (!m || !m.source) continue;
        const r = await procesarMensaje(db, { messageId: n.id, ...(await analizarFuente(m.source)) });
        if (r.resultado !== 'repetido') revisados++;
        if (r.aceptada) aceptadas++;
      }
    } finally { candado.release(); }
  } finally { await cliente.logout().catch(() => cliente.close()); }
  return { revisados, aceptadas };
}

// Revision periodica para el servidor de larga duracion (server/index.js). En Vercel no aplica: alli la hacen el cron
// diario y el panel (al abrir «Ventas» y con el boton «Revisar correo»).
function programar(db) {
  if (!activo() || process.env.VERCEL) return null;
  const min = Math.max(2, Number(process.env.BUZON_MINUTOS) || 5);
  return setInterval(() => revisar(db).catch((e) => console.error('[buzon]', e.message)), min * 60e3).unref();
}

module.exports = { activo, revisar, procesarMensaje, analizarFuente, programar, sinCitas, decision, buscarCodigo, direccion, normalizar };
