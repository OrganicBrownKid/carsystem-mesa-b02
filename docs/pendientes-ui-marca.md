# Pendientes · rama `claude/ui-marca`

## Diferencias conocidas con la referencia (`docs/referencia/ui-referencia-tienda.png`)

Comparación lado a lado: `docs/referencia/capturas/comparacion-referencia-vs-actual.webp`.

1. **Fotos de repuestos (resuelto en parte).** Ya están las 12, aprobadas por el usuario. Seis quedaron provisionales y conviene cambiarlas: FR-101 son pastillas de bicicleta, FR-102 es un disco de cuatrimoto, SU-301 son coilovers, RE-501 muestra solo el tapón del radiador, RE-502 se ve con el empaque y en FI-602 se ve la marca Hastings. Antes: No se pudieron descargar porque la red de la sesión bloquea Wikimedia Commons, Unsplash y Pexels. Cada tarjeta muestra el ícono de su categoría sobre un bloque neutro. La lista de fotos por código y cómo agregarlas está en `public/img/CREDITOS.md`.
2. **Cabecera de 94 px (la referencia tiene 72 px).** El logo del expediente se muestra a 120 px de ancho, el mínimo que fija el manual. Todo baja unos 22 px.
3. **Navegación.** La referencia tiene «Cotizaciones · Inventario · Mis pedidos». La tienda usa las páginas que existen: «Inicio · Cotizar · Mis cotizaciones · Ayuda». No hay inventario público.
4. **Filtros de vehículo.** Marca, línea, año, «Solo disponibles» y «Limpiar filtros» no aparecen en la referencia. Se conservan porque los usan la tienda y las pruebas, y van en la misma fila de «Resultados de cotización».
5. **«Ref.» del fabricante y «Garantía».** `/api/catalogo` y `/api/catalogo/:id` no los entregan, aunque están en `data/expediente/productos.csv`. **Para la rama de catálogo o datos:** exponer `referencia_fabricante`, `garantia_meses`, `categoria` y `compatibilidad` en esos endpoints. Hoy la categoría se deduce del prefijo del código y la compatibilidad se toma del texto de `descripcion`.
6. **IVA.** Resuelto: los precios incluyen IVA y la nota del resumen lo dice.
7. **Insignia del carrito.** Va con número azul sobre naranja (4.88:1) en vez del número blanco de la referencia (2.8:1, no pasa AA).
8. **Botón turquesa.** Se oscureció de `#17A29C` a `#11807A` para que el texto blanco pase AA.
9. **Botón «Ingresar».** Va en la cabecera, aunque la referencia no lo tiene; la tienda lo necesita para cuentas de cliente.

## Resumen flotante del carrito

- **Número de WhatsApp.** Falta el número de Carsystem. Se pone en la constante `WHATSAPP` de `public/js/tienda/carrito-previa.js`, en formato internacional sin «+» (p. ej. `573001234567`). Mientras esté vacía, el botón verde se ve deshabilitado.
- **IVA.** Confirmado por el equipo: los precios YA incluyen IVA. El resumen y «Mis cotizaciones» desglosan subtotal e IVA (19 %) a partir del total, sin sumarlo otra vez.
- **«Confirmar compra».** El botón del diseño dice «Confirmar cotización», porque no hay compra en línea; lleva a «Mi cotización».

## Coordinación con `claude/carrito-chat`

- **Etiqueta del botón.** El botón de la tarjeta dice «Añadir al carrito» / «En el carrito», pero conserva `aria-label="Agregar a mi cotización"` porque `tests/e2e-carrito.js` lo busca así. Para cumplir WCAG 2.5.3 (el nombre accesible debe contener el texto visible), conviene que la rama del carrito:
  - cambie el selector de su prueba a `.btn-carrito`, y
  - deje que el texto visible sea el nombre accesible.
- **Orden del catálogo.** Las tarjetas se ordenan por categoría solo con códigos del expediente (FR-, MO-…). Con `DATOS_EJEMPLO=1` (códigos CS-…) se conserva el orden de la API, porque `e2e-carrito` pulsa botones por posición.
- **Ícono del widget.** La burbuja flotante usa el ícono «pieza» (engranaje). Se sugiere el ícono `carrito` o un globo de chat de `T.icono`.
- **Estilos del carrito.** Se usan sus nombres reales (`.cw-mas`, `#cab-carrito` con `.cab-n`, `.cw`); están documentados en el manual. `carrito.css` toma los colores de los tokens. El aspecto de marca de la tarjeta y la cabecera está en `tienda.css` con reglas más específicas.

## Pruebas y revisión

- `npm test`: 104/104. Son más de las 86 iniciales porque se integró la rama del carrito.
- Los e2e `e2e-tienda`, `e2e-panel` y `e2e-carrito` pasan con `DATOS_EJEMPLO=1`. No se cambió ningún selector de prueba.
- **Panel.** Por indicación del coordinador, esta rama no toca el panel: se revirtieron los cambios en `public/equipo/`, `public/js/panel/` y `panel.css`. El panel solo recibe los cambios de `tokens.css` y `componentes.css` (fondo, tipografía, componentes). Las reglas para llevarle la marca están en la sección 10 del manual.
- **Accesibilidad.**
  - Hecho: contraste calculado par por par (tabla en `docs/manual-de-marca.md`) y revisión manual del foco y de los objetivos táctiles.
  - Pendiente: correr axe-core en el navegador. En esta sesión no se pudo, porque inyectarlo exige saltarse la CSP de la página. Sugerencia: añadirlo como prueba e2e con `@axe-core/playwright`.
- **Skills de diseño.** Las skills `design:*` que pedía la tarea (`design-system`, `design-handoff`, `accessibility-review`, `ux-copy`, `design-critique`) no están instaladas en esta sesión. El manual y la revisión se hicieron a mano siguiendo sus pautas.

## Siguientes pasos sugeridos

- Hacer una pasada de copia en `ayuda`, `cuenta` y `legal` con el tono del manual: frases cortas y datos concretos.
- Opcional: versión SVG oficial del logo si el expediente la tiene; el PNG pesa 85 KB.
- Opcional: tema oscuro con los valores del manual en PDF. Todavía no se usa.
