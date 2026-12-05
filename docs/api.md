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

## precios-datos
Precio = base → regla por `tipo_cliente` → regla por `segmento` → oferta vigente; nunca baja de `costo × (1 + margen_minimo %)` (si lo rompe, se aplica el mínimo y `piso_aplicado: true`). La IA no interviene. `porcentaje` negativo = descuento, positivo = recargo.

| Método y ruta | Rol | Descripción |
|---|---|---|
| `GET /api/catalogo/:id` | público | Ficha: `id, codigo, marca, linea, anio, nombre, precio, descripcion, foto, disponible, existencias_bajas` (sin existencias exactas). 404 si no existe; si `:id` no es numérico pasa a `/catalogo/filtros` |
| `GET /api/reglas-precio` | gerencia | Lista de reglas |
| `POST /api/reglas-precio` · `PUT /api/reglas-precio/:id` | gerencia | `{tipo (tipo_cliente\|segmento\|oferta), aplica_a, porcentaje, fecha_inicio?, fecha_fin?, activa?}`. En ofertas `aplica_a` = `todas`, código o marca |
| `GET /api/parametros` · `PUT /api/parametros` | gerencia | `margen_minimo` (%), `dias_vigencia`, `plazo_seguimiento_min`, `umbral_roas`, `costo_max_venta` (envíe solo los que cambian) |
| `PUT /api/referencias/:id/precio {precio}` | gerencia | 400 explicando el margen mínimo si el precio queda por debajo del piso |
| `PUT /api/referencias/:id/costo {costo}` | gerencia | Igual validación contra el precio actual |
| `GET /api/precio/simular?referencia_id&tipo_cliente?&segmento?&fecha?` | gerencia | `{precio_base, precio, costo, margen_minimo, piso, piso_aplicado, pasos[]}` |

Todos los cambios quedan en `auditoria`. Al cerrar una cotización como ganada se inserta un `movimientos_inventario` (`tipo: venta`, `cantidad` negativa) en la misma transacción.
Carga de datos: `node scripts/cargar-csv.js <referencias|campanas> archivo.csv [--db ruta]` (columnas por nombre; el mapeo de alias está en `server/services/cargaCsv.js`).
