// 2FA por codigo de 6 digitos (C7): TTL 60 s, un solo uso, 3 intentos y bloqueo temporal (429),
// comparacion en tiempo constante, codigo guardado solo como HMAC y enviado por correo (server/mail.js).
const crypto = require('node:crypto');
const cfg = require('../config');
const mail = require('../mail');
const { ErrorHttp, auditar } = require('../util');

const hmac = (reto, codigo) => crypto.createHmac('sha256', cfg.sessionSecret).update(`otp|${reto}|${codigo}`).digest('hex');
const iguales = (a, b) => { const x = Buffer.from(a); const y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };

const requiere = (u) => cfg.otp.activo && (u.rol === 'asesor' || u.rol === 'gerencia');

async function bloqueado(db, usuario) {
  const u = await db.get('SELECT otp_bloqueado_hasta b FROM usuarios WHERE usuario = ?', [usuario]);
  return !!(u && u.b && u.b > new Date().toISOString());
}

async function emitir(db, u) {
  const reto = crypto.randomBytes(18).toString('base64url');
  const codigo = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
  const t = Date.now();
  await db.run('DELETE FROM otp WHERE usuario = ? OR expira_en < ?', [u.usuario, new Date(t).toISOString()]);
  await db.run('INSERT INTO otp (id, usuario, codigo_hash, expira_en, creado_en) VALUES (?,?,?,?,?)',
    [reto, u.usuario, hmac(reto, codigo), new Date(t + cfg.otp.ttlSeg * 1000).toISOString(), new Date(t).toISOString()]);
  let para = u.correo;
  if (!para) { const c = await db.get("SELECT valor FROM configuracion WHERE clave = 'correo_gerencia'").catch(() => null); para = (c && c.valor) || cfg.mail.user || 'equipo@carsystem.local'; }
  if (cfg.mail.mode === 'log') console.log(`[OTP] codigo para ${u.usuario}: ${codigo} (vence en ${cfg.otp.ttlSeg} s)`);
  const r = await mail.enviar(db, { para, asunto: 'Su código de verificación Carsystem 360', cuerpo: `Su código es ${codigo}. Vence en ${cfg.otp.ttlSeg} segundos y sirve una sola vez. Si no intentó ingresar, ignore este mensaje.`, sensible: true });
  if (r.estado === 'error') throw new ErrorHttp(503, 'No fue posible enviar el código de verificación');
  await auditar(db, u.usuario, 'otp_enviado', 'sesion', null, null);
  return { reto, expira_en_s: cfg.otp.ttlSeg };
}

const MALO = () => new ErrorHttp(401, 'Código incorrecto o vencido');

async function verificar(db, reto, codigo) {
  if (typeof reto !== 'string' || reto.length > 64 || typeof codigo !== 'string' || !/^\d{6}$/.test(codigo.trim())) throw MALO();
  const fila = await db.get('SELECT * FROM otp WHERE id = ?', [reto]);
  if (!fila || fila.usado) throw MALO();
  if (fila.expira_en < new Date().toISOString()) { await db.run('DELETE FROM otp WHERE id = ?', [reto]); throw MALO(); }
  if (await bloqueado(db, fila.usuario)) throw new ErrorHttp(429, 'Cuenta bloqueada temporalmente por intentos fallidos');
  // El intento se cuenta ANTES de comparar, de forma atomica: peticiones en paralelo no sirven para adivinar mas de 3 veces.
  const cuenta = await db.run('UPDATE otp SET intentos = intentos + 1 WHERE id = ? AND usado = 0 AND intentos < ?', [reto, cfg.otp.maxIntentos]);
  if (cuenta.cambios !== 1) throw new ErrorHttp(429, 'Demasiados intentos');
  if (iguales(hmac(reto, codigo.trim()), fila.codigo_hash)) {
    const uso = await db.run('UPDATE otp SET usado = 1 WHERE id = ? AND usado = 0', [reto]);
    if (uso.cambios !== 1) throw MALO();
    return fila.usuario;
  }
  if (fila.intentos + 1 >= cfg.otp.maxIntentos) {
    await db.run('UPDATE otp SET usado = 1 WHERE id = ?', [reto]);
    await db.run('UPDATE usuarios SET otp_bloqueado_hasta = ? WHERE usuario = ?', [new Date(Date.now() + cfg.otp.bloqueoMin * 60e3).toISOString(), fila.usuario]);
    await auditar(db, fila.usuario, 'otp_bloqueo', 'sesion', null, { intentos: cfg.otp.maxIntentos });
    throw new ErrorHttp(429, 'Demasiados intentos: cuenta bloqueada temporalmente');
  }
  await auditar(db, fila.usuario, 'otp_fallido', 'sesion', null, null);
  throw MALO();
}
module.exports = { requiere, emitir, verificar, bloqueado };
