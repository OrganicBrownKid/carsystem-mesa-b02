// Botón universal de redes sociales (abajo a la derecha). Despliega hacia arriba: chat con el asistente + 4 redes.
// Diseño y cómo cambiar los enlaces: docs/manual-de-marca.md §Botón de redes sociales.
(() => {
  // PROVISIONAL: reemplazar por los perfiles reales. Es el ÚNICO sitio donde se cambian los enlaces.
  // Número de WhatsApp en formato internacional sin "+" (p. ej. 573001234567). También lo usa el botón de WhatsApp del resumen del carrito.
  const WHATSAPP_NUMERO = '';
  const REDES = [
    { id: 'instagram', nombre: 'Instagram', url: 'https://www.instagram.com/' },
    { id: 'whatsapp', nombre: 'WhatsApp', url: WHATSAPP_NUMERO ? `https://wa.me/${WHATSAPP_NUMERO}` : 'https://wa.me/' },
    { id: 'facebook', nombre: 'Facebook', url: 'https://www.facebook.com/' },
    { id: 'x', nombre: 'X', url: 'https://x.com/' },
  ];
  window.CSRedes = { REDES, WHATSAPP_NUMERO };

  if (!window.CS || document.getElementById('redes-menu')) return;
  const { el } = CS;
  const NS = 'http://www.w3.org/2000/svg';
  const ICONOS = {
    compartir: '<circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="m8.3 10.8 7.4-4.3M8.3 13.2l7.4 4.3"/>',
    asistente: '<path d="M4 5.5h16v11H10l-5 4v-4H4Z"/><path d="M8.5 11h.01M12 11h.01M15.5 11h.01"/>',
    instagram: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.2 6.9h.01"/>',
    whatsapp: '<path d="M4 20l1.3-3.6A8.2 8.2 0 1 1 8.4 19Z"/><path d="M9.3 8.6c0 3 2.1 5.3 5.3 6l1.1-1.3-1.9-1-.9.7a4 4 0 0 1-2-2l.7-.9-1-1.9Z"/>',
    facebook: '<path d="M14.5 21v-8h2.7l.5-3.2h-3.2V7.9c0-.9.4-1.6 1.7-1.6h1.6V3.4A19 19 0 0 0 15.4 3c-2.5 0-4.1 1.5-4.1 4.2v2.6H8.6V13h2.7v8Z"/>',
    x: '<path d="M4 4h4.2l11.8 16h-4.2Z"/><path d="m4.5 20 6.3-6.8M19.5 4l-6.2 6.7"/>',
  };
  const icono = (n, tam = 24) => {
    const d = new DOMParser().parseFromString(`<svg xmlns="${NS}" viewBox="0 0 24 24" width="${tam}" height="${tam}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONOS[n]}</svg>`, 'image/svg+xml');
    return document.importNode(d.documentElement, true);
  };

  let abierto = false;
  const principal = el('button', { type: 'button', class: 'rs-principal', 'aria-expanded': 'false', 'aria-controls': 'redes-menu', 'aria-label': 'Abrir el menú de chat y redes sociales' }, icono('compartir', 26));
  const items = [];
  const item = (clase, id, etiqueta, aria, ic, attrs) => {
    const a = el(attrs.href ? 'a' : 'button', { class: `rs-item ${clase}`, 'aria-label': aria, ...attrs }, icono(ic, 24), el('span', { class: 'rs-etiqueta', 'aria-hidden': 'true' }, etiqueta));
    items.push(a); return el('li', { class: 'rs-li' }, a);
  };
  const lista = el('ul', { id: 'redes-menu', class: 'rs-lista', hidden: true, 'aria-label': 'Chat y redes sociales' },
    item('rs-chat', 'chat', 'Chat con el asistente', 'Chat con el asistente', 'asistente', { type: 'button', onclick: () => { cerrar(false); window.CarritoWidget?.abrir('asistente'); } }),
    ...REDES.map((r) => item(`rs-${r.id}`, r.id, r.nombre, `${r.nombre} de Carsystem`, r.id, { href: r.url, target: '_blank', rel: 'noopener noreferrer' })));
  const raiz = el('div', { class: 'rs' }, lista, principal);
  document.body.append(raiz);

  function abrir() { abierto = true; lista.hidden = false; raiz.classList.add('abierto'); principal.setAttribute('aria-expanded', 'true'); principal.setAttribute('aria-label', 'Cerrar el menú de chat y redes sociales'); }
  function cerrar(devolverFoco = true) {
    abierto = false; lista.hidden = true; raiz.classList.remove('abierto'); principal.setAttribute('aria-expanded', 'false'); principal.setAttribute('aria-label', 'Abrir el menú de chat y redes sociales');
    if (devolverFoco) principal.focus();
  }
  principal.addEventListener('click', () => (abierto ? cerrar(false) : abrir()));
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && abierto) cerrar(true); });
  document.addEventListener('click', (ev) => { if (abierto && !raiz.contains(ev.target)) cerrar(false); });
  // Al salir con Tab del último elemento, se cierra para no dejar el menú abierto sobre el contenido.
  raiz.addEventListener('focusout', (ev) => { if (abierto && ev.relatedTarget && !raiz.contains(ev.relatedTarget)) cerrar(false); });
})();
