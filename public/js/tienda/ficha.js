// Ficha de referencia: foto grande, descripcion (si la API la entrega) y acceso corto al formulario.
(() => {
  const { el, api, vaciar } = CS; const cont = T.$('ficha');
  const id = Number(new URLSearchParams(location.search).get('id'));
  (async () => {
    if (!id) return cont.append(T.tarjetaVacia('No encontramos esa referencia.', el('a', { class: 'btn btn-sec', href: '/#catalogo' }, 'Ver el catálogo')));
    let r = await T.opcional(`/api/catalogo/${id}`).catch(() => null);
    if (!r || !r.id) r = (await api('/api/catalogo')).find((x) => x.id === id);
    if (!r) return cont.append(T.tarjetaVacia('No encontramos esa referencia.', el('a', { class: 'btn btn-sec', href: '/#catalogo' }, 'Ver el catálogo')));
    document.title = `${r.nombre} — Carsystem 360`;
    cont.className = 'ficha';
    cont.append(el('div', { class: 'foto foto-grande' }, T.icono('pieza', 72)),
      el('div', {},
        el('h1', {}, r.nombre), el('p', { class: 'suave' }, `${r.marca} · ${r.linea} · ${r.anio} · ${r.codigo}`),
        r.disponible ? el('span', { class: 'insignia i-exito' }, 'Disponible') : el('span', { class: 'insignia i-error' }, 'Agotado: un asesor le cotiza'),
        el('p', {}, r.descripcion || 'Este repuesto aún no tiene una descripción publicada.'),
        el('div', { id: 'form-ficha' })));
    window.TiendaFormulario(T.$('form-ficha'), r.id);
  })().catch((e) => cont.append(CS.mensaje('error', e.message)));
})();
