// Cotizaciones recordadas en el dispositivo: cookie HttpOnly firmada `cs_cot` con una lista corta de codigos (nunca PII ni precios).
// No se usa la IP (se comparte, cambia y es dato personal). Solo se crea/actualiza con el consentimiento `cs_cookies=todas`.
const crypto = require('node:crypto');
const cfg = require('../config');
const cuentas = require('./cuentas');
const { ErrorHttp } = require('../util');

const COOKIE = 'cs_cot';
const CONSENTIMIENTO = 'cs_cookies';
const MAX_CODIGOS = 20;
const DIAS = 90;
const FORMATO = /^[A-Za-z0-9-]{3,20}$/;
const adicional = () => `${cfg.produccion ? '; Secure' : ''}`;

// Separacion de dominio: la firma de cs_cot no sirve para la sesion ni al reves.
const firma = (cuerpo) => crypto.createHmac('sha256', cfg.sessionSecret).update(`cs_cot.${cuerpo}`).digest('base64url');

function leerCookies(req) {
  const out = {};
  for (const par of String(req.headers.cookie || '').split(';')) {
    const i = par.indexOf('='); if (i < 1) continue;
    const k = par.slice(0, i).trim(); let v = par.slice(i + 1).trim();
    try { v = decodeURIComponent(v); } catch { continue; }
    if (!(k in out)) out[k] = v;
  }
  return out;
}
const consentimiento = (req) => leerCookies(req)[CONSENTIMIENTO] === 'todas';
const hayCookie = (req) => COOKIE in leerCookies(req);

// Codigos validos de la cookie (mas reciente primero). Cookie ausente, alterada o con otro formato => [].
function codigos(req) {
  const t = leerCookies(req)[COOKIE];
  if (typeof t !== 'string') return [];
  const partes = t.split('.');
  if (partes.length !== 2) return [];
  const esperado = firma(partes[0]);
  if (partes[1].length !== esperado.length || !crypto.timingSafeEqual(Buffer.from(partes[1]), Buffer.from(esperado))) return [];
  try {
    const d = JSON.parse(Buffer.from(partes[0], 'base64url').toString());
    if (!d || !Array.isArray(d.c) || !(d.exp > Date.now())) return [];
    return [...new Set(d.c.filter((x) => typeof x === 'string' && FORMATO.test(x)))].slice(0, MAX_CODIGOS);
  } catch { return []; }
}

function poner(res, lista) {
  const cuerpo = Buffer.from(JSON.stringify({ c: lista.slice(0, MAX_CODIGOS), exp: Date.now() + DIAS * 864e5 })).toString('base64url');
  res.append('Set-Cookie', `${COOKIE}=${cuerpo}.${firma(cuerpo)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${DIAS * 86400}${adicional()}`);
}
function quitar(res) {
  res.append('Set-Cookie', `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${adicional()}`);
}

// Tras crear una cotizacion: la agrega al frente si hay consentimiento; sin el, y si quedara una cookie vieja, la elimina.
function recordar(req, res, codigo) {
  if (!consentimiento(req)) { if (hayCookie(req)) quitar(res); return false; }
  poner(res, [codigo, ...codigos(req).filter((c) => c !== codigo)]);
  return true;
}

async function listar(db, req, res) {
  if (!consentimiento(req)) { if (hayCookie(req)) quitar(res); return []; }
  return cuentas.porCodigos(db, codigos(req));
}
async function detalle(db, req, res, codigo) {
  if (!consentimiento(req)) { if (hayCookie(req)) quitar(res); throw new ErrorHttp(404, 'Cotización no encontrada'); }
  if (!codigos(req).includes(codigo)) throw new ErrorHttp(404, 'Cotización no encontrada');
  return cuentas.detallePorCodigo(db, codigo);
}

module.exports = { COOKIE, CONSENTIMIENTO, codigos, consentimiento, recordar, listar, detalle, quitar, poner, leerCookies };
