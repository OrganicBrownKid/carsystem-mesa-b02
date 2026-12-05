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
    await p.screenshot({ path: path.join(salida, `${etiqueta}-${r}.png`) });
  }
  ok(errores.filter((e) => !/401|404/.test(e)).length === 0, `${etiqueta}: sin errores de consola (${errores.join(' | ')})`);
  await ctx.close(); return items;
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
    await sesion(browser, 390, 'gerencia1', G, ['bandeja', 'tablero', 'admin'], 'gerencia-390');
    await browser.close();
    console.log(`Capturas en ${salida}`);
  } finally { srv.kill(); }
  process.exit(falla.length ? 1 : 0);
})();
