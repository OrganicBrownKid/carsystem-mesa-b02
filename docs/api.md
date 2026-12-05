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

## politica
Casilla obligatoria «He leído y acepto la Política de tratamiento de datos personales» en el cuadro «Ingresar» de la tienda (texto completo en `/tienda/legal.html#politica`, con anclas `#politica-1` … `#politica-15` y `#politica-aceptacion`). Migración `710_politica.sql` (SQLite y Postgres): columna `consentimientos.version` (las filas anteriores quedan en `NULL`).

| Método y ruta | Rol | Descripción |
|---|---|---|
| `POST /api/politica/aceptar` | cualquier sesión (20/15 min) | `{version: '1.0'}` → `{ok: true, registrado, version}`. Con cliente: guarda un consentimiento `datos` aceptado con `version`, IP y fecha, y audita `aceptar_politica`; si la última autorización de datos ya es esa versión y sigue vigente, no repite la fila (`registrado: false`). Equipo (asesor, gerencia) sin ficha de cliente: `registrado: false`, sin guardar. 401 sin sesión; 400 si la versión no es una publicada |

El navegador llama a esta ruta **después** de un ingreso correcto y no espera más de 4 s: si falla, el ingreso sigue. Sin la casilla marcada el cuadro no llama a `/api/auth/login` (mensaje de error, foco en la casilla y `aria-invalid`). Si la política cambia, subir la versión en `server/routes/politica.js` (`VERSIONES`) y en `public/js/tienda/base.js` (`POLITICA`).

## flujo-venta
Venta posterior a la cotización: **aceptación → pago confirmado por el asesor → despacho**. Migración `700_venta.sql` (SQLite y Postgres): tablas `ventas` (una por cotización, `estado`: `esperando_pago` · `pagada` · `despachada` · `cancelada`; `aceptada_via`: `enlace` · `correo` · `asesor`), `metodos_pago` (**vacía**: la llena gerencia) y `buzon_procesados` (cada respuesta de correo leída, nunca se reprocesa). Servicios `server/services/venta.js` y `server/services/buzon.js`; rutas `server/routes/venta.js`.

**Cómo llega la aceptación (lo que pase primero):**
- **Enlace del correo.** Los dos correos con precio (respuesta automática y respuesta del asesor) terminan con `${PUBLIC_URL}/tienda/aceptar.html?t=TOKEN` y «o responda este correo con la palabra ACEPTO». `TOKEN` = `<id base36>.<vence base36>.<HMAC-SHA256(SESSION_SECRET)>`; vence con la vigencia de la cotización. **El GET nunca acepta** (los antivirus de correo abren los enlaces): acepta solo el botón «Confirmo que acepto la cotización» (POST).
- **Respuesta al correo.** El lector IMAP de Gmail toma los no leídos de los últimos 14 días (sin marcarlos como leídos), quita el texto citado (líneas con `>`, «El … escribió:», «On … wrote:», «De:»/«-----Mensaje original-----»), busca el código `CS-XXXXXX` en el asunto o el texto, exige que el **remitente sea el correo de la cotización** y la palabra **«acepto»** (sin tildes ni mayúsculas; «no acepto» / «no la acepto» = rechazo). Con DMARC fallido no acepta.
- **El asesor** la registra desde el panel con una nota (evidencia).

Aceptar es **idempotente** (una sola venta y un solo correo de pago por cotización) y solo procede con la cotización `respondida_auto`/`respondida_asesor`, no cerrada y vigente (si no: 409). Al aceptar se envía al cliente el correo con los **medios de pago activos** y «Quedamos atentos a su pago»; sin medios configurados: «Un asesor le enviará los datos de pago en breve». **Confirmar el pago** cierra la cotización como `ganada` con motivo `venta_concretada` (reutiliza `cerrar`: descuenta existencias por línea, RFM y tablero la cuentan) y avisa al cliente; si no hay existencias: 409 y la venta sigue `esperando_pago`. **Despachar** exige `pagada` y envía transportadora y guía. Todos los correos quedan en `correos`; auditoría `aceptar_cotizacion`, `confirmar_pago`, `despachar`, `metodos_pago`.

| Método y ruta | Rol | Descripción |
|---|---|---|
| `GET /api/venta/token/:token` | público (60/10 min) | Resumen **sin correo ni nombre**: `{codigo, lineas:[{referencia,marca,linea,anio,cantidad,precio_unitario,subtotal}], total, vigencia_hasta, aceptada, venta_estado, aceptada_en, aceptable, motivo, metodos}` (`metodos` solo si ya está aceptada; `motivo` si no se puede aceptar). 400 enlace alterado · 410 vencido (si ya estaba aceptada, responde 200) · **nunca acepta** |
| `POST /api/venta/aceptar` | público (20/10 min) | `{token}` → `{codigo, estado, metodos:[{nombre,detalle}], mensaje}`. Vía `enlace`; evidencia: botón + IP. 400 · 409 (pendiente, cerrada o vencida) · 410 |
| `GET /api/venta/estado/:codigo` | público (60/10 min) | `{codigo, estado: sin_aceptar\|esperando_pago\|pagada\|despachada\|cancelada, aceptada_en, pago_confirmado_en, despachado_en, transportadora, guia}`. Sin datos personales ni montos |
| `GET /api/ventas?estado=esperando_pago\|pagada\|despachada\|cancelada\|todas` | asesor, gerencia | Por defecto `todas` (máx. 300, más recientes primero). Filas: `id, cotizacion_id, codigo, cliente, total, vigencia_hasta, estado, aceptada_en, aceptada_via, aceptada_evidencia` (extracto ≤ 160), `pago_confirmado_en, pago_metodo, pago_referencia, pago_nota, pago_confirmado_por, despachado_en, transportadora, guia, despachado_por, lineas:[{referencia_id,codigo,nombre,marca,linea,anio,cantidad,precio_unitario,subtotal}]`. **Sin `email`** |
| `POST /api/ventas/:cotizacionId/aceptar` | asesor, gerencia | `{nota}` (**obligatoria**, 3–500; queda como evidencia «Registrada por <usuario>: <nota>») → `{codigo, estado, ya, venta_id, metodos}`. Vía `asesor` |
| `POST /api/ventas/:id/pago` | asesor, gerencia | `:id` = id de la **venta**. `{metodo (2–80), referencia? (≤120), nota? (≤500)}` → `{ok, estado:'pagada', correo}`. 409 si ya estaba pagada, cancelada, la cotización se cerró como perdida o no hay existencias |
| `POST /api/ventas/:id/despacho` | asesor, gerencia | `{transportadora (2–80), guia (2–60)}` → `{ok, estado:'despachada', correo}`. 409 si no está `pagada` o ya se despachó |
| `POST /api/ventas/revisar-buzon` | asesor, gerencia | Lee Gmail ahora → `{revisados, aceptadas, modo:'log'\|'smtp', imap:true\|false}`. Con `MAIL_MODE=log` (o sin credenciales, o `MAIL_IMAP=false`) responde **200** `{revisados:0, aceptadas:0, modo:'log', imap:false}`. 502 si Gmail rechaza la conexión |
| `GET /api/ventas/revisar-buzon` | cron (`Authorization: Bearer ${CRON_SECRET}`) | Igual que el anterior; lo llama el cron diario de Vercel. Sin `CRON_SECRET` (≥ 24 caracteres): 404; Bearer distinto: 401 |
| `POST /api/ventas/simular-respuesta` | asesor, gerencia; **solo `MAIL_MODE=log`** (si no: 404) | `{codigo, texto, de?}` (por defecto `de` = correo de la cotización) → `{resultado, aceptada, codigo}`. Pasa por el mismo análisis que un correo real. `resultado`: `aceptada` · `ya_aceptada` · `rechazo` · `sin_acepto` · `sin_codigo` · `codigo_desconocido` · `remitente_distinto` · `no_aceptable` · `autenticacion_fallida` · `repetido` |
| `GET /api/ventas/metodos-pago` | asesor, gerencia | `{modo:'log'\|'smtp', metodos:[{id, nombre, detalle, activo, orden}]}` |
| `PUT /api/ventas/metodos-pago` | gerencia | Reemplaza la lista: `[{nombre (2–60), detalle (2–300), activo}]` (o `{metodos:[…]}`), máx. 10; el orden es el de la lista → mismo formato que el GET |

**Revisión del buzón:** en el servidor local (proceso largo) cada `BUZON_MINUTOS` (5 por defecto). En Vercel (plan gratuito, cron solo diario) hay un cron diario a las 8:00 (hora de Colombia) y **el panel revisa al abrir «Ventas» y con el botón «Revisar correo»** (`POST /api/ventas/revisar-buzon`).
