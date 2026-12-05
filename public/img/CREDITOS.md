# Créditos de imágenes y recursos

| Archivo | Origen | Autor | Licencia |
|---|---|---|---|
| `logo-carsystem.png` | Extraído sin cambios del manual de marca del equipo (página 2), que lo toma del expediente del caso Carsystem | Carsystem | Uso académico del caso. No se redibuja, recolorea ni recorta. |
| `circuito.svg` | Dibujo propio (trazos de circuito de la referencia de la tienda) | Equipo Carsystem 360 | Propio |
| `/fonts/manrope-*.woff2` | Paquete npm `@fontsource-variable/manrope` 5.3.0 | Mikhail Sharanda y colaboradores | SIL Open Font License 1.1 (`/fonts/OFL-Manrope.txt`) |

## Fotos de repuestos: pendientes

No se pudieron descargar: la red de esta sesión rechaza Wikimedia Commons, Unsplash y Pexels (el proxy responde 403 y los nombres no resuelven). No se generaron imágenes. Mientras tanto, cada tarjeta muestra un bloque neutro con el ícono de su categoría.

Para añadir una foto:
1. Busque una foto con licencia libre (CC0, CC BY o la licencia de Unsplash o Pexels).
2. Recórtela a unos 800 px de ancho en formato WebP de menos de 120 KB.
3. Guárdela como `public/img/repuestos/<CÓDIGO>.webp`.
4. Agregue el código a `FOTOS` en `public/js/tienda/catalogo.js`.
5. Agregue una fila a esta tabla con el autor, la fuente y la licencia.

| Código | Repuesto | Búsqueda sugerida |
|---|---|---|
| FR-101 | Pastillas de freno delanteras | brake pads / brake caliper |
| FR-102 | Disco de freno ventilado | ventilated brake disc |
| MO-201 | Filtro de aceite | oil filter engine |
| MO-202 | Kit de distribución | timing belt kit |
| SU-301 | Amortiguador delantero | shock absorber strut |
| SU-302 | Rótula de dirección | ball joint suspension |
| EL-401 | Batería 12V 60Ah | car battery 12V |
| EL-402 | Alternador | car alternator |
| RE-501 | Radiador | car radiator |
| RE-502 | Termostato | engine thermostat |
| FI-601 | Filtro de aire | engine air filter |
| FI-602 | Filtro de combustible | fuel filter |
