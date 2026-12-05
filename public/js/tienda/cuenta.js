// Mi cuenta y privacidad. Datos de GET /api/auth/me; autorizaciones de GET /api/cuenta (rama cuentas-pqr-ia, aun por llegar).
(() => {
  const { el, api, vaciar, mensaje, fecha } = CS; const zona = T.$('zona');
  (async () => {
    const s = await T.sesion();
    if (!s) return vaciar(zona).append(T.tarjetaVacia('Ingrese para ver su cuenta.', el('button', { class: 'btn', type: 'button', onclick: () => window.abrirIngreso() }, 'Ingresar')));
    zona.append(el('section', { class: 'tarjeta' }, el('h2', {}, 'Mis datos'),
      el('p', {}, el('strong', {}, s.nombre || s.usuario)), el('p', { class: 'suave' }, s.email || s.usuario)));
    const aut = el('section', { class: 'tarjeta' }, el('h2', {}, 'Mis autorizaciones')); zona.append(aut);
    const c = await T.opcional('/api/cuenta');
    if (!c || !Array.isArray(c.autorizaciones)) aut.append(el('p', { class: 'suave' }, 'Aquí podrá ver y retirar sus autorizaciones muy pronto. Mientras tanto, puede darse de baja de los recordatorios.'));
    else if (!c.autorizaciones.length) aut.append(el('p', { class: 'suave' }, 'No tiene autorizaciones registradas.'));
    else for (const a of c.autorizaciones) {
      const msg = el('div', { 'aria-live': 'polite' });
      aut.append(el('div', { class: 'fila' }, el('span', {}, `${a.nombre || a.tipo}${a.fecha ? ` · ${fecha(a.fecha)}` : ''}`),
        a.activa === false ? el('span', { class: 'insignia' }, 'Retirada') : el('button', { class: 'btn btn-sec', type: 'button', onclick: async (ev) => {
          try { await api(`/api/cuenta/autorizaciones/${encodeURIComponent(a.id)}`, { metodo: 'DELETE' }); ev.target.replaceWith(el('span', { class: 'insignia' }, 'Retirada')); } catch (e) { msg.replaceChildren(mensaje('error', e.message)); }
        } }, 'Retirar')), msg);
    }
    zona.append(el('section', { class: 'tarjeta' }, el('h2', {}, 'Recordatorios'), el('p', { class: 'suave' }, 'Puede dejar de recibir recordatorios sobre sus cotizaciones cuando quiera.'),
      el('a', { class: 'btn btn-sec', href: '/baja.html' }, 'Darme de baja')));
  })().catch((e) => zona.append(mensaje('error', e.message)));
})();
