// Ayudas compartidas por todos los archivos de rutas. No poner aqui rutas.
const auth = require('../auth');
const v = require('../validate');
const { ErrorHttp } = require('../util');

// Limitador en memoria (suficiente para el MVP; en serverless cada instancia lleva su cuenta).
function limitar(max, ventanaMs) {
  const hits = new Map();
  return (req, _res, next) => {
    const k = `${req.ip}|${req.path}`; const t = Date.now();
    const xs = (hits.get(k) || []).filter((x) => t - x < ventanaMs);
    if (xs.length >= max) return next(new ErrorHttp(429, 'Demasiados intentos, espere unos minutos'));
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
