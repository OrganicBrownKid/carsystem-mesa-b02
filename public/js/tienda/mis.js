// Mis cotizaciones: lista del cliente y detalle con el diseño «Pedido confirmado» (docs/manual-de-marca.md §11).
// Datos: con sesión de cliente GET /api/mis-cotizaciones[/:codigo]; sin sesión, las recordadas en este navegador
// GET /api/mis-cotizaciones-dispositivo[/:codigo] (otra rama; si aún no existe, estado vacío). Sin innerHTML con datos.
// Pagos: SOLO demostración. No se llama a ninguna pasarela ni se guarda nada.
(() => {
  const { el, cop, dia, fecha, vaciar, mensaje } = CS; const zona = T.$('zona'); const h1 = T.$('mc-h1'); const bajada = T.$('mc-bajada');
  const IVA = 0.19; // los precios ya incluyen IVA: se desglosa (mismo cálculo que carrito-previa.js)

  // Íconos propios de esta pantalla (constantes, armadas con DOMParser como en base.js).
  const NS = 'http://www.w3.org/2000/svg';
  const ICONOS = {
    camion: '<path d="M3 6h11v10H3zM14 9h4l3 3.5V16h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17.5" cy="17.5" r="1.8"/>',
    tarjeta: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/>',
    correo: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="m4 7 8 6 8-6"/>',
    flecha: '<path d="M15 6l-6 6 6 6"/>',
  };
  const ic = (n, tam = 20, trazo = 1.75) => {
    if (!ICONOS[n]) return T.icono(n, tam, trazo);
    const doc = new DOMParser().parseFromString(`<svg xmlns="${NS}" viewBox="0 0 24 24" width="${tam}" height="${tam}" fill="none" stroke="currentColor" stroke-width="${trazo}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONOS[n]}</svg>`, 'image/svg+xml');
    return document.importNode(doc.documentElement, true);
  };
  const oculto = (t) => el('span', { class: 'visually-hidden' }, t);

  // Estados de la API de cliente: en_revision | respondida | vencida | ganada | perdida (| cerrada).
  const confirmada = (c) => c.estado === 'respondida' || c.estado === 'ganada';
  const pagable = (c) => c.total != null && c.estado === 'respondida';
  const totales = (c) => { const total = c.total; const iva = Math.round(total - total / (1 + IVA)); return { sub: total - iva, iva, total }; };
  const TITULO = { en_revision: ['Cotización en revisión', 'reloj'], respondida: ['Cotización confirmada', 'check'], ganada: ['Cotización confirmada', 'check'],
    vencida: ['Cotización vencida', 'alerta'], perdida: ['Cotización cerrada', 'alerta'], cerrada: ['Cotización cerrada', 'alerta'] };
  const lineasDe = (c) => (c.lineas && c.lineas.length ? c.lineas
    : [{ referencia: c.referencia, marca: c.marca, linea: c.linea, anio: c.anio, cantidad: c.cantidad, precio_unitario: c.precio_unitario, subtotal: c.total }]);

  let fuente = null; // { lista, detalle: (codigo) => ruta, cliente: sesión|null, perfil }
  let lista = []; let ultimo = null; // última cotización abierta (para devolver el foco)

  function titulo(texto, icono) {
    vaciar(h1).append(el('span', { class: 'mc-titulo-ic' }, ic(icono, 26, 2.25)), texto);
    document.title = `${texto} — Carsystem 360`;
  }

  // ---- Barra de pasos: Cotización → Carrito → Confirmación → Entrega ----
  function pasos(c) {
    const hechos = [true, true, confirmada(c), false]; // la entrega no la reporta la API: queda pendiente
    const actual = hechos.indexOf(false);
    const nombres = ['Cotización', 'Carrito', 'Confirmación', 'Entrega'];
    return el('section', { class: 'tarjeta mc-pasos', 'aria-label': 'Avance de su cotización' },
      el('ol', { class: 'mc-pasos-lista' }, nombres.map((n, i) => el('li', { class: `mc-paso${hechos[i] ? ' hecho' : ''}${i === actual ? ' actual' : ''}`, 'aria-current': i === actual ? 'step' : null },
        el('span', { class: 'mc-paso-punto' }, hechos[i] ? T.icono('check', 18, 2.5) : el('span', { 'aria-hidden': 'true' }, String(i + 1))),
        el('span', { class: 'mc-paso-txt' }, n), oculto(hechos[i] ? ' (completado)' : i === actual ? ' (paso actual)' : ' (pendiente)')))));
  }

  // ---- Productos ----
  async function tablaProductos(c) {
    const cat = window.Carrito ? await Carrito.catalogo() : new Map();
    const sku = (l) => { for (const r of cat.values()) if (r.nombre === l.referencia && r.marca === l.marca && r.linea === l.linea && String(r.anio) === String(l.anio)) return r.codigo; return null; };
    const filas = lineasDe(c).map((l) => {
      const codigo = sku(l);
      return el('tr', {},
        el('td', { class: 'mc-prod' }, T.miniatura({ nombre: l.referencia, codigo }, 'mc-mini', 22),
          el('span', { class: 'mc-prod-txt' }, el('strong', {}, l.referencia), el('span', { class: 'suave' }, [l.marca, l.linea, l.anio].filter(Boolean).join(' · ')))),
        el('td', { 'data-et': 'SKU' }, codigo || '—'),
        el('td', { class: 'num', 'data-et': 'Cantidad' }, String(l.cantidad)),
        el('td', { class: 'num', 'data-et': 'Precio' }, l.subtotal != null ? [el('strong', {}, cop(l.subtotal)), l.cantidad > 1 ? el('span', { class: 'mc-unit' }, `${cop(l.precio_unitario)} c/u`) : null] : el('span', { class: 'suave' }, 'Por confirmar')));
    });
    return el('div', { class: 'tabla-scroll mc-tabla-caja' }, el('table', { class: 'mc-tabla' },
      el('caption', { class: 'visually-hidden' }, `Productos de la cotización ${c.codigo}`),
      el('thead', {}, el('tr', {}, ['Producto', 'SKU', 'Cantidad', 'Precio'].map((h, i) => el('th', { scope: 'col', class: i >= 2 ? 'num' : null }, h)))),
      el('tbody', {}, filas)));
  }

  function bloqueTotales(c) {
    if (c.total == null) return el('p', { class: 'mc-nota' }, T.icono('reloj', 18), 'Un asesor está revisando su solicitud. Verá el precio aquí cuando la responda.');
    const t = totales(c);
    return el('dl', { class: 'mc-totales' },
      el('div', {}, el('dt', {}, 'Subtotal'), el('dd', {}, cop(t.sub))),
      el('div', {}, el('dt', {}, 'IVA (19 %)'), el('dd', {}, cop(t.iva))),
      el('div', { class: 'mc-total' }, el('dt', {}, 'Total final'), el('dd', {}, cop(t.total))));
  }

  // ---- Método de pago (DEMO: sin pasarela) ----
  const METODOS = [['pse', 'PSE', 'Débito desde su cuenta bancaria'], ['bancolombia', 'Bancolombia', 'Botón de pago del banco'],
    ['nequi', 'Nequi', 'Pago desde la aplicación'], ['daviplata', 'Daviplata', 'Pago desde la aplicación']];
  function bloquePago(c) {
    const id = `mc-pago-${c.codigo}`;
    const cab = el('div', { class: 'mc-sec-cab' }, el('h3', { id: `${id}-t` }, ic('tarjeta', 20), 'Método de pago'), el('span', { class: 'mc-demo' }, 'DEMO · sin cobro real'));
    if (!pagable(c)) {
      const txt = c.total == null ? 'Podrá elegir cómo pagar cuando el asesor confirme el precio.' : 'Esta cotización ya no está vigente para pago. Pida una nueva o hable con su asesor.';
      return el('section', { class: 'mc-sec', 'aria-labelledby': `${id}-t` }, cab, el('p', { class: 'mc-nota' }, txt));
    }
    const t = totales(c);
    const aviso = el('div', { class: 'mc-aviso-caja', 'aria-live': 'polite' });
    const pagar = el('button', { type: 'button', class: 'btn mc-pagar', disabled: true, 'aria-describedby': `${id}-ayuda` }, T.icono('escudo', 20, 2), `Pagar ${cop(t.total)}`);
    const grupo = el('div', { class: 'mc-metodos', role: 'radiogroup', 'aria-labelledby': `${id}-t`, 'aria-required': 'true' },
      METODOS.map(([v, nombre, desc]) => el('label', { class: 'mc-metodo' },
        el('input', { type: 'radio', name: id, value: v, onchange: () => { pagar.disabled = false; vaciar(ayuda).append(`Método elegido: ${nombre}.`); vaciar(aviso); } }),
        el('span', { class: 'mc-metodo-ins' }, nombre),
        el('span', { class: 'mc-metodo-txt' }, desc),
        el('span', { class: 'mc-metodo-check', 'aria-hidden': 'true' }, T.icono('check', 14, 3)))));
    const ayuda = el('p', { class: 'ayuda-texto', id: `${id}-ayuda` }, 'Elija un método para habilitar el pago.');
    pagar.addEventListener('click', () => {
      // PASARELA: pendiente de integrar. Aquí iría la creación del pago con el proveedor elegido (servidor → pasarela).
      // En esta versión NO se hace ninguna petición ni se guarda el método ni datos de cuentas o tarjetas.
      vaciar(aviso).append(el('div', { class: 'mc-aviso', role: 'alert' }, T.icono('alerta', 20),
        el('p', {}, el('strong', {}, 'Pasarela de pagos no disponible en esta versión: '), 'es una demostración, no se realizó ningún cobro.')));
    });
    return el('section', { class: 'mc-sec', 'aria-labelledby': `${id}-t` }, cab, grupo, ayuda, pagar, aviso);
  }

  function bloqueEntrega(c) {
    const ok = confirmada(c);
    const estados = ['Confirmado', 'Alistamiento', 'En ruta', 'Entregado'];
    return el('section', { class: 'mc-sec', 'aria-labelledby': `mc-ent-${c.codigo}` },
      el('div', { class: 'mc-sec-cab' }, el('h3', { id: `mc-ent-${c.codigo}` }, ic('camion', 20), 'Información de entrega')),
      el('p', { class: 'mc-dato' }, el('span', { class: 'suave' }, 'Fecha, hora y dirección: '), el('strong', {}, 'Se coordina con su asesor')),
      el('ol', { class: 'mc-entrega', 'aria-label': 'Estado de la entrega' }, estados.map((e, i) => {
        const hecho = i === 0 && ok;
        return el('li', { class: hecho ? 'hecho' : null }, el('span', { class: 'mc-entrega-punto' }, hecho ? T.icono('check', 12, 3) : null), e, oculto(hecho ? ' (hecho)' : ' (pendiente)'));
      })));
  }

  // ---- Columna derecha ----
  const EVENTOS = { solicitada: 'Solicitada', respondida: 'Respondida', cerrada: 'Cerrada' };
  const ORIGEN = { automatica: 'automáticamente', asesor: 'por un asesor' };
  const RESULTADO = { ganada: 'compra confirmada', perdida: 'sin compra' };
  function lateral(c, d, publica) {
    const linea = (d && d.linea_de_tiempo) || [{ evento: 'solicitada', fecha: c.creada_en }];
    const verif = [];
    if (c.total != null) verif.push('Precio confirmado');
    if (publica && publica.lineas && publica.lineas.length && publica.lineas.every((l) => l.disponible === true)) verif.push('Stock validado');
    if (c.vigencia_hasta && c.estado === 'respondida') verif.push(`Vigente hasta el ${dia(c.vigencia_hasta)}`);
    const p = fuente.perfil; const contacto = p ? [p.correo, p.telefono].filter(Boolean) : [];
    return el('aside', { class: 'tarjeta mc-lateral', 'aria-label': 'Estado y seguimiento' },
      el('div', { class: 'mc-lat-sec' }, el('h3', {}, 'Estado de la cotización'), T.insigniaEstado(c.estado)),
      el('div', { class: 'mc-lat-sec' }, el('h3', {}, 'Forma de contacto'),
        el('p', { class: 'mc-contacto' }, ic('correo', 18), contacto.length ? contacto.join(' · ') : 'Le respondemos al correo que dejó en la solicitud.')),
      el('div', { class: 'mc-lat-sec' }, el('h3', {}, 'Respuesta y seguimiento'),
        el('ol', { class: 'linea-tiempo' }, linea.map((x) => el('li', {}, el('strong', {}, EVENTOS[x.evento] || x.evento),
          x.origen ? ` ${ORIGEN[x.origen] || ''}` : '', x.resultado ? ` (${RESULTADO[x.resultado] || x.resultado})` : '', el('br'), el('span', { class: 'suave' }, fecha(x.fecha)))))),
      verif.length ? el('div', { class: 'mc-lat-sec' }, el('h3', {}, 'Verificaciones'),
        el('ul', { class: 'mc-verif' }, verif.map((v) => el('li', { class: 'mc-chip-ok' }, T.icono('check', 14, 2.75), v)))) : null,
      el('div', { class: 'mc-lat-acc' }, el('a', { class: 'btn btn-sec', href: `/tienda/estado.html?codigo=${encodeURIComponent(c.codigo)}` }, 'Consultar por código'),
        el('a', { class: 'btn btn-fantasma', href: '/tienda/ayuda.html' }, 'Hablar con un asesor')));
  }

  // ---- Detalle ----
  async function detalle(codigo, { empujar = true } = {}) {
    const base = lista.find((x) => x.codigo === codigo);
    ultimo = codigo;
    if (empujar) history.pushState({ codigo, previa: true }, '', `?codigo=${encodeURIComponent(codigo)}`);
    vaciar(zona).append(el('div', { class: 'esqueleto mc-esq', 'aria-hidden': 'true' }), el('p', { class: 'suave', role: 'status' }, 'Cargando la cotización…'));
    let d = null;
    try { d = await CS.api(fuente.detalle(codigo)); } catch (e) { if (!base) { mostrarLista(); zona.prepend(mensaje('error', e.estado === 404 ? 'No encontramos esa cotización entre las suyas.' : e.message)); return; } }
    const c = { ...(base || {}), ...(d || {}) };
    const publica = await T.opcional(`/api/solicitudes/${encodeURIComponent(codigo)}`).catch(() => null);
    const [t, icono] = TITULO[c.estado] || ['Su cotización', 'pieza'];
    titulo(t, icono);
    bajada.textContent = `Cotización ${c.codigo}, solicitada el ${dia(c.creada_en)}.`;
    const volver = el('a', { class: 'btn btn-fantasma mc-volver', href: location.pathname, onclick: (ev) => { ev.preventDefault(); if (history.state && history.state.previa) history.back(); else { history.replaceState(null, '', location.pathname); mostrarLista(codigo); } } }, ic('flecha', 18, 2), 'Volver a mis cotizaciones');
    const nombreCliente = (fuente.perfil && fuente.perfil.nombre) || (fuente.cliente && (fuente.cliente.nombre || fuente.cliente.usuario)) || null;
    const principal = el('article', { class: 'tarjeta mc-principal', 'aria-labelledby': 'mc-num' },
      el('div', { class: 'mc-cab' },
        el('div', { class: 'mc-cab-dato' }, el('span', { class: 'mc-et' }, 'Cliente'), el('strong', {}, nombreCliente || 'Cotización guardada en este navegador')),
        el('div', { class: 'mc-cab-dato' }, el('span', { class: 'mc-et' }, 'Número'), el('strong', { id: 'mc-num' }, c.codigo)),
        el('div', { class: 'mc-cab-dato' }, el('span', { class: 'mc-et' }, 'Pago'), el('span', { class: 'mc-chip-pago' }, 'Pendiente'))),
      el('section', { class: 'mc-sec', 'aria-labelledby': 'mc-prod-t' }, el('h3', { id: 'mc-prod-t' }, ic('pieza', 20), 'Productos'), await tablaProductos(c), bloqueTotales(c)),
      bloquePago(c), bloqueEntrega(c));
    vaciar(zona).append(volver, pasos(c), el('div', { class: 'mc-cols' }, principal, lateral(c, d, publica)));
    h1.focus();
  }

  // ---- Lista ----
  function tarjeta(c) {
    const ls = lineasDe(c);
    const resumen = ls.length > 1 ? `${ls.length} referencias: ${ls.slice(0, 2).map((l) => l.referencia).join(', ')}${ls.length > 2 ? '…' : ''}` : `${ls[0].cantidad} x ${ls[0].referencia}`;
    return el('article', { class: 'tarjeta mc-item', 'aria-labelledby': `mc-i-${c.codigo}` },
      el('span', { class: 'mc-item-ic' }, T.miniatura({ nombre: ls[0].referencia }, 'mc-mini', 22)),
      el('div', { class: 'mc-item-txt' },
        el('h2', { id: `mc-i-${c.codigo}`, class: 'mc-item-cod' }, c.codigo),
        el('p', { class: 'mc-item-res' }, resumen),
        el('p', { class: 'suave' }, `Solicitada el ${dia(c.creada_en)}${c.vigencia_hasta && c.estado === 'respondida' ? ` · vigente hasta el ${dia(c.vigencia_hasta)}` : ''}`)),
      el('div', { class: 'mc-item-der' }, T.insigniaEstado(c.estado),
        el('span', { class: 'mc-item-total' }, c.total != null ? cop(totales(c).total) : 'Precio por confirmar'), c.total != null ? el('span', { class: 'mc-unit' }, 'IVA incluido') : null,
        el('button', { type: 'button', class: 'btn btn-sec mc-ver', 'aria-label': `Ver detalle de la cotización ${c.codigo}`, onclick: () => detalle(c.codigo) }, 'Ver detalle')));
  }
  function mostrarLista(foco) {
    titulo('Mis cotizaciones', 'check');
    bajada.textContent = fuente.cliente ? 'Revise el estado, los productos y el total de cada cotización.' : 'Cotizaciones recordadas en este navegador. Ingrese para ver todas las de su cuenta.';
    vaciar(zona).append(el('div', { class: 'mc-lista' }, lista.map(tarjeta)));
    if (foco) { const b = zona.querySelector(`#mc-i-${CSS.escape(foco)}`)?.closest('article').querySelector('.mc-ver'); if (b) b.focus(); }
  }

  function vacio(texto, ...acciones) { titulo('Mis cotizaciones', 'check'); vaciar(zona).append(el('div', { class: 'tarjeta vacio mc-vacio' }, T.icono('pieza', 40), el('p', {}, texto), el('div', { class: 'fila mc-vacio-acc' }, acciones))); }
  const cotizar = () => el('a', { class: 'btn', href: '/tienda/cotizar.html' }, 'Cotizar ahora');
  const porCodigo = () => el('a', { class: 'btn btn-sec', href: '/tienda/estado.html' }, 'Consultar por código');

  window.addEventListener('popstate', () => {
    const cod = new URLSearchParams(location.search).get('codigo');
    if (!fuente) return;
    if (cod) detalle(cod, { empujar: false }); else mostrarLista(ultimo);
  });

  (async () => {
    vaciar(zona).append(...T.cargando(2));
    const s = await T.sesion();
    if (s && s.rol !== 'cliente') return vacio('Esta sección es para cuentas de clientes.', el('a', { class: 'btn btn-sec', href: '/equipo/' }, 'Ir al panel del equipo'));
    if (s) {
      const [xs, perfil] = await Promise.all([T.opcional('/api/mis-cotizaciones'), T.opcional('/api/mi-cuenta').catch(() => null)]);
      if (!xs) return vacio('No pudimos cargar sus cotizaciones. Intente de nuevo más tarde.', porCodigo());
      fuente = { cliente: s, perfil, detalle: (cod) => `/api/mis-cotizaciones/${encodeURIComponent(cod)}` }; lista = xs;
      if (!xs.length) return vacio('Aún no tiene cotizaciones.', cotizar(), porCodigo());
    } else {
      // Sin sesión: cotizaciones recordadas por cookie en este navegador (endpoint de la rama claude/cotizaciones-dispositivo).
      const xs = await T.opcional('/api/mis-cotizaciones-dispositivo').catch(() => null);
      if (!Array.isArray(xs) || !xs.length) {
        return vacio('Ingrese para ver sus cotizaciones. En este navegador aún no hay cotizaciones guardadas.', cotizar(), porCodigo(),
          el('button', { class: 'btn btn-fantasma', type: 'button', onclick: () => window.abrirIngreso && window.abrirIngreso() }, 'Ingresar'));
      }
      fuente = { cliente: null, perfil: null, detalle: (cod) => `/api/mis-cotizaciones-dispositivo/${encodeURIComponent(cod)}` }; lista = xs;
    }
    const cod = new URLSearchParams(location.search).get('codigo');
    if (cod) { history.replaceState({ codigo: cod }, '', location.href); return detalle(cod, { empujar: false }); }
    mostrarLista();
  })().catch((e) => vaciar(zona).append(mensaje('error', e.message)));
})();
