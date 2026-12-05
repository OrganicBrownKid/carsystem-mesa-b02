// Vistas del asesor: Inicio, Bandeja, Cotizaciones, Seguimiento, Clientes e Inventario (consulta).
(() => {
  const P = PANEL; const { el, api, vistas, estado, toast, vacio, tabla, encabezado, urgenciaInsignia, hace, modal } = P;
  const { cop, fecha, dia, vaciar, TIPOS } = CS;
  const MOTIVOS = { precio: 'Precio', tiempo_de_respuesta: 'Tiempo de respuesta', sin_existencias: 'Sin existencias', compro_en_otro_lugar: 'Compró en otro lado', no_respondio: 'No volvió a responder', venta_concretada: 'Venta concretada', otro: 'Otro' };
  const ESTADOS = { pendiente_asesor: ['Pendiente', 'i-alerta'], respondida_auto: ['Respondida (automática)', ''], respondida_asesor: ['Respondida (asesor)', ''], cerrada: ['Cerrada', ''] };
  const CANALES = { web: 'Web', whatsapp: 'WhatsApp', telefono: 'Teléfono', presencial: 'Presencial', otro: 'Otro' };
  const insEstado = (e) => el('span', { class: `insignia ${(ESTADOS[e] || [])[1] || ''}` }, (ESTADOS[e] || [e])[0]);
  const todas = async () => [...(estado.cotizaciones || []), ...(await api('/api/cotizaciones?estado=cerrada'))];
  // Cotizaciones con varias referencias: la bandeja y el detalle muestran todas las lineas.
  const multi = (c) => c.lineas && c.lineas.length > 1;
  const refTxt = (c) => (multi(c) ? `${c.lineas.length} referencias` : c.referencia);
  const cantTxt = (c) => (multi(c) ? c.lineas.map((l) => `${l.cantidad} x ${l.nombre}${l.disponible ? '' : ' (sin existencias)'}`).join(' · ') : `${c.cantidad} un.`);
  const dato = (k, v) => [el('dt', {}, k), el('dd', {}, v)];
  const aviso = (cont, e) => cont.prepend(el('div', { class: 'aviso-error', role: 'alert' }, e.message));
  const chip = (txt, activo, fn) => { const b = el('button', { type: 'button', class: 'chip', 'aria-pressed': String(!!activo) }, txt); b.addEventListener('click', fn); return b; };

  // Modal de cierre: ganada/perdida, motivo obligatorio, venta cruzada y nota.
  function cerrarCotizacion(c, alTerminar) {
    let res = null;
    const bG = el('button', { type: 'button', class: 'opcion', 'aria-pressed': 'false' }, 'Ganada'); const bP = el('button', { type: 'button', class: 'opcion', 'aria-pressed': 'false' }, 'Perdida');
    const pon = (r) => { res = r; bG.setAttribute('aria-pressed', String(r === 'ganada')); bP.setAttribute('aria-pressed', String(r === 'perdida')); };
    bG.addEventListener('click', () => pon('ganada')); bP.addEventListener('click', () => pon('perdida'));
    const motivo = el('select', { id: 'c-motivo' }, el('option', { value: '' }, 'Seleccione un motivo'), estado.motivos.map((m) => el('option', { value: m }, MOTIVOS[m] || m)));
    const cruzada = el('input', { type: 'checkbox', id: 'c-cruz' }); const nota = el('textarea', { id: 'c-nota', maxlength: '300', rows: '3' });
    const msg = el('div', { class: 'espacio' });
    const ok = el('button', { type: 'button', class: 'btn' }, 'Cerrar cotización'); const can = el('button', { type: 'button', class: 'btn btn-sec' }, 'Cancelar');
    const m = modal(`Cerrar ${c.codigo}`, el('div', {}, el('div', { class: 'opciones' }, bG, bP), el('label', { class: 'campo', for: 'c-motivo' }, 'Motivo (obligatorio)'), motivo,
      el('div', { class: 'casilla' }, cruzada, el('label', { for: 'c-cruz' }, 'Hubo venta cruzada')), el('label', { class: 'campo', for: 'c-nota' }, 'Nota (opcional)'), nota, msg), [can, ok]);
    can.addEventListener('click', m.cerrar);
    ok.addEventListener('click', async () => {
      vaciar(msg);
      if (!res || !motivo.value) return msg.append(el('div', { class: 'aviso-error', role: 'alert' }, 'Elija si fue ganada o perdida e indique el motivo.'));
      ok.disabled = true;
      try { await api(`/api/cotizaciones/${c.id}/cerrar`, { metodo: 'POST', cuerpo: { resultado: res, motivo: motivo.value, venta_cruzada: cruzada.checked, nota: nota.value } }); m.cerrar(); toast('Cotización cerrada'); alTerminar(); }
      catch (e) { ok.disabled = false; msg.append(el('div', { class: 'aviso-error', role: 'alert' }, e.message)); }
    });
  }

  // ---------- Inicio ----------
  vistas.inicio = { titulo: 'Inicio', fn: async (cont) => {
    const l = estado.cotizaciones || []; const pend = l.filter((c) => c.estado === 'pendiente_asesor');
    const vencen = l.filter((c) => c.vigencia_hasta && new Date(c.vigencia_hasta) - Date.now() < 2 * 864e5 && c.estado !== 'pendiente_asesor');
    const segs = l.filter((c) => c.estado !== 'pendiente_asesor' && c.acepta_seguimiento && !c.baja && c.seguimientos < 2);
    const tarj = (n, txt, ruta) => el('a', { class: 'tarjeta tarjeta-grande acceso', href: ruta }, el('span', { class: 'valor' }, n), el('span', { class: 'suave' }, txt));
    cont.append(encabezado(`Buenos días, ${estado.sesion.nombre}`, 'Lo urgente de hoy.'),
      el('div', { class: 'cuadricula seccion' }, tarj(pend.length, 'En bandeja esperando respuesta', '#/bandeja'), tarj(vencen.length, 'Vencen en menos de 2 días', '#/cotizaciones'), tarj(segs.length, 'Con seguimiento posible', '#/seguimiento')),
      el('h2', { class: 'seccion' }, 'Urgentes ›'));
    cont.append(pend.length ? el('div', { class: 'lista' }, pend.slice(0, 5).map((c) => el('a', { class: 'fila-lista', href: `#/bandeja/${c.id}` }, el('strong', {}, `${c.codigo} · ${refTxt(c)}`), el('span', { class: 'sub' }, `${c.nombre} · esperando hace ${hace(c.creada_en)}`), urgenciaInsignia(c.urgencia)))) : vacio('No hay cotizaciones pendientes. Todo al día.'));
  } };

  // ---------- Bandeja ----------
  vistas.bandeja = { titulo: 'Bandeja', fn: async (cont, ctx) => {
    if (estado.contadores.chats) cont.append(el('p', { class: 'aviso-error', role: 'status' }, `${estado.contadores.chats} chat(s) esperando respuesta. `, el('a', { href: '#/chats' }, 'Ir a Chats')));
    let pestana = 'pendientes'; let filtroU = null; let filtroC = null; let sel = Number(ctx.parametro) || null; let busca = '';
    const raiz = el('div'); cont.append(encabezado('Bandeja', 'Cotizaciones sin existencias, ordenadas por la urgencia que sugiere la IA.'), raiz);
    let datos = { pendientes: estado.cotizaciones.filter((c) => c.estado === 'pendiente_asesor'), respondidas: [] };
    try { datos.respondidas = await api('/api/cotizaciones?estado=respondida_asesor'); } catch { /* se muestra vacío */ }
    function pintar() {
      vaciar(raiz);
      const tabs = el('div', { class: 'pestanas', role: 'tablist' }, ['pendientes', 'respondidas'].map((t) => { const b = el('button', { type: 'button', class: 'pestana', role: 'tab', 'aria-selected': String(pestana === t) }, t === 'pendientes' ? `Pendientes (${datos.pendientes.length})` : 'Respondidas'); b.addEventListener('click', () => { pestana = t; sel = null; pintar(); }); return b; }));
      const q = el('input', { type: 'search', placeholder: 'Buscar en la bandeja', 'aria-label': 'Buscar en la bandeja', value: busca }); q.addEventListener('input', () => { busca = q.value; lista(); });
      const chips = el('div', { class: 'fila' }, ['alta', 'media', 'baja'].map((u) => chip(`Urgencia ${u}`, filtroU === u, () => { filtroU = filtroU === u ? null : u; pintar(); })), ['whatsapp', 'web', 'presencial', 'telefono'].map((k) => chip(CANALES[k], filtroC === k, () => { filtroC = filtroC === k ? null : k; pintar(); })));
      const colL = el('div', { class: 'lista' }); const colD = el('div', { class: 'detalle' });
      raiz.append(tabs, q, el('div', { class: 'barra' }, chips), el('div', { class: 'dos' }, colL, colD));
      function lista() {
        vaciar(colL);
        const f = datos[pestana].filter((c) => (!filtroU || c.urgencia === filtroU) && (!filtroC || c.canal === filtroC) && (!busca || `${c.codigo} ${c.nombre} ${c.referencia}`.toLowerCase().includes(busca.toLowerCase())));
        if (!f.length) return colL.append(vacio(pestana === 'pendientes' ? 'No hay cotizaciones pendientes.' : 'Aún no hay respuestas enviadas.'));
        if (!sel || !f.some((c) => c.id === sel)) sel = f[0].id;
        for (const c of f) { const b = el('button', { type: 'button', class: 'fila-lista', 'aria-pressed': String(c.id === sel) }, el('strong', {}, c.codigo), ' · ', c.referencia, el('span', { class: 'sub' }, `${TIPOS[c.tipo_cliente]} · ${CANALES[c.canal]} · hace ${hace(c.creada_en)}`), pestana === 'pendientes' ? urgenciaInsignia(c.urgencia) : insEstado(c.estado)); b.addEventListener('click', () => { sel = c.id; lista(); }); colL.append(b); }
        detalle(f.find((c) => c.id === sel));
      }
      function detalle(c) {
        vaciar(colD);
        const area = el('textarea', { id: 'borrador', maxlength: '1500', 'aria-label': 'Borrador de IA' }); area.value = (c.borrador || '').replaceAll('{{nombre}}', c.nombre);
        const caja = el('div', { class: 'tarjeta tarjeta-grande' }, el('div', { class: 'fila' }, el('h2', {}, `${c.codigo} · ${refTxt(c)}`), urgenciaInsignia(c.urgencia)),
          el('dl', { class: 'datos' }, dato('Cliente', `${c.nombre} (${c.email})`), dato('Tipo y canal', `${TIPOS[c.tipo_cliente]} · ${CANALES[c.canal]}${c.campana ? ' · ' + c.campana : ''}`), dato(multi(c) ? 'Referencias' : 'Cantidad', cantTxt(c)), dato('Existencias', c.existencias), c.razon_ia ? dato("Razón de la urgencia", c.razon_ia) : [], c.notas ? dato('Nota del cliente', c.notas) : []),
          el('div', { class: 'precio-caja' }, el('div', { class: 'suave' }, multi(c) ? 'Primera referencia (unitario)' : 'Precio unitario'), el('div', { class: 'valor', 'data-precio': '' }, cop(c.precio_unitario)), el('div', { class: 'suave' }, `Total ${cop(c.total)} · Calculado por la regla de precios`)));
        if (pestana === 'pendientes') {
          const msg = el('div'); const bt = el('button', { type: 'button', class: 'btn' }, 'Confirmar y enviar');
          bt.addEventListener('click', async () => { bt.disabled = true; vaciar(msg); try { await api(`/api/cotizaciones/${c.id}/responder`, { metodo: 'POST', cuerpo: { mensaje: area.value } }); toast('Cotización enviada'); P.recargar(); } catch (e) { bt.disabled = false; msg.append(el('div', { class: 'aviso-error', role: 'alert' }, e.message)); } });
          caja.append(el('label', { class: 'campo', for: 'borrador' }, 'Borrador de IA · revíselo antes de enviar'), area, el('p', { class: 'suave' }, `Fuente: ${c.ia_fuente || 'sin dato'}. La IA no fija precios.`), msg, el('div', { class: 'acciones' }, bt));
        } else caja.append(el('p', { class: 'suave' }, `Respondida el ${fecha(c.respondida_en)} por ${c.atendida_por || 'el sistema'}.`));
        colD.append(caja);
      }
      lista();
    }
    pintar();
  } };

  // ---------- Cotizaciones ----------
  vistas.cotizaciones = { titulo: 'Cotizaciones', fn: async (cont, ctx) => {
    const lista = await todas(); const f = { estado: '', canal: '', tipo: '' };
    if (ctx.parametro) { const c = lista.find((x) => x.id === Number(ctx.parametro)); if (c) return detalle(cont, c); }
    cont.append(encabezado('Cotizaciones', 'Todas las cotizaciones, con su estado y origen.'));
    const mk = (id, et, ops) => { const s = el('select', { id, 'aria-label': et }, el('option', { value: '' }, et), ops.map(([v, t]) => el('option', { value: v }, t))); s.addEventListener('change', () => { f[id.slice(2)] = s.value; pinta(); }); return s; };
    cont.append(el('div', { class: 'barra' }, mk('f-estado', 'Estado', Object.entries(ESTADOS).map(([k, v]) => [k, v[0]])), mk('f-canal', 'Canal', Object.entries(CANALES)), mk('f-tipo', 'Tipo de cliente', Object.entries(TIPOS))));
    const cuerpo = el('div'); cont.append(cuerpo);
    function pinta() {
      const r = lista.filter((c) => (!f.estado || c.estado === f.estado) && (!f.canal || c.canal === f.canal) && (!f.tipo || c.tipo_cliente === f.tipo));
      vaciar(cuerpo).append(r.length ? tabla(['Código', 'Cliente', 'Referencia', 'Estado', 'Total', 'Creada'], r.map((c) => [el('a', { href: `#/cotizaciones/${c.id}` }, c.codigo), c.nombre, refTxt(c), insEstado(c.estado), cop(c.total), fecha(c.creada_en)]), [4]) : vacio('No hay cotizaciones con esos filtros.'));
    }
    pinta();
    function detalle(c0, c) {
      vaciar(c0).append(encabezado(`${c.codigo} · ${refTxt(c)}`, `${c.nombre} · ${TIPOS[c.tipo_cliente]}`, c.estado !== 'cerrada' ? el('button', { type: 'button', class: 'btn', onclick: () => cerrarCotizacion(c, () => { location.hash = '#/cotizaciones'; P.recargar(); }) }, 'Cerrar cotización') : null),
        el('a', { href: '#/cotizaciones' }, '‹ Volver a la lista'),
        el('div', { class: 'tarjeta tarjeta-grande seccion' }, el('h2', {}, 'Línea de tiempo'), el('dl', { class: 'datos' }, dato('Creada', fecha(c.creada_en)), dato('Respondida', fecha(c.respondida_en)), dato('Cerrada', c.cerrada_en ? `${fecha(c.cerrada_en)} · ${c.cierre_resultado} (${MOTIVOS[c.cierre_motivo] || c.cierre_motivo})` : '—'), dato('Vigente hasta', dia(c.vigencia_hasta)), dato('Total', cop(c.total)), dato('Seguimientos enviados', `${c.seguimientos || 0} de 2`))));
    }
  } };

  // ---------- Seguimiento ----------
  vistas.seguimiento = { titulo: 'Seguimiento', fn: async (cont) => {
    cont.append(encabezado('Seguimiento', 'Cotizaciones abiertas. Máximo dos recordatorios, solo con autorización del cliente y sin baja.'));
    const abiertas = estado.cotizaciones.filter((c) => c.estado !== 'pendiente_asesor');
    if (!abiertas.length) return cont.append(vacio('No hay cotizaciones abiertas con respuesta.'));
    const filas = abiertas.map((c) => {
      const puede = c.acepta_seguimiento && !c.baja && c.seguimientos < 2;
      const b = el('button', { type: 'button', class: 'btn btn-sec', disabled: !puede, title: puede ? null : 'Sin autorización, con baja o ya se enviaron 2' }, 'Enviar recordatorio');
      b.addEventListener('click', async () => { b.disabled = true; try { await api(`/api/cotizaciones/${c.id}/seguimiento`, { metodo: 'POST' }); toast('Recordatorio enviado'); P.recargar(); } catch (e) { b.disabled = false; aviso(cont, e); } });
      return [c.codigo, c.nombre, `${c.seguimientos} de 2`, c.baja ? 'Baja' : c.acepta_seguimiento ? 'Autorizado' : 'Sin autorización', dia(c.vigencia_hasta), b];
    });
    cont.append(tabla(['Código', 'Cliente', 'Recordatorios', 'Autorización', 'Vigencia', ''], filas));
  } };

  // ---------- Clientes ----------
  vistas.clientes = { titulo: 'Clientes', fn: async (cont) => {
    cont.append(encabezado('Clientes', 'Construido con el historial de cotizaciones.'));
    const m = new Map(); for (const c of await todas()) { const k = c.email.toLowerCase(); const r = m.get(k) || { nombre: c.nombre, email: c.email, tipo: c.tipo_cliente, canal: c.canal, n: 0, auto: false }; r.n++; r.auto = r.auto || !!c.acepta_seguimiento; m.set(k, r); }
    cont.append(m.size ? tabla(['Cliente', 'Correo', 'Tipo', 'Canal de origen', 'Cotizaciones', 'Autoriza seguimiento'], [...m.values()].map((r) => [r.nombre, r.email, TIPOS[r.tipo], CANALES[r.canal], r.n, r.auto ? 'Sí' : 'No']), [4]) : vacio('Todavía no hay clientes registrados.'));
  } };

  // ---------- Inventario (consulta) ----------
  vistas.inventario = { titulo: 'Inventario', fn: async (cont) => {
    cont.append(encabezado('Inventario', 'Existencias por referencia y alertas de punto de reorden.'));
    const r = await api('/api/inventario');
    cont.append(r.length ? tabla(['Código', 'Repuesto', 'Vehículo', 'Existencias', 'Reorden', 'Estado'], r.map((x) => [x.codigo, x.nombre, `${x.marca} ${x.linea} ${x.anio}`, x.existencias, x.punto_reorden, el('span', { class: `insignia ${x.existencias <= 0 ? 'i-error' : x.existencias <= x.punto_reorden ? 'i-alerta' : 'i-exito'}` }, x.existencias <= 0 ? 'Agotado' : x.existencias <= x.punto_reorden ? 'Reordenar' : 'Disponible')]), [3, 4]) : vacio('No hay referencias cargadas.'));
  } };
})();
