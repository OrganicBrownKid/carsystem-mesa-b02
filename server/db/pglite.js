// Adaptador de PRUEBAS: Postgres real en memoria (@electric-sql/pglite) con la traduccion y migraciones de postgres.js.
// Solo se usa con DB_ENGINE=pglite; no se carga en produccion.
const { crearAdaptador, migrar } = require('./postgres');

async function abrir() {
  const { PGlite } = require('@electric-sql/pglite');
  const pg = new PGlite();
  await pg.waitReady;
  const sobre = (c) => ({
    query: async (sql, p) => { const r = await c.query(sql, p); return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length }; },
    exec: (sql) => c.exec(sql),
    transaccion: () => { throw new Error('transaccion anidada no soportada'); },
  });
  const motor = {
    ...sobre(pg),
    transaccion: (fn) => pg.transaction((tx) => fn(sobre(tx))),
    cerrar: () => pg.close(),
  };
  await migrar(motor);
  return crearAdaptador(motor);
}
module.exports = { abrir };
