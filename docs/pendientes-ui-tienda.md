# Pendientes de `claude/ui-tienda`

Endpoints que la tienda espera y que aún no existen en la base (hoy muestra estado vacío, sin inventar datos). Los nombres están en `public/js/tienda/` y se cambian en un solo sitio por pantalla:

| Pantalla | Endpoint esperado | Archivo |
|---|---|---|
| Ficha (descripción) | `GET /api/catalogo/:id` (si no existe usa la lista de `/api/catalogo`) | `ficha.js` |
| Oferta de inauguración | `GET /api/oferta` → `{titulo, hasta}` | `catalogo.js` |
| Mis cotizaciones | `GET /api/mis-cotizaciones` | `mis.js` |
| Preguntas frecuentes | `GET /api/faq` → `[{pregunta, respuesta}]` | `ayuda.js` |
| PQR | `POST /api/pqr {nombre,email,tipo,mensaje,acepta_ley1581}` | `ayuda.js` |
| Mi cuenta | `GET /api/cuenta` → `{autorizaciones:[{id,nombre,fecha,activa}]}`; `DELETE /api/cuenta/autorizaciones/:id` | `cuenta.js` |

Cambios de backend necesarios (no editados aquí):
- `validate.js`: `CANALES` hoy es `web|whatsapp|telefono|presencial|otro`; el formulario envía además `instagram`, `facebook` y `referido` (canales pedidos por la skill). Hasta que se agreguen, esos tres devuelven 400.
- `POST /api/baja`: debe aceptar `{token}` (enlace firmado) además de `{codigo}`; `baja.html` envía `token` si la URL trae `?t=`.
- `POST /api/solicitudes` ignora `telefono`; debe guardarlo.
- Los correos de seguimiento aún enlazan `baja.html?c=<codigo>`: compatible, pero conviene pasar a `?t=`.
- `tienda/legal.html` es texto provisional: Contenidos/legal entregan el definitivo.
