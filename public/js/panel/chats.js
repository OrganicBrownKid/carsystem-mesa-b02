// Sección "Chats" (asesor y gerencia): bandeja de mensajería con la lista de conversaciones a la izquierda y la conversación abierta a la derecha.
// Consulta corta cada 8 s solo mientras la sección está abierta. Sin archivos ni adjuntos (decisión del equipo); todo el texto entra con textContent.
(() => {
  const P = PANEL; const { el, api, vistas, estado, toast, vacio, encabezado, icono } = P;
  const { cop, vaciar } = CS;
  const PERIODO = 8000;

  // ---- utilidades de presentación ----
  const iniciales = (n) => String(n || '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('') || '?';
  const tono = (n) => { let h = 0; for (const ch of String(n || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return `av-${h % 4}`; }; // color estable por cliente
  const avatar = (nombre, clase = '') => el('span', { class: `chat-av ${tono(nombre)} ${clase}`.trim(), 'aria-hidden': 'true' }, nombre ? iniciales(nombre) : 'IA');
  const dia = (iso) => new Date(iso).toDateString();
  const hora = (iso) => new Date(iso).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
  const cuando = (iso) => { // hoy: hora; ayer: «Ayer»; antes: fecha corta
    if (!iso) return ''; const d = new Date(iso); const hoy = new Date(); const ayer = new Date(Date.now() - 864e5);
    return d.toDateString() === hoy.toDateString() ? hora(iso) : d.toDateString() === ayer.toDateString() ? 'Ayer' : d.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
  };
  const separador = (iso) => { const t = cuando(iso); return el('div', { class: 'chat-dia', role: 'separator' }, el('span', {}, /\d:\d/.test(t) ? 'Hoy' : t)); };
  const resumenLineas = (d) => (d.lineas.length > 1 ? `${d.lineas.length} referencias` : d.lineas.length ? `${d.lineas[0].cantidad} × ${d.lineas[0].nombre}` : null);

  vistas.chats = { titulo: 'Chats', fn: async (cont, ctx) => {
    let pestana = 'abiertas'; let sel = ctx.parametro ? Number(ctx.parametro) : null; let timer = null; let ultimo = 0; let actual = null; let ultimaFirma = '';
    let busca = ''; let lista = []; let log = null; let ultimoDia = ''; let clienteActual = null;

    // Estructura: columna izquierda (título, búsqueda, pestañas y lista) y panel de conversación a la derecha.
    const app = el('div', { class: 'chats-app' });
    const bt = {};
    const tabs = el('div', { class: 'segmentado', role: 'tablist', 'aria-label': 'Estado de las conversaciones' });
    for (const [k, t] of [['abiertas', 'Abiertas'], ['cerradas', 'Cerradas']]) {
      bt[k] = el('button', { type: 'button', class: 'segmento', role: 'tab', 'aria-selected': String(k === pestana) }, t);
      bt[k].addEventListener('click', () => { if (pestana === k) return; pestana = k; sel = null; actual = null; ultimaFirma = ''; for (const x in bt) bt[x].setAttribute('aria-selected', String(x === k)); cargar(); });
      tabs.append(bt[k]);
    }
    const q = el('input', { type: 'search', placeholder: 'Buscar chats', 'aria-label': 'Buscar chats por cliente, código o mensaje', maxlength: '60' });
    q.addEventListener('input', () => { busca = q.value.trim().toLowerCase(); pintarLista(); });
    const colL = el('div', { class: 'lista chats-lista', 'aria-label': 'Conversaciones' });
    const colD = el('section', { class: 'chat-panel', 'aria-label': 'Conversación' });
    app.append(el('div', { class: 'chats-col' }, encabezado('Chats', 'Conversaciones con clientes sobre su cotización.'), el('div', { class: 'chats-barra' }, q, tabs), colL), colD);
    cont.append(app);

    const viva = () => cont.isConnected && estado.ruta === 'chats';
    async function cargar() {
      let xs; try { xs = await api(`/api/chats?estado=${pestana}`); } catch (e) { return P.falla(cont, e); }
      const firma = `${pestana}|${sel}|${xs.map((x) => `${x.id}:${x.ultimo_mensaje_en}:${x.sin_responder}`).join(',')}`;
      if (firma === ultimaFirma && actual === sel) return refrescar(); // sin cambios: no se redibuja (conserva el foco y lo escrito)
      ultimaFirma = firma; lista = xs;
      bt[pestana].textContent = `${pestana === 'abiertas' ? 'Abiertas' : 'Cerradas'} (${xs.length})`;
      if (!xs.length) { pintarLista(); actual = null; app.classList.remove('ver-chat'); vaciar(colD).append(vacio(pestana === 'abiertas' ? 'No hay conversaciones abiertas. Cuando un cliente escriba, aparecerá aquí.' : 'No hay conversaciones cerradas.', 'chats')); return; }
      if (!sel || !xs.some((x) => x.id === sel)) sel = xs[0].id;
      pintarLista();
      if (actual !== sel) await abrir(sel); else await refrescar();
    }

    function pintarLista() {
      vaciar(colL);
      const xs = lista.filter((x) => !busca || `${x.cliente || ''} ${x.codigo || ''} ${x.ultimo_texto || ''}`.toLowerCase().includes(busca));
      if (!lista.length) return colL.append(vacio(pestana === 'abiertas' ? 'Sin conversaciones abiertas.' : 'Sin conversaciones cerradas.', 'chats'));
      if (!xs.length) return colL.append(el('p', { class: 'suave chats-nada' }, 'Ningún chat coincide con la búsqueda.'));
      for (const x of xs) {
        const nombre = x.cliente || (x.origen === 'asistente' ? 'Cliente del asistente' : 'Cliente sin cotización');
        const previa = x.ultimo_texto ? `${x.ultimo_autor === 'asesor' ? 'Usted: ' : ''}${x.ultimo_texto}` : x.origen === 'asistente' ? 'Viene del asistente de IA con un resumen' : 'Sin mensajes todavía';
        const b = el('button', { type: 'button', class: `fila-lista chat-fila${x.sin_responder ? ' pendiente' : ''}`, 'aria-pressed': String(x.id === sel) },
          avatar(x.cliente),
          el('span', { class: 'chat-fila-cuerpo' },
            el('span', { class: 'chat-fila-cab' }, el('strong', {}, nombre), el('span', { class: 'hace' }, cuando(x.ultimo_mensaje_en))),
            el('span', { class: 'chat-fila-previa' }, el('span', { class: 'previa' }, previa), x.sin_responder ? el('span', { class: 'no-leido' }, el('span', { class: 'visually-hidden' }, 'Sin responder')) : null),
            el('span', { class: 'chat-fila-pie' }, el('span', { class: 'codigo' }, x.codigo || 'Asistente'),
              x.destacada ? el('span', { class: 'insignia i-alerta' }, 'Desde el asistente') : null)));
        b.addEventListener('click', () => { app.classList.add('ver-chat'); if (x.id === sel && actual === sel) return; sel = x.id; actual = null; ultimaFirma = ''; history.replaceState(null, '', `#/chats/${x.id}`); cargar(); });
        colL.append(b);
      }
    }

    // Burbuja de mensaje: cliente a la izquierda con su avatar, asesor a la derecha, avisos del sistema al centro.
    const pintarMsg = (m, cliente) => {
      if (m.id <= ultimo) return; ultimo = m.id;
      const cerca = log.scrollHeight - log.scrollTop - log.clientHeight < 120;
      if (dia(m.creado_en) !== ultimoDia) { ultimoDia = dia(m.creado_en); log.append(separador(m.creado_en)); }
      if (m.autor === 'sistema') { // avisos cortos al centro; el resumen del asistente (varias líneas) como nota
        const [t1, ...resto] = m.texto.split('\n');
        log.append(resto.length ? el('div', { class: 'chat-msg chat-sistema chat-resumen' }, el('b', {}, t1.replace(/:$/, '')), resto.join('\n')) : el('div', { class: 'chat-msg chat-sistema' }, el('span', {}, m.texto)));
      }
      else {
        const quien = m.autor === 'asesor' ? `${m.usuario || 'Asesor'} · ${hora(m.creado_en)}` : hora(m.creado_en);
        const burbuja = el('div', { class: `chat-msg chat-${m.autor}` }, el('span', { class: 'chat-texto' }, m.texto), el('span', { class: 'chat-quien' }, quien));
        log.append(m.autor === 'cliente' ? el('div', { class: 'chat-linea' }, avatar(cliente, 'chat-av-sm'), burbuja) : burbuja);
      }
      if (cerca || m.autor === 'asesor') log.scrollTop = log.scrollHeight;
    };

    async function abrir(id) {
      let d; try { d = await api(`/api/chats/${id}`); } catch (e) { return P.falla(colD, e); }
      actual = id; ultimo = 0; ultimoDia = ''; clienteActual = d.cliente;
      const abierta = d.estado === 'abierta'; const ultimoCliente = [...d.mensajes].reverse().find((m) => m.autor !== 'sistema');
      const pendiente = abierta && ultimoCliente && ultimoCliente.autor === 'cliente';
      const estadoTxt = !abierta ? 'Cerrada' : pendiente ? 'Abierta · esperando su respuesta' : d.atendida_por ? `Abierta · atendida por ${d.atendida_por}` : 'Abierta';
      log = el('div', { class: 'chat-log', role: 'log', 'aria-live': 'polite', 'aria-label': 'Mensajes de la conversación', tabindex: '0' });

      // Cabecera: cliente, estado, detalles de la cotización y acciones.
      const volver = el('button', { type: 'button', class: 'btn btn-fantasma icono chat-volver', 'aria-label': 'Volver a la lista de chats' }, icono('atras'));
      volver.addEventListener('click', () => { app.classList.remove('ver-chat'); });
      const msg = el('div', { 'aria-live': 'polite' });
      const acciones = el('div', { class: 'chat-acciones' });
      if (d.codigo) { // el detalle no trae el id de la cotización: se busca por código (abiertas en memoria; si no, entre las cerradas)
        const ver = el('button', { type: 'button', class: 'btn btn-sec' }, icono('doc'), 'Ver cotización');
        ver.addEventListener('click', async () => {
          let c = (estado.cotizaciones || []).find((x) => x.codigo === d.codigo);
          if (!c) { try { c = (await api('/api/cotizaciones?estado=cerrada')).find((x) => x.codigo === d.codigo); } catch { /* sin conexión: se avisa abajo */ } }
          if (c) location.hash = `#/cotizaciones/${c.id}`; else toast('No se encontró la cotización.');
        });
        acciones.append(ver);
      }
      if (abierta) {
        const cerrar = el('button', { type: 'button', class: 'btn btn-sec chat-cerrar' }, icono('cerrar'), 'Cerrar conversación');
        cerrar.addEventListener('click', async () => {
          cerrar.disabled = true;
          try { await api(`/api/chats/${id}/cerrar`, { metodo: 'POST' }); toast('Conversación cerrada'); P.recargar(); }
          catch (e) { cerrar.disabled = false; msg.append(el('div', { class: 'aviso-error', role: 'alert' }, e.message)); }
        });
        acciones.append(cerrar);
      }
      const detalles = [d.codigo ? `Cotización ${d.codigo}` : null, resumenLineas(d), d.total == null ? null : `Total ${cop(d.total)}`].filter(Boolean);
      const cab = el('header', { class: 'chat-cab' }, volver, avatar(d.cliente, 'chat-av-lg'),
        el('div', { class: 'chat-quien-es' },
          el('h2', {}, el('span', {}, d.cliente || 'Chat desde el asistente de IA'), d.codigo ? el('span', { class: 'chat-codigo' }, d.codigo) : null),
          el('p', { class: `chat-estado${pendiente ? ' pendiente' : abierta ? ' abierta' : ''}` }, estadoTxt)),
        acciones,
        detalles.length ? el('div', { class: 'chat-detalles' }, el('span', { class: 'suave' }, 'Detalles:'), detalles.map((t) => el('span', { class: 'chip-dato' }, t)))
          : el('p', { class: 'suave chat-sin-cot' }, 'Sin cotización todavía: revise el resumen del primer mensaje.'));

      // Redactor: Enter envía, Mayús + Enter agrega una línea. Sin adjuntos.
      let pie;
      if (abierta) {
        const area = el('textarea', { id: 'chat-resp', rows: '1', maxlength: '1000', placeholder: 'Escriba su respuesta al cliente', 'aria-label': 'Respuesta al cliente' });
        const enviar = el('button', { type: 'submit', class: 'btn' }, icono('enviar'), 'Enviar');
        const crecer = () => { area.style.height = 'auto'; area.style.height = `${Math.min(area.scrollHeight + 2, 160)}px`; }; // CSSOM, permitido por la CSP
        area.addEventListener('input', crecer);
        area.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); form.requestSubmit(); } });
        const form = el('form', { class: 'chat-redactar', novalidate: true, onsubmit: async (ev) => {
          ev.preventDefault(); vaciar(msg); const t = area.value.trim(); if (!t) return area.focus();
          enviar.disabled = true;
          try { await api(`/api/chats/${id}/mensajes`, { metodo: 'POST', cuerpo: { mensaje: t } }); area.value = ''; crecer(); await refrescar(); }
          catch (e) { msg.append(el('div', { class: 'aviso-error', role: 'alert' }, e.message)); }
          enviar.disabled = false; area.focus();
        } }, el('div', { class: 'chat-caja' }, area, enviar), el('p', { class: 'chat-ayuda' }, 'Enter para enviar · Mayús + Enter para una línea nueva.'));
        pie = el('div', { class: 'chat-pie' }, msg, form);
      } else pie = el('div', { class: 'chat-pie chat-cerrada' }, msg, el('p', { class: 'suave' }, 'Conversación cerrada. Si el cliente escribe de nuevo, se abre una conversación nueva.'));

      vaciar(colD).append(cab, log, pie);
      d.mensajes.forEach((m) => pintarMsg(m, d.cliente));
      if (!d.mensajes.length) log.append(el('p', { class: 'suave chats-nada' }, 'Todavía no hay mensajes en esta conversación.'));
      log.scrollTop = log.scrollHeight;
    }
    async function refrescar() {
      if (!actual || !log) return;
      try { const r = await api(`/api/chats/${actual}/mensajes?despues=${ultimo}`); r.mensajes.forEach((m) => pintarMsg(m, clienteActual)); } catch { /* se reintenta en el siguiente ciclo */ }
    }
    // Consulta corta: lista y conversación abierta, solo si la sección sigue visible y la pestaña del navegador está activa.
    const tic = async () => {
      if (!viva()) return; // salió de la sección: el ciclo termina
      if (document.visibilityState === 'visible') await cargar();
      timer = setTimeout(tic, PERIODO);
    };
    if (sel) app.classList.add('ver-chat');
    await cargar();
    timer = setTimeout(tic, PERIODO);
  } };
})();
