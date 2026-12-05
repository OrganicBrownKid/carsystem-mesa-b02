(() => {
  const { el, api, cop, dia, fecha, vaciar, mensaje } = CS; const $ = T.$;
  async function consultar(codigo) {
    const out = vaciar($('res'));
    if (!codigo) return out.append(mensaje('error', 'Escriba el código de su cotización.'));
    try {
      const r = await api(`/api/solicitudes/${encodeURIComponent(codigo)}`);
      out.append(el('section', { class: 'tarjeta' },
        (r.lineas && r.lineas.length > 1)
          ? [el('h2', {}, `${r.lineas.length} referencias`), el('ul', { class: 'lista-lineas' }, r.lineas.map((l) => el('li', {}, `${l.cantidad} x ${l.referencia} (${l.marca} ${l.linea} ${l.anio})${l.subtotal != null ? ` · ${cop(l.subtotal)}` : ''}${l.disponible ? '' : ' · sin existencias'}`)))]
          : [el('h2', {}, `${r.referencia}`), el('p', { class: 'suave' }, `${r.marca} · ${r.linea} · ${r.anio} · cantidad ${r.cantidad}`)],
        T.insigniaEstado(r.estado),
        r.total != null ? el('p', {}, (r.lineas && r.lineas.length > 1) ? `Total: ${cop(r.total)}` : `Total: ${cop(r.total)} (${cop(r.precio_unitario)} por unidad)`) : el('p', { class: 'suave' }, 'Un asesor está revisando su solicitud.'),
        r.vigencia_hasta && r.total != null ? el('p', {}, `Vigente hasta el ${dia(r.vigencia_hasta)}`) : null,
        el('ol', { class: 'linea-tiempo' }, el('li', {}, `Solicitada: ${fecha(r.creada_en)}`), r.respondida_en ? el('li', {}, `Respondida: ${fecha(r.respondida_en)}`) : null)));
    } catch (e) { out.append(mensaje('error', e.estado === 404 ? 'No encontramos una cotización con ese código.' : e.message)); }
  }
  $('form').addEventListener('submit', (ev) => { ev.preventDefault(); consultar($('codigo').value.trim()); });
  const c = new URLSearchParams(location.search).get('codigo'); if (c) { $('codigo').value = c; consultar(c); }
})();
