# Pendientes · UI del panel del administrador (rama `claude/lucid-darwin-37ta5g`)

Alcance: solo el panel interno (`/equipo/`). Archivos tocados: `public/equipo/index.html`, `public/css/panel.css`, `public/js/panel/*`. **No se tocó la tienda** ni `tokens.css` / `componentes.css`.
La rama parte de `claude/keen-hamilton-2q3qkp` y ya incluye `claude/carrito-chat` (sección «Chats» del panel), según el orden de unión de `PARALELO.md`.

## Qué quedó
- Marca Carsystem en el panel (azul `#142C5A`, verde azulado `#18A49D` solo en indicadores, lienzo `#F3F5F9`), tomada de `docs/referencia/ui-referencia-tienda.png`.
- Los tokens compartidos se reasignan **solo dentro de `body.panel`** (bloque 1 de `panel.css`); la tienda no cambia.
- Barra lateral con marca, navegación desplazable y pie fijo; plegado a íconos con contadores; en celular, cajón con ☰ (inaccesible con `inert` mientras está cerrado).
- Inicio con tarjetas de acceso, Bandeja con tarjetas de lista, línea de tiempo en el detalle de la cotización, embudo en el Tablero, formularios en rejilla y un solo botón principal por pantalla.
- Pruebas: `npm test`, `tests/e2e-panel.js` y `tests/e2e-carrito.js` en verde.

## Para alinear con otras ramas
- **ui-marca:** cuando publique los tokens oficiales, alinear el bloque 1 de `panel.css` (es el único lugar con colores del panel). El sello «C» de la barra lateral es provisional: reemplazarlo por el logo oficial de `public/img/`. Si se incluye la fuente de marca en `--fuente`, el panel la hereda sola.
- **Tablero (`server/services/tablero.js`, ajeno):** algunos nombres de indicadores llegan sin tildes («Respuestas automaticas», «Conversion por segmento», «ROAS por campana», «Conversion por version A/B»).
- **Campana de avisos:** muestra bandeja y chats pendientes. Faltan «ROAS bajo el umbral» y «punto de reorden» (habría que consultar `/api/campanas/resumen` e `/api/inventario`; decidir si vale la pena en cada cambio de ruta).
