// Pagina "Mi cotización": lineas del carrito con precios calculados por el servidor, formulario y envio de UNA cotizacion con N items.
(() => {
  const { el, api, cop, dia, vaciar, mensaje, TIPOS } = CS; const zona = T.$('zona');
  const CANALES = [['whatsapp', 'WhatsApp'], ['instagram', 'Instagram'], ['facebook', 'Facebook'], ['web', 'Sitio web'], ['referido', 'Referido'], ['presencial', 'En el punto'], ['otro', 'Otro']];
  const CANAL_API = { instagram: 'otro', facebook: 'otro', referido: 'otro' };
  const campo = (id, etiqueta, ctl, ayuda) => [el('label', { class: 'campo', for: id }, etiqueta), ctl, ayuda ? el('p', { class: 'ayuda-texto' }, ayuda) : null];

  const tipo = el('select', { id: 'm-tipo', required: true }, el('option', { value: '' }, 'Elija una opción'), Object.entries(TIPOS).map(([v, t]) => el('option', { value: v }, t)));
  const canal = el('select', { id: 'm-canal', required: true }, el('option', { value: '' }, 'Elija una opción'), CANALES.map(([v, t]) => el('option', { value: v }, t)));
  const nombre = el('input', { type: 'text', id: 'm-nombre', autocomplete: 'name', required: true });
  const email = el('input', { type: 'email', id: 'm-email', autocomplete: 'email', required: true });
  const notas = el('textarea', { id: 'm-notas', rows: '2', maxlength: '500' });
  const ley = el('input', { type: 'checkbox', id: 'm-ley' });
  const seg = el('input', { type: 'checkbox', id: 'm-seg' });
  const ab = CSAntibot.campo('m-antibot');
  const msg = el('div', { 'aria-live': 'polite' });
  const enviar = el('button', { class: 'btn', type: 'submit' }, 'Enviar cotización');
  const tabla = el('div', { class: 'tabla-scroll', 'aria-live': 'polite' });
  const total = el('p', { class: 'mc-total' });
  let ultima = null; let enviado = false; // respuesta de /api/carrito/cotizar

  async function pintar() {
    const xs = Carrito.leer();
    if (!xs.length) { vaciar(zona).append(T.tarjetaVacia('Su lista está vacía. Agregue repuestos con el botón «+» del catálogo.', el('a', { class: 'btn', href: '/#catalogo' }, 'Ver el catálogo'))); return false; }
    try {
      ultima = await api('/api/carrito/cotizar', { metodo: 'POST', cuerpo: { tipo_cliente: tipo.value || undefined, items: xs.map((x) => ({ referencia_id: x.id, cantidad: x.n })) } });
    } catch (e) { vaciar(tabla).append(mensaje('error', e.message)); return true; }
    for (const id of ultima.no_encontradas) Carrito.quitar(id); // referencias que ya no existen
    const lineas = ultima.lineas;
    if (!lineas.length) { vaciar(zona).append(T.tarjetaVacia('Las referencias de su lista ya no están disponibles en el catálogo.', el('a', { class: 'btn', href: '/#catalogo' }, 'Ver el catálogo'))); return false; }
    const cuerpo = lineas.map((l) => el('tr', {},
      el('td', {}, el('strong', {}, l.nombre), el('br'), el('span', { class: 'suave' }, `${l.marca} · ${l.linea} · ${l.anio}`)),
      el('td', { 'data-et': 'Disponibilidad' }, l.disponible ? el('span', { class: 'insignia i-exito' }, 'Con existencias') : el('span', { class: 'insignia i-error' }, 'Sin existencias: el asesor cotiza')),
      el('td', { class: 'mc-cant', 'data-et': 'Cantidad' },
        el('button', { type: 'button', class: 'btn btn-sec cw-paso', 'aria-label': `Quitar una unidad de ${l.nombre}`, onclick: () => Carrito.fijar(l.referencia_id, l.cantidad - 1) }, '−'),
        el('span', { 'aria-label': `${l.cantidad} unidades` }, String(l.cantidad)),
        el('button', { type: 'button', class: 'btn btn-sec cw-paso', 'aria-label': `Agregar una unidad de ${l.nombre}`, onclick: () => Carrito.fijar(l.referencia_id, l.cantidad + 1) }, '+')),
      el('td', { class: 'num', 'data-et': 'Precio unitario' }, cop(l.precio_unitario)), el('td', { class: 'num', 'data-et': 'Subtotal' }, cop(l.subtotal)),
      el('td', {}, el('button', { type: 'button', class: 'btn btn-fantasma cw-paso', 'aria-label': `Quitar ${l.nombre} de la lista`, onclick: () => Carrito.quitar(l.referencia_id) }, '×'))));
    vaciar(tabla).append(el('table', { class: 'mc-tabla' }, el('caption', { class: 'visually-hidden' }, 'Referencias de su cotización'),
      el('thead', {}, el('tr', {}, ['Referencia', 'Disponibilidad', 'Cantidad', 'Precio unitario', 'Subtotal', ''].map((h, i) => el('th', { scope: 'col', class: i === 3 || i === 4 ? 'num' : null }, h)))),
      el('tbody', {}, cuerpo)));
    total.textContent = `Total: ${cop(ultima.total)}`;
    vaciar(msg);
    if (!ultima.todo_disponible) msg.append(el('p', { class: 'ayuda-texto' }, 'Algunas referencias no tienen existencias: un asesor le confirmará tiempos y precios por correo.'));
    return true;
  }

  const form = el('form', { novalidate: true, class: 'form-col' },
    el('h2', {}, 'Sus datos'),
    campo('m-nombre', 'Nombre completo', nombre), campo('m-email', 'Correo electrónico', email),
    el('div', { class: 'dos' }, el('div', {}, campo('m-tipo', 'Tipo de cliente', tipo, 'El precio depende del tipo de cliente.')), el('div', {}, campo('m-canal', '¿Cómo nos conoció?', canal))),
    campo('m-notas', 'Notas para el asesor (opcional)', notas),
    el('div', { class: 'casilla' }, ley, el('label', { for: 'm-ley' }, 'Autorizo el tratamiento de mis datos (Ley 1581). ', el('a', { href: '/tienda/legal.html#politica', target: '_blank', rel: 'noopener' }, 'Ver política'), ' (obligatoria)')),
    el('div', { class: 'casilla' }, seg, el('label', { for: 'm-seg' }, 'Acepto recibir hasta dos recordatorios sobre esta cotización. (opcional)')),
    ab.nodos, msg, el('p', {}, enviar));
  tipo.addEventListener('change', pintar);

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault(); vaciar(msg);
    const err = (t, c) => { msg.append(mensaje('error', t)); c.focus(); };
    if (nombre.value.trim().length < 2) return err('Escriba su nombre completo.', nombre);
    if (!email.value || !email.validity.valid) return err('Escriba un correo electrónico válido.', email);
    if (!tipo.value) return err('Elija su tipo de cliente.', tipo);
    if (!canal.value) return err('Cuéntenos cómo nos conoció.', canal);
    if (!ley.checked) return err('Para cotizar debe autorizar el tratamiento de sus datos.', ley);
    enviar.disabled = true;
    try {
      let campana = null; try { campana = sessionStorage.getItem('cs_campana'); } catch { /* sin almacenamiento */ }
      const r = await api('/api/solicitudes', { metodo: 'POST', cuerpo: {
        nombre: nombre.value.trim(), email: email.value.trim(), tipo_cliente: tipo.value, canal: CANAL_API[canal.value] || canal.value,
        campana: campana || undefined, notas: notas.value.trim() || undefined, items: Carrito.leer().map((x) => ({ referencia_id: x.id, cantidad: x.n })),
        acepta_ley1581: true, acepta_seguimiento: seg.checked, ...ab.datos() } });
      try { sessionStorage.setItem('cs_ultima', r.codigo); } catch { /* sin almacenamiento */ }
      enviado = true; Carrito.vaciar();
      resultado(r, email.value.trim());
    } catch (e) { msg.append(mensaje('error', e.message)); enviar.disabled = false; ab.recargar(); }
  });

  function resultado(r, correo) {
    const auto = r.estado === 'respondida_auto';
    const chat = el('div', { class: 'cw-chat-pag oculto', id: 'chat-pag' });
    const hablar = el('button', { class: 'btn btn-sec', type: 'button', onclick: () => { chat.classList.remove('oculto'); hablar.classList.add('oculto'); ChatAsesor.montar(chat, { codigo: r.codigo, email: correo }); chat.scrollIntoView({ block: 'nearest' }); } }, 'Hablar con un asesor');
    vaciar(zona).append(el('section', { class: 'tarjeta tarjeta-grande resultado', 'aria-live': 'polite' },
      T.icono(auto ? 'visto' : 'reloj', 40),
      el('h2', { tabindex: '-1', id: 'res-titulo' }, auto ? 'Su cotización está lista' : 'Un asesor le responde'),
      auto ? [el('p', { class: 'precio' }, cop(r.total)), el('p', { class: 'suave' }, `Vigente hasta el ${dia(r.vigencia_hasta)}`), el('p', {}, 'Le enviamos esta cotización a su correo.')]
        : el('p', {}, r.mensaje || 'Por ahora no tenemos todas las unidades. Un asesor le escribirá por correo con los tiempos.'),
      el('p', { class: 'suave' }, 'Código de su cotización: ', el('strong', {}, r.codigo)),
      el('div', { class: 'fila resultado-acc' }, el('a', { class: 'btn btn-sec', href: `/tienda/estado.html?codigo=${encodeURIComponent(r.codigo)}` }, 'Consultar el estado'), hablar,
        el('a', { class: 'btn btn-sec', href: '/#catalogo' }, 'Seguir viendo el catálogo'))), chat);
    T.$('res-titulo').focus();
  }

  (async () => {
    const hay = await pintar();
    if (hay) vaciar(zona).append(el('section', { 'aria-labelledby': 'mc-t' }, el('h2', { id: 'mc-t', class: 'visually-hidden' }, 'Referencias'), tabla, total,
      el('div', { class: 'fila' }, el('button', { type: 'button', class: 'btn btn-sec', onclick: () => { Carrito.vaciar(); pintar(); } }, 'Vaciar la lista'), el('a', { class: 'btn btn-fantasma', href: '/#catalogo' }, 'Agregar más repuestos'),
        el('button', { type: 'button', class: 'btn btn-sec', onclick: () => window.CarritoWidget && CarritoWidget.abrir('asesor') }, 'Hablar con un asesor')), form));
  })().catch((e) => vaciar(zona).append(mensaje('error', e.message)));
  document.addEventListener('carrito:cambio', () => { if (!enviado && zona.contains(tabla)) pintar(); });
})();
