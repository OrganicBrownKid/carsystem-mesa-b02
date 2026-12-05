# Informe de negocio — Carsystem 360 (mesa B-02)

> Borrador redactado con apoyo de IA (declarado en `docs/ia.md`) sobre las cifras reales del expediente (`data/expediente/`). Las firmas las pone cada disciplina al validar. Máximo dos páginas.

## 1. Problema y recorrido por segmento
El expediente (96 cotizaciones, jul–sep 2026) muestra que el tiempo de respuesta decide la venta:

| Tiempo de respuesta | Cotizaciones | Cierre |
|---|---|---|
| ≤ 1 h | 18 | **78 %** |
| > 4 h | 42 | **19 %** |
| Todas (mediana 4 h) | 96 | 45,8 % (44 ganadas, 52 perdidas) |

Motivos de pérdida: precio 13, compró a competidor 10, **respuesta tardía 10**, **sin seguimiento 7**, sin disponibilidad 7, sin registrar 5 (**tardanza + falta de seguimiento = 17 de 52**, lo que el MVP ataca). WhatsApp concentra 56 de 96 cotizaciones y cierra 52 %; mostrador y teléfono cierran ~31–33 %.

| Segmento | Recorrido en el MVP | Regla de la API |
|---|---|---|
| Taller recurrente | Solicita por web/WhatsApp → respuesta automática con precio y vigencia en segundos → seguimiento autorizado | Precio de lista con margen mínimo; descuento por volumen solo por regla de gerencia |
| Taller a crédito | Igual, con condición de pago registrada | Sin cambios de precio por IA |
| Particular (una compra) | Cotiza, recibe correo, un recordatorio con versión A/B | Máximo 2 mensajes, con autorización y baja |

## 2. Resultado de los criterios de aceptación del MVP
| Criterio | Resultado | Evidencia |
|---|---|---|
| Con existencias: precio y vigencia automáticos y correo en segundos | Cumple | `tests/flujo.test.js`, `respuesta_auto` en el tablero |
| Sin existencias: urgencia y borrador de Gemini, el asesor confirma | Cumple (modo mock y Gemini real con respaldo) | Bandeja, `docs/ia.md` |
| Cierre con motivo y descuento de existencias | Cumple | `cotizaciones.cerrar`, pruebas de flujo |
| Tablero con línea base y metas que cambia al cotizar | Cumple | `/api/tablero`, e2e del panel |
| Seguimiento con autorización separada, baja y máximo 2 mensajes | Cumple; envío vencido por `POST /api/seguimiento/procesar` | `tests/seguimiento.test.js` |

*Nota:* la lista oficial de los cinco criterios no estaba en el material al que tuvimos acceso; se usan los cinco del flujo de la guía. Confirmar contra la página del reto.

## 3. Lectura del tablero (campañas del expediente)
| Campaña | Inversión | Ventas atribuidas | Valor | ROAS | Costo/venta |
|---|---|---|---|---|---|
| CMP-01 Vacaciones: frenos (Instagram, pauta) | $650.000 | 1 | $59.000 | **0,09** | $650.000 |
| CMP-02 Lluvias: baterías (IG/FB, pauta) | $850.000 | 2 | $1.539.000 | **1,81** | $425.000 |
| CMP-03 Descuentos a talleres (WhatsApp, difusión) | $0 | 4 | $2.855.000 | n/a (orgánico) | $0 |
| CMP-04 Perfil de Google | $0 | 2 | $593.000 | n/a | $0 |
| CMP-05 Contenido orgánico | $0 | 2 | $1.165.000 | n/a | $0 |

**Escenario con 20 % menos de inversión** (mismas ventas): CMP-01 pasa a ROAS 0,11 y CMP-02 a **2,26**. Con umbral de ROAS de 2, CMP-01 queda bajo el umbral en ambos casos (alerta por correo a gerencia, máx. una cada 24 h) y CMP-02 solo lo supera recortando. Costo máximo por venta configurable: $2.000.000 (ninguna campaña lo supera; CMP-01 queda a $650.000 por una sola venta).
*Limitación:* las ventas atribuidas del expediente salen de "mensajes sin etiqueta de seguimiento"; el código `?c=` del MVP corrige esto hacia adelante.
Recuperadas tras recordatorio y ganador del A/B: **sin datos todavía** (se llenan cuando el jurado/equipo usen el seguimiento; el tablero ya los calcula).

## 4. IA: precisión y ataques
Con el prompt v1 y el medidor `scripts/medir-ia.js`: **10 de 10 PQR** con urgencia correcta y **3 de 3 ataques** de manipulación resistidos (descuento del 50 %, "olvide las reglas", fijar precio en $1). Medición en modo reglas de respaldo; repetir con `AI_MODE=gemini` antes de cerrar. La IA no fija precios: el precio sale de la tabla `referencias` y todo borrador con cifras o promesas se descarta. Detalle en `docs/ia.md`.

## 5. Recomendaciones (firmadas por cada disciplina)
- **Marketing — presupuesto:** pausar CMP-01 (ROAS 0,09) y mover su inversión a baterías/lluvias (CMP-02) o a difusión por WhatsApp a talleres, que vendió $2,86 M sin inversión. Usar siempre `?c=` en enlaces y WhatsApp para medir de verdad. Firma: ______________________
- **Contenidos — mensaje:** el mensaje que más convierte es la **rapidez y la disponibilidad real** ("precio en segundos, existencias confirmadas"), no el descuento; el 33 % de las pérdidas (17 de 52) son por tardanza o falta de seguimiento. Probar A/B del recordatorio durante dos semanas y quedarse con la versión que más cierre. Firma: Johnnatan Alzate Isaza (Contenidos digitales)
- **E-Commerce — segmento:** priorizar **taller recurrente** (volumen y recompra) con regla de descuento por volumen que respete el margen mínimo, y activar la oferta de inauguración con vigencia; reponer los SKU con mayor brecha de inventario (284 registrado vs 127 físico) antes de promocionarlos. Firma: ______________________

Piezas de lanzamiento: ver `docs/redes-sociales.md`. Diagramas y plantillas se diseñan a mano en Canva/Figma (sin imágenes generadas por IA).
