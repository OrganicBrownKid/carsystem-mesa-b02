// E2E del carrito + chats: agregar con «+», widget, ver cotización, enviar, hablar con un asesor y responder desde el panel.
// Uso: node tests/e2e-carrito.js (arranca su propio servidor con DATOS_EJEMPLO=1; capturas en tests-salida/).
const { spawn } = require('node:child_process');
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const { chromium } = require('playwright');
const PORT = 3800 + Math.floor(Math.random() * 300);
const BASE = `http://localhost:${PORT}`;
const A = 'AsesorE2E#1';
const sal = path.join(__dirname, '..', 'tests-salida'); fs.mkdirSync(sal, { recursive: true });
const falla = []; const ok = (c, m) => { if (!c) { falla.push(m); console.error('FALLA:', m); } else console.log('ok:', m); };

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'carrito-'));
  const srv = spawn('node', ['--disable-warning=ExperimentalWarning', 'server/index.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, DATOS_EJEMPLO: '1', OTP_ENABLED: 'false', ANTIBOT_ENABLED: 'false', PORT: String(PORT), DB_FILE: path.join(dir, 'c.db'), SESSION_SECRET: 'y'.repeat(40), PUBLIC_URL: BASE, MAIL_MODE: 'log', AI_MODE: 'mock', SEED_ASESOR_PASSWORD: A, SEED_GERENCIA_PASSWORD: 'GerenciaE2E#1' }, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`${BASE}/api/catalogo`)).ok) break; } catch { /* aun no */ } await new Promise((r) => setTimeout(r, 250)); }
  const b = await chromium.launch();
  try {
    for (const [nombre, w, h] of [['escritorio', 1280, 900], ['celular', 390, 844]]) {
      const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage();
      await ctx.addCookies([{ name: 'cs_cookies', value: 'necesarias', url: BASE }]); // elección de cookies ya hecha: el aviso no tapa el widget
      const errores = []; p.on('console', (m) => { if (m.type() === 'error' && !/status of 40[134]/.test(m.text())) errores.push(m.text()); }); p.on('pageerror', (e) => errores.push(String(e)));
      const sinDesborde = async (t) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${nombre}: sin desborde horizontal en ${t}`);

      // 1) «+» del catálogo: accesible, ≥ 44 px en móvil, contador en la cabecera
      await p.goto(BASE); await p.waitForSelector('.prod .cw-mas');
      const mas = p.locator('button[aria-label="Agregar a mi cotización"]');
      ok(await mas.count() >= 12, `${nombre}: botón «+» accesible en cada tarjeta`);
      if (nombre === 'celular') { const caja = await mas.first().boundingBox(); ok(caja.height >= 44 && caja.width >= 44, `${nombre}: botón «+» ≥ 44 px (${Math.round(caja.width)}x${Math.round(caja.height)})`); }
      await mas.nth(1).click(); await mas.nth(1).click(); await mas.nth(4).click(); // ref. con existencias x2, y una sin existencias (CS-005 / CS-004 según orden)
      await p.waitForFunction(() => document.querySelector('#cab-carrito .cab-n') && document.querySelector('#cab-carrito .cab-n').textContent === '3');
      ok(true, `${nombre}: contador de la cabecera = 3`);
      await sinDesborde('portada con widget'); await p.screenshot({ path: `${sal}/carrito-${nombre}-portada.png` });

      // 2) Widget: lista, controles de cantidad y asistente
      await p.click('.rs-principal'); await p.click('.rs-chat'); await p.waitForSelector('#cw-panel:not(.oculto)'); await p.click('#cw-t-lista');
      await p.waitForSelector('#cw-v-lista li'); ok(await p.locator('#cw-v-lista li').count() === 2, `${nombre}: widget lista 2 referencias`);
      await p.click('#cw-v-lista li:first-child button[aria-label^="Agregar una unidad"]');
      await p.waitForFunction(() => document.querySelector('#cab-carrito .cab-n').textContent === '4'); ok(true, `${nombre}: subir cantidad desde el widget`);
      await p.click('#cw-v-lista li:first-child button[aria-label^="Quitar una unidad"]');
      await p.click('#cw-t-asistente'); await p.fill('#cw-asist-q', 'necesito amortiguador para Onix'); await p.keyboard.press('Enter');
      await p.waitForSelector('#cw-v-asistente .cw-sug'); ok(true, `${nombre}: el asistente propone referencias`);
      ok(!/\$/.test(await p.locator('#cw-v-asistente .cw-log').innerText()), `${nombre}: el asistente no menciona dinero`);
      await p.locator('#cw-v-asistente .cw-sug').first().click();
      await p.waitForFunction(() => document.querySelector('#cab-carrito .cab-n').textContent === '4'); ok(true, `${nombre}: sugerencia confirmada con un clic agrega a la lista`);
      await p.screenshot({ path: `${sal}/carrito-${nombre}-widget.png` });
      await p.keyboard.press('Escape'); ok(await p.locator('#cw-panel.oculto').count() === 1, `${nombre}: Escape cierra el widget`);

      // 3) Mi cotización: precios del servidor, disponibilidad, envío
      await p.goto(`${BASE}/tienda/ficha.html?id=2`); await p.waitForSelector('#ficha .cw-mas-txt'); await p.click('#ficha .cw-mas-txt');
      await p.goto(`${BASE}/tienda/mi-cotizacion.html`); await p.waitForSelector('table tbody tr');
      const filas = await p.locator('table tbody tr').count(); ok(filas >= 3, `${nombre}: ${filas} líneas en Mi cotización`);
      ok(/\$/.test(await p.locator('.mc-total').innerText()), `${nombre}: total calculado por el servidor`);
      ok(await p.locator('table .i-error, table .i-exito').count() >= 2, `${nombre}: disponibilidad por línea`);
      await sinDesborde('mi cotización'); await p.screenshot({ path: `${sal}/carrito-${nombre}-cotizacion.png`, fullPage: true });
      await p.fill('#m-nombre', 'Taller Prueba'); await p.fill('#m-email', `taller-${nombre}@example.com`); await p.selectOption('#m-tipo', 'taller_recurrente'); await p.selectOption('#m-canal', 'web');
      await p.click('form button[type=submit]'); ok(await p.locator('[role=alert]').count() > 0, `${nombre}: exige Ley 1581`);
      await p.check('#m-ley'); await p.click('form button[type=submit]'); await p.waitForSelector('.resultado');
      const codigo = (await p.locator('.resultado strong').innerText()).trim(); ok(/^CS-/.test(codigo), `${nombre}: cotización creada ${codigo}`);
      ok(await p.evaluate(() => document.querySelector('#cab-carrito .cab-n').classList.contains('oculto')), `${nombre}: la lista se vacía tras enviar`);
      const est = await (await fetch(`${BASE}/api/solicitudes/${codigo}`)).json(); ok(est.lineas.length === 3, `${nombre}: la API guarda 3 líneas`);

      // 4) Hablar con un asesor y responder desde el panel
      await p.click('text=Hablar con un asesor'); await p.waitForSelector('#chat-pag .cw-form input');
      await p.fill('#chat-pag .cw-form input', `Hola, ¿cuándo llega el amortiguador? (${nombre})`); await p.keyboard.press('Enter');
      await p.waitForSelector('#chat-pag .cw-m-cliente'); ok(true, `${nombre}: el cliente escribe en el chat`);
      await p.screenshot({ path: `${sal}/carrito-${nombre}-chat-cliente.png`, fullPage: true });
      const ctx2 = await b.newContext({ viewport: { width: 1280, height: 800 } }); const q = await ctx2.newPage();
      await ctx2.addCookies([{ name: 'cs_cookies', value: 'necesarias', url: BASE }]);
      await q.goto(`${BASE}/equipo/`); await q.fill('#usuario', 'asesor1'); await q.fill('#clave', A); await q.click('#form-login button'); await q.waitForSelector('#lateral .item');
      await q.click('#lateral a[data-ruta=chats]'); await q.waitForSelector('#contenido .fila-lista');
      await q.locator('#contenido .fila-lista', { hasText: codigo }).click(); await q.waitForSelector(`#contenido h2:has-text("${codigo}")`); await q.waitForSelector('#chat-resp');
      ok(/Hola, ¿cuándo llega/.test(await q.locator('.chat-log').innerText()), `${nombre}: el asesor ve el mensaje`);
      await q.fill('#chat-resp', 'Hola, el amortiguador llega en tres días.'); await q.click('#contenido form button[type=submit]'); await q.waitForSelector('.chat-asesor').catch(async (e) => { console.error('DEBUG', await q.locator('#contenido').innerText()); throw e; });
      await q.screenshot({ path: `${sal}/carrito-${nombre}-panel-chats.png` });
      await p.waitForSelector('#chat-pag .cw-m-asesor', { timeout: 20000 }); ok(true, `${nombre}: el cliente recibe la respuesta por polling`);
      await q.click('text=Cerrar conversación'); await q.waitForSelector('.toast');
      await p.waitForSelector('#chat-pag button:has-text("Abrir una conversación nueva")', { timeout: 20000 }); ok(true, `${nombre}: el cliente ve la conversación cerrada`);
      // 5) Asistente -> «Hablar con un asesor» sin códigos ni correo; el chat llega destacado al panel
      const p3 = await ctx.newPage(); await p3.goto(BASE); await p3.click('.rs-principal'); await p3.click('.rs-chat'); await p3.click('#cw-t-asistente');
      ok(await p3.locator('input[type=file]').count() === 0, `${nombre}: sin campo para subir archivos`);
      await p3.fill('#cw-asist-q', 'quiero hablar con un asesor'); await p3.keyboard.press('Enter');
      await p3.waitForSelector('#cw-v-asistente button:has-text("Hablar con un asesor")'); await p3.click('#cw-v-asistente button:has-text("Hablar con un asesor")');
      ok(await p3.locator('#cw-v-asesor input').count() === 0, `${nombre}: no pide código ni correo`);
      await p3.click('text=Sí, hablar con un asesor'); await p3.waitForSelector('#cw-v-asesor .cw-form input');
      await p3.fill('#cw-v-asesor .cw-form input', 'Necesito ayuda con unos frenos'); await p3.keyboard.press('Enter'); await p3.waitForSelector('#cw-v-asesor .cw-m-cliente');
      await p3.fill('#cw-v-asesor .cw-form input', 'mi código es CS-ABC123'); await p3.keyboard.press('Enter'); await p3.waitForSelector('#cw-v-asesor [role=alert]'); ok(true, `${nombre}: el chat rechaza códigos`);
      await p3.screenshot({ path: `${sal}/carrito-${nombre}-chat-asistente.png` });
      await q.goto(`${BASE}/equipo/#/chats`); await q.waitForSelector('.fila-lista:has-text("Desde el asistente")'); ok(true, `${nombre}: el panel muestra el chat destacado del asistente`);
      // bandeja del asesor: todas las líneas
      await q.goto(`${BASE}/equipo/#/cotizaciones`); await q.waitForSelector('#contenido table');
      ok(await q.locator('#contenido td', { hasText: '3 referencias' }).count() >= 1, `${nombre}: el panel muestra la cotización con 3 referencias`);
      await ctx2.close();
      ok(errores.length === 0, `${nombre}: sin errores de consola (${errores.join(' | ')})`);
      await ctx.close();
    }
  } catch (e) { falla.push(String(e && e.stack || e)); console.error(e); } finally { await b.close(); srv.kill(); }
  console.log(falla.length ? `\n${falla.length} FALLAS` : '\nTodo en verde');
  process.exit(falla.length ? 1 : 0);
})();
