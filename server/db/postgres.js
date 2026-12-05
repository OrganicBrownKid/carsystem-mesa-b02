// Adaptador Postgres (Supabase) con la MISMA interfaz que sqlite.js: all/get/run/tx/respaldar/cerrar.
// La traduccion de dialecto (?, RETURNING id, tipos) y las migraciones viven aqui y las reutiliza pglite.js (pruebas).
// Compatible con el pooler de Supabase en modo transaccion: sin prepared statements con nombre.
const fs = require('node:fs');
const path = require('node:path');

// '?' -> $1..$n, sin tocar los '?' que esten dentro de literales entre comillas simples.
function traducir(sql) {
  let n = 0; let fuera = true; let out = '';
  for (let i = 0; i < sql.length; i++) {
    const c = sql[i];
    if (c === "'") fuera = !fuera;
    out += fuera && c === '?' ? `$${++n}` : c;
  }
  return out;
}

const RE_INSERT = /^\s*INSERT\s+INTO\s+"?(\w+)"?/i;

// motor: { query(sql, params) -> {rows, rowCount}, exec(sql), transaccion(fn(motorTx)), cerrar() }
function crearAdaptador(motor) {
  let tablasConId = null;
  const conId = async (m, tabla) => {
    if (!tablasConId) {
      const r = await m.query("SELECT table_name FROM information_schema.columns WHERE table_schema = current_schema() AND column_name = 'id'", []);
      tablasConId = new Set(r.rows.map((x) => x.table_name));
    }
    return tablasConId.has(tabla.toLowerCase());
  };
  const limpio = (p) => p.map((v) => (v === undefined ? null : v));
  const construir = (m) => ({
    dialecto: 'postgres',
    async all(sql, p = []) { return (await m.query(traducir(sql), limpio(p))).rows.map((r) => ({ ...r })); },
    async get(sql, p = []) { const r = (await m.query(traducir(sql), limpio(p))).rows[0]; return r ? { ...r } : undefined; },
    async run(sql, p = []) {
      let q = traducir(sql);
      const ins = RE_INSERT.exec(q);
      const pedir = ins && !/\bRETURNING\b/i.test(q) && await conId(motor, ins[1]);
      if (pedir) q = `${q.replace(/;\s*$/, '')} RETURNING id`;
      const r = await m.query(q, limpio(p));
      return { cambios: Number(r.rowCount || 0), ultimoId: pedir && r.rows[0] ? Number(r.rows[0].id) : 0 };
    },
    async tx(fn) { return m.transaccion((mt) => fn(construir(mt))); },
    async respaldar() {
      const { ErrorHttp } = require('../util');
      throw new ErrorHttp(501, 'En Supabase el respaldo lo hace la plataforma (Database > Backups); no se genera desde la aplicación.');
    },
    cerrar() { return m.cerrar(); },
  });
  return construir(motor);
}

// Aplica pg/schema.sql y pg/migrations/*.sql una sola vez y en orden de nombre (tabla `migraciones`).
async function migrar(motor, dir = path.join(__dirname, 'pg')) {
  await motor.exec('CREATE TABLE IF NOT EXISTS migraciones (nombre TEXT PRIMARY KEY, aplicada_en TEXT NOT NULL)');
  const aplicadas = new Set((await motor.query('SELECT nombre FROM migraciones', [])).rows.map((r) => r.nombre));
  const lista = [['000_schema.sql', path.join(dir, 'schema.sql')]];
  const dm = path.join(dir, 'migrations');
  if (fs.existsSync(dm)) for (const f of fs.readdirSync(dm).filter((x) => x.endsWith('.sql')).sort()) lista.push([f, path.join(dm, f)]);
  const nuevas = [];
  for (const [nombre, ruta] of lista) {
    if (aplicadas.has(nombre)) continue;
    try {
      let hecha = false;
      await motor.transaccion(async (m) => {
        // Candado por transaccion: varias instancias serverless pueden arrancar a la vez; solo una aplica cada migracion.
        await m.query('SELECT pg_advisory_xact_lock(7770001)', []);
        if ((await m.query('SELECT 1 FROM migraciones WHERE nombre = $1', [nombre])).rows.length) return;
        await m.exec(fs.readFileSync(ruta, 'utf8'));
        await m.query('INSERT INTO migraciones (nombre, aplicada_en) VALUES ($1, $2)', [nombre, new Date().toISOString()]);
        hecha = true;
      });
      if (!hecha) continue;
    } catch (e) { throw new Error(`Migracion ${nombre}: ${e.message}`); }
    nuevas.push(nombre);
  }
  return nuevas;
}

function motorPg(url) {
  const { Pool, types } = require('pg');
  types.setTypeParser(20, (v) => Number(v));   // BIGINT / COUNT(*)
  types.setTypeParser(1700, (v) => Number(v)); // NUMERIC (SUM/AVG)
  const u = new URL(url);
  const modo = u.searchParams.get('sslmode');
  u.searchParams.delete('sslmode');
  const local = ['localhost', '127.0.0.1', '::1'].includes(u.hostname);
  const ssl = modo === 'disable' || (local && !modo) ? false : { rejectUnauthorized: process.env.PG_SSL_STRICT === '1' };
  const pool = new Pool({ connectionString: u.toString(), ssl, max: 3, idleTimeoutMillis: 10000, connectionTimeoutMillis: 10000 });
  pool.on('error', (e) => console.error('[postgres] error en conexion inactiva:', e.message));
  const sobre = (c) => ({
    query: (sql, p) => c.query(sql, p),
    exec: (sql) => c.query(sql),
    transaccion: () => { throw new Error('transaccion anidada no soportada'); },
  });
  return {
    query: (sql, p) => pool.query(sql, p),
    exec: (sql) => pool.query(sql),
    async transaccion(fn) {
      const c = await pool.connect();
      try {
        await c.query('BEGIN');
        const r = await fn(sobre(c));
        await c.query('COMMIT');
        return r;
      } catch (e) { try { await c.query('ROLLBACK'); } catch { /* conexion perdida */ } throw e; }
      finally { c.release(); }
    },
    cerrar: () => pool.end(),
  };
}

// Abre la base. Con opciones.migrar aplica las migraciones pendientes (idempotente y con candado); tambien: scripts/migrar-pg.js.
async function abrir(url, opciones = {}) {
  const motor = motorPg(url);
  if (opciones.migrar) await migrar(motor);
  return crearAdaptador(motor);
}
module.exports = { abrir, crearAdaptador, migrar, traducir, motorPg };
