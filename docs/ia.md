# Nota de uso de IA

- **Código:** generado con Claude Code (asistente de IA) a partir de la guía del reto, y revisado y probado con `npm test` y una prueba en navegador. Cada integrante debe declarar sus aportes en la tabla de aportes.
- **Gemini en la aplicación:** solo clasifica la urgencia y redacta un borrador para el asesor.
  - No fija precios: el precio sale siempre de la tabla `referencias`. Un borrador con cifras de dinero se descarta (`server/ai.js`).
  - Resiste la manipulación: las notas del cliente se envían como datos delimitados, la urgencia se valida contra una lista cerrada y el asesor confirma antes de enviar.
  - Privacidad: a Gemini no se envían nombre ni correo del cliente, solo datos de la cotización.
- **Ejemplos declarados y corregidos** (completar con casos reales del equipo, mínimo 3):
  1. _pendiente_
  2. _pendiente_
  3. _pendiente_
