# Pendientes · UI del panel del administrador (rama `claude/lucid-darwin-37ta5g`)

Alcance: el panel interno (`/equipo/`): `public/equipo/index.html`, `public/css/panel.css`, `public/js/panel/*`. No se tocó `tokens.css` ni `componentes.css`.
Por pedido expreso del usuario, esta rama también trae la política de datos y el ingreso de la tienda, y el flujo de venta (servidor y página de aceptación). Se hicieron en ramas locales aparte y se unieron aquí; ver las secciones del final y `docs/pendientes-flujo-venta.md`.
La rama parte de `claude/keen-hamilton-2q3qkp` y ya incluye `claude/carrito-chat` (sección «Chats» del panel), según el orden de unión de `PARALELO.md`.

## Qué quedó
- Marca Carsystem en el panel (azul `#142C5A`, verde azulado `#18A49D` solo en indicadores, lienzo `#F3F5F9`), tomada de `docs/referencia/ui-referencia-tienda.png`.
- Los tokens compartidos se reasignan **solo dentro de `body.panel`** (bloque 1 de `panel.css`); la tienda no cambia.
- Barra lateral con marca, navegación desplazable y pie fijo; plegado a íconos con contadores; en celular, cajón con ☰ (inaccesible con `inert` mientras está cerrado).
- Inicio con tarjetas de acceso, Bandeja con tarjetas de lista, línea de tiempo en el detalle de la cotización, embudo en el Tablero, formularios en rejilla y un solo botón principal por pantalla.
- **Chats** en formato de mensajería: lista con búsqueda, pestañas Abiertas/Cerradas, avatar con iniciales y punto de «sin responder»; a la derecha, cabecera con cliente, estado, detalles de la cotización y acciones; burbujas por autor con separador por día; el resumen del asistente se ve como nota; redactor con Enter para enviar (Mayús + Enter, línea nueva). En celular, lista y conversación se alternan con «‹».
- **Cotizaciones** (lista): filtros en tarjeta con búsqueda y «Limpiar filtros», tabla con orden por columna, cliente con avatar, estado en dos niveles (insignia y detalle), copiar código, menú «⋯» por fila (ver detalles, responder en la bandeja, copiar código, cerrar), paginación de 10/20/50, «Exportar» (CSV para Excel) y «Columnas» visibles.
- **Ancho completo:** el contenido ya no se queda en 1200 px al centro; usa la pantalla hasta 1920 px y cada sección se reacomoda (consultas de contenedor) en portátil y celular.
- **Bandeja** en filas anchas: urgencia, cliente y tipo, código, canal, referencia y vehículo, monto, estado y acciones («Ver chat» si hay conversación abierta, «Responder»). La fila abierta despliega datos, precio por regla y el borrador de IA (`#borrador`, «Confirmar y enviar»).
- **Cartera RFM:** filtros (última compra y segmento), «Exportar datos», cuatro indicadores, mapa de segmentos (compras × días desde la última compra, una sola tinta), distribución por segmento y tabla con insignias.
- Pruebas: `npm test`, `tests/e2e-panel.js` y `tests/e2e-carrito.js` en verde.

## Para alinear con otras ramas
- **ui-marca:** cuando publique los tokens oficiales, alinear el bloque 1 de `panel.css` (es el único lugar con colores del panel). El sello «C» de la barra lateral es provisional: reemplazarlo por el logo oficial de `public/img/`. Si se incluye la fuente de marca en `--fuente`, el panel la hereda sola.
- **Tablero (`server/services/tablero.js`, ajeno):** algunos nombres de indicadores llegan sin tildes («Respuestas automaticas», «Conversion por segmento», «ROAS por campana», «Conversion por version A/B»).
- **Campana de avisos:** muestra bandeja y chats pendientes. Faltan «ROAS bajo el umbral» y «punto de reorden» (habría que consultar `/api/campanas/resumen` e `/api/inventario`; decidir si vale la pena en cada cambio de ruta).

## Chats y Cotizaciones (según las imágenes de referencia)
- **Coordinación:** `public/js/panel/chats.js` venía de `claude/carrito-chat` y aquí se reescribió solo su presentación (mismas rutas de la API, la misma consulta cada 8 s y los mismos selectores de `tests/e2e-carrito.js`). Si `carrito-chat` vuelve a cambiar ese archivo, al unir hay que conservar esta versión y llevarle el cambio.
- **No se incluyó de las imágenes**, a propósito: adjuntos, micrófono y emojis (regla del equipo: solo preguntas y sin archivos); «En línea» (no hay dato de presencia); «Llamar» y «Enviar por WhatsApp» (la API del panel no entrega el teléfono: vive en `clientes`); «Nueva cotización» (el panel no tiene ruta para crearlas: las pide el cliente con su autorización de la Ley 1581); «Editar» se cambió por «Responder en la bandeja», que es lo que existe.
- **API (ajena):** `GET /api/chats/:id` no devuelve `cotizacion_id`; «Ver cotización» la busca por código. Si el backend la incluye, el enlace queda directo. Para «Llamar» o WhatsApp, `GET /api/cotizaciones` tendría que traer `clientes.telefono`.
- **Exportar:** descarga lo filtrado en CSV (separador `;`, sin correos y con protección contra fórmulas). Por ser datos personales, gerencia debería confirmar quién puede exportar.
- **Columnas:** la preferencia dura la sesión de la página (no se usa `localStorage`, por la regla de seguridad del frontend).

## Bandeja y Cartera RFM (según las imágenes de referencia)
- **Bandeja, no incluido:** pestañas «En proceso» e «Historial de compras», etiquetas «Compra / Pedido», «Registrar compra», «Falta pago», «Llamar» y la barra de avance: el sistema no maneja compras ni pedidos en el panel, no entrega el teléfono y no hay un dato de avance que medir. Si se agregan, la fila ya tiene la columna de estado y la de acciones para mostrarlos.
- **Cartera, no incluido:** las minigráficas de tendencia de los indicadores, porque `/api/rfm` no trae historia por periodo. El filtro «Compraron en 30/90 días» filtra clientes por días desde la última compra; no cambia la ventana del cálculo.
- **Mapa de segmentos:** las celdas siguen las reglas de `server/services/rfm.js` (`SEG_MAPA` en `public/js/panel/conectado.js`). Si cambian las reglas, hay que cambiar ese mapa.
- **Textos de la API:** las reglas de cada segmento llegan sin tildes («Compro en los ultimos 30 dias…»); se muestran en el aviso del filtro y en la ayuda de cada barra. Conviene corregirlas en el servicio.

## Ventas (flujo después de la cotización)
- **Panel «Ventas»** (`public/js/panel/ventas.js`), entre Cotizaciones y Chats. El contador suma las ventas esperando pago y las pagadas por despachar; la campana avisa las pagadas por despachar.
  Tiene indicadores (por cobrar, por despachar, despachadas, vendido), pestañas por etapa con búsqueda y filas anchas que se reacomodan. Cada fila muestra cliente y código, productos, total, cómo aceptó, el avance en 3 pasos y la acción («Confirmar pago» o «Despachar»).
- **Buzón:** al abrir «Ventas» se revisa Gmail (como máximo cada 2 minutos, en memoria) y con el botón «Revisar correo». El cron de Vercel gratuito solo corre una vez al día. Con `MAIL_MODE=log` aparece «Simular respuesta del cliente».
- **Métodos de pago:** gerencia los edita y el asesor solo los ve. Empiezan vacíos; si no hay ninguno, el cliente recibe «Un asesor le enviará los datos de pago».
- **Detalle de la cotización:** con venta, la línea de tiempo muestra Aceptada, Pago confirmado y Despachada (el cierre como ganada va en el paso del pago). Sin venta y con la cotización respondida, aparece «Registrar aceptación» (nota obligatoria, queda como evidencia).
- **Abierto:** con una venta en curso se oculta «Cerrar cotización», porque cerrarla como perdida dejaría la venta trabada y no hay ruta para cancelar una venta (`cancelada` existe en la tabla, pero sin endpoint). Falta decidir quién cancela y si se avisa al cliente.

- **Prueba de punta a punta:** `node tests/e2e-venta.js` recorre con la interfaz real la casilla de la política, el correo de la cotización con el enlace, la aceptación por botón, por respuesta (simulada) y por el asesor, el correo de pagos, la confirmación del pago, el despacho con guía y el estado público. Está en verde.
  Se corrigió que la simulación de respuesta borraba los saltos de línea: un «ACEPTO» que solo estaba en el texto citado contaba como aceptación. La lectura real de Gmail no tenía el problema.

## Política de datos e ingreso de la tienda
- `public/tienda/legal.html#politica` tiene el texto completo de la versión 1.0, cotejado palabra por palabra con el que entregó el usuario. Solo se agregaron el índice y las anclas `#politica-1` … `#politica-15` y `#politica-aceptacion`.
- El cuadro «Ingresar» de la tienda (`public/js/tienda/base.js`) tiene la casilla obligatoria «He leído y acepto la Política de tratamiento de datos personales», debajo del botón. Sin marcarla no se intenta el ingreso. Al ingresar, `POST /api/politica/aceptar` guarda el consentimiento con la versión.
- **Para completar antes de publicar:** «[Fecha de aprobación]» y «[Número Corporativo]» siguen como marcadores en la política. Falta decidir si se quita el aviso «Texto provisional» de la página legal.
- El ingreso del panel (`/equipo/`) no pide la casilla: es para el equipo, no para clientes.
- `tests/e2e-tienda.js` falla en la línea 27 (espera una tarjeta sin existencias). Ya fallaba antes de estos cambios, en `d5b1e41`.
