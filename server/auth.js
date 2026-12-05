// Sesion firmada (HMAC-SHA256) en cookie HttpOnly. Roles verificados siempre en el servidor.
const crypto = require('node:crypto');
const cfg = require('./config');
const { ErrorHttp } = require('./util');

const COOKIE = 'cs_sesion';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const firma = (s) => crypto.createHmac('sha256', cfg.sessionSecret).update(s).digest('base64url');

function crearToken(u) {
  const cuerpo = b64({ u: u.usuario, n: u.nombre, r: u.rol, exp: Date.now() + cfg.sesionHoras * 3600e3 });
  return `${cuerpo}.${firma(cuerpo)}`;
}
function leerToken(t) {
  if (typeof t !== 'string' || !t.includes('.')) return null;
  const [cuerpo, f, ...resto] = t.split('.');
  if (!f || resto.length) return null;
  const esperado = firma(cuerpo);
  if (f.length !== esperado.length || !crypto.timingSafeEqual(Buffer.from(f), Buffer.from(esperado))) return null;
  try {
    const d = JSON.parse(Buffer.from(cuerpo, 'base64url').toString());
    return d.exp > Date.now() ? { usuario: d.u, nombre: d.n, rol: d.r } : null;
  } catch { return null; }
}
function cookies(req) {
  return Object.fromEntries((req.headers.cookie || '').split(';').filter(Boolean).map((c) => {
    const i = c.indexOf('='); let v = c.slice(i + 1).trim(); try { v = decodeURIComponent(v); } catch { v = ''; } // cookie mal codificada: se ignora, no tumba la peticion
    return [c.slice(0, i).trim(), v];
  }));
}
function poner(res, u) {
  res.append('Set-Cookie', `${COOKIE}=${crearToken(u)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${cfg.sesionHoras * 3600}${cfg.produccion ? '; Secure' : ''}`);
}
function quitar(res) {
  res.append('Set-Cookie', `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${cfg.produccion ? '; Secure' : ''}`);
}
function cargarSesion(req, _res, next) { req.sesion = leerToken(cookies(req)[COOKIE]); next(); }
function requiere(...roles) {
  return (req, _res, next) => {
    if (!req.sesion) return next(new ErrorHttp(401, 'Inicie sesion'));
    if (roles.length && !roles.includes(req.sesion.rol)) return next(new ErrorHttp(403, 'No tiene permiso para esta accion'));
    next();
  };
}
module.exports = { poner, quitar, cargarSesion, requiere, crearToken, leerToken };
