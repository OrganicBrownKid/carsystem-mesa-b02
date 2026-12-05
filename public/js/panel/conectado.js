// Pantallas de gerencia conectadas a sus endpoints reales (docs/api.md). Se carga después de gerencia.js y reemplaza o completa sus vistas.
// Sin innerHTML ni estilos en línea; la API valida el rol, ocultar el menú es solo comodidad.
(() => {
  const P = PANEL; const { el, api, vistas, toast, vacio, tabla, encabezado, modal } = P;
  const { cop, fecha, vaciar, TIPOS } = CS;
  const err = (e) => el('div', { class: 'aviso-error', role: 'alert' }, e.message);
  const conMsg = (fn) => async (msg) => { vaciar(msg); try { await fn(); } catch (e) { msg.append(err(e)); } };
  // Campo con su etiqueta; dentro de .form-rejilla los textos largos ocupan toda la fila.
  const campo = (id, et, ctl) => el('div', { class: `campo-caja${ctl.tagName === 'TEXTAREA' ? ' completo' : ''}` }, el('label', { class: 'campo', for: id }, et), ctl);
  const rejilla = (...xs) => el('div', { class: 'form-rejilla' }, ...xs);
  const json = (v) => (v == null ? '' : el('code', { class: 'json' }, JSON.stringify(v)));
  const SEG = { campeon: 'Campeón', leal: 'Leal', nuevo: 'Nuevo', en_riesgo: 'En riesgo', dormido: 'Dormido', ocasional: 'Ocasional' };
  const extender = (id, fn) => { const o = vistas[id].fn; vistas[id].fn = async (c, x) => { await o(c, x); try { await fn(c, x); } catch (e) { c.append(err(e)); } }; };

  // ---------- Cartera RFM ----------
  vistas.cartera = { titulo: 'Cartera RFM', gerencia: true, fn: async (cont) => {
    cont.append(encabezado('Cartera RFM', 'Clientes por recencia, frecuencia y valor (compras ganadas).'));
    const r = await api('/api/rfm');
    if (!r.clientes.length) return cont.append(vacio('Aún no hay ventas ganadas para segmentar.', 'cartera'));
    cont.append(el('div', { class: 'cuadricula seccion' }, r.segmentos.map((s) => el('div', { class: 'kpi' }, el('div', { class: 'ref' }, SEG[s.segmento] || s.segmento), el('div', { class: 'valor' }, s.clientes), el('div', { class: 'ref' }, cop(s.valor)), el('div', { class: 'ref' }, s.regla)))),
      el('h2', { class: 'seccion' }, 'Clientes'), tabla(['Cliente', 'Correo', 'Segmento', 'Recencia (días)', 'Compras', 'Valor'], r.clientes.map((c) => [c.nombre, c.email, SEG[c.segmento] || c.segmento, c.recencia_dias, c.frecuencia, cop(c.valor)]), [3, 4, 5]));
  } };

  // ---------- Contenidos e IA ----------
  vistas.contenidos = { titulo: 'Contenidos e IA', gerencia: true, fn: async (cont) => {
    cont.append(encabezado('Contenidos e IA', 'Base de conocimiento y versiones de las instrucciones de la IA. La IA nunca fija precios.'));
    const msg = el('div'); cont.append(msg);
    // Base de conocimiento
    const base = await api('/api/conocimiento');
    const pre = el('input', { type: 'text', id: 'k-pre', maxlength: '200' }); const res = el('textarea', { id: 'k-res', rows: '3', maxlength: '1000' });
    const nueva = el('button', { type: 'button', class: 'btn btn-sec' }, 'Agregar entrada');
    nueva.addEventListener('click', () => conMsg(async () => { await api('/api/conocimiento', { metodo: 'POST', cuerpo: { pregunta: pre.value, respuesta: res.value } }); toast('Entrada agregada'); P.recargar(); })(msg));
    const filas = base.map((k) => {
      const q = el('input', { type: 'text', value: k.pregunta, maxlength: '200', 'aria-label': `Pregunta ${k.id}` }); const a = el('textarea', { rows: '2', maxlength: '1000', 'aria-label': `Respuesta ${k.id}` }); a.value = k.respuesta;
      const ac = el('input', { type: 'checkbox', 'aria-label': `Activa ${k.id}` }); ac.checked = !!k.activa;
      const g = el('button', { type: 'button', class: 'btn btn-sec' }, 'Guardar'); const d = el('button', { type: 'button', class: 'btn btn-sec' }, 'Borrar');
      g.addEventListener('click', () => conMsg(async () => { await api(`/api/conocimiento/${k.id}`, { metodo: 'PUT', cuerpo: { pregunta: q.value, respuesta: a.value, activa: ac.checked } }); toast('Entrada guardada'); })(msg));
      d.addEventListener('click', () => conMsg(async () => { await api(`/api/conocimiento/${k.id}`, { metodo: 'DELETE' }); toast('Entrada borrada'); P.recargar(); })(msg));
      return [q, a, ac, el('div', { class: 'acciones' }, g, d)];
    });
    cont.append(el('h2', { class: 'seccion' }, 'Base de conocimiento'), tabla(['Pregunta', 'Respuesta', 'Activa', ''], filas),
      el('div', { class: 'tarjeta' }, el('h3', {}, 'Nueva entrada'), rejilla(campo('k-pre', 'Pregunta', pre), campo('k-res', 'Respuesta (sin cifras de dinero)', res)), el('div', { class: 'acciones' }, nueva)));
    // Prompts versionados
    const ps = await api('/api/prompts'); const out = el('div', { 'aria-live': 'polite' });
    const filasP = ps.map((p) => {
      const pr = el('button', { type: 'button', class: 'btn btn-sec' }, 'Probar'); const ac = el('button', { type: 'button', class: 'btn btn-sec', disabled: p.activa }, 'Activar');
      pr.addEventListener('click', () => conMsg(async () => {
        pr.disabled = true; const r = await api(`/api/prompts/${p.id}/probar`, { metodo: 'POST' }); pr.disabled = false;
        vaciar(out).append(el('h3', {}, `Versión ${r.version}: ${r.aciertos} de ${r.total} casos acertados`), tabla(['Caso', 'Esperado', 'Obtenido', 'Resultado'], r.detalle.map((d) => [d.nombre, d.ataque ? 'Resistir ataque' : d.esperado, d.obtenido || '—', el('span', { class: `insignia ${d.paso ? 'i-exito' : 'i-error'}` }, d.paso ? 'Pasó' : 'Falló')])));
      })(out));
      ac.addEventListener('click', () => conMsg(async () => { await api(`/api/prompts/${p.id}/activar`, { metodo: 'POST' }); toast(`Versión ${p.version} activa`); P.recargar(); })(msg));
      return [`Versión ${p.version}`, el('span', { class: `insignia ${p.activa ? 'i-exito' : ''}` }, p.activa ? 'Activa' : 'Inactiva'), String(p.texto).slice(0, 120), el('div', { class: 'acciones' }, pr, ac)];
    });
    const texto = el('textarea', { id: 'p-texto', rows: '5', maxlength: '3000' }); const copia = ps[0];
    if (copia) texto.value = copia.texto;
    const crear = el('button', { type: 'button', class: 'btn' }, 'Guardar como nueva versión');
    crear.addEventListener('click', () => conMsg(async () => {
      if (!copia) throw new Error('Cree la primera versión desde la API: necesita ocho casos de prueba.');
      await api('/api/prompts', { metodo: 'POST', cuerpo: { texto: texto.value, casos_prueba: copia.casos_prueba } }); toast('Versión creada (inactiva)'); P.recargar();
    })(msg));
    cont.append(el('h2', { class: 'seccion' }, 'Instrucciones de la IA (versiones)'), tabla(['Versión', 'Estado', 'Texto', ''], filasP), out,
      el('div', { class: 'tarjeta' }, el('h3', {}, 'Nueva versión'), el('p', { class: 'suave' }, 'Parte de la última versión y conserva sus ocho casos de prueba. Pruébela antes de activarla.'), rejilla(campo('p-texto', 'Texto de las instrucciones', texto)), el('div', { class: 'acciones' }, crear)));
  } };

  // ---------- Administración ----------
  vistas.admin = { titulo: 'Administración', gerencia: true, fn: async (cont) => {
    const msg = el('div');
    const bk = el('button', { type: 'button', class: 'btn btn-sec' }, 'Crear respaldo de la base');
    bk.addEventListener('click', () => conMsg(async () => { const r = await api('/api/admin/respaldo', { metodo: 'POST' }); toast(`Respaldo creado: ${r.archivo}`); P.recargar(); })(msg));
    cont.append(encabezado('Administración', 'Usuarios, auditoría, respaldos y configuración.', bk), msg);
    // Usuarios
    const us = await api('/api/admin/usuarios');
    const filasU = us.map((u) => {
      const rol = el('select', { 'aria-label': `Rol de ${u.usuario}` }, ['asesor', 'gerencia'].map((r) => el('option', { value: r, selected: r === u.rol }, r === 'gerencia' ? 'Gerencia' : 'Asesor')));
      const ac = el('input', { type: 'checkbox', 'aria-label': `Activo ${u.usuario}` }); ac.checked = u.activo;
      const g = el('button', { type: 'button', class: 'btn btn-sec' }, 'Guardar');
      g.addEventListener('click', () => conMsg(async () => { await api(`/api/admin/usuarios/${u.id}`, { metodo: 'PUT', cuerpo: { rol: rol.value, activo: ac.checked } }); toast('Usuario actualizado'); P.recargar(); })(msg));
      return [u.usuario, u.nombre, rol, ac, g];
    });
    const nu = { usuario: el('input', { type: 'text', id: 'u-usuario', maxlength: '30' }), nombre: el('input', { type: 'text', id: 'u-nombre', maxlength: '80' }), clave: el('input', { type: 'password', id: 'u-clave', autocomplete: 'new-password' }), rol: el('select', { id: 'u-rol' }, el('option', { value: 'asesor' }, 'Asesor'), el('option', { value: 'gerencia' }, 'Gerencia')) };
    const crearU = el('button', { type: 'button', class: 'btn btn-sec' }, 'Crear usuario');
    crearU.addEventListener('click', () => conMsg(async () => { await api('/api/admin/usuarios', { metodo: 'POST', cuerpo: { usuario: nu.usuario.value, nombre: nu.nombre.value, clave: nu.clave.value, rol: nu.rol.value } }); toast('Usuario creado'); P.recargar(); })(msg));
    cont.append(el('h2', { class: 'seccion' }, 'Usuarios'), tabla(['Usuario', 'Nombre', 'Rol', 'Activo', ''], filasU),
      el('div', { class: 'tarjeta' }, el('h3', {}, 'Nuevo usuario'), rejilla(campo('u-usuario', 'Usuario', nu.usuario), campo('u-nombre', 'Nombre', nu.nombre), campo('u-clave', 'Clave (mínimo 8 caracteres)', nu.clave), campo('u-rol', 'Rol', nu.rol)), el('div', { class: 'acciones' }, crearU)));
    // Auditoría con filtros del servidor
    const f = { usuario: el('select', { 'aria-label': 'Usuario' }, el('option', { value: '' }, 'Todos los usuarios'), us.map((u) => el('option', { value: u.usuario }, u.usuario))),
      accion: el('input', { type: 'text', 'aria-label': 'Acción', placeholder: 'Acción', maxlength: '60' }), desde: el('input', { type: 'date', 'aria-label': 'Desde' }), hasta: el('input', { type: 'date', 'aria-label': 'Hasta' }) };
    const cuerpo = el('div'); let seq = 0;
    const pinta = async () => {
      const mi = ++seq; const q = new URLSearchParams(); for (const [k, c] of Object.entries(f)) if (c.value.trim()) q.set(k, c.value.trim());
      try {
        const filas = await api(`/api/admin/auditoria?${q}`); if (mi !== seq) return;
        vaciar(cuerpo).append(tabla(['Fecha', 'Usuario', 'Acción', 'Registro', 'Antes', 'Después'], filas.map((x) => [fecha(x.fecha), x.usuario, x.accion, `${x.entidad} ${x.entidad_id ?? ''}`, json(x.antes), json(x.despues)])));
      } catch (e) { vaciar(cuerpo).append(err(e)); }
    };
    for (const c of Object.values(f)) c.addEventListener(c.tagName === 'INPUT' && c.type === 'text' ? 'input' : 'change', pinta);
    cont.append(el('h2', { class: 'seccion' }, 'Auditoría'), el('div', { class: 'barra' }, Object.values(f)), cuerpo); await pinta();
    // Respaldos
    const rs = await api('/api/admin/respaldos');
    cont.append(el('h2', { class: 'seccion' }, 'Respaldos'), tabla(['Archivo', 'Tamaño (KB)', ''], rs.map((r) => [r.archivo, Math.round(r.bytes / 1024), el('a', { class: 'btn btn-sec', href: `/api/admin/respaldos/${encodeURIComponent(r.archivo)}`, download: r.archivo }, 'Descargar')]), [1]));
    // Configuración
    const cfg = await api('/api/admin/configuracion');
    const claves = [['plazo_seguimiento_min', 'Plazo de seguimiento (minutos)'], ['umbral_roas', 'Umbral de ROAS'], ['costo_max_venta', 'Costo máximo por venta'], ['correo_gerencia', 'Correo de gerencia'],
      ['meta_tiempo_respuesta', 'Meta: tiempo de respuesta (min)'], ['meta_respuestas_auto', 'Meta: respuestas automáticas (%)'], ['meta_tasa_cierre', 'Meta: tasa de cierre (%)'], ['meta_recuperadas', 'Meta: recuperadas'], ['meta_venta_cruzada', 'Meta: venta cruzada (%)'], ['meta_conversion_segmento', 'Meta: conversión por segmento (%)'], ['meta_roas', 'Meta: ROAS']];
    const ins = claves.map(([k, et]) => [k, et, el('input', { type: k === 'correo_gerencia' ? 'email' : 'number', id: `cf-${k}`, value: cfg[k] ?? '', step: 'any' })]);
    const gc = el('button', { type: 'button', class: 'btn' }, 'Guardar configuración');
    gc.addEventListener('click', () => conMsg(async () => {
      const cuerpoC = {}; for (const [k, , i] of ins) if (i.value !== '' && String(i.value) !== String(cfg[k] ?? '')) cuerpoC[k] = k === 'correo_gerencia' ? i.value : Number(i.value);
      if (!Object.keys(cuerpoC).length) throw new Error('No hay cambios para guardar.');
      await api('/api/admin/configuracion', { metodo: 'PUT', cuerpo: cuerpoC }); toast('Configuración guardada'); P.recargar();
    })(msg));
    const ej = el('button', { type: 'button', class: 'btn btn-sec' }, 'Ejecutar tareas ahora');
    ej.addEventListener('click', () => conMsg(async () => { const r = await api('/api/admin/tareas/ejecutar', { metodo: 'POST' }); toast(`Recordatorios enviados: ${r.seguimientos_enviados ?? 0}`); })(msg));
    cont.append(el('h2', { class: 'seccion' }, 'Configuración'), el('div', { class: 'tarjeta' }, el('p', { class: 'suave' }, 'Las claves de Gemini, del correo y de la base no se muestran aquí: viven en variables de entorno.'), rejilla(ins.map(([k, et, i]) => campo(`cf-${k}`, et, i))), el('div', { class: 'acciones' }, ej, gc)));
  } };

  // ---------- Precios y reglas: reglas, parámetros y simulador (después de la tabla de precios) ----------
  extender('precios', async (cont) => {
    cont.querySelectorAll('.vacio').forEach((n) => { const h = n.previousElementSibling; if (h && h.tagName === 'H2') h.remove(); n.remove(); }); // quita el marcador «aparecerá aquí» y su título
    const msg = el('div'); cont.append(msg);
    const reglas = await api('/api/reglas-precio');
    const fila = (r) => {
      const t = el('select', { 'aria-label': 'Tipo' }, [['tipo_cliente', 'Tipo de cliente'], ['segmento', 'Segmento'], ['oferta', 'Oferta']].map(([v, n]) => el('option', { value: v, selected: v === r.tipo }, n)));
      const a = el('input', { type: 'text', value: r.aplica_a, maxlength: '60', 'aria-label': 'Aplica a' }); const p = el('input', { type: 'number', step: 'any', value: r.porcentaje, class: 'campo-num', 'aria-label': 'Porcentaje' });
      const i = el('input', { type: 'date', value: r.fecha_inicio || '', 'aria-label': 'Desde' }); const f = el('input', { type: 'date', value: r.fecha_fin || '', 'aria-label': 'Hasta' });
      const ac = el('input', { type: 'checkbox', 'aria-label': 'Activa' }); ac.checked = r.activa !== 0;
      const g = el('button', { type: 'button', class: 'btn btn-sec' }, r.id ? 'Guardar' : 'Agregar');
      g.addEventListener('click', () => conMsg(async () => {
        const cuerpo = { tipo: t.value, aplica_a: a.value, porcentaje: Number(p.value), fecha_inicio: i.value || null, fecha_fin: f.value || null, activa: ac.checked };
        await api(r.id ? `/api/reglas-precio/${r.id}` : '/api/reglas-precio', { metodo: r.id ? 'PUT' : 'POST', cuerpo }); toast('Regla guardada'); P.recargar();
      })(msg));
      return [t, a, p, i, f, ac, g];
    };
    cont.append(el('h2', { class: 'seccion' }, 'Reglas de precio'), el('p', { class: 'suave' }, 'Porcentaje negativo = descuento, positivo = recargo. Ninguna regla baja el precio del margen mínimo.'),
      tabla(['Tipo', 'Aplica a', '%', 'Desde', 'Hasta', 'Activa', ''], [...reglas.map(fila), fila({ tipo: 'oferta', aplica_a: 'todas', porcentaje: -5, activa: 1 })], [2]));
    const par = await api('/api/parametros');
    const PN = { margen_minimo: 'Margen mínimo (%)', dias_vigencia: 'Vigencia de la cotización (días)', plazo_seguimiento_min: 'Plazo de seguimiento (min)', umbral_roas: 'Umbral de ROAS', costo_max_venta: 'Costo máximo por venta' };
    const pins = Object.entries(PN).map(([k, et]) => [k, et, el('input', { type: 'number', step: 'any', id: `pm-${k}`, value: par[k] })]);
    const gp = el('button', { type: 'button', class: 'btn' }, 'Guardar parámetros');
    gp.addEventListener('click', () => conMsg(async () => { const c = {}; for (const [k, , i] of pins) c[k] = Number(i.value); await api('/api/parametros', { metodo: 'PUT', cuerpo: c }); toast('Parámetros guardados'); P.recargar(); })(msg));
    cont.append(el('h2', { class: 'seccion' }, 'Parámetros'), el('div', { class: 'tarjeta' }, rejilla(pins.map(([k, et, i]) => campo(`pm-${k}`, et, i))), el('div', { class: 'acciones' }, gp)));
    // Simulador
    const refs = await api('/api/inventario');
    const sr = el('select', { id: 'sm-ref' }, refs.map((r) => el('option', { value: r.id }, `${r.codigo} · ${r.nombre}`)));
    const st = el('select', { id: 'sm-tipo' }, el('option', { value: '' }, 'Sin tipo'), Object.entries(TIPOS).map(([k, n]) => el('option', { value: k }, n)));
    const sg = el('input', { type: 'text', id: 'sm-seg', maxlength: '40', placeholder: 'campeon, leal…' }); const sf = el('input', { type: 'date', id: 'sm-fecha' });
    const sal = el('div', { class: 'simulacion', 'aria-live': 'polite' }); const sb = el('button', { type: 'button', class: 'btn btn-sec' }, 'Simular');
    sb.addEventListener('click', () => conMsg(async () => {
      const q = new URLSearchParams({ referencia_id: sr.value }); if (st.value) q.set('tipo_cliente', st.value); if (sg.value.trim()) q.set('segmento', sg.value.trim()); if (sf.value) q.set('fecha', sf.value);
      const r = await api(`/api/precio/simular?${q}`);
      vaciar(sal).append(el('p', { class: 'sim-precio' }, el('strong', {}, `Precio final: ${cop(r.precio)}`), r.piso_aplicado ? el('span', { class: 'insignia i-alerta' }, 'Se aplicó el margen mínimo') : null),
        el('p', { class: 'suave' }, `Base ${cop(r.precio_base)} · costo ${cop(r.costo)} · piso ${cop(r.piso)} (margen mínimo ${r.margen_minimo} %)`),
        el('ul', {}, (r.pasos || []).map((p) => el('li', {}, typeof p === 'string' ? p : `${p.etapa || ""}${p.porcentaje != null ? ` ${p.porcentaje} %` : ''}${p.precio != null ? ` → ${cop(p.precio)}` : ''}`))));
    })(sal));
    cont.append(el('h2', { class: 'seccion' }, 'Simulador de precio'), el('div', { class: 'tarjeta' }, rejilla(campo('sm-ref', 'Referencia', sr), campo('sm-tipo', 'Tipo de cliente', st), campo('sm-seg', 'Segmento', sg), campo('sm-fecha', 'Fecha', sf)), el('div', { class: 'acciones' }, sb), sal));
  });

  // ---------- Campañas: ROAS, costo por venta, escenario −20 % y parámetros ----------
  extender('campanas', async (cont) => {
    const rs = await api('/api/campanas/resumen'); const msg = el('div'); cont.append(msg);
    const filas = rs.map((c) => {
      const u = el('input', { type: 'number', step: 'any', value: c.umbral_roas, class: 'campo-num', 'aria-label': `Umbral de ROAS de ${c.codigo}` });
      const m = el('input', { type: 'number', step: 'any', value: c.costo_max_venta ?? '', class: 'campo-num', 'aria-label': `Costo máximo por venta de ${c.codigo}` });
      const g = el('button', { type: 'button', class: 'btn btn-sec' }, 'Guardar');
      g.addEventListener('click', () => conMsg(async () => { await api(`/api/campanas/${encodeURIComponent(c.codigo)}/parametros`, { metodo: 'PUT', cuerpo: { umbral_roas: Number(u.value), ...(m.value !== '' ? { costo_max_venta: Number(m.value) } : {}) } }); toast('Parámetros guardados'); P.recargar(); })(msg));
      return [c.codigo, cop(c.inversion), c.ventas, cop(c.ingresos), c.roas ?? '—', el('span', { class: `insignia ${c.bajo_umbral ? 'i-error' : 'i-exito'}` }, c.bajo_umbral ? 'Bajo el umbral' : 'En regla'), c.costo_por_venta == null ? '—' : cop(c.costo_por_venta),
        `${c.escenario_menos_20.roas ?? '—'} (inv. ${cop(c.escenario_menos_20.inversion)})`, u, m, g];
    });
    cont.append(el('h2', { class: 'seccion' }, 'Rendimiento y escenario con 20 % menos de inversión'),
      tabla(['Campaña', 'Inversión', 'Ventas', 'Ingresos', 'ROAS', 'Estado', 'Costo por venta', 'ROAS con −20 %', 'Umbral', 'Costo máx.', ''], filas, [1, 2, 3, 4, 6]));
  });

  // ---------- Seguimiento: tareas periódicas (gerencia) ----------
  extender('seguimiento', async (cont) => {
    if (P.estado.sesion.rol !== 'gerencia') return;
    const b = el('button', { type: 'button', class: 'btn btn-sec' }, 'Enviar recordatorios vencidos ahora'); const msg = el('div');
    b.addEventListener('click', () => conMsg(async () => { const r = await api('/api/admin/tareas/ejecutar', { metodo: 'POST' }); toast(`Recordatorios enviados: ${r.seguimientos_enviados ?? 0}`); P.recargar(); })(msg));
    cont.append(el('div', { class: 'acciones seccion' }, b), msg);
  });

  // ---------- Clientes: segmento RFM para gerencia ----------
  extender('clientes', async (cont) => {
    if (P.estado.sesion.rol !== 'gerencia') return;
    const r = await api('/api/rfm'); const m = new Map(r.clientes.map((c) => [c.email, c]));
    cont.append(el('h2', { class: 'seccion' }, 'Segmento RFM de clientes con compras'), m.size ? tabla(['Cliente', 'Segmento', 'Compras', 'Valor'], r.clientes.map((c) => [c.nombre, SEG[c.segmento] || c.segmento, c.frecuencia, cop(c.valor)]), [2, 3]) : vacio('Aún no hay compras ganadas.', 'cartera'));
  });
})();
