// E2E del aviso de cookies. Uso: node tests/e2e-cookies.js (arranca su propio servidor).
const { spawn } = require('node:child_process');
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const { chromium } = require('playwright');
const PORT = 3800 + Math.floor(Math.random() * 150);
const BASE = `http://localhost:${PORT}`;
const falla = []; const ok = (c, m) => { if (!c) { falla.push(m); console.error('FALLA:', m); } else console.log('ok:', m); };
const solicitud = { nombre: 'Ana', email: 'ana@example.com', tipo_cliente: 'particular', canal: 'web', referencia_id: 2, cantidad: 1, acepta_ley1581: true };

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cookies-'));
  const srv = spawn('node', ['--disable-warning=ExperimentalWarning', 'server/index.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, OTP_ENABLED: 'false', ANTIBOT_ENABLED: 'false', PORT: String(PORT), DB_FILE: path.join(dir, 't.db'), SESSION_SECRET: 'x'.repeat(40), PUBLIC_URL: BASE, MAIL_MODE: 'log', AI_MODE: 'mock' }, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`${BASE}/api/catalogo`)).ok) break; } catch { /* aun no */ } await new Promise((r) => setTimeout(r, 250)); }
  const b = await chromium.launch();
  const enviar = (p) => p.evaluate(async (s) => (await fetch('/api/solicitudes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(s) })).status, solicitud);
  const cookie = async (ctx, n) => (await ctx.cookies()).find((c) => c.name === n);
  try {
    // 1) Aceptar
    let ctx = await b.newContext(); let p = await ctx.newPage();
    await p.goto(`${BASE}/`); await p.waitForSelector('#ck-aviso');
    ok(await p.locator('#ck-aviso').getAttribute('role') === 'region', 'el aviso aparece al pie con rol accesible');
    ok(/cookie necesaria.*cookie opcional.*cotizaciones en este dispositivo/s.test(await p.locator('#ck-aviso').innerText()), 'texto del aviso');
    ok(await cookie(ctx, 'cs_cookies') === undefined, 'sin elección no hay cs_cookies');
    await p.click('#ck-aceptar'); ok(await p.locator('#ck-aviso').count() === 0, '«Aceptar» oculta el aviso');
    ok((await cookie(ctx, 'cs_cookies'))?.value === 'todas', 'cs_cookies=todas');
    await p.reload(); await p.waitForSelector('#pie nav');
    ok(await p.locator('#ck-aviso').count() === 0, 'la elección persiste tras recargar');
    ok(await enviar(p) === 201, 'solicitud creada');
    const cot = await cookie(ctx, 'cs_cot'); ok(!!cot && cot.httpOnly && cot.sameSite === 'Strict', 'con «todas» se crea cs_cot (HttpOnly, SameSite=Strict)');
    ok(!(await p.evaluate(() => document.cookie)).includes('cs_cot'), 'cs_cot no es legible por JS');
    // Preferencias → Solo necesarias borra cs_cot
    await p.click('.ck-pref'); await p.waitForSelector('#ck-aviso'); ok(true, '«Preferencias de cookies» reabre el aviso');
    await p.click('#ck-necesarias'); await p.waitForFunction(() => !document.cookie.includes('cs_cookies=todas'));
    await p.waitForTimeout(400);
    ok((await cookie(ctx, 'cs_cookies'))?.value === 'necesarias', 'cs_cookies=necesarias');
    ok(await cookie(ctx, 'cs_cot') === undefined, 'cambiar a «Solo necesarias» borra cs_cot');
    await ctx.close();
    // 2) Solo necesarias desde el inicio
    ctx = await b.newContext(); p = await ctx.newPage();
    await p.goto(`${BASE}/tienda/legal.html`); await p.waitForSelector('#ck-aviso');
    ok(await p.locator('#cookies h2').count() === 1, 'legal.html tiene la sección de cookies');
    await p.click('#ck-necesarias');
    ok(await enviar(p) === 201, 'solicitud con «necesarias» funciona');
    ok(await cookie(ctx, 'cs_cot') === undefined, '«Solo necesarias» no crea cs_cot');
    // 3) Todas las páginas de la tienda (salvo Mis cotizaciones, a cargo de su rama) llevan el aviso; el panel no
    ctx = await b.newContext(); p = await ctx.newPage();
    for (const u of ['/', '/baja.html', '/tienda/ayuda.html', '/tienda/cotizar.html', '/tienda/cuenta.html', '/tienda/estado.html', '/tienda/ficha.html', '/tienda/legal.html', '/tienda/mi-cotizacion.html']) {
      await p.goto(BASE + u); ok(await p.locator('#ck-aviso').count() === 1, `aviso en ${u}`);
    }
    await p.goto(`${BASE}/equipo/`); await p.waitForTimeout(500); ok(await p.locator('#ck-aviso').count() === 0, 'sin aviso en /equipo/');
    await ctx.close();
    // 4) Celular sin desborde
    ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); p = await ctx.newPage();
    await p.goto(`${BASE}/`); await p.waitForSelector('#ck-aviso');
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'celular: sin desborde horizontal');
  } finally { await b.close(); srv.kill(); }
  if (falla.length) { console.error(`\n${falla.length} fallas`); process.exit(1); }
  console.log('\nE2E cookies: todo en verde');
})().catch((e) => { console.error(e); process.exit(1); });
