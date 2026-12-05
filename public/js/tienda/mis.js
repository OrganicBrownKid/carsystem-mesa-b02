// Mis cotizaciones (requiere sesion). Endpoint esperado de la rama de cuentas: GET /api/mis-cotizaciones. Si no existe, estado vacio.
(() => {
  const { el, cop, dia, fecha, vaciar } = CS; const zona = T.$("zona");
  const vacio = (t, a) => vaciar(zona).append(T.tarjetaVacia(t, a));
  (async () => {
    const s = await T.sesion();
    if (!s) return vacio('Ingrese para ver sus cotizaciones.', el('button', { class: 'btn', type: 'button', onclick: () => window.abrirIngreso() }, 'Ingresar'));
    const lista = await T.opcional('/api/mis-cotizaciones');
    if (!lista) return vacio('Esta sección estará disponible muy pronto. Mientras tanto, consulte una cotización con su código.', el('a', { class: 'btn btn-sec', href: '/tienda/estado.html' }, 'Consultar por código'));
    if (!lista.length) return vacio('Aún no tiene cotizaciones.', el('a', { class: 'btn', href: '/tienda/cotizar.html' }, 'Cotizar ahora'));
    vaciar(zona).append(...lista.map((c) => el('article', { class: 'tarjeta' },
      el('div', { class: 'fila' }, el('strong', {}, c.codigo), T.insigniaEstado(c.estado)),
      el('p', {}, c.referencia || c.nombre || ''), el('p', { class: 'suave' }, `${fecha(c.creada_en)}${c.total != null ? ` · ${cop(c.total)}` : ''}${c.vigencia_hasta ? ` · vigente hasta el ${dia(c.vigencia_hasta)}` : ''}`),
      el('ol', { class: 'linea-tiempo' }, el('li', {}, `Solicitada: ${fecha(c.creada_en)}`), c.respondida_en ? el('li', {}, `Respondida: ${fecha(c.respondida_en)}`) : null, c.cerrada_en ? el('li', {}, `Cerrada: ${fecha(c.cerrada_en)}`) : null))));
  })().catch((e) => vaciar(zona).append(CS.mensaje('error', e.message)));
})();
