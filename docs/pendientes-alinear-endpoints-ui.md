# Pendientes de `claude/alinear-endpoints-ui`

Hecho: la tienda y el panel usan los endpoints reales de `docs/api.md`; `GET /api/oferta` (`server/routes/oferta.js`, responde 404 si no hay oferta vigente); cierre con `venta_cruzada`; login general rechaza `activo = 0`; ajuste de existencias registra `movimientos_inventario` tipo `ajuste`; `crear` lee `dias_vigencia` de `parametros`.

## Cambios que requieren `server/db/` (no editado aquí)
- `cotizaciones.canal` tiene `CHECK (canal IN ('web','whatsapp','telefono','presencial','otro'))` en `schema.sqlite.sql`. La tienda ofrece además Instagram, Facebook y Referido; hoy `formulario.js` los envía como `otro` (se pierde el detalle). Para guardarlos: ampliar el CHECK (y `validate.js` `CANALES`, que ya no sería suficiente por sí solo) y quitar el mapa `CANAL_API` del formulario.
- `telefono` de `POST /api/solicitudes` se ignora en cotizaciones (la cuenta sí lo guarda al registrarse).

## Otros
- Crear la primera versión de prompt desde el panel exige ocho casos de prueba: la pantalla solo permite crear versiones nuevas a partir de la última (copia sus casos).
- Los correos de seguimiento enlazan `baja.html?c=<codigo>`; `?t=<token>` ya funciona en la página.
- `tienda/legal.html` sigue siendo texto provisional.
