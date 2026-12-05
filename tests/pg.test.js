// Dialecto Postgres: traduccion de SQL y adaptador sobre Postgres real en memoria (pglite).
const test = require('node:test');
const assert = require('node:assert');
const { traducir } = require('../server/db/postgres');

test('traducir cambia ? por $n sin tocar literales', () => {
  assert.equal(traducir("SELECT * FROM t WHERE a = ? AND b = '¿?' AND c = ?"), "SELECT * FROM t WHERE a = $1 AND b = '¿?' AND c = $2");
});

test('adaptador pglite: run/get/all/tx y respaldar', async () => {
  const db = await require('../server/db/pglite').abrir();
  const r = await db.run("INSERT INTO campanas (codigo,nombre,costo) VALUES (?,?,?)", ['X1', 'Prueba', 5]);
  assert.equal(r.cambios, 1); // campanas no tiene columna id
  const u = await db.run('INSERT INTO usuarios (usuario,nombre,rol,hash,creado_en) VALUES (?,?,?,?,?)', ['u1', 'U', 'asesor', 'h', 'ahora']);
  assert.ok(u.ultimoId > 0);
  assert.equal((await db.get('SELECT COUNT(*) AS n FROM usuarios')).n, 1);
  await assert.rejects(db.tx(async (t) => { await t.run('DELETE FROM usuarios'); throw new Error('x'); }));
  assert.equal((await db.get('SELECT COUNT(*) AS n FROM usuarios')).n, 1); // rollback
  await assert.rejects(db.respaldar('x.db'), (e) => e.estado === 501);
  await db.cerrar();
});
