// Cotizaciones por dispositivo: cookie firmada cs_cot, solo con consentimiento cs_cookies=todas.
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.OTP_ENABLED = 'false'; process.env.ANTIBOT_ENABLED = 'false';
process.env.SEED_ASESOR_PASSWORD = 'AsesorTest#1'; process.env.SEED_GERENCIA_PASSWORD = 'GerenciaTest#1';
process.env.MAIL_MODE = 'log'; process.env.AI_MODE = 'mock';
const { abrir } = require('../server/db');
const { sembrar } = require('../server/seed');
const { crearApp } = require('../server/app');

let srv; let base; let db;
test.before(async () => { db = await abrir(':memory:'); await sembrar(db); srv = crearApp(db).listen(0); base = `http://127.0.0.1:${srv.address().port}`; });
test.after(() => { srv.close(); db.cerrar(); });

let ipN = 0; // IP distinta por llamada: el limitador de POST /solicitudes es por IP (trust proxy = 1)
async function api(ruta, { metodo = 'GET', cuerpo, cookie } = {}) {
  const r = await fetch(base + ruta, { method: metodo, headers: { 'X-Forwarded-For': `10.9.${Math.floor(++ipN / 250)}.${ipN % 250 + 1}`, ...(cuerpo ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  return { estado: r.status, j, sc: r.headers.getSetCookie() };
}
const sol = (o = {}) => ({ nombre: 'Visitante', email: 'v@example.com', tipo_cliente: 'particular', canal: 'web', referencia_id: 2, cantidad: 1, acepta_ley1581: true, ...o });
const crear = (cookie) => api('/api/solicitudes', { metodo: 'POST', cuerpo: sol(), cookie });
const valorCot = (sc) => (sc.find((c) => c.startsWith('cs_cot=')) || '').split(';')[0];

test('con cs_cookies=todas la cotizacion aparece en la lista del dispositivo; la cookie no lleva PII', async () => {
  const r = await crear('cs_cookies=todas');
  assert.equal(r.estado, 201);
  const sc = r.sc.find((c) => c.startsWith('cs_cot='));
  assert.match(sc, /HttpOnly/); assert.match(sc, /SameSite=Strict/); assert.match(sc, /Path=\//); assert.match(sc, /Max-Age=7776000/);
  const cot = valorCot(r.sc);
  const cuerpo = JSON.parse(Buffer.from(decodeURIComponent(cot.slice(7)).split('.')[0], 'base64url').toString());
  assert.deepEqual(cuerpo.c, [r.j.codigo]);
  assert.ok(!/Visitante|v@example|total|precio/i.test(JSON.stringify(cuerpo)));
  const l = await api('/api/mis-cotizaciones-dispositivo', { cookie: `cs_cookies=todas; ${cot}` });
  assert.equal(l.estado, 200); assert.equal(l.j.length, 1);
  assert.equal(l.j[0].codigo, r.j.codigo);
  for (const k of ['lineas', 'total', 'estado', 'creada_en', 'vigencia_hasta']) assert.ok(k in l.j[0], k);
  assert.ok(!JSON.stringify(l.j).includes('v@example.com'));
  const d = await api(`/api/mis-cotizaciones-dispositivo/${r.j.codigo}`, { cookie: `cs_cookies=todas; ${cot}` });
  assert.equal(d.estado, 200); assert.ok(Array.isArray(d.j.linea_de_tiempo)); assert.equal(d.j.linea_de_tiempo[0].evento, 'solicitada');
});

test('con "necesarias" o sin elección no se crea cs_cot y la solicitud funciona igual', async () => {
  for (const c of ['cs_cookies=necesarias', undefined]) {
    const r = await crear(c);
    assert.equal(r.estado, 201); assert.ok(r.j.codigo);
    assert.equal(valorCot(r.sc), '');
    assert.equal((await api(`/api/solicitudes/${r.j.codigo}`)).estado, 200); // sigue consultable por código
  }
  assert.deepEqual((await api('/api/mis-cotizaciones-dispositivo')).j, []);
});

test('la lista conserva el orden (más reciente primero) y se limita a 20 códigos', async () => {
  let cookie = 'cs_cookies=todas'; let ult;
  for (let i = 0; i < 22; i++) { const r = await crear(cookie); ult = r; cookie = `cs_cookies=todas; ${valorCot(r.sc)}`; }
  const l = await api('/api/mis-cotizaciones-dispositivo', { cookie });
  assert.equal(l.j.length, 20); assert.equal(l.j[0].codigo, ult.j.codigo);
});

test('cookie alterada, reordenada, con firma ajena o sin firma → lista vacía y detalle 404', async () => {
  const a = await crear('cs_cookies=todas'); const b = await crear('cs_cookies=todas');
  const ca = decodeURIComponent(valorCot(a.sc).slice(7)); const cb = decodeURIComponent(valorCot(b.sc).slice(7));
  const [cuerpoB] = cb.split('.');
  const forjado = Buffer.from(JSON.stringify({ c: [a.j.codigo, b.j.codigo], exp: Date.now() + 1e9 })).toString('base64url');
  const casos = [`${cuerpoB}.${ca.split('.')[1]}`, `${forjado}.${ca.split('.')[1]}`, forjado, `${forjado}.`, `${ca}x`, 'basura', `${ca}.extra`, '%E0%A4%A'];
  for (const val of casos) {
    const ck = `cs_cookies=todas; cs_cot=${val}`;
    assert.deepEqual((await api('/api/mis-cotizaciones-dispositivo', { cookie: ck })).j, [], val);
    assert.equal((await api(`/api/mis-cotizaciones-dispositivo/${a.j.codigo}`, { cookie: ck })).estado, 404);
  }
});

test('el detalle de un código ajeno es 404 aunque se conozca; sin consentimiento también', async () => {
  const mia = await crear('cs_cookies=todas'); const ajena = await crear('cs_cookies=todas');
  const ck = `cs_cookies=todas; ${valorCot(mia.sc)}`;
  assert.equal((await api(`/api/mis-cotizaciones-dispositivo/${ajena.j.codigo}`, { cookie: ck })).estado, 404);
  assert.equal((await api(`/api/mis-cotizaciones-dispositivo/${mia.j.codigo}`, { cookie: ck })).estado, 200);
  assert.equal((await api('/api/mis-cotizaciones-dispositivo/%27%20OR%201%3D1', { cookie: ck })).estado, 404);
  // El consentimiento retirado: aunque la cookie siga, no se muestra y el servidor la borra.
  const sinc = await api('/api/mis-cotizaciones-dispositivo', { cookie: `cs_cookies=necesarias; ${valorCot(mia.sc)}` });
  assert.deepEqual(sinc.j, []); assert.match(sinc.sc.join(';'), /cs_cot=;.*Max-Age=0/);
  assert.equal((await api(`/api/mis-cotizaciones-dispositivo/${mia.j.codigo}`, { cookie: `cs_cookies=necesarias; ${valorCot(mia.sc)}` })).estado, 404);
});

test('DELETE borra la cookie, queda auditado y respeta la verificación de origen', async () => {
  const r = await crear('cs_cookies=todas');
  const ck = `cs_cookies=todas; ${valorCot(r.sc)}`;
  const d = await api('/api/mis-cotizaciones-dispositivo', { metodo: 'DELETE', cookie: ck });
  assert.equal(d.estado, 200); assert.match(d.sc.join(';'), /cs_cot=;.*Max-Age=0/);
  assert.ok(await db.get("SELECT 1 x FROM auditoria WHERE accion = 'olvidar_dispositivo'"));
  const ajeno = await fetch(`${base}/api/mis-cotizaciones-dispositivo`, { method: 'DELETE', headers: { Origin: 'https://evil.example', Cookie: ck } });
  assert.equal(ajeno.status, 403);
});

test('no se mezcla con /api/mis-cotizaciones (cuenta): sin sesión sigue siendo 401', async () => {
  const r = await crear('cs_cookies=todas');
  assert.equal((await api('/api/mis-cotizaciones', { cookie: `cs_cookies=todas; ${valorCot(r.sc)}` })).estado, 401);
});
