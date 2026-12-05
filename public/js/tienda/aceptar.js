// Pagina publica de aceptacion (enlace firmado del correo). El GET solo muestra el resumen: la cotizacion se acepta
// UNICAMENTE con el boton (POST), porque los antivirus de correo abren los enlaces por su cuenta. Sin innerHTML.
(() => {
  const { el, api, cop, dia, vaciar } = CS; const zona = T.$('zona');
  const token = new URLSearchParams(location.search).get('t') || '';
  const TEXTO_BOTON = 'Confirmo que acepto la cotización';
  const PASOS = [['Aceptación', 'Usted confirma la cotización'], ['Pago', 'Un asesor confirma su pago'], ['Despacho', 'Le enviamos la transportadora y la guía']];
  const COMPLETOS = { esperando_pago: 1, pagada: 2, despachada: 3 };

  const pasos = (n) => el('ol', { class: 'av-pasos', 'aria-label': 'Avance de su compra' }, PASOS.map(([t, d], i) => el('li', { class: i < n ? 'hecho' : i === n ? 'actual' : null, 'aria-current': i === n ? 'step' : null },
    el('span', { class: 'av-num', 'aria-hidden': 'true' }, i < n ? '✓' : String(i + 1)),
    el('span', {}, el('strong', {}, t), el('span', {}, i < n ? 'Listo' : d)))));

  function insignia(r) {
    if (r.aceptada) return el('span', { class: 'insignia i-exito' }, 'Aceptada');
    if (Date.parse(r.vigencia_hasta) < Date.now()) return el('span', { class: 'insignia i-error' }, `Venció el ${dia(r.vigencia_hasta)}`);
    return el('span', { class: 'insignia i-exito' }, `Vigente hasta el ${dia(r.vigencia_hasta)}`);
  }

  function resumen(r) {
    const filas = r.lineas.map((l) => el('tr', {},
      el('td', {}, el('strong', {}, l.referencia), el('br'), el('span', { class: 'suave' }, `${l.marca} · ${l.linea} · ${l.anio}`)),
      el('td', { class: 'num', 'data-et': 'Cantidad' }, String(l.cantidad)),
      el('td', { class: 'num', 'data-et': 'Precio unitario' }, cop(l.precio_unitario)),
      el('td', { class: 'num', 'data-et': 'Subtotal' }, cop(l.subtotal))));
    return el('section', { class: 'tarjeta av-resumen', 'aria-labelledby': 'av-titulo' },
      el('div', { class: 'av-cab' }, el('h2', { id: 'av-titulo' }, `Cotización ${r.codigo}`), insignia(r)),
      el('div', { class: 'tabla-scroll' }, el('table', { class: 'av-tabla' }, el('caption', { class: 'visually-hidden' }, `Referencias de la cotización ${r.codigo}`),
        el('thead', {}, el('tr', {}, ['Referencia', 'Cantidad', 'Precio unitario', 'Subtotal'].map((h, i) => el('th', { scope: 'col', class: i ? 'num' : null }, h)))),
        el('tbody', {}, filas))),
      el('p', { class: 'av-total' }, el('span', {}, 'Total'), el('strong', {}, cop(r.total))),
      el('p', { class: 'ayuda-texto' }, 'Precios en pesos colombianos, calculados por Carsystem según su tipo de cliente.'));
  }

  // Tarjeta de la derecha cuando la cotizacion ya esta aceptada (recien o antes).
  function aceptada(r, a, foco) {
    const titulo = el('h2', { id: 'av-acc-t', tabindex: '-1' },
      a.estado === 'despachada' ? 'Su pedido fue despachado' : a.estado === 'pagada' ? 'Su pago está confirmado' : '¡Gracias! Recibimos su aceptación');
    const cuerpo = [];
    if (a.estado === 'pagada') cuerpo.push(el('p', {}, 'Estamos preparando el despacho. Le enviaremos por correo la transportadora y el número de guía.'));
    else if (a.estado === 'despachada') cuerpo.push(el('p', {}, 'En su correo encuentra la transportadora y el número de guía para seguir el envío.'));
    else {
      cuerpo.push(el('p', {}, a.metodos && a.metodos.length ? 'También le enviamos estos datos a su correo.' : 'Le enviamos la confirmación a su correo.'));
      if (a.metodos && a.metodos.length) {
        cuerpo.push(el('h3', {}, 'Medios de pago'),
          el('ul', { class: 'av-metodos' }, a.metodos.map((m) => el('li', {}, el('strong', {}, m.nombre), el('span', {}, m.detalle)))),
          el('p', {}, `Indique el código ${r.codigo} como referencia del pago.`));
      } else cuerpo.push(el('p', {}, 'Un asesor le enviará los datos de pago por correo en breve.'));
      cuerpo.push(el('p', { class: 'av-atentos' }, 'Quedamos atentos a su pago.'));
    }
    cuerpo.push(el('p', { class: 'av-enlace' }, el('a', { href: `/tienda/estado.html?codigo=${encodeURIComponent(r.codigo)}` }, 'Consultar el estado de mi cotización')));
    T.$('av-lado').replaceChildren(el('section', { class: 'tarjeta av-accion av-hecha', 'aria-labelledby': 'av-acc-t' }, pasos(COMPLETOS[a.estado] || 1), titulo, cuerpo));
    if (foco) titulo.focus();
  }

  function accion(r) {
    const btn = el('button', { class: 'btn av-btn', type: 'button' }, TEXTO_BOTON);
    const msg = el('div', { 'aria-live': 'assertive' });
    btn.addEventListener('click', async () => {
      btn.disabled = true; btn.textContent = 'Enviando…'; vaciar(msg);
      try {
        const a = await api('/api/venta/aceptar', { metodo: 'POST', cuerpo: { token } });
        zona.querySelector('.av-resumen .insignia').replaceWith(el('span', { class: 'insignia i-exito' }, 'Aceptada'));
        aceptada(r, a, true);
      } catch (e) {
        btn.disabled = false; btn.textContent = TEXTO_BOTON;
        msg.append(el('p', { class: 'av-aviso av-error', role: 'alert' }, e.estado === 429 ? 'Demasiados intentos. Espere unos minutos y vuelva a intentarlo.' : e.message));
      }
    });
    return el('section', { class: 'tarjeta av-accion', 'aria-labelledby': 'av-acc-t' }, pasos(0),
      el('h2', { id: 'av-acc-t' }, '¿Desea comprar?'),
      el('p', {}, 'Al confirmar, le enviamos por correo los medios de pago. Cuando un asesor confirme su pago, despachamos su pedido y le enviamos la guía.'),
      btn, msg,
      el('p', { class: 'ayuda-texto' }, 'También puede responder el correo de la cotización con la palabra ACEPTO.'));
  }

  const fallo = (texto) => vaciar(zona).append(T.tarjetaVacia(texto, el('a', { class: 'btn', href: '/tienda/estado.html' }, 'Consultar una cotización')));

  async function iniciar() {
    if (!/^[0-9a-z]{1,10}\.[0-9a-z]{1,10}\.[\w-]{32}$/.test(token)) return fallo('El enlace está incompleto. Ábralo de nuevo desde el correo de su cotización.');
    vaciar(zona).append(el('p', { class: 'suave', role: 'status' }, 'Cargando su cotización…'));
    let r;
    try { r = await api(`/api/venta/token/${encodeURIComponent(token)}`); } catch (e) {
      return fallo([400, 404, 410].includes(e.estado) ? e.message : 'No pudimos cargar su cotización. Intente de nuevo en unos minutos.');
    }
    const lado = el('div', { id: 'av-lado' });
    vaciar(zona).append(el('div', { class: 'av-rejilla' }, resumen(r), lado));
    if (r.aceptada) aceptada(r, { estado: r.venta_estado, metodos: r.metodos }, false);
    else if (!r.aceptable) {
      lado.append(el('section', { class: 'tarjeta av-accion', 'aria-labelledby': 'av-acc-t' }, el('h2', { id: 'av-acc-t' }, 'No se puede aceptar en línea'), el('p', {}, r.motivo),
        el('p', {}, el('a', { class: 'btn btn-sec', href: '/' }, 'Ir al catálogo'))));
    } else lado.append(accion(r));
  }
  iniciar();
})();
