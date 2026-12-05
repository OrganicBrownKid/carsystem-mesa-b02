// Aviso de cookies de la tienda. Elección en la cookie legible `cs_cookies` ('todas' | 'necesarias', 180 días).
// Solo con 'todas' el servidor puede recordar sus cotizaciones en este dispositivo (cookie cs_cot). Sin innerHTML ni estilos en línea.
(() => {
  if (window.__csCookies) return; window.__csCookies = true;
  const NOMBRE = 'cs_cookies'; const SEG = 180 * 86400;
  const leer = () => { const m = document.cookie.split('; ').find((c) => c.startsWith(`${NOMBRE}=`)); const v = m ? m.slice(NOMBRE.length + 1) : ''; return v === 'todas' || v === 'necesarias' ? v : null; };
  const guardar = (v) => { document.cookie = `${NOMBRE}=${v}; Max-Age=${SEG}; Path=/; SameSite=Strict${location.protocol === 'https:' ? '; Secure' : ''}`; };
  const nodo = (t, a = {}, ...h) => { const e = document.createElement(t); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); e.append(...h); return e; };

  let banner = null;
  function cerrar() { if (banner) { banner.remove(); banner = null; } }
  function elegir(v) {
    guardar(v); cerrar();
    // Con «Solo necesarias» el servidor elimina cs_cot (Max-Age=0).
    if (v === 'necesarias') fetch('/api/mis-cotizaciones-dispositivo', { method: 'DELETE', credentials: 'same-origin' }).catch(() => {});
    document.dispatchEvent(new CustomEvent('cookies:cambio', { detail: { eleccion: v } }));
  }
  function mostrar(enfocar) {
    if (banner) return;
    const actual = leer();
    const aceptar = nodo('button', { type: 'button', class: 'btn ck-btn', id: 'ck-aceptar' }, 'Aceptar');
    const necesarias = nodo('button', { type: 'button', class: 'btn btn-sec ck-btn', id: 'ck-necesarias' }, 'Solo necesarias');
    aceptar.addEventListener('click', () => elegir('todas'));
    necesarias.addEventListener('click', () => elegir('necesarias'));
    banner = nodo('section', { class: 'ck', id: 'ck-aviso', role: 'region', 'aria-label': 'Aviso de cookies' },
      nodo('p', { class: 'ck-texto' }, 'Usamos una cookie necesaria para mantener su sesión y, si lo permite, una cookie opcional para recordar sus cotizaciones en este dispositivo. ',
        nodo('a', { href: '/tienda/legal.html#cookies' }, 'Política de cookies')),
      nodo('div', { class: 'ck-acciones' }, necesarias, aceptar));
    if (actual) banner.setAttribute('data-actual', actual);
    document.body.append(banner);
    if (enfocar) (actual === 'todas' ? aceptar : necesarias).focus();
  }

  function enlacePie() {
    const nav = document.querySelector('#pie nav');
    if (!nav || nav.querySelector('.ck-pref')) return !!nav;
    const a = nodo('a', { href: '#', class: 'ck-pref' }, 'Preferencias de cookies');
    a.addEventListener('click', (e) => { e.preventDefault(); mostrar(true); });
    nav.append(a); return true;
  }

  if (!leer()) mostrar(false);
  if (!enlacePie()) window.addEventListener('load', enlacePie);
})();
