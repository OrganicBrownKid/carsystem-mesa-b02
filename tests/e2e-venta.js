// E2E del flujo de venta completo, con la interfaz real: política al ingresar → cotización con correo → aceptación
// (botón del correo, respuesta al correo simulada y registro del asesor) → correo con medios de pago → pago confirmado
// en el panel → despacho con guía. Lee la tabla `correos` de la base temporal para ver lo que «se envió».
// Uso: node tests/e2e-venta.js (arranca su propio servidor con MAIL_MODE=log; capturas en tests-salida/).
const { spawn } = require('node:child_process');
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { chromium } = require('playwright');
const PORT = 4300 + Math.floor(Math.random() * 100);
const BASE = `http://localhost:${PORT}`;
const A = 'AsesorVenta#1'; const G = 'GerenciaVenta#1';
const sal = path.join(__dirname, '..', 'tests-salida'); fs.mkdirSync(sal, { recursive: true });
const falla = []; const ok = (c, m) => { if (!c) { falla.push(m); console.error('FALLA:', m); } else console.log('ok:', m); };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const digitos = (s) => String(s).replace(/\D/g, '');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'venta-')); const dbFile = path.join(dir, 'v.db');
  const srv = spawn('node', ['--disable-warning=ExperimentalWarning', 'server/index.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, DATOS_EJEMPLO: '1', OTP_ENABLED: 'false', ANTIBOT_ENABLED: 'false', PORT: String(PORT), DB_FILE: dbFile, SESSION_SECRET: 'v'.repeat(40), PUBLIC_URL: BASE, MAIL_MODE: 'log', AI_MODE: 'mock', SEED_ASESOR_PASSWORD: A, SEED_GERENCIA_PASSWORD: G, BUZON_MINUTOS: '0' }, stdio: 'ignore' });
  for (let i = 0; i < 80; i++) { try { if ((await fetch(`${BASE}/api/catalogo`)).ok) break; } catch { /* aun no */ } await espera(250); }
  const db = new DatabaseSync(dbFile, { readOnly: true });
  const correos = (cotId) => db.prepare('SELECT id, destinatario, asunto, cuerpo FROM correos WHERE cotizacion_id = ? ORDER BY id').all(cotId);
  const ventaDe = (cotId) => db.prepare('SELECT * FROM ventas WHERE cotizacion_id = ?').get(cotId);
  const cotDe = (codigo) => db.prepare('SELECT * FROM cotizaciones WHERE codigo = ?').get(codigo);
  const enlace = (cuerpo) => { const m = /(https?:\/\/[^\s]+\/tienda\/aceptar\.html\?t=[\w.-]+)/.exec(cuerpo); return m ? m[1] : null; };
  const b = await chromium.launch();
  const errores = [];
  const pagina = async (w, h) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage();
    p.on('console', (m) => { if (m.type() === 'error' && !/status of 4(00|01|03|04|09|10)/.test(m.text())) errores.push(`${w}: ${m.text()}`); });
    p.on('pageerror', (e) => errores.push(`${w}: ${e}`));
    return { ctx, p };
  };
  const sinDesborde = async (p, t) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `sin desborde horizontal: ${t}`);
  const panel = async (usuario, clave, w = 1280, h = 900) => {
    const s = await pagina(w, h); await s.p.goto(`${BASE}/equipo/`); await s.p.fill('#usuario', usuario); await s.p.fill('#clave', clave);
    await s.p.click('#form-login button'); await s.p.waitForSelector('#lateral .item'); return s;
  };
  const ir = async (p, h, sel) => { await p.evaluate((x) => { location.hash = x; }, h); if (sel) await p.waitForSelector(sel); await p.waitForTimeout(300); };
  const pedir = async (ctx, metodo, ruta, data) => { const r = await ctx.request.fetch(`${BASE}${ruta}`, { method: metodo, data }); return { estado: r.status(), j: await r.json().catch(() => ({})) }; };
  const contadorVentas = (p) => p.evaluate(() => { const n = document.querySelector('#lateral .item[data-ruta="ventas"] .contador'); return n ? Number(n.textContent) : 0; });

  try {
    // ---------- 1) Tienda: política obligatoria al ingresar ----------
    {
      const { ctx, p } = await pagina(1280, 900); let llamoLogin = false;
      p.on('request', (r) => { if (r.url().endsWith('/api/auth/login')) llamoLogin = true; });
      await p.goto(BASE); await p.click('#cabecera button:has-text("Ingresar")'); await p.waitForSelector('dialog.ingreso[open]');
      const href = await p.getAttribute('dialog.ingreso label[for="li-politica"] a', 'href');
      ok(href === '/tienda/legal.html#politica', `el enlace de la casilla lleva a la política (${href})`);
      await p.fill('#li-usuario', 'asesor1'); await p.fill('#li-clave', A); await p.fill('#li-antibot', 'x'); // antibot apagado en el servidor de prueba
      await p.click('dialog.ingreso .ing-entrar');
      await p.waitForTimeout(400);
      ok(!llamoLogin, 'sin la casilla marcada no se llama al ingreso');
      ok(/aceptar la Política/i.test(await p.locator('#li-politica-error').innerText()) && (await p.getAttribute('#li-politica', 'aria-invalid')) === 'true', 'sin la casilla: mensaje de error y aria-invalid');
      await p.screenshot({ path: `${sal}/venta-01-ingreso-sin-casilla.png` });
      await p.check('#li-politica'); await p.click('dialog.ingreso .ing-entrar'); await p.waitForURL(/\/equipo\//);
      ok(llamoLogin, 'con la casilla marcada sí ingresa (asesor → panel)');
      await p.goto(`${BASE}/tienda/legal.html#politica`); await p.waitForSelector('#politica');
      const anclas = await p.evaluate(() => [...Array(15)].map((_, i) => !!document.getElementById(`politica-${i + 1}`)).concat(!!document.getElementById('politica-aceptacion')));
      ok(anclas.every(Boolean), 'la política tiene las secciones 1 a 15 y la cláusula de aceptación');
      const texto = await p.locator('#politica').innerText();
      ok(/POLÍTICA DE TRATAMIENTO DE DATOS PERSONALES/i.test(texto) && /Cláusula de Aceptación/i.test(texto) && /habeasdata@carsystem\.com\.co/.test(texto), 'texto completo de la política con contacto');
      await ctx.close();
    }

    // ---------- Datos: el cliente pide 4 cotizaciones (3 con existencias, 1 sin existencias) ----------
    const g = await panel('gerencia1', G); const a = await panel('asesor1', A);
    const cat = (await pedir(g.ctx, 'GET', '/api/catalogo')).j;
    const con = cat.filter((r) => r.disponible); const sin = cat.find((r) => !r.disponible) || cat[cat.length - 1];
    if (sin.disponible) await pedir(g.ctx, 'PUT', `/api/referencias/${sin.id}/existencias`, { existencias: 0, motivo: 'Preparar prueba de venta' });
    const cl = await b.newContext();
    const pide = async (nombre, email, ref, extra = {}) => (await pedir(cl, 'POST', '/api/solicitudes', { nombre, email, tipo_cliente: 'particular', canal: 'web', cantidad: 1, acepta_ley1581: true, acepta_seguimiento: true, referencia_id: ref.id, ...extra })).j;
    const q0 = await pide('Cliente Sin Medios', 'sinmedios@example.com', con[0]);
    const q1 = await pide('Laura Gómez', 'laura@example.com', con[1]);
    const q2 = await pide('Taller El Pistón', 'piston@example.com', con[2]);
    const q3 = await pide('Repuestos Don Jaime', 'donjaime@example.com', sin);
    ok([q0, q1, q2].every((q) => q.estado === 'respondida_auto') && q3.estado === 'pendiente_asesor', 'tres cotizaciones con respuesta automática y una para la bandeja');
    const [c0, c1, c2, c3] = [q0, q1, q2, q3].map((q) => cotDe(q.codigo));

    // ---------- 2) Correo de la cotización: precio y pie de aceptación ----------
    const m1 = correos(c1.id);
    ok(m1.length === 1 && m1[0].destinatario === 'laura@example.com', 'se envió un correo con la cotización al cliente');
    ok(digitos(m1[0].cuerpo).includes(String(Math.round(c1.total))) && /Total:/.test(m1[0].cuerpo), 'el correo trae el total');
    const url1 = enlace(m1[0].cuerpo);
    ok(!!url1 && url1.startsWith(`${BASE}/tienda/aceptar.html?t=`) && /ACEPTO/.test(m1[0].cuerpo), 'el correo trae el enlace de aceptación y «responda ACEPTO»');

    // ---------- 3a) Botón, sin medios de pago configurados: texto de respaldo ----------
    {
      const { ctx, p } = await pagina(1280, 900);
      await p.goto(enlace(correos(c0.id)[0].cuerpo)); await p.waitForSelector('.av-btn');
      await p.click('.av-btn'); await p.waitForSelector('.av-hecha');
      const t = await p.locator('#av-lado').innerText();
      ok(/Un asesor le enviará los datos de pago/.test(t) && /Quedamos atentos a su pago/.test(t), 'sin medios configurados: la página dice que un asesor enviará los datos de pago');
      const m0 = correos(c0.id);
      ok(m0.length === 2 && /Un asesor le enviará los datos de pago/.test(m0[1].cuerpo), 'sin medios configurados: el correo dice que un asesor enviará los datos de pago');
      await ctx.close();
    }

    // ---------- Gerencia configura un medio de pago desde el panel (texto marcado como ejemplo) ----------
    await ir(g.p, '#/ventas', '.ventas-barra');
    await g.p.click('button:has-text("Métodos de pago")'); await g.p.waitForSelector('dialog.modal .metodos');
    ok(/Todavía no hay métodos de pago/.test(await g.p.locator('dialog.modal').innerText()), 'los métodos de pago empiezan vacíos');
    await g.p.click('dialog.modal button:has-text("Agregar método")');
    await g.p.fill('#mp-n-0', 'Transferencia bancaria (ejemplo)'); await g.p.fill('#mp-d-0', 'Datos de ejemplo para la prueba: banco (ejemplo), cuenta (ejemplo).');
    await g.p.click('dialog.modal button:has-text("Guardar métodos")'); await g.p.waitForSelector('dialog.modal', { state: 'detached' });
    ok(db.prepare('SELECT COUNT(*) n FROM metodos_pago WHERE activo = 1').get().n === 1, 'gerencia guarda un medio de pago desde el panel');

    // ---------- 3b) Camino A: el cliente abre el enlace y confirma con el botón ----------
    for (const [w, h, n] of [[1280, 900, '1280'], [390, 844, '390']]) {
      const { ctx, p } = await pagina(w, h);
      await p.goto(url1); await p.waitForSelector('#av-titulo');
      if (n === '1280') {
        ok((await p.locator('#av-titulo').innerText()).includes(c1.codigo) && digitos(await p.locator('.av-total strong').innerText()) === String(Math.round(c1.total)), 'la página muestra el código y el total');
        ok(!ventaDe(c1.id), 'abrir el enlace (GET) no acepta la cotización');
        ok(await p.locator('.av-btn:has-text("Confirmo que acepto la cotización")').count() === 1, 'la página pide confirmar con el botón');
      }
      await sinDesborde(p, `aceptar.html ${n} antes`); await p.screenshot({ path: `${sal}/venta-02-aceptar-antes-${n}.png`, fullPage: true });
      if (n === '1280') {
        await p.click('.av-btn'); await p.waitForSelector('.av-hecha');
        const t = await p.locator('#av-lado').innerText();
        ok(/Quedamos atentos a su pago/.test(t) && /Transferencia bancaria \(ejemplo\)/.test(t), 'tras el botón: «Quedamos atentos a su pago» y el medio de pago');
        const v = ventaDe(c1.id); ok(v && v.estado === 'esperando_pago' && v.aceptada_via === 'enlace', 'venta creada: esperando pago, vía enlace');
        const m = correos(c1.id); ok(m.length === 2 && /datos de pago/i.test(m[1].asunto) && /Transferencia bancaria \(ejemplo\)/.test(m[1].cuerpo) && /Quedamos atentos a su pago/.test(m[1].cuerpo), 'segundo correo: medios de pago y «Quedamos atentos a su pago»');
      }
      await sinDesborde(p, `aceptar.html ${n} después`); await p.screenshot({ path: `${sal}/venta-03-aceptar-despues-${n}.png`, fullPage: true });
      await ctx.close();
    }
    {
      const { ctx, p } = await pagina(1280, 900); await p.goto(url1); await p.waitForSelector('.av-hecha');
      ok(await p.locator('.av-btn').count() === 0 && /Aceptada/.test(await p.locator('.av-resumen .insignia').innerText()), 'al reabrir el enlace ya aparece aceptada');
      const r = await pedir(ctx, 'POST', '/api/venta/aceptar', { token: new URL(url1).searchParams.get('t') });
      ok(r.estado === 200 && /ya estaba aceptada/.test(r.j.mensaje), 'aceptar de nuevo es idempotente');
      ok(correos(c1.id).length === 2, 'no se envía un tercer correo');
      await ctx.close();
    }

    // ---------- 4) Camino B: respuesta al correo (simulada en modo de prueba) ----------
    const simula = async (texto) => (await pedir(a.ctx, 'POST', '/api/ventas/simular-respuesta', { codigo: c2.codigo, texto })).j;
    const r1 = await simula('No acepto, está muy caro.');
    ok(r1.resultado === 'rechazo' && !ventaDe(c2.id), '«No acepto» no acepta');
    const r2 = await simula(`Gracias, lo voy a pensar.\n\nEl vie, 4 dic 2026 a las 10:00, Carsystem escribió:\n> Hola, Taller El Pistón\n> responda este correo con la palabra ACEPTO.`);
    ok(r2.resultado === 'sin_acepto' && !ventaDe(c2.id), `un «ACEPTO» solo en el texto citado (>) no acepta (${JSON.stringify(r2)})`);
    const r3 = (await pedir(a.ctx, 'POST', '/api/ventas/simular-respuesta', { codigo: c2.codigo, texto: 'ACEPTO', de: 'otro@example.com' })).j;
    ok(r3.resultado === 'remitente_distinto' && !ventaDe(c2.id), `un remitente distinto al del cliente no acepta (${JSON.stringify(r3)})`);
    await ir(a.p, '#/ventas', '.ventas-barra');
    await a.p.click('button:has-text("Simular respuesta del cliente")'); await a.p.waitForSelector('dialog.modal #s-txt');
    await a.p.selectOption('#s-cod', c2.codigo); await a.p.fill('#s-txt', 'ACEPTO\n\nGracias, quedo atento a los datos para pagar.');
    await a.p.click('dialog.modal button:has-text("Simular respuesta")'); await a.p.waitForSelector('.toast:has-text("el cliente aceptó")');
    { const v = ventaDe(c2.id); ok(v && v.aceptada_via === 'correo' && v.estado === 'esperando_pago', 'respuesta «ACEPTO» desde el panel: venta vía correo'); }
    { const m = correos(c2.id); ok(m.length === 2 && /Transferencia bancaria \(ejemplo\)/.test(m[1].cuerpo), 'respuesta por correo: se envía el correo con medios de pago'); }

    // ---------- 5) Camino C: la bandeja → el asesor responde → registra la aceptación ----------
    await ir(a.p, `#/bandeja/${c3.id}`, '#borrador');
    await a.p.click('button:has-text("Confirmar y enviar")'); await a.p.waitForSelector('.toast:has-text("Cotización enviada")');
    { const m = correos(c3.id); ok(m.length === 1 && /aceptar\.html\?t=/.test(m[0].cuerpo) && /ACEPTO/.test(m[0].cuerpo), 'la respuesta del asesor también trae el pie de aceptación'); }
    await ir(a.p, `#/cotizaciones/${c3.id}`, '.linea-tiempo');
    await a.p.click('button:has-text("Registrar aceptación")'); await a.p.waitForSelector('dialog.modal #a-nota');
    await a.p.click('dialog.modal .acciones button:has-text("Registrar aceptación")');
    ok(await a.p.locator('dialog.modal .aviso-error').count() === 1, 'registrar aceptación exige la nota');
    await a.p.fill('#a-nota', 'Aceptó por teléfono; habló con el asesor de turno.');
    await a.p.click('dialog.modal .acciones button:has-text("Registrar aceptación")'); await a.p.waitForSelector('.venta-item');
    { const v = ventaDe(c3.id); ok(v && v.aceptada_via === 'asesor' && /Aceptó por teléfono/.test(v.aceptada_evidencia), 'aceptación registrada por el asesor con su nota'); }
    ok(correos(c3.id).length === 2, 'aceptación del asesor: se envía el correo con medios de pago');
    // Sin existencias no se puede confirmar el pago: la venta sigue esperando
    await a.p.reload(); await a.p.waitForSelector('.venta-item');
    const v3 = ventaDe(c3.id);
    await a.p.click(`.venta-item[data-id="${v3.id}"] button:has-text("Confirmar pago")`); await a.p.waitForSelector('dialog.modal #p-metodo');
    await a.p.selectOption('#p-metodo', 'Transferencia bancaria (ejemplo)'); await a.p.click('dialog.modal .acciones button:has-text("Confirmar pago")');
    await a.p.waitForSelector('dialog.modal .aviso-error');
    ok(/existencias/i.test(await a.p.locator('dialog.modal .aviso-error').innerText()) && ventaDe(c3.id).estado === 'esperando_pago', 'sin existencias: el pago no se confirma y la venta sigue esperando');
    await a.p.click('dialog.modal button:has-text("Cancelar")');

    // ---------- 7a) Despachar antes de pagar: 409 ----------
    ok((await pedir(a.ctx, 'POST', `/api/ventas/${ventaDe(c2.id).id}/despacho`, { transportadora: 'Servientrega', guia: '123' })).estado === 409, 'despachar antes del pago responde 409');

    // ---------- 6) Panel «Ventas»: confirmar el pago y despachar (camino A) ----------
    await ir(a.p, '#/ventas', '.venta-item');
    const v1 = ventaDe(c1.id); const contAntes = await contadorVentas(a.p);
    ok(contAntes === 4, `el menú cuenta 4 ventas por atender (${contAntes})`);
    for (const [w, h, n] of [[1280, 900, '1280'], [390, 844, '390']]) {
      const s = n === '1280' ? a : await panel('asesor1', A, w, h);
      if (n === '390') await ir(s.p, '#/ventas', '.venta-item');
      await sinDesborde(s.p, `panel Ventas ${n}`); await s.p.screenshot({ path: `${sal}/venta-04-panel-esperando-${n}.png`, fullPage: true });
      if (n === '390') await s.ctx.close();
    }
    await a.p.click(`.venta-item[data-id="${v1.id}"] button:has-text("Confirmar pago")`); await a.p.waitForSelector('dialog.modal #p-metodo');
    await a.p.screenshot({ path: `${sal}/venta-05-modal-pago.png` });
    await a.p.selectOption('#p-metodo', 'Transferencia bancaria (ejemplo)'); await a.p.fill('#p-ref', '00998877');
    await a.p.click('dialog.modal .acciones button:has-text("Confirmar pago")'); await a.p.waitForSelector('dialog.modal', { state: 'detached' });
    await a.p.waitForSelector('.toast:has-text("confirmado")'); await a.p.waitForSelector('.venta-item');
    {
      const c = cotDe(c1.codigo); ok(c.estado === 'cerrada' && c.cierre_resultado === 'ganada' && c.cierre_motivo === 'venta_concretada', 'pago confirmado: la cotización queda cerrada, ganada, venta concretada');
      const v = ventaDe(c1.id); ok(v.estado === 'pagada' && v.pago_referencia === '00998877' && v.pago_confirmado_por === 'asesor1', 'la venta queda pagada con método y referencia');
      const m = correos(c1.id); ok(m.length === 3 && /Pago confirmado/.test(m[2].asunto) && /preparando el despacho/.test(m[2].cuerpo), 'tercer correo: pago confirmado');
    }
    ok(await a.p.locator(`.venta-item[data-id="${v1.id}"]`).count() === 0, 'la venta pagada sale de «Esperando pago»');
    await a.p.click('#vt-pagada'); await a.p.waitForSelector(`.venta-item[data-id="${v1.id}"]`); ok(true, 'la venta pagada aparece en «Por despachar»');
    await a.p.screenshot({ path: `${sal}/venta-06-panel-por-despachar.png`, fullPage: true });
    await a.p.click(`.venta-item[data-id="${v1.id}"] button:has-text("Despachar")`); await a.p.waitForSelector('dialog.modal #d-trans');
    await a.p.click('dialog.modal .acciones button:has-text("Despachar")'); ok(await a.p.locator('dialog.modal .aviso-error').count() === 1, 'despachar exige transportadora y guía');
    await a.p.fill('#d-trans', 'Servientrega'); await a.p.fill('#d-guia', '2045118893'); await a.p.screenshot({ path: `${sal}/venta-07-modal-despacho.png` });
    await a.p.click('dialog.modal .acciones button:has-text("Despachar")'); await a.p.waitForSelector('dialog.modal', { state: 'detached' });
    await a.p.waitForSelector('.toast:has-text("despachada")'); await a.p.waitForSelector('.ventas-tabs');
    {
      const v = ventaDe(c1.id); ok(v.estado === 'despachada' && v.transportadora === 'Servientrega' && v.guia === '2045118893', 'la venta queda despachada con transportadora y guía');
      const m = correos(c1.id); ok(m.length === 4 && /despachado/.test(m[3].asunto) && /2045118893/.test(m[3].cuerpo) && /Servientrega/.test(m[3].cuerpo), 'cuarto correo: despacho con transportadora y guía');
      fs.writeFileSync(path.join(sal, 'venta-correos.txt'), m.map((x, i) => `===== Correo ${i + 1} =====\nPara: ${x.destinatario}\nAsunto: ${x.asunto}\n\n${x.cuerpo}\n`).join('\n'));
    }
    const contDespues = await contadorVentas(a.p); ok(contDespues === contAntes - 1, `el contador del menú baja al despachar (${contAntes} → ${contDespues})`);
    await a.p.click('#vt-despachada'); await a.p.waitForSelector(`.venta-item[data-id="${v1.id}"]`); ok(true, 'la venta aparece en «Despachadas»');
    await a.p.screenshot({ path: `${sal}/venta-08-panel-despachadas.png`, fullPage: true });
    await ir(a.p, `#/cotizaciones/${c1.id}`, '.linea-tiempo');
    const hechos = await a.p.$$eval('.linea-tiempo li.hecho .paso', (n) => n.map((x) => x.textContent));
    ok(['Aceptada por el cliente', 'Pago confirmado', 'Despachada'].every((x) => hechos.includes(x)), `línea de tiempo de la cotización: ${hechos.join(' → ')}`);
    await a.p.screenshot({ path: `${sal}/venta-09-cotizacion-linea-tiempo.png` });
    { const r = await fetch(`${BASE}/api/venta/estado/${c1.codigo}`); const j = await r.json();
      ok(r.ok && j.estado === 'despachada' && j.guia === '2045118893', 'estado público: despachada con guía');
      ok(!['nombre', 'email', 'cliente', 'total', 'destinatario'].some((k) => k in j) && !JSON.stringify(j).includes('laura@example.com'), 'estado público sin datos personales ni montos'); }

    // ---------- 7b) Enlace alterado ----------
    {
      const { ctx, p } = await pagina(390, 844); const t = new URL(url1).searchParams.get('t'); const malo = t.slice(0, -1) + (t.endsWith('A') ? 'B' : 'A');
      await p.goto(`${BASE}/tienda/aceptar.html?t=${malo}`); await p.waitForSelector('#zona .vacio');
      ok(/no es válido/.test(await p.locator('#zona').innerText()) && await p.locator('.av-btn').count() === 0, 'enlace alterado: aviso y sin botón de aceptar');
      await sinDesborde(p, 'aceptar.html enlace alterado 390'); await p.screenshot({ path: `${sal}/venta-10-enlace-alterado-390.png` });
      await ctx.close();
    }
    ok(errores.length === 0, `sin errores de consola${errores.length ? `: ${errores.join(' | ')}` : ''}`);
  } catch (e) { falla.push(String(e && e.stack || e)); console.error(e); }
  finally { db.close(); await b.close(); srv.kill(); }
  console.log(falla.length ? `\n${falla.length} FALLAS` : '\nTodo en verde');
  process.exit(falla.length ? 1 : 0);
})();
