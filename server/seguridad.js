// Middlewares de seguridad transversales: HTTPS, cabeceras/CSP, CSRF, revalidacion de sesion y anti-bot.
const cfg = require('./config');
const antibot = require('./services/antibot');
const { ErrorHttp } = require('./util');

function https(req, res, next) {
  if (cfg.produccion && req.headers['x-forwarded-proto'] && req.headers['x-forwarded-proto'] !== 'https') {
    return res.redirect(308, cfg.publicUrl + req.originalUrl);
  }
  next();
}

function cabeceras(req, res, next) {
  res.set({
    // Sin 'unsafe-inline' ni 'unsafe-eval': todo el JS/CSS es de archivos propios.
    'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
    'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Resource-Policy': 'same-origin',
  });
  if (cfg.produccion) res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  if (req.path.startsWith('/api/')) res.set('Cache-Control', 'no-store');
  next(); // Sin cabeceras CORS: el servidor sirve el frontend (mismo origen).
}

// CSRF: SameSite=Strict + rechazo de peticiones que modifican datos si vienen de otro origen.
function csrf(req, _res, next) {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
  const sfs = req.headers['sec-fetch-site'];
  if (sfs && !['same-origin', 'none'].includes(sfs)) return next(new ErrorHttp(403, 'Origen no permitido'));
  const origen = req.headers.origin;
  if (origen !== undefined) {
    let host = null; try { host = new URL(origen).host; } catch { /* Origin: null u otro invalido */ }
    if (!host || ![req.headers.host, new URL(cfg.publicUrl).host].includes(host)) return next(new ErrorHttp(403, 'Origen no permitido'));
  }
  next();
}

// El rol y el estado se leen SIEMPRE de la base (no de la cookie): un cambio de rol o una baja aplican de inmediato.
const revalidarSesion = (db) => async (req, _res, next) => {
  const s = req.sesion; if (!s) return next();
  const u = await db.get('SELECT rol, activo FROM usuarios WHERE usuario = ?', [s.usuario]);
  if (!u || u.activo === 0) req.sesion = null; else req.sesion = { ...s, rol: u.rol };
  next();
};

// Formularios publicos y login: exigen {session_id, respuesta} del anti-bot (C8).
const PROTEGIDAS = new Set(['/solicitudes', '/auth/login', '/cuenta/login', '/cuenta/registro', '/pqr']);
const exigirAntibot = (db) => async (req, _res, next) => {
  if (!cfg.antibot.activo || req.method !== 'POST') return next();
  let ruta = req.path; try { ruta = decodeURIComponent(ruta); } catch { /* se deja tal cual */ }
  if (!PROTEGIDAS.has(ruta.toLowerCase().replace(/\/+$/, ''))) return next();
  const { session_id: id, respuesta } = req.body || {};
  delete req.body.session_id; delete req.body.respuesta;
  if (!(await antibot.verificar(db, id, respuesta))) return next(new ErrorHttp(400, 'La verificación anti-bot es incorrecta o venció. Intente de nuevo.'));
  next();
};

module.exports = { https, cabeceras, csrf, revalidarSesion, exigirAntibot };
