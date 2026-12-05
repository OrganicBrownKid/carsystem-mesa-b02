// Ficha de referencia: foto grande, descripcion (si la API la entrega) y acceso corto al formulario.
(() => {
  const { el, api, vaciar } = CS; const cont = T.$('ficha');
  const id = Number(new URLSearchParams(location.search).get('id'));
  (async () => {
    if (!id) return cont.append(T.tarjetaVacia('No encontramos esa referencia.', el('a', { class: 'btn btn-sec', href: '/#catalogo' }, 'Ver el catálogo')));
    const r = await T.opcional(`/api/catalogo/${id}`);
    if (!r || !r.id) return cont.append(T.tarjetaVacia('No encontramos esa referencia.', el('a', { class: 'btn btn-sec', href: '/#catalogo' }, 'Ver el catálogo')));
    document.title = `${r.nombre} — Carsystem 360`;
    cont.className = 'ficha';
    cont.append(el('div', { class: 'foto foto-grande' }, T.fotoDe(r) ? el('img', { src: T.fotoDe(r), alt: r.nombre }) : T.icono(T.ICONO_CAT[T.categoria(r)] || 'pieza', 72)),
      el('div', {},
        el('h1', {}, r.nombre), el('p', { class: 'suave' }, `${r.marca} · ${r.linea} · ${r.anio} · ${r.codigo}`),
        r.disponible ? el('span', { class: 'insignia i-exito' }, 'Disponible') : el('span', { class: 'insignia i-error' }, 'Agotado: un asesor le cotiza'),
        el('p', {}, r.descripcion || 'Este repuesto aún no tiene una descripción publicada.'),
        el('p', {}, Carrito.boton(r, { etiqueta: true })),
        el('div', { id: 'form-ficha' })));
    window.TiendaFormulario(T.$('form-ficha'), r.id);
  })().catch((e) => cont.append(CS.mensaje('error', e.message)));
})();
