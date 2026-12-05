// Lectura de CSV por nombre de columna, tolerante a columnas extra, faltantes, tildes y mayusculas.
// Cuando lleguen los CSV reales solo cambia el MAPEO (alias de columnas), no el codigo.
const { leerCsv } = require('../util');

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

// campo destino -> alias aceptados en el CSV
const MAPEO = {
  referencias: {
    codigo: ['codigo', 'sku', 'referencia'], marca: ['marca'], linea: ['linea', 'modelo'], anio: ['anio', 'ano', 'year'],
    nombre: ['nombre', 'producto', 'descripcion_corta'], precio: ['precio', 'precio_base', 'precio_lista'],
    costo: ['costo', 'costo_unitario'], existencias: ['existencias', 'stock', 'inventario', 'cantidad'],
    punto_reorden: ['punto_reorden', 'reorden', 'minimo'], descripcion: ['descripcion', 'detalle'], foto: ['foto', 'imagen', 'url_foto'],
  },
  campanas: { codigo: ['codigo', 'campana'], nombre: ['nombre'], costo: ['costo', 'inversion'] },
};

// Devuelve filas con las claves del mapeo; lo que no exista en el CSV queda en undefined.
function leerMapeado(ruta, mapeo) {
  return leerCsv(ruta).map((fila) => {
    const n = Object.fromEntries(Object.entries(fila).map(([k, v]) => [norm(k), v]));
    const out = {};
    for (const [campo, alias] of Object.entries(mapeo)) {
      const k = alias.map(norm).find((a) => n[a] !== undefined && n[a] !== '');
      out[campo] = k === undefined ? undefined : n[k];
    }
    return out;
  });
}
const num = (x) => (x === undefined || x === '' || !Number.isFinite(Number(x)) ? undefined : Number(x));

async function cargarReferencias(db, ruta, mapeo = MAPEO.referencias) {
  let n = 0; const omitidas = [];
  for (const r of leerMapeado(ruta, mapeo)) {
    const precio = num(r.precio);
    if (!r.codigo || !r.nombre || !precio || precio <= 0) { omitidas.push(r.codigo || '(sin codigo)'); continue; }
    const costo = num(r.costo) > 0 ? num(r.costo) : null;
    const ex = await db.get('SELECT id FROM referencias WHERE codigo = ?', [r.codigo]);
    if (ex) {
      await db.run('UPDATE referencias SET precio=?, costo=COALESCE(?,costo), descripcion=COALESCE(?,descripcion), foto=COALESCE(?,foto) WHERE id=?',
        [precio, costo, r.descripcion || null, r.foto || null, ex.id]);
    } else {
      await db.run('INSERT INTO referencias (codigo,marca,linea,anio,nombre,precio,costo,existencias,punto_reorden,descripcion,foto) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        [r.codigo, r.marca || 'N/D', r.linea || 'N/D', num(r.anio) || 0, r.nombre, precio, costo, Math.max(0, num(r.existencias) || 0), Math.max(0, num(r.punto_reorden) || 0), r.descripcion || null, r.foto || null]);
    }
    n++;
  }
  return { cargadas: n, omitidas };
}

async function cargarCampanas(db, ruta, mapeo = MAPEO.campanas) {
  let n = 0;
  for (const c of leerMapeado(ruta, mapeo)) {
    if (!c.codigo || !c.nombre) continue;
    await db.run('INSERT INTO campanas (codigo,nombre,costo) VALUES (?,?,?) ON CONFLICT(codigo) DO UPDATE SET nombre=excluded.nombre, costo=excluded.costo',
      [c.codigo.toUpperCase(), c.nombre, num(c.costo) || 0]);
    n++;
  }
  return { cargadas: n };
}

module.exports = { MAPEO, norm, leerMapeado, cargarReferencias, cargarCampanas };
