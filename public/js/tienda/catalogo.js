(() => {
  const { el, api, vaciar } = CS; const $ = T.$;
  let combos = [];
  const uniq = (xs) => [...new Set(xs)];
  const estado = { marca: '', linea: '', anio: '', q: '', disp: false, cat: '' };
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
  // ---- Tarjeta de producto (marca: docs/manual-de-marca.md §Tarjeta de producto) ----
  // Categoría: por prefijo del código del expediente; si no, por palabras del nombre.
  const PREFIJOS = { FR: 'Frenos', MO: 'Motor', SU: 'Suspensión', EL: 'Eléctrico', RE: 'Refrigeración', FI: 'Filtros' };
  const PALABRAS = [[/fren|pastilla|disco/i, 'Frenos'], [/filtro/i, 'Filtros'], [/amortigu|r[oó]tula|suspensi/i, 'Suspensión'],
    [/bater|alternador|faro|buj[ií]a|el[eé]ctric/i, 'Eléctrico'], [/radiador|termostato|bomba de agua|refrig/i, 'Refrigeración'], [/.*/, 'Motor']];
  const categoria = (r) => PREFIJOS[String(r.codigo || '').slice(0, 2).toUpperCase()] || PALABRAS.find(([re]) => re.test(r.nombre || ''))[1];
  const ICONO_CAT = { Frenos: 'frenos', Motor: 'motor', 'Suspensión': 'suspension', 'Eléctrico': 'electrico', 'Refrigeración': 'refrigeracion', Filtros: 'filtros' };
  // Fotos propias en /img/repuestos/<codigo>.webp: se listan aquí solo las que existen (ver public/img/CREDITOS.md).
  const FOTOS = new Set([]);
  const fotoDe = (r) => (/^\/[\w\/.-]+$/.test(r.foto || '') ? r.foto : FOTOS.has(r.codigo) ? `/img/repuestos/${r.codigo}.webp` : null);

  // La ficha (/api/catalogo/:id) trae especificación y compatibilidad en `descripcion`: se pide una vez por referencia.
  const detalles = new Map();
  const detalle = (id) => { if (!detalles.has(id)) detalles.set(id, T.opcional(`/api/catalogo/${id}`).catch(() => null)); return detalles.get(id); };
  const partirDescripcion = (d) => { const m = String(d || '').split(/\.?\s*Compatibilidad:\s*/i); return { spec: (m[0] || '').trim(), compat: (m[1] || '').trim() }; };

  const lineaCheck = (clase, icono, texto) => el('li', { class: `check ${clase}` }, T.icono(icono, 16, 2.25), texto);

  // Botón del carrito (lógica en carrito.js; aquí solo el aspecto). Hooks: .btn-carrito, [data-id], estado .en-carrito.
  const enCarrito = (id) => window.Carrito ? Carrito.leer().some((x) => x.id === id) : false;
  const pintarBoton = (b) => {
    const en = enCarrito(Number(b.dataset.id));
    b.classList.toggle('en-carrito', en);
    b.querySelector('.btn-carrito-txt').textContent = en ? 'En el carrito' : 'Añadir al carrito';
  };
  const botonCarrito = (r) => {
    if (!window.Carrito) return el('a', { class: 'btn btn-turquesa', href: `/tienda/cotizar.html?ref=${r.id}` }, 'Cotizar');
    const b = Carrito.boton(r, { etiqueta: true });
    b.className = 'btn btn-turquesa btn-carrito cw-mas'; b.dataset.id = String(r.id);
    b.replaceChildren(T.icono('carrito', 18, 2), el('span', { class: 'btn-carrito-txt' }));
    pintarBoton(b); return b;
  };
  document.addEventListener('carrito:cambio', () => document.querySelectorAll('.btn-carrito[data-id]').forEach(pintarBoton));

  const tarjeta = (r) => {
    const cat = categoria(r); const foto = fotoDe(r); const href = `/tienda/ficha.html?id=${r.id}`;
    const spec = el('p', { class: 'prod-spec' }); const checks = el('ul', { class: 'prod-checks' },
      r.disponible ? lineaCheck('i-exito', 'check', r.existencias_bajas ? 'Stock disponible: últimas unidades' : 'Stock disponible')
        : lineaCheck('i-error', 'alerta', 'Agotado: un asesor le cotiza'));
    const compat = el('div', { class: 'prod-compat' });
    const art = el('article', { class: 'tarjeta prod', 'data-cat': cat },
      el('a', { href, class: 'prod-foto', tabindex: '-1', 'aria-hidden': 'true' },
        foto ? el('img', { src: foto, alt: '', loading: 'lazy', width: '404', height: '112' }) : el('span', { class: 'prod-foto-vacia' }, T.icono(ICONO_CAT[cat], 40, 1.5)),
        el('span', { class: 'etiqueta' }, cat)),
      el('div', { class: 'prod-cuerpo' },
        el('h3', {}, el('a', { href }, r.nombre)),
        el('p', { class: 'prod-meta' }, el('span', {}, 'SKU ', el('b', {}, r.codigo)), el('span', {}, 'Marca ', el('b', {}, r.marca))),
        spec, checks, compat,
        el('div', { class: 'prod-pie' },
          el('div', { class: 'prod-precio' }, el('span', { class: 'precio' }, CS.cop(r.precio)), el('span', { class: 'precio-nota' }, 'precio por unidad')),
          botonCarrito(r))));
    detalle(r.id).then((d) => {
      if (!d) return;
      const { spec: s, compat: c } = partirDescripcion(d.descripcion);
      if (s) spec.textContent = s;
      if (c) {
        checks.append(lineaCheck('i-exito', 'check', 'Compatibilidad validada'));
        compat.append(el('details', { class: 'prod-detalles' }, el('summary', {}, 'Ver compatibilidad'), el('p', {}, c)));
      }
    });
    return art;
  };

  let seq = 0;
  async function buscar() {
    const mi = ++seq; const rej = vaciar($('rejilla')); rej.append(...T.cargando());
    const q = new URLSearchParams();
    for (const k of ['marca', 'linea', 'anio', 'q']) if (estado[k]) q.set(k, estado[k]);
    try {
      let rs = await api(`/api/catalogo?${q}`);
      if (mi !== seq) return;
      if (estado.disp) rs = rs.filter((r) => r.disponible);
      if (estado.cat) rs = rs.filter((r) => categoria(r) === estado.cat);
      // Códigos del expediente (FR-, MO-...): mismo orden que las píldoras. Otros códigos conservan el orden de la API.
      const orden = Object.keys(PREFIJOS); const pos = (r) => { const i = orden.indexOf(String(r.codigo || '').slice(0, 2).toUpperCase()); return i < 0 ? 99 : i; };
      rs = [...rs].sort((a, b) => pos(a) - pos(b) || (pos(a) < 99 ? String(a.codigo).localeCompare(String(b.codigo)) : 0));
      vaciar(rej);
      $('conteo').textContent = rs.length ? `${rs.length} repuesto${rs.length === 1 ? '' : 's'}` : '';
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
  $('f-limpiar').addEventListener('click', () => { Object.assign(estado, { marca: '', linea: '', anio: '', q: '', disp: false, cat: '' }); marcarCat(); $('buscar').value = ''; aplicar(); });
  // Píldoras de categoría (filtro en el navegador, sin endpoint nuevo).
  const marcarCat = () => document.querySelectorAll('#categorias .pildora').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cat === estado.cat)));
  $('categorias')?.addEventListener('click', (ev) => { const b = ev.target.closest('.pildora'); if (!b) return; estado.cat = b.dataset.cat; marcarCat(); buscar(); });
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
