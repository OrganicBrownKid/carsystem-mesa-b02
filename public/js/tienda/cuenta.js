// Mi cuenta y privacidad: GET /api/mi-cuenta, GET /api/mis-consentimientos y POST /api/mis-consentimientos/:tipo/retirar.
(() => {
  const { el, api, vaciar, mensaje, fecha } = CS; const zona = T.$('zona');
  const NOMBRES = { datos: 'Tratamiento de datos personales (Ley 1581)', seguimiento: 'Recordatorios sobre mis cotizaciones' };
  (async () => {
    const s = await T.sesion();
    if (!s) return vaciar(zona).append(T.tarjetaVacia('Ingrese para ver su cuenta.', el('button', { class: 'btn', type: 'button', onclick: () => window.abrirIngreso() }, 'Ingresar')));
    if (s.rol !== 'cliente') return vaciar(zona).append(T.tarjetaVacia('Esta sección es para cuentas de clientes.', el('a', { class: 'btn btn-sec', href: '/equipo/' }, 'Ir al panel del equipo')));
    const m = await api('/api/mi-cuenta');
    zona.append(el('section', { class: 'tarjeta' }, el('h2', {}, 'Mis datos'),
      el('p', {}, el('strong', {}, m.nombre || s.nombre)), el('p', { class: 'suave' }, m.correo || m.email || s.usuario), m.telefono ? el('p', { class: 'suave' }, m.telefono) : null));
    const aut = el('section', { class: 'tarjeta' }, el('h2', {}, 'Mis autorizaciones')); zona.append(aut);
    const pintar = (c) => {
      vaciar(aut).append(el('h2', {}, 'Mis autorizaciones'));
      for (const a of c.vigentes) {
        const msg = el('div', { 'aria-live': 'polite' });
        aut.append(el('div', { class: 'fila' }, el('span', {}, `${NOMBRES[a.tipo] || a.tipo}${a.fecha ? ` · ${fecha(a.fecha)}` : ''}`),
          a.aceptado ? el('button', { class: 'btn btn-sec', type: 'button', onclick: async (ev) => {
            ev.target.disabled = true;
            try { pintar(await api(`/api/mis-consentimientos/${a.tipo}/retirar`, { metodo: 'POST' })); } catch (e) { ev.target.disabled = false; msg.replaceChildren(mensaje('error', e.message)); }
          } }, 'Retirar') : el('span', { class: 'insignia' }, 'Sin autorización')), msg);
      }
    };
    pintar(await api('/api/mis-consentimientos'));
    zona.append(el('section', { class: 'tarjeta' }, el('h2', {}, 'Recordatorios'), el('p', { class: 'suave' }, 'Puede dejar de recibir recordatorios sobre sus cotizaciones cuando quiera.'),
      el('a', { class: 'btn btn-sec', href: '/baja.html' }, 'Darme de baja')));
  })().catch((e) => zona.append(mensaje('error', e.message)));
})();
