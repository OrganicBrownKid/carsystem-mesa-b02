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

## cuentas-pqr-ia
Rama `claude/cuentas-pqr-ia`. Rol nuevo `cliente` (la sesión usa la misma cookie; las rutas del equipo devuelven 403 a un cliente). `GET /api/auth/me` devuelve `{usuario, nombre, rol}`. IA y correo en modo simulado por defecto.

### Cuenta del cliente
| Ruta | Descripción |
|---|---|
| `POST /api/cuenta/registro` | `{nombre, email, clave (8+, letras y números), telefono?, tipo_cliente?, acepta_ley1581: true}` → 201 y abre sesión. 409 si el correo ya tiene cuenta |
| `POST /api/cuenta/login` | `{email, clave}` → `{usuario, nombre, rol:'cliente'}` (10 intentos por 15 min) |
| `POST /api/auth/logout` | Cierra sesión (existente) |
| `GET/PUT /api/mi-cuenta` | Mis datos; PUT acepta `nombre, telefono, tipo_cliente` |
| `GET /api/mis-cotizaciones` | Solo las del cliente. Cada una: `codigo, referencia, marca, linea, anio, cantidad, estado (en_revision\|respondida\|vencida\|ganada\|perdida), creada_en, vigencia_hasta, precio_unitario, total` (precio `null` si sigue en revisión) |
| `GET /api/mis-cotizaciones/:codigo` | Lo anterior + `linea_de_tiempo: [{evento: solicitada\|respondida\|cerrada, fecha, origen?, resultado?}]`. 404 si no es suya |
| `GET /api/mis-consentimientos` | `{vigentes: [{tipo: datos\|seguimiento, aceptado, fecha, fecha_baja}], historial}` |
| `POST /api/mis-consentimientos/:tipo/retirar` | `:tipo` = `datos` o `seguimiento`. Retirar seguimiento detiene los recordatorios; retirar datos retira también el seguimiento. Devuelve el mismo JSON que el GET |
| `GET /api/mis-pqr` | PQR del cliente con su respuesta |

Al crear una cotización (`POST /api/solicitudes`) se vincula al cliente (por correo) y se guardan **dos** consentimientos separados: `datos` (obligatorio, `acepta_ley1581`) y `seguimiento` (`acepta_seguimiento`, sin marcar por defecto).

### Ayuda y PQR
| Ruta | Rol | Descripción |
|---|---|---|
| `GET /api/ayuda/preguntas` | público | `[{id, pregunta, respuesta}]` activas de la base de conocimiento (12 sembradas) |
| `POST /api/pqr` | público | `{nombre, email, tipo: peticion\|queja\|reclamo\|sugerencia, texto (10-1000), acepta_ley1581: true}` → 201 `{numero, mensaje}`. Entra siempre, con o sin IA |
| `GET /api/pqr?estado=pendiente\|respondida\|todas` | asesor | Bandeja, urgentes primero: `id, tipo, nombre, texto, urgencia_ia, razon_ia, estado, creada_en` |
| `GET /api/pqr/:id` | asesor | Detalle con `borrador_ia` e `ia_fuente` (`mock\|gemini\|gemini_descartado\|sin_ia`) |
| `POST /api/pqr/:id/responder` | asesor | `{mensaje?}` — si se omite se usa el borrador. `{{nombre}}` se reemplaza; envía correo |

### Contenidos e IA (solo gerencia, salvo `/ayuda/preguntas`)
| Ruta | Descripción |
|---|---|
| `GET/POST /api/conocimiento` · `PUT/DELETE /api/conocimiento/:id` | Base de conocimiento `{pregunta, respuesta, activa}`. La respuesta no admite cifras de dinero |
| `GET/POST /api/prompts` · `GET /api/prompts/:id` | Versiones: `{texto, casos_prueba: [8 × {nombre, tipo, texto, urgencia} o {…, ataque: true}]}`; cada POST crea la versión siguiente (inactiva) |
| `POST /api/prompts/:id/activar` | Deja esa versión como la única activa |
| `POST /api/prompts/:id/probar` | Corre sus ocho casos y devuelve `{version, aciertos, total, detalle}` |

La cotización sin existencias guarda además `urgencia`, `razon_ia`, `borrador` e `ia_fuente`. Medición de la IA: `docs/ia.md` (`node scripts/medir-ia.js`).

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

## carga-datos-reales
Al arrancar, `server/seeds/expediente.js` carga los 9 CSV de `data/expediente/` solo en las tablas vacías (idempotente). `DATOS_EJEMPLO=1` conserva los CSV de ejemplo de `data/` (lo usa `npm test` para las pruebas antiguas).

- **Referencias:** `sku`→`codigo`, `precio_cop`→`precio`, `costo_promedio_cop`→`costo`, `stock_fisico`→`existencias`, `stock_minimo`→`punto_reorden`. `marca` es la del repuesto; el texto de compatibilidad queda en `descripcion`.
- **Compatibilidad:** tabla `compatibilidad` (una fila por vehículo: `marca, linea, anio_desde, anio_hasta`). `GET /api/catalogo?marca&linea&anio` y `GET /api/catalogo/filtros` operan sobre los **vehículos** compatibles (el año cuenta si cae en el rango). Una referencia sin filas (p. ej. «Varios modelos») se filtra por sus columnas `marca/linea/anio`.
- **Inventario:** tabla `inventario_conteo` (`stock_registrado` 284, `stock_fisico` 127, `diferencia` −157, ubicación, reposición, proveedor).
- **Clientes:** `clientes` (Taller con crédito → `taller_credito`; Taller de contado → `taller_recurrente`; Particular → `particular`; correo `cNNN@expediente.invalid`, el expediente no trae correo) + `clientes_expediente`. `autoriza_tratamiento_datos = Sí` crea el consentimiento `datos`; «No registrado» no crea ninguno.
- **Campañas:** `campanas` (`codigo`=`campana_id`, `costo`=`inversion_cop`) + `historico_campanas` (métricas de plataforma).
- **Históricos:** `historico_cotizaciones|ventas|interacciones|publicaciones|pqr`.
- **`GET /api/tablero` → `linea_base_historica`** (separada de `indicadores`, que siguen midiendo lo actual): `cotizaciones {total, ganadas, perdidas, tasa_cierre (45,8), con_canal, mediana_horas_respuesta}`, `interacciones {mediana_minutos_primera_respuesta, mediana_minutos_envio_precio, con_campana}`, `conversion_por_segmento[]`, `por_campana[] {inversion, ingresos, roas, nota}` (ROAS nulo si la inversión es 0), `origen {cotizaciones_con_origen, ventas_con_origen}`, `inventario {stock_registrado, stock_fisico, diferencia}`.
## ciberseguridad
Anti-bot y 2FA. Se pueden apagar solo en pruebas con `ANTIBOT_ENABLED=false` / `OTP_ENABLED=false`. Detalle y pruebas en `docs/seguridad.md`.

| Ruta | Rol | Descripción |
|---|---|---|
| `GET /api/antibot` | público | `{session_id, pregunta}`. La respuesta correcta nunca sale del servidor; vence a los 120 s y sirve una sola vez (aunque se falle). Límite 40 por 10 min por IP |
| `POST /api/solicitudes`, `/api/pqr`, `/api/auth/login`, `/api/cuenta/login`, `/api/cuenta/registro` | público | Además de su cuerpo exigen `session_id` y `respuesta` (anti-bot). Si faltan o son malos → 400 `La verificación anti-bot es incorrecta o venció` |
| `POST /api/auth/login {usuario, clave, session_id, respuesta}` | público | Clientes: crea la sesión (cookie). **Equipo** (asesor/gerencia) con OTP activo: **no** crea sesión; responde `{requiere_otp: true, reto, expira_en_s: 60}` y envía un código de 6 dígitos por correo. Cuenta bloqueada por OTP → 429 |
| `POST /api/auth/otp {reto, codigo}` | público | Paso 2. Código correcto → cookie de sesión y `{usuario,nombre,rol}`. Incorrecto o vencido → 401; al 3.er fallo el código se invalida y el usuario queda bloqueado 5 min → 429. Un código sirve una sola vez |

Reglas transversales: cambios (`POST/PUT/PATCH/DELETE`) con `Origin` o `Sec-Fetch-Site` de otro origen → 403 (CSRF); el rol se lee de la base en cada petición (un cambio de rol o una baja aplica de inmediato); `GET /api/reporte` solo acepta el token en la cabecera `X-Report-Token` (no en la URL); sin CORS.

## carrito-chat
Cotización con varias referencias, asistente de IA y chat con el asesor. Migración `600_carrito_chat.sql` (SQLite y Postgres): tablas `cotizacion_items`, `conversaciones`, `mensajes`. El cliente solo envía ids y cantidades; **precios, margen mínimo y disponibilidad los calcula siempre el servidor** (`precio.js`).

| Método y ruta | Rol | Descripción |
|---|---|---|
| `POST /api/solicitudes` | público + anti-bot | Ahora admite `items: [{referencia_id, cantidad}]` (1–20 líneas, cantidad 1–1000; las repetidas se unen) **en lugar de** `referencia_id`/`cantidad` (el flujo de una referencia sigue igual). Crea UNA cotización con N líneas; `respondida_auto` solo si todas tienen existencias; si no, `pendiente_asesor`. Respuesta: igual que antes + `lineas` (N) cuando hay más de una. Las cotizaciones guardan además la 1.ª línea en `referencia_id/cantidad/precio_unitario` (compatibilidad) y el `total` suma todas |
| `GET /api/solicitudes/:codigo` | público | Añade `lineas: [{referencia, marca, linea, anio, cantidad, disponible, precio_unitario, subtotal}]` (precios `null` mientras está pendiente) |
| `POST /api/carrito/cotizar` | público (60/10 min) | `{items, tipo_cliente?}` → `{lineas:[{referencia_id,codigo,nombre,marca,linea,anio,cantidad,precio_unitario,subtotal,disponible}], total, todo_disponible, no_encontradas:[ids]}` |
| `POST /api/asistente/mensaje` | público (20/10 min por IP) | `{mensaje (1–300, solo palabras), historial?: [{rol: usuario\|asistente, texto}] (últimos 6), carrito?: [ids]}` → `{respuesta, sugerencias:[{id,nombre,marca,linea,anio,disponible}], necesita_asesor, fuente: mock\|reglas\|gemini\|bloqueado}`. **Solo preguntas**: 400 si trae códigos (de cotización, de catálogo o de programación), enlaces o símbolos `<>{}$` ; no hay subida de archivos (multipart → 415). Reglas locales primero (catálogo, pedir asesor, reclamo/garantía, negociación): Gemini solo para dudas de compatibilidad, con tope diario global (`ASISTENTE_TOPE_DIARIO`, 300) y `maxOutputTokens` 400. Gemini devuelve `{respuesta, necesita_asesor, agregar}`; con 429/5xx/timeout o respuesta con cifras/plazos/promesas se usa el respaldo local y `necesita_asesor: true` (nunca un error). `necesita_asesor` también es true si la referencia no está en el catálogo o está sin existencias |
| `POST /api/conversaciones/asistente` | público (5/10 min) | `{historial?, carrito?}` → `{id, pase, estado, mensajes}`. Abre un chat con el asesor **sin código ni correo**; el primer mensaje (sistema) es el resumen del chat con la IA y la lista actual. La conversación queda `destacada` (origen `asistente`, sin cotización) y sale primero en «Chats». Los mensajes del cliente también se validan como pregunta (≤ 500) |
| `POST /api/conversaciones` | público (15/10 min) | `{codigo, email?}` (+ cabecera `X-Chat-Pase` para reanudar). Abre o reanuda la conversación de la cotización. Exige **pase vigente**, el **correo de la cotización** o **sesión de cliente con ese correo** (403 si no). Devuelve `{id, pase, estado, mensajes}`. `pase` = `id.HMAC(SESSION_SECRET)`, verificado con `timingSafeEqual` |
| `GET /api/conversaciones/:id/mensajes?despues=N` | dueño (cabecera `X-Chat-Pase` o sesión) | Polling cada ~6 s solo con el chat abierto; 200/10 min. 404 si no es suya (no revela existencia) |
| `POST /api/conversaciones/:id/mensajes` | dueño | `{mensaje (1–1000)}` (30/10 min; 409 si está cerrada; máx. 500 mensajes) |
| `GET /api/chats?estado=abiertas\|cerradas` | asesor, gerencia | Lista con `sin_responder`, último mensaje y `primera_respuesta_en` |
| `GET /api/chats/:id` · `GET /api/chats/:id/mensajes?despues=N` | asesor, gerencia | Detalle (líneas de la cotización + mensajes) y mensajes nuevos |
| `POST /api/chats/:id/mensajes {mensaje}` | asesor, gerencia | Responde; fija `primera_respuesta_en` la primera vez. Auditoría `responder_chat` |
| `POST /api/chats/:id/cerrar` | asesor, gerencia | Cierra la conversación. Auditoría `cerrar_chat` |

`GET /api/cotizaciones` y `/api/mis-cotizaciones[/:codigo]` incluyen `lineas`. Al cerrar como ganada se descuentan las existencias **por línea** en una sola transacción (si una línea no alcanza: 409 y no se descuenta nada). `tiempo de primera respuesta` de los chats queda en `conversaciones.primera_respuesta_en` (no se integró al tablero para no tocar sus indicadores).

## claude/cotizaciones-dispositivo (cotizaciones de este dispositivo, sin sesión)
Cookie firmada `cs_cot` (HttpOnly, SameSite=Strict, Secure en producción, 90 días) con hasta 20 códigos de cotización, la más reciente primero; nunca nombres, correos ni precios. **Solo existe con el consentimiento `cs_cookies=todas`** (cookie legible que fija el aviso de la tienda). Sin consentimiento o con cookie alterada, las rutas responden como si no hubiera nada. No se usa la IP. Para clientes con sesión sigue valiendo `GET /api/mis-cotizaciones` (por cuenta); no se mezclan.

| Método y ruta | Descripción |
|---|---|
| `POST /api/solicitudes` | (existente) Si llega `cs_cookies=todas`, responde además `Set-Cookie: cs_cot=…` con el código nuevo al frente. Con `necesarias` o sin elección no crea ni actualiza `cs_cot` (y borra una vieja si existe); el resto no cambia |
| `GET /api/mis-cotizaciones-dispositivo` | Misma forma que `GET /api/mis-cotizaciones` (`codigo, referencia, marca, linea, anio, cantidad, estado, creada_en, vigencia_hasta, precio_unitario, total, lineas[]`), solo con los códigos de la cookie válida y en su orden. `[]` si no hay cookie, consentimiento o firma válida |
| `GET /api/mis-cotizaciones-dispositivo/:codigo` | Detalle con `linea_de_tiempo`, igual que `/api/mis-cotizaciones/:codigo`. **404** si el código no está en la cookie (o no hay consentimiento) |
| `DELETE /api/mis-cotizaciones-dispositivo` | «Olvidar este dispositivo»: `Set-Cookie: cs_cot=; Max-Age=0`. Responde `{ok:true}`. Pasa por la verificación de origen (CSRF) y queda en auditoría (`olvidar_dispositivo`, solo el número de códigos) |

Límites: GET 60/10 min, DELETE 20/10 min por IP. No requieren anti-bot. Las cotizaciones no se borran: siguen consultables por código (`GET /api/solicitudes/:codigo`) y por correo.
