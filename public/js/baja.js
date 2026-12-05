(() => {
  const { api, mensaje, vaciar } = CS;
  const codigo = new URLSearchParams(location.search).get('c') || '';
  document.getElementById('baja').addEventListener('click', async () => {
    const out = vaciar(document.getElementById('msg'));
    try { await api('/api/baja', { metodo: 'POST', cuerpo: { codigo } }); out.append(mensaje('exito', 'Listo: te dimos de baja. No recibirás más recordatorios.')); }
    catch (e) { out.append(mensaje('error', e.message)); }
  });
})();
