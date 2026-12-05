(() => {
  const { el, api, cop, fecha, vaciar, mensaje, TIPOS } = CS;
  const $ = (id) => document.getElementById(id);
  let sesion = null; let actual = 'bandeja'; let timer = null; let motivos = [];
  const URG = { alta: 'b-malo', media: 'b-aviso', baja: 'b-ok' };
  const ESTADOS = { pendiente_asesor: 'Pendiente', respondida_auto: 'Respondida (auto)', respondida_asesor: 'Respondida (asesor)', cerrada: 'Cerrada' };
  const etiqueta = (s) => String(s).replaceAll('_', ' ');

  const VISTAS = [
    { id: 'bandeja', nombre: 'Bandeja del asesor', fn: bandeja },
    { id: 'abiertas', nombre: 'Cotizaciones abiertas', fn: abiertas },
    { id: 'tablero', nombre: 'Tablero', fn: tableroVista },
    { id: 'inventario', nombre: 'Inventario y precios', fn: inventario },
    { id: 'campanas', nombre: 'Campañas', fn: campanas, soloGerencia: true },
    { id: 'auditoria', nombre: 'Auditoría', fn: auditoria, soloGerencia: true },
  ];

  const errorEn = (cont, e) => { if (e.estado === 401) return mostrarLogin(); cont.prepend(mensaje('error', e.message)); };
  const accion = async (btn, cont, fn) => {
    btn.disabled = true;
    try { await fn(); } catch (e) { errorEn(cont, e); } finally { btn.disabled = false; }
  };

  // ---------- sesion ----------
  function mostrarLogin() {
    sesion = null; clearInterval(timer);
    $('login').classList.remove('oculto'); $('panel').classList.add('oculto'); $('salir').classList.add('oculto'); $('quien').textContent = '';
  }
  function mostrarPanel() {
    $('login').classList.add('oculto'); $('panel').classList.remove('oculto'); $('salir').classList.remove('oculto');
    $('quien').textContent = `${sesion.nombre} · ${sesion.rol}`;
    const tabs = vaciar($('tabs'));
    for (const v of VISTAS.filter((x) => !x.soloGerencia || sesion.rol === 'gerencia')) {
      tabs.append(el('button', { type: 'button', 'data-vista': v.id, onclick: () => ir(v.id) }, v.nombre));
    }
    ir(actual);
  }
  async function ir(id) {
    const v = VISTAS.find((x) => x.id === id && (!x.soloGerencia || sesion.rol === 'gerencia')) || VISTAS[0];
    actual = v.id; clearInterval(timer);
    for (const b of $('tabs').children) {
      if (b.dataset.vista === v.id) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    }
    const cont = vaciar($('vista'));
    try { await v.fn(cont); } catch (e) { errorEn(cont, e); }
  }

  $('form-login').addEventListener('submit', async (ev) => {
    ev.preventDefault(); const out = vaciar($('login-msg'));
    try {
      sesion = await api('/api/auth/login', { metodo: 'POST', cuerpo: { usuario: $('usuario').value, clave: $('clave').value } });
      $('clave').value = ''; motivos = await api('/api/motivos'); mostrarPanel();
    } catch (e) { out.append(mensaje('error', e.message)); }
  });
  $('salir').addEventListener('click', async () => { await api('/api/auth/logout', { metodo: 'POST' }).catch(() => {}); mostrarLogin(); });

  // ---------- bandeja ----------
  async function bandeja(cont) {
    cont.append(el('h2', {}, 'Bandeja del asesor'), el('p', { class: 'suave' }, 'Cotizaciones sin existencias. Gemini sugiere urgencia y borrador; tú revisas y confirmas antes de enviar.'));
    const lista = await api('/api/cotizaciones?estado=pendiente_asesor');
    if (!lista.length) return cont.append(mensaje('exito', 'No hay cotizaciones pendientes. ¡Todo al día!'));
    for (const c of lista) {
      const area = el('textarea', { 'aria-label': `Respuesta para ${c.codigo}`, maxlength: '1500' });
      area.value = (c.borrador || '').replaceAll('{{nombre}}', c.nombre);
      const caja = el('article', { class: 'card' },
        el('div', { class: 'fila sp' }, el('h3', {}, `${c.codigo} · ${c.referencia}`), el('span', { class: `badge ${URG[c.urgencia] || 'b-neutro'}` }, `Urgencia ${c.urgencia || 'sin clasificar'}`)),
        el('p', { class: 'suave' }, `${c.nombre} (${c.email}) · ${TIPOS[c.tipo_cliente]} · canal ${c.canal}${c.campana ? ' · campaña ' + c.campana : ''} · ${c.cantidad} un. · existencias ${c.existencias} · ${fecha(c.creada_en)}`),
        c.notas && el('p', {}, el('strong', {}, 'Nota del cliente: '), c.notas),
        el('p', { class: 'pequeno suave' }, `Borrador generado por: ${c.ia_fuente || 'n/d'}. El precio lo agrega el sistema desde la tabla de precios.`),
        area);
      const btn = el('button', { class: 'acento', type: 'button' }, 'Confirmar y enviar al cliente');
      btn.addEventListener('click', () => accion(btn, caja, async () => { await api(`/api/cotizaciones/${c.id}/responder`, { metodo: 'POST', cuerpo: { mensaje: area.value } }); ir('bandeja'); }));
      caja.append(btn); cont.append(caja);
    }
  }

  // ---------- abiertas / cierre ----------
  async function abiertas(cont) {
    cont.append(el('h2', {}, 'Cotizaciones abiertas'), el('p', { class: 'suave' }, 'Cierra con motivo. Una venta ganada descuenta las existencias. El seguimiento solo aplica si el cliente lo autorizó (máx. 2).'));
    const lista = (await api('/api/cotizaciones?estado=abiertas')).filter((c) => c.estado !== 'pendiente_asesor');
    if (!lista.length) return cont.append(mensaje('aviso', 'No hay cotizaciones respondidas abiertas.'));
    for (const c of lista) {
      const motivo = el('select', { 'aria-label': `Motivo de cierre de ${c.codigo}` }, motivos.map((m) => el('option', { value: m }, etiqueta(m))));
      const caja = el('article', { class: 'card' },
        el('div', { class: 'fila sp' }, el('h3', {}, `${c.codigo} · ${c.referencia}`), el('span', { class: 'badge b-neutro' }, ESTADOS[c.estado])),
        el('p', { class: 'suave' }, `${c.nombre} · ${TIPOS[c.tipo_cliente]} · ${c.cantidad} un. · total ${cop(c.total)} · vigente hasta ${fecha(c.vigencia_hasta)} · seguimientos enviados ${c.seguimientos}/2`));
      const puedeSeg = c.acepta_seguimiento && !c.baja && c.seguimientos < 2;
      const bSeg = el('button', { class: 'sec', type: 'button', disabled: !puedeSeg, title: puedeSeg ? '' : 'Sin autorización, con baja o ya se enviaron 2' }, 'Enviar seguimiento');
      bSeg.addEventListener('click', () => accion(bSeg, caja, async () => { await api(`/api/cotizaciones/${c.id}/seguimiento`, { metodo: 'POST' }); ir('abiertas'); }));
      const cerrar = (resultado, clase, texto) => {
        const b = el('button', { class: clase, type: 'button' }, texto);
        b.addEventListener('click', () => accion(b, caja, async () => { await api(`/api/cotizaciones/${c.id}/cerrar`, { metodo: 'POST', cuerpo: { resultado, motivo: motivo.value } }); ir('abiertas'); }));
        return b;
      };
      caja.append(el('div', { class: 'fila' }, el('label', { class: 'visually-hidden' }, 'Motivo'), motivo, cerrar('ganada', 'acento', 'Cerrar: venta ganada'), cerrar('perdida', 'malo', 'Cerrar: perdida'), bSeg));
      cont.append(caja);
    }
  }

  // ---------- tablero ----------
  async function tableroVista(cont) {
    const cuerpo = el('div'); const hora = el('span', { class: 'suave pequeno' });
    const auto = el('input', { type: 'checkbox', id: 'auto' });
    cont.append(el('div', { class: 'fila sp' }, el('h2', {}, 'Tablero de indicadores'),
      el('div', { class: 'fila' }, hora, el('label', { class: 'chk', for: 'auto' }, auto, 'Actualizar cada 15 s'), el('button', { type: 'button', class: 'sec', onclick: () => cargar() }, 'Actualizar ahora'))), cuerpo);
    async function cargar() {
      try {
        const t = await api('/api/tablero'); vaciar(cuerpo); hora.textContent = `Actualizado ${new Date(t.generado_en).toLocaleTimeString('es-CO')}`;
        const grid = el('div', { class: 'grid g3' });
        for (const i of t.indicadores) {
          const estado = i.cumple == null ? el('span', { class: 'badge b-neutro' }, 'Sin dato / sin meta') : i.cumple ? el('span', { class: 'badge b-ok' }, 'Cumple la meta') : el('span', { class: 'badge b-aviso' }, 'Por debajo de la meta');
          grid.append(el('div', { class: 'card kpi' }, el('h3', {}, i.nombre), el('div', { class: 'valor' }, i.valor == null ? '—' : `${i.valor} ${i.unidad}`),
            el('div', { class: 'meta' }, `Línea base: ${i.linea_base == null ? 'n/d' : i.linea_base + ' ' + i.unidad} · Meta: ${i.meta == null ? 'n/d' : i.meta + ' ' + i.unidad}`), el('p', {}, estado), i.nota && el('p', { class: 'pequeno suave' }, i.nota)));
        }
        cuerpo.append(grid,
          el('p', {}, `Cotizaciones: ${t.totales.cotizaciones} · pendientes: ${t.totales.pendientes} · cerradas: ${t.totales.cerradas}`),
          tabla('Conversión por segmento', ['Segmento', 'Cotizaciones', 'Cerradas', 'Ganadas', 'Conversión %'], t.por_segmento.map((s) => [TIPOS[s.segmento], s.cotizaciones, s.cerradas, s.ganadas, s.conversion ?? '—'])),
          tabla('ROAS por campaña', ['Campaña', 'Costo', 'Cotizaciones', 'Ventas', 'Ingresos', 'ROAS'], t.por_campana.map((c) => [c.campana, cop(c.costo), c.cotizaciones, c.ventas, cop(c.ingresos), c.roas ?? '—'])),
          tabla(`Recordatorio A/B${t.ab.ganadora ? ' · gana la versión ' + t.ab.ganadora : ''}`, ['Versión', 'Enviados', 'Ganadas', 'Conversión %'], t.ab.versiones.map((v) => [v.version, v.enviados, v.ganadas, v.conversion ?? '—'])),
          tabla(`Inventario: ${t.inventario.unidades_sistema} unidades en ${t.inventario.referencias} referencias. En o bajo punto de reorden:`, ['Código', 'Repuesto', 'Existencias', 'Reorden'], t.inventario.bajo_reorden.map((r) => [r.codigo, `${r.nombre} (${r.marca} ${r.linea} ${r.anio})`, r.existencias, r.punto_reorden])));
      } catch (e) { errorEn(cuerpo, e); }
    }
    auto.addEventListener('change', () => { clearInterval(timer); if (auto.checked) timer = setInterval(cargar, 15000); });
    await cargar();
  }

  function tabla(titulo, cab, filas) {
    return el('div', {}, el('h3', {}, titulo), el('div', { class: 'tabla-scroll' }, el('table', {},
      el('thead', {}, el('tr', {}, cab.map((c) => el('th', { scope: 'col' }, c)))),
      el('tbody', {}, filas.length ? filas.map((f) => el('tr', {}, f.map((x) => el('td', {}, x)))) : el('tr', {}, el('td', { colspan: cab.length }, 'Sin datos aún'))))));
  }

  // ---------- inventario / precios ----------
  async function inventario(cont) {
    const esG = sesion.rol === 'gerencia';
    cont.append(el('h2', {}, 'Inventario y precios'));
    if (!esG) cont.append(el('p', { class: 'aviso' }, 'Solo gerencia puede cambiar precios y existencias.'));
    const refs = await api('/api/inventario');
    const filas = refs.map((r) => {
      if (!esG) return el('tr', {}, [r.codigo, r.nombre, `${r.marca} ${r.linea} ${r.anio}`, cop(r.precio), r.existencias, r.punto_reorden].map((x) => el('td', {}, x)));
      const precio = el('input', { type: 'number', min: '1', value: r.precio, 'aria-label': `Precio de ${r.codigo}` });
      const stock = el('input', { type: 'number', min: '0', value: r.existencias, 'aria-label': `Existencias de ${r.codigo}` });
      const bp = el('button', { type: 'button', class: 'sec' }, 'Guardar precio'); const bs = el('button', { type: 'button', class: 'sec' }, 'Ajustar existencias');
      const fila = el('tr', {}, [el('td', {}, r.codigo), el('td', {}, r.nombre), el('td', {}, `${r.marca} ${r.linea} ${r.anio}`), el('td', {}, precio, bp), el('td', {}, stock, bs), el('td', {}, r.punto_reorden)]);
      bp.addEventListener('click', () => accion(bp, cont, async () => { await api(`/api/referencias/${r.id}/precio`, { metodo: 'PUT', cuerpo: { precio: Number(precio.value) } }); ir('inventario'); }));
      bs.addEventListener('click', () => accion(bs, cont, async () => { await api(`/api/referencias/${r.id}/existencias`, { metodo: 'PUT', cuerpo: { existencias: Number(stock.value), motivo: 'ajuste manual por conteo físico' } }); ir('inventario'); }));
      return fila;
    });
    cont.append(el('div', { class: 'tabla-scroll' }, el('table', {}, el('thead', {}, el('tr', {}, ['Código', 'Repuesto', 'Vehículo', 'Precio', 'Existencias', 'Reorden'].map((c) => el('th', { scope: 'col' }, c)))), el('tbody', {}, filas))));
  }

  // ---------- campanas (gerencia) ----------
  async function campanas(cont) {
    cont.append(el('h2', {}, 'Campañas de marketing'), el('p', { class: 'suave' }, 'Enlace de atribución: el sitio de clientes con ?c=CODIGO (por ejemplo /?c=WA-CMP01).'));
    const cs = await api('/api/campanas');
    const fila = (c) => {
      const cod = el('input', { type: 'text', value: c.codigo, maxlength: '30', 'aria-label': 'Código', disabled: !!c.codigo });
      const nom = el('input', { type: 'text', value: c.nombre, maxlength: '80', 'aria-label': 'Nombre' });
      const cos = el('input', { type: 'number', min: '0', value: c.costo, 'aria-label': 'Costo' });
      const b = el('button', { type: 'button', class: 'sec' }, 'Guardar');
      b.addEventListener('click', () => accion(b, cont, async () => { await api(`/api/campanas/${encodeURIComponent(cod.value)}`, { metodo: 'PUT', cuerpo: { nombre: nom.value, costo: Number(cos.value) } }); ir('campanas'); }));
      return el('tr', {}, el('td', {}, cod), el('td', {}, nom), el('td', {}, cos), el('td', {}, b));
    };
    cont.append(el('div', { class: 'tabla-scroll' }, el('table', {}, el('thead', {}, el('tr', {}, ['Código', 'Nombre', 'Costo', ''].map((c) => el('th', { scope: 'col' }, c)))),
      el('tbody', {}, cs.map(fila), fila({ codigo: '', nombre: '', costo: 0 })))));
  }

  // ---------- auditoria (gerencia) ----------
  async function auditoria(cont) {
    const filas = await api('/api/auditoria');
    const b = el('button', { type: 'button', class: 'sec' }, 'Crear respaldo de la base');
    b.addEventListener('click', () => accion(b, cont, async () => { const r = await api('/api/admin/respaldo', { metodo: 'POST' }); cont.prepend(mensaje('exito', `Respaldo creado: ${r.archivo}`)); }));
    cont.append(el('div', { class: 'fila sp' }, el('h2', {}, 'Auditoría (últimos 200 cambios)'), b),
      tabla('', ['Fecha', 'Usuario', 'Acción', 'Entidad', 'Detalle'], filas.map((f) => [fecha(f.fecha), f.usuario, f.accion, `${f.entidad} ${f.entidad_id ?? ''}`, f.detalle || ''])));
  }

  // ---------- arranque ----------
  (async () => {
    try { sesion = await api('/api/auth/me'); motivos = await api('/api/motivos'); mostrarPanel(); } catch { mostrarLogin(); }
  })();
})();
