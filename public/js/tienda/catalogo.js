(() => {
  const { el, api, vaciar } = CS; const $ = T.$;
  let combos = [];
  const uniq = (xs) => [...new Set(xs)];
  const estado = { marca: '', linea: '', anio: '', q: '', disp: false };
  const leerUrl = () => { const p = new URLSearchParams(location.search); for (const k of ['marca', 'linea', 'anio', 'q']) estado[k] = p.get(k) || ''; $('buscar').value = estado.q; };
  const opciones = (sel, valores, todas) => {
    vaciar(sel).append(el('option', { value: '' }, todas));
    for (const v of valores) sel.append(el('option', { value: v }, v));
    sel.value = valores.map(String).includes(String(estado[sel.id.slice(2)])) ? estado[sel.id.slice(2)] : '';
  };
  const refrescarFiltros = () => {
    const { marca, linea } = estado;
    opciones($('f-marca'), uniq(combos.map((c) => c.marca)), 'Todas las marcas');
    opciones($('f-linea'), uniq(combos.filter((c) => !marca || c.marca === marca).map((c) => c.linea)), 'Todas las líneas');
    opciones($('f-anio'), uniq(combos.filter((c) => (!marca || c.marca === marca) && (!linea || c.linea === linea)).map((c) => c.anio)).sort((a, b) => b - a), 'Todos los años');
    $('f-disp').setAttribute('aria-pressed', String(estado.disp));
  };
  const tarjeta = (r) => el('article', { class: 'tarjeta prod' },
    el('a', { href: `/tienda/ficha.html?id=${r.id}`, 'aria-label': `Ver ${r.nombre}`, class: 'foto', tabindex: '-1' }, T.icono('pieza', 44)),
    el('h3', {}, el('a', { href: `/tienda/ficha.html?id=${r.id}` }, r.nombre)),
    el('p', { class: 'suave' }, `${r.marca} · ${r.linea} · ${r.anio}`),
    r.disponible ? el('span', { class: 'insignia i-exito' }, r.existencias_bajas ? 'Disponible: últimas unidades' : 'Disponible')
      : el('span', { class: 'insignia i-error' }, 'Agotado: un asesor le cotiza'),
    el('div', { class: 'acciones fila' }, el('a', { class: 'btn btn-sec', href: `/tienda/cotizar.html?ref=${r.id}` }, 'Cotizar'), Carrito.boton(r)));

  let seq = 0;
  async function buscar() {
    const mi = ++seq; const rej = vaciar($('rejilla')); rej.append(...T.cargando());
    const q = new URLSearchParams();
    for (const k of ['marca', 'linea', 'anio', 'q']) if (estado[k]) q.set(k, estado[k]);
    try {
      let rs = await api(`/api/catalogo?${q}`);
      if (mi !== seq) return;
      if (estado.disp) rs = rs.filter((r) => r.disponible);
      vaciar(rej);
      $('conteo').textContent = rs.length ? `${rs.length} referencia${rs.length === 1 ? '' : 's'}` : '';
      if (!rs.length) rej.append(T.tarjetaVacia('No encontramos repuestos con esos datos. Pruebe con otra búsqueda.'));
      else rej.append(...rs.map(tarjeta));
    } catch (e) { if (mi === seq) vaciar(rej).append(CS.mensaje('error', e.message)); }
  }
  const sincronizarUrl = () => {
    const u = new URLSearchParams(); for (const k of ['marca', 'linea', 'anio', 'q']) if (estado[k]) u.set(k, estado[k]);
    history.replaceState(null, '', u.toString() ? `/?${u}` : '/');
  };
  const aplicar = () => { refrescarFiltros(); sincronizarUrl(); buscar(); };

  for (const k of ['marca', 'linea', 'anio']) $(`f-${k}`).addEventListener('change', (ev) => { estado[k] = ev.target.value; if (k === 'marca') estado.linea = estado.anio = ''; if (k === 'linea') estado.anio = ''; aplicar(); });
  $('f-disp').addEventListener('click', () => { estado.disp = !estado.disp; aplicar(); });
  $('f-limpiar').addEventListener('click', () => { Object.assign(estado, { marca: '', linea: '', anio: '', q: '', disp: false }); $('buscar').value = ''; aplicar(); });
  let t; document.addEventListener('tienda:buscar', (ev) => { clearTimeout(t); t = setTimeout(() => { estado.q = ev.detail.trim(); sincronizarUrl(); buscar(); }, 250); });
  document.addEventListener('tienda:filtro', () => { leerUrl(); refrescarFiltros(); buscar(); });
  window.addEventListener('popstate', () => document.dispatchEvent(new CustomEvent('tienda:filtro')));

  // Oferta de inauguracion: solo si la API la publica (no se inventa).
  T.opcional('/api/oferta').then((o) => {
    const p = $('ofertas');
    if (o && o.titulo) p.textContent = `${o.titulo}${o.hasta ? ` · hasta el ${CS.dia(o.hasta)}` : ''}`; else p.remove();
  }).catch(() => $('ofertas').remove());

  T.filtros().then((c) => { combos = c; leerUrl(); refrescarFiltros(); buscar(); });
})();
