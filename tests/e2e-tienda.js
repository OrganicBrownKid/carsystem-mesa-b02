// Prueba de punta a punta de la tienda con Playwright. Uso: node tests/e2e-tienda.js (arranca su propio servidor en un puerto libre).
const { spawn } = require('node:child_process');
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const { chromium } = require('playwright');
const PORT = 3400 + Math.floor(Math.random() * 400);
const BASE = `http://localhost:${PORT}`;
const sal = path.join(__dirname, '..', 'tests-salida'); fs.mkdirSync(sal, { recursive: true });
const falla = []; const ok = (c, m) => { if (!c) { falla.push(m); console.error('FALLA:', m); } else console.log('ok:', m); };

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tienda-'));
  const srv = spawn('node', ['--disable-warning=ExperimentalWarning', 'server/index.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, OTP_ENABLED: 'false', ANTIBOT_ENABLED: 'false', PORT: String(PORT), DB_FILE: path.join(dir, 't.db'), SESSION_SECRET: 'x'.repeat(40), PUBLIC_URL: BASE, MAIL_MODE: 'log', AI_MODE: 'mock' }, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`${BASE}/api/catalogo`)).ok) break; } catch { /* aun no */ } await new Promise((r) => setTimeout(r, 250)); }
  const b = await chromium.launch();
  try {
    for (const [nombre, w, h] of [['escritorio', 1280, 900], ['celular', 390, 844]]) {
      const ctx = await b.newContext({ viewport: { width: w, height: h } }); await ctx.addCookies([{ name: 'cs_cookies', value: 'necesarias', url: BASE }]); const p = await ctx.newPage();
      const errores = []; p.on('console', (m) => { if (m.type() === 'error' && !/status of 40[134]|status of 404/.test(m.text())) errores.push(m.text()); }); p.on('pageerror', (e) => errores.push(String(e)));
      const sinDesborde = async (t) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${nombre}: sin desborde horizontal en ${t}`);
      await p.goto(`${BASE}/?c=wa-cmp01`); await p.waitForSelector('.prod');
      const n = await p.locator('.prod').count(); ok(n >= 12, `${nombre}: catalogo con ${n} tarjetas`);
      ok(await p.evaluate(() => sessionStorage.getItem('cs_campana')) === 'WA-CMP01', `${nombre}: campana guardada`);
      await sinDesborde('portada'); await p.screenshot({ path: `${sal}/${nombre}-portada.png` });
      await p.fill('#buscar', 'zzzzzz'); await p.waitForSelector('.vacio'); ok(true, `${nombre}: busqueda sin resultados muestra estado vacio`);
      await p.fill('#buscar', ''); await p.waitForSelector('.prod');
      await p.click('#f-disp'); await p.waitForSelector('.prod'); const nd = await p.locator('.prod').count(); ok(nd > 0 && nd <= n, `${nombre}: filtro solo disponibles (${nd})`);
      await p.click('#f-disp'); await p.waitForSelector('.prod .i-error');
      // Con existencias y sin existencias
      for (const caso of ['disp', 'agot']) {
        const tarjeta = p.locator('.prod', { has: p.locator(caso === 'disp' ? '.i-exito' : '.i-error') }).first();
        if (!(await tarjeta.count())) { ok(caso === 'agot', `${nombre}: hay referencia ${caso}`); continue; }
        await tarjeta.locator('h3 a').click(); await p.waitForSelector('#form-ficha form');
        if (caso === 'disp') await sinDesborde('ficha');
        ok(await p.locator('#c-ley').isChecked() === false && await p.locator('#c-seg').isChecked() === false, `${nombre}: casillas sin marcar`);
        await p.fill('#c-nombre', 'Ana Pérez'); await p.fill('#c-email', 'ana@example.com'); await p.selectOption('#c-tipo', 'particular'); await p.selectOption('#c-canal', 'web');
        await p.click('button[type=submit]'); ok(await p.locator('[role=alert]').count() > 0, `${nombre}: exige la autorizacion Ley 1581`);
        await p.check('#c-ley'); await p.click('button[type=submit]');
        await p.waitForSelector('.resultado');
        const txt = await p.locator('.resultado').innerText();
        ok(caso === 'disp' ? /\$/.test(txt) && /correo/.test(txt) : /asesor le responde/i.test(txt), `${nombre}: resultado ${caso}`);
        if (caso === 'disp') { await sinDesborde('resultado'); await p.screenshot({ path: `${sal}/${nombre}-resultado.png` }); }
        await p.goto(BASE); await p.waitForSelector('.prod');
      }
      for (const ruta of ['tienda/cotizar.html', 'tienda/ayuda.html', 'tienda/mis-cotizaciones.html', 'tienda/estado.html', 'tienda/legal.html', 'baja.html?c=X']) { await p.goto(`${BASE}/${ruta}`); await p.waitForSelector('#cabecera .marca'); await sinDesborde(ruta); }
      await p.goto(`${BASE}/tienda/mis-cotizaciones.html`); ok(/Ingrese/.test(await p.locator('#zona').innerText()), `${nombre}: mis cotizaciones pide sesion`);
      await p.goto(BASE); ok(await p.locator(".franja, #panel-menu").count() === 0, `${nombre}: sin barra de filtros arriba (los filtros estan en el catalogo)`);
      // Ayuda real: preguntas frecuentes y PQR
      await p.goto(`${BASE}/tienda/ayuda.html`); await p.waitForSelector('details.faq'); ok(await p.locator('details.faq').count() >= 10, `${nombre}: preguntas frecuentes de /api/ayuda/preguntas`);
      await p.fill('#p-nombre', 'Ana Pérez'); await p.fill('#p-email', `pqr-${nombre}@example.com`); await p.selectOption('#p-tipo', 'queja'); await p.fill('#p-texto', 'La pieza llegó con una rayadura visible en la caja.');
      await p.check('#p-ley'); await p.click('#pqr button[type=submit]'); await p.waitForSelector('#pqr .exito'); ok(true, `${nombre}: PQR enviada a /api/pqr`);
      // Ficha con descripción
      await p.goto(`${BASE}/tienda/ficha.html?id=2`); await p.waitForSelector('#ficha h1'); ok(!/aún no tiene una descripción/.test(await p.locator('#ficha').innerText()), `${nombre}: ficha con descripción`); await sinDesborde('ficha real');
      // Baja con token inválido: la API responde con mensaje claro
      await p.goto(`${BASE}/baja.html?t=token-invalido-123`); await p.click('#baja'); await p.waitForSelector('#msg .error'); errores.splice(errores.findIndex((e) => /400/.test(e)), 1); ok(true, `${nombre}: baja con token inválido muestra error`);
      // Registro de cliente -> cotiza -> mis cotizaciones -> cuenta y autorizaciones
      await p.goto(BASE); await p.waitForSelector('.prod'); await p.click('#cabecera button:has-text("Ingresar")'); await p.click('dialog button:has-text("Crear cuenta")');
      const mail = `cliente-${nombre}@example.com`;
      await p.fill('#rg-nombre', 'Cliente Prueba'); await p.fill('#rg-email', mail); await p.fill('#rg-clave', 'Clave1234'); await p.check('#rg-ley'); await p.click('dialog[open] button[type=submit]');
      await p.waitForSelector('.avatar'); ok(true, `${nombre}: registro de cliente abre sesión`);
      await p.goto(`${BASE}/tienda/cotizar.html?ref=2`); await p.waitForSelector('#c-nombre'); await p.fill('#c-nombre', 'Cliente Prueba'); await p.fill('#c-email', mail);
      await p.selectOption('#c-tipo', 'particular'); await p.selectOption('#c-canal', 'instagram'); await p.check('#c-ley'); await p.check('#c-seg'); await p.waitForFunction(() => document.getElementById('c-ref').value === '2'); await p.click('button[type=submit]'); await p.waitForSelector('.resultado', { timeout: 5000 }).catch(async (e) => { console.error(await p.locator('[role=alert]').allInnerTexts()); throw e; }); ok(true, `${nombre}: cliente cotiza con canal instagram`);
      await p.goto(`${BASE}/tienda/mis-cotizaciones.html`); await p.waitForSelector('#zona article'); await p.click('#zona article button'); await p.waitForSelector('.linea-tiempo');
      ok(/Solicitada/.test(await p.locator('.linea-tiempo').first().innerText()), `${nombre}: mis cotizaciones con línea de tiempo`); await sinDesborde('mis cotizaciones');
      await p.goto(`${BASE}/tienda/cuenta.html`); await p.waitForSelector('#zona .fila button:has-text("Retirar")'); await sinDesborde('cuenta');
      await p.locator('#zona .fila button:has-text("Retirar")').last().click(); await p.waitForFunction(() => document.querySelectorAll('#zona .fila .insignia').length >= 1); ok(true, `${nombre}: retirar autorización desde Mi cuenta`);
      // Botón de redes sociales: abre/cierra, 4 redes + chat, enlaces seguros, Escape devuelve el foco
      await p.goto(`${BASE}/`); await p.waitForSelector('.rs-principal');
      ok(await p.locator('.cw-burbuja').isHidden(), `${nombre}: burbuja vieja oculta`);
      ok(await p.locator('.rs-item:visible').count() === 0, `${nombre}: menú de redes cerrado al inicio`);
      await p.click('.rs-principal'); ok(await p.getAttribute('.rs-principal', 'aria-expanded') === 'true', `${nombre}: menú de redes abierto`);
      ok(await p.locator('.rs-item:visible').count() === 5 && await p.locator('a.rs-item:visible').count() === 4, `${nombre}: 4 redes + chat`);
      for (const a of await p.locator('a.rs-item').all()) { ok(await a.getAttribute('target') === '_blank' && /noopener/.test(await a.getAttribute('rel')) && /\S/.test(await a.getAttribute('aria-label')), `${nombre}: enlace seguro ${await a.getAttribute('aria-label')}`); }
      if (nombre === 'celular') { const c = await p.locator('.rs-item').first().boundingBox(); ok(c.width >= 44 && c.height >= 44, `${nombre}: items de redes ≥ 44 px`); await sinDesborde('menú de redes'); }
      await p.screenshot({ path: `${sal}/redes-${nombre}-abierto.png` });
      await p.keyboard.press('Escape'); ok(await p.locator('.rs-item:visible').count() === 0, `${nombre}: Escape cierra`);
      ok(await p.evaluate(() => document.activeElement.classList.contains('rs-principal')), `${nombre}: foco vuelve al botón principal`);
      await p.click('.rs-principal'); await p.mouse.click(5, 300); ok(await p.locator('.rs-item:visible').count() === 0, `${nombre}: clic fuera cierra`);
      await p.click('.rs-principal'); await p.click('.rs-chat'); await p.waitForSelector('#cw-panel:not(.oculto)'); ok(true, `${nombre}: «Chat con el asistente» abre el widget`);
      await p.click('.cw-cerrar');
      // Un cliente que entra al panel vuelve a la tienda
      await p.goto(`${BASE}/equipo/`); await p.waitForURL(`${BASE}/`); ok(true, `${nombre}: cliente en el panel va a /`);
      ok(errores.length === 0, `${nombre}: consola sin errores ${errores.join('|')}`);
      await ctx.close();
    }
    // asesor entra al panel del equipo
    const ctx = await b.newContext(); const p = await ctx.newPage();
    const r = await p.request.post(`${BASE}/api/auth/login`, { data: { usuario: 'xx', clave: 'yy' } }); ok(r.status() === 401, 'login invalido responde 401');
  } finally { await b.close(); srv.kill(); fs.rmSync(dir, { recursive: true, force: true }); }
  if (falla.length) { console.error(`${falla.length} fallas`); process.exit(1); }
  console.log('Tienda OK. Capturas en tests-salida/');
})().catch((e) => { console.error(e); process.exit(1); });
