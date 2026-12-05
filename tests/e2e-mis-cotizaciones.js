// E2E de «Mis cotizaciones»: registro → cotizar → lista → detalle (pasos, productos, totales), método de pago y botón
// Pagar en modo DEMO (muestra el aviso y NO hace peticiones). También el modo sin sesión (endpoint del dispositivo).
// Uso: node tests/e2e-mis-cotizaciones.js (arranca su propio servidor con DATOS_EJEMPLO=1; capturas en tests-salida/).
const { spawn } = require('node:child_process');
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const { chromium } = require('playwright');
const PORT = 4200 + Math.floor(Math.random() * 300);
const BASE = `http://localhost:${PORT}`;
const sal = path.join(__dirname, '..', 'tests-salida'); fs.mkdirSync(sal, { recursive: true });
const falla = []; const ok = (c, m) => { if (!c) { falla.push(m); console.error('FALLA:', m); } else console.log('ok:', m); };

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mis-'));
  const srv = spawn('node', ['--disable-warning=ExperimentalWarning', 'server/index.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, DATOS_EJEMPLO: '1', OTP_ENABLED: 'false', ANTIBOT_ENABLED: 'false', PORT: String(PORT), DB_FILE: path.join(dir, 'm.db'), SESSION_SECRET: 'z'.repeat(40), PUBLIC_URL: BASE, MAIL_MODE: 'log', AI_MODE: 'mock' }, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`${BASE}/api/catalogo`)).ok) break; } catch { /* aun no */ } await new Promise((r) => setTimeout(r, 250)); }
  const b = await chromium.launch();
  try {
    for (const [nombre, w, h] of [['1366', 1366, 800], ['390', 390, 800]]) {
      const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage();
      const errores = []; p.on('console', (m) => { if (m.type() === 'error' && !/status of 40[134]/.test(m.text())) errores.push(m.text()); }); p.on('pageerror', (e) => errores.push(String(e)));
      const foto = async (f) => { await p.evaluate(() => { document.getElementById('cabecera').style.position = 'static'; document.querySelector('.mc-lateral')?.style.setProperty('position', 'static'); }); await p.screenshot({ path: `${sal}/${f}.png`, fullPage: true }); await p.evaluate(() => { document.getElementById('cabecera').style.position = ''; }); };
      const sinDesborde = async (t) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${nombre}: sin desborde horizontal en ${t}`);

      // 1) Sin sesión y sin cotizaciones en el navegador: estado vacío con «Cotizar ahora» y «Consultar por código»
      await p.goto(`${BASE}/tienda/mis-cotizaciones.html`); await p.waitForSelector('.mc-vacio');
      ok(await p.locator('.mc-vacio a:has-text("Cotizar ahora")').count() === 1 && await p.locator('.mc-vacio a[href="/tienda/estado.html"]').count() === 1, `${nombre}: vacío con Cotizar ahora y Consultar por código`);
      await sinDesborde('vacío'); await p.screenshot({ path: `${sal}/mis-${nombre}-vacio.png` });

      // 2) Registro de cliente y cotización (ref 2 con existencias → respuesta automática con precio)
      await p.goto(BASE); await p.waitForSelector('.prod'); await p.click('#cabecera button:has-text("Ingresar")'); await p.click('dialog button:has-text("Crear cuenta")');
      const mail = `mis-${nombre}@example.com`;
      await p.fill('#rg-nombre', 'Laura Gómez'); await p.fill('#rg-email', mail); await p.fill('#rg-clave', 'Clave1234'); await p.check('#rg-ley'); await p.click('dialog[open] button[type=submit]');
      await p.waitForSelector('.avatar');
      await p.goto(`${BASE}/tienda/cotizar.html?ref=2`); await p.waitForSelector('#c-nombre'); await p.fill('#c-nombre', 'Laura Gómez'); await p.fill('#c-email', mail);
      await p.selectOption('#c-tipo', 'particular'); await p.selectOption('#c-canal', 'web'); await p.check('#c-ley'); await p.waitForFunction(() => document.getElementById('c-ref').value === '2');
      await p.click('button[type=submit]'); await p.waitForSelector('.resultado'); ok(true, `${nombre}: cliente registrado cotiza`);

      // 3) Lista
      await p.goto(`${BASE}/tienda/mis-cotizaciones.html`); await p.waitForSelector('.mc-item');
      const api = await p.evaluate(() => fetch('/api/mis-cotizaciones').then((r) => r.json()));
      const c = api[0]; const totalEsperado = c.total; /* precios con IVA incluido */
      const fmt = (n) => `$${Math.round(n).toLocaleString('es-CO')}`;
      ok(await p.locator('.mc-item').count() === api.length, `${nombre}: una tarjeta por cotización (${api.length})`);
      ok((await p.locator('.mc-item').first().innerText()).includes(fmt(totalEsperado)), `${nombre}: total con IVA en la tarjeta ${fmt(totalEsperado)}`);
      await sinDesborde('lista'); await foto(`mis-${nombre}-lista`);

      // 4) Detalle
      await p.click('.mc-item .mc-ver'); await p.waitForSelector('.mc-principal');
      ok(new URL(p.url()).searchParams.get('codigo') === c.codigo, `${nombre}: la URL lleva ?codigo=`);
      ok(await p.locator('.mc-pasos-lista li').count() === 4 && await p.locator('.mc-pasos-lista li[aria-current=step]').count() === 1, `${nombre}: barra de 4 pasos con paso actual`);
      ok(await p.locator('.mc-pasos-lista li.hecho').count() === 3, `${nombre}: pasos hechos Cotización, Carrito y Confirmación`);
      ok(/CS-/.test(await p.locator('#mc-num').innerText()) && /Pendiente/.test(await p.locator('.mc-chip-pago').innerText()), `${nombre}: número y chip de pago Pendiente`);
      ok(await p.locator('.mc-tabla tbody tr').count() >= 1 && /SKU/.test(await p.locator('.mc-tabla').innerText()), `${nombre}: tabla de productos con SKU`);
      ok((await p.locator('.mc-total dd').innerText()).trim() === fmt(totalEsperado), `${nombre}: Total final = precio con IVA incluido`);
      ok(/Solicitada/.test(await p.locator('.mc-lateral .linea-tiempo').innerText()), `${nombre}: línea de tiempo en la columna derecha`);
      ok(/Precio confirmado/.test(await p.locator('.mc-verif').innerText()), `${nombre}: chip Precio confirmado`);
      ok(/Se coordina con su asesor/.test(await p.locator('.mc-principal').innerText()), `${nombre}: entrega sin datos inventados`);
      ok(/DEMO · sin cobro real/.test(await p.locator('.mc-demo').innerText()), `${nombre}: etiqueta DEMO visible`);

      // 5) Pago demo: deshabilitado hasta elegir; teclado en el grupo; sin peticiones al pulsar
      const pagar = p.locator('.mc-pagar');
      ok(await pagar.isDisabled(), `${nombre}: Pagar deshabilitado sin método`);
      ok((await pagar.innerText()).includes(fmt(totalEsperado)), `${nombre}: botón «Pagar ${fmt(totalEsperado)}»`);
      ok(await p.locator('[role=radiogroup] input[type=radio]').count() === 4, `${nombre}: 4 métodos en un radiogroup`);
      ok(await p.locator('.mc-metodos img').count() === 0, `${nombre}: sin logos de marcas`);
      await p.locator('[role=radiogroup] input[value=pse]').focus(); await p.keyboard.press('ArrowRight');
      ok(await p.locator('[role=radiogroup] input[value=bancolombia]').isChecked(), `${nombre}: flechas cambian el método (Bancolombia)`);
      await p.locator('.mc-metodo:has-text("Nequi")').click(); ok(await pagar.isEnabled(), `${nombre}: Pagar se habilita al elegir`);
      const caja = await pagar.boundingBox(); ok(caja.height >= 44, `${nombre}: botón Pagar ≥ 44 px`);
      const peticiones = []; p.on('request', (r) => peticiones.push(r.url()));
      await pagar.click(); await p.waitForSelector('.mc-aviso[role=alert]'); await p.waitForTimeout(400);
      ok(/no se realizó ningún cobro/.test(await p.locator('.mc-aviso').innerText()), `${nombre}: aviso de demostración`);
      ok(peticiones.length === 0, `${nombre}: Pagar no hace peticiones (${peticiones.join(', ')})`);
      await sinDesborde('detalle'); await foto(`mis-${nombre}-detalle`);

      // 6) Volver con el botón y con el historial
      await p.click('.mc-volver'); await p.waitForSelector('.mc-item'); ok(!new URL(p.url()).searchParams.get('codigo'), `${nombre}: volver a la lista`);
      await p.goto(`${BASE}/tienda/mis-cotizaciones.html?codigo=${c.codigo}`); await p.waitForSelector('.mc-principal'); ok(true, `${nombre}: enlace directo al detalle`);

      // 7) Sin sesión con cotizaciones del dispositivo (endpoint de otra rama simulado con la misma forma)
      const ctx2 = await b.newContext({ viewport: { width: w, height: h } }); const q = await ctx2.newPage();
      await q.route('**/api/mis-cotizaciones-dispositivo', (r) => r.fulfill({ json: api }));
      await q.route('**/api/mis-cotizaciones-dispositivo/*', (r) => r.fulfill({ json: { ...c, linea_de_tiempo: [{ evento: 'solicitada', fecha: c.creada_en }, { evento: 'respondida', fecha: c.creada_en, origen: 'automatica' }] } }));
      await q.goto(`${BASE}/tienda/mis-cotizaciones.html`); await q.waitForSelector('.mc-item'); ok(true, `${nombre}: sin sesión muestra las del dispositivo`);
      await q.click('.mc-item .mc-ver'); await q.waitForSelector('.mc-principal'); ok(/automáticamente/.test(await q.locator('.mc-lateral').innerText()), `${nombre}: detalle del dispositivo`);
      await ctx2.close();

      ok(errores.length === 0, `${nombre}: consola sin errores ${errores.join('|')}`);
      await ctx.close();
    }
  } finally { await b.close(); srv.kill(); fs.rmSync(dir, { recursive: true, force: true }); }
  if (falla.length) { console.error(`${falla.length} fallas`); process.exit(1); }
  console.log('Mis cotizaciones OK. Capturas en tests-salida/');
})().catch((e) => { console.error(e); process.exit(1); });
