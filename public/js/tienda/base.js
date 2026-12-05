// Base de la tienda: cabecera fija, franja de menu, pie, sesion e inicio de sesion. Sin innerHTML; todo con nodos.
(() => {
  const { el, api, vaciar } = CS;
  const NS = 'http://www.w3.org/2000/svg';
  const ICONOS = {
    busca: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    pieza: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/><circle cx="12" cy="12" r="8"/>',
    reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    visto: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    cerrar: '<path d="M6 6l12 12M18 6 6 18"/>',
  };
  // Los iconos son constantes propias (no datos), se arman con DOMParser sin tocar innerHTML.
  const icono = (nombre, tam = 18) => {
    const doc = new DOMParser().parseFromString(`<svg xmlns="${NS}" viewBox="0 0 24 24" width="${tam}" height="${tam}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONOS[nombre]}</svg>`, 'image/svg+xml');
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

  // Política de tratamiento de datos vigente (/tienda/legal.html#politica). Si cambia, subir también la versión en server/routes/politica.js.
  const POLITICA = '1.0';
  const enlacePolitica = (texto) => el('a', { href: '/tienda/legal.html#politica', target: '_blank', rel: 'noopener' }, texto, el('span', { class: 'visually-hidden' }, ' (se abre en una pestaña nueva)'));
  // Registra la aceptación después de ingresar. Nunca bloquea el ingreso: si falla o tarda, se sigue.
  const registrarPolitica = () => Promise.race([
    api('/api/politica/aceptar', { metodo: 'POST', cuerpo: { version: POLITICA } }).catch(() => null),
    new Promise((r) => setTimeout(r, 4000)),
  ]);

  // Un solo cuadro: con correo (tiene @) entra el cliente; con usuario, el equipo. También permite crear la cuenta.
  // Para ingresar hay que marcar la casilla de la Política de tratamiento de datos personales.
  function dialogoIngreso() {
    const msg = el('div', { 'aria-live': 'polite' });
    const usuario = el('input', { type: 'text', id: 'li-usuario', autocomplete: 'username', required: true, autofocus: true });
    const clave = el('input', { type: 'password', id: 'li-clave', autocomplete: 'current-password', required: true });
    const verTxt = el('span', {}, 'Mostrar');
    const verClave = (mostrar) => { clave.type = mostrar ? 'text' : 'password'; verTxt.textContent = mostrar ? 'Ocultar' : 'Mostrar'; };
    const ver = el('button', { class: 'ing-ver', type: 'button', 'aria-controls': 'li-clave', onclick: () => { verClave(clave.type === 'password'); clave.focus(); } },
      verTxt, el('span', { class: 'visually-hidden' }, ' clave'));
    const ab = CSAntibot.campo('li-antibot', { perezoso: true });
    const acepta = el('input', { type: 'checkbox', id: 'li-politica', 'aria-required': 'true', 'aria-describedby': 'li-politica-error' });
    const errPol = el('p', { id: 'li-politica-error', class: 'ing-pol-error' });
    const cajaPol = el('div', { class: 'ing-pol' },
      el('div', { class: 'casilla' }, acepta, el('label', { for: 'li-politica' }, 'He leído y acepto la ', enlacePolitica('Política de tratamiento de datos personales'))),
      errPol);
    const marcarPolitica = (error) => {
      if (error) acepta.setAttribute('aria-invalid', 'true'); else acepta.removeAttribute('aria-invalid');
      errPol.textContent = error ? 'Para ingresar debe aceptar la Política de tratamiento de datos personales.' : '';
      cajaPol.classList.toggle('con-error', error);
    };
    acepta.addEventListener('change', () => { if (acepta.checked) marcarPolitica(false); });
    const enviar = el('button', { class: 'btn ing-entrar', type: 'submit' }, 'Ingresar');
    const dlg = el('dialog', { class: 'modal ingreso', 'aria-labelledby': 'li-titulo', 'aria-describedby': 'li-sub' },
      el('form', { method: 'dialog', onsubmit: async (ev) => {
        ev.preventDefault(); vaciar(msg);
        if (!acepta.checked) { marcarPolitica(true); acepta.focus(); return; }
        const id = usuario.value.trim();
        enviar.disabled = true; enviar.textContent = 'Ingresando…';
        try {
          const u = await api('/api/auth/login', { metodo: 'POST', cuerpo: { usuario: id, clave: clave.value, ...ab.datos() } });
          if (u.requiere_otp) { location.href = '/equipo/'; return; }
          await registrarPolitica();
          if (u.rol === 'asesor' || u.rol === 'gerencia') location.href = '/equipo/'; else location.reload();
        } catch (e) {
          msg.append(CS.mensaje('error', e.message)); ab.recargar();
          enviar.disabled = false; enviar.textContent = 'Ingresar';
        }
      } },
      el('div', { class: 'ing-cab' },
        el('div', {}, el('h2', { id: 'li-titulo' }, 'Ingresar'), el('p', { id: 'li-sub', class: 'ing-sub' }, 'Consulte sus cotizaciones y administre su cuenta.')),
        el('button', { class: 'ing-cerrar', type: 'button', 'aria-label': 'Cerrar', onclick: () => dlg.close() }, icono('cerrar', 20))),
      el('label', { class: 'campo', for: 'li-usuario' }, 'Correo electrónico o usuario'), usuario,
      el('label', { class: 'campo', for: 'li-clave' }, 'Clave'), el('div', { class: 'ing-clave' }, clave, ver),
      el('div', { class: 'ing-verif', role: 'group', 'aria-labelledby': 'li-verif-t' }, el('p', { id: 'li-verif-t', class: 'ing-verif-t' }, 'Verificación de seguridad'), ab.nodos),
      msg,
      enviar,
      cajaPol,
      el('div', { class: 'ing-pie' },
        el('p', {}, '¿No tiene cuenta? ', el('button', { class: 'ing-enlace', type: 'button', onclick: () => { dlg.close(); window.abrirRegistro(); } }, 'Crear cuenta')),
        el('button', { class: 'btn btn-fantasma', type: 'button', onclick: () => dlg.close() }, 'Cancelar'))));
    document.body.append(dlg);
    const abrir = dlg.showModal.bind(dlg); dlg.showModal = () => { ab.recargar(); marcarPolitica(false); verClave(false); abrir(); };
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
      el('div', { class: 'casilla' }, ley, el('label', { for: 'rg-ley' }, 'Autorizo el tratamiento de mis datos (Ley 1581). ', enlacePolitica('Ver política'))),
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
    const q = el('input', { type: 'search', id: 'buscar', placeholder: 'Busque por marca, línea o año', autocomplete: 'off', 'aria-label': 'Buscar repuestos' });
    q.value = new URLSearchParams(location.search).get('q') || '';
    const buscador = el('form', { class: 'buscador', role: 'search', onsubmit: (ev) => { ev.preventDefault(); if (!esInicio()) location.href = `/?q=${encodeURIComponent(q.value.trim())}#catalogo`; } }, icono('busca'), q);
    if (esInicio()) q.addEventListener('input', () => document.dispatchEvent(new CustomEvent('tienda:buscar', { detail: q.value })));

    const der = el('div', { class: 'cab-der' });
    raiz.className = 'cab';
    raiz.append(el('div', { class: 'cab-fila' }, el('a', { class: 'marca', href: '/' }, 'Carsystem 360'), buscador, der));

    der.append(el('a', { class: 'enlace', href: '/tienda/ayuda.html', 'aria-current': pagina.endsWith('ayuda.html') ? 'page' : null }, 'Ayuda'),
      el('a', { class: 'enlace', href: '/tienda/mis-cotizaciones.html', 'aria-current': pagina.endsWith('mis-cotizaciones.html') ? 'page' : null }, 'Mis cotizaciones'),
      // Lista de la cotizacion en curso; carrito.js actualiza el contador.
      el('a', { class: 'enlace', id: 'cab-carrito', href: '/tienda/mi-cotizacion.html', 'aria-current': pagina.endsWith('mi-cotizacion.html') ? 'page' : null }, 'Mi cotización ', el('span', { class: 'cab-n oculto' })));
    const s = await sesion();
    if (!s) {
      const dlg = dialogoIngreso();
      der.append(el('button', { class: 'btn', type: 'button', onclick: () => { dlg.showModal(); document.getElementById('li-usuario').focus(); } }, 'Ingresar'));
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
        el('a', { href: '/tienda/estado.html' }, 'Consultar una cotización')),
      el('span', {}, '© Carsystem 360')));
  }

  const tarjetaVacia = (texto, accion) => el('div', { class: 'vacio' }, icono('pieza', 40), el('p', {}, texto), accion || null);
  const cargando = (n = 4) => Array.from({ length: n }, () => el('div', { class: 'esqueleto tarjeta', 'aria-hidden': 'true' }, el('div', { class: 'foto' })));
  const ESTADOS = { en_revision: ['En revisión', 'i-alerta'], respondida: ['Respondida', 'i-exito'], pendiente_asesor: ['En revisión', 'i-alerta'], respondida_auto: ['Respondida', 'i-exito'], respondida_asesor: ['Respondida', 'i-exito'], cerrada: ['Cerrada', ''], ganada: ['Ganada', 'i-exito'], perdida: ['Perdida', 'i-error'], vencida: ['Vencida', 'i-error'] };
  const insigniaEstado = (e) => { const [t, c] = ESTADOS[e] || [e || '—', '']; return el('span', { class: `insignia ${c}` }, t); };

  window.T = { icono, sesion, opcional, filtros, campana, esInicio, tarjetaVacia, cargando, insigniaEstado, $ };
  montarCabecera(); montarPie();
})();
