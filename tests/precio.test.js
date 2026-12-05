const test = require('node:test');
const assert = require('node:assert/strict');
process.env.OTP_ENABLED = 'false'; process.env.ANTIBOT_ENABLED = 'false'; // la seguridad 2FA/anti-bot se prueba en seguridad.test.js
process.env.SEED_ASESOR_PASSWORD = 'AsesorTest#1';
process.env.SEED_GERENCIA_PASSWORD = 'GerenciaTest#1';
process.env.MAIL_MODE = 'log'; process.env.AI_MODE = 'mock';
const { abrir } = require('../server/db/sqlite');
const { sembrar } = require('../server/seed');
const { crearApp } = require('../server/app');
const { calcularPrecio } = require('../server/services/precio');

let srv; let base; let db;
test.before(async () => { db = abrir(':memory:'); await sembrar(db); srv = crearApp(db).listen(0); base = `http://127.0.0.1:${srv.address().port}`; });
test.after(() => { srv.close(); db.cerrar(); });

async function api(ruta, { metodo = 'GET', cuerpo, cookie } = {}) {
  const r = await fetch(base + ruta, { method: metodo, headers: { ...(cuerpo ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  return { estado: r.status, j, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
}
const login = (usuario, clave) => api('/api/auth/login', { metodo: 'POST', cuerpo: { usuario, clave } });

// Referencia 1: precio 98.000, costo 68.600, piso (margen 15 %) 78.890.
const casos = [
  ['taller recurrente, sin oferta (precio de lista)', { tipo_cliente: 'taller_recurrente', fecha: '2026-06-01' }, 98000],
  ['particular (+10 %)', { tipo_cliente: 'particular', fecha: '2026-06-01' }, 107800],
  ['taller con crédito (+5 %) y segmento campeón (-5 %)', { tipo_cliente: 'taller_credito', segmento: 'campeon', fecha: '2026-06-01' }, 97755],
  ['taller recurrente con oferta de inauguración (-10 %)', { tipo_cliente: 'taller_recurrente', fecha: '2026-01-15' }, 88200],
  ['particular + campeón + oferta', { tipo_cliente: 'particular', segmento: 'campeon', fecha: '2026-01-15' }, 98000 * 1.1 * 0.95 * 0.9],
];
for (const [nombre, p, esperado] of casos) {
  test(`precio: ${nombre}`, async () => {
    const r = await calcularPrecio(db, { referencia: 1, ...p });
    assert.equal(r.precio, Math.round(esperado)); assert.equal(r.piso_aplicado, false);
  });
}

test('ninguna regla rompe el margen mínimo: se aplica el precio mínimo y se marca', async () => {
  await db.run("INSERT INTO reglas_precio (tipo,aplica_a,porcentaje,activa) VALUES ('segmento','liquidacion',-60,1)");
  const r = await calcularPrecio(db, { referencia: 1, tipo_cliente: 'taller_recurrente', segmento: 'liquidacion', fecha: '2026-01-15' });
  assert.equal(r.piso, 78890); assert.equal(r.precio, 78890); assert.equal(r.piso_aplicado, true);
  for (const ref of await db.all('SELECT id, costo FROM referencias')) {
    const x = await calcularPrecio(db, { referencia: ref.id, tipo_cliente: 'taller_recurrente', segmento: 'liquidacion', fecha: '2026-01-15' });
    assert.ok(x.precio >= ref.costo * 1.15);
  }
});

test('la cotización usa calcularPrecio y la venta ganada registra movimiento de inventario', async () => {
  const s = await api('/api/solicitudes', { metodo: 'POST', cuerpo: { nombre: 'Cliente Particular', email: 'p@example.com', tipo_cliente: 'particular', canal: 'web', referencia_id: 2, cantidad: 1, acepta_ley1581: true } });
  assert.equal(s.j.precio_unitario, 26400);
  const c = await db.get('SELECT id FROM cotizaciones WHERE codigo = ?', [s.j.codigo]);
  const a = await login('asesor1', 'AsesorTest#1');
  const r = await api(`/api/cotizaciones/${c.id}/cerrar`, { metodo: 'POST', cookie: a.cookie, cuerpo: { resultado: 'ganada', motivo: 'precio' } });
  assert.equal(r.estado, 200);
  const m = await db.get('SELECT * FROM movimientos_inventario WHERE referencia_id = 2');
  assert.equal(m.tipo, 'venta'); assert.equal(m.cantidad, -1); assert.equal(m.usuario, 'asesor1');
});

test('permisos: asesor recibe 403 al cambiar precio, reglas y parámetros', async () => {
  const a = await login('asesor1', 'AsesorTest#1');
  assert.equal((await api('/api/referencias/1/precio', { metodo: 'PUT', cookie: a.cookie, cuerpo: { precio: 100000 } })).estado, 403);
  assert.equal((await api('/api/referencias/1/costo', { metodo: 'PUT', cookie: a.cookie, cuerpo: { costo: 1000 } })).estado, 403);
  assert.equal((await api('/api/parametros', { cookie: a.cookie })).estado, 403);
  assert.equal((await api('/api/precio/simular?referencia_id=1', { cookie: a.cookie })).estado, 403);
});

test('gerencia: valida el margen mínimo con motivo claro, cambia parámetros y simula', async () => {
  const g = await login('gerencia1', 'GerenciaTest#1');
  const mal = await api('/api/referencias/3/precio', { metodo: 'PUT', cookie: g.cookie, cuerpo: { precio: 1000 } });
  assert.equal(mal.estado, 400); assert.match(mal.j.error, /margen mínimo de 15 %/);
  assert.equal((await api('/api/referencias/3/costo', { metodo: 'PUT', cookie: g.cookie, cuerpo: { costo: 400000 } })).estado, 400);
  assert.equal((await api('/api/parametros', { metodo: 'PUT', cookie: g.cookie, cuerpo: { margen_minimo: 20 } })).estado, 200);
  const sim = await api('/api/precio/simular?referencia_id=1&tipo_cliente=particular', { cookie: g.cookie });
  assert.equal(sim.j.margen_minimo, 20); assert.equal(sim.j.piso, Math.ceil(68600 * 1.2));
  assert.equal((await api('/api/reglas-precio', { metodo: 'POST', cookie: g.cookie, cuerpo: { tipo: 'oferta', aplica_a: 'todas', porcentaje: -5, fecha_inicio: '2026-03-01', fecha_fin: '2026-02-01' } })).estado, 400);
  assert.ok((await db.get("SELECT 1 x FROM auditoria WHERE accion='cambiar_parametros'")));
});

test('ficha de catálogo: sin existencias exactas y sin tapar /catalogo/filtros', async () => {
  const f = await api('/api/catalogo/1');
  assert.equal(f.estado, 200); assert.ok(f.j.descripcion); assert.ok(!('existencias' in f.j)); assert.equal(typeof f.j.disponible, 'boolean');
  assert.equal((await api('/api/catalogo/9999')).estado, 404);
  const fl = await api('/api/catalogo/filtros'); assert.equal(fl.estado, 200); assert.ok(Array.isArray(fl.j));
});
