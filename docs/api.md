# API (contrato corto)

Todo en JSON. Errores: `{ "error": "mensaje" }`. Los cambios requieren `Content-Type: application/json`.

## Público
| Método y ruta | Descripción |
|---|---|
| `GET /api/catalogo?marca&linea&anio&q` | Referencias con precio y `disponible` (sin inventario exacto) |
| `GET /api/catalogo/filtros` | Combinaciones marca/línea/año |
| `POST /api/solicitudes` | Crea cotización: `nombre, email, tipo_cliente (taller_recurrente\|taller_credito\|particular), canal (web\|whatsapp\|telefono\|presencial\|otro), campana?, referencia_id, cantidad, notas?, acepta_ley1581 (true), acepta_seguimiento?` |
| `GET /api/solicitudes/:codigo` | Estado público (sin datos personales) |
| `POST /api/baja` | `{codigo}` — baja del seguimiento |

## Sesión
`POST /api/auth/login {usuario, clave}` · `POST /api/auth/logout` · `GET /api/auth/me`

## Equipo (rol `asesor` o `gerencia`)
| Ruta | Descripción |
|---|---|
| `GET /api/cotizaciones?estado=abiertas\|pendiente_asesor\|respondida_auto\|respondida_asesor\|cerrada` | Lista, urgentes primero |
| `POST /api/cotizaciones/:id/responder {mensaje}` | El asesor confirma el borrador y se envía el correo |
| `POST /api/cotizaciones/:id/cerrar {resultado: ganada\|perdida, motivo}` | Ganada descuenta existencias |
| `POST /api/cotizaciones/:id/seguimiento` | Máx. 2, con autorización y sin baja; alterna versión A/B |
| `GET /api/tablero` · `GET /api/inventario` · `GET /api/motivos` | Lectura |

## Solo gerencia
`PUT /api/referencias/:id/precio {precio}` · `PUT /api/referencias/:id/existencias {existencias, motivo}` · `GET /api/campanas` · `PUT /api/campanas/:codigo {nombre, costo}` · `GET /api/auditoria` · `POST /api/admin/respaldo`

## Power BI
`GET /api/reporte` con cabecera `X-Report-Token` → mismo JSON del tablero (solo lectura). Deshabilitado si `REPORT_TOKEN` está vacío.

## Códigos
400 validación · 401 sin sesión · 403 sin permiso · 404 no existe · 409 conflicto de estado · 415 tipo de contenido · 429 demasiados intentos.
