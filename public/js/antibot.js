// Campo anti-bot (C8): pide la pregunta a /api/antibot y devuelve session_id + respuesta del usuario.
// La respuesta correcta nunca llega al navegador. Todo con nodos de texto (sin innerHTML).
window.CSAntibot = (() => {
  function campo(id) {
    const { el, api } = window.CS;
    const etiqueta = el('label', { class: 'campo', for: id }, 'Verificación: cargando…');
    const entrada = el('input', { type: 'text', id, autocomplete: 'off', maxlength: '20', required: true });
    let sid = null;
    const cargar = async () => {
      entrada.value = '';
      try { const r = await api('/api/antibot'); sid = r.session_id; etiqueta.textContent = r.pregunta; }
      catch { sid = null; etiqueta.textContent = 'No se pudo cargar la verificación. Recargue la página.'; }
    };
    cargar();
    return { nodos: [etiqueta, entrada], datos: () => ({ session_id: sid, respuesta: entrada.value }), recargar: cargar };
  }
  return { campo };
})();
