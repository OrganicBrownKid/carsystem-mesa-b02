// Base de la tienda: cabecera fija, franja de menu, pie, sesion e inicio de sesion. Sin innerHTML; todo con nodos.
(() => {
  const { el, api, vaciar } = CS;
  const NS = 'http://www.w3.org/2000/svg';
  const ICONOS = {
    busca: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    pieza: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/><circle cx="12" cy="12" r="8"/>',
    reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    visto: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    alerta: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/>',
    carrito: '<path d="M3 4h2.2l2.1 10.2a1.5 1.5 0 0 0 1.5 1.2h8.4a1.5 1.5 0 0 0 1.5-1.1L20.5 8H6.1"/><circle cx="9.5" cy="19.5" r="1.3"/><circle cx="17" cy="19.5" r="1.3"/>',
    frenos: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.5"/><path d="M12 3.5a8.5 8.5 0 0 1 7.4 4.3l-3.2 1.8A4.8 4.8 0 0 0 12 7.2Z"/><circle cx="7.5" cy="12" r=".6"/><circle cx="12" cy="16.5" r=".6"/><circle cx="16.5" cy="12" r=".6"/>',
    motor: '<path d="M4 10h2V8h4V6h4v2h3l2 3h2v5h-2l-2 3H8l-2-2H4Z"/><path d="M10 6V4h4v2"/>',
    suspension: '<path d="M12 2.5v3M12 18.5v3"/><rect x="9.5" y="5.5" width="5" height="4" rx="1"/><path d="M8 11l8 1.5M8 13.5l8 1.5M8 16l8 1.5"/><rect x="10.5" y="9.5" width="3" height="9" rx="1"/>',
    electrico: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M7 7V5h3v2M14 7V5h3v2M7.5 13.5h3M15 12v3M13.5 13.5h3"/>',
    refrigeracion: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 4v16M12 4v16M16 4v16"/>',
    escudo: '<path d="M12 3 5 6v5.5c0 4.3 3 7.9 7 9.5 4-1.6 7-5.2 7-9.5V6Z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
    papelera: '<path d="M4 7h16M10 7V4.5h4V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/>',
    chat: '<path d="M4 18.5 5.3 15A7.5 7.5 0 1 1 8.5 18Z"/><path d="M9.5 9.5c0 2.5 2.5 5 5 5l1.2-1.4-1.8-1-.9.8c-.9-.4-1.7-1.2-2.1-2.1l.8-.9-1-1.8Z"/>',
    filtros: '<ellipse cx="12" cy="6" rx="7" ry="2.5"/><path d="M5 6v12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V6"/><path d="M8.5 9v9M12 9.2v9.3M15.5 9v9"/>',
  };
  // Los iconos son constantes propias (no datos), se arman con DOMParser sin tocar innerHTML.
  const icono = (nombre, tam = 18, trazo = 1.75) => {
    const doc = new DOMParser().parseFromString(`<svg xmlns="${NS}" viewBox="0 0 24 24" width="${tam}" height="${tam}" fill="none" stroke="currentColor" stroke-width="${trazo}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONOS[nombre]}</svg>`, 'image/svg+xml');
    return document.importNode(doc.documentElement, true);
  };
  const $ = (id) => document.getElementById(id);

  // Codigo de campana: se guarda al llegar con ?c=CODIGO y no se muestra.
  try {
    const c = (new URLSearchParams(location.search).get('c') || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 30).toUpperCase();
    if (c.length >= 3 && !location.pathname.endsWith('baja.html')) sessionStorage.setItem('cs_campana', c);
  } catch { /* sin almacenamiento */ }
  const campana = () => { try { return sessionStorage.getItem('cs_campana') || null; } catch { return null; } };

  let sesionP = null;
  const sesion = () => (sesionP ||= api('/api/auth/me').catch(() => null));
  // Pide un endpoint que puede no existir todavia: devuelve null (estado vacio) si no esta.
  const opcional = async (ruta, op) => {
    try { return await api(ruta, op); } catch (e) { if (e.estado === 404 || e.estado === 401 || e.estado === 405) return null; throw e; }
  };
  let filtrosP = null;
  const filtros = () => (filtrosP ||= api('/api/catalogo/filtros').catch(() => []));
  const esInicio = () => location.pathname === '/' || location.pathname === '/index.html';

  const ir = (params) => { // aplica filtro del menu: en portada sin recargar, en otras paginas navegando
    const u = new URLSearchParams(params);
    if (esInicio()) { history.pushState(null, '', `/?${u}`); document.dispatchEvent(new CustomEvent('tienda:filtro')); $('catalogo')?.scrollIntoView(); }
    else location.href = `/?${u}#catalogo`;
  };

  // Un solo cuadro: con correo (tiene @) entra el cliente; con usuario, el equipo. También permite crear la cuenta.
  function dialogoIngreso() {
    const msg = el('div', { 'aria-live': 'polite' });
    const usuario = el('input', { type: 'text', id: 'li-usuario', autocomplete: 'username', required: true });
    const clave = el('input', { type: 'password', id: 'li-clave', autocomplete: 'current-password', required: true });
    const ab = CSAntibot.campo('li-antibot', { perezoso: true });
    const dlg = el('dialog', { class: 'modal', 'aria-labelledby': 'li-titulo' },
      el('form', { method: 'dialog', onsubmit: async (ev) => {
        ev.preventDefault(); vaciar(msg);
        const id = usuario.value.trim();
        try {
          const u = await api('/api/auth/login', { metodo: 'POST', cuerpo: { usuario: id, clave: clave.value, ...ab.datos() } });
          if (u.requiere_otp) { location.href = '/equipo/'; return; }
          location.href = (u.rol === 'asesor' || u.rol === 'gerencia') ? '/equipo/' : location.href;
        } catch (e) { msg.append(CS.mensaje('error', e.message)); ab.recargar(); }
      } },
      el('h2', { id: 'li-titulo' }, 'Ingresar'),
      el('label', { class: 'campo', for: 'li-usuario' }, 'Correo electrónico o usuario'), usuario,
      el('label', { class: 'campo', for: 'li-clave' }, 'Clave'), clave,
      ab.nodos,
      msg,
      el('div', { class: 'fila' }, el('button', { class: 'btn', type: 'submit' }, 'Ingresar'),
        el('button', { class: 'btn btn-sec', type: 'button', onclick: () => { dlg.close(); window.abrirRegistro(); } }, 'Crear cuenta'),
        el('button', { class: 'btn btn-sec', type: 'button', onclick: () => dlg.close() }, 'Cancelar'))));
    document.body.append(dlg);
    const abrir = dlg.showModal.bind(dlg); dlg.showModal = () => { ab.recargar(); abrir(); };
    return dlg;
  }

  function dialogoRegistro() {
    const msg = el('div', { 'aria-live': 'polite' });
    const f = (id, tipo, ac) => el('input', { type: tipo, id, autocomplete: ac, required: true });
    const nombre = f('rg-nombre', 'text', 'name'); const email = f('rg-email', 'email', 'email'); const clave = f('rg-clave', 'password', 'new-password');
    const ley = el('input', { type: 'checkbox', id: 'rg-ley' });
    const ab = CSAntibot.campo('rg-antibot', { perezoso: true });
    const dlg = el('dialog', { class: 'modal', 'aria-labelledby': 'rg-titulo' },
      el('form', { method: 'dialog', novalidate: true, onsubmit: async (ev) => {
        ev.preventDefault(); vaciar(msg);
        if (!ley.checked) return msg.append(CS.mensaje('error', 'Para crear su cuenta debe autorizar el tratamiento de sus datos.'));
        try {
          await api('/api/cuenta/registro', { metodo: 'POST', cuerpo: { nombre: nombre.value.trim(), email: email.value.trim(), clave: clave.value, acepta_ley1581: true, ...ab.datos() } });
          location.href = location.href;
        } catch (e) { msg.append(CS.mensaje('error', e.message)); ab.recargar(); }
      } },
      el('h2', { id: 'rg-titulo' }, 'Crear cuenta'),
      el('label', { class: 'campo', for: 'rg-nombre' }, 'Nombre'), nombre,
      el('label', { class: 'campo', for: 'rg-email' }, 'Correo electrónico'), email,
      el('label', { class: 'campo', for: 'rg-clave' }, 'Clave (mínimo 8, con letras y números)'), clave,
      el('div', { class: 'casilla' }, ley, el('label', { for: 'rg-ley' }, 'Autorizo el tratamiento de mis datos (Ley 1581).')),
      ...ab.nodos,
      msg,
      el('div', { class: 'fila' }, el('button', { class: 'btn', type: 'submit' }, 'Crear cuenta'), el('button', { class: 'btn btn-sec', type: 'button', onclick: () => dlg.close() }, 'Cancelar'))));
    document.body.append(dlg);
    const abrir = dlg.showModal.bind(dlg); dlg.showModal = () => { ab.recargar(); abrir(); };
    return dlg;
  }

  async function montarCabecera() {
    const raiz = $('cabecera'); if (!raiz) return;
    const pagina = location.pathname;
    const q = el('input', { type: 'search', id: 'buscar', placeholder: 'Buscar repuesto o referencia', autocomplete: 'off', 'aria-label': 'Buscar repuestos' });
    q.value = new URLSearchParams(location.search).get('q') || '';
    const buscador = el('form', { class: 'buscador', role: 'search', onsubmit: (ev) => {
      ev.preventDefault();
      if (esInicio()) { document.dispatchEvent(new CustomEvent('tienda:buscar', { detail: q.value })); $('catalogo')?.scrollIntoView(); } else location.href = `/?q=${encodeURIComponent(q.value.trim())}#catalogo`;
    } }, icono('busca'), q, el('button', { class: 'btn buscador-btn', type: 'button', onclick: () => buscador.requestSubmit() }, 'Buscar'));
    // type=button: el formulario de la página sigue siendo el único button[type=submit] (lo usan las pruebas e2e); Enter envía igual.
    if (esInicio()) q.addEventListener('input', () => document.dispatchEvent(new CustomEvent('tienda:buscar', { detail: q.value })));

    // Navegación principal en píldoras (la activa con fondo verde agua).
    const nav = el('nav', { class: 'cab-nav', 'aria-label': 'Principal' });
    for (const [href, texto, activo] of [['/', 'Inicio', esInicio()], ['/tienda/cotizar.html', 'Cotizar', pagina.endsWith('cotizar.html')],
      ['/tienda/mis-cotizaciones.html', 'Mis cotizaciones', pagina.endsWith('mis-cotizaciones.html')], ['/tienda/ayuda.html', 'Ayuda', pagina.endsWith('ayuda.html')]]) {
      nav.append(el('a', { class: 'nav-item', href, 'aria-current': activo ? 'page' : null }, texto));
    }

    const der = el('div', { class: 'cab-der' });
    raiz.className = 'cab';
    raiz.append(el('div', { class: 'cab-fila' },
      el('a', { class: 'marca', href: '/' }, el('img', { class: 'logo', src: '/img/logo-carsystem.png', alt: 'Carsystem, ir al inicio', width: '120', height: '78' })),
      nav, buscador, der));

    // Lista de la cotizacion en curso; carrito.js actualiza el contador (.cab-n) y el aria-label.
    der.append(el('a', { class: 'cab-carrito', id: 'cab-carrito', href: '/tienda/mi-cotizacion.html', 'aria-label': 'Mi cotización', 'aria-current': pagina.endsWith('mi-cotizacion.html') ? 'page' : null },
      icono('carrito', 22), el('span', { class: 'visually-hidden' }, 'Mi cotización'), el('span', { class: 'cab-n contador-naranja oculto', 'aria-hidden': 'true' })));
    const s = await sesion();
    if (!s) {
      const dlg = dialogoIngreso();
      der.append(el('button', { class: 'btn btn-sec cab-ingresar', type: 'button', onclick: () => { dlg.showModal(); document.getElementById('li-usuario').focus(); } }, 'Ingresar'));
      const reg = dialogoRegistro();
      window.abrirIngreso = () => dlg.showModal(); window.abrirRegistro = () => reg.showModal();
    } else {
      const menu = el('div', { class: 'menu-usuario oculto' },
        el('span', { class: 'suave' }, s.nombre || s.usuario),
        (s.rol === 'asesor' || s.rol === 'gerencia') ? el('a', { class: 'enlace', href: '/equipo/' }, 'Ir al panel del equipo') : null,
        el('a', { class: 'enlace', href: '/tienda/cuenta.html' }, 'Mi cuenta y privacidad'),
        el('button', { class: 'enlace', type: 'button', onclick: async () => { await api('/api/auth/logout', { metodo: 'POST' }).catch(() => {}); location.href = '/'; } }, 'Salir'));
      const av = el('button', { class: 'avatar', type: 'button', 'aria-label': `Cuenta de ${s.nombre || s.usuario}`, 'aria-expanded': 'false', onclick: () => { const o = menu.classList.toggle('oculto'); av.setAttribute('aria-expanded', String(!o)); } }, (s.nombre || s.usuario || '?').trim().charAt(0).toUpperCase());
      der.append(av); raiz.append(menu);
    }
  }

  function montarPie() {
    const p = $('pie'); if (!p) return;
    p.className = 'pie';
    p.append(el('div', { class: 'pie-in' },
      el('nav', { 'aria-label': 'Información legal', class: 'fila' },
        el('a', { href: '/tienda/legal.html#politica' }, 'Política de datos'), el('a', { href: '/tienda/legal.html#terminos' }, 'Términos'),
        el('a', { href: '/tienda/legal.html#contacto' }, 'Contacto'), el('a', { href: '/baja.html' }, 'Darme de baja'),
        el('a', { href: '/tienda/estado.html' }, 'Consultar una cotización'), el('a', { href: '/tienda/creditos.html' }, 'Créditos de imágenes')),
      el('span', {}, '© Carsystem 360')));
  }

  const tarjetaVacia = (texto, accion) => el('div', { class: 'vacio' }, icono('pieza', 40), el('p', {}, texto), accion || null);
  const cargando = (n = 4) => Array.from({ length: n }, () => el('div', { class: 'esqueleto tarjeta', 'aria-hidden': 'true' }, el('div', { class: 'foto' })));
  const ESTADOS = { en_revision: ['En revisión', 'i-alerta'], respondida: ['Respondida', 'i-exito'], pendiente_asesor: ['En revisión', 'i-alerta'], respondida_auto: ['Respondida', 'i-exito'], respondida_asesor: ['Respondida', 'i-exito'], cerrada: ['Cerrada', ''], ganada: ['Ganada', 'i-exito'], perdida: ['Perdida', 'i-error'], vencida: ['Vencida', 'i-error'] };
  const insigniaEstado = (e) => { const [t, c] = ESTADOS[e] || [e || '—', '']; return el('span', { class: `insignia ${c}` }, t); };

  // Categoría por prefijo del código del expediente (FR-, MO-…) o, si no, por palabras del nombre. Lo usan la tarjeta y el resumen del carrito.
  const PREFIJOS = { FR: 'Frenos', MO: 'Motor', SU: 'Suspensión', EL: 'Eléctrico', RE: 'Refrigeración', FI: 'Filtros' };
  const PALABRAS = [[/fren|pastilla|disco/i, 'Frenos'], [/filtro/i, 'Filtros'], [/amortigu|r[oó]tula|suspensi/i, 'Suspensión'],
    [/bater|alternador|faro|buj[ií]a|el[eé]ctric/i, 'Eléctrico'], [/radiador|termostato|bomba de agua|refrig/i, 'Refrigeración'], [/.*/, 'Motor']];
  const categoria = (r) => PREFIJOS[String(r.codigo || '').slice(0, 2).toUpperCase()] || PALABRAS.find(([re]) => re.test(r.nombre || ''))[1];
  const ICONO_CAT = { Frenos: 'frenos', Motor: 'motor', 'Suspensión': 'suspension', 'Eléctrico': 'electrico', 'Refrigeración': 'refrigeracion', Filtros: 'filtros' };
  // Fotos propias en /img/repuestos/<codigo>.webp: se listan aquí solo las que existen (ver public/img/CREDITOS.md).
  const FOTOS = new Set(['FR-101', 'FR-102', 'MO-201', 'MO-202', 'SU-301', 'SU-302', 'EL-401', 'EL-402', 'RE-501', 'RE-502', 'FI-601', 'FI-602']);
  const fotoDe = (r) => (/^\/[\w\/.-]+$/.test(r.foto || '') ? r.foto : FOTOS.has(r.codigo) ? `/img/repuestos/${r.codigo}.webp` : null);
  // Miniatura: foto si existe; si no, el ícono de la categoría sobre fondo neutro.
  const miniatura = (r, clase, tam = 24) => { const f = fotoDe(r); return el('span', { class: clase, 'aria-hidden': 'true' }, f ? el('img', { src: f, alt: '', loading: 'lazy' }) : icono(ICONO_CAT[categoria(r)], tam, 1.5)); };

  window.T = { icono, PREFIJOS, categoria, ICONO_CAT, fotoDe, miniatura, sesion, opcional, filtros, campana, esInicio, tarjetaVacia, cargando, insigniaEstado, $ };
  montarCabecera(); montarPie();
  // Seguimiento automatico: Vercel no tiene temporizadores; las paginas avisan a la API (maximo 1 vez/minuto por navegador).
  try { const t0 = Number(sessionStorage.getItem('cs_tick') || 0); if (Date.now() - t0 > 60e3) { sessionStorage.setItem('cs_tick', String(Date.now())); fetch('/api/seguimiento/tick', { method: 'POST', keepalive: true }).catch(() => {}); } } catch { /* sin almacenamiento */ }
})();
