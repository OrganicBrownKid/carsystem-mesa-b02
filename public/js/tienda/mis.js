// Mis cotizaciones (requiere sesión de cliente): GET /api/mis-cotizaciones y el detalle con línea de tiempo.
(() => {
  const { el, api, cop, dia, fecha, vaciar } = CS; const zona = T.$('zona');
  const vacio = (t, a) => vaciar(zona).append(T.tarjetaVacia(t, a));
  const EVENTOS = { solicitada: 'Solicitada', respondida: 'Respondida', cerrada: 'Cerrada' };
  const linea = (xs) => el('ol', { class: 'linea-tiempo' }, xs.map((x) => el('li', {}, `${EVENTOS[x.evento] || x.evento}${x.resultado ? ` (${x.resultado})` : ''}: ${fecha(x.fecha)}`)));
  async function detalle(codigo, caja) {
    const d = await api(`/api/mis-cotizaciones/${encodeURIComponent(codigo)}`);
    caja.append(linea(d.linea_de_tiempo || []));
  }
  (async () => {
    const s = await T.sesion();
    if (!s) return vacio('Ingrese para ver sus cotizaciones.', el('button', { class: 'btn', type: 'button', onclick: () => window.abrirIngreso() }, 'Ingresar'));
    if (s.rol !== 'cliente') return vacio('Esta sección es para cuentas de clientes.', el('a', { class: 'btn btn-sec', href: '/equipo/' }, 'Ir al panel del equipo'));
    const lista = await T.opcional('/api/mis-cotizaciones');
    if (!lista) return vacio('No pudimos cargar sus cotizaciones. Intente de nuevo más tarde.', el('a', { class: 'btn btn-sec', href: '/tienda/estado.html' }, 'Consultar por código'));
    if (!lista.length) return vacio('Aún no tiene cotizaciones.', el('a', { class: 'btn', href: '/tienda/cotizar.html' }, 'Cotizar ahora'));
    vaciar(zona).append(...lista.map((c) => {
      const caja = el('div', { 'aria-live': 'polite' });
      const b = el('button', { class: 'btn btn-sec', type: 'button', onclick: async () => { b.disabled = true; try { await detalle(c.codigo, vaciar(caja)); } catch (e) { caja.append(CS.mensaje('error', e.message)); } b.remove(); } }, 'Ver línea de tiempo');
      return el('article', { class: 'tarjeta' },
        el('div', { class: 'fila' }, el('strong', {}, c.codigo), T.insigniaEstado(c.estado)),
        (c.lineas && c.lineas.length > 1) ? el('ul', { class: 'lista-lineas' }, c.lineas.map((l) => el('li', {}, `${l.cantidad} x ${l.referencia} (${l.marca} ${l.linea} ${l.anio})`))) : el('p', {}, `${c.referencia || ''} · ${c.marca || ''} ${c.linea || ''} ${c.anio || ''} · ${c.cantidad} un.`),
        el('p', { class: 'suave' }, `${fecha(c.creada_en)}${c.total != null ? ` · ${cop(c.total)}` : ''}${c.vigencia_hasta && c.total != null ? ` · vigente hasta el ${dia(c.vigencia_hasta)}` : ''}`), b, caja);
    }));
  })().catch((e) => vaciar(zona).append(CS.mensaje('error', e.message)));
})();
