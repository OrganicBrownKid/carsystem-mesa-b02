// Elige el adaptador de base de datos. Siempre asincrono: `const db = await abrir(...)`.
//  - DATABASE_URL que empiece por "postgres" -> Postgres (Supabase)
//  - DB_ENGINE=pglite (solo pruebas)         -> Postgres en memoria
//  - ':memory:' (pruebas) nunca usa DATABASE_URL.
//  - si no                                   -> SQLite (archivo DB_FILE, o el indicado)
async function abrir(archivo) {
  const url = process.env.DATABASE_URL || '';
  if (process.env.DB_ENGINE === 'pglite') return require('./pglite').abrir();
  if (archivo !== ':memory:' && /^postgres(ql)?:\/\//i.test(url)) return require('./postgres').abrir(url, { migrar: process.env.PG_MIGRAR !== '0' });
  return require('./sqlite').abrir(archivo || process.env.DB_FILE || 'carsystem.db');
}
module.exports = { abrir };
