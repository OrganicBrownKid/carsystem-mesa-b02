# Pendientes de la rama cuentas-pqr-ia (para el coordinador)

- `services/cotizaciones.js` (`crear`): guardar también `a.razon` de `ai.analizar()` en `cotizaciones.razon_ia`. Hoy `registrarSolicitud` rellena la razón con la regla de respaldo si queda vacía.
- `routes/sesion.js` (`/auth/login`): rechazar usuarios con `activo = 0`. Los clientes entran por `/api/cuenta/login`, que ya lo valida.
- Registro sin verificación del correo: quien se registre con un correo ya usado como invitado verá esas cotizaciones. Falta un enlace de confirmación por correo.
- `server/seed.js`: no siembra un cliente de prueba (las credenciales de prueba no van en el repositorio; se entregan aparte).
