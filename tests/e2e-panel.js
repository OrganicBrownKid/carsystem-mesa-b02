// Prueba de interfaz del panel con Playwright (ya instalado en el entorno). Uso:
//   SEED_ASESOR_PASSWORD=... SEED_GERENCIA_PASSWORD=... node tests/e2e-panel.js
// Arranca el servidor en un puerto libre, entra como asesor y gerencia y revisa consola y desbordamiento.
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { chromium } = require('playwright');

const PORT = process.env.PORT || '3187';
const A = process.env.SEED_ASESOR_PASSWORD || 'Asesor-Prueba-1'; const G = process.env.SEED_GERENCIA_PASSWORD || 'Gerencia-Prueba-1';
const raiz = path.join(__dirname, '..'); const salida = process.env.CAPTURAS || fs.mkdtempSync(path.join(os.tmpdir(), 'panel-')); fs.mkdirSync(salida, { recursive: true });
const falla = []; const ok = (c, m) => { if (!c) { falla.push(m); console.log('FALLA:', m); } else console.log('ok:', m); };

async function sesion(browser, ancho, usuario, clave, rutas, etiqueta) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: 800 } }); const p = await ctx.newPage();
  const errores = []; p.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); }); p.on('pageerror', (e) => errores.push(String(e)));
  await p.goto(`http://localhost:${PORT}/equipo/`);
  await p.fill('#usuario', usuario); await p.fill('#clave', clave); await p.click('#form-login button');
  await p.waitForSelector('#lateral .item');
  const items = await p.$$eval('#lateral .item .texto', (n) => n.map((x) => x.textContent));
  for (const r of rutas) {
    await p.evaluate((h) => { location.hash = h; }, `#/${r}`); await p.waitForTimeout(400);
    const ancho2 = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok(ancho2 <= 0, `${etiqueta}/${r}: sin desbordamiento horizontal`);
    ok(await p.locator('#contenido .aviso-error').count() === 0, `${etiqueta}/${r}: sin avisos de error`);
    ok(!/aparecer[aá]n aqu[ií]/.test(await p.locator('#contenido').innerText()), `${etiqueta}/${r}: pantalla conectada (sin marcador de pendiente)`);
    await p.screenshot({ path: path.join(salida, `${etiqueta}-${r}.png`) });
  }
  ok(errores.filter((e) => !/401|404/.test(e)).length === 0, `${etiqueta}: sin errores de consola (${errores.join(' | ')})`);
  await ctx.close(); return items;
}


const BASE = () => `http://localhost:${PORT}`;
async function ingresar(browser, usuario, clave, ancho = 1280) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: 800 } }); const p = await ctx.newPage();
  p.errores = []; p.on('console', (m) => { if (m.type() === 'error' && !/status of 40[14]/.test(m.text())) p.errores.push(m.text()); }); p.on('pageerror', (e) => p.errores.push(String(e)));
  await p.goto(`${BASE()}/equipo/`); await p.fill('#usuario', usuario); await p.fill('#clave', clave); await p.click('#form-login button'); await p.waitForSelector('#lateral .item');
  return { ctx, p };
}
const pedir = async (ctx, metodo, ruta, data) => { const r = await ctx.request.fetch(`${BASE()}${ruta}`, { method: metodo, data }); return { estado: r.status(), j: await r.json().catch(() => ({})) }; };

async function recorrido(browser) {
  const g = await ingresar(browser, 'gerencia1', G); const a = await ingresar(browser, 'asesor1', A);
  const cat = (await pedir(g.ctx, 'GET', '/api/catalogo')).j;
  const conStock = cat.find((r) => r.disponible); const sinStock = cat.find((r) => !r.disponible) || cat[cat.length - 1];
  if (sinStock.disponible) ok((await pedir(g.ctx, 'PUT', `/api/referencias/${sinStock.id}/existencias`, { existencias: 0, motivo: 'Preparar recorrido' })).estado === 200, 'gerencia deja una referencia sin existencias');
  const inv = async (id) => (await pedir(a.ctx, 'GET', '/api/inventario')).j.find((r) => r.id === id).existencias;
  const stockAntes = await inv(conStock.id);
  const tabAntes = (await pedir(g.ctx, 'GET', '/api/tablero')).j;
  // El cliente cotiza con y sin existencias
  const cl = await browser.newContext(); const base = { nombre: 'Cliente Recorrido', email: 'recorrido@example.com', tipo_cliente: 'taller_recurrente', canal: 'web', cantidad: 1, acepta_ley1581: true, acepta_seguimiento: true };
  const c1 = await pedir(cl, 'POST', '/api/solicitudes', { ...base, referencia_id: conStock.id }); const c2 = await pedir(cl, 'POST', '/api/solicitudes', { ...base, referencia_id: sinStock.id });
  ok(c1.estado === 201 && c1.j.estado === 'respondida_auto', 'cliente cotiza con existencias: respuesta automática');
  ok(c2.estado === 201 && c2.j.estado === 'pendiente_asesor', 'cliente cotiza sin existencias: queda en la bandeja');
  // El asesor responde en la bandeja
  const p = a.p; await p.evaluate(() => { location.hash = '#/bandeja'; });
  await p.waitForSelector('#borrador'); ok(await p.locator('#lateral .contador').count() > 0, 'la bandeja muestra el contador de pendientes');
  await p.click('button:has-text("Confirmar y enviar")'); await p.waitForSelector('.toast:has-text("Cotización enviada")'); ok(true, 'asesor responde el borrador desde la bandeja');
  // Cierra ganada la cotización con existencias (con venta cruzada)
  const id1 = (await pedir(a.ctx, 'GET', '/api/cotizaciones?estado=abiertas')).j.find((c) => c.codigo === c1.j.codigo).id;
  await p.evaluate((h) => { location.hash = h; }, `#/cotizaciones/${id1}`); await p.click('button:has-text("Cerrar cotización")');
  await p.click('dialog button:has-text("Ganada")'); await p.selectOption('#c-motivo', 'venta_concretada'); await p.check('#c-cruz'); await p.click('dialog button:has-text("Cerrar cotización")');
  await p.waitForSelector('.toast:has-text("Cotización cerrada")'); ok(true, 'asesor cierra ganada');
  ok(await inv(conStock.id) === stockAntes - 1, 'cerrar ganada descuenta una unidad del inventario');
  const tabDespues = (await pedir(g.ctx, 'GET', '/api/tablero')).j;
  ok(JSON.stringify(tabDespues.indicadores) !== JSON.stringify(tabAntes.indicadores) || JSON.stringify(tabDespues.por_segmento) !== JSON.stringify(tabAntes.por_segmento), 'el tablero cambia tras el cierre');
  // Gerencia ve tablero, RFM y auditoría
  const q = g.p;
  await q.evaluate(() => { location.hash = '#/tablero'; }); await q.waitForSelector('.kpi'); ok(true, 'gerencia ve el tablero actualizado');
  await q.evaluate(() => { location.hash = '#/cartera'; }); await q.waitForSelector('text=recorrido@example.com'); ok(true, 'gerencia ve al cliente en la cartera RFM');
  await q.evaluate(() => { location.hash = '#/admin'; }); await q.waitForSelector('td:has-text("cerrar_cotizacion")'); ok(true, 'gerencia ve el cierre en la auditoría');
  await q.selectOption('select[aria-label="Usuario"]', 'asesor1'); await q.waitForFunction(() => [...document.querySelectorAll('#contenido tbody tr')].some((t) => /responder_cotizacion/.test(t.textContent))); ok(true, 'auditoría filtra por usuario');
  // Contenidos e IA: probar la versión activa
  await q.evaluate(() => { location.hash = '#/contenidos'; }); await q.waitForSelector('button:has-text("Probar")'); await q.click('button:has-text("Probar")'); await q.waitForSelector('text=casos acertados'); ok(true, 'contenidos: probar una versión del prompt');
  // Precios: simulador
  await q.evaluate(() => { location.hash = '#/precios'; }); await q.waitForSelector('#sm-ref'); await q.click('button:has-text("Simular")'); await q.waitForSelector('text=Precio final'); ok(true, 'precios: simulador responde');
  // Campañas: escenario -20 %
  await q.evaluate(() => { location.hash = '#/campanas'; }); await q.waitForSelector('th:has-text("ROAS con −20 %")'); ok(true, 'campañas: escenario con 20 % menos de inversión');
  ok(g.p.errores.length === 0 && a.p.errores.length === 0, `recorrido: consola sin errores (${[...g.p.errores, ...a.p.errores].join(' | ')})`);
  await cl.close(); await g.ctx.close(); await a.ctx.close();
}

(async () => {
  const srv = spawn('node', ['--disable-warning=ExperimentalWarning', 'server/index.js'], { cwd: raiz, env: { ...process.env, OTP_ENABLED: 'false', ANTIBOT_ENABLED: 'false', PORT, DB_FILE: path.join(salida, 'e2e.db'), SEED_ASESOR_PASSWORD: A, SEED_GERENCIA_PASSWORD: G }, stdio: 'ignore' });
  try {
    for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://localhost:${PORT}/api/auth/me`)).status) break; } catch { await new Promise((r) => setTimeout(r, 200)); } }
    const browser = await chromium.launch();
    const comunes = ['inicio', 'bandeja', 'cotizaciones', 'seguimiento', 'clientes', 'inventario'];
    const gerencia = ['tablero', 'precios', 'ajustes', 'campanas', 'cartera', 'contenidos', 'admin'];
    const a = await sesion(browser, 1280, 'asesor1', A, comunes, 'asesor-1280');
    ok(!a.includes('Tablero'), 'asesor no ve el grupo de gerencia');
    const g = await sesion(browser, 1280, 'gerencia1', G, [...comunes, ...gerencia], 'gerencia-1280');
    ok(g.includes('Administración'), 'gerencia ve el grupo de gerencia');
    await sesion(browser, 390, 'gerencia1', G, [...comunes, ...gerencia], 'gerencia-390');
    await recorrido(browser);
    // Un usuario desactivado no puede entrar por el login general
    {
      const g = await ingresar(browser, 'gerencia1', G); const nuevo = await pedir(g.ctx, 'POST', '/api/admin/usuarios', { usuario: 'asesor7', nombre: 'Asesor Siete', rol: 'asesor', clave: 'Clave12345' });
      await pedir(g.ctx, 'PUT', `/api/admin/usuarios/${nuevo.j.id}`, { activo: false });
      ok((await pedir(await browser.newContext(), 'POST', '/api/auth/login', { usuario: 'asesor7', clave: 'Clave12345' })).estado === 401, 'usuario desactivado no inicia sesión'); await g.ctx.close();
    }
    await browser.close();
    console.log(`Capturas en ${salida}`);
  } finally { srv.kill(); }
  process.exit(falla.length ? 1 : 0);
})();
