// Resumen flotante del carrito, anclado al ícono de la cabecera (#cab-carrito). Diseño: docs/manual-de-marca.md §Resumen del carrito.
// Usa la lógica de carrito.js (Carrito.leer/fijar/quitar y el evento carrito:cambio) y los precios que calcula
// el servidor en POST /api/carrito/cotizar. Sin innerHTML. Si no hay JS, el ícono sigue siendo un enlace a Mi cotización.
(() => {
  const { el, api, vaciar, cop } = CS;
  const disparador = document.getElementById('cab-carrito');
  if (!disparador || !window.Carrito || location.pathname.endsWith('mi-cotizacion.html')) return;

  // IVA mostrado sobre precios antes de IVA (pendiente de confirmar con la rama de precios: docs/pendientes-ui-marca.md).
  const IVA = 0.19;
  // Número de WhatsApp de Carsystem en formato internacional sin "+" (p. ej. 573001234567). Vacío = el botón se ve desactivado con «Próximamente».
  const WHATSAPP = '';

  const cuerpo = el('div', { class: 'cp-cuerpo' });
  const titulo = el('h2', { class: 'cp-titulo', id: 'cp-titulo', tabindex: '-1' }, T.icono('carrito', 22, 2), 'Resumen del carrito');
  const panel = el('section', { id: 'cp-panel', class: 'cp oculto', role: 'dialog', 'aria-labelledby': 'cp-titulo' },
    el('div', { class: 'cp-cab' }, titulo,
      el('button', { type: 'button', class: 'btn btn-fantasma cp-cerrar', 'aria-label': 'Cerrar el resumen', onclick: () => cerrar(true) }, '×')),
    cuerpo);
  disparador.parentElement.append(panel);
  disparador.setAttribute('aria-controls', 'cp-panel');
  disparador.setAttribute('aria-expanded', 'false');
  disparador.setAttribute('aria-haspopup', 'dialog');

  let abierto = false; let seq = 0; let t;

  const mensajeWhatsapp = (lineas, sub, iva, total) => [
    'Hola, Carsystem. Quiero esta cotización:',
    ...lineas.map((l) => `• ${l.cantidad} x ${l.nombre} (${l.codigo}) – ${cop(l.subtotal)}`),
    `Subtotal: ${cop(sub)}`, `IVA (19 %): ${cop(iva)}`, `Total: ${cop(total)}`].join('\n');

  async function pintar() {
    const mi = ++seq; const xs = Carrito.leer();
    if (!xs.length) {
      vaciar(cuerpo).append(el('p', { class: 'cp-vacio' }, 'Su carrito está vacío. Agregue repuestos con «Añadir al carrito».'),
        el('a', { class: 'btn cp-btn', href: '/#catalogo' }, 'Ver el catálogo'));
      return;
    }
    if (!cuerpo.querySelector('.cp-lista')) vaciar(cuerpo).append(el('div', { class: 'esqueleto cp-esq', 'aria-hidden': 'true' }), el('p', { class: 'suave', role: 'status' }, 'Calculando precios…'));
    let r = null; let aviso = null;
    try { r = await api('/api/carrito/cotizar', { metodo: 'POST', cuerpo: { items: xs.map((x) => ({ referencia_id: x.id, cantidad: x.n })) } }); }
    catch (e) { aviso = e.estado === 429 ? 'Hicimos muchos cálculos seguidos. Vea los precios en «Mi cotización».' : 'No pudimos calcular los precios ahora.'; }
    if (mi !== seq) return;
    // Sin precios (error): nombres del catálogo y cantidades.
    const cat = r ? null : await Carrito.catalogo();
    if (mi !== seq) return;
    const lineas = r ? r.lineas : xs.map((x) => { const c = cat.get(x.id) || {}; return { referencia_id: x.id, nombre: c.nombre || 'Repuesto', codigo: c.codigo || '', marca: c.marca || '', cantidad: x.n, disponible: c.disponible }; });

    const ul = el('ul', { class: 'cp-lista' });
    for (const l of lineas) {
      const id = l.referencia_id; const n = (xs.find((x) => x.id === id) || {}).n || l.cantidad;
      ul.append(el('li', { class: 'cp-linea' },
        T.miniatura(l, 'cp-mini'),
        el('div', { class: 'cp-info' },
          el('strong', { class: 'cp-nombre' }, l.nombre),
          el('span', { class: 'cp-meta' }, [l.codigo, l.marca].filter(Boolean).join(' · ')),
          l.disponible === false ? el('span', { class: 'insignia i-error' }, 'Agotado: un asesor le cotiza') : null,
          el('div', { class: 'cp-cant', role: 'group', 'aria-label': `Cantidad de ${l.nombre}` },
            el('button', { type: 'button', class: 'cp-paso', 'aria-label': `Quitar una unidad de ${l.nombre}`, onclick: () => Carrito.fijar(id, n - 1) }, '−'),
            el('span', { class: 'cp-n', 'aria-live': 'polite' }, String(n)),
            el('button', { type: 'button', class: 'cp-paso', 'aria-label': `Agregar una unidad de ${l.nombre}`, onclick: () => Carrito.fijar(id, n + 1) }, '+'))),
        el('div', { class: 'cp-der' },
          r ? el('span', { class: 'cp-precio' }, cop(l.subtotal)) : null,
          el('button', { type: 'button', class: 'cp-quitar', 'aria-label': `Quitar ${l.nombre} del carrito`, onclick: () => Carrito.quitar(id) }, T.icono('papelera', 18)))));
    }

    const partes = [ul];
    if (aviso) partes.push(CS.mensaje('error', aviso));
    if (r) {
      const sub = r.total; const iva = Math.round(sub * IVA); const total = sub + iva;
      partes.push(el('dl', { class: 'cp-totales' },
        el('div', {}, el('dt', {}, 'Subtotal'), el('dd', {}, cop(sub))),
        el('div', {}, el('dt', {}, 'IVA (19 %)'), el('dd', {}, cop(iva))),
        el('div', { class: 'cp-total' }, el('dt', {}, 'Total'), el('dd', {}, cop(total)))));
      partes.push(el('a', { class: 'btn cp-btn', href: '/tienda/mi-cotizacion.html' }, T.icono('escudo', 20, 2), 'Confirmar cotización'));
      // Con número: enlace a WhatsApp con la lista escrita. Sin número: el mismo botón, desactivado, con «Próximamente».
      partes.push(WHATSAPP
        ? el('a', { class: 'btn cp-btn cp-whatsapp', href: `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(mensajeWhatsapp(r.lineas, sub, iva, total))}`, target: '_blank', rel: 'noopener' }, T.icono('chat', 20, 1.75), 'Enviar cotización por WhatsApp')
        : el('button', { type: 'button', class: 'btn cp-btn cp-whatsapp', disabled: true, 'aria-describedby': 'cp-wa-pronto' }, T.icono('chat', 20, 1.75), 'Enviar cotización por WhatsApp',
          el('span', { class: 'cp-pronto', id: 'cp-wa-pronto' }, 'Próximamente')));
      partes.push(el('p', { class: 'cp-nota' }, 'Precios en COP, antes de IVA, para cliente particular. El asesor confirma la cotización final.'));
    } else {
      partes.push(el('a', { class: 'btn cp-btn', href: '/tienda/mi-cotizacion.html' }, T.icono('escudo', 20, 2), 'Confirmar cotización'));
    }
    vaciar(cuerpo).append(...partes);
  }

  function abrir() {
    // La flecha apunta al centro del ícono; en celular el panel va justo debajo de la cabecera.
    const caja = disparador.parentElement.getBoundingClientRect(); const ic = disparador.getBoundingClientRect();
    panel.style.setProperty('--cp-flecha', `${Math.round(caja.right - (ic.left + ic.width / 2) - 7)}px`);
    panel.style.setProperty('--cp-top', `${Math.round(document.getElementById('cabecera').getBoundingClientRect().bottom + 8)}px`);
    abierto = true; panel.classList.remove('oculto'); disparador.setAttribute('aria-expanded', 'true'); document.body.classList.add('cp-abierta');
    pintar(); titulo.focus();
  }
  function cerrar(devolverFoco) {
    if (!abierto) return;
    abierto = false; panel.classList.add('oculto'); disparador.setAttribute('aria-expanded', 'false'); document.body.classList.remove('cp-abierta');
    if (devolverFoco) disparador.focus();
  }

  disparador.addEventListener('click', (ev) => { ev.preventDefault(); abierto ? cerrar(false) : abrir(); });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && abierto) cerrar(true); });
  document.addEventListener('click', (ev) => { if (abierto && !panel.contains(ev.target) && !disparador.contains(ev.target)) cerrar(false); });
  // Al cambiar la lista con el panel abierto, se recalcula (con pausa, para no gastar el límite del endpoint).
  document.addEventListener('carrito:cambio', () => { if (!abierto) return; clearTimeout(t); t = setTimeout(pintar, 350); });
  window.CarritoPrevia = { abrir, cerrar };
})();
