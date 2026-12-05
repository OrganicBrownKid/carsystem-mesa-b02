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
  // Migraciones: server/db/migrations/NNN_nombre.sql, aplicadas una sola vez y en orden de nombre.
  // Cada rama de trabajo agrega SUS archivos con su propio rango de prefijo (ver docs/PARALELO.md).
  d.exec('CREATE TABLE IF NOT EXISTS migraciones (nombre TEXT PRIMARY KEY, aplicada_en TEXT NOT NULL)');
  const dirMig = path.join(__dirname, 'migrations');
  if (fs.existsSync(dirMig)) {
    for (const f of fs.readdirSync(dirMig).filter((x) => x.endsWith('.sql')).sort()) {
      if (d.prepare('SELECT 1 x FROM migraciones WHERE nombre = ?').get(f)) continue;
      d.exec('BEGIN'); try { d.exec(fs.readFileSync(path.join(dirMig, f), 'utf8')); d.prepare('INSERT INTO migraciones VALUES (?,?)').run(f, new Date().toISOString()); d.exec('COMMIT'); } catch (e) { d.exec('ROLLBACK'); throw new Error(`Migracion ${f}: ${e.message}`); }
    }
  }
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
