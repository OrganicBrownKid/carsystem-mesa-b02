// Ventas: cotizaciones que el cliente aceptó (botón del correo, respuesta al correo o aceptación registrada por un asesor).
// El asesor confirma el pago y despacha. Contrato en docs/api.md, sección «flujo-venta». Todo con CS.el (sin innerHTML).
(() => {
  const P = PANEL; const { el, api, vistas, estado, toast, vacio, encabezado, hace, modal, icono } = P;
  const { cop, fecha, vaciar } = CS;
  const VIA = { enlace: 'Botón del correo', correo: 'Respondió el correo', asesor: 'Registrada por un asesor' };
  const VIA_IC = { enlace: 'externo', correo: 'correo', asesor: 'clientes' };
  const PESTANAS = [['esperando_pago', 'Esperando pago'], ['pagada', 'Por despachar'], ['despachada', 'Despachadas']];
  const VACIO = {
    esperando_pago: 'No hay ventas esperando pago. Cuando un cliente acepte una cotización, aparecerá aquí.',
    pagada: 'No hay pagos por despachar.',
    despachada: 'Aún no hay despachos.',
  };
  const REVISAR_CADA = 2 * 60 * 1000; // al abrir la sección se revisa el buzón, como máximo cada 2 minutos
  const memoria = { pestana: 'esperando_pago', revisado: 0, buzon: null }; // solo en memoria (sin localStorage)

  const haceTxt = (iso) => { const t = hace(iso); return t === '0 min' ? 'hace un momento' : `hace ${t}`; };
  const iniciales = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map((x) => x[0].toUpperCase()).join('');
  const lineasDe = (v) => (Array.isArray(v.lineas) ? v.lineas : []);
  const productos = (v) => {
    const ls = lineasDe(v); if (!ls.length) return [typeof v.lineas === 'number' ? `${v.lineas} referencia${v.lineas === 1 ? '' : 's'}` : 'Sin detalle', ''];
    const nombre = (l) => l.nombre || l.referencia || 'Producto';
    const unidades = ls.reduce((a, l) => a + (Number(l.cantidad) || 0), 0);
    return [ls.length > 1 ? `${nombre(ls[0])} y ${ls.length - 1} más` : nombre(ls[0]), `${ls.length} referencia${ls.length === 1 ? '' : 's'}${unidades ? ` · ${unidades} unidad${unidades === 1 ? '' : 'es'}` : ''}`];
  };
  const error = (caja, e) => vaciar(caja).append(el('div', { class: 'aviso-error', role: 'alert' }, e.message || String(e)));
  const campo = (id, texto, control, ayuda) => el('div', { class: 'campo-caja' }, el('label', { class: 'campo', for: id }, texto), control, ayuda ? el('p', { class: 'ayuda suave' }, ayuda) : null);

  // Pasos de la venta en miniatura: aceptada → pago → despacho.
  const pasos = (v) => el('ol', { class: 'venta-pasos', 'aria-label': 'Avance de la venta' },
    [['Aceptada', v.aceptada_en], ['Pago', v.pago_confirmado_en], ['Despacho', v.despachado_en]].map(([t, iso]) => el('li', { class: iso ? 'hecho' : null }, el('span', { class: 'visually-hidden' }, iso ? `${t}: hecho` : `${t}: pendiente`))));

  // ---------- Modales ----------
  async function metodosPago() {
    try { const r = await api('/api/ventas/metodos-pago'); return Array.isArray(r) ? { metodos: r } : { metodos: r.metodos || [], modo: r.modo }; } catch { return { metodos: [] }; }
  }

  async function confirmarPago(v, alTerminar) {
    const { metodos } = await metodosPago(); const activos = metodos.filter((m) => m.activo !== false && m.activo !== 0);
    const metodo = activos.length
      ? el('select', { id: 'p-metodo', required: true }, el('option', { value: '' }, 'Seleccione el método'), activos.map((m) => el('option', { value: m.nombre }, m.nombre)), el('option', { value: 'Otro' }, 'Otro'))
      : el('input', { id: 'p-metodo', type: 'text', maxlength: '80', required: true, placeholder: 'Ej.: transferencia bancaria' });
    const ref = el('input', { id: 'p-ref', type: 'text', maxlength: '120', autocomplete: 'off', placeholder: 'Número de comprobante o de la transacción' });
    const nota = el('textarea', { id: 'p-nota', rows: '3', maxlength: '300' }); const msg = el('div', { class: 'espacio' });
    const ok = el('button', { type: 'button', class: 'btn' }, icono('check'), 'Confirmar pago'); const can = el('button', { type: 'button', class: 'btn btn-sec' }, 'Cancelar');
    const m = modal(`Confirmar el pago de ${v.codigo}`, el('div', { class: 'venta-modal' },
      el('div', { class: 'venta-resumen' }, el('span', {}, v.cliente || 'Cliente'), el('strong', {}, cop(v.total))),
      campo('p-metodo', 'Método de pago', metodo), campo('p-ref', 'Referencia (opcional)', ref), campo('p-nota', 'Nota interna (opcional)', nota),
      el('p', { class: 'aviso' }, icono('alerta'), el('span', {}, 'Al confirmar, la cotización se cierra como ganada (venta concretada) y el cliente recibe un correo con la confirmación del pago.')), msg), [can, ok]);
    can.addEventListener('click', m.cerrar); metodo.focus();
    ok.addEventListener('click', async () => {
      vaciar(msg);
      if (!metodo.value.trim()) { metodo.classList.add('campo-error'); return error(msg, new Error('Indique con qué método pagó el cliente.')); }
      ok.disabled = true;
      try { await api(`/api/ventas/${v.id}/pago`, { metodo: 'POST', cuerpo: { metodo: metodo.value.trim(), referencia: ref.value.trim(), nota: nota.value.trim() } }); m.cerrar(); toast(`Pago de ${v.codigo} confirmado. Le avisamos al cliente por correo.`); alTerminar(); }
      catch (e) { ok.disabled = false; error(msg, e); }
    });
  }

  function despachar(v, alTerminar) {
    const lista = el('datalist', { id: 'd-transportadoras' }, ['Servientrega', 'Coordinadora', 'Interrapidísimo', 'Envía', 'TCC', 'Mensajero propio'].map((t) => el('option', { value: t })));
    const trans = el('input', { id: 'd-trans', type: 'text', maxlength: '80', list: 'd-transportadoras', required: true, autocomplete: 'off' });
    const guia = el('input', { id: 'd-guia', type: 'text', maxlength: '60', required: true, autocomplete: 'off' });
    const msg = el('div', { class: 'espacio' });
    const ls = lineasDe(v);
    const ok = el('button', { type: 'button', class: 'btn' }, icono('enviar'), 'Despachar'); const can = el('button', { type: 'button', class: 'btn btn-sec' }, 'Cancelar');
    const m = modal(`Despachar ${v.codigo}`, el('div', { class: 'venta-modal' },
      el('div', { class: 'venta-resumen' }, el('span', {}, v.cliente || 'Cliente'), el('strong', {}, cop(v.total))),
      ls.length ? el('ul', { class: 'venta-lineas' }, ls.map((l) => el('li', {}, el('span', {}, l.nombre || l.referencia || 'Producto'), el('span', { class: 'suave' }, `× ${l.cantidad || 1}`)))) : null,
      el('div', { class: 'form-rejilla' }, campo('d-trans', 'Transportadora', trans), campo('d-guia', 'Número de guía', guia)), lista,
      el('p', { class: 'aviso' }, icono('alerta'), el('span', {}, 'El cliente recibe un correo con la transportadora y el número de guía.')), msg), [can, ok]);
    can.addEventListener('click', m.cerrar); trans.focus();
    ok.addEventListener('click', async () => {
      vaciar(msg); trans.classList.toggle('campo-error', !trans.value.trim()); guia.classList.toggle('campo-error', !guia.value.trim());
      if (!trans.value.trim() || !guia.value.trim()) return error(msg, new Error('Escriba la transportadora y el número de guía.'));
      ok.disabled = true;
      try { await api(`/api/ventas/${v.id}/despacho`, { metodo: 'POST', cuerpo: { transportadora: trans.value.trim(), guia: guia.value.trim() } }); m.cerrar(); toast(`${v.codigo} despachada. El cliente recibió la guía por correo.`); alTerminar(); }
      catch (e) { ok.disabled = false; error(msg, e); }
    });
  }

  // Métodos de pago: los recibe el cliente en el correo al aceptar. Gerencia los edita; el asesor los consulta.
  async function editarMetodos(alTerminar) {
    const { metodos } = await metodosPago(); const esGerencia = estado.sesion && estado.sesion.rol === 'gerencia';
    const filas = metodos.map((x) => ({ nombre: x.nombre || '', detalle: x.detalle || '', activo: x.activo !== false && x.activo !== 0 }));
    const caja = el('div', { class: 'metodos' }); const msg = el('div', { class: 'espacio' });
    const intro = el('p', { class: 'suave' }, 'El cliente los recibe en el correo cuando acepta la cotización. Si no hay ninguno activo, el correo le dice que un asesor le enviará los datos de pago.');
    function pinta() {
      vaciar(caja);
      if (!filas.length) caja.append(el('p', { class: 'metodos-vacio' }, esGerencia ? 'Todavía no hay métodos de pago. Agregue los que la empresa recibe, con los datos exactos (banco, tipo y número de cuenta, titular).' : 'Gerencia todavía no ha configurado los métodos de pago.'));
      filas.forEach((f, i) => {
        if (!esGerencia) return caja.append(el('div', { class: `metodo${f.activo ? '' : ' inactivo'}` }, el('strong', {}, f.nombre, f.activo ? null : el('span', { class: 'insignia' }, 'Inactivo')), el('p', {}, f.detalle)));
        const n = el('input', { id: `mp-n-${i}`, type: 'text', maxlength: '60', value: f.nombre, placeholder: 'Ej.: Transferencia a cuenta de ahorros' });
        const d = el('textarea', { id: `mp-d-${i}`, rows: '3', maxlength: '300', placeholder: 'Banco, tipo y número de cuenta, titular y NIT. O el enlace de pago.' }); d.value = f.detalle;
        const a = el('input', { id: `mp-a-${i}`, type: 'checkbox', checked: f.activo });
        const quitar = el('button', { type: 'button', class: 'btn btn-sec icono', 'aria-label': `Quitar el método ${i + 1}` }, icono('cerrar'));
        n.addEventListener('input', () => { f.nombre = n.value; }); d.addEventListener('input', () => { f.detalle = d.value; }); a.addEventListener('change', () => { f.activo = a.checked; });
        quitar.addEventListener('click', () => { filas.splice(i, 1); pinta(); });
        caja.append(el('fieldset', { class: 'metodo' }, el('legend', { class: 'visually-hidden' }, `Método ${i + 1}`),
          el('div', { class: 'metodo-cab' }, campo(`mp-n-${i}`, 'Nombre', n), quitar), campo(`mp-d-${i}`, 'Datos para pagar', d),
          el('div', { class: 'casilla' }, a, el('label', { for: `mp-a-${i}` }, 'Activo (se envía al cliente)'))));
      });
      if (esGerencia) { const mas = el('button', { type: 'button', class: 'btn btn-sec' }, icono('mas'), 'Agregar método'); mas.addEventListener('click', () => { filas.push({ nombre: '', detalle: '', activo: true }); pinta(); const u = caja.querySelector(`#mp-n-${filas.length - 1}`); if (u) u.focus(); }); caja.append(mas); }
    }
    pinta();
    const cerrarB = el('button', { type: 'button', class: 'btn btn-sec' }, esGerencia ? 'Cancelar' : 'Cerrar');
    const guardar = esGerencia ? el('button', { type: 'button', class: 'btn' }, 'Guardar métodos') : null;
    const m = modal('Métodos de pago', el('div', { class: 'venta-modal' }, intro, caja, msg), [cerrarB, guardar].filter(Boolean));
    m.dlg.classList.add('modal-ancho'); cerrarB.addEventListener('click', m.cerrar);
    if (guardar) guardar.addEventListener('click', async () => {
      vaciar(msg); const limpias = filas.map((f) => ({ nombre: f.nombre.trim(), detalle: f.detalle.trim(), activo: f.activo }));
      if (limpias.some((f) => !f.nombre || !f.detalle)) return error(msg, new Error('Cada método necesita nombre y datos para pagar.'));
      guardar.disabled = true;
      try { await api('/api/ventas/metodos-pago', { metodo: 'PUT', cuerpo: limpias }); m.cerrar(); toast('Métodos de pago guardados'); if (alTerminar) alTerminar(); }
      catch (e) { guardar.disabled = false; error(msg, e); }
    });
  }

  // Aceptación registrada por el asesor (el cliente aceptó por teléfono, WhatsApp o en persona). Se usa desde el detalle de la cotización.
  function registrarAceptacion(c, alTerminar) {
    const nota = el('textarea', { id: 'a-nota', rows: '3', maxlength: '300', placeholder: 'Ej.: Aceptó por teléfono el 5 de diciembre; habló con Laura.' }); const msg = el('div', { class: 'espacio' });
    const ok = el('button', { type: 'button', class: 'btn' }, icono('check'), 'Registrar aceptación'); const can = el('button', { type: 'button', class: 'btn btn-sec' }, 'Cancelar');
    const m = modal(`Registrar la aceptación de ${c.codigo}`, el('div', { class: 'venta-modal' },
      el('p', {}, 'Úselo cuando el cliente aceptó por teléfono, WhatsApp o en persona. Si respondió el correo o usó el botón, la aceptación se registra sola.'),
      campo('a-nota', '¿Cómo aceptó el cliente? (obligatorio)', nota),
      el('p', { class: 'aviso' }, icono('alerta'), el('span', {}, 'El cliente recibe un correo con los métodos de pago y la venta queda «Esperando pago».')), msg), [can, ok]);
    can.addEventListener('click', m.cerrar); nota.focus();
    ok.addEventListener('click', async () => {
      vaciar(msg); if (nota.value.trim().length < 3) { nota.classList.add('campo-error'); return error(msg, new Error('Cuente brevemente cómo aceptó el cliente.')); }
      ok.disabled = true;
      try { await api(`/api/ventas/${c.id}/aceptar`, { metodo: 'POST', cuerpo: { nota: nota.value.trim() } }); m.cerrar(); toast(`Aceptación de ${c.codigo} registrada. El cliente recibió los métodos de pago.`); alTerminar(); }
      catch (e) { ok.disabled = false; error(msg, e); }
    });
  }

  // Resultado del análisis de una respuesta de correo (el mismo del lector de Gmail).
  const RESULTADO = {
    aceptada: 'el cliente aceptó. Le enviamos los métodos de pago.', ya_aceptada: 'ya estaba aceptada; no se repite el correo.',
    rechazo: 'el cliente dijo que no acepta. No se registró nada.', sin_acepto: 'la respuesta no dice «acepto». No se registró nada.',
    sin_codigo: 'no se encontró el código de la cotización.', codigo_desconocido: 'ese código no existe.',
    remitente_distinto: 'el correo no viene de la dirección del cliente.', no_aceptable: 'la cotización no se puede aceptar (pendiente, cerrada o vencida).',
    autenticacion_fallida: 'el correo no pasó la verificación del remitente.', repetido: 'ese mensaje ya se había procesado.',
  };
  // Simulación (solo con MAIL_MODE=log): hace de cuenta que el cliente respondió el correo, para probar la lectura del buzón.
  function simularRespuesta(alTerminar) {
    const cands = (estado.cotizaciones || []).filter((c) => c.estado === 'respondida_auto' || c.estado === 'respondida_asesor');
    const cod = cands.length
      ? el('select', { id: 's-cod' }, cands.map((c) => el('option', { value: c.codigo }, `${c.codigo} · ${c.nombre}`)))
      : el('input', { id: 's-cod', type: 'text', maxlength: '20', placeholder: 'Código de la cotización' });
    const txt = el('textarea', { id: 's-txt', rows: '4', maxlength: '500' }); txt.value = 'ACEPTO\n\nGracias, quedo atento a los datos para pagar.';
    const msg = el('div', { class: 'espacio' });
    const ok = el('button', { type: 'button', class: 'btn' }, icono('enviar'), 'Simular respuesta'); const can = el('button', { type: 'button', class: 'btn btn-sec' }, 'Cancelar');
    const m = modal('Simular la respuesta del cliente', el('div', { class: 'venta-modal' },
      el('p', {}, 'Modo de prueba: los correos no salen ni se leen de Gmail. Esto procesa un texto como si el cliente hubiera respondido el correo de la cotización, con las mismas reglas del buzón (debe decir «acepto» y no «no acepto»).'),
      campo('s-cod', 'Cotización', cod), campo('s-txt', 'Texto de la respuesta', txt), msg), [can, ok]);
    can.addEventListener('click', m.cerrar);
    ok.addEventListener('click', async () => {
      vaciar(msg); ok.disabled = true;
      try {
        const r = await api('/api/ventas/simular-respuesta', { metodo: 'POST', cuerpo: { codigo: cod.value.trim(), texto: txt.value } });
        m.cerrar(); toast(`${r.codigo || cod.value}: ${RESULTADO[r.resultado] || 'respuesta procesada.'}`); alTerminar();
      } catch (e) { ok.disabled = false; error(msg, e); }
    });
  }

  // ---------- Vista ----------
  vistas.ventas = { titulo: 'Ventas', fn: async (cont) => {
    // Revisión del buzón al abrir (Vercel gratuito solo permite un cron diario).
    const revisar = async (forzar) => {
      if (!forzar && Date.now() - memoria.revisado < REVISAR_CADA) return memoria.buzon;
      try { memoria.buzon = { ...(await api('/api/ventas/revisar-buzon', { metodo: 'POST' })), en: new Date().toISOString() }; } catch (e) { memoria.buzon = { error: e.message, en: new Date().toISOString() }; }
      memoria.revisado = Date.now(); return memoria.buzon;
    };
    await revisar(false);
    let lista; try { lista = await api('/api/ventas?estado=todas'); } catch (e) { if (e.estado === 404) { cont.append(encabezado('Ventas', 'Cotizaciones aceptadas por el cliente.'), vacio('El servidor todavía no tiene el flujo de ventas.', 'ventas')); return; } throw e; }
    const q = { texto: '' };

    const bRevisar = el('button', { type: 'button', class: 'btn btn-sec' }, icono('correo'), 'Revisar correo');
    const bMetodos = el('button', { type: 'button', class: 'btn btn-sec' }, icono('precios'), 'Métodos de pago');
    bRevisar.addEventListener('click', async () => { bRevisar.disabled = true; const b = await revisar(true); bRevisar.disabled = false; if (b && b.aceptadas) P.recargar(); else { pintaBuzon(); toast(b && !b.error ? 'Correo revisado' : 'No se pudo revisar el correo'); } });
    bMetodos.addEventListener('click', () => editarMetodos(() => P.recargar()));
    cont.append(encabezado('Ventas', 'Cotizaciones que el cliente aceptó: confirme el pago y despache.', el('div', { class: 'acciones-cab' }, bRevisar, bMetodos)));

    // Estado del buzón: cuándo se revisó y qué encontró; en modo de prueba, la simulación.
    const buzon = el('div', { class: 'ventas-buzon' }); cont.append(buzon);
    function pintaBuzon() {
      const b = memoria.buzon || {}; vaciar(buzon);
      if (b.modo === 'log') {
        const sim = el('button', { type: 'button', class: 'btn btn-sec' }, icono('enviar'), 'Simular respuesta del cliente');
        sim.addEventListener('click', () => simularRespuesta(() => { memoria.revisado = 0; P.recargar(); }));
        return buzon.append(el('p', { class: 'aviso' }, icono('alerta'), el('span', {}, el('strong', {}, 'Modo de prueba. '), 'Los correos se guardan en el registro y no se lee Gmail; la aceptación por el botón del correo sí funciona.'), sim));
      }
      if (b.error) return buzon.append(el('p', { class: 'aviso aviso-alerta' }, icono('alerta'), el('span', {}, `No se pudo revisar el correo: ${b.error}`)));
      if (b.imap === false) return buzon.append(el('p', { class: 'aviso aviso-alerta' }, icono('alerta'), el('span', {}, 'El servidor no tiene acceso al buzón de Gmail (IMAP), así que las respuestas por correo no se leen. El botón del correo sí funciona.')));
      if (b.en) buzon.append(el('p', { class: 'ventas-revisado suave', role: 'status' }, icono('correo'),
        `Correo revisado ${haceTxt(b.en)}${b.revisados ? `: ${b.revisados} respuesta${b.revisados === 1 ? '' : 's'} nueva${b.revisados === 1 ? '' : 's'}` : ': sin respuestas nuevas'}${b.aceptadas ? `, ${b.aceptadas} aceptación${b.aceptadas === 1 ? '' : 'es'}` : ''}.`));
    }
    pintaBuzon();

    // Indicadores.
    const de = (e) => lista.filter((v) => v.estado === e); const suma = (xs) => xs.reduce((a, v) => a + (Number(v.total) || 0), 0);
    const kpi = (t, v, sub, ic) => el('div', { class: 'kpi' }, el('div', { class: 'kpi-cab' }, el('span', { class: 'ref' }, t), el('span', { class: 'kpi-ic' }, icono(ic))), el('div', { class: 'valor' }, v), el('div', { class: 'ref' }, sub));
    const esp = de('esperando_pago'); const pag = de('pagada'); const des = de('despachada');
    const n = (x, s, p) => `${x} ${x === 1 ? s : p}`;
    cont.append(el('div', { class: 'cuadricula c4 seccion-corta ventas-kpis' },
      kpi('Por cobrar', cop(suma(esp)), n(esp.length, 'venta esperando pago', 'ventas esperando pago'), 'reloj'),
      kpi('Por despachar', String(pag.length), pag.length ? `${cop(suma(pag))} ya pagados` : 'Sin pagos pendientes de despacho', 'inventario'),
      kpi('Despachadas', String(des.length), des.length ? `Última ${haceTxt(des.map((v) => v.despachado_en).sort().pop())}` : 'Aún no hay despachos', 'enviar'),
      kpi('Vendido', cop(suma(pag) + suma(des)), 'Pagos confirmados', 'precios')));

    // Pestañas, búsqueda y lista.
    const tabs = el('div', { class: 'segmentado ventas-tabs', role: 'tablist', 'aria-label': 'Etapa de la venta' });
    const buscar = el('input', { type: 'search', id: 'v-buscar', placeholder: 'Buscar por código o cliente', 'aria-label': 'Buscar ventas' });
    buscar.addEventListener('input', () => { q.texto = buscar.value.trim().toLowerCase(); pinta(); });
    const cuerpo = el('div', { class: 'ventas-lista', id: 'ventas-lista', role: 'tabpanel' });
    cont.append(el('div', { class: 'ventas-barra' }, tabs, el('div', { class: 'crece' }, buscar)), cuerpo);

    const fila = (v) => {
      const [prod, prodSub] = productos(v);
      let est; let accion;
      if (v.estado === 'esperando_pago') {
        const dias = (Date.now() - new Date(v.aceptada_en).getTime()) / 864e5;
        est = el('div', { class: `v-est${dias >= 3 ? ' espera' : ''}` }, pasos(v), el('span', { class: 't' }, 'Esperando el pago'), el('span', { class: 'sub' }, `Aceptó ${haceTxt(v.aceptada_en)}`));
        accion = el('button', { type: 'button', class: 'btn' }, icono('check'), 'Confirmar pago'); accion.addEventListener('click', () => confirmarPago(v, () => P.recargar()));
      } else if (v.estado === 'pagada') {
        est = el('div', { class: 'v-est' }, pasos(v), el('span', { class: 't' }, `Pagó con ${v.pago_metodo || '—'}`), el('span', { class: 'sub' }, `${v.pago_referencia ? `Ref. ${v.pago_referencia} · ` : ''}${haceTxt(v.pago_confirmado_en)}`));
        accion = el('button', { type: 'button', class: 'btn' }, icono('enviar'), 'Despachar'); accion.addEventListener('click', () => despachar(v, () => P.recargar()));
      } else {
        est = el('div', { class: 'v-est' }, pasos(v), el('span', { class: 't' }, v.transportadora || 'Despachada'), el('span', { class: 'sub' }, `${v.guia ? `Guía ${v.guia} · ` : ''}${fecha(v.despachado_en)}`));
        accion = null;
      }
      return el('article', { class: 'venta-item', 'data-id': v.id }, el('div', { class: 'venta-fila' },
        el('div', { class: 'v-cli' }, el('span', { class: 'avatar-cli', 'aria-hidden': 'true' }, iniciales(v.cliente)),
          el('span', { class: 'v-cli-txt' }, el('strong', {}, v.cliente || 'Cliente'), el('a', { class: 'codigo', href: `#/cotizaciones/${v.cotizacion_id}` }, v.codigo))),
        el('div', { class: 'v-prod' }, el('strong', {}, prod), el('span', { class: 'sub' }, prodSub)),
        el('div', { class: 'v-monto' }, el('strong', {}, cop(v.total)), el('span', { class: 'sub' }, 'Total de la cotización')),
        el('div', { class: 'v-via' }, el('span', { class: 'canal-ic', 'aria-hidden': 'true' }, icono(VIA_IC[v.aceptada_via] || 'check')),
          el('span', { class: 'v-via-txt' }, el('span', {}, VIA[v.aceptada_via] || 'Aceptada'), el('span', { class: 'sub', title: fecha(v.aceptada_en) }, fecha(v.aceptada_en)))),
        est,
        el('div', { class: 'v-acc' }, accion, el('a', { class: 'btn btn-sec icono', href: `#/cotizaciones/${v.cotizacion_id}`, 'aria-label': `Ver la cotización ${v.codigo}`, title: 'Ver la cotización' }, icono('cotizaciones')))));
    };

    function pinta() {
      vaciar(tabs).append(...PESTANAS.map(([id, t]) => {
        const b = el('button', { type: 'button', class: 'segmento', role: 'tab', id: `vt-${id}`, 'aria-selected': String(memoria.pestana === id), 'aria-controls': 'ventas-lista' }, `${t} (${de(id).length})`);
        b.addEventListener('click', () => { memoria.pestana = id; pinta(); }); return b;
      }));
      cuerpo.setAttribute('aria-labelledby', `vt-${memoria.pestana}`);
      const xs = de(memoria.pestana).filter((v) => !q.texto || [v.codigo, v.cliente].some((x) => String(x || '').toLowerCase().includes(q.texto)))
        .sort((a, b) => String(memoria.pestana === 'despachada' ? b.despachado_en : a.aceptada_en).localeCompare(String(memoria.pestana === 'despachada' ? a.despachado_en : b.aceptada_en)));
      vaciar(cuerpo).append(...(xs.length ? xs.map(fila) : [vacio(q.texto ? 'Ninguna venta coincide con la búsqueda.' : VACIO[memoria.pestana], 'ventas')]));
    }
    pinta();
  } };

  // Para el detalle de la cotización (operacion.js): la venta de una cotización y la aceptación manual.
  P.ventas = {
    deCotizacion: async (id) => { try { return (await api('/api/ventas?estado=todas')).find((v) => v.cotizacion_id === id) || null; } catch { return null; } },
    registrarAceptacion, VIA,
  };
})();
