// Núcleo del panel: íconos, sesión, menú por rol, cabecera, rutas por hash y utilidades de vista.
// Todo el contenido dinámico entra con textContent (CS.el); sin innerHTML.
window.PANEL = (() => {
  const { el, api, vaciar } = CS;
  const $ = (id) => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const ICONOS = {
    inicio: 'M3 11l9-8 9 8M5 10v10h14V10', bandeja: 'M3 13l3-8h12l3 8v6H3zM3 13h5l1 3h6l1-3h5',
    cotizaciones: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7', seguimiento: 'M4 12a8 8 0 0114-5l2 2M20 4v5h-5M20 12a8 8 0 01-14 5l-2-2M4 20v-5h5',
    clientes: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6', inventario: 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10',
    tablero: 'M4 20V10M10 20V4M16 20v-8M22 20H2', precios: 'M12 3v18M16 7H10a3 3 0 000 6h4a3 3 0 010 6H8',
    ajustes: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4', campanas: 'M4 4v17M4 5h13l-2 4 2 4H4',
    cartera: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 3v9h9', contenidos: 'M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3',
    admin: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19 12l2-1-2-4-2 1-2-1-1-2H10L9 7 7 8 5 7l-2 4 2 1v2l-2 1 2 4 2-1 2 1 1 2h4l1-2 2-1 2 1 2-4-2-1z',
    menu: 'M4 6h16M4 12h16M4 18h16', plegar: 'M4 4h16v16H4zM9 4v16', campana: 'M6 16V11a6 6 0 0112 0v5l2 2H4zM10 21h4',
    chats: 'M4 5h16v11H9l-5 4zM8 9h8M8 12h5',
    vacio: 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10',
    doc: 'M5 4.5A1.5 1.5 0 016.5 3H19v15H6.5A1.5 1.5 0 005 19.5zM5 19.5A1.5 1.5 0 006.5 21H19v-3M9 7h6M9 10.5h4',
    salir: 'M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9', flecha: 'M9 6l6 6-6 6', atras: 'M15 6l-6 6 6 6',
    reloj: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2', check: 'M20 6L9 17l-5-5', cerrar: 'M18 6L6 18M6 6l12 12',
    alerta: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 8v5M12 16.5v.01',
    enviar: 'M21 3L10 14M21 3l-7 18-4-7-7-4z', mas: 'M12 5v14M5 12h14', descargar: 'M12 4v11M7 10l5 5 5-5M5 20h14',
    columnas: 'M4 4h16v16H4zM10 4v16M15 4v16', copiar: 'M9 9h11v11H9zM5 15H4V4h11v1', filtro: 'M4 5h16l-6 7v6l-4 2v-8z',
    puntos: 'M5 13a1 1 0 110-2 1 1 0 010 2zM12 13a1 1 0 110-2 1 1 0 010 2zM19 13a1 1 0 110-2 1 1 0 010 2z',
    auto: 'M3 16v-4l2-5h14l2 5v4h-2M3 16h2M9 16h6M3 12h18M5 16a2 2 0 104 0 2 2 0 00-4 0M15 16a2 2 0 104 0 2 2 0 00-4 0',
    canal: 'M3 10v4h3l5 4V6L6 10zM15 9.5a3.5 3.5 0 010 5M18 7a7 7 0 010 10', estado: 'M12 21a9 9 0 100-18 9 9 0 000 18zM8.5 12l2.5 2.5 4.5-5',
    externo: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
    orden: 'M8 9l4-4 4 4M8 15l4 4 4-4', sube: 'M8 14l4-4 4 4', baja: 'M8 10l4 4 4-4',
    web: 'M12 21a9 9 0 100-18 9 9 0 000 18zM3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18',
    telefono: 'M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2', tienda: 'M4 10v10h16V10M3 10l2-6h14l2 6zM9 20v-6h6v6',
    ventas: 'M3 4h2l2.4 10.5h10.8L20.5 7H6.2M9.5 19.5a1 1 0 100-2 1 1 0 000 2zM17 19.5a1 1 0 100-2 1 1 0 000 2z', correo: 'M3 6h18v12H3zM3 6l9 7 9-7',
  };
  const icono = (n) => {
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', '18'); s.setAttribute('height', '18');
    s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.5');
    s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(NS, 'path'); p.setAttribute('d', ICONOS[n] || ICONOS.vacio); s.append(p); return s;
  };

  const MENU_ASESOR = [['inicio', 'Inicio'], ['bandeja', 'Bandeja'], ['cotizaciones', 'Cotizaciones'], ['ventas', 'Ventas'], ['chats', 'Chats'], ['seguimiento', 'Seguimiento'], ['clientes', 'Clientes'], ['inventario', 'Inventario']];
  const MENU_GERENCIA = [['tablero', 'Tablero'], ['precios', 'Precios y reglas'], ['ajustes', 'Inventario (ajustes)'], ['campanas', 'Campañas'], ['cartera', 'Cartera RFM'], ['contenidos', 'Contenidos e IA'], ['admin', 'Administración']];
  const vistas = {}; // id -> { titulo, gerencia, fn(cont, ctx) }
  const estado = { sesion: null, motivos: [], contadores: {}, ruta: 'inicio' };

  const toast = (texto) => {
    const t = el('div', { class: 'toast', role: 'status' }, icono('check'), el('span', {}, texto)); $('toast-zona').append(t); setTimeout(() => t.remove(), 4000);
  };
  const vacio = (frase, nombre) => el('div', { class: 'vacio' }, el('span', { class: 'vacio-ic' }, icono(nombre || 'vacio')), el('p', {}, frase));
  const esqueleto = () => el('div', { class: 'carga', 'aria-busy': 'true' }, [1, 2, 3].map(() => el('div', { class: 'esqueleto', 'aria-hidden': 'true' }, ' ')));
  const tabla = (cab, filas, numericas = []) => el('div', { class: 'tabla-scroll' }, el('table', {},
    el('thead', {}, el('tr', {}, cab.map((c, i) => el('th', { scope: 'col', class: numericas.includes(i) ? 'num' : null }, c)))),
    el('tbody', {}, filas.length ? filas.map((f) => el('tr', {}, f.map((x, i) => el('td', { class: numericas.includes(i) ? 'num' : null }, x)))) : el('tr', {}, el('td', { colspan: cab.length, class: 'suave' }, 'Sin datos todavía.')))));
  const encabezado = (titulo, sub, boton) => el('div', { class: 'encabezado' }, el('div', {}, el('h1', {}, titulo), sub && el('p', { class: 'suave' }, sub)), boton);
  const urgenciaInsignia = (u) => el('span', { class: `insignia ${u === 'alta' ? 'i-error' : u === 'media' ? 'i-alerta' : u === 'baja' ? 'i-exito' : ''}` }, u ? `Urgencia ${u}` : 'Sin clasificar');
  const hace = (iso) => {
    const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    return m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} d`;
  };

  const falla = (cont, e) => {
    if (e.estado === 401) return mostrarLogin();
    vaciar(cont).append(el('div', { class: 'aviso-error', role: 'alert' }, e.message));
  };

  // Modal con <dialog>. Devuelve { dlg, cerrar }.
  const modal = (titulo, cuerpo, botones) => {
    const dlg = el('dialog', { class: 'modal', 'aria-labelledby': 'm-t' }, el('h2', { id: 'm-t' }, titulo), cuerpo, el('div', { class: 'acciones' }, botones));
    dlg.addEventListener('close', () => dlg.remove());
    document.body.append(dlg); dlg.showModal();
    return { dlg, cerrar: () => dlg.close() };
  };

  // ---- sesión y cabecera ----
  function mostrarLogin() {
    estado.sesion = null; $('app').classList.add('oculto'); $('login').classList.remove('oculto'); $('usuario').focus();
  }
  const datosCont = async () => {
    try {
      const l = await api('/api/cotizaciones?estado=abiertas');
      estado.cotizaciones = l;
      estado.contadores = { bandeja: l.filter((c) => c.estado === 'pendiente_asesor').length, cotizaciones: l.length };
    } catch (e) { if (e.estado === 401) mostrarLogin(); }
    try { estado.contadores.chats = (await api('/api/chats')).filter((x) => x.sin_responder).length; } catch { estado.contadores.chats = 0; }
    try { // ventas por atender: esperando pago y pagadas por despachar
      const v = await api('/api/ventas?estado=todas'); estado.porDespachar = v.filter((x) => x.estado === 'pagada').length;
      estado.contadores.ventas = estado.porDespachar + v.filter((x) => x.estado === 'esperando_pago').length;
    } catch { estado.contadores.ventas = 0; estado.porDespachar = 0; }
  };
  async function entrar(sesion) {
    if (sesion.rol === 'cliente') { location.replace('/'); return; }
    estado.sesion = sesion;
    try { estado.motivos = await api('/api/motivos'); } catch { estado.motivos = []; }
    $('login').classList.add('oculto'); $('app').classList.remove('oculto');
    const icMovil = icono('menu'); icMovil.classList.add('ic-movil'); const icEscritorio = icono('plegar'); icEscritorio.classList.add('ic-escritorio');
    $('btn-menu').replaceChildren(icEscritorio, icMovil); $('btn-campana').replaceChildren(icono('campana'), el('span', { class: 'punto oculto', id: 'punto' }));
    $('btn-usuario').textContent = inicial(sesion);
    await datosCont(); pintarLateral(); pintarMenus(); sincronizarMenu(); irRuta();
  }
  const ROL = (s) => (s.rol === 'gerencia' ? 'Gerencia' : 'Asesor');
  const inicial = (s) => (s.nombre || s.usuario || '?').trim().slice(0, 1).toUpperCase();
  const CONTADOR = { bandeja: ['pendientes', true], chats: ['sin responder', true], cotizaciones: ['abiertas', false], ventas: ['por atender', false] }; // [texto para lector de pantalla, pide atención]
  function pintarLateral() {
    const s = estado.sesion; const lat = $('lateral'); const navAntes = lat.querySelector('.nav-lat'); const y = navAntes ? navAntes.scrollTop : 0;
    const item = ([id, nombre]) => {
      const n = estado.contadores[id]; const [txt, urgente] = CONTADOR[id] || ['', false];
      return el('a', { class: 'item', href: `#/${id}`, 'data-ruta': id, title: nombre, 'aria-label': n ? `${nombre}: ${n} ${txt}` : nombre, 'aria-current': estado.ruta === id ? 'page' : null },
        icono(id), el('span', { class: 'texto' }, nombre), n ? el('span', { class: `contador${urgente ? ' urgente' : ''}` }, n) : null);
    };
    const nav = el('nav', { class: 'nav-lat', 'aria-label': 'Secciones' }, MENU_ASESOR.map(item));
    if (s.rol === 'gerencia') nav.append(el('div', { class: 'grupo' }, 'Gerencia'), ...MENU_GERENCIA.map(item));
    vaciar(lat).append(
      el('a', { class: 'marca', href: '#/inicio', 'aria-label': 'Carsystem 360: ir al inicio' }, el('span', { class: 'marca-sello', 'aria-hidden': 'true' }, 'C'),
        el('span', { class: 'marca-texto', 'aria-hidden': 'true' }, el('strong', {}, 'Carsystem ', el('span', {}, '360')), el('small', {}, 'Panel del equipo'))),
      nav,
      el('div', { class: 'abajo' },
        el('div', { class: 'aviso-lat' }, icono('reloj'), el('div', {}, el('strong', {}, 'Prueba del jurado'), 'El plazo de seguimiento puede bajarse a 2 minutos en Administración.',
          s.rol === 'gerencia' ? el('a', { href: '#/admin' }, 'Ir a Administración ›') : null)),
        el('div', { class: 'yo' }, el('span', { class: 'avatar', 'aria-hidden': 'true' }, inicial(s)), el('span', { class: 'quien' }, el('strong', {}, s.nombre), el('span', {}, ROL(s))))));
    nav.scrollTop = y;
  }
  function pintarMenus() {
    const s = estado.sesion;
    vaciar($('m-usuario')).append(
      el('p', { class: 'menu-perfil' }, el('span', { class: 'avatar', 'aria-hidden': 'true' }, inicial(s)), el('span', {}, el('strong', {}, s.nombre), el('small', {}, `Usuario ${s.usuario} · ${ROL(s)}`))),
      el('button', { type: 'button', id: 'salir' }, icono('salir'), 'Cerrar sesión'));
    $('salir').addEventListener('click', async () => { await api('/api/auth/logout', { metodo: 'POST' }).catch(() => {}); location.hash = ''; mostrarLogin(); });
    const avisos = []; const n = estado.contadores.bandeja || 0; const ch = estado.contadores.chats || 0;
    if (n) avisos.push(['#/bandeja', 'bandeja', `${n} cotización${n === 1 ? '' : 'es'} esperando respuesta en la bandeja`]);
    if (ch) avisos.push(['#/chats', 'chats', `${ch} chat${ch === 1 ? '' : 's'} con clientes esperando respuesta`]);
    const pd = estado.porDespachar || 0;
    if (pd) avisos.push(['#/ventas', 'ventas', `${pd} venta${pd === 1 ? '' : 's'} pagada${pd === 1 ? '' : 's'} por despachar`]);
    vaciar($('m-avisos')).append(el('p', { class: 'menu-titulo' }, 'Avisos'),
      ...(avisos.length ? avisos.map(([h, ic, t]) => el('a', { href: h, onclick: () => cerrarMenus() }, icono(ic), t)) : [el('p', { class: 'suave' }, 'No tiene avisos nuevos.')]));
    $('punto').classList.toggle('oculto', !avisos.length);
    $('btn-campana').setAttribute('aria-label', avisos.length ? `Avisos: ${avisos.length} nuevo${avisos.length === 1 ? '' : 's'}` : 'Avisos');
  }
  function migas(id) {
    const v = vistas[id]; const g = v && v.gerencia;
    vaciar($('migas')).append(...(g ? [el('span', {}, 'Gerencia'), el('span', { class: 'sep', 'aria-hidden': 'true' }, '›')] : []), el('b', { 'aria-current': 'page' }, v ? v.titulo : '')); // append nativo: sin null
  }

  // ---- menú lateral: plegado en escritorio, cajón con ☰ en celular ----
  const movil = matchMedia('(max-width:760px)');
  function sincronizarMenu() {
    const app = $('app'); const abierto = movil.matches ? app.classList.contains('menu-abierto') : !app.classList.contains('plegado');
    $('btn-menu').setAttribute('aria-expanded', String(abierto));
    $('lateral').inert = movil.matches && !abierto; // cerrado en celular: fuera del orden de tabulación
    $('velo').classList.toggle('oculto', !(movil.matches && abierto));
  }
  const cerrarMenuMovil = () => { $('app').classList.remove('menu-abierto'); sincronizarMenu(); };

  // ---- rutas ----
  async function irRuta() {
    if (!estado.sesion) return;
    const [id, ...resto] = (location.hash.replace(/^#\/?/, '') || 'inicio').split('/');
    const v = vistas[id] && (!vistas[id].gerencia || estado.sesion.rol === 'gerencia') ? vistas[id] : null;
    if (!v) { location.hash = '#/inicio'; return; }
    estado.ruta = id; migas(id); document.title = `${v.titulo} · Carsystem 360`;
    cerrarMenuMovil();
    const cont = vaciar($('contenido')); cont.append(esqueleto());
    try { await datosCont(); pintarLateral(); pintarMenus(); const c2 = vaciar($('contenido')); await v.fn(c2, { parametro: resto[0] }); } catch (e) { falla($('contenido'), e); }
    $('contenido').focus({ preventScroll: true });
  }
  window.addEventListener('hashchange', irRuta);
  const recargar = () => irRuta();

  // ---- búsqueda global ----
  const cerrarMenus = () => { for (const id of ['resultados', 'm-avisos', 'm-usuario']) $(id).classList.add('oculto'); $('btn-campana').setAttribute('aria-expanded', 'false'); $('btn-usuario').setAttribute('aria-expanded', 'false'); };
  function iniciarCabecera() {
    const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent); $('atajo').textContent = mac ? '⌘ K' : 'Ctrl K';
    $('btn-doc').prepend(icono('doc'));
    document.addEventListener('keydown', (ev) => {
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') { ev.preventDefault(); $('buscar').focus(); $('buscar').select(); }
      if (ev.key === 'Escape') { cerrarMenus(); if ($('app').classList.contains('menu-abierto')) { cerrarMenuMovil(); $('btn-menu').focus(); } }
    });
    $('buscar').addEventListener('input', () => {
      const q = $('buscar').value.trim().toLowerCase(); const caja = vaciar($('resultados'));
      if (q.length < 2) return caja.classList.add('oculto');
      const hay = (estado.cotizaciones || []).filter((c) => [c.codigo, c.nombre, c.referencia, c.email].some((x) => String(x || '').toLowerCase().includes(q))).slice(0, 8);
      caja.classList.remove('oculto');
      if (!hay.length) return caja.append(el('p', { class: 'suave' }, 'Sin coincidencias entre las cotizaciones abiertas.'));
      for (const c of hay) caja.append(el('a', { href: c.estado === 'pendiente_asesor' ? `#/bandeja/${c.id}` : `#/cotizaciones/${c.id}`, onclick: () => { $('buscar').value = ''; cerrarMenus(); } }, icono(c.estado === 'pendiente_asesor' ? 'bandeja' : 'cotizaciones'), `${c.codigo} · ${c.nombre} · ${c.referencia}`));
    });
    $('btn-campana').addEventListener('click', () => { const abrir = $('m-avisos').classList.contains('oculto'); cerrarMenus(); $('m-avisos').classList.toggle('oculto', !abrir); $('btn-campana').setAttribute('aria-expanded', String(abrir)); });
    $('btn-usuario').addEventListener('click', () => { const abrir = $('m-usuario').classList.contains('oculto'); cerrarMenus(); $('m-usuario').classList.toggle('oculto', !abrir); $('btn-usuario').setAttribute('aria-expanded', String(abrir)); });
    document.addEventListener('click', (ev) => { if (!ev.target.closest('.menu-caja') && !ev.target.closest('.buscador')) cerrarMenus(); });
    $('btn-menu').addEventListener('click', () => {
      const app = $('app');
      if (movil.matches) { const a = app.classList.toggle('menu-abierto'); sincronizarMenu(); if (a) { const actual = $('lateral').querySelector('.item[aria-current=page]') || $('lateral').querySelector('.item'); if (actual) actual.focus(); } }
      else { app.classList.toggle('plegado'); sincronizarMenu(); }
    });
    $('velo').addEventListener('click', cerrarMenuMovil);
    movil.addEventListener('change', sincronizarMenu);
    $('btn-doc').addEventListener('click', () => {
      const m = modal('Documentación', el('div', {}, el('p', {}, 'Guía rápida del panel:'), el('ul', {},
        el('li', {}, 'Bandeja: revise el borrador de IA, edítelo si es necesario y confirme el envío. El precio lo calcula la regla de precios y no se edita.'),
        el('li', {}, 'Cotizaciones: cierre cada una como ganada o perdida con su motivo.'),
        el('li', {}, 'Ventas: cuando el cliente acepta (botón o respuesta al correo), recibe los métodos de pago. Confirme el pago al verlo en la cuenta y luego despache con la guía.'),
        el('li', {}, 'Seguimiento: máximo dos recordatorios, solo si el cliente lo autorizó y no pidió la baja.'),
        el('li', {}, 'Los cambios de precios, existencias y campañas quedan en la auditoría.'))), [el('button', { class: 'btn', type: 'button', onclick: () => m.cerrar() }, 'Entendido')]);
    });
  }

  return { el, api, $, icono, vistas, estado, toast, vacio, esqueleto, tabla, encabezado, urgenciaInsignia, hace, falla, modal, entrar, mostrarLogin, recargar, iniciarCabecera };
})();
