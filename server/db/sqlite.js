// Adaptador SQLite (node:sqlite, incluido en Node >= 22.5). Interfaz asincrona para poder
// cambiarlo por un adaptador Postgres/Supabase sin tocar los servicios.
// Regla: dentro de tx() no se hace I/O de red (correo, IA) para que la transaccion sea atomica.
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');

function abrir(archivo) {
  const d = new DatabaseSync(archivo);
  d.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  d.exec(fs.readFileSync(path.join(__dirname, 'schema.sqlite.sql'), 'utf8'));
  const limpio = (p) => p.map((v) => (v === undefined ? null : v));
  const db = {
    dialecto: 'sqlite',
    async all(sql, p = []) { return d.prepare(sql).all(...limpio(p)).map((r) => ({ ...r })); },
    async get(sql, p = []) { const r = d.prepare(sql).get(...limpio(p)); return r ? { ...r } : undefined; },
    async run(sql, p = []) {
      const r = d.prepare(sql).run(...limpio(p));
      return { cambios: Number(r.changes), ultimoId: Number(r.lastInsertRowid) };
    },
    async tx(fn) {
      d.exec('BEGIN IMMEDIATE');
      try { const r = await fn(db); d.exec('COMMIT'); return r; }
      catch (err) { d.exec('ROLLBACK'); throw err; }
    },
    // Copia consistente del archivo (respaldo). La ruta la genera el servidor, nunca el usuario.
    async respaldar(destino) {
      if (!/^[\w./\\:-]+$/.test(destino)) throw new Error('ruta de respaldo invalida');
      d.exec(`VACUUM INTO '${destino.replace(/'/g, "''")}'`);
    },
    cerrar() { d.close(); },
  };
  return db;
}
module.exports = { abrir };
