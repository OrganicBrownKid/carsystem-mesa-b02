// Utilidades compartidas. Todo el contenido dinamico se inserta con textContent/nodos de texto (sin innerHTML) para evitar XSS.
window.CS = (() => {
  const el = (tag, attrs, ...hijos) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (v === true) n.setAttribute(k, '');
      else n.setAttribute(k, v);
    }
    for (const h of hijos.flat()) if (h != null && h !== false) n.append(h.nodeType ? h : document.createTextNode(String(h)));
    return n;
  };
  const api = async (ruta, { metodo = 'GET', cuerpo } = {}) => {
    const r = await fetch(ruta, {
      method: metodo, headers: cuerpo ? { 'Content-Type': 'application/json' } : {},
      body: cuerpo ? JSON.stringify(cuerpo) : undefined, credentials: 'same-origin',
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error || `Error ${r.status}`); e.estado = r.status; throw e; }
    return j;
  };
  const cop = (n) => (n == null ? '—' : `$${Math.round(n).toLocaleString('es-CO')}`);
  const fecha = (iso) => (iso ? new Date(iso).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
  const dia = (iso) => (iso ? new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' }) : '—');
  const vaciar = (n) => { n.replaceChildren(); return n; };
  const mensaje = (clase, texto) => el('div', { class: clase, role: clase === 'error' ? 'alert' : 'status' }, texto);
  const TIPOS = { taller_recurrente: 'Taller recurrente', taller_credito: 'Taller a crédito', particular: 'Particular' };
  return { el, api, cop, fecha, dia, vaciar, mensaje, TIPOS };
})();
