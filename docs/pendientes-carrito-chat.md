# Pendientes de carrito-chat

- **Tiempo de primera respuesta del tablero**: el chat guarda `conversaciones.primera_respuesta_en`; no se integró a `services/tablero.js` (indicadores existentes intactos). Falta definir si cuenta frente a `minutos_primera_respuesta` del histórico.
- **Rate limit en memoria**: igual que el resto (ver docs/seguridad.md), en serverless cada instancia lleva su cuenta. El polling del chat tiene 200 peticiones/10 min por IP y conversación.
- **Seguimientos y RFM** (`services/seguimiento.js`, `rfm.js`, tablero) siguen leyendo la 1.ª línea (`cotizaciones.referencia_id/cantidad`); el `total` sí suma todas las líneas.
- **Notificación al asesor** de chats nuevos: solo contador en el menú "Chats" (se actualiza al navegar); sin push ni correo.
- Cuenta de cliente: el chat se abre con el correo de la cotización o con sesión de cliente del mismo correo; no hay lista de chats propios para el cliente.
- Con `AI_MODE=gemini` el asistente no se probó contra la API real (sin clave en el entorno); las pruebas simulan la respuesta.
- **Chat sin cotización**: las conversaciones del asistente no tienen cliente identificado (sin nombre ni correo, por pedido); el asesor responde solo dentro del chat y el cliente lo ve mientras conserve la pestaña (el pase vive en `sessionStorage`). Migración 601 relaja `cotizacion_id` en Postgres; en SQLite se editó la 600 (bases locales ya migradas deben recrearse).
- El tope diario de Gemini es en memoria por instancia (en Vercel cada instancia lleva su cuenta); para un tope global estricto haría falta una tabla. El modelo (`GEMINI_MODEL`) lo fija el coordinador en `config.js`.
- Prueba real contra Gemini: no se hizo (la suite usa mock y `fetch` simulado).
