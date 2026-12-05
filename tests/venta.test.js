// Flujo de venta: enlace firmado, aceptacion (enlace, correo, asesor), pago confirmado, despacho y lectura de respuestas.
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.OTP_ENABLED = 'false'; process.env.ANTIBOT_ENABLED = 'false';
process.env.SEED_ASESOR_PASSWORD = 'AsesorTest#1';
process.env.SEED_GERENCIA_PASSWORD = 'GerenciaTest#1';
process.env.MAIL_MODE = 'log'; process.env.AI_MODE = 'mock';
const { abrir } = require('../server/db');
const { sembrar } = require('../server/seed');
const { crearApp } = require('../server/app');
const venta = require('../server/services/venta');
const buzon = require('../server/services/buzon');

let srv; let base; let db; let ases; let ger;
test.before(async () => {
  db = await abrir(':memory:'); await sembrar(db); srv = crearApp(db).listen(0); base = `http://127.0.0.1:${srv.address().port}`;
  ases = (await login('asesor1', 'AsesorTest#1')).cookie; ger = (await login('gerencia1', 'GerenciaTest#1')).cookie;
});
test.after(() => { srv.close(); db.cerrar(); });

async function api(ruta, { metodo = 'GET', cuerpo, cookie, headers } = {}) {
  const r = await fetch(base + ruta, { method: metodo, headers: { ...(cuerpo ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  return { estado: r.status, j, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
}
function login(usuario, clave) { return api('/api/auth/login', { metodo: 'POST', cuerpo: { usuario, clave } }); }
let n = 0;
// Cotizacion respondida automaticamente (referencia 2 tiene existencias). Se crea por el servicio para no gastar el limite por IP.
async function cotizacion(o = {}) {
  const datos = require('../server/validate').solicitud({ nombre: 'Taller Venta', email: `venta${++n}@example.com`, tipo_cliente: 'particular', canal: 'web', referencia_id: 2, cantidad: 1, acepta_ley1581: true, ...o });
  const r = await require('../server/services/cotizaciones').crear(db, datos);
  return db.get('SELECT * FROM cotizaciones WHERE codigo = ?', [r.codigo]);
}
const tokenDe = (c) => venta.crearToken(c.id, c.vigencia_hasta);
const correos = (c) => db.all('SELECT asunto, cuerpo, destinatario FROM correos WHERE cotizacion_id = ? ORDER BY id', [c.id]);
const ventaDe = (c) => db.get('SELECT * FROM ventas WHERE cotizacion_id = ?', [c.id]);

test('los dos correos con precio llevan el enlace de aceptacion y «responda ACEPTO»', async () => {
  const c = await cotizacion();
  const [auto] = await correos(c);
  assert.match(auto.cuerpo, /\/tienda\/aceptar\.html\?t=[0-9a-z]+\.[0-9a-z]+\.[\w-]{32}/);
  assert.match(auto.cuerpo, /responda este correo con la palabra ACEPTO/);
  const t = /aceptar\.html\?t=(\S+)/.exec(auto.cuerpo)[1];
  assert.equal(venta.leerToken(t).id, c.id);
  // Respuesta del asesor (cotizacion sin existencias -> pendiente_asesor)
  const p = await cotizacion({ referencia_id: 4 });
  assert.equal(p.estado, 'pendiente_asesor');
  assert.equal((await api(`/api/cotizaciones/${p.id}/responder`, { metodo: 'POST', cookie: ases, cuerpo: { mensaje: 'Hola {{nombre}}, le confirmamos el precio y el tiempo de entrega.' } })).estado, 200);
  const resp = (await correos(p)).at(-1);
  assert.match(resp.cuerpo, /\/tienda\/aceptar\.html\?t=/); assert.match(resp.cuerpo, /ACEPTO/);
});

test('token: valido, vencido y alterado', async () => {
  const c = await cotizacion();
  const ok = await api(`/api/venta/token/${tokenDe(c)}`);
  assert.equal(ok.estado, 200); assert.equal(ok.j.codigo, c.codigo); assert.equal(ok.j.aceptada, false); assert.equal(ok.j.aceptable, true);
  assert.equal(ok.j.total, c.total); assert.equal(ok.j.lineas.length, 1); assert.ok(ok.j.vigencia_hasta);
  assert.ok(!JSON.stringify(ok.j).includes(c.email) && !JSON.stringify(ok.j).includes(c.nombre), 'sin correo ni nombre');
  assert.equal(await ventaDe(c), undefined, 'el GET nunca acepta');

  const vencido = venta.crearToken(c.id, new Date(Date.now() - 864e5).toISOString());
  assert.equal(venta.leerToken(vencido).vencido, true);
  assert.equal((await api(`/api/venta/token/${vencido}`)).estado, 410);
  assert.equal((await api('/api/venta/aceptar', { metodo: 'POST', cuerpo: { token: vencido } })).estado, 410);

  const t = tokenDe(c); const [id, exp, f] = t.split('.');
  const otroId = (c.id + 1).toString(36);
  const masTiempo = (parseInt(exp, 36) + 864e3).toString(36);
  for (const malo of [`${otroId}.${exp}.${f}`, `${id}.${masTiempo}.${f}`, `${id}.${exp}.${f.slice(0, -1)}A`, `${id}.${exp}`, 'x', `${t}.x`, '../../etc']) {
    assert.equal(venta.leerToken(malo), null, malo);
    assert.equal((await api(`/api/venta/token/${encodeURIComponent(malo)}`)).estado, 400, malo);
  }
  assert.equal((await api('/api/venta/aceptar', { metodo: 'POST', cuerpo: { token: `${otroId}.${exp}.${f}` } })).estado, 400);
  assert.equal(await ventaDe(c), undefined);
});

test('aceptar por enlace: crea la venta, envia datos de pago y es idempotente', async () => {
  const c = await cotizacion();
  const r = await api('/api/venta/aceptar', { metodo: 'POST', cuerpo: { token: tokenDe(c) } });
  assert.equal(r.estado, 200); assert.equal(r.j.codigo, c.codigo); assert.equal(r.j.estado, 'esperando_pago');
  assert.deepEqual(r.j.metodos, []); assert.match(r.j.mensaje, /Quedamos atentos a su pago/);
  const v = await ventaDe(c);
  assert.equal(v.estado, 'esperando_pago'); assert.equal(v.aceptada_via, 'enlace'); assert.match(v.aceptada_evidencia, /IP/);
  let ms = (await correos(c)).filter((m) => /aceptada/.test(m.asunto));
  assert.equal(ms.length, 1); assert.equal(ms[0].destinatario, c.email);
  assert.match(ms[0].cuerpo, /Un asesor le enviará los datos de pago/); assert.match(ms[0].cuerpo, /Quedamos atentos a su pago/);

  const otra = await api('/api/venta/aceptar', { metodo: 'POST', cuerpo: { token: tokenDe(c) } });
  assert.equal(otra.estado, 200); assert.equal(otra.j.estado, 'esperando_pago'); assert.match(otra.j.mensaje, /ya estaba aceptada/);
  await venta.aceptar(db, c.id, 'correo', 'otra vez');
  assert.equal((await db.all('SELECT id FROM ventas WHERE cotizacion_id = ?', [c.id])).length, 1);
  ms = (await correos(c)).filter((m) => /aceptada/.test(m.asunto));
  assert.equal(ms.length, 1, 'no se reenvia el correo de pago');
  const g = await api(`/api/venta/token/${tokenDe(c)}`);
  assert.equal(g.j.aceptada, true); assert.equal(g.j.venta_estado, 'esperando_pago'); assert.equal(g.j.aceptable, false);
});

test('aceptar solo en estados validos: pendiente, cerrada o vencida -> 409', async () => {
  const p = await cotizacion({ referencia_id: 4 });
  const r1 = await api('/api/venta/aceptar', { metodo: 'POST', cuerpo: { token: tokenDe(p) } });
  assert.equal(r1.estado, 409); assert.match(r1.j.error, /asesor/);
  const g = await api(`/api/venta/token/${tokenDe(p)}`);
  assert.equal(g.estado, 200); assert.equal(g.j.aceptable, false); assert.ok(g.j.motivo);

  const c = await cotizacion();
  await api(`/api/cotizaciones/${c.id}/cerrar`, { metodo: 'POST', cookie: ases, cuerpo: { resultado: 'perdida', motivo: 'precio' } });
  assert.equal((await api('/api/venta/aceptar', { metodo: 'POST', cuerpo: { token: tokenDe(c) } })).estado, 409);

  const vieja = await cotizacion();
  await db.run('UPDATE cotizaciones SET vigencia_hasta = ? WHERE id = ?', [new Date(Date.now() - 60e3).toISOString(), vieja.id]);
  await assert.rejects(venta.aceptar(db, vieja.id, 'asesor', 'x'), (e) => e.estado === 409 && /venció/.test(e.message));
  for (const x of [p, c, vieja]) assert.equal(await ventaDe(x), undefined);
});

test('medios de pago: gerencia los define, el asesor no; el correo de aceptacion los lista', async () => {
  const lista = [{ nombre: 'Transferencia', detalle: 'Cuenta de ahorros de prueba 000-000', activo: true }, { nombre: 'Efectivo', detalle: 'En el punto de venta', activo: false }];
  assert.equal((await api('/api/ventas/metodos-pago', { metodo: 'PUT', cookie: ases, cuerpo: lista })).estado, 403);
  assert.equal((await api('/api/ventas/metodos-pago', { metodo: 'PUT', cuerpo: lista })).estado, 401);
  assert.equal((await api('/api/ventas/metodos-pago', { metodo: 'PUT', cookie: ger, cuerpo: [{ nombre: 'X', detalle: '' }] })).estado, 400);
  const r = await api('/api/ventas/metodos-pago', { metodo: 'PUT', cookie: ger, cuerpo: lista });
  assert.equal(r.estado, 200); assert.equal(r.j.modo, 'log'); assert.equal(r.j.metodos.length, 2);
  const g = await api('/api/ventas/metodos-pago', { cookie: ases });
  assert.equal(g.estado, 200); assert.equal(g.j.modo, 'log'); assert.deepEqual(g.j.metodos.map((m) => [m.nombre, m.activo]), [['Transferencia', true], ['Efectivo', false]]);

  const c = await cotizacion();
  const a = await api('/api/venta/aceptar', { metodo: 'POST', cuerpo: { token: tokenDe(c) } });
  assert.deepEqual(a.j.metodos, [{ nombre: 'Transferencia', detalle: 'Cuenta de ahorros de prueba 000-000' }]);
  const m = (await correos(c)).find((x) => /aceptada/.test(x.asunto));
  assert.match(m.cuerpo, /- Transferencia: Cuenta de ahorros de prueba 000-000/); assert.doesNotMatch(m.cuerpo, /Efectivo/);
  assert.match(m.cuerpo, /Quedamos atentos a su pago/);
  await api('/api/ventas/metodos-pago', { metodo: 'PUT', cookie: ger, cuerpo: [] }); // se deja vacia para las demas pruebas
});

test('lectura de respuestas: acepto, no acepto, citado, otro remitente, sin codigo y repetido', async () => {
  // Funciones puras
  assert.equal(buzon.decision('Sí, ACEPTO. Gracias'), 'acepta');
  assert.equal(buzon.decision('aceptó'), 'acepta');
  assert.equal(buzon.decision('No acepto el precio'), 'rechaza');
  assert.equal(buzon.decision('no la acepto todavía'), 'rechaza');
  assert.equal(buzon.decision('No hay problema, acepto'), 'acepta');
  assert.equal(buzon.decision('Lo pienso y le cuento'), null);
  assert.equal(buzon.decision('aceptoo / aceptamos'), null);
  assert.equal(buzon.sinCitas('Lo reviso\n\nEl lun, 5 dic 2026 a las 10:00, Carsystem <ventas@example.com> escribió:\n> responda ACEPTO'), 'Lo reviso');
  assert.equal(buzon.sinCitas('Ok\nEl lun, 5 dic 2026 a las 10:00, Carsystem <\nventas@example.com> escribió:\nACEPTO'), 'Ok');
  assert.equal(buzon.sinCitas('Thanks\nOn Mon, Dec 5, 2026 at 10:00 AM Carsystem wrote:\nACEPTO'), 'Thanks');
  assert.equal(buzon.sinCitas('Hola\n> ACEPTO\nchao'), 'Hola\nchao');
  assert.equal(buzon.direccion('"Taller" <Venta@Example.com>'), 'venta@example.com');
  assert.equal(buzon.buscarCodigo('Re: Tu cotizacion cs-ab12cd - Carsystem'), 'CS-AB12CD');

  const caso = async (c, o) => buzon.procesarMensaje(db, { messageId: `<m${++n}@x>`, de: c.email, asunto: `Re: Tu cotizacion ${c.codigo} - Carsystem`, fecha: new Date().toISOString(), ...o });
  const citado = await cotizacion();
  assert.equal((await caso(citado, { texto: 'Gracias, lo reviso con el taller.\n\nEl lun, 5 dic 2026, Carsystem <v@x.co> escribió:\n> o responda este correo con la palabra ACEPTO.' })).resultado, 'sin_acepto');
  const no = await cotizacion();
  assert.equal((await caso(no, { texto: 'No acepto, está muy caro.' })).resultado, 'rechazo');
  const otro = await cotizacion();
  assert.equal((await caso(otro, { de: 'Intruso <otro@example.com>', texto: 'ACEPTO' })).resultado, 'remitente_distinto');
  assert.equal((await caso(otro, { asunto: 'Hola', texto: 'acepto la cotizacion' })).resultado, 'sin_codigo');
  assert.equal((await caso(otro, { asunto: 'Re: CS-ZZZZ99', texto: 'acepto' })).resultado, 'codigo_desconocido');
  assert.equal((await caso(otro, { texto: 'acepto', autenticado: false })).resultado, 'autenticacion_fallida');
  for (const c of [citado, no, otro]) assert.equal(await ventaDe(c), undefined);

  const si = await cotizacion();
  const r = await caso(si, { messageId: '<fijo@x>', de: `"Taller Venta" <${si.email.toUpperCase()}>`, asunto: 'Re: respuesta', texto: `Buenos días. Acepto la cotización ${si.codigo}.\n\n> texto citado` });
  assert.equal(r.resultado, 'aceptada'); assert.equal(r.aceptada, true); assert.equal(r.codigo, si.codigo);
  const v = await ventaDe(si);
  assert.equal(v.aceptada_via, 'correo'); assert.match(v.aceptada_evidencia, /Acepto la cotización/); assert.match(v.aceptada_evidencia, /recibido el \d{4}-/);
  assert.equal((await caso(si, { messageId: '<fijo@x>', texto: 'ACEPTO' })).resultado, 'repetido');
  assert.equal((await caso(si, { texto: 'ACEPTO de nuevo' })).resultado, 'ya_aceptada');
  const fila = await db.get("SELECT * FROM buzon_procesados WHERE message_id = '<fijo@x>'");
  assert.equal(fila.resultado, 'aceptada'); assert.equal(fila.cotizacion_id, si.id);
  assert.equal((await db.get("SELECT COUNT(*) n FROM buzon_procesados WHERE resultado = 'procesando'")).n, 0);
});

test('simular respuesta (solo MAIL_MODE=log) y revisar buzon sin IMAP', async () => {
  const c = await cotizacion();
  assert.equal((await api('/api/ventas/simular-respuesta', { metodo: 'POST', cuerpo: { codigo: c.codigo, texto: 'ACEPTO' } })).estado, 401);
  // La simulación conserva los saltos de línea: un ACEPTO solo en el texto citado no acepta (igual que un correo real).
  const citado = await api('/api/ventas/simular-respuesta', { metodo: 'POST', cookie: ases, cuerpo: { codigo: c.codigo, texto: 'Lo pienso.\n\nEl vie, 4 dic 2026, Carsystem escribió:\n> responda con la palabra ACEPTO' } });
  assert.equal(citado.j.resultado, 'sin_acepto'); assert.ok(!(await ventaDe(c)));
  const r = await api('/api/ventas/simular-respuesta', { metodo: 'POST', cookie: ases, cuerpo: { codigo: c.codigo, texto: 'Hola, ACEPTO la cotización' } });
  assert.equal(r.estado, 200); assert.equal(r.j.resultado, 'aceptada');
  assert.equal((await ventaDe(c)).aceptada_via, 'correo');
  const b = await api('/api/ventas/revisar-buzon', { metodo: 'POST', cookie: ases });
  assert.equal(b.estado, 200); assert.deepEqual(b.j, { revisados: 0, aceptadas: 0, modo: 'log', imap: false });
  // Cron de Vercel: sin CRON_SECRET no existe; con el secreto exige el Bearer exacto.
  assert.equal((await api('/api/ventas/revisar-buzon')).estado, 404);
  process.env.CRON_SECRET = 'c'.repeat(8) + 'secreto-de-prueba-largo-123';
  try {
    assert.equal((await api('/api/ventas/revisar-buzon')).estado, 401);
    assert.equal((await api('/api/ventas/revisar-buzon', { headers: { Authorization: 'Bearer otro' } })).estado, 401);
    const ok = await api('/api/ventas/revisar-buzon', { headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } });
    assert.equal(ok.estado, 200); assert.equal(ok.j.revisados, 0);
  } finally { delete process.env.CRON_SECRET; }
});

test('aceptar por el asesor exige nota y queda como evidencia', async () => {
  const c = await cotizacion();
  assert.equal((await api(`/api/ventas/${c.id}/aceptar`, { metodo: 'POST', cuerpo: { nota: 'Aceptó por teléfono' } })).estado, 401);
  assert.equal((await api(`/api/ventas/${c.id}/aceptar`, { metodo: 'POST', cookie: ases, cuerpo: {} })).estado, 400);
  const r = await api(`/api/ventas/${c.id}/aceptar`, { metodo: 'POST', cookie: ases, cuerpo: { nota: 'Aceptó por teléfono' } });
  assert.equal(r.estado, 200); assert.equal(r.j.estado, 'esperando_pago');
  const v = await ventaDe(c);
  assert.equal(v.aceptada_via, 'asesor'); assert.match(v.aceptada_evidencia, /asesor1: Aceptó por teléfono/);
});

test('pago: cierra la cotizacion como ganada (venta_concretada), descuenta inventario y avisa al cliente; despacho exige pagada', async () => {
  const c = await cotizacion({ cantidad: 2 });
  const antes = (await db.get('SELECT existencias e FROM referencias WHERE id = 2')).e;
  await venta.aceptar(db, c.id, 'enlace', 'prueba');
  const v = await ventaDe(c);
  // despacho antes del pago -> 409
  const d0 = await api(`/api/ventas/${v.id}/despacho`, { metodo: 'POST', cookie: ases, cuerpo: { transportadora: 'Servientrega', guia: '123456789' } });
  assert.equal(d0.estado, 409); assert.match(d0.j.error, /pago/);
  assert.equal((await api(`/api/ventas/${v.id}/pago`, { metodo: 'POST', cookie: ases, cuerpo: {} })).estado, 400);
  assert.equal((await api(`/api/ventas/${v.id}/pago`, { metodo: 'POST', cuerpo: { metodo: 'Transferencia' } })).estado, 401);
  const p = await api(`/api/ventas/${v.id}/pago`, { metodo: 'POST', cookie: ases, cuerpo: { metodo: 'Transferencia', referencia: 'TRX-001', nota: 'Comprobante recibido' } });
  assert.equal(p.estado, 200); assert.equal(p.j.estado, 'pagada');
  const q = await db.get('SELECT * FROM cotizaciones WHERE id = ?', [c.id]);
  assert.equal(q.estado, 'cerrada'); assert.equal(q.cierre_resultado, 'ganada'); assert.equal(q.cierre_motivo, 'venta_concretada'); assert.equal(q.cerrada_por, 'asesor1');
  assert.equal((await db.get('SELECT existencias e FROM referencias WHERE id = 2')).e, antes - 2);
  const vp = await ventaDe(c);
  assert.equal(vp.estado, 'pagada'); assert.equal(vp.pago_metodo, 'Transferencia'); assert.equal(vp.pago_referencia, 'TRX-001'); assert.equal(vp.pago_confirmado_por, 'asesor1');
  assert.equal((await api(`/api/ventas/${v.id}/pago`, { metodo: 'POST', cookie: ases, cuerpo: { metodo: 'Transferencia' } })).estado, 409);

  const d = await api(`/api/ventas/${v.id}/despacho`, { metodo: 'POST', cookie: ases, cuerpo: { transportadora: 'Servientrega', guia: '123456789' } });
  assert.equal(d.estado, 200); assert.equal(d.j.estado, 'despachada');
  assert.equal((await api(`/api/ventas/${v.id}/despacho`, { metodo: 'POST', cookie: ases, cuerpo: { transportadora: 'Otra', guia: '99' } })).estado, 409);

  const ms = await correos(c);
  assert.ok(ms.some((m) => /Pago confirmado/.test(m.asunto) && m.destinatario === c.email));
  const desp = ms.find((m) => /despachado/.test(m.asunto));
  assert.match(desp.cuerpo, /Transportadora: Servientrega/); assert.match(desp.cuerpo, /Número de guía: 123456789/);

  const e = await api(`/api/venta/estado/${c.codigo}`);
  assert.equal(e.estado, 200); assert.equal(e.j.estado, 'despachada'); assert.equal(e.j.guia, '123456789');
  assert.ok(!JSON.stringify(e.j).includes(c.email) && !JSON.stringify(e.j).includes(c.nombre) && e.j.total === undefined, 'sin datos personales ni montos');
  assert.equal((await api('/api/venta/estado/CS-NOEXISTE')).estado, 404);
});

test('pago sin existencias: la cotizacion no se cierra y la venta sigue esperando pago', async () => {
  const c = await cotizacion({ referencia_id: 2, cantidad: 1 });
  await venta.aceptar(db, c.id, 'enlace', 'prueba');
  const v = await ventaDe(c);
  const stock = (await db.get('SELECT existencias e FROM referencias WHERE id = 2')).e;
  await db.run('UPDATE referencias SET existencias = 0 WHERE id = 2');
  try {
    const p = await api(`/api/ventas/${v.id}/pago`, { metodo: 'POST', cookie: ases, cuerpo: { metodo: 'Efectivo' } });
    assert.equal(p.estado, 409);
    assert.equal((await ventaDe(c)).estado, 'esperando_pago'); assert.equal((await ventaDe(c)).pago_metodo, null);
    assert.notEqual((await db.get('SELECT estado FROM cotizaciones WHERE id = ?', [c.id])).estado, 'cerrada');
  } finally { await db.run('UPDATE referencias SET existencias = ? WHERE id = 2', [stock]); }
});

test('listado del asesor: filas del contrato, sin correo; protegido por rol', async () => {
  assert.equal((await api('/api/ventas')).estado, 401);
  assert.equal((await api('/api/ventas?estado=otra', { cookie: ases })).estado, 400);
  const todas = await api('/api/ventas?estado=todas', { cookie: ases });
  assert.equal(todas.estado, 200); assert.ok(todas.j.length >= 3);
  const f = todas.j[0];
  for (const k of ['id', 'cotizacion_id', 'codigo', 'cliente', 'total', 'estado', 'aceptada_en', 'aceptada_via', 'aceptada_evidencia', 'vigencia_hasta', 'pago_confirmado_en', 'pago_metodo', 'pago_referencia', 'despachado_en', 'transportadora', 'guia', 'lineas']) assert.ok(k in f, k);
  assert.ok(Array.isArray(f.lineas) && f.lineas[0].cantidad > 0 && f.lineas[0].nombre);
  assert.ok(!todas.j.some((x) => 'email' in x));
  const esp = await api('/api/ventas?estado=esperando_pago', { cookie: ases });
  assert.ok(esp.j.length > 0 && esp.j.every((x) => x.estado === 'esperando_pago'));
  assert.ok((await api('/api/ventas?estado=despachada', { cookie: ases })).j.every((x) => x.estado === 'despachada'));
});

test('correo real (MIME de Gmail): texto plano con acentos, cita y DMARC', async () => {
  const c = await cotizacion();
  const mime = (auth) => Buffer.from([
    `Authentication-Results: mx.google.com; spf=pass; dmarc=${auth}`,
    `From: "Taller Venta" <${c.email}>`, 'To: ventas@example.com', `Subject: Re: Tu cotizacion ${c.codigo} - Carsystem`,
    'Date: Sat, 05 Dec 2026 10:00:00 -0500', 'Message-ID: <abc@mail.gmail.com>', 'MIME-Version: 1.0',
    'Content-Type: multipart/alternative; boundary="b1"', '', '--b1', 'Content-Type: text/plain; charset="UTF-8"', 'Content-Transfer-Encoding: quoted-printable', '',
    'S=C3=AD, la acepto. ACEPTO.', '', 'El vie, 4 dic 2026 a las 9:00, Carsystem (<ventas@example.com>)', 'escribi=C3=B3:', '> o responda este correo con la palabra ACEPTO.', '',
    '--b1', 'Content-Type: text/html; charset="UTF-8"', '', '<div>S&iacute;, la acepto. ACEPTO.</div>', '--b1--', '',
  ].join('\r\n'));
  const a = await buzon.analizarFuente(mime('pass'));
  assert.equal(a.de, c.email); assert.equal(a.autenticado, true); assert.match(a.asunto, new RegExp(c.codigo));
  assert.equal(buzon.sinCitas(a.texto), 'Sí, la acepto. ACEPTO.');
  assert.equal((await buzon.analizarFuente(mime('fail'))).autenticado, false);
  const r = await buzon.procesarMensaje(db, { messageId: '<abc@mail.gmail.com>', ...a });
  assert.equal(r.resultado, 'aceptada');
});
