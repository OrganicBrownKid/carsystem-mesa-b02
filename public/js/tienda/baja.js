// Baja de recordatorios: acepta ?t=<token> y, por compatibilidad, ?c=<codigo> (en ese caso el codigo es lo que se envia, no se guarda como campana).
(() => {
  const { api, mensaje, vaciar } = CS;
  const p = new URLSearchParams(location.search);
  const token = (p.get('t') || '').trim(); const codigo = (p.get('c') || '').trim();
  if (!token && !codigo) document.getElementById('manual').classList.remove('oculto');
  document.getElementById('baja').addEventListener('click', async () => {
    const out = vaciar(document.getElementById('msg'));
    const cuerpo = token ? { token } : { codigo: codigo || document.getElementById('codigo').value.trim() };
    if (!cuerpo.token && !cuerpo.codigo) return out.append(mensaje('error', 'Escriba el código de su cotización.'));
    try { await api('/api/baja', { metodo: 'POST', cuerpo }); out.append(mensaje('exito', 'Listo: lo dimos de baja. No recibirá más recordatorios.')); }
    catch (e) { out.append(mensaje('error', e.message)); }
  });
})();
