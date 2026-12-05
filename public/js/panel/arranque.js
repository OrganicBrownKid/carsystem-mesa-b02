// Arranque: formulario de ingreso y recuperación de sesión. Después del ingreso, el rol que devuelve la API arma el menú.
(() => {
  const { $, api, el, entrar, mostrarLogin, iniciarCabecera } = PANEL;
  iniciarCabecera();
  const ab = CSAntibot.campo('antibot'); $('login-msg').before(...ab.nodos);
  let reto = null; // paso 2 (2FA): codigo de 6 digitos enviado por correo
  $('form-login').addEventListener('submit', async (ev) => {
    ev.preventDefault(); const out = $('login-msg'); out.replaceChildren();
    try {
      if (reto) {
        await api('/api/auth/otp', { metodo: 'POST', cuerpo: { reto, codigo: $('antibot').value.trim() } });
      } else {
        const r = await api('/api/auth/login', { metodo: 'POST', cuerpo: { usuario: $('usuario').value, clave: $('clave').value, ...ab.datos() } });
        if (r.requiere_otp) {
          reto = r.reto; $('clave').value = ''; ab.recargar = () => {};
          ab.nodos[0].textContent = 'Código de verificación (le llegó por correo, vence en 60 s)'; $('antibot').value = ''; $('antibot').maxLength = 6; $('antibot').autocomplete = 'one-time-code';
          out.append(el('div', { class: 'aviso' }, 'Le enviamos un código de 6 dígitos.')); return;
        }
      }
      $('clave').value = ''; reto = null; await entrar(await api('/api/auth/me'));
    } catch (e) {
      out.append(el('div', { class: 'aviso-error', role: 'alert' }, e.message));
      if (reto && e.estado === 429) { reto = null; location.reload(); } else if (!reto) ab.recargar();
    }
  });
  api('/api/auth/me').then(entrar, mostrarLogin);
})();
