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
      const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage();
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
      await p.goto(BASE); await p.click('text=Marcas'); ok(await p.locator('#panel-menu a').count() > 0, `${nombre}: desplegable de marcas`);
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
