// POST /api/politica/aceptar: casilla obligatoria de la Política de tratamiento de datos en el cuadro «Ingresar».
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.OTP_ENABLED = 'false'; process.env.ANTIBOT_ENABLED = 'false'; // 2FA y anti-bot se prueban en seguridad.test.js
process.env.SEED_ASESOR_PASSWORD = 'AsesorTest#1';
process.env.SEED_GERENCIA_PASSWORD = 'GerenciaTest#1';
process.env.MAIL_MODE = 'log'; process.env.AI_MODE = 'mock';
const { abrir } = require('../server/db');
const { sembrar } = require('../server/seed');
const { crearApp } = require('../server/app');

let srv; let base; let db;
test.before(async () => {
  db = await abrir(':memory:'); await sembrar(db);
  srv = crearApp(db).listen(0); base = `http://127.0.0.1:${srv.address().port}`;
});
test.after(() => { srv.close(); db.cerrar(); });

async function api(ruta, { metodo = 'GET', cuerpo, cookie, cabeceras = {} } = {}) {
  const r = await fetch(base + ruta, { method: metodo, headers: { ...(cuerpo ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}), ...cabeceras }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  return { estado: r.status, j, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
}
const registro = async (n) => (await api('/api/cuenta/registro', { metodo: 'POST', cuerpo: { nombre: `Cliente ${n}`, email: `pol${n}@example.com`, clave: 'Clave1234', acepta_ley1581: true } })).cookie;
const aceptar = (cookie, cuerpo = { version: '1.0' }) => api('/api/politica/aceptar', { metodo: 'POST', cookie, cuerpo });
const filas = async (correo) => db.all("SELECT k.tipo, k.aceptado, k.version, k.fecha_baja FROM consentimientos k JOIN clientes c ON c.id = k.cliente_id WHERE c.correo = ? AND k.tipo = 'datos' ORDER BY k.id", [correo]);

test('sin sesión responde 401 y no guarda nada', async () => {
  const antes = (await db.get('SELECT COUNT(*) n FROM consentimientos')).n;
  assert.equal((await aceptar(null)).estado, 401);
  assert.equal((await db.get('SELECT COUNT(*) n FROM consentimientos')).n, antes);
});

test('cliente: guarda la aceptación con versión, la audita y no la repite si ya está vigente', async () => {
  const cookie = await registro(1);
  assert.deepEqual((await filas('pol1@example.com')).map((f) => f.version), [null]); // la del registro (Ley 1581)
  const r = await aceptar(cookie);
  assert.equal(r.estado, 200); assert.deepEqual(r.j, { ok: true, registrado: true, version: '1.0' });
  const f = await filas('pol1@example.com');
  assert.equal(f.length, 2); assert.equal(Number(f[1].aceptado), 1); assert.equal(f[1].version, '1.0'); assert.equal(f[1].fecha_baja, null);
  const a = await db.get("SELECT detalle FROM auditoria WHERE accion = 'aceptar_politica' AND usuario = 'pol1@example.com'");
  assert.deepEqual(JSON.parse(a.detalle), { version: '1.0' });
  const otra = await aceptar(cookie);
  assert.equal(otra.estado, 200); assert.equal(otra.j.registrado, false);
  assert.equal((await filas('pol1@example.com')).length, 2);
});

test('versión obligatoria y conocida (400)', async () => {
  const cookie = await registro(2);
  assert.equal((await aceptar(cookie, {})).estado, 400);
  assert.equal((await aceptar(cookie, { version: '9.9' })).estado, 400);
  assert.equal((await aceptar(cookie, { version: 1 })).estado, 400);
  assert.equal((await filas('pol2@example.com')).length, 1);
});

test('equipo sin ficha de cliente: responde ok sin registrar', async () => {
  const cookie = (await api('/api/auth/login', { metodo: 'POST', cuerpo: { usuario: 'asesor1', clave: 'AsesorTest#1' } })).cookie;
  const antes = (await db.get('SELECT COUNT(*) n FROM consentimientos')).n;
  const r = await aceptar(cookie);
  assert.equal(r.estado, 200); assert.deepEqual(r.j, { ok: true, registrado: false, version: '1.0' });
  assert.equal((await db.get('SELECT COUNT(*) n FROM consentimientos')).n, antes);
});

test('después de retirar la autorización de datos, aceptar de nuevo deja una fila vigente', async () => {
  const cookie = await registro(3);
  await aceptar(cookie);
  assert.equal((await api('/api/mis-consentimientos/datos/retirar', { metodo: 'POST', cookie })).estado, 200);
  assert.equal((await aceptar(cookie)).j.registrado, true);
  const vig = (await api('/api/mis-consentimientos', { cookie })).j.vigentes.find((x) => x.tipo === 'datos');
  assert.equal(vig.aceptado, true);
});

test('otro origen no puede registrar la aceptación (CSRF, 403)', async () => {
  const cookie = await registro(4);
  assert.equal((await api('/api/politica/aceptar', { metodo: 'POST', cookie, cuerpo: { version: '1.0' }, cabeceras: { Origin: 'https://otro.example' } })).estado, 403);
  assert.equal((await filas('pol4@example.com')).length, 1);
});
