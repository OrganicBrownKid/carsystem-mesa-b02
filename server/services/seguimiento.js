// Seguimiento: recordatorios A/B (maximo 2), baja con enlace firmado y lectura de configuracion.
const crypto = require('node:crypto');
const cfg = require('../config');
const mail = require('../mail');
const { ahora, ErrorHttp, auditar } = require('../util');

const cop = (n) => `$${Math.round(n).toLocaleString('es-CO')}`;
const fecha = (iso) => new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
const firma = (codigo) => crypto.createHmac('sha256', cfg.sessionSecret).update(`baja|${codigo}`).digest('base64url').slice(0, 32);

function tokenBaja(codigo) { return `${Buffer.from(codigo).toString('base64url')}.${firma(codigo)}`; }
function codigoDeToken(token) {
  if (typeof token !== 'string' || token.length > 200 || !token.includes('.')) return null;
  const [a, f] = token.split('.');
  let codigo; try { codigo = Buffer.from(a, 'base64url').toString(); } catch { return null; }
  const esp = firma(codigo);
  if (!f || f.length !== esp.length || !crypto.timingSafeEqual(Buffer.from(f), Buffer.from(esp))) return null;
  return codigo;
}

async function config(db, clave, defecto = null) {
  const r = await db.get('SELECT valor FROM configuracion WHERE clave = ?', [clave]);
  return r ? r.valor : defecto;
}
const plazoMin = async (db) => Number(await config(db, 'plazo_seguimiento_min', 1440)) || 1440;

async function enviar(db, id, usuario) {
  const c = await db.get('SELECT c.*, r.nombre ref_nombre, r.marca, r.linea, r.anio FROM cotizaciones c JOIN referencias r ON r.id=c.referencia_id WHERE c.id = ?', [id]);
  if (!c) throw new ErrorHttp(404, 'Cotizacion no encontrada');
  if (!['respondida_auto', 'respondida_asesor'].includes(c.estado)) throw new ErrorHttp(409, 'Solo se hace seguimiento a cotizaciones respondidas y abiertas');
  if (!c.acepta_seguimiento) throw new ErrorHttp(403, 'El cliente no autorizo el seguimiento');
  if (c.baja) throw new ErrorHttp(403, 'El cliente se dio de baja del seguimiento');
  const version = crypto.randomInt(2) === 0 ? 'A' : 'B';
  // El tope se hace cumplir en la base: el INSERT solo entra si hay menos de 2.
  const ins = await db.run(
    `INSERT INTO seguimientos (cotizacion_id, version, enviado_en, enviado_por)
     SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM seguimientos WHERE cotizacion_id = ?) < 2`,
    [id, version, ahora(), usuario, id],
  );
  if (!ins.cambios) throw new ErrorHttp(409, 'Maximo dos mensajes de seguimiento por cotizacion');
  await auditar(db, usuario, 'seguimiento', 'cotizacion', id, { version });
  const baja = `${cfg.publicUrl}/baja.html?t=${tokenBaja(c.codigo)}`;
  const det = `${c.ref_nombre} (${c.marca} ${c.linea} ${c.anio})`;
  const cuerpo = version === 'A'
    ? `Hola ${c.nombre},\n\nLe recordamos su cotizacion ${c.codigo} de ${det}. Si tiene dudas, respondanos este correo y con gusto le ayudamos.\n\nPara no recibir mas mensajes: ${baja}\n\nCarsystem`
    : `Hola ${c.nombre},\n\nSu cotizacion ${c.codigo} de ${det} (${cop(c.total)}) vence el ${fecha(c.vigencia_hasta)}. Confirme su compra respondiendo este correo y asegure el precio.\n\nPara no recibir mas mensajes: ${baja}\n\nCarsystem`;
  let envio = { estado: 'error' };
  try { envio = await mail.enviar(db, { cotizacionId: id, para: c.email, asunto: `Recordatorio de su cotizacion ${c.codigo}`, cuerpo }); } catch { /* el tope ya quedo registrado */ }
  return { ok: true, version, correo: envio.estado };
}

async function baja(db, { token, codigo }) {
  let cod;
  if (token) { cod = codigoDeToken(token); if (!cod) throw new ErrorHttp(400, 'Enlace de baja invalido'); } else cod = codigo;
  if (!cod) throw new ErrorHttp(400, 'Enlace de baja invalido');
  const r = await db.run('UPDATE cotizaciones SET baja = 1 WHERE codigo = ?', [cod]);
  if (!r.cambios) throw new ErrorHttp(404, 'Cotizacion no encontrada');
  await auditar(db, 'cliente', 'baja_seguimiento', 'cotizacion', cod, null);
  return { ok: true, mensaje: 'Listo: no recibira mas recordatorios.' };
}

// Abiertas, con autorizacion, sin baja, con menos de 2 recordatorios y plazo vencido.
async function pendientes(db) {
  const limite = new Date(Date.now() - (await plazoMin(db)) * 60e3).toISOString();
  return db.all(
    `SELECT c.id FROM cotizaciones c
     WHERE c.estado IN ('respondida_auto','respondida_asesor') AND c.acepta_seguimiento = 1 AND c.baja = 0
       AND (SELECT COUNT(*) FROM seguimientos s WHERE s.cotizacion_id = c.id) < 2
       AND COALESCE((SELECT MAX(s.enviado_en) FROM seguimientos s WHERE s.cotizacion_id = c.id), c.respondida_en, c.creada_en) <= ?`, [limite]);
}

module.exports = { enviar, baja, tokenBaja, codigoDeToken, config, plazoMin, pendientes };
