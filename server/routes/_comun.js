// Ayudas compartidas por todos los archivos de rutas. No poner aqui rutas.
const auth = require('../auth');
const v = require('../validate');
const { ErrorHttp } = require('../util');

// Limitador en memoria (suficiente para el MVP; en serverless cada instancia lleva su cuenta: ver docs/seguridad.md).
// `clave(req)` opcional: por defecto IP + ruta. Se usa tambien por usuario para frenar fuerza bruta distribuida.
function limitar(max, ventanaMs, clave) {
  const hits = new Map();
  setInterval(() => { const t = Date.now(); for (const [k, xs] of hits) if (!xs.some((x) => t - x < ventanaMs)) hits.delete(k); }, Math.max(ventanaMs, 60e3)).unref();
  return (req, res, next) => {
    const k = clave ? clave(req) : `${req.ip}|${req.path}`; const t = Date.now();
    const xs = (hits.get(k) || []).filter((x) => t - x < ventanaMs);
    if (xs.length >= max) { res.set('Retry-After', String(Math.ceil(ventanaMs / 1000))); return next(new ErrorHttp(429, 'Demasiados intentos, espere unos minutos')); }
    xs.push(t); hits.set(k, xs); next();
  };
}

module.exports = {
  limitar,
  asesor: auth.requiere('asesor', 'gerencia'),
  gerencia: auth.requiere('gerencia'),
  autenticado: auth.requiere(),
  id: (req, nombre = 'id') => v.entero(req.params[nombre], nombre, 1, 1e9),
};
