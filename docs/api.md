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

## seguimiento-gerencia
Correo en modo log por defecto (`MAIL_MODE=log`). Enlaces de baja: `/baja.html?t=<token>`.

| Ruta | Rol | Descripción |
|---|---|---|
| `POST /api/baja {token}` (o `{codigo}`) | público | Baja con enlace firmado (HMAC). Token inválido → 400. Detiene todos los recordatorios |
| `POST /api/cotizaciones/:id/seguimiento` | asesor/gerencia | Máx. 2 por cotización, con autorización y sin baja; versión A/B al azar y guardada |
| `GET /api/tablero` | asesor/gerencia | `indicadores[9]` (`id,nombre,valor,unidad,linea_base,meta,cumple,estado: en_meta\|bajo_meta\|sin_meta\|sin_datos,nota`), `por_segmento`, `por_campana` (ROAS, costo por venta, `escenario_menos_20`), `ab {versiones, ganadora}`, `inventario` |
| `GET /api/reporte` (`X-Report-Token`) | Power BI | Lo del tablero + `cotizaciones[]` (tiempo_respuesta_min, estado, canal, campana, segmento, version_ab, recuperada, venta_cruzada), `campanas[]`, `inventario_detalle[]`. Sin datos personales |
| `GET /api/rfm` | gerencia | `{clientes[{email,nombre,recencia_dias,frecuencia,valor,segmento}], segmentos[{segmento,clientes,valor,regla}]}` |
| `GET /api/campanas/resumen` | gerencia | Inversión, ventas, ROAS, umbral, costo por venta, costo máximo, escenario −20 %; dispara alerta por correo si el ROAS < umbral |
| `PUT /api/campanas/:codigo/parametros {canal?, umbral_roas?, costo_max_venta?}` | gerencia | Parámetros de campaña |
| `GET /api/admin/usuarios` · `POST {usuario,nombre,rol: asesor\|gerencia,clave}` · `PUT /api/admin/usuarios/:id {rol?, activo?}` | gerencia | Usuarios; desactivar impide el ingreso |
| `GET /api/admin/auditoria?usuario&desde&hasta&accion` | gerencia | Fechas `YYYY-MM-DD` o ISO; cada fila trae `detalle`, `antes`, `despues` |
| `GET /api/admin/respaldos` · `GET /api/admin/respaldos/:archivo` | gerencia | Listar y descargar (crear: `POST /api/admin/respaldo`) |
| `GET/PUT /api/admin/configuracion` | gerencia | `plazo_seguimiento_min` (def. 1440), `umbral_roas`, `costo_max_venta`, `correo_gerencia`, `meta_<indicador>`. Claves secretas: nunca |
| `POST /api/admin/tareas/ejecutar` | gerencia | Envía recordatorios vencidos y evalúa alertas de ROAS (invocable también desde un cron externo) |
