// Formulario de cotizacion compartido por la ficha y la pagina "Solicitar cotizacion".
// Si se pasa refId la referencia queda fija; si no, se muestra una lista para elegirla.
window.TiendaFormulario = async (cont, refId) => {
  const { el, api, cop, dia, vaciar, mensaje, TIPOS } = CS;
  const CANALES = [['whatsapp', 'WhatsApp'], ['instagram', 'Instagram'], ['facebook', 'Facebook'], ['web', 'Sitio web'], ['referido', 'Referido'], ['presencial', 'En el punto'], ['otro', 'Otro']];
  const campo = (id, etiqueta, ctl, ayuda) => [el('label', { class: 'campo', for: id }, etiqueta), ctl, ayuda ? el('p', { class: 'ayuda-texto' }, ayuda) : null];
  const sel = (id, opts, vacio) => el('select', { id, required: true }, el('option', { value: '' }, vacio), opts.map(([v, t]) => el('option', { value: v }, t)));
  const nombre = el('input', { type: 'text', id: 'c-nombre', autocomplete: 'name', required: true });
  const email = el('input', { type: 'email', id: 'c-email', autocomplete: 'email', required: true });
  const tel = el('input', { type: 'text', id: 'c-tel', autocomplete: 'tel', inputmode: 'tel' });
  const tipo = sel('c-tipo', Object.entries(TIPOS), 'Elija una opción');
  // La base solo acepta estos canales; los demás se envían como «otro» (ver docs/pendientes-alinear-endpoints-ui.md).
  const CANAL_API = { instagram: 'otro', facebook: 'otro', referido: 'otro' };
  const canal = sel('c-canal', CANALES, 'Elija una opción');
  const cant = el('input', { type: 'number', id: 'c-cant', min: '1', max: '1000', value: '1', required: true });
  let ref = null;
  if (refId) ref = el('input', { type: 'hidden', id: 'c-ref', value: String(refId) });
  else {
    ref = el('select', { id: 'c-ref', required: true }, el('option', { value: '' }, 'Cargando referencias…'));
    api('/api/catalogo').then((rs) => {
      const pre = new URLSearchParams(location.search).get('ref');
      vaciar(ref).append(el('option', { value: '' }, 'Elija una referencia'), ...rs.map((r) => el('option', { value: r.id }, `${r.nombre} (${r.marca} ${r.linea} ${r.anio})${r.disponible ? '' : ' · agotado'}`)));
      if (pre && rs.some((r) => String(r.id) === pre)) ref.value = pre;
    }).catch(() => vaciar(ref).append(el('option', { value: '' }, 'No pudimos cargar las referencias')));
  }
  const ley = el('input', { type: 'checkbox', id: 'c-ley' });
  const seg = el('input', { type: 'checkbox', id: 'c-seg' });
  const ab = CSAntibot.campo('c-antibot');
  const msg = el('div', { 'aria-live': 'polite' });
  const enviar = el('button', { class: 'btn', type: 'submit' }, 'Solicitar cotización');
  const form = el('form', { novalidate: true },
    campo('c-nombre', 'Nombre completo', nombre), campo('c-email', 'Correo electrónico', email),
    campo('c-tel', 'Teléfono (opcional)', tel),
    el('div', { class: 'dos' }, el('div', {}, campo('c-tipo', 'Tipo de cliente', tipo)), el('div', {}, campo('c-canal', '¿Cómo nos conoció?', canal))),
    refId ? ref : el('div', {}, campo('c-ref', 'Referencia', ref)),
    el('div', { class: 'dos' }, el('div', {}, campo('c-cant', 'Cantidad', cant))),
    el('div', { class: 'casilla' }, ley, el('label', { for: 'c-ley' }, 'Autorizo el tratamiento de mis datos (Ley 1581). ', el('a', { href: '/tienda/legal.html#politica', target: '_blank', rel: 'noopener' }, 'Ver política'), ' (obligatoria)')),
    el('div', { class: 'casilla' }, seg, el('label', { for: 'c-seg' }, 'Acepto recibir hasta dos recordatorios sobre esta cotización. ', el('a', { href: '/tienda/legal.html#politica', target: '_blank', rel: 'noopener' }, 'Ver política'), ' (opcional)')),
    ab.nodos, msg, el('p', {}, enviar));
  cont.append(form);
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault(); vaciar(msg);
    const err = (t, c) => { msg.append(mensaje('error', t)); c.focus(); };
    if (nombre.value.trim().length < 2) return err('Escriba su nombre completo.', nombre);
    if (!email.value || !email.validity.valid) return err('Escriba un correo electrónico válido.', email);
    if (!tipo.value) return err('Elija su tipo de cliente.', tipo);
    if (!canal.value) return err('Cuéntenos cómo nos conoció.', canal);
    if (!ref.value) return err('Elija una referencia.', ref);
    if (!(Number(cant.value) >= 1)) return err('La cantidad debe ser de al menos 1.', cant);
    if (!ley.checked) return err('Para cotizar debe autorizar el tratamiento de sus datos.', ley);
    enviar.disabled = true;
    try {
      let campana = null; try { campana = sessionStorage.getItem('cs_campana'); } catch { /* sin almacenamiento */ }
      const r = await api('/api/solicitudes', { metodo: 'POST', cuerpo: {
        nombre: nombre.value.trim(), email: email.value.trim(), telefono: tel.value.trim() || undefined, tipo_cliente: tipo.value, canal: CANAL_API[canal.value] || canal.value,
        campana: campana || undefined, referencia_id: Number(ref.value), cantidad: Number(cant.value),
        acepta_ley1581: true, acepta_seguimiento: seg.checked, ...ab.datos() } });
      vaciar(cont).append(resultado(r));
      cont.querySelector('h2').focus();
    } catch (e) { msg.append(mensaje('error', e.message)); enviar.disabled = false; ab.recargar(); }
  });
  function resultado(r) {
    const auto = r.estado === 'respondida_auto';
    return el('section', { class: 'tarjeta tarjeta-grande resultado', 'aria-live': 'polite' },
      auto ? T.icono('visto', 40) : T.icono('reloj', 40),
      el('h2', { tabindex: '-1' }, auto ? 'Su cotización está lista' : 'Un asesor le responde'),
      auto ? [el('p', { class: 'precio' }, cop(r.total)),
        el('p', { class: 'suave' }, `${cop(r.precio_unitario)} por unidad · vigente hasta el ${dia(r.vigencia_hasta)}`),
        el('p', {}, 'Le enviamos esta cotización a su correo.')]
        : el('p', {}, r.mensaje || 'Por ahora no tenemos todas las unidades. Un asesor le escribirá por correo con los tiempos.'),
      el('p', { class: 'suave' }, 'Código de su cotización: ', el('strong', {}, r.codigo)),
      el('div', { class: 'fila resultado-acc' }, el('a', { class: 'btn btn-sec', href: `/tienda/estado.html?codigo=${encodeURIComponent(r.codigo)}` }, 'Consultar el estado'), el('a', { class: 'btn btn-sec', href: '/#catalogo' }, 'Seguir viendo el catálogo')));
  }
};
