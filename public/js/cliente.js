(() => {
  const { el, api, cop, dia, vaciar, mensaje, TIPOS } = CS;
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const campana = (params.get('c') || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 30).toUpperCase() || null;
  let combos = []; let elegida = null;

  // Atribucion: si el enlace trae ?c=WA-CMP01, el canal se preselecciona segun el prefijo.
  if (campana) $('canal').value = campana.startsWith('WA') ? 'whatsapp' : 'web';

  const opciones = (sel, valores, todas) => {
    const actual = sel.value; vaciar(sel).append(el('option', { value: '' }, todas));
    for (const v of valores) sel.append(el('option', { value: v }, v));
    if (valores.map(String).includes(actual)) sel.value = actual;
  };
  const refrescarFiltros = () => {
    const m = $('f-marca').value; const l = $('f-linea').value;
    const uniq = (xs) => [...new Set(xs)];
    opciones($('f-marca'), uniq(combos.map((c) => c.marca)), 'Todas');
    opciones($('f-linea'), uniq(combos.filter((c) => !m || c.marca === m).map((c) => c.linea)), 'Todas');
    opciones($('f-anio'), uniq(combos.filter((c) => (!m || c.marca === m) && (!l || c.linea === l)).map((c) => c.anio)), 'Todos');
  };

  async function buscar() {
    const q = new URLSearchParams();
    for (const [k, id] of [['marca', 'f-marca'], ['linea', 'f-linea'], ['anio', 'f-anio'], ['q', 'f-q']]) if ($(id).value) q.set(k, $(id).value);
    const cont = vaciar($('resultados'));
    try {
      const rs = await api(`/api/catalogo?${q}`);
      if (!rs.length) cont.append(mensaje('aviso', 'No encontramos repuestos con esos datos. Prueba con otra búsqueda.'));
      for (const r of rs) {
        const estado = !r.disponible ? el('span', { class: 'badge b-aviso' }, 'Sin existencias: un asesor te responde')
          : r.existencias_bajas ? el('span', { class: 'badge b-aviso' }, 'Últimas unidades') : el('span', { class: 'badge b-ok' }, 'Disponible');
        cont.append(el('article', { class: 'card' },
          el('h3', {}, r.nombre), el('p', { class: 'suave' }, `${r.marca} ${r.linea} ${r.anio} · ${r.codigo}`),
          el('p', { class: 'precio' }, cop(r.precio)), el('p', {}, estado),
          el('button', { class: 'acento', type: 'button', onclick: () => elegir(r) }, 'Cotizar este repuesto')));
      }
    } catch (e) { cont.append(mensaje('error', e.message)); }
  }

  function elegir(r) {
    elegida = r; $('cotizar').classList.remove('oculto'); $('resultado').classList.add('oculto');
    $('ref-elegida').textContent = `Repuesto elegido: ${r.nombre} (${r.marca} ${r.linea} ${r.anio}) — ${cop(r.precio)} por unidad`;
    vaciar($('form-msg')); $('nombre').focus(); $('cotizar').scrollIntoView({ behavior: 'smooth' });
  }

  $('cancelar').addEventListener('click', () => { elegida = null; $('cotizar').classList.add('oculto'); });
  for (const id of ['f-marca', 'f-linea', 'f-anio']) $(id).addEventListener('change', () => { refrescarFiltros(); buscar(); });
  let t; $('f-q').addEventListener('input', () => { clearTimeout(t); t = setTimeout(buscar, 300); });

  $('form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const msg = vaciar($('form-msg'));
    if (!$('nombre').value.trim() || !$('email').validity.valid || !$('email').value) return msg.append(mensaje('error', 'Escribe tu nombre y un correo válido.'));
    if (!$('ley').checked) return msg.append(mensaje('error', 'Para cotizar debes autorizar el tratamiento de tus datos.'));
    $('enviar').disabled = true;
    try {
      const r = await api('/api/solicitudes', { metodo: 'POST', cuerpo: {
        nombre: $('nombre').value, email: $('email').value, tipo_cliente: document.querySelector('input[name=tipo]:checked').value,
        canal: $('canal').value, campana, referencia_id: elegida.id, cantidad: Number($('cantidad').value), notas: $('notas').value || null,
        acepta_ley1581: true, acepta_seguimiento: $('seg').checked } });
      mostrarResultado(r);
    } catch (e) { msg.append(mensaje('error', e.message)); } finally { $('enviar').disabled = false; }
  });

  function mostrarResultado(r) {
    const sec = vaciar($('resultado')); sec.classList.remove('oculto'); $('cotizar').classList.add('oculto');
    sec.append(el('h2', {}, r.estado === 'respondida_auto' ? '¡Tu cotización está lista!' : 'Recibimos tu solicitud'),
      mensaje(r.estado === 'respondida_auto' ? 'exito' : 'aviso', r.mensaje),
      r.total == null ? null : el('p', {}, 'Total: ', el('span', { class: 'precio' }, cop(r.total)), ` · válida hasta el ${dia(r.vigencia_hasta)}`),
      el('p', {}, 'Tu código: ', el('strong', {}, r.codigo), '. Guárdalo para consultar el estado.'));
    sec.focus(); sec.scrollIntoView({ behavior: 'smooth' });
  }

  $('form-estado').addEventListener('submit', async (ev) => {
    ev.preventDefault(); const out = vaciar($('estado-msg'));
    try {
      const r = await api(`/api/solicitudes/${encodeURIComponent($('codigo').value.trim().toUpperCase())}`);
      const txt = { respondida_auto: 'Respondida automáticamente', respondida_asesor: 'Respondida por un asesor', pendiente_asesor: 'En revisión por un asesor', cerrada: 'Cerrada' }[r.estado];
      out.append(el('div', { class: 'card' }, el('p', {}, el('strong', {}, `${r.codigo}: `), txt),
        el('p', {}, `${r.cantidad} x ${r.referencia} (${r.marca} ${r.linea} ${r.anio})`),
        r.total != null && el('p', {}, `Total ${cop(r.total)} · vigente hasta el ${dia(r.vigencia_hasta)}`)));
    } catch (e) { out.append(mensaje('error', e.message)); }
  });

  (async () => {
    try { combos = await api('/api/catalogo/filtros'); refrescarFiltros(); } catch { /* el catalogo mostrara el error */ }
    buscar();
  })();
})();
