// Vistas de gerencia. La API valida el rol; ocultar el menú es solo comodidad.
(() => {
  const P = PANEL; const { el, api, vistas, toast, vacio, tabla, encabezado, modal } = P;
  const { cop, fecha, vaciar, TIPOS } = CS;
  const aviso = (cont, e) => cont.prepend(el('div', { class: 'aviso-error', role: 'alert' }, e.message));
  const pendiente = (id, titulo, sub, frase) => { vistas[id] = { titulo, gerencia: true, fn: async (c) => { c.append(encabezado(titulo, sub), vacio(frase)); } }; };

  // ---------- Tablero ----------
  vistas.tablero = { titulo: 'Tablero', gerencia: true, fn: async (cont) => {
    const t = await api('/api/tablero');
    const bi = el('button', { type: 'button', class: 'btn btn-sec' }, 'Abrir en Power BI');
    bi.addEventListener('click', () => { const m = modal('Power BI', el('p', {}, 'Conecte Power BI a la ruta de solo lectura GET /api/reporte enviando la cabecera X-Report-Token. El token lo define la variable REPORT_TOKEN del servidor.'), [el('button', { class: 'btn', type: 'button', onclick: () => m.cerrar() }, 'Entendido')]); });
    cont.append(encabezado('Tablero', `Actualizado ${new Date(t.generado_en).toLocaleTimeString('es-CO')}`, bi));
    const g = el('div', { class: 'cuadricula seccion' });
    for (const i of t.indicadores) {
      const ins = i.cumple == null ? el('span', { class: 'insignia' }, 'Sin meta') : i.cumple ? el('span', { class: 'insignia i-exito' }, 'En meta') : el('span', { class: 'insignia i-alerta' }, 'Bajo meta');
      const u = (n) => (n == null ? 'n/d' : `${n} ${i.unidad}`);
      g.append(el('div', { class: 'kpi' }, el('div', { class: 'kpi-cab' }, el('span', { class: 'ref' }, i.nombre), ins), el('div', { class: 'valor' }, i.valor == null ? '—' : `${i.valor} ${i.unidad}`), el('div', { class: 'ref' }, `Base ${u(i.linea_base)} · Meta ${u(i.meta)}`)));
    }
    // Embudo: cotizaciones → cerradas → ganadas (suma de los segmentos). Una sola serie y un solo color; el detalle queda en la tabla de abajo.
    const tot = t.por_segmento.reduce((a, x) => ({ cot: a.cot + x.cotizaciones, cer: a.cer + x.cerradas, gan: a.gan + x.ganadas }), { cot: 0, cer: 0, gan: 0 });
    const etapa = (nombre, n) => {
      const pct = tot.cot ? Math.round((n / tot.cot) * 100) : 0; const barra = el('span', { class: 'embudo-barra' });
      barra.style.setProperty('--ancho', `${tot.cot ? (n / tot.cot) * 100 : 0}%`); // CSSOM: permitido por la CSP (sin atributo style)
      return el('li', { class: 'embudo-fila', title: `${nombre}: ${n} (${pct} % de las cotizaciones)` }, el('span', { class: 'embudo-nombre' }, nombre), el('span', { class: 'embudo-pista' }, barra, el('span', { class: 'embudo-valor' }, n)));
    };
    cont.append(g, el('h2', { class: 'seccion' }, 'Embudo de cotizaciones'), el('div', { class: 'tarjeta' }, el('ul', { class: 'embudo', 'aria-label': 'Embudo de cotizaciones' }, etapa('Cotizaciones', tot.cot), etapa('Cerradas', tot.cer), etapa('Ganadas', tot.gan))),
      el('h2', { class: 'seccion' }, 'Conversión por segmento'), tabla(['Segmento', 'Cotizaciones', 'Cerradas', 'Ganadas', 'Conversión %'], t.por_segmento.map((s) => [TIPOS[s.segmento], s.cotizaciones, s.cerradas, s.ganadas, s.conversion ?? '—']), [1, 2, 3, 4]),
      el('h2', { class: 'seccion' }, 'ROAS por campaña'), tabla(['Campaña', 'Costo', 'Cotizaciones', 'Ventas', 'Ingresos', 'ROAS'], t.por_campana.map((c) => [c.campana, cop(c.costo), c.cotizaciones, c.ventas, cop(c.ingresos), c.roas ?? '—']), [1, 2, 3, 4, 5]));
  } };

  // ---------- Precios y reglas ----------
  vistas.precios = { titulo: 'Precios y reglas', gerencia: true, fn: async (cont) => {
    cont.append(encabezado('Precios y reglas', 'Cada cambio de precio queda en la auditoría.'));
    const refs = await api('/api/inventario'); const msg = el('div'); cont.append(msg);
    const filas = refs.map((r) => {
      const inp = el('input', { type: 'number', min: '1', value: r.precio, class: 'campo-num', 'aria-label': `Precio de ${r.codigo}` });
      const b = el('button', { type: 'button', class: 'btn btn-sec' }, 'Guardar');
      b.addEventListener('click', () => {
        const nuevo = Number(inp.value); if (!(nuevo > 0)) { inp.classList.add('campo-error'); return; } inp.classList.remove('campo-error');
        const ok = el('button', { type: 'button', class: 'btn' }, 'Confirmar cambio'); const no = el('button', { type: 'button', class: 'btn btn-sec' }, 'Cancelar');
        const m = modal(`Cambiar precio de ${r.codigo}`, el('div', {}, el('div', { class: 'antes-despues' }, el('span', {}), el('strong', {}, 'Antes'), el('strong', {}, 'Después'), el('span', { class: 'suave' }, 'Precio'), cop(r.precio), cop(nuevo)), el('p', { class: 'suave' }, 'El cambio queda registrado en la auditoría.')), [no, ok]);
        no.addEventListener('click', m.cerrar);
        ok.addEventListener('click', async () => { ok.disabled = true; try { await api(`/api/referencias/${r.id}/precio`, { metodo: 'PUT', cuerpo: { precio: nuevo } }); m.cerrar(); toast('Precio actualizado'); P.recargar(); } catch (e) { ok.disabled = false; inp.classList.add('campo-error'); m.cerrar(); vaciar(msg).append(el('div', { class: 'aviso-error', role: 'alert' }, e.message)); } });
      });
      return [r.codigo, r.nombre, `${r.marca} ${r.linea} ${r.anio}`, inp, b];
    });
    cont.append(tabla(['Código', 'Repuesto', 'Vehículo', 'Precio', ''], filas),
      el('h2', { class: 'seccion' }, 'Reglas por tipo de cliente y segmento'), vacio('Las reglas, el margen mínimo y la oferta de inauguración aparecerán aquí cuando el servicio de precios esté disponible.'));
  } };

  // ---------- Inventario (ajustes) ----------
  vistas.ajustes = { titulo: 'Inventario (ajustes)', gerencia: true, fn: async (cont) => {
    cont.append(encabezado('Inventario (ajustes)', 'Registre un conteo físico con su motivo.'));
    const refs = await api('/api/inventario'); const msg = el('div'); cont.append(msg);
    const filas = refs.map((r) => {
      const inp = el('input', { type: 'number', min: '0', value: r.existencias, class: 'campo-num', 'aria-label': `Existencias de ${r.codigo}` });
      const mot = el('input', { type: 'text', value: 'Conteo físico', maxlength: '200', 'aria-label': `Motivo del ajuste de ${r.codigo}` });
      const b = el('button', { type: 'button', class: 'btn btn-sec' }, 'Ajustar');
      b.addEventListener('click', async () => { b.disabled = true; try { await api(`/api/referencias/${r.id}/existencias`, { metodo: 'PUT', cuerpo: { existencias: Number(inp.value), motivo: mot.value } }); toast('Existencias ajustadas'); P.recargar(); } catch (e) { b.disabled = false; vaciar(msg).append(el('div', { class: 'aviso-error', role: 'alert' }, e.message)); } });
      return [r.codigo, r.nombre, r.existencias, r.punto_reorden, inp, mot, b];
    });
    cont.append(tabla(['Código', 'Repuesto', 'Registrado', 'Reorden', 'Conteo físico', 'Motivo', ''], filas, [2, 3]));
  } };

  // ---------- Campañas ----------
  vistas.campanas = { titulo: 'Campañas', gerencia: true, fn: async (cont) => {
    cont.append(encabezado('Campañas', 'Enlace de atribución: el sitio de clientes con ?c=CODIGO.'));
    const [cs, t] = await Promise.all([api('/api/campanas'), api('/api/tablero')]); const msg = el('div'); cont.append(msg);
    const roas = new Map(t.por_campana.map((c) => [c.campana, c]));
    const fila = (c) => {
      const cod = el('input', { type: 'text', value: c.codigo, maxlength: '30', 'aria-label': 'Código', disabled: !!c.codigo }); const nom = el('input', { type: 'text', value: c.nombre, maxlength: '80', 'aria-label': 'Nombre' }); const cos = el('input', { type: 'number', min: '0', value: c.costo, class: 'campo-num', 'aria-label': 'Costo' });
      const b = el('button', { type: 'button', class: 'btn btn-sec' }, 'Guardar');
      b.addEventListener('click', async () => { b.disabled = true; try { await api(`/api/campanas/${encodeURIComponent(cod.value)}`, { metodo: 'PUT', cuerpo: { nombre: nom.value, costo: Number(cos.value) } }); toast('Campaña guardada'); P.recargar(); } catch (e) { b.disabled = false; vaciar(msg).append(el('div', { class: 'aviso-error', role: 'alert' }, e.message)); } });
      const r = roas.get(c.codigo);
      return [cod, nom, cos, r ? (r.roas ?? '—') : '—', b];
    };
    cont.append(tabla(['Código', 'Nombre', 'Costo', 'ROAS', ''], [...cs.map(fila), fila({ codigo: '', nombre: '', costo: 0 })], [3]));
  } };

  pendiente('cartera', 'Cartera RFM', 'Clientes por segmento de recencia, frecuencia y valor.', 'La cartera RFM aparecerá aquí cuando el servicio de seguimiento esté disponible.');
  pendiente('contenidos', 'Contenidos e IA', 'Base de conocimiento, instrucciones de la IA y versiones del recordatorio.', 'Los contenidos y las instrucciones de la IA aparecerán aquí cuando el servicio de contenidos esté disponible.');

  // ---------- Administración (respaldo y auditoría) ----------
  vistas.admin = { titulo: 'Administración', gerencia: true, fn: async (cont) => {
    const bk = el('button', { type: 'button', class: 'btn btn-sec' }, 'Crear respaldo de la base');
    bk.addEventListener('click', async () => { bk.disabled = true; try { const r = await api('/api/admin/respaldo', { metodo: 'POST' }); toast(`Respaldo creado: ${r.archivo}`); } catch (e) { aviso(cont, e); } bk.disabled = false; });
    cont.append(encabezado('Administración', 'Auditoría y respaldo.', bk));
    const filas = await api('/api/auditoria'); const f = { u: '', d: '' };
    const usuarios = [...new Set(filas.map((x) => x.usuario))];
    const su = el('select', { 'aria-label': 'Usuario' }, el('option', { value: '' }, 'Todos los usuarios'), usuarios.map((u) => el('option', { value: u }, u)));
    const di = el('input', { type: 'text', placeholder: 'Fecha (AAAA-MM-DD)', 'aria-label': 'Fecha', maxlength: '10' });
    const cuerpo = el('div');
    const pinta = () => { const r = filas.filter((x) => (!f.u || x.usuario === f.u) && (!f.d || String(x.fecha).startsWith(f.d))); vaciar(cuerpo).append(tabla(['Fecha', 'Usuario', 'Acción', 'Registro', 'Antes y después'], r.map((x) => [fecha(x.fecha), x.usuario, x.accion, `${x.entidad} ${x.entidad_id ?? ''}`, x.detalle || '']))); };
    su.addEventListener('change', () => { f.u = su.value; pinta(); }); di.addEventListener('input', () => { f.d = di.value.trim(); pinta(); });
    cont.append(el('h2', { class: 'seccion' }, 'Auditoría'), el('div', { class: 'barra' }, su, di), cuerpo, el('h2', { class: 'seccion' }, 'Usuarios y configuración'), vacio('La gestión de usuarios y la configuración aparecerán aquí cuando el servicio de administración esté disponible.'));
    pinta();
  } };
})();
