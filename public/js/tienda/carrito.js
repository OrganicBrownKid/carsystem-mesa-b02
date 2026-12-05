// Carrito de cotizacion (solo ids y cantidades en el almacenamiento del navegador; los precios siempre los calcula el servidor),
// contador de la cabecera y widget flotante (mi lista + asistente de IA + chat con el asesor). Sin innerHTML.
(() => {
  const { el, api, vaciar } = CS;
  const CLAVE = 'cs_carrito'; const MAX_LINEAS = 20; const MAX_CANT = 1000;

  // ---- Almacen ----
  const limpiar = (xs) => {
    const m = new Map();
    for (const x of Array.isArray(xs) ? xs : []) {
      const id = Number(x && x.id); const n = Number(x && x.n);
      if (Number.isInteger(id) && id > 0 && Number.isInteger(n) && n > 0 && m.size < MAX_LINEAS) m.set(id, Math.min(n, MAX_CANT));
    }
    return [...m].map(([id, n]) => ({ id, n }));
  };
  const ALMACEN = () => localStorage;
  let memoria = [];
  const leer = () => { try { return limpiar(JSON.parse(ALMACEN().getItem(CLAVE) || '[]')); } catch { return limpiar(memoria); } };
  const guardar = (xs) => {
    xs = limpiar(xs); memoria = xs;
    try { ALMACEN().setItem(CLAVE, JSON.stringify(xs)); } catch { /* sin almacenamiento: queda en memoria */ }
    document.dispatchEvent(new CustomEvent('carrito:cambio'));
  };
  const cantidadTotal = () => leer().reduce((a, x) => a + x.n, 0);
  const agregar = (id, n = 1) => {
    const xs = leer(); const x = xs.find((y) => y.id === id);
    if (x) x.n = Math.min(MAX_CANT, x.n + n);
    else if (xs.length >= MAX_LINEAS) return false;
    else xs.push({ id, n });
    guardar(xs); return true;
  };
  const fijar = (id, n) => guardar(n < 1 ? leer().filter((x) => x.id !== id) : leer().map((x) => (x.id === id ? { id, n: Math.min(n, MAX_CANT) } : x)));
  const quitar = (id) => guardar(leer().filter((x) => x.id !== id));
  const vaciarTodo = () => guardar([]);

  // Aviso para lectores de pantalla y mensaje breve visible.
  let regionAviso = null; let tAviso;
  const avisar = (texto) => {
    if (!regionAviso) { regionAviso = el('div', { class: 'toast cw-aviso oculto', role: 'status', 'aria-live': 'polite' }); document.body.append(regionAviso); }
    regionAviso.textContent = texto; regionAviso.classList.remove('oculto');
    clearTimeout(tAviso); tAviso = setTimeout(() => regionAviso.classList.add('oculto'), 2500);
  };

  // Boton "+" de tarjetas y ficha. `etiqueta` agrega texto visible (ficha); siempre lleva aria-label.
  function boton(r, { etiqueta = false } = {}) {
    const b = el('button', { type: 'button', class: `btn btn-sec cw-mas${etiqueta ? ' cw-mas-txt' : ''}`, 'aria-label': 'Agregar a mi cotización', title: 'Agregar a mi cotización' },
      el('span', { 'aria-hidden': 'true', class: 'cw-mas-signo' }, '+'), etiqueta ? el('span', {}, 'Agregar a mi cotización') : null);
    b.addEventListener('click', () => {
      if (!agregar(r.id)) return avisar(`Su lista admite hasta ${MAX_LINEAS} referencias.`);
      const n = (leer().find((x) => x.id === r.id) || {}).n || 1;
      avisar(`${r.nombre}: ${n} en su lista`);
    });
    return b;
  }

  // Catalogo (una sola vez) para mostrar nombres en el widget.
  let catP = null;
  const catalogo = () => (catP ||= api('/api/catalogo').then((rs) => new Map(rs.map((r) => [r.id, r]))).catch(() => { catP = null; return new Map(); }));

  // ---- Contador de la cabecera ----
  const refrescarContador = () => {
    const n = cantidadTotal(); const a = document.getElementById('cab-carrito');
    if (!a) return;
    const s = a.querySelector('.cab-n'); s.textContent = n ? String(n) : ''; s.classList.toggle('oculto', !n);
    a.setAttribute('aria-label', n ? `Mi cotización, ${n} unidades en la lista` : 'Mi cotización, lista vacía');
  };

  window.Carrito = { leer, agregar, fijar, quitar, vaciar: vaciarTodo, cantidadTotal, boton, avisar, catalogo, MAX_LINEAS, MAX_CANT };

  // ---- Widget flotante ----
  function widget() {
    const vistas = {}; let actual = 'lista'; let abierto = false;
    const burbuja = el('button', { type: 'button', class: 'cw-burbuja', 'aria-expanded': 'false', 'aria-controls': 'cw-panel', 'aria-label': 'Abrir mi cotización y asistente' },
      T.icono('pieza', 22), el('span', { class: 'cw-cuenta oculto', 'aria-hidden': 'true' }));
    const cerrarBtn = el('button', { type: 'button', class: 'btn btn-fantasma cw-cerrar', 'aria-label': 'Cerrar' }, '×');
    const pestanas = el('div', { class: 'cw-tabs', role: 'tablist', 'aria-label': 'Secciones' });
    const cuerpo = el('div', { class: 'cw-cuerpo' });
    const panel = el('section', { id: 'cw-panel', class: 'cw-panel oculto', role: 'dialog', 'aria-label': 'Mi cotización y asistente' },
      el('div', { class: 'cw-cab' }, el('strong', {}, 'Mi cotización'), cerrarBtn), pestanas, cuerpo);
    const raiz = el('div', { class: 'cw' }, panel, burbuja);
    document.body.append(raiz);

    const NOMBRES = [['lista', 'Mi lista'], ['asistente', 'Asistente'], ['asesor', 'Asesor']];
    const tabs = {};
    for (const [k, t] of NOMBRES) {
      tabs[k] = el('button', { type: 'button', class: 'pestana', role: 'tab', id: `cw-t-${k}`, 'aria-controls': `cw-v-${k}`, 'aria-selected': 'false', onclick: () => ir(k) }, t);
      pestanas.append(tabs[k]);
      vistas[k] = el('div', { class: 'cw-vista oculto', id: `cw-v-${k}`, role: 'tabpanel', 'aria-labelledby': `cw-t-${k}` });
      cuerpo.append(vistas[k]);
    }
    const ir = (k) => {
      actual = k;
      for (const [n] of NOMBRES) { tabs[n].setAttribute('aria-selected', String(n === k)); vistas[n].classList.toggle('oculto', n !== k); }
      if (k === 'lista') pintarLista(); if (k === 'asistente') asistente(); if (k === 'asesor') asesor();
    };

    // -- Mi lista
    async function pintarLista() {
      const v = vaciar(vistas.lista); const xs = leer();
      if (!xs.length) { v.append(el('p', { class: 'suave' }, 'Aún no agregó repuestos. Use el botón «+» del catálogo o pídale ayuda al asistente.'),
        el('a', { class: 'btn btn-sec', href: '/#catalogo' }, 'Ver el catálogo')); }
      else {
        const cat = await catalogo();
        if (actual !== 'lista') return;
        const ul = el('ul', { class: 'cw-lista' });
        for (const x of xs) {
          const r = cat.get(x.id); if (!r) continue;
          ul.append(el('li', {}, el('div', { class: 'cw-nom' }, el('strong', {}, r.nombre), el('span', { class: 'suave' }, `${r.marca} ${r.linea} ${r.anio}`)),
            el('div', { class: 'cw-cant' },
              el('button', { type: 'button', class: 'btn btn-sec cw-paso', 'aria-label': `Quitar una unidad de ${r.nombre}`, onclick: () => fijar(x.id, x.n - 1) }, '−'),
              el('span', { 'aria-label': `${x.n} unidades` }, String(x.n)),
              el('button', { type: 'button', class: 'btn btn-sec cw-paso', 'aria-label': `Agregar una unidad de ${r.nombre}`, onclick: () => fijar(x.id, x.n + 1) }, '+'),
              el('button', { type: 'button', class: 'btn btn-fantasma cw-paso', 'aria-label': `Quitar ${r.nombre} de la lista`, onclick: () => quitar(x.id) }, '×'))));
        }
        v.append(ul);
      }
      v.append(el('div', { class: 'cw-acc' },
        xs.length ? el('a', { class: 'btn', href: '/tienda/mi-cotizacion.html' }, 'Ver cotización') : null,
        el('button', { type: 'button', class: 'btn btn-sec', onclick: () => ir('asesor') }, 'Hablar con un asesor')));
    }

    // -- Asistente de IA
    let asistenteMontado = false; const hist = []; let pedirAsesor = false;
    function asistente() {
      if (asistenteMontado) return; asistenteMontado = true;
      const v = vistas.asistente;
      const log = el('div', { class: 'cw-log', role: 'log', 'aria-live': 'polite', 'aria-relevant': 'additions', 'aria-label': 'Conversación con el asistente' });
      const msg = el('div', { 'aria-live': 'polite' });
      const entrada = el('input', { type: 'text', id: 'cw-asist-q', maxlength: '300', autocomplete: 'off', placeholder: 'Ej.: pastillas de freno para Spark GT 2018', required: true });
      const enviar = el('button', { type: 'submit', class: 'btn' }, 'Enviar');
      const burbujaMsg = (clase, texto) => { const d = el('div', { class: `cw-msg ${clase}` }, texto); log.append(d); log.scrollTop = log.scrollHeight; return d; };
      burbujaMsg('cw-asistente', 'Hola, soy el asistente de Carsystem. Cuénteme qué repuesto busca o su vehículo (marca, línea y año). No fijo precios: los ve calculados en «Ver cotización».');
      const form = el('form', { class: 'cw-form', novalidate: true, onsubmit: async (ev) => {
        ev.preventDefault(); vaciar(msg);
        const q = entrada.value.trim(); if (!q) return;
        burbujaMsg('cw-cliente', q); entrada.value = ''; enviar.disabled = true;
        const espera = burbujaMsg('cw-asistente suave', 'Buscando…');
        try {
          const r = await api('/api/asistente/mensaje', { metodo: 'POST', cuerpo: { mensaje: q, historial: hist.slice(-6), carrito: leer().map((x) => x.id) } });
          espera.remove(); const d = burbujaMsg('cw-asistente', r.respuesta);
          hist.push({ rol: 'usuario', texto: q }, { rol: 'asistente', texto: r.respuesta.slice(0, 300) }); while (hist.length > 6) hist.shift();
          if (r.necesita_asesor) d.append(el('button', { type: 'button', class: 'btn cw-sug', onclick: () => { pedirAsesor = true; ir('asesor'); } }, 'Hablar con un asesor'));
          for (const s of r.sugerencias || []) {
            const b = el('button', { type: 'button', class: 'btn btn-sec cw-sug' }, `Agregar: ${s.nombre} (${s.marca} ${s.linea} ${s.anio})`);
            b.addEventListener('click', () => { if (agregar(s.id)) { b.disabled = true; b.textContent = `Agregado: ${s.nombre}`; avisar(`${s.nombre} agregado a su lista`); } else avisar(`Su lista admite hasta ${MAX_LINEAS} referencias.`); });
            d.append(b);
          }
        } catch (e) { espera.remove(); msg.append(CS.mensaje('error', e.estado === 429 ? 'Hizo muchas consultas seguidas. Espere unos minutos o hable con un asesor.' : e.message));
          if (e.estado === 429) { const o = el('button', { type: 'button', class: 'btn cw-sug', onclick: () => { pedirAsesor = true; ir('asesor'); } }, 'Hablar con un asesor'); msg.append(o); }
        }
        enviar.disabled = false; entrada.focus();
      } }, el('label', { class: 'visually-hidden', for: 'cw-asist-q' }, 'Escriba su pregunta'), entrada, enviar);
      v.append(log, msg, form, el('p', { class: 'ayuda-texto' }, 'Solo preguntas, con palabras: no se admiten archivos, códigos ni enlaces. La IA puede equivocarse: un asesor confirma compatibilidad y existencias.'));
    }

    // -- Chat con el asesor: sin codigos ni correos; el cliente confirma y el asesor recibe el resumen del chat con la IA
    let asesorMontado = null;
    function asesor() {
      const v = vistas.asesor;
      let ult = null; try { ult = sessionStorage.getItem('cs_ultima'); } catch { /* sin almacenamiento */ }
      let pase = ''; try { pase = (ult && sessionStorage.getItem(`cs_chat_${ult}`)) || ChatAsesor.paseGuardado(); } catch { /* sin almacenamiento */ }
      if (pase) { if (asesorMontado === pase) return; asesorMontado = pase; vaciar(v); ChatAsesor.montar(v, { pase, activo: () => abierto && actual === 'asesor', alPerder: () => { asesorMontado = null; try { sessionStorage.removeItem('cs_chat_asist'); } catch { /* nada */ } asesor(); } }); return; }
      asesorMontado = null; vaciar(v);
      const msg = el('div', { 'aria-live': 'polite' });
      const ir2 = el('button', { type: 'button', class: 'btn' }, 'Sí, hablar con un asesor');
      ir2.addEventListener('click', async () => {
        ir2.disabled = true; vaciar(msg);
        try { const p = await ChatAsesor.abrirDesdeAsistente(hist.slice(-6), leer().map((x) => x.id)); asesorMontado = p; vaciar(v); ChatAsesor.montar(v, { pase: p, activo: () => abierto && actual === 'asesor' }); }
        catch (e) { ir2.disabled = false; msg.append(CS.mensaje('error', e.estado === 429 ? 'Ya envió varias solicitudes. Espere unos minutos.' : e.message)); }
      });
      v.append(el('p', {}, pedirAsesor ? 'Para esto lo mejor es que lo atienda un asesor.' : 'Puede hablar con un asesor de Carsystem.'),
        el('p', { class: 'ayuda-texto' }, 'El asesor verá un resumen de su chat con el asistente y su lista actual. No necesita códigos ni correo para empezar.'), msg, el('div', { class: 'cw-acc' }, ir2));
    }

    function abrir(v) {
      abierto = true; panel.classList.remove('oculto'); marcar(true); ir(v || actual);
      tabs[actual].focus();
    }
    const icono = () => document.getElementById('cab-carrito');
    const marcar = (v) => { burbuja.setAttribute('aria-expanded', v ? 'true' : 'false'); const a = icono(); if (a) a.setAttribute('aria-expanded', v ? 'true' : 'false'); };
    function cerrar() { abierto = false; panel.classList.add('oculto'); marcar(false); (icono() || burbuja).focus(); }
    burbuja.addEventListener('click', () => (abierto ? cerrar() : abrir()));
    // El icono del carrito de la cabecera abre y cierra la previsualización (sin salir de la página).
    // Con clic medio o Ctrl/Cmd, o estando ya en «Mi cotización», sigue siendo un enlace normal.
    document.addEventListener('click', (ev) => {
      const a = ev.target.closest && ev.target.closest('#cab-carrito');
      if (!a || ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.shiftKey || location.pathname.endsWith('mi-cotizacion.html')) return;
      ev.preventDefault(); abierto ? cerrar() : abrir('lista');
    });
    { const a = icono(); if (a) { a.setAttribute('aria-haspopup', 'dialog'); a.setAttribute('aria-controls', 'cw-panel'); a.setAttribute('aria-expanded', 'false'); } }
    cerrarBtn.addEventListener('click', cerrar);
    document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && abierto) cerrar(); });
    document.addEventListener('carrito:cambio', () => { const n = cantidadTotal(); const c = burbuja.querySelector('.cw-cuenta'); c.textContent = n ? String(n) : ''; c.classList.toggle('oculto', !n); if (abierto && actual === 'lista') pintarLista(); });
    const n0 = cantidadTotal(); if (n0) { const c = burbuja.querySelector('.cw-cuenta'); c.textContent = String(n0); c.classList.remove('oculto'); }
    window.addEventListener('storage', (ev) => { if (ev.key === CLAVE) { refrescarContador(); document.dispatchEvent(new CustomEvent('carrito:cambio')); } });
    window.CarritoWidget = { abrir, cerrar };
  }

  // Contador en la cabecera (el enlace lo crea base.js; aqui solo se actualiza).
  document.addEventListener('carrito:cambio', refrescarContador);
  refrescarContador();
  widget();
})();
