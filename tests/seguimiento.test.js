const test = require('node:test');
const assert = require('node:assert/strict');
process.env.OTP_ENABLED = 'false'; process.env.ANTIBOT_ENABLED = 'false'; // la seguridad 2FA/anti-bot se prueba en seguridad.test.js
process.env.SEED_ASESOR_PASSWORD = 'AsesorTest#1';
process.env.SEED_GERENCIA_PASSWORD = 'GerenciaTest#1';
process.env.MAIL_MODE = 'log'; process.env.AI_MODE = 'mock'; process.env.REPORT_TOKEN = 'tok-reporte';
const { abrir } = require('../server/db');
const { sembrar } = require('../server/seed');
const { crearApp } = require('../server/app');
const seg = require('../server/services/seguimiento');

let srv; let base; let db; let ger; let ase;
test.before(async () => {
  db = await abrir(':memory:'); await sembrar(db);
  srv = crearApp(db).listen(0); base = `http://127.0.0.1:${srv.address().port}`;
  ger = (await login('gerencia1', 'GerenciaTest#1')).cookie; ase = (await login('asesor1', 'AsesorTest#1')).cookie;
});
test.after(() => { srv.close(); db.cerrar(); });

async function api(ruta, { metodo = 'GET', cuerpo, cookie, headers } = {}) {
  const r = await fetch(base + ruta, { method: metodo, headers: { ...(cuerpo ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  return { estado: r.status, j, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
}
const login = (usuario, clave) => api('/api/auth/login', { metodo: 'POST', cuerpo: { usuario, clave } });
const sol = (o = {}) => ({ nombre: 'Taller Prueba', email: 'taller@example.com', tipo_cliente: 'taller_recurrente', canal: 'web', referencia_id: 2, cantidad: 1, acepta_ley1581: true, acepta_seguimiento: true, ...o });
const nueva = async (o) => { const r = await api('/api/solicitudes', { metodo: 'POST', cuerpo: sol(o) }); return db.get('SELECT * FROM cotizaciones WHERE codigo=?', [r.j.codigo]); };

test('maximo 2 recordatorios, con version A/B guardada y enlace de baja firmado', async () => {
  const c = await nueva();
  const a = await api(`/api/cotizaciones/${c.id}/seguimiento`, { metodo: 'POST', cookie: ase });
  assert.equal(a.estado, 200); assert.ok(['A', 'B'].includes(a.j.version));
  assert.equal((await api(`/api/cotizaciones/${c.id}/seguimiento`, { metodo: 'POST', cookie: ase })).estado, 200);
  assert.equal((await api(`/api/cotizaciones/${c.id}/seguimiento`, { metodo: 'POST', cookie: ase })).estado, 409);
  assert.equal((await db.get('SELECT COUNT(*) n FROM seguimientos WHERE cotizacion_id=?', [c.id])).n, 2);
  const m = await db.get("SELECT cuerpo FROM correos WHERE cotizacion_id=? AND asunto LIKE 'Recordatorio%'", [c.id]);
  assert.match(m.cuerpo, /\/baja\.html\?t=[\w-]+\.[\w-]+/);
});

test('baja con token valido detiene recordatorios; token invalido se rechaza; codigo sigue funcionando', async () => {
  const c = await nueva();
  const malo = await api('/api/baja', { metodo: 'POST', cuerpo: { token: seg.tokenBaja(c.codigo) + 'x' } });
  assert.equal(malo.estado, 400);
  assert.equal((await api('/api/baja', { metodo: 'POST', cuerpo: { token: 'abc.def' } })).estado, 400);
  assert.equal((await db.get('SELECT baja FROM cotizaciones WHERE id=?', [c.id])).baja, 0);
  assert.equal((await api('/api/baja', { metodo: 'POST', cuerpo: { token: seg.tokenBaja(c.codigo) } })).estado, 200);
  assert.equal((await api(`/api/cotizaciones/${c.id}/seguimiento`, { metodo: 'POST', cookie: ase })).estado, 403);
  const c2 = await nueva();
  assert.equal((await api('/api/baja', { metodo: 'POST', cuerpo: { codigo: c2.codigo } })).estado, 200);
});

test('no envia sin autorizacion de seguimiento', async () => {
  const c = await nueva({ acepta_seguimiento: false });
  assert.equal((await api(`/api/cotizaciones/${c.id}/seguimiento`, { metodo: 'POST', cookie: ase })).estado, 403);
  assert.equal((await db.get('SELECT COUNT(*) n FROM seguimientos WHERE cotizacion_id=?', [c.id])).n, 0);
});

test('tarea periodica: respeta el plazo configurable, la baja y el tope', async () => {
  await db.run('UPDATE cotizaciones SET baja = 1 WHERE 1=1'); // aisla de pruebas anteriores
  const c = await nueva({ email: 'tarea@example.com' });
  assert.equal((await api('/api/admin/tareas/ejecutar', { metodo: 'POST', cookie: ase })).estado, 403);
  assert.equal((await api('/api/admin/tareas/ejecutar', { metodo: 'POST', cookie: ger })).j.seguimientos_enviados, 0); // plazo 1440
  assert.equal((await api('/api/admin/configuracion', { metodo: 'PUT', cookie: ger, cuerpo: { plazo_seguimiento_min: 2 } })).estado, 200);
  await db.run('UPDATE cotizaciones SET respondida_en = ? WHERE id = ?', [new Date(Date.now() - 5 * 60e3).toISOString(), c.id]);
  assert.equal((await api('/api/admin/tareas/ejecutar', { metodo: 'POST', cookie: ger })).j.seguimientos_enviados, 1);
  assert.equal((await api('/api/admin/tareas/ejecutar', { metodo: 'POST', cookie: ger })).j.seguimientos_enviados, 0); // aun no vence el segundo plazo
  await db.run("UPDATE seguimientos SET enviado_en = ? WHERE cotizacion_id = ?", [new Date(Date.now() - 5 * 60e3).toISOString(), c.id]);
  assert.equal((await api('/api/admin/tareas/ejecutar', { metodo: 'POST', cookie: ger })).j.seguimientos_enviados, 1);
  await db.run("UPDATE seguimientos SET enviado_en = ? WHERE cotizacion_id = ?", [new Date(Date.now() - 9e6).toISOString(), c.id]);
  assert.equal((await api('/api/admin/tareas/ejecutar', { metodo: 'POST', cookie: ger })).j.seguimientos_enviados, 0); // tope de 2
});

test('el tablero cambia tras una cotizacion nueva y trae los 9 indicadores', async () => {
  const a = (await api('/api/tablero', { cookie: ase })).j;
  assert.equal(a.indicadores.length, 9);
  assert.ok(a.indicadores.every((i) => 'linea_base' in i && 'meta' in i && 'estado' in i));
  for (const c of await db.all('SELECT id, creada_en FROM cotizaciones WHERE respondida_en IS NOT NULL')) {
    await db.run('UPDATE cotizaciones SET respondida_en = ? WHERE id = ?', [new Date(Date.parse(c.creada_en) + 120 * 60000).toISOString(), c.id]);
  }
  await nueva({ referencia_id: 4, cantidad: 1 }); // sin existencias: queda pendiente
  const b = (await api('/api/tablero', { cookie: ase })).j;
  assert.equal(b.totales.cotizaciones, a.totales.cotizaciones + 1);
  const t = (x) => x.indicadores.find((i) => i.id === 'tiempo_respuesta').valor;
  assert.notEqual(t(a), t(b));
});

test('reporte Power BI incluye cotizaciones, campanas e inventario', async () => {
  const r = await api('/api/reporte', { headers: { 'X-Report-Token': 'tok-reporte' } });
  assert.equal(r.estado, 200);
  assert.ok(r.j.cotizaciones.length > 0 && 'tiempo_respuesta_min' in r.j.cotizaciones[0] && 'version_ab' in r.j.cotizaciones[0]);
  assert.ok(Array.isArray(r.j.campanas) && Array.isArray(r.j.inventario_detalle));
  assert.ok(!('email' in r.j.cotizaciones[0]));
});

test('RFM prohibido a asesor, permitido a gerencia', async () => {
  assert.equal((await api('/api/rfm', { cookie: ase })).estado, 403);
  assert.equal((await api('/api/rfm')).estado, 401);
  const c = await nueva({ email: 'rfm@example.com' });
  assert.equal((await api(`/api/cotizaciones/${c.id}/cerrar`, { metodo: 'POST', cookie: ase, cuerpo: { resultado: 'ganada', motivo: 'venta_concretada' } })).estado, 200);
  const r = await api('/api/rfm', { cookie: ger });
  assert.equal(r.estado, 200);
  const k = r.j.clientes.find((x) => x.email === 'rfm@example.com');
  assert.equal(k.frecuencia, 1); assert.equal(k.segmento, 'nuevo');
  const lista = await api('/api/cotizaciones', { cookie: ase });
  assert.ok(!JSON.stringify(lista.j).includes('segmento_rfm'));
});

test('administracion: solo gerencia; usuarios, auditoria con filtros y configuracion sin claves', async () => {
  for (const ruta of ['/api/admin/usuarios', '/api/admin/auditoria', '/api/admin/respaldos', '/api/admin/configuracion']) assert.equal((await api(ruta, { cookie: ase })).estado, 403);
  const n = await api('/api/admin/usuarios', { metodo: 'POST', cookie: ger, cuerpo: { usuario: 'nuevo1', nombre: 'Nuevo Asesor', rol: 'asesor', clave: 'ClaveNueva#9' } });
  assert.equal(n.estado, 201);
  assert.equal((await login('nuevo1', 'ClaveNueva#9')).estado, 200);
  assert.equal((await api(`/api/admin/usuarios/${n.j.id}`, { metodo: 'PUT', cookie: ger, cuerpo: { activo: false } })).estado, 200);
  assert.equal((await login('nuevo1', 'ClaveNueva#9')).estado, 401);
  assert.equal((await api(`/api/admin/usuarios/${n.j.id}`, { metodo: 'PUT', cookie: ger, cuerpo: { rol: 'cliente' } })).estado, 400);
  const au = await api('/api/admin/auditoria?usuario=gerencia1&desde=2000-01-01', { cookie: ger });
  const f = au.j.find((x) => x.accion === 'actualizar_usuario');
  assert.deepEqual(f.antes, { rol: 'asesor', activo: true }); assert.deepEqual(f.despues, { rol: 'asesor', activo: false });
  assert.equal((await api('/api/admin/auditoria?usuario=nadie', { cookie: ger })).j.length, 0);
  assert.equal((await api('/api/admin/configuracion', { metodo: 'PUT', cookie: ger, cuerpo: { GEMINI_API_KEY: 'x' } })).estado, 400);
  assert.ok(!JSON.stringify((await api('/api/admin/configuracion', { cookie: ger })).j).match(/key|pass/i));
  await api('/api/admin/respaldo', { metodo: 'POST', cookie: ger });
  const rs = await api('/api/admin/respaldos', { cookie: ger });
  assert.ok(rs.j.length >= 1);
  assert.equal((await api('/api/admin/respaldos/..%2Fpackage.json', { cookie: ger })).estado >= 400, true);
});

test('alerta de ROAS por correo cuando cae bajo el umbral', async () => {
  await db.run("INSERT INTO campanas (codigo,nombre,costo) VALUES ('TST-ROAS','Prueba ROAS',1000000) ON CONFLICT(codigo) DO UPDATE SET costo=1000000");
  const r = await api('/api/campanas/resumen', { cookie: ger });
  const k = r.j.find((x) => x.codigo === 'TST-ROAS');
  assert.equal(k.bajo_umbral, true); assert.equal(k.escenario_menos_20.inversion, 800000);
  assert.ok(await db.get("SELECT 1 x FROM correos WHERE asunto LIKE '%TST-ROAS%'"));
  assert.equal((await api('/api/campanas/resumen', { cookie: ase })).estado, 403);
});

test('procesar seguimiento vencido: con token o gerencia, respeta autorizacion y tope de 2', async () => {
  const p = await api('/api/admin/configuracion', { metodo: 'PUT', cookie: ger, cuerpo: { plazo_seguimiento_min: 1 } });
  assert.equal(p.estado, 200);
  const ok = await nueva({ email: 'auto1@example.com' }); const sin = await nueva({ email: 'auto2@example.com', acepta_seguimiento: false });
  await db.run("UPDATE cotizaciones SET respondida_en='2000-01-01T00:00:00.000Z' WHERE id IN (?,?)", [ok.id, sin.id]);
  assert.equal((await api('/api/seguimiento/procesar', { metodo: 'POST' })).estado, 401);
  assert.equal((await api('/api/seguimiento/procesar', { metodo: 'POST', cookie: ase })).estado, 403);
  const r = await api('/api/seguimiento/procesar', { metodo: 'POST', headers: { 'X-Report-Token': 'tok-reporte' } });
  assert.equal(r.estado, 200); assert.ok(r.j.enviados >= 1);
  assert.equal((await db.get('SELECT COUNT(*) n FROM seguimientos WHERE cotizacion_id=?', [ok.id])).n, 1);
  assert.equal((await db.get('SELECT COUNT(*) n FROM seguimientos WHERE cotizacion_id=?', [sin.id])).n, 0);
  assert.equal((await api('/api/seguimiento/procesar', { headers: { Authorization: 'Bearer tok-reporte' } })).estado, 200);
});

test('tick publico: envia solo lo vencido y permitido, sin devolver datos', async () => {
  const ok = await nueva({ email: 'tick1@example.com' }); const sin = await nueva({ email: 'tick2@example.com', acepta_seguimiento: false });
  await db.run("UPDATE cotizaciones SET respondida_en='2000-01-01T00:00:00.000Z' WHERE id IN (?,?)", [ok.id, sin.id]);
  const r = await api('/api/seguimiento/tick', { metodo: 'POST' });
  assert.equal(r.estado, 202); assert.deepEqual(r.j, { ok: true });
  assert.equal((await db.get('SELECT COUNT(*) n FROM seguimientos WHERE cotizacion_id=?', [ok.id])).n, 1);
  assert.equal((await db.get('SELECT COUNT(*) n FROM seguimientos WHERE cotizacion_id=?', [sin.id])).n, 0);
});
