// Sección "Chats" (asesor y gerencia): conversaciones con clientes ligadas a su cotización. Consulta corta cada 8 s solo mientras la sección está abierta.
(() => {
  const P = PANEL; const { el, api, vistas, estado, toast, vacio, encabezado } = P;
  const { cop, fecha, vaciar } = CS;
  const PERIODO = 8000;

  vistas.chats = { titulo: 'Chats', fn: async (cont, ctx) => {
    let pestana = 'abiertas'; let sel = ctx.parametro ? Number(ctx.parametro) : null; let timer = null; let ultimo = 0; let actual = null; let ultimaFirma = '';
    cont.append(encabezado('Chats', 'Conversaciones con clientes sobre su cotización. Responda desde aquí; el cliente las ve en su ventana de chat.'));
    const tabs = el('div', { class: 'pestanas', role: 'tablist', 'aria-label': 'Estado de las conversaciones' });
    const colL = el('div', { class: 'lista', 'aria-label': 'Conversaciones' }); const colD = el('div', { 'aria-live': 'off' });
    const bt = {};
    for (const [k, t] of [['abiertas', 'Abiertas'], ['cerradas', 'Cerradas']]) {
      bt[k] = el('button', { type: 'button', class: 'pestana', role: 'tab', 'aria-selected': String(k === pestana) }, t);
      bt[k].addEventListener('click', () => { pestana = k; sel = null; actual = null; ultimaFirma = ''; for (const x in bt) bt[x].setAttribute('aria-selected', String(x === k)); cargar(); });
      tabs.append(bt[k]);
    }
    cont.append(tabs, el('div', { class: 'dos' }, colL, colD));

    const viva = () => cont.isConnected && estado.ruta === 'chats';
    async function cargar() {
      let xs; try { xs = await api(`/api/chats?estado=${pestana}`); } catch (e) { return P.falla(cont, e); }
      const firma = `${pestana}|${sel}|${xs.map((x) => `${x.id}:${x.ultimo_mensaje_en}:${x.sin_responder}`).join(',')}`;
      if (firma === ultimaFirma && actual === sel) return refrescar(); // sin cambios: no se redibuja (conserva el foco)
      ultimaFirma = firma;
      vaciar(colL);
      if (!xs.length) { colL.append(vacio(pestana === 'abiertas' ? 'No hay conversaciones abiertas.' : 'No hay conversaciones cerradas.', 'chats')); vaciar(colD); actual = null; return; }
      if (!sel || !xs.some((x) => x.id === sel)) sel = xs[0].id;
      for (const x of xs) {
        const b = el('button', { type: 'button', class: 'fila-lista', 'aria-pressed': String(x.id === sel) },
          el('strong', {}, x.codigo || 'Asistente'), ' · ', x.cliente || 'Cliente sin cotización', x.destacada ? el('span', { class: 'insignia i-alerta' }, 'Desde el asistente') : null, x.sin_responder ? el('span', { class: 'insignia i-alerta' }, 'Sin responder') : null,
          el('span', { class: 'sub' }, `${fecha(x.ultimo_mensaje_en)} · ${String(x.ultimo_texto || '').slice(0, 60)}`));
        b.addEventListener('click', () => { if (x.id === sel && actual === sel) return; sel = x.id; actual = null; ultimaFirma = ''; cargar(); });
        colL.append(b);
      }
      if (actual !== sel) await abrir(sel); else await refrescar();
    }

    let log = null;
    const pintarMsg = (m) => {
      if (m.id <= ultimo) return; ultimo = m.id;
      const q = { cliente: 'Cliente', asesor: m.usuario ? `Asesor (${m.usuario})` : 'Asesor', sistema: '' }[m.autor];
      log.append(el('div', { class: `chat-msg chat-${m.autor}` }, q ? el('span', { class: 'chat-quien' }, `${q} · ${fecha(m.creado_en)}`) : null, el('span', {}, m.texto)));
      log.scrollTop = log.scrollHeight;
    };
    async function abrir(id) {
      let d; try { d = await api(`/api/chats/${id}`); } catch (e) { return P.falla(colD, e); }
      actual = id; ultimo = 0;
      log = el('div', { class: 'chat-log', role: 'log', 'aria-live': 'polite', 'aria-label': 'Mensajes de la conversación' });
      const msg = el('div', { 'aria-live': 'polite' });
      const area = el('textarea', { id: 'chat-resp', rows: '3', maxlength: '1000', 'aria-label': 'Respuesta al cliente' });
      const enviar = el('button', { type: 'submit', class: 'btn' }, 'Enviar respuesta');
      const cerrar = el('button', { type: 'button', class: 'btn btn-sec' }, 'Cerrar conversación');
      const form = el('form', { novalidate: true, onsubmit: async (ev) => {
        ev.preventDefault(); vaciar(msg); const t = area.value.trim(); if (!t) return area.focus();
        enviar.disabled = true;
        try { await api(`/api/chats/${id}/mensajes`, { metodo: 'POST', cuerpo: { mensaje: t } }); area.value = ''; await refrescar(); }
        catch (e) { msg.append(el('div', { class: 'aviso-error', role: 'alert' }, e.message)); }
        enviar.disabled = false; area.focus();
      } }, area, msg, el('div', { class: 'acciones' }, enviar, cerrar));
      cerrar.addEventListener('click', async () => {
        cerrar.disabled = true;
        try { await api(`/api/chats/${id}/cerrar`, { metodo: 'POST' }); toast('Conversación cerrada'); P.recargar(); }
        catch (e) { cerrar.disabled = false; msg.append(el('div', { class: 'aviso-error', role: 'alert' }, e.message)); }
      });
      const abierta = d.estado === 'abierta';
      vaciar(colD).append(el('div', { class: 'tarjeta tarjeta-grande' },
        el('h2', {}, d.codigo ? `${d.codigo} · ${d.cliente}` : 'Chat desde el asistente de IA'),
        el('dl', { class: 'datos' }, el('dt', {}, 'Cotización'), el('dd', {}, d.lineas.length ? d.lineas.map((l) => `${l.cantidad} x ${l.nombre}`).join(' · ') : 'Sin cotización todavía (revise el resumen del primer mensaje)'), el('dt', {}, 'Total'), el('dd', {}, d.total == null ? '—' : cop(d.total)),
          el('dt', {}, 'Primera respuesta'), el('dd', {}, d.primera_respuesta_en ? fecha(d.primera_respuesta_en) : 'Pendiente')),
        log, abierta ? form : el('p', { class: 'suave' }, 'Conversación cerrada.')));
      d.mensajes.forEach(pintarMsg);
    }
    async function refrescar() {
      if (!actual || !log) return;
      try { const r = await api(`/api/chats/${actual}/mensajes?despues=${ultimo}`); r.mensajes.forEach(pintarMsg); } catch { /* se reintenta en el siguiente ciclo */ }
    }
    // Consulta corta: lista y conversación abierta, solo si la sección sigue visible y la pestaña está activa.
    const tic = async () => {
      if (!viva()) return; // salió de la sección: el ciclo termina
      if (document.visibilityState === 'visible') await cargar();
      timer = setTimeout(tic, PERIODO);
    };
    await cargar();
    timer = setTimeout(tic, PERIODO);
  } };
})();
