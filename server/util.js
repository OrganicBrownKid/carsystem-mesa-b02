const crypto = require('node:crypto');
const fs = require('node:fs');

const ahora = () => new Date().toISOString();

// CSV simple con comillas; ignora lineas vacias y lineas que empiezan con '#'.
function leerCsv(ruta) {
  const lineas = fs.readFileSync(ruta, 'utf8').split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#'));
  const parte = (l) => {
    const out = []; let cur = ''; let q = false;
    for (const c of l) {
      if (c === '"') q = !q; else if (c === ',' && !q) { out.push(cur); cur = ''; } else cur += c;
    }
    out.push(cur); return out.map((s) => s.trim());
  };
  const cab = parte(lineas[0]);
  return lineas.slice(1).map((l) => Object.fromEntries(parte(l).map((v, i) => [cab[i], v])));
}

const mediana = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

const codigoAleatorio = (pref, n = 6) =>
  `${pref}-${crypto.randomBytes(8).toString('base64url').replace(/[^A-Za-z0-9]/g, '').slice(0, n).toUpperCase()}`;

class ErrorHttp extends Error {
  constructor(estado, mensaje) { super(mensaje); this.estado = estado; }
}

async function auditar(db, usuario, accion, entidad, entidadId, detalle) {
  await db.run(
    'INSERT INTO auditoria (usuario, accion, entidad, entidad_id, detalle, fecha) VALUES (?,?,?,?,?,?)',
    [usuario, accion, entidad, entidadId == null ? null : String(entidadId), detalle ? JSON.stringify(detalle) : null, ahora()],
  );
}

module.exports = { ahora, leerCsv, mediana, codigoAleatorio, ErrorHttp, auditar };
