// Chat con el asesor, ligado a una cotizacion. Consulta por polling corto (6 s) solo mientras el chat esta visible.
// El "pase" de la conversacion (firmado por el servidor) vive solo en sessionStorage de esta pestaña. Todo con nodos de texto.
(() => {
  const { el, vaciar, mensaje } = CS;
  const PERIODO = 6000; const PERIODO_LENTO = 20000;
  const guardarPase = (codigo, pase) => { try { sessionStorage.setItem(`cs_chat_${codigo}`, pase); } catch { /* sin almacenamiento */ } };
  const leerPase = (codigo) => { try { return sessionStorage.getItem(`cs_chat_${codigo}`) || ''; } catch { return ''; } };

  async function llamar(ruta, { metodo = 'GET', cuerpo, pase } = {}) {
    const r = await fetch(ruta, { method: metodo, credentials: 'same-origin',
      headers: { ...(cuerpo ? { 'Content-Type': 'application/json' } : {}), ...(pase ? { 'X-Chat-Pase': pase } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error || `Error ${r.status}`); e.estado = r.status; throw e; }
    return j;
  }

  // opts: { codigo?, email?, activo?: () => boolean }
  function montar(cont, opts = {}) {
    vaciar(cont);
    const activo = opts.activo || (() => true);
    const estado = { codigo: opts.codigo || null, id: null, pase: '', ultimo: 0, cerrada: false, timer: null, periodo: PERIODO };

    const log = el('div', { class: 'cw-log', role: 'log', 'aria-live': 'polite', 'aria-relevant': 'additions', 'aria-label': 'Conversación con el asesor' });
    const msg = el('div', { 'aria-live': 'polite' });
    const entrada = el('input', { type: 'text', id: `ca-q-${Math.random().toString(36).slice(2, 7)}`, maxlength: '1000', autocomplete: 'off', placeholder: 'Escriba su mensaje', required: true });
    const enviar = el('button', { type: 'submit', class: 'btn' }, 'Enviar');
    const form = el('form', { class: 'cw-form', novalidate: true, onsubmit: async (ev) => {
      ev.preventDefault(); vaciar(msg);
      const t = entrada.value.trim(); if (!t || estado.cerrada) return;
      enviar.disabled = true;
      try { await llamar(`/api/conversaciones/${estado.id}/mensajes`, { metodo: 'POST', cuerpo: { mensaje: t }, pase: estado.pase }); entrada.value = ''; await consultar(); }
      catch (e) { msg.append(mensaje('error', e.message)); if (e.estado === 409) { estado.cerrada = true; pintarEstado(); } }
      enviar.disabled = false; entrada.focus();
    } }, el('label', { class: 'visually-hidden', for: entrada.id }, 'Mensaje para el asesor'), entrada, enviar);
    const nuevo = el('button', { type: 'button', class: 'btn btn-sec oculto', onclick: () => iniciar() }, 'Abrir una conversación nueva');
    const pintarEstado = () => {
      form.classList.toggle('oculto', estado.cerrada); nuevo.classList.toggle('oculto', !estado.cerrada);
      if (estado.cerrada) detener();
    };

    const agregar = (m) => {
      if (m.id <= estado.ultimo) return; estado.ultimo = m.id;
      const quien = { cliente: 'Usted', asesor: 'Asesor', sistema: '' }[m.autor];
      log.append(el('div', { class: `cw-msg cw-m-${m.autor}` }, quien ? el('span', { class: 'cw-quien' }, `${quien} · ${CS.fecha(m.creado_en)}`) : null, el('span', {}, m.texto)));
      log.scrollTop = log.scrollHeight;
    };
    async function consultar() {
      if (!estado.id) return;
      try {
        const r = await llamar(`/api/conversaciones/${estado.id}/mensajes?despues=${estado.ultimo}`, { pase: estado.pase });
        r.mensajes.forEach(agregar); estado.periodo = PERIODO;
        if (r.estado === 'cerrada' && !estado.cerrada) { estado.cerrada = true; pintarEstado(); }
      } catch (e) { estado.periodo = e.estado === 429 ? PERIODO_LENTO : PERIODO; }
    }
    function programar() {
      detener();
      const tic = async () => {
        if (!cont.isConnected) return detener(); // el contenedor ya no existe
        if (document.visibilityState === 'visible' && activo()) await consultar();
        estado.timer = setTimeout(tic, estado.periodo);
      };
      estado.timer = setTimeout(tic, estado.periodo);
    }
    function detener() { clearTimeout(estado.timer); estado.timer = null; }

    async function iniciar(email) {
      vaciar(msg);
      try {
        const r = await llamar('/api/conversaciones', { metodo: 'POST', cuerpo: { codigo: estado.codigo, email: email || opts.email || undefined }, pase: leerPase(estado.codigo) });
        estado.id = r.id; estado.pase = r.pase; estado.cerrada = r.estado === 'cerrada'; estado.ultimo = 0; guardarPase(estado.codigo, r.pase);
        vaciar(log); r.mensajes.forEach(agregar);
        vaciar(cont).append(el('p', { class: 'ayuda-texto' }, `Cotización ${estado.codigo}. Un asesor le responde aquí; no cierre esta ventana si espera una respuesta.`), log, msg, form, nuevo);
        pintarEstado(); programar();
      } catch (e) {
        if (e.estado === 403) return pedirCorreo(e.message);
        vaciar(cont).append(mensaje('error', e.message));
      }
    }
    function pedirCorreo(aviso) {
      const correo = el('input', { type: 'email', id: `ca-e-${Math.random().toString(36).slice(2, 7)}`, autocomplete: 'email', required: true });
      vaciar(cont).append(el('form', { novalidate: true, onsubmit: (ev) => { ev.preventDefault(); if (correo.validity.valid && correo.value) iniciar(correo.value.trim()); else { correo.focus(); } } },
        el('p', {}, aviso || 'Para abrir el chat confirme el correo con el que pidió la cotización.'),
        el('label', { class: 'campo', for: correo.id }, 'Correo electrónico'), correo, el('p', {}, el('button', { class: 'btn', type: 'submit' }, 'Abrir chat'))));
    }
    function pedirCodigo() {
      const cod = el('input', { type: 'text', id: `ca-c-${Math.random().toString(36).slice(2, 7)}`, maxlength: '20', autocomplete: 'off', required: true });
      vaciar(cont).append(el('form', { novalidate: true, onsubmit: (ev) => { ev.preventDefault(); const c = cod.value.trim().toUpperCase(); if (c.length < 3) return cod.focus(); estado.codigo = c; if (leerPase(c)) iniciar(); else pedirCorreo(); } },
        el('p', {}, 'Para hablar con un asesor necesitamos el código de su cotización (lo recibió al enviarla y en su correo).'),
        el('label', { class: 'campo', for: cod.id }, 'Código de la cotización'), cod,
        el('p', {}, el('button', { class: 'btn', type: 'submit' }, 'Continuar'), ' ', el('a', { class: 'btn btn-sec', href: '/tienda/mi-cotizacion.html' }, 'Ver mi lista'))));
    }
    if (!estado.codigo) pedirCodigo(); else if (leerPase(estado.codigo) || opts.email) iniciar(); else pedirCorreo();
    return { detener };
  }
  window.ChatAsesor = { montar };
})();
