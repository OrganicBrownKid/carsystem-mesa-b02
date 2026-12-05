# Pendientes · UI del panel del administrador (rama `claude/lucid-darwin-37ta5g`)

Alcance: solo el panel interno (`/equipo/`). Archivos tocados: `public/equipo/index.html`, `public/css/panel.css`, `public/js/panel/*`. **No se tocó la tienda** ni `tokens.css` / `componentes.css`.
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
