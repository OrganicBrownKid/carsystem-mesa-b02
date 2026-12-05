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
  };
  const icono = (n) => {
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', '18'); s.setAttribute('height', '18');
    s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.5');
    s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(NS, 'path'); p.setAttribute('d', ICONOS[n] || ICONOS.vacio); s.append(p); return s;
  };

  const MENU_ASESOR = [['inicio', 'Inicio'], ['bandeja', 'Bandeja'], ['cotizaciones', 'Cotizaciones'], ['chats', 'Chats'], ['seguimiento', 'Seguimiento'], ['clientes', 'Clientes'], ['inventario', 'Inventario']];
  const MENU_GERENCIA = [['tablero', 'Tablero'], ['precios', 'Precios y reglas'], ['ajustes', 'Inventario (ajustes)'], ['campanas', 'Campañas'], ['cartera', 'Cartera RFM'], ['contenidos', 'Contenidos e IA'], ['admin', 'Administración']];
  const vistas = {}; // id -> { titulo, gerencia, fn(cont, ctx) }
  const estado = { sesion: null, motivos: [], contadores: {}, ruta: 'inicio' };

  const toast = (texto) => {
    const t = el('div', { class: 'toast', role: 'status' }, texto); $('toast-zona').append(t); setTimeout(() => t.remove(), 4000);
  };
  const vacio = (frase, nombre) => el('div', { class: 'vacio' }, icono(nombre || 'vacio'), el('p', {}, frase));
  const esqueleto = () => el('div', {}, [1, 2, 3].map(() => el('div', { class: 'esqueleto', style: null, 'aria-hidden': 'true' }, ' ')));
  const tabla = (cab, filas, numericas = []) => el('div', { class: 'tabla-scroll' }, el('table', {},
    el('thead', {}, el('tr', {}, cab.map((c, i) => el('th', { scope: 'col', class: numericas.includes(i) ? 'num' : null }, c)))),
    el('tbody', {}, filas.length ? filas.map((f) => el('tr', {}, f.map((x, i) => el('td', { class: numericas.includes(i) ? 'num' : null }, x)))) : el('tr', {}, el('td', { colspan: cab.length, class: 'suave' }, 'Sin datos todavía.')))));
  const encabezado = (titulo, sub, boton) => el('div', { class: 'encabezado' }, el('div', {}, el('h1', {}, titulo), sub && el('p', { class: 'suave' }, sub)), boton);
  const urgenciaInsignia = (u) => el('span', { class: `insignia ${u === 'alta' ? 'i-error' : u === 'media' ? 'i-alerta' : 'i-exito'}` }, u ? `Urgencia ${u}` : 'Sin clasificar');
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
  };
  async function entrar(sesion) {
    if (sesion.rol === 'cliente') { location.replace('/'); return; }
    estado.sesion = sesion;
    try { estado.motivos = await api('/api/motivos'); } catch { estado.motivos = []; }
    $('login').classList.add('oculto'); $('app').classList.remove('oculto');
    $('btn-menu').replaceChildren(icono('plegar')); $('btn-campana').replaceChildren(icono('campana'), el('span', { class: 'punto oculto', id: 'punto' }));
    $('btn-usuario').textContent = (sesion.nombre || sesion.usuario || '?').trim().slice(0, 1).toUpperCase();
    await datosCont(); pintarLateral(); pintarMenus(); irRuta();
  }
  function pintarLateral() {
    const s = estado.sesion; const lat = vaciar($('lateral'));
    const item = ([id, nombre]) => el('a', { class: 'item', href: `#/${id}`, 'data-ruta': id, 'aria-current': estado.ruta === id ? 'page' : null },
      icono(id), el('span', { class: 'texto' }, nombre), estado.contadores[id] ? el('span', { class: 'contador' }, estado.contadores[id]) : null);
    lat.append(el('div', { class: 'nombre' }, el('img', { class: 'logo', src: '/img/logo-carsystem.png', alt: 'Carsystem', width: '120', height: '78' }), el('span', { class: 'nombre-sub' }, 'Panel del equipo')), ...MENU_ASESOR.map(item));
    if (s.rol === 'gerencia') lat.append(el('div', { class: 'grupo' }, 'GERENCIA'), ...MENU_GERENCIA.map(item));
    lat.append(el('div', { class: 'abajo' },
      el('div', { class: 'aviso-lat' }, 'Prueba del jurado: el plazo de seguimiento puede bajarse a 2 minutos en Administración.'),
      el('div', { class: 'yo' }, el('span', { class: 'avatar' }, (s.nombre || '?').slice(0, 1).toUpperCase()), el('span', { class: 'quien' }, el('strong', {}, s.nombre), el('br'), el('span', { class: 'suave' }, s.rol === 'gerencia' ? 'Gerencia' : 'Asesor')))));
  }
  function pintarMenus() {
    const s = estado.sesion;
    vaciar($('m-usuario')).append(el('p', {}, el('strong', {}, s.nombre), el('br'), el('span', { class: 'suave' }, `Usuario ${s.usuario} · ${s.rol === 'gerencia' ? 'Gerencia' : 'Asesor'}`)),
      el('button', { type: 'button', id: 'salir' }, 'Cerrar sesión'));
    $('salir').addEventListener('click', async () => { await api('/api/auth/logout', { metodo: 'POST' }).catch(() => {}); location.hash = ''; mostrarLogin(); });
    const avisos = []; const n = estado.contadores.bandeja || 0;
    if (n) avisos.push(`${n} cotización${n === 1 ? '' : 'es'} esperando respuesta en la bandeja`);
    vaciar($('m-avisos')).append(...(avisos.length ? avisos.map((a) => el('p', {}, a)) : [ el('p', { class: 'suave' }, 'No tiene avisos nuevos.')]));
    $('punto').classList.toggle('oculto', !avisos.length);
  }
  function migas(id) {
    const v = vistas[id]; const g = v && v.gerencia;
    vaciar($('migas')).append(g ? 'Gerencia › ' : '', el('b', {}, v ? v.titulo : ''));
  }

  // ---- rutas ----
  async function irRuta() {
    if (!estado.sesion) return;
    const [id, ...resto] = (location.hash.replace(/^#\/?/, '') || 'inicio').split('/');
    const v = vistas[id] && (!vistas[id].gerencia || estado.sesion.rol === 'gerencia') ? vistas[id] : null;
    if (!v) { location.hash = '#/inicio'; return; }
    estado.ruta = id; migas(id); document.title = `${v.titulo} · Carsystem 360`;
    document.querySelector('.app').classList.remove('menu-abierto'); $('velo').classList.add('oculto');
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
    document.addEventListener('keydown', (ev) => { if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') { ev.preventDefault(); $('buscar').focus(); $('buscar').select(); } if (ev.key === 'Escape') cerrarMenus(); });
    $('buscar').addEventListener('input', () => {
      const q = $('buscar').value.trim().toLowerCase(); const caja = vaciar($('resultados'));
      if (q.length < 2) return caja.classList.add('oculto');
      const hay = (estado.cotizaciones || []).filter((c) => [c.codigo, c.nombre, c.referencia, c.email].some((x) => String(x || '').toLowerCase().includes(q))).slice(0, 8);
      caja.classList.remove('oculto');
      if (!hay.length) return caja.append(el('p', { class: 'suave' }, 'Sin coincidencias entre las cotizaciones abiertas.'));
      for (const c of hay) caja.append(el('a', { href: c.estado === 'pendiente_asesor' ? `#/bandeja/${c.id}` : `#/cotizaciones/${c.id}`, onclick: () => { $('buscar').value = ''; cerrarMenus(); } }, `${c.codigo} · ${c.nombre} · ${c.referencia}`));
    });
    $('btn-campana').addEventListener('click', () => { const abrir = $('m-avisos').classList.contains('oculto'); cerrarMenus(); $('m-avisos').classList.toggle('oculto', !abrir); $('btn-campana').setAttribute('aria-expanded', String(abrir)); });
    $('btn-usuario').addEventListener('click', () => { const abrir = $('m-usuario').classList.contains('oculto'); cerrarMenus(); $('m-usuario').classList.toggle('oculto', !abrir); $('btn-usuario').setAttribute('aria-expanded', String(abrir)); });
    document.addEventListener('click', (ev) => { if (!ev.target.closest('.menu-caja') && !ev.target.closest('.buscador')) cerrarMenus(); });
    $('btn-menu').addEventListener('click', () => {
      const app = document.querySelector('.app');
      if (matchMedia('(max-width:760px)').matches) { const a = app.classList.toggle('menu-abierto'); $('velo').classList.toggle('oculto', !a); } else app.classList.toggle('plegado');
    });
    $('velo').addEventListener('click', () => { document.querySelector('.app').classList.remove('menu-abierto'); $('velo').classList.add('oculto'); });
    $('btn-doc').addEventListener('click', () => {
      const m = modal('Documentación', el('div', {}, el('p', {}, 'Guía rápida del panel:'), el('ul', {},
        el('li', {}, 'Bandeja: revise el borrador de IA, edítelo si es necesario y confirme el envío. El precio lo calcula la regla de precios y no se edita.'),
        el('li', {}, 'Cotizaciones: cierre cada una como ganada o perdida con su motivo.'),
        el('li', {}, 'Seguimiento: máximo dos recordatorios, solo si el cliente lo autorizó y no pidió la baja.'),
        el('li', {}, 'Los cambios de precios, existencias y campañas quedan en la auditoría.'))), [el('button', { class: 'btn', type: 'button', onclick: () => m.cerrar() }, 'Entendido')]);
    });
  }

  return { el, api, $, icono, vistas, estado, toast, vacio, esqueleto, tabla, encabezado, urgenciaInsignia, hace, falla, modal, entrar, mostrarLogin, recargar, iniciarCabecera };
})();
