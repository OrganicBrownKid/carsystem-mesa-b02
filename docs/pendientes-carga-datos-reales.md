# Pendientes · carga-datos-reales
- **Postgres:** `server/db/pg/` no existía al entregar. `server/db/migrations/400_expediente.sql` es DDL portable (sin AUTOINCREMENT); al crearse `server/db/pg/migrations/` copiarlo allí tal cual. Las semillas usan `db.tx`/`db.run` genéricos.
- **Integración:** `server/seed.js` llama primero a la semilla del expediente; `server/services/cotizaciones.js` (`catalogo`, `filtros`) ahora usa `compatibilidad`; `package.json` fija `DATOS_EJEMPLO=1` en `npm test`. Si otra rama reescribe esos archivos, conservar esos cambios.
- **Interfaz:** mostrar «284 vs 127» (`inventario_conteo`) en Inventario y `linea_base_historica` en el tablero (no tocé `public/`). `GET /api/reporte` aún no incluye la línea base.
- Correos `@expediente.invalid`: no se envía nada a esos clientes (no tienen consentimiento de seguimiento).
- Los CSV traen 22 publicaciones y 10 PQR (el enunciado decía 21 y 9); se cargaron todas.
