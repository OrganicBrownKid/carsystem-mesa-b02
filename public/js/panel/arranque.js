// Arranque: formulario de ingreso y recuperación de sesión. Después del ingreso, el rol que devuelve la API arma el menú.
(() => {
  const { $, api, el, entrar, mostrarLogin, iniciarCabecera } = PANEL;
  iniciarCabecera();
  $('form-login').addEventListener('submit', async (ev) => {
    ev.preventDefault(); const out = $('login-msg'); out.replaceChildren();
    try {
      await api('/api/auth/login', { metodo: 'POST', cuerpo: { usuario: $('usuario').value, clave: $('clave').value } });
      $('clave').value = ''; await entrar(await api('/api/auth/me'));
    } catch (e) { out.append(el('div', { class: 'aviso-error', role: 'alert' }, e.message)); }
  });
  api('/api/auth/me').then(entrar, mostrarLogin);
})();
