# Trabajo en paralelo: reglas de convivencia entre ramas

Referencias: `docs/referencia/carsystem-360-mvp.md` (skill del reto: funcional + diseño) y `docs/referencia/guia-avanzado.pdf`.
Rama base: `claude/keen-hamilton-2q3qkp`. Cada chat trabaja en SU rama, parte de la base y no toca los archivos de otro.

## Decisiones fijas (ya tomadas por el equipo)
- Node + Express, un solo proceso (API + frontend). SQLite local (`node:sqlite`); la nube (Supabase/Postgres + Vercel) la conecta otro compañero después: **no** tocar `server/db/sqlite.js` salvo para lo indicado.
- **Correos por Gmail (nodemailer, `server/mail.js`), no Make ni Zapier.** Gemini solo desde la API (`server/ai.js`). Modos simulados por defecto: `AI_MODE=mock`, `MAIL_MODE=log`.
- La IA nunca fija precios; las claves solo en variables de entorno; el rol se verifica en la API.
- Textos en español de Colombia, tratando de **«usted»**. Sin imágenes generadas por IA. Sin chatbots.
- Datos de `data/*.csv` son de ejemplo (los reales los entrega el equipo).

## Cómo se extiende sin chocar
| Qué | Dónde | Regla |
|---|---|---|
| Rutas API | `server/routes/<tema>.js` exporta `(db) => Router` | Se monta solo en `/api`. Usar `server/routes/_comun.js`. **No editar `server/app.js`.** |
| Tablas | `server/db/migrations/NNN_nombre.sql` | Solo tu rango de prefijo (abajo). Solo `CREATE TABLE IF NOT EXISTS` / `ALTER TABLE ... ADD COLUMN`. No editar `schema.sqlite.sql`. |
| Datos iniciales | `server/seeds/<nombre>.js` exporta `async (db)` | Cargar solo si la tabla está vacía. |
| Servicios | `server/services/<tema>.js` | Archivos nuevos propios. |
| Pruebas | `tests/<tema>.test.js` | `npm test` debe quedar en verde antes de cada push. |
| Estilos | `public/css/tokens.css` y `componentes.css` (ya hechos) | **Solo lectura.** Tu CSS va en un archivo propio. |
| `public/js/comun.js` | helpers `CS.el`, `CS.api`... | **Solo lectura**; tus helpers van en tu archivo. |

Si necesitas algo de un archivo ajeno (por ejemplo un cambio en `services/cotizaciones.js`), no lo edites: déjalo anotado en `docs/pendientes-<tu-rama>.md` y el coordinador lo integra.

## Ramas y dueños
| Rama | Rango de migraciones | Archivos propios |
|---|---|---|
| `claude/precios-datos` | `100–199` | `server/services/precio.js`, `server/routes/precios.js`, `server/seeds/precios.js`, `tests/precio.test.js`, `scripts/cargar-csv.js` |
| `claude/cuentas-pqr-ia` | `200–299` | `server/services/cuentas.js`, `pqr.js`, `conocimiento.js`, `server/routes/cuentas.js`, `pqr.js`, `contenidos.js`, `tests/cuentas.test.js` (y `server/ai.js`) |
| `claude/seguimiento-gerencia` | `300–399` | `server/services/seguimiento.js`, `rfm.js`, `admin.js`, `server/routes/seguimiento.js`, `admin.js`, `tests/seguimiento.test.js` |
| `claude/ui-panel` | — | `public/equipo/` (reemplaza el actual), `public/css/panel.css`, `public/js/panel/` |
| `claude/ui-tienda` | — | `public/index.html` y `public/tienda/`, `public/css/tienda.css`, `public/js/tienda/`, `public/baja.html` |

Las dos ramas de interfaz consumen endpoints que otras ramas están creando: usen los nombres de `docs/api.md` y de la skill; si el endpoint aún no existe, muestren el estado vacío y no inventen datos. Contrato de endpoints nuevos: cada rama de backend los **agrega a `docs/api.md` en una sección propia** (`## <rama>`) desde su primer commit para que la interfaz los vea.

## Ahorro de tokens (la cuota de 5 h se reinicia a las 3:20)
- Lee solo lo que necesitas: este archivo, la parte de la skill que te toca (`§` indicados en tu tarea) y los archivos que vas a tocar.
- No releas archivos que ya editaste. No generes explicaciones largas; commits pequeños y claros.
- Modelo Sonnet 5.5, esfuerzo medio. Si te trabas más de 2 intentos en algo, déjalo en `docs/pendientes-<rama>.md` y sigue.

## Entrega de cada rama
1. `npm test` en verde. 2. `git push -u origin <tu-rama>` (solo tu rama, **sin PR**). 3. Mensaje final corto: qué quedó, qué falta, endpoints nuevos.
Orden sugerido de unión: precios-datos → cuentas-pqr-ia → seguimiento-gerencia → ui-panel → ui-tienda.
