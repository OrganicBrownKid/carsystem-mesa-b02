const test = require('node:test');
const assert = require('node:assert/strict');
process.env.OTP_ENABLED = 'false'; process.env.ANTIBOT_ENABLED = 'false'; // 2FA/anti-bot se prueban en seguridad.test.js
process.env.SEED_ASESOR_PASSWORD = 'AsesorTest#1';
process.env.SEED_GERENCIA_PASSWORD = 'GerenciaTest#1';
process.env.MAIL_MODE = 'log'; process.env.AI_MODE = 'mock';
const { abrir } = require('../server/db/sqlite');
const { sembrar } = require('../server/seed');
const { crearApp } = require('../server/app');

let srv; let base; let db;
test.before(async () => { db = abrir(':memory:'); await sembrar(db); srv = crearApp(db).listen(0); base = `http://127.0.0.1:${srv.address().port}`; });
test.after(() => { srv.close(); db.cerrar(); });

async function api(ruta, { metodo = 'GET', cuerpo, cookie } = {}) {
  const r = await fetch(base + ruta, { method: metodo, headers: { ...(cuerpo ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  return { estado: r.status, j, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
}
const login = async (u, c) => (await api('/api/auth/login', { metodo: 'POST', cuerpo: { usuario: u, clave: c } }));
const sol = (o = {}) => ({ nombre: 'Taller Uno', email: 'uno@example.com', tipo_cliente: 'particular', canal: 'web', referencia_id: 2, cantidad: 1, acepta_ley1581: true, ...o });

test('cierre ganada guarda venta_cruzada; perdida la deja en 0', async () => {
  const ases = (await login('asesor1', 'AsesorTest#1')).cookie;
  const a = (await api('/api/solicitudes', { metodo: 'POST', cuerpo: sol() })).j.codigo;
  const b = (await api('/api/solicitudes', { metodo: 'POST', cuerpo: sol({ email: 'dos@example.com' }) })).j.codigo;
  const ida = (await db.get('SELECT id FROM cotizaciones WHERE codigo = ?', [a])).id; const idb = (await db.get('SELECT id FROM cotizaciones WHERE codigo = ?', [b])).id;
  assert.equal((await api(`/api/cotizaciones/${ida}/cerrar`, { metodo: 'POST', cookie: ases, cuerpo: { resultado: 'ganada', motivo: 'venta_concretada', venta_cruzada: true } })).estado, 200);
  assert.equal((await api(`/api/cotizaciones/${idb}/cerrar`, { metodo: 'POST', cookie: ases, cuerpo: { resultado: 'perdida', motivo: 'precio', venta_cruzada: true } })).estado, 200);
  assert.equal((await db.get('SELECT venta_cruzada v FROM cotizaciones WHERE id = ?', [ida])).v, 1);
  assert.equal((await db.get('SELECT venta_cruzada v FROM cotizaciones WHERE id = ?', [idb])).v, 0);
});

test('el login general rechaza usuarios desactivados', async () => {
  const ger = (await login('gerencia1', 'GerenciaTest#1')).cookie;
  await api('/api/admin/usuarios', { metodo: 'POST', cookie: ger, cuerpo: { usuario: 'asesor9', nombre: 'Asesor Nueve', rol: 'asesor', clave: 'Clave12345' } });
  assert.equal((await login('asesor9', 'Clave12345')).estado, 200);
  await db.run('UPDATE usuarios SET activo = 0 WHERE usuario = ?', ['asesor9']); // solo activo = 0, sin tocar el hash
  assert.equal((await login('asesor9', 'Clave12345')).estado, 401);
});

test('ajustar existencias registra un movimiento tipo ajuste', async () => {
  const ger = (await login('gerencia1', 'GerenciaTest#1')).cookie;
  const antes = (await db.get('SELECT existencias e FROM referencias WHERE id = 3')).e;
  const r = await api('/api/referencias/3/existencias', { metodo: 'PUT', cookie: ger, cuerpo: { existencias: antes + 5, motivo: 'Conteo físico' } });
  assert.equal(r.estado, 200);
  const m = await db.get("SELECT * FROM movimientos_inventario WHERE referencia_id = 3 AND tipo = 'ajuste'");
  assert.equal(m.cantidad, 5); assert.equal(m.motivo, 'Conteo físico');
});

test('crear lee dias_vigencia de parametros', async () => {
  const ger = (await login('gerencia1', 'GerenciaTest#1')).cookie;
  assert.equal((await api('/api/parametros', { metodo: 'PUT', cookie: ger, cuerpo: { dias_vigencia: 10 } })).estado, 200);
  const c = (await api('/api/solicitudes', { metodo: 'POST', cuerpo: sol({ email: 'tres@example.com' }) })).j;
  const dias = Math.round((new Date(c.vigencia_hasta) - Date.now()) / 864e5);
  assert.equal(dias, 10);
});

test('GET /api/oferta: la oferta vigente o 404; endpoints reales de la tienda responden', async () => {
  const ger = (await login('gerencia1', 'GerenciaTest#1')).cookie;
  await db.run("UPDATE reglas_precio SET activa = 0 WHERE tipo = 'oferta'");
  assert.equal((await api('/api/oferta')).estado, 404);
  await api('/api/reglas-precio', { metodo: 'POST', cookie: ger, cuerpo: { tipo: 'oferta', aplica_a: 'todas', porcentaje: -10, fecha_fin: '2999-12-31' } });
  const o = await api('/api/oferta');
  assert.equal(o.estado, 200); assert.match(o.j.titulo, /10 %/); assert.equal(o.j.hasta, '2999-12-31');
  assert.ok(Array.isArray((await api('/api/ayuda/preguntas')).j));
  assert.equal((await api('/api/catalogo/1')).estado, 200);
});
