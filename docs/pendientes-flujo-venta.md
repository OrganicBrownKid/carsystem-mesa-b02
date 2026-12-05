# Pendientes · flujo de venta (CHAT 2: servidor + página pública de aceptación)

Alcance: aceptación de la cotización (botón del enlace o respuesta «ACEPTO» al correo), pago confirmado por el asesor y despacho. **No se tocó** el panel (`public/equipo`, `public/js/panel`, `public/css/panel.css`), ni `base.js`, `legal.html` o `routes/politica.js`. Contrato de endpoints: `docs/api.md` → `## flujo-venta`.

## Archivos
- Nuevos: `server/db/migrations/700_venta.sql`, `server/db/pg/migrations/700_venta.sql`, `server/services/venta.js`, `server/services/buzon.js`, `server/routes/venta.js`, `public/tienda/aceptar.html`, `public/js/tienda/aceptar.js`, `public/css/venta.css`, `tests/venta.test.js`.
- Compartidos (cambio mínimo): `package.json` / `package-lock.json` (`imapflow`, `mailparser`), `vercel.json` (cron diario), `docs/api.md` (sección propia), `docs/despliegue.md` (variables).
- **Archivo de otra rama (`server/services/cotizaciones.js`), gancho mínimo:** una función `pieVenta` (carga diferida de `venta.js`, que a su vez usa `cotizaciones.js`) y `${pieVenta(...)}` antes de la firma «Carsystem» en los **dos** correos con precio: la respuesta automática de `crear` y la del asesor en `responder`. Nada más cambia. Al unir, si `cotizaciones.js` cambió esos cuerpos, conservar la línea del pie.

## Decisiones
- **El GET del enlace nunca acepta** (los antivirus abren los enlaces del correo); acepta el POST del botón. El token se firma con `SESSION_SECRET` y vence con la vigencia: si se rota el secreto, los enlaces enviados dejan de servir (el cliente aún puede responder «ACEPTO»).
- **Lector de Gmail:** lee los **no leídos** de los últimos 14 días sin marcarlos como leídos (el equipo los sigue viendo igual en Gmail); deduplica por `Message-ID` en `buzon_procesados`. Descarga solo los primeros 512 KB de cada mensaje y hasta 40 nuevos por revisión (cabe en los 30 s de Vercel). DMARC fallido → no acepta.
- **Postgres:** la migración 700 activa RLS en sus tres tablas, porque en una base donde `900_rls.sql` ya se aplicó las tablas nuevas quedarían sin RLS.
- `metodos_pago` queda **vacía**: mientras gerencia no la llene, el correo dice «Un asesor le enviará los datos de pago en breve. Quedamos atentos a su pago.»
- `/api/ventas` no devuelve `email` (pedido del coordinador). `GET/PUT /api/ventas/metodos-pago` responden `{modo, metodos}` (objeto, no lista) para que el panel sepa si mostrar «Simular respuesta».

## Para el panel (coordinador)
- Sección «Ventas»: al abrirla, `POST /api/ventas/revisar-buzon` y luego `GET /api/ventas`; botón «Revisar correo». Con `modo:'log'` mostrar «Simular respuesta del cliente» (`POST /api/ventas/simular-respuesta`); con `imap:false` y `modo:'smtp'` explicar que falta habilitar IMAP o las credenciales.
- `POST /api/ventas/:cotizacionId/aceptar` lleva el **id de la cotización**; `pago` y `despacho` llevan el **id de la venta** (`fila.id`). La `nota` de la aceptación del asesor es obligatoria (evidencia).
- Gerencia configura los medios de pago con `PUT /api/ventas/metodos-pago`.

## Pendientes y riesgos
- **Cancelar una venta:** el estado `cancelada` existe pero no hay endpoint. Si un asesor cierra como «perdida» una cotización con venta `esperando_pago` (por `/api/cotizaciones/:id/cerrar`), la venta queda colgada; confirmar su pago responde 409. Decidir si `cerrar` como perdida debe cancelar la venta o si se agrega `POST /api/ventas/:id/cancelar`.
- **Correos leídos antes de la revisión:** si alguien abre en Gmail una respuesta «ACEPTO» antes de que corra la revisión, deja de estar «no leída» y no se procesa. El asesor la registra con «Aceptar por el cliente». Alternativa: buscar por fecha sin filtrar por leídos (más mensajes por revisión).
- **Vigencia en la respuesta del asesor:** `responder` no renueva `vigencia_hasta`; si el asesor responde tarde, el enlace puede llegar ya vencido. Conviene renovar la vigencia al responder (en `cotizaciones.js`, rama ajena).
- **Tono de los correos existentes:** los cuerpos de `cotizaciones.js` tutean y van sin tildes («Tenemos disponible lo que buscas»); el pie nuevo y los correos de venta van con «usted» y tildes. Unificar cuando se revisen los textos de esa rama.
- **`/tienda/estado.html`** muestra el estado de la cotización, no el de la venta. Para mostrar «Esperando pago / Pagada / Despachada (guía)» la tienda puede consumir `GET /api/venta/estado/:codigo` (rama de la tienda).
- **Respuestas ambiguas:** «¿Si acepto, cuándo llega?» cuenta como aceptación; «no acepto el ítem 2, pero acepto el resto» cuenta como rechazo (lo revisa el asesor). Ajustar si el negocio lo pide.
- **Antivirus y botón:** el enlace de aceptación lleva el token en la URL; la página usa `Referrer-Policy: no-referrer` (cabecera global) y `noindex`.
- **Cron de Vercel:** el plan gratuito solo permite uno diario (13:00 UTC). Sin `CRON_SECRET` el endpoint del cron responde 404.

## Pruebas
- `npm test`: todo en verde, con `tests/venta.test.js` (token válido, vencido y alterado; aceptación idempotente y solo en estados válidos; análisis de respuestas: acepto, no acepto, citado, otro remitente, sin código, repetido, MIME real de Gmail con DMARC; pago → cotización ganada con `venta_concretada` y descuento de existencias; pago sin existencias revierte; despacho exige pagada; correos en `correos`; medios de pago por rol; cron con `CRON_SECRET`).
- `tests/venta.test.js` también pasa con `DB_ENGINE=pglite` (Postgres en memoria).
- La conexión real a Gmail por IMAP **no** se probó (no hay credenciales en este entorno): se probó el análisis del mensaje con un MIME de Gmail construido a mano.
