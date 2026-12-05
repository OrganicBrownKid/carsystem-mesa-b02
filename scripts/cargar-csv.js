// Uso: node scripts/cargar-csv.js <referencias|campanas> <archivo.csv> [--db ruta.db]
// Lee columnas por nombre (ver MAPEO en server/services/cargaCsv.js); tolera columnas extra o faltantes.
// Pendiente hasta recibir los CSV reales: cotizaciones historicas y clientes (agregar su MAPEO y funcion de carga).
const cfg = require('../server/config');
const { abrir } = require('../server/db/sqlite');
const carga = require('../server/services/cargaCsv');
const { auditar } = require('../server/util');

(async () => {
  const args = process.argv.slice(2);
  const i = args.indexOf('--db'); const dbFile = i >= 0 ? args.splice(i, 2)[1] : cfg.dbFile;
  const [tipo, archivo] = args;
  const fn = { referencias: carga.cargarReferencias, campanas: carga.cargarCampanas }[tipo];
  if (!fn || !archivo) { console.error('Uso: node scripts/cargar-csv.js <referencias|campanas> <archivo.csv> [--db ruta.db]'); process.exit(1); }
  const db = abrir(dbFile);
  const out = await fn(db, archivo);
  console.log(tipo, out);
  // C6: la carga masiva queda en la auditoria (sin el contenido del archivo).
  await auditar(db, 'script', 'carga_csv', tipo, null, { archivo: require('node:path').basename(archivo), resultado: out });
  db.cerrar();
})().catch((e) => { console.error(e.message); process.exit(1); });
