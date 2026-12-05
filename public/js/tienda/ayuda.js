// Ayuda: preguntas frecuentes (GET /api/ayuda/preguntas) y PQR (POST /api/pqr), de la rama cuentas-pqr-ia. Si aun no existen, estado vacio. No es un chat.
(() => {
  const { el, api, vaciar, mensaje } = CS;
  T.opcional('/api/ayuda/preguntas').then((fs) => {
    const c = vaciar(T.$('faq'));
    if (!fs || !fs.length) return c.append(T.tarjetaVacia('Las preguntas frecuentes estarán publicadas muy pronto.'));
    c.append(...fs.map((f) => el('details', { class: 'faq' }, el('summary', {}, f.pregunta), el('p', {}, f.respuesta))));
  }).catch((e) => T.$('faq').append(mensaje('error', e.message)));

  const nombre = el('input', { type: 'text', id: 'p-nombre', autocomplete: 'name', required: true });
  const email = el('input', { type: 'email', id: 'p-email', autocomplete: 'email', required: true });
  const tipo = el('select', { id: 'p-tipo' }, ['peticion:Petición', 'queja:Queja', 'reclamo:Reclamo', 'sugerencia:Sugerencia'].map((x) => el('option', { value: x.split(':')[0] }, x.split(':')[1])));
  const texto = el('textarea', { id: 'p-texto', rows: '5', required: true });
  const ley = el('input', { type: 'checkbox', id: 'p-ley' });
  const msg = el('div', { 'aria-live': 'polite' });
  const ab = CSAntibot.campo('p-antibot');
  const form = el('form', { novalidate: true },
    el('label', { class: 'campo', for: 'p-nombre' }, 'Nombre'), nombre,
    el('label', { class: 'campo', for: 'p-email' }, 'Correo electrónico'), email,
    el('label', { class: 'campo', for: 'p-tipo' }, 'Tipo'), tipo,
    el('label', { class: 'campo', for: 'p-texto' }, 'Cuéntenos qué pasó'), texto,
    el('div', { class: 'casilla' }, ley, el('label', { for: 'p-ley' }, 'Autorizo el tratamiento de mis datos (Ley 1581). ', el('a', { href: '/tienda/legal.html#politica' }, 'Ver política'))),
    ab.nodos, msg, el('p', {}, el('button', { class: 'btn btn-sec', type: 'submit' }, 'Enviar')));
  T.$('pqr').append(form);
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault(); vaciar(msg);
    if (nombre.value.trim().length < 2 || !email.value || !email.validity.valid || texto.value.trim().length < 10) return msg.append(mensaje('error', 'Complete su nombre, un correo válido y su mensaje.'));
    if (!ley.checked) return msg.append(mensaje('error', 'Para enviar debe autorizar el tratamiento de sus datos.'));
    try {
      await api('/api/pqr', { metodo: 'POST', cuerpo: { nombre: nombre.value.trim(), email: email.value.trim(), tipo: tipo.value, texto: texto.value.trim(), acepta_ley1581: true, ...ab.datos() } });
      vaciar(T.$('pqr')).append(mensaje('exito', 'Recibimos su mensaje. Un asesor le responde por correo.'));
    } catch (e) { msg.append(mensaje('error', e.estado === 404 ? 'Este formulario aún no está disponible. Intente de nuevo más tarde.' : e.message)); ab.recargar(); }
  });
})();
