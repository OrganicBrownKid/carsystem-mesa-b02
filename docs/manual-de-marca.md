# Manual de marca web · Carsystem

Este manual aplica la marca Carsystem a la tienda del cliente y da las reglas para llevarla al panel del equipo (sección 10). Parte de la referencia `docs/referencia/ui-referencia-tienda.png` (1366 px de ancho) y respeta el manual de marca del equipo (PDF «Manual de marca · Carsystem Confirma») en lo que toca al logo.

La única fuente de verdad son las variables de `public/css/tokens.css`. Los componentes compartidos están en `public/css/componentes.css`, lo propio de la tienda en `public/css/tienda.css` y lo del carrito y el widget en `public/css/carrito.css`. El panel (`public/css/panel.css`) es de otra rama. Ninguna pantalla debe usar colores, tamaños ni sombras escritos a mano: siempre `var(--token)`.

Capturas de control: `docs/referencia/capturas/`.

## 1. Logo

- **Archivo:** `public/img/logo-carsystem.png`, extraído sin cambios del manual del equipo. Es el logo del expediente: ícono más «Car» en azul y «system» en turquesa.
- **Siempre completo:** ícono y nombre juntos. No se redibuja, no se recolorea, no se recorta, no se estira y no lleva sombras ni texto encima.
- **Tamaño mínimo:** 120 px de ancho en pantalla (es el que usa la cabecera de la tienda) y 30 mm impreso.
- **Espacio libre:** como mínimo, la altura de la «a» alrededor de todo el logo.
- **Fondo:** directo sobre `#FFFFFF` o `#F3F5F9`. Sobre azul, fondos oscuros o fotos va dentro de una placa blanca con radio de 14 px y 16 px de margen.
- **Marcado:** `<a class="marca" href="/"><img class="logo" src="/img/logo-carsystem.png" alt="Carsystem, ir al inicio" width="120" height="78"></a>`

## 2. Color

La paleta sale de la referencia (valores muestreados con PIL) y del logo. Reparto aproximado: 60 % neutros, 25 % azul, 10 % turquesa y 5 % naranja.

| Token | Hex | Rol |
|---|---|---|
| `--azul` | `#142C5A` | Títulos, precios, botón principal, píldora activa |
| `--azul-hover` | `#0E2147` | Botón principal al pasar el puntero |
| `--turquesa` | `#17A29C` | Íconos, checks, trazos de circuito, anillo de foco. **No sirve para texto pequeño.** |
| `--turquesa-boton` | `#11807A` | Fondo del botón «Añadir al carrito» (ajustado para AA) |
| `--turquesa-texto` | `#1F7068` | Texto turquesa: «Stock disponible», «En el carrito» |
| `--turquesa-suave` | `#E7F5F5` | Estado «En el carrito», selección en listas del panel |
| `--verde-agua` | `#E9F7F4` | Navegación activa (cabecera y menú lateral) |
| `--naranja` | `#EE7B30` | Un solo acento por vista: la insignia del carrito y el punto de avisos |
| `--naranja-texto` / `--naranja-suave` | `#A84A12` / `#FFF4EC` | Texto naranja sobre claro y fondo de avisos |
| `--naranja-cifra` | `#D2611A` | Total del resumen del carrito (cifra grande, 3.84:1) |
| `--whatsapp` / `--whatsapp-hover` | `#15803D` / `#116432` | Botón «Enviar cotización por WhatsApp» (5.02:1 con blanco; el verde del diseño `#22A55A` da 3.18:1) |
| `--fondo-pagina` | `#F3F5F9` | Fondo general |
| `--blanco` | `#FFFFFF` | Tarjetas, cabecera, campos |
| `--tinta` | `#1F2432` | Texto principal |
| `--texto-2` | `#5F6470` | Texto secundario: bajadas, etiquetas, metadatos |
| `--texto-3` | `#6F747E` | Placeholders y notas |
| `--linea` | `#E0E2E8` | Bordes de tarjetas, cabecera y divisores |
| `--linea-campo` | `#8C93A0` | Borde de los campos de formulario (3:1) |
| `--hundido` | `#EEF1F6` | Zonas hundidas, esqueletos y fondo de la foto vacía |
| `--ok` / `--aviso` / `--peligro` (+ `-suave`) | `#1F7068` / `#9A6100` / `#B42318` | Estados |

Los nombres heredados (`--primario`, `--texto`, `--texto-suave`, `--borde`, `--exito`, `--error`…) siguen existiendo como alias para no romper el CSS de otras ramas. En código nuevo, use los nombres de arriba.

### Contraste (WCAG 2.1 AA)

| Par | Contraste | Uso |
|---|---|---|
| Azul sobre blanco | 13.66:1 | Títulos y precios |
| Blanco sobre `--turquesa-boton` | 4.78:1 | Botón turquesa. **Ajuste:** el turquesa de la referencia (`#17A29C`) da 3.14:1 con blanco, así que el fondo se oscureció a `#11807A`. |
| `--turquesa-texto` sobre blanco | 5.87:1 | Checks de las tarjetas |
| `--turquesa-texto` sobre `--turquesa-suave` | 5.25:1 | Botón «En el carrito» |
| Tinta sobre blanco | 15.48:1 | Texto principal |
| `--texto-2` sobre blanco / fondo | 5.93:1 / 5.43:1 | Texto secundario |
| `--texto-3` sobre blanco | 4.69:1 | Placeholders |
| Azul sobre naranja | 4.88:1 | Insignia del carrito. **Ajuste:** la referencia usa número blanco (2.8:1); aquí el número va en azul. |
| Peligro sobre peligro suave | 5.75:1 | Agotado y errores |
| Turquesa (foco) y `--linea-campo` sobre blanco | 3.14:1 y 3.09:1 | Anillo de foco y bordes de controles (mínimo 3:1) |

## 3. Tipografía

**Manrope** (sans geométrica, licencia OFL), alojada en `public/fonts/` como fuente variable de 200 a 800. Si no carga, se usa `system-ui` y la pila del sistema. Las cifras son tabulares (`font-variant-numeric: tabular-nums` en `body.cs`).

| Rol | Token | Tamaño / peso | Ejemplo |
|---|---|---|---|
| Título de portada | `--fs-display` | 52 px / 800, interletra −0.025 em | «Cotización inmediata» |
| H1 de página | `--fs-h1` | 32 px / 800 (26 px en el panel) | «Mi cotización» |
| H2 de sección | `--fs-h2` | 19 px / 800 | «Resultados de cotización» |
| H3 de tarjeta | `--fs-h3` | 16 px / 800 | Nombre del repuesto |
| Precio | `--fs-precio` | 21 px / 800 | $128.000 |
| Cuerpo | `--fs-cuerpo` | 14 px / 400–600, interlínea 1.5 | |
| Pequeño | `--fs-peq` | 13 px | SKU, especificación, checks |
| Mini | `--fs-mini` | 12 px / 700 | Insignias |
| Etiqueta | `--fs-etiqueta` | 11 px / 800, mayúsculas, +0.06 em | FRENOS, encabezados de tabla |

La bajada usa 18 px en `--texto-2`, con la parte importante en `<strong>` azul 800.

## 4. Espaciado, radios y sombras

- **Espacios (base 4):** `--e1` 4 · `--e2` 8 · `--e3` 12 · `--e4` 16 · `--e5` 20 · `--e6` 24 · `--e8` 32 · `--e10` 40 · `--e12` 48.
  - Separación de la rejilla: 20 px.
  - Relleno de tarjeta: 13 px arriba y 16 px a los lados y abajo.
  - Ancho útil: 1254 px. Contenedor de 1302 px con 24 px de margen a cada lado.
- **Radios:** `--r-campo` y `--r-boton` 8 px · `--r-tarjeta` 12 px · `--r-grande` 16 px (modales, formularios) · `--r-pildora` 999 px (categorías, etiquetas, insignias). Botón del carrito de la cabecera: 10 px.
- **Sombras (azuladas, nunca negras):**
  - `--sombra-1`: tarjetas en reposo.
  - `--sombra-2`: tarjetas al pasar el puntero y menús.
  - `--sombra-3`: modales.
  - `--foco`: anillo turquesa de 3 px en campos.
  - En el panel conviene quitar la sombra de tarjetas y KPI para que se vea más denso (sección 10).

## 5. Iconografía

- **Estilo:** íconos de línea en retícula de 24 px, trazo de 1.75 px (2 a 2.25 px en checks y carrito), extremos y uniones redondeados, sin relleno. No se usan emojis.
- **Color:** azul en reposo y turquesa cuando confirman algo.
- **Dónde están:** en `ICONOS` de `public/js/tienda/base.js`, con `T.icono(nombre, tamaño, trazo)`. Se arman con `DOMParser`, sin `innerHTML`. `T.categoria(r)`, `T.fotoDe(r)` y `T.miniatura(r, clase)` dan la categoría, la foto y la miniatura de un repuesto (las usan la tarjeta y el resumen del carrito).
- **Disponibles:** `busca`, `carrito`, `check`, `alerta`, `pieza`, `reloj`, `visto`, `escudo`, `papelera`, `chat`, y uno por categoría: `frenos`, `motor`, `suspension`, `electrico`, `refrigeracion`, `filtros`.
- **Circuito:** `public/img/circuito.svg` es decorativo. Va arriba a la derecha de la portada como fondo de `body.cs.inicio` y se oculta por debajo de 1000 px.

## 6. Componentes (clases reales)

### Botones

| Clase | Uso |
|---|---|
| `.btn` | Principal, azul. Ejemplos: «Buscar», «Ingresar» en el panel, «Enviar cotización». |
| `.btn.btn-turquesa` | Acciones de compra, como «Añadir al carrito». |
| `.btn.btn-sec` | Secundario, blanco con borde. |
| `.btn.btn-fantasma` | Terciario, sin borde. |
| `.btn-flecha` | Redondo, para flechas. |

Altura mínima de 40 px (44 px en móvil). Cuando el botón lleva ícono, el ícono va antes del texto con 8 px de separación.

### Navegación de la cabecera

`.cab > .cab-fila`, con estos elementos:

- `.marca` y `.logo`.
- `.cab-nav > .nav-item`; el activo lleva `aria-current="page"` y fondo `--verde-agua`.
- `.buscador`: ícono, `#buscar` y `.buscador-btn`. Este botón es `type="button"`, así el formulario de cada página sigue siendo el único `button[type=submit]`.
- `.cab-der`, con `#cab-carrito.cab-carrito` y su insignia `.cab-n.contador-naranja`.

### Píldoras

`.pildora` y `.chip` muestran su estado con `aria-pressed="true"` (fondo azul). Las categorías de la portada son `#categorias .pildora[data-cat]`; el filtro corre en el navegador y no usa ningún endpoint nuevo.

### Tarjeta de producto

```
article.tarjeta.prod[data-cat]
  a.prod-foto            img | .prod-foto-vacia (ícono de la categoría) + span.etiqueta
  .prod-cuerpo
    h3 > a               nombre → ficha
    p.prod-meta          SKU <b>código</b> · Marca <b>marca</b>
    p.prod-spec          especificación (de /api/catalogo/:id)
    ul.prod-checks > li.check.i-exito | li.check.i-error
    .prod-compat > details.prod-detalles > summary «Ver compatibilidad»
    .prod-pie > .prod-precio (.precio + .precio-nota) + botón del carrito
```

Clases del carrito (rama `claude/carrito-chat`, lógica en `public/js/tienda/carrito.js`, estilos base en `public/css/carrito.css`). **No se renombran.**

| Elemento | Clase / id real | Aspecto de marca |
|---|---|---|
| Botón de la tarjeta | `.cw-mas` (lo crea `Carrito.boton`; `aria-label` «Agregar a mi cotización») | `catalogo.js` le agrega `.btn-turquesa.btn-carrito[data-id]`, el ícono `carrito` y el texto «Añadir al carrito» |
| Estado «ya está en la lista» | `.en-carrito` sobre `.cw-mas.btn-carrito` | Fondo `--turquesa-suave`, texto `--turquesa-texto` y «En el carrito». Se repinta con el evento `carrito:cambio` |
| Botón de la ficha | `.cw-mas.cw-mas-txt` dentro de `#ficha` | Turquesa, 44 px |
| Carrito de la cabecera | `#cab-carrito` (`.cab-carrito`) con `.cab-n` | Botón de 48 px con ícono; `.cab-n` es la insignia naranja (`.contador-naranja`), número azul |
| Widget flotante | `.cw`, `.cw-burbuja`, `.cw-panel`, `.cw-tabs`, `.cw-msg`… | Hereda los tokens: azul para la burbuja y los mensajes del cliente, `--hundido` para los demás |

Las reglas de marca que pisan a `carrito.css` están en `tienda.css` con mayor especificidad (`.cs .tarjeta .btn-carrito`, `.cs .cab .cab-n`, `.cs .cab .cab-der`), así `carrito.css` puede seguir cambiando sin romper el aspecto.

### Resumen flotante del carrito

Se abre al pulsar el carrito de la cabecera; sale de `public/js/tienda/carrito-previa.js`. Combina el diseño del equipo («Resumen del carrito») con la lógica del carrito:

```
section#cp-panel.cp[role=dialog]                 debajo del ícono, con flecha; en celular ocupa el ancho
  .cp-cab > h2.cp-titulo (ícono carrito turquesa) + .cp-cerrar
  .cp-cuerpo
    ul.cp-lista > li.cp-linea                    solo la lista tiene scroll
      .cp-mini                                   foto o ícono de la categoría, 60 px, radio 10
      .cp-info > .cp-nombre, .cp-meta (código · marca), .cp-cant (− n +, píldora con borde)
      .cp-der > .cp-precio, .cp-quitar (papelera)
    dl.cp-totales                                Subtotal, IVA (19 %), .cp-total en --naranja-cifra
    a.btn.cp-btn                                 «Confirmar cotización», escudo, lleva a Mi cotización
    .btn.cp-btn.cp-whatsapp                      enlace si hay número en WHATSAPP; si no, botón deshabilitado
    p.cp-nota                                    «Precios en COP con IVA incluido…»
```

- **Precios:** los calcula el servidor (`POST /api/carrito/cotizar`, cliente particular). Se piden al abrir y, con una pausa de 350 ms, al cambiar cantidades.
- **Cierre:** con Escape (el foco vuelve al ícono), clic fuera o `×`. El foco entra al título al abrir.
- **Celular:** mientras el resumen está abierto se oculta la burbuja del widget (`body.cp-abierta .cw`).
- **El total en naranja es el único acento naranja del panel.** `--naranja-cifra` (`#D2611A`, 3.84:1) solo se usa en cifras de 24 px o más en 800.
- **El botón «Confirmar compra» del diseño dice «Confirmar cotización»:** la tienda no vende en línea, envía una solicitud de cotización.

### Insignias y etiquetas

| Clase | Uso |
|---|---|
| `.insignia` + `.i-exito`, `.i-alerta`, `.i-error` | Estado: punto y texto, nunca solo color. |
| `.etiqueta` | Categoría sobre la foto: blanca, en mayúsculas. |
| `.contador-naranja` | Contador de la cabecera. |
| `.check` | Línea con check turquesa. |

### Campos

`label.campo` más el `input`, `select` o `textarea`: 42 px de alto, borde `--linea-campo` y foco con borde turquesa y anillo `--foco`. Las casillas (`.casilla`) usan `accent-color` turquesa.

### Tablas (panel)

Encabezado en estilo etiqueta sobre `--superficie`, filas de 44 px (40 px en el panel) y resaltado suave al pasar el puntero. Para el desplazamiento horizontal, envolver en `.tabla-scroll`. Las columnas de cifras llevan `.num`.

### Alertas y mensajes

`CS.mensaje('error'|'exito', texto)` produce `.error` o `.exito`: borde y fondo suave del estado. `.aviso-error` es la versión del panel y `.toast` la de notificaciones (fondo azul).

### Modales

`dialog.modal`: radio de 16 px, sombra 3 y velo azul noche al 45 %.

### Estados vacío, carga y error

- **Vacío:** `.vacio`, con ícono, frase y una acción. Ejemplo: «No encontramos repuestos con esos datos. Pruebe con otra búsqueda.»
- **Carga:** `.esqueleto`, con brillo que se apaga si el usuario pide reducir movimiento.
- **Error:** el mensaje de la API dentro de `.error`.

## 7. Tono de voz

- **Trato:** «usted» con el cliente (regla del equipo en `docs/PARALELO.md`, que manda sobre el tuteo del manual en PDF), en español de Colombia.
- **Estilo:** directo, frases cortas y datos concretos: qué hay, cuánto vale y cuándo llega.
  - Sí: «Agotado: un asesor le cotiza».
  - No: «Estamos validando la referencia».
- **Precios:** con puntos de miles y sin decimales (`CS.cop` da $128.000). No se promete IVA incluido o excluido hasta que el dato venga de la API.
- **Nada de jerga técnica hacia el cliente.** No se usan emojis.

## 8. Accesibilidad

- **Contraste:** 4.5:1 en texto y 3:1 en controles y foco (ver la tabla de contraste).
- **Foco visible:** `:focus-visible` con contorno turquesa de 3 px; los campos llevan además el anillo `--foco`.
- **Objetivos táctiles:** 44 px o más en móvil para botones, píldoras, selects y enlaces de navegación.
- **Movimiento:** `prefers-reduced-motion` apaga animaciones y transiciones.
- **Estados:** nunca solo por color; siempre con texto y, si aplica, ícono.
- **Imágenes:** las fotos de producto son decorativas (`alt=""`, el nombre ya está en el H3). El logo lleva un `alt` útil.
- **Responsive:** 3 columnas, 2 por debajo de 1000 px y 1 por debajo de 640 px. A 390 px no hay desborde horizontal: las categorías y la navegación se desplazan en su fila.
- **Seguridad del marcado:** CSP estricta. Sin estilos ni scripts en línea y sin `innerHTML` con datos. Todo recurso (fuentes, logo, íconos, fotos) se sirve desde `public/`.

## 9. Cómo aplicar la marca a una pantalla nueva

1. Cargue `tokens.css` y `componentes.css`, más `tienda.css` o `panel.css` según el caso.
2. Use solo las clases de la sección 6. Si falta una, créela en el CSS de su área usando solo tokens.
3. Mantenga un solo acento naranja por vista y el turquesa para confirmar.
4. Revise el contraste y el foco, y que no haya desborde a 390 px, antes de subir.

## 10. Cómo aplicarlo al panel del administrador

El panel (`public/equipo/`, `public/js/panel/`, `public/css/panel.css`) lo rediseña otra rama. Ya recibe la marca por los archivos compartidos: el fondo `--fondo-pagina`, la tipografía Manrope, los botones, campos, tablas, insignias, modales y toasts de `componentes.css`. Lo que falta va en `panel.css`, solo con tokens.

**Debe mantenerse sobrio y denso:** es una herramienta de trabajo, no una vitrina.

- **Sin decoración.** Nada de circuito, título display ni fotos. Un solo acento naranja por vista: el punto de avisos (`.punto`) o una alerta.
- **Tipografía.**
  - H1 de 24 a 26 px (`.contenido h1`) y H2 de 16 a 17 px. `--fs-display` no se usa en el panel.
  - Cuerpo de 14 px y etiquetas de tabla en estilo `--fs-etiqueta`.
- **Densidad.**
  - Filas de tabla de 40 px (`.cs .app td{height:40px}`) y relleno de tarjeta de 16 px.
  - Tarjetas y KPI sin sombra (`box-shadow:none`): solo el borde `--linea`.
  - Separación entre bloques de 16 px y entre secciones de 32 px.

**Logo y menú lateral**

- Logo `public/img/logo-carsystem.png` a 120 px de ancho en la parte alta de `.lateral` y a 140 px en el ingreso (`.login-caja`). Debajo, «Panel del equipo» en estilo etiqueta (`--fs-etiqueta`, 800, mayúsculas, `--texto-2`).
- Con el menú plegado se oculta el logo, porque el manual no permite separar el ícono del nombre.

**Navegación (`.item`)**

| Estado | Aspecto |
|---|---|
| Reposo | `--texto-2`, peso 600 |
| Puntero encima | Fondo `--fondo-pagina`, texto `--azul` |
| Activo (`[aria-current=page]`) | Fondo `--verde-agua`, texto `--azul` 700 y trazo izquierdo de 3 px en `--turquesa` (`box-shadow: inset 3px 0 0 var(--turquesa)`) |

Es el mismo lenguaje que `.nav-item` de la tienda.

**Cabecera.** `.cabecera` blanca con borde `--linea`. Las migas van en `--texto-2` y la página actual en `--azul` 700. El buscador va sobre `--fondo-pagina`.

**Datos**

- `.kpi .valor` en `--azul` 800, de 28 a 30 px, con `.ref` en `--texto-2` debajo. Una cifra nunca va sola: lleva qué mide y su fuente.
- Ganada se muestra con `--ok`/`--turquesa` y perdida con `--peligro`, siempre con texto.

**Listas y selección.** `.fila-lista` blanca con borde `--linea`. Al pasar el puntero, borde `--azul`. Seleccionada (`[aria-pressed=true]`): fondo `--turquesa-suave` y trazo turquesa. `.opcion[aria-pressed=true]` usa la misma regla.

**Chats.** `.chat-asesor` sobre `--azul`, `.chat-msg` sobre `--hundido` y `.chat-sistema` en `--texto-2`. Reemplazar los colores escritos a mano (`#000`, `#F2F2F2`, `#6B6B6B`) que hoy quedan en `panel.css`.

**Velos y menús.** El velo del menú móvil usa `rgba(8,20,47,.45)`. Menús y resultados usan `--sombra-2` y radio `--r-tarjeta`.

**Qué no cambiar**

- Los ids y clases que usan `tests/e2e-panel.js` y la lógica de `public/js/panel/`.
- Los alias de `tokens.css` (`--primario`, `--texto-suave`, `--borde`…). El panel los usa hoy.

## Botón de redes sociales
Botón flotante abajo a la derecha (reemplaza a la burbuja del carrito, que ya está en la cabecera). Al abrirlo despliega hacia arriba: **Chat con el asistente** (turquesa, abre el panel del asistente) y los círculos azul marino de Instagram, WhatsApp, Facebook y X. Se cierra con clic de nuevo, Escape o clic fuera; Escape devuelve el foco al botón. Respeta `prefers-reduced-motion`.
- Archivos: `public/js/tienda/redes.js` y `public/css/redes.css`.
- **Cambiar los enlaces:** edite solo la constante `REDES` (y `WHATSAPP_NUMERO`) al inicio de `redes.js`. Hoy son enlaces PROVISIONALES de prueba. El número de WhatsApp (formato `573001234567`, sin «+») también activa el botón «Enviar cotización por WhatsApp» del resumen del carrito.
- Iconos: constantes SVG propias en `redes.js` (sin fuentes ni recursos externos, compatible con la CSP).
## 11. Mis cotizaciones (lista y detalle)

Pantalla `public/tienda/mis-cotizaciones.html` + `public/js/tienda/mis.js`; estilos propios en `public/css/mis-cotizaciones.css` (solo tokens). Sigue la maqueta aprobada «Pedido confirmado». Capturas: `docs/referencia/capturas/mis-cotizaciones-{lista,detalle}-{1366,390}.webp`. Prueba: `node tests/e2e-mis-cotizaciones.js`.

- **Fondo y título:** `body.cs.mis` lleva el circuito decorativo (se oculta por debajo de 1000 px). `h1.mc-titulo` de 40 px (28 px en móvil) con `.mc-titulo-ic`: cuadrado turquesa de 52 px con ícono blanco. En el detalle el título dice el estado real: «Cotización confirmada» (check), «en revisión» (reloj), «vencida» o «cerrada» (alerta).
- **Lista:** `.mc-lista > article.mc-item` (miniatura, código, resumen, fecha, insignia de estado, total con IVA y «Ver detalle»). El detalle abre en la misma página con `?codigo=` (sirve para enlazar y para el botón Atrás).
- **Barra de pasos:** `section.mc-pasos > ol.mc-pasos-lista > li.mc-paso` (Cotización → Carrito → Confirmación → Entrega). Hecho: círculo turquesa con check y línea sólida; pendiente: borde gris y línea punteada; el paso actual lleva `aria-current="step"` y texto oculto «(completado)/(paso actual)/(pendiente)». Confirmación está hecha solo si la cotización está respondida o ganada; Entrega queda pendiente porque la API no reporta entregas.
- **Columna izquierda (`.mc-principal`):** cliente, número y chip `.mc-chip-pago` «Pendiente» (el único acento naranja de la vista; por eso el «Total final» va en azul). Tabla `.mc-tabla` (producto, SKU, cantidad, precio; en móvil se vuelve lista con etiquetas). El SKU se cruza con el catálogo; si no aparece, se ve «—». Subtotal, IVA (19 %) y Total final con el mismo cálculo de `carrito-previa.js` sobre el `total` de la API; sin precio: «Un asesor está revisando su solicitud».
- **Método de pago (demostración):** `[role=radiogroup].mc-metodos` con radios nativos (flechas del teclado) en tarjetas `.mc-metodo`: PSE, Bancolombia, Nequi y Daviplata. **Sin logos de terceros:** el nombre va en texto dentro de la insignia azul de Carsystem (`.mc-metodo-ins`). Etiqueta `.mc-demo` «DEMO · sin cobro real». «Pagar $total» (`.mc-pagar`) está deshabilitado hasta elegir y solo aparece en cotizaciones respondidas y vigentes; al pulsarlo no hace ninguna petición ni guarda nada y muestra `.mc-aviso[role=alert]`. La integración futura va donde dice `// PASARELA: pendiente de integrar`.
- **Entrega:** «Se coordina con su asesor» y la línea `.mc-entrega` (Confirmado → Alistamiento → En ruta → Entregado), con solo «Confirmado» marcado cuando es cierto. No se inventan horas ni direcciones.
- **Columna derecha (`.mc-lateral`, fija al desplazar en escritorio):** insignia de estado, forma de contacto (correo y teléfono de `/api/mi-cuenta`), línea de tiempo (solicitada / respondida automáticamente o por un asesor / cerrada) y chips `.mc-chip-ok` solo si son ciertos: «Precio confirmado» (hay total), «Stock validado» (todas las líneas con existencias según `/api/solicitudes/:codigo`) y «Vigente hasta…».
- **Origen de los datos:** con sesión de cliente, `/api/mis-cotizaciones[/:codigo]`; sin sesión, `/api/mis-cotizaciones-dispositivo[/:codigo]` (rama `claude/cotizaciones-dispositivo`, misma forma) pedido con `T.opcional`. Si no hay nada: estado vacío con «Cotizar ahora», «Consultar por código» e «Ingresar».
