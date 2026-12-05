# carsystem-mesa-b02

Bootcamp 2 CarSystem 360 · Nivel alto: producto mínimo viable (MVP).
API (Node + Express) y frontend servidos por **un solo proceso**. SQLite en local, Supabase/Postgres en la nube (Vercel).

**MVP en línea:** <https://carsystem-mesa-b02-bio-frame.vercel.app> · **API:** `/api` · Lista de entregables: [`docs/entregables.md`](docs/entregables.md)

## Arranque con un solo comando

Requisito: **Node.js 22.5 o superior**.

```bash
./iniciar.sh        # Linux / macOS
```
```bat
iniciar.bat         :: Windows
```

El script instala dependencias, crea `.env` desde `.env.example`, crea `carsystem.db`, carga los CSV de `data/` y levanta el servidor en <http://localhost:3000>.
En el **primer arranque** imprime una sola vez las claves de los usuarios de prueba (`asesor1`, `gerencia1`) si no se definieron en `.env`. Las claves nunca van en el repositorio.

| Dónde | URL |
|---|---|
| Clientes (público) | `/` — buscar repuesto y cotizar; `/?c=WA-CMP01` registra la campaña |
| Equipo Carsystem (con login) | `/equipo/` — bandeja, cotizaciones abiertas, tablero, inventario y precios; gerencia además campañas y auditoría |
| Power BI (solo lectura) | `GET /api/reporte` con cabecera `X-Report-Token` (requiere `REPORT_TOKEN` en `.env`) |

## Flujo implementado

1. El cliente busca por marca/línea/año y envía la solicitud (nombre, tipo de cliente, canal, Ley 1581 y, aparte, la autorización de seguimiento).
2. **Con existencias**: la API calcula precio y vigencia, registra la hora y envía el correo en segundos (respuesta automática).
3. **Sin existencias**: Gemini clasifica la urgencia y redacta un borrador; el asesor lo revisa y confirma en la bandeja.
4. **Cierre** con motivo; una venta ganada descuenta existencias.
5. **Seguimiento**: solo con autorización, máximo 2 mensajes, con baja y dos versiones A/B del recordatorio.
6. **Tablero**: tiempo de respuesta (mediana), respuestas automáticas, tasa de cierre, canal, recuperadas, conversión por segmento, ROAS por campaña y A/B, con línea base y meta.

## Pruebas

```bash
npm test
```

`npm test` (SQLite, ~100 pruebas de flujo, validación, roles, auditoría, seguridad e IA) y `npm run test:pg` (mismo set sobre Postgres).

## Controles de seguridad en la API

| # | Control | Dónde |
|---|---|---|
| 1 | Autenticación con hash (bcrypt) | `server/seed.js`, `server/app.js` (login) |
| 2 | Rol verificado en el servidor; solo gerencia cambia precios | `server/auth.js`, rutas `PUT /api/referencias/...` |
| 3 | Validación de entradas y SQL parametrizado | `server/validate.js`, `server/services/` |
| 4 | Claves en variables de entorno | `server/config.js`, `.env` (ignorado por git) |
| 5 | Solo datos del caso (CSV de ejemplo en `data/`) | `data/` |
| 6 | Usuario y hora de cada cambio | tabla `auditoria`, `server/util.js` |
| 7 | Respaldo y restauración de SQLite | `npm run respaldo`, `npm run restaurar -- <archivo>` |
| 8 | Clave de Gemini solo en la API; el asesor confirma | `server/ai.js`, bandeja |

Además: cabeceras de seguridad (CSP, X-Frame-Options), límite de intentos de login y de solicitudes, y sesiones en cookie `HttpOnly` + `SameSite=Strict`.

## Configuración (`.env`)

Ver `.env.example`. Por defecto `AI_MODE=mock` y `MAIL_MODE=log` permiten probar todo sin claves ni red:

- `AI_MODE=gemini` + `GEMINI_API_KEY` → usa Gemini.
- `MAIL_MODE=smtp` + `GMAIL_USER` + `GMAIL_APP_PASSWORD` → envía por Gmail con contraseña de aplicación.

## Estructura

```
server/   app Express, rutas, db/, services/, ai.js, mail.js
public/   frontend de clientes (/) y del equipo (/equipo/)
data/     CSV de referencias y campañas (DATOS DE EJEMPLO: reemplazar por los del expediente)
scripts/  respaldo y restauración
docs/     api.md, despliegue.md, ia.md
tests/    pruebas con node:test
```

## Documentación y evidencias

- `docs/seguridad.md` — 8 controles y pentest simulado · `docs/ia.md` — nota de IA · `docs/despliegue.md` — Vercel + Supabase · `docs/api.md` — endpoints · `docs/entregables.md` — checklist de entrega.
- Usuarios de prueba por rol: se entregan solo por el formulario del profesor, nunca en el repositorio.

## Aportes

Ver la tabla por integrante en `docs/entregables.md` (pendiente de nombres) y el historial de commits.
