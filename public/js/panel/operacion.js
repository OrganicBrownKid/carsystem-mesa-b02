// Vistas del asesor: Inicio, Bandeja, Cotizaciones, Seguimiento, Clientes e Inventario (consulta).
(() => {
  const P = PANEL; const { el, api, vistas, estado, toast, vacio, tabla, encabezado, urgenciaInsignia, hace, modal, icono } = P;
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
  const chip = (txt, activo, fn, clase) => { const b = el('button', { type: 'button', class: `chip${clase ? ` ${clase}` : ''}`, 'aria-pressed': String(!!activo) }, txt); b.addEventListener('click', fn); return b; };
  const URG_CLASE = { alta: 'i-error', media: 'i-alerta', baja: 'i-exito' };
  const insignia = (txt, clase) => el('span', { class: `insignia${clase ? ` ${clase}` : ''}` }, txt);
  // Tarjeta de lista (bandeja e inicio): código y tiempo de espera, referencia, cliente y una insignia.
  const haceTxt = (iso) => { const t = hace(iso); return t === '0 min' ? 'hace un momento' : `hace ${t}`; };
  const filaCot = (tag, attrs, c, sub, ins) => el(tag, { class: 'fila-lista', ...attrs }, el('span', { class: 'fila-cab' }, el('strong', {}, c.codigo), el('span', { class: 'hace' }, haceTxt(c.creada_en))),
    el('span', { class: 'fila-titulo' }, refTxt(c)), el('span', { class: 'sub' }, sub), ins);
  const avatarCli = (n) => el('span', { class: 'avatar-cli', 'aria-hidden': 'true' }, String(n || '?').trim().split(/\s+/).slice(0, 2).map((x) => x[0].toUpperCase()).join(''));
  const vehiculo = (c) => { const ls = multi(c) ? c.lineas : [c]; const txt = (l) => [l.marca, l.linea, Number(l.anio) > 0 ? l.anio : null].filter(Boolean).join(' '); const v = ls[0] ? txt(ls[0]) : ''; const n = new Set(ls.map(txt)).size; return n > 1 ? `${v} y ${n - 1} más` : v; };
  const corta = (iso) => { const d = new Date(iso); const hoy = new Date(); // hoy: la hora; este año: día y mes; antes: con el año
    if (d.toDateString() === hoy.toDateString()) return d.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
    return d.toLocaleDateString('es-CO', d.getFullYear() === hoy.getFullYear() ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' }).replace('.', ''); };

  // Modal de cierre: ganada/perdida, motivo obligatorio, venta cruzada y nota.
  function cerrarCotizacion(c, alTerminar) {
    let res = null;
    const bG = el('button', { type: 'button', class: 'opcion', 'aria-pressed': 'false' }, icono('check'), 'Ganada'); const bP = el('button', { type: 'button', class: 'opcion', 'aria-pressed': 'false' }, icono('cerrar'), 'Perdida');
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
    const tarj = (n, txt, ruta, ic, ir) => el('a', { class: 'tarjeta tarjeta-grande acceso', href: ruta }, el('span', { class: 'acceso-ic' }, icono(ic)), el('span', { class: 'valor' }, n), el('span', { class: 'suave' }, txt), el('span', { class: 'ir', 'aria-hidden': 'true' }, `${ir} ›`));
    const h = new Date().getHours(); const saludo = h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
    cont.append(encabezado(`${saludo}, ${estado.sesion.nombre}`, 'Lo urgente de hoy.'),
      el('div', { class: 'cuadricula seccion' }, tarj(pend.length, 'En bandeja esperando respuesta', '#/bandeja', 'bandeja', 'Abrir la bandeja'), tarj(vencen.length, 'Vencen en menos de 2 días', '#/cotizaciones', 'reloj', 'Ver cotizaciones'), tarj(segs.length, 'Con seguimiento posible', '#/seguimiento', 'seguimiento', 'Ir a seguimiento')),
      el('h2', { class: 'seccion' }, el('a', { class: 'titulo-enlace', href: '#/bandeja' }, 'Urgentes ›')));
    cont.append(pend.length ? el('div', { class: 'cuadricula' }, pend.slice(0, 6).map((c) => filaCot('a', { href: `#/bandeja/${c.id}` }, c, `${c.nombre} · ${TIPOS[c.tipo_cliente] || ''}`, urgenciaInsignia(c.urgencia)))) : vacio('No hay cotizaciones pendientes. Todo al día.', 'check'));
  } };

  // ---------- Bandeja ----------
  // Filas anchas: urgencia, cliente, código, canal, referencia, monto, estado y acciones. La fila abierta despliega el detalle y el borrador.
  const CANAL_IC = { whatsapp: 'chats', web: 'web', telefono: 'telefono', presencial: 'tienda', otro: 'canal' };
  const URG = { alta: ['Alta', 'i-error'], media: ['Media', 'i-alerta'], baja: ['Baja', 'i-exito'] };
  const espera = (iso) => { const t = haceTxt(iso); return t[0].toUpperCase() + t.slice(1); };
  vistas.bandeja = { titulo: 'Bandeja', fn: async (cont, ctx) => {
    const nch = estado.contadores.chats;
    if (nch) cont.append(el('p', { class: 'aviso aviso-alerta', role: 'status' }, icono('chats'), el('span', {}, `${nch} chat${nch === 1 ? '' : 's'} con clientes esperando respuesta.`), el('a', { href: '#/chats' }, 'Ir a Chats ›')));
    let pestana = 'pendientes'; let filtroU = null; let filtroC = null; let sel = Number(ctx.parametro) || null; let busca = '';
    const raiz = el('div'); cont.append(encabezado('Bandeja', 'Cotizaciones sin existencias, ordenadas por la urgencia que sugiere la IA.'), raiz);
    const datos = { pendientes: estado.cotizaciones.filter((c) => c.estado === 'pendiente_asesor'), respondidas: [] };
    const [resp, chats] = await Promise.all([api('/api/cotizaciones?estado=respondida_asesor').catch(() => []), api('/api/chats?estado=abiertas').catch(() => [])]);
    datos.respondidas = resp;
    const chatDe = new Map(chats.filter((x) => x.codigo).map((x) => [x.codigo, x])); // chat abierto por código de cotización
    function pintar() {
      vaciar(raiz);
      const tabs = el('div', { class: 'pestanas', role: 'tablist' }, ['pendientes', 'respondidas'].map((t) => { const b = el('button', { type: 'button', class: 'pestana', role: 'tab', 'aria-selected': String(pestana === t) }, `${t === 'pendientes' ? 'Pendientes' : 'Respondidas'} (${datos[t].length})`); b.addEventListener('click', () => { pestana = t; sel = null; pintar(); }); return b; }));
      const q = el('input', { type: 'search', placeholder: 'Buscar por código, cliente o referencia', 'aria-label': 'Buscar en la bandeja', value: busca }); q.addEventListener('input', () => { busca = q.value; lista(); });
      const chips = [...['alta', 'media', 'baja'].map((u) => chip(`Urgencia ${u}`, filtroU === u, () => { filtroU = filtroU === u ? null : u; pintar(); }, `chip-punto ${URG_CLASE[u]}`)), ...['whatsapp', 'web', 'presencial', 'telefono'].map((k) => chip(CANALES[k], filtroC === k, () => { filtroC = filtroC === k ? null : k; pintar(); }))];
      const colL = el('div', { class: 'bandeja-lista' });
      raiz.append(tabs, el('div', { class: 'barra bandeja-filtros' }, el('div', { class: 'crece' }, q), ...chips), colL);
      function lista(foco) {
        vaciar(colL);
        const f = datos[pestana].filter((c) => (!filtroU || c.urgencia === filtroU) && (!filtroC || c.canal === filtroC) && (!busca || `${c.codigo} ${c.nombre} ${refTxt(c)}`.toLowerCase().includes(busca.toLowerCase())));
        if (!f.length) return colL.append(vacio(pestana === 'pendientes' ? (datos.pendientes.length ? 'Ninguna cotización pendiente coincide con los filtros.' : 'No hay cotizaciones pendientes.') : 'Aún no hay respuestas enviadas.', pestana === 'pendientes' ? 'check' : 'bandeja'));
        if (sel == null || (sel && !f.some((c) => c.id === sel))) sel = f[0].id; // la más urgente queda abierta; 0 = todas cerradas
        for (const c of f) colL.append(item(c));
        if (foco) { const b = document.getElementById(`tg-${foco}`); if (b) { b.focus(); b.closest('.bandeja-item').scrollIntoView({ block: 'nearest' }); } }
      }
      function item(c) {
        const abierto = c.id === sel; const u = URG[c.urgencia]; const ch = chatDe.get(c.codigo);
        const toggle = el('button', { type: 'button', id: `tg-${c.id}`, class: 'accion-v', 'aria-expanded': String(abierto), 'aria-controls': `det-${c.id}` },
          icono(pestana === 'pendientes' ? 'contenidos' : 'doc'), el('span', {}, pestana === 'pendientes' ? 'Responder' : 'Ver detalle'));
        toggle.addEventListener('click', () => { sel = abierto ? 0 : c.id; lista(c.id); });
        const est = pestana === 'pendientes' ? ['Esperando su respuesta', espera(c.creada_en)] : [`Respondida por ${c.atendida_por || 'el sistema'}`, espera(c.respondida_en || c.creada_en)];
        const fila = el('div', { class: 'bandeja-fila' },
          el('div', { class: 'b-urg' }, el('span', { class: `urg ${u ? u[1] : ''}` }, u ? u[0] : 'Sin clasificar')),
          el('div', { class: 'b-cli' }, el('strong', {}, c.nombre), el('span', { class: `insignia tipo-${c.tipo_cliente}` }, TIPOS[c.tipo_cliente] || 'Cliente')),
          el('div', { class: 'b-cod' }, el('span', { class: 'etq-tipo' }, 'Cotización'), el('span', { class: 'codigo' }, c.codigo)),
          el('div', { class: 'b-canal', title: `Canal: ${CANALES[c.canal] || c.canal}` }, el('span', { class: 'canal-ic' }, icono(CANAL_IC[c.canal] || 'canal')), el('span', {}, CANALES[c.canal] || c.canal || '—')),
          el('div', { class: 'b-prod' }, el('strong', {}, refTxt(c)), el('span', { class: 'sub' }, vehiculo(c) || cantTxt(c))),
          el('div', { class: 'b-monto' }, el('strong', {}, cop(c.total)), el('span', { class: 'sub' }, multi(c) ? `${c.lineas.length} referencias` : `${c.cantidad} un. · por regla`)),
          el('div', { class: `b-est${pestana === 'pendientes' ? ' espera' : ''}` }, el('span', { class: 't' }, est[0]), el('span', { class: 'sub' }, est[1])),
          el('div', { class: 'b-acc' }, ch ? el('a', { class: `accion-v${ch.sin_responder ? ' con-aviso' : ''}`, href: `#/chats/${ch.id}`, 'aria-label': `Ver chat de ${c.codigo}${ch.sin_responder ? ' (sin responder)' : ''}` }, icono('chats'), el('span', {}, 'Ver chat')) : null, toggle));
        fila.addEventListener('click', (e) => { if (!e.target.closest('a,button')) toggle.click(); });
        const det = el('div', { class: 'bandeja-detalle', id: `det-${c.id}`, hidden: !abierto });
        if (abierto) detalle(c, det);
        return el('article', { class: `bandeja-item${abierto ? ' abierto' : ''}`, 'aria-label': `${c.codigo} · ${c.nombre}` }, fila, det);
      }
      function detalle(c, caja) {
        const datosC = el('div', { class: 'b-det-datos' },
          el('dl', { class: 'datos' }, dato('Cliente', `${c.nombre} (${c.email})`), dato('Tipo y canal', `${TIPOS[c.tipo_cliente]} · ${CANALES[c.canal]}${c.campana ? ' · ' + c.campana : ''}`), dato(multi(c) ? 'Referencias' : 'Cantidad', cantTxt(c)), dato('Existencias', c.existencias), c.razon_ia ? dato('Razón de la urgencia', c.razon_ia) : [], c.notas ? dato('Nota del cliente', c.notas) : []),
          el('div', { class: 'precio-caja' }, el('div', { class: 'suave' }, multi(c) ? 'Primera referencia (unitario)' : 'Precio unitario'), el('div', { class: 'valor', 'data-precio': '' }, cop(c.precio_unitario)), el('div', { class: 'suave' }, `Total ${cop(c.total)} · Calculado por la regla de precios`)),
          el('a', { class: 'volver', href: `#/cotizaciones/${c.id}` }, 'Ver la cotización completa', icono('flecha')));
        const lado = el('div', { class: 'b-det-resp' });
        if (pestana === 'pendientes') {
          const area = el('textarea', { id: 'borrador', maxlength: '1500', 'aria-label': 'Borrador de IA' }); area.value = (c.borrador || '').replaceAll('{{nombre}}', c.nombre);
          const msg = el('div'); const bt = el('button', { type: 'button', class: 'btn' }, icono('enviar'), 'Confirmar y enviar');
          bt.addEventListener('click', async () => { bt.disabled = true; vaciar(msg); try { await api(`/api/cotizaciones/${c.id}/responder`, { metodo: 'POST', cuerpo: { mensaje: area.value } }); toast('Cotización enviada'); P.recargar(); } catch (e) { bt.disabled = false; msg.append(el('div', { class: 'aviso-error', role: 'alert' }, e.message)); } });
          lado.append(el('label', { class: 'campo', for: 'borrador' }, 'Borrador de IA · revíselo antes de enviar'), area, el('p', { class: 'suave' }, `Fuente: ${c.ia_fuente || 'sin dato'}. La IA no fija precios.`), msg, el('div', { class: 'acciones' }, bt));
        } else lado.append(el('h3', {}, 'Respuesta enviada'), el('p', { class: 'suave' }, `Respondida el ${fecha(c.respondida_en)} por ${c.atendida_por || 'el sistema'}.`));
        caja.append(datosC, lado);
      }
      lista();
    }
    pintar();
  } };

  // ---------- Cotizaciones ----------
  // Menú desplegable accesible (columnas y acciones por fila): aria-expanded, flechas para moverse, Escape y clic fuera lo cierran.
  function desplegable(boton, menu, clase = '') {
    const caja = el('div', { class: `pop ${clase}`.trim() }, boton, menu); menu.hidden = true; boton.setAttribute('aria-expanded', 'false');
    const items = () => [...menu.querySelectorAll('button:not(:disabled),input,a')];
    const fijo = clase.includes('pop-fijo'); // dentro de una tabla con desplazamiento: el menú se ubica junto al botón con posición fija
    const alMover = () => cerrar(false);
    const cerrar = (foco) => { if (menu.hidden) return; menu.hidden = true; boton.setAttribute('aria-expanded', 'false'); if (fijo) { removeEventListener('scroll', alMover, true); removeEventListener('resize', alMover); } if (foco) boton.focus(); };
    boton.addEventListener('click', () => {
      if (!menu.hidden) return cerrar(false);
      menu.hidden = false; boton.setAttribute('aria-expanded', 'true');
      if (fijo) {
        const r = boton.getBoundingClientRect(); const h = menu.offsetHeight;
        menu.style.setProperty('right', `${Math.max(8, document.documentElement.clientWidth - r.right)}px`);
        menu.style.setProperty('top', `${r.bottom + 4 + h > innerHeight - 8 ? Math.max(8, r.top - h - 4) : r.bottom + 4}px`);
        addEventListener('scroll', alMover, true); addEventListener('resize', alMover);
      }
      const x = items()[0]; if (x) x.focus();
    });
    menu.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); cerrar(true); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const xs = items(); const k = xs.indexOf(document.activeElement); e.preventDefault();
      xs[(k + (e.key === 'ArrowDown' ? 1 : -1) + xs.length) % xs.length].focus();
    });
    menu.addEventListener('focusout', (e) => { if (!caja.contains(e.relatedTarget) && e.relatedTarget) cerrar(false); });
    const fuera = (e) => { if (!caja.isConnected) return document.removeEventListener('click', fuera); if (!caja.contains(e.target)) cerrar(false); };
    document.addEventListener('click', fuera);
    return caja;
  }
  // Estado en dos niveles: insignia corta y el detalle debajo (quién respondió, urgencia o resultado del cierre).
  const CORTO = { pendiente_asesor: 'Pendiente', respondida_auto: 'Respondida', respondida_asesor: 'Respondida', cerrada: 'Cerrada' };
  const estadoCelda = (c) => { const e = c.estado; const det = e === 'respondida_auto' ? 'Automática' : e === 'respondida_asesor' ? (c.atendida_por ? `Por ${c.atendida_por}` : 'Por asesor')
      : e === 'pendiente_asesor' ? (c.urgencia ? `Urgencia ${c.urgencia}` : 'Sin clasificar') : c.cierre_resultado === 'ganada' ? 'Ganada' : c.cierre_resultado === 'perdida' ? 'Perdida' : null;
    return el('span', { class: 'cot-estado', title: (ESTADOS[e] || [e])[0] }, el('span', { class: `insignia con-punto est-${e} ${(ESTADOS[e] || [])[1] || ''}`.trim() }, CORTO[e] || e), det ? el('span', { class: 'sub' }, det) : null); };
  const copiar = (codigo) => { const b = el('button', { type: 'button', class: 'btn btn-fantasma icono icono-sm', 'aria-label': `Copiar el código ${codigo}`, title: 'Copiar código' }, icono('copiar'));
    b.addEventListener('click', () => navigator.clipboard.writeText(codigo).then(() => toast('Código copiado'), () => toast('No se pudo copiar el código'))); return b; };
  // Columnas de la lista: Código y Cliente siempre; las demás se pueden ocultar. La preferencia vive en memoria durante la sesión.
  const COLS = [['codigo', 'Código', true], ['cliente', 'Cliente', true], ['referencia', 'Referencia'], ['canal', 'Canal'], ['estado', 'Estado'], ['total', 'Total'], ['creada', 'Creada'], ['vigencia', 'Vigente hasta']];
  const prefCot = { ocultas: new Set(['canal', 'vigencia']), orden: ['creada', -1], porPagina: 10 };
  const ORDEN = { codigo: (c) => c.codigo, cliente: (c) => (c.nombre || '').toLowerCase(), referencia: (c) => refTxt(c).toLowerCase(), canal: (c) => CANALES[c.canal] || '', estado: (c) => Object.keys(ESTADOS).indexOf(c.estado), total: (c) => Number(c.total) || 0, creada: (c) => c.creada_en || '', vigencia: (c) => c.vigencia_hasta || '' };

  vistas.cotizaciones = { titulo: 'Cotizaciones', fn: async (cont, ctx) => {
    const lista = await todas(); const f = { estado: '', canal: '', tipo: '', q: '' }; let pagina = 0;
    if (ctx.parametro) { const c = lista.find((x) => x.id === Number(ctx.parametro)); if (c) return detalle(cont, c, P.ventas ? await P.ventas.deCotizacion(c.id) : null); }
    const filtradas = () => lista.filter((c) => (!f.estado || c.estado === f.estado) && (!f.canal || c.canal === f.canal) && (!f.tipo || c.tipo_cliente === f.tipo)
      && (!f.q || [c.codigo, c.nombre, c.email, refTxt(c)].some((x) => String(x || '').toLowerCase().includes(f.q))));

    // Encabezado: exportar lo filtrado (CSV para Excel) y elegir columnas.
    const exportar = el('button', { type: 'button', class: 'btn btn-sec' }, icono('descargar'), 'Exportar');
    exportar.addEventListener('click', () => {
      const r = ordenar(filtradas());
      const esc = (v) => { let t = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`; return `"${t.replace(/"/g, '""')}"`; }; // evita fórmulas al abrir en Excel
      const filas = [['Código', 'Cliente', 'Tipo de cliente', 'Canal', 'Referencias', 'Estado', 'Total', 'Creada', 'Vigente hasta'],
        ...r.map((c) => [c.codigo, c.nombre, TIPOS[c.tipo_cliente] || c.tipo_cliente, CANALES[c.canal] || c.canal, multi(c) ? c.lineas.map((l) => `${l.cantidad} x ${l.nombre}`).join('; ') : `${c.cantidad} x ${c.referencia}`,
          (ESTADOS[c.estado] || [c.estado])[0], Math.round(c.total || 0), fecha(c.creada_en), dia(c.vigencia_hasta)])];
      const url = URL.createObjectURL(new Blob([`\ufeff${filas.map((x) => x.map(esc).join(';')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' }));
      const a = el('a', { href: url, download: `cotizaciones-${new Date().toISOString().slice(0, 10)}.csv`, class: 'oculto' }); document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000); toast(`${r.length} cotizacion${r.length === 1 ? '' : 'es'} exportada${r.length === 1 ? '' : 's'}`);
    });
    const menuCols = el('div', { class: 'pop-menu', role: 'group', 'aria-label': 'Columnas visibles' }, el('p', { class: 'pop-titulo' }, 'Columnas visibles'),
      COLS.filter((x) => !x[2]).map(([k, t]) => { const ch = el('input', { type: 'checkbox', id: `col-${k}`, checked: !prefCot.ocultas.has(k) });
        ch.addEventListener('change', () => { if (ch.checked) prefCot.ocultas.delete(k); else prefCot.ocultas.add(k); pinta(); });
        return el('label', { class: 'pop-casilla', for: `col-${k}` }, ch, t); }));
    const bCols = el('button', { type: 'button', class: 'btn btn-sec', 'aria-haspopup': 'true' }, icono('columnas'), 'Columnas');
    cont.append(encabezado('Cotizaciones', 'Todas las cotizaciones, con su estado y origen.', el('div', { class: 'acciones-cab' }, exportar, desplegable(bCols, menuCols, 'pop-der'))));

    // Filtros en una tarjeta: búsqueda, estado, canal y tipo de cliente.
    const selects = [];
    const mk = (id, et, ops, ic) => { const s = el('select', { id, 'aria-label': et }, el('option', { value: '' }, et), ops.map(([v, t]) => el('option', { value: v }, t)));
      s.addEventListener('change', () => { f[id.slice(2)] = s.value; pagina = 0; pinta(); }); selects.push(s); return el('div', { class: 'select-ic' }, icono(ic), s); };
    const q = el('input', { type: 'search', placeholder: 'Buscar en la lista', 'aria-label': 'Buscar en la lista por código, cliente, correo o referencia', maxlength: '60' });
    q.addEventListener('input', () => { f.q = q.value.trim().toLowerCase(); pagina = 0; pinta(); });
    const limpiar = el('button', { type: 'button', class: 'btn btn-fantasma' }, icono('cerrar'), 'Limpiar filtros');
    limpiar.addEventListener('click', () => { Object.assign(f, { estado: '', canal: '', tipo: '', q: '' }); q.value = ''; selects.forEach((s) => { s.value = ''; }); pagina = 0; pinta(); q.focus(); });
    cont.append(el('div', { class: 'tarjeta filtros' }, el('div', { class: 'crece' }, q), mk('f-estado', 'Estado', Object.entries(ESTADOS).map(([k, v]) => [k, v[0]]), 'estado'),
      mk('f-canal', 'Canal', Object.entries(CANALES), 'canal'), mk('f-tipo', 'Tipo de cliente', Object.entries(TIPOS), 'clientes'), limpiar));
    const cuerpo = el('div', { class: 'seccion-tabla' }); cont.append(cuerpo);

    function ordenar(r) { const [k, dir] = prefCot.orden; const v = ORDEN[k]; return [...r].sort((a, b) => { const x = v(a); const y = v(b); return (x < y ? -1 : x > y ? 1 : 0) * dir || b.id - a.id; }); }
    const celda = {
      codigo: (c) => el('span', { class: 'cot-codigo' }, el('a', { href: `#/cotizaciones/${c.id}` }, c.codigo), copiar(c.codigo)),
      cliente: (c) => el('span', { class: 'cot-cliente' }, avatarCli(c.nombre), el('span', { class: 'cot-cliente-txt' }, el('span', { class: 'nombre' }, c.nombre),
        el('span', { class: 'sub', title: c.email || null }, [TIPOS[c.tipo_cliente], c.email].filter(Boolean).join(' · ')))),
      referencia: (c) => el('span', { class: 'cot-ref' }, el('span', { class: 'nombre' }, refTxt(c)), vehiculo(c) ? el('span', { class: 'sub' }, icono('auto'), vehiculo(c)) : null),
      canal: (c) => CANALES[c.canal] || c.canal || '—',
      estado: estadoCelda,
      total: (c) => el('strong', {}, cop(c.total)),
      creada: (c) => el('span', { class: 'cot-fecha', title: fecha(c.creada_en) }, icono('reloj'), corta(c.creada_en)),
      vigencia: (c) => dia(c.vigencia_hasta),
    };
    const accionesFila = (c) => {
      const it = (txt, ic, fn) => { const b = el('button', { type: 'button', role: 'menuitem' }, icono(ic), txt); b.addEventListener('click', fn); return b; };
      const menu = el('div', { class: 'pop-menu', role: 'menu', 'aria-label': `Acciones de ${c.codigo}` },
        it('Ver detalles', 'doc', () => { location.hash = `#/cotizaciones/${c.id}`; }),
        c.estado === 'pendiente_asesor' ? it('Responder en la bandeja', 'bandeja', () => { location.hash = `#/bandeja/${c.id}`; }) : null,
        it('Copiar código', 'copiar', () => navigator.clipboard.writeText(c.codigo).then(() => toast('Código copiado'), () => toast('No se pudo copiar el código'))),
        c.estado !== 'cerrada' ? it('Cerrar cotización', 'check', () => cerrarCotizacion(c, () => P.recargar())) : null);
      return desplegable(el('button', { type: 'button', class: 'btn btn-fantasma icono icono-sm', 'aria-haspopup': 'menu', 'aria-label': `Acciones de ${c.codigo}` }, icono('puntos')), menu, 'pop-der pop-fijo');
    };
    function pinta() {
      limpiar.disabled = !(f.estado || f.canal || f.tipo || f.q);
      const r = ordenar(filtradas()); const n = prefCot.porPagina; const paginas = Math.max(1, Math.ceil(r.length / n)); pagina = Math.min(pagina, paginas - 1);
      const vis = r.slice(pagina * n, pagina * n + n); const cols = COLS.filter(([k]) => !prefCot.ocultas.has(k));
      if (!r.length) return vaciar(cuerpo).append(vacio(lista.length ? 'No hay cotizaciones con esos filtros.' : 'Todavía no hay cotizaciones.', 'cotizaciones'));
      const th = ([k, t]) => { const activo = prefCot.orden[0] === k; const b = el('button', { type: 'button', class: 'orden' }, t, icono(activo ? (prefCot.orden[1] > 0 ? 'sube' : 'baja') : 'orden'));
        b.addEventListener('click', () => { prefCot.orden = [k, activo ? -prefCot.orden[1] : (k === 'creada' || k === 'total' ? -1 : 1)]; pinta(); cuerpo.querySelector(`th[data-col=${k}] button`).focus(); });
        return el('th', { scope: 'col', 'data-col': k, class: k === 'total' ? 'num' : null, 'aria-sort': activo ? (prefCot.orden[1] > 0 ? 'ascending' : 'descending') : null }, b); };
      const tbl = el('div', { class: 'tabla-scroll tabla-cot' }, el('table', {},
        el('thead', {}, el('tr', {}, cols.map(th), el('th', { scope: 'col', class: 'col-acc' }, el('span', { class: 'visually-hidden' }, 'Acciones')))),
        el('tbody', {}, vis.map((c) => el('tr', {}, cols.map(([k]) => el('td', { class: k === 'total' ? 'num' : null }, celda[k](c))), el('td', { class: 'col-acc' }, accionesFila(c)))))));
      // Paginación: rango visible, anterior/siguiente y cuántas por página.
      const ant = el('button', { type: 'button', class: 'btn btn-sec icono', 'aria-label': 'Página anterior', disabled: pagina === 0 }, icono('atras'));
      const sig = el('button', { type: 'button', class: 'btn btn-sec icono', 'aria-label': 'Página siguiente', disabled: pagina >= paginas - 1 }, icono('flecha'));
      ant.addEventListener('click', () => { pagina--; pinta(); }); sig.addEventListener('click', () => { pagina++; pinta(); });
      const tam = el('div', { class: 'por-pagina', role: 'group', 'aria-label': 'Cotizaciones por página' }, el('span', { class: 'suave' }, 'Mostrar'),
        [10, 20, 50].map((x) => { const b = el('button', { type: 'button', 'aria-pressed': String(x === n) }, String(x)); b.addEventListener('click', () => { prefCot.porPagina = x; pagina = 0; pinta(); }); return b; }));
      vaciar(cuerpo).append(tbl, el('div', { class: 'paginacion' },
        el('p', { class: 'suave', role: 'status' }, `Mostrando ${pagina * n + 1}–${pagina * n + vis.length} de ${r.length} cotizacion${r.length === 1 ? '' : 'es'}`),
        el('div', { class: 'paginas' }, ant, el('span', { class: 'suave' }, `Página ${pagina + 1} de ${paginas}`), sig), tam));
    }
    pinta();
    function detalle(c0, c, venta) {
      // Línea de tiempo con las horas exactas (alimentan el indicador de tiempo de respuesta) y resumen al lado.
      // Con venta: aceptada → pago → despacho (el pago cierra la cotización como ganada).
      const paso = (nombre, iso, extra) => el('li', { class: iso ? 'hecho' : null }, el('span', { class: 'paso' }, nombre), el('span', { class: 'cuando' }, iso ? fecha(iso) : 'Pendiente'), extra ? el('span', { class: 'cuando' }, extra) : null);
      const RES = { ganada: 'Ganada', perdida: 'Perdida' };
      const cierre = c.cerrada_en ? `${RES[c.cierre_resultado] || c.cierre_resultado} · ${MOTIVOS[c.cierre_motivo] || c.cierre_motivo}` : null;
      const quien = c.respondida_en ? (c.atendida_por ? `Por ${c.atendida_por}` : 'Respuesta automática') : null;
      const VIA = (P.ventas && P.ventas.VIA) || {};
      const pasos = [paso('Solicitada', c.creada_en), paso('Respondida', c.respondida_en, quien)];
      if (venta) pasos.push(paso('Aceptada por el cliente', venta.aceptada_en, VIA[venta.aceptada_via] || null),
        paso('Pago confirmado', venta.pago_confirmado_en, venta.pago_metodo ? `${venta.pago_metodo}${venta.pago_referencia ? ` · Ref. ${venta.pago_referencia}` : ''}${cierre ? ` · Cotización cerrada: ${cierre}` : ''}` : null),
        paso('Despachada', venta.despachado_en, venta.transportadora ? `${venta.transportadora}${venta.guia ? ` · Guía ${venta.guia}` : ''}` : null));
      else if (c.estado !== 'cerrada') pasos.push(paso('Aceptada por el cliente', null));
      if (!venta) pasos.push(paso('Cerrada', c.cerrada_en, cierre)); // con venta, el cierre (ganada) va en el paso del pago
      const respondida = c.estado === 'respondida_auto' || c.estado === 'respondida_asesor';
      const acciones = el('div', { class: 'acciones-cab' },
        venta ? el('a', { class: 'btn btn-sec', href: '#/ventas' }, icono('ventas'), 'Ver en Ventas') : null,
        !venta && respondida && P.ventas ? el('button', { type: 'button', class: 'btn btn-sec', onclick: () => P.ventas.registrarAceptacion(c, () => { location.hash = '#/ventas'; }) }, icono('check'), 'Registrar aceptación') : null,
        c.estado !== 'cerrada' && !venta ? el('button', { type: 'button', class: 'btn', onclick: () => cerrarCotizacion(c, () => { location.hash = '#/cotizaciones'; P.recargar(); }) }, 'Cerrar cotización') : null);
      vaciar(c0).append(el('a', { class: 'volver', href: '#/cotizaciones' }, icono('atras'), 'Volver a la lista'),
        encabezado(`${c.codigo} · ${refTxt(c)}`, `${c.nombre} · ${TIPOS[c.tipo_cliente]}`, acciones.childElementCount ? acciones : null),
        el('div', { class: 'detalle-grid seccion' },
          el('div', { class: 'tarjeta tarjeta-grande tarjeta-tiempo' }, el('div', { class: 'fila' }, el('h2', {}, 'Línea de tiempo'), insEstado(c.estado)),
            el('ol', { class: `linea-tiempo${pasos.length > 3 ? ' largo' : ''}` }, pasos)),
          el('div', { class: 'tarjeta tarjeta-grande' }, el('h2', {}, 'Resumen'),
            el('dl', { class: 'datos' }, dato('Cliente', c.email ? `${c.nombre} (${c.email})` : c.nombre), dato('Canal', `${CANALES[c.canal] || c.canal || '—'}${c.campana ? ' · ' + c.campana : ''}`), dato(multi(c) ? 'Referencias' : 'Cantidad', cantTxt(c)),
              dato('Total', cop(c.total)), dato('Vigente hasta', dia(c.vigencia_hasta)), dato('Seguimientos', `${c.seguimientos || 0} de 2`),
              venta && venta.aceptada_evidencia ? dato('Evidencia de la aceptación', venta.aceptada_evidencia) : null))));
    }
  } };

  // ---------- Seguimiento ----------
  vistas.seguimiento = { titulo: 'Seguimiento', fn: async (cont) => {
    cont.append(encabezado('Seguimiento', 'Cotizaciones abiertas. Máximo dos recordatorios, solo con autorización del cliente y sin baja.'));
    const abiertas = estado.cotizaciones.filter((c) => c.estado !== 'pendiente_asesor');
    if (!abiertas.length) return cont.append(vacio('No hay cotizaciones abiertas con respuesta.', 'seguimiento'));
    const filas = abiertas.map((c) => {
      const puede = c.acepta_seguimiento && !c.baja && c.seguimientos < 2;
      const b = el('button', { type: 'button', class: 'btn btn-sec', disabled: !puede, title: puede ? null : 'Sin autorización, con baja o ya se enviaron 2' }, 'Enviar recordatorio');
      b.addEventListener('click', async () => { b.disabled = true; try { await api(`/api/cotizaciones/${c.id}/seguimiento`, { metodo: 'POST' }); toast('Recordatorio enviado'); P.recargar(); } catch (e) { b.disabled = false; aviso(cont, e); } });
      return [c.codigo, c.nombre, `${c.seguimientos} de 2`, c.baja ? insignia('Baja', 'i-error') : c.acepta_seguimiento ? insignia('Autorizado', 'i-exito') : insignia('Sin autorización'), dia(c.vigencia_hasta), b];
    });
    cont.append(tabla(['Código', 'Cliente', 'Recordatorios', 'Autorización', 'Vigencia', ''], filas));
  } };

  // ---------- Clientes ----------
  vistas.clientes = { titulo: 'Clientes', fn: async (cont) => {
    cont.append(encabezado('Clientes', 'Construido con el historial de cotizaciones.'));
    const m = new Map(); for (const c of await todas()) { const k = c.email.toLowerCase(); const r = m.get(k) || { nombre: c.nombre, email: c.email, tipo: c.tipo_cliente, canal: c.canal, n: 0, auto: false }; r.n++; r.auto = r.auto || !!c.acepta_seguimiento; m.set(k, r); }
    cont.append(m.size ? tabla(['Cliente', 'Correo', 'Tipo', 'Canal de origen', 'Cotizaciones', 'Autoriza seguimiento'], [...m.values()].map((r) => [r.nombre, r.email, TIPOS[r.tipo], CANALES[r.canal], r.n, r.auto ? insignia('Sí', 'i-exito') : insignia('No')]), [4]) : vacio('Todavía no hay clientes registrados.', 'clientes'));
  } };

  // ---------- Inventario (consulta) ----------
  vistas.inventario = { titulo: 'Inventario', fn: async (cont) => {
    cont.append(encabezado('Inventario', 'Existencias por referencia y alertas de punto de reorden.'));
    const r = await api('/api/inventario');
    cont.append(r.length ? tabla(['Código', 'Repuesto', 'Vehículo', 'Existencias', 'Reorden', 'Estado'], r.map((x) => [x.codigo, x.nombre, `${x.marca} ${x.linea} ${x.anio}`, x.existencias, x.punto_reorden, el('span', { class: `insignia ${x.existencias <= 0 ? 'i-error' : x.existencias <= x.punto_reorden ? 'i-alerta' : 'i-exito'}` }, x.existencias <= 0 ? 'Agotado' : x.existencias <= x.punto_reorden ? 'Reordenar' : 'Disponible')]), [3, 4]) : vacio('No hay referencias cargadas.', 'inventario'));
  } };
})();
