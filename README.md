# carsystem-mesa-b02

Bootcamp 2 · **CarSystem 360** · **Reto avanzado** (nivel alto, no el intermedio): producto mínimo viable (MVP). Reduce el tiempo de respuesta de las cotizaciones (hoy mediana de 4 h, cierre 45,8 %) y evita perder al cliente después.

API (Node 22 + Express 5) y frontend servidos por **un solo proceso**. SQLite en local, Supabase/Postgres en la nube (Vercel).

| | |
|---|---|
| **MVP (URL pública, HTTPS)** | <https://carsystem-mesa-b02-bio-frame.vercel.app> |
| **API** | `https://carsystem-mesa-b02-bio-frame.vercel.app/api` |
| **Repositorio** | <https://github.com/OrganicBrownKid/carsystem-mesa-b02> |
| **Integrantes** | `integrantes.txt` |

## Cómo probar el MVP

**Opción A — en línea:** abra la URL. Clientes en `/`; equipo (asesor y gerencia) en `/equipo/`. Las claves de los usuarios de prueba por rol **se entregan solo por el formulario docente**, nunca en este repositorio.

**Opción B — local con un solo comando** (Node.js ≥ 22.5):
```bash
./iniciar.sh        # Linux / macOS
```
```bat
iniciar.bat         :: Windows
```
Instala dependencias, crea `.env` desde `.env.example`, crea `carsystem.db`, carga los CSV de `data/` y levanta <http://localhost:3000>. En el primer arranque imprime **una sola vez** las claves de `asesor1` y `gerencia1` si no están definidas en `.env`.

### Recorrido sugerido (5 minutos)
1. En `/` busque una referencia (marca/línea/año), añádala al carrito o solicite cotización (nombre, tipo de cliente, canal, Ley 1581; el seguimiento es una casilla aparte, sin marcar).
2. **Con existencias:** respuesta automática con precio y vigencia, correo en segundos.
3. **Sin existencias:** entra a la bandeja con urgencia y borrador de Gemini; el asesor revisa y confirma en `/equipo/`.
4. Cierre con motivo (ganada/perdida); una venta descuenta existencias.
5. El **tablero** (gerencia/asesor) muestra los 9 indicadores con línea base y meta, y cambia al cotizar o cerrar.
6. Seguimiento: máximo 2 mensajes, con autorización y baja (enlace en el correo).

| Dónde | URL |
|---|---|
| Clientes (público) | `/` · `/?c=WA-CMP01` registra la campaña |
| Equipo Carsystem | `/equipo/` — bandeja, cotizaciones, seguimiento, tablero, inventario y precios; gerencia además campañas, RFM y auditoría |
| Reporte de solo lectura | `GET /api/reporte` con cabecera `X-Report-Token` (para Power BI u otra herramienta) |
| Seguimiento vencido | `POST /api/seguimiento/procesar` (token o gerencia) — ver `docs/despliegue.md` |

## Scripts
| Comando | Qué hace |
|---|---|
| `./iniciar.sh` / `iniciar.bat` | Arranque completo con un comando |
| `npm start` | Solo levanta la API + frontend |
| `npm test` | ~105 pruebas (flujo, precios, validación, roles, auditoría, seguridad, IA) sobre SQLite |
| `npm run test:pg` | La misma suite sobre Postgres en memoria (pglite) |
| `npm run migrar:pg` | Aplica las migraciones a Postgres (`DATABASE_URL` en el entorno) |
| `npm run respaldo` / `npm run restaurar -- <archivo>` | Respaldo y restauración de SQLite |
| `node scripts/cargar-csv.js` | Carga los CSV del expediente a la base |
| `node scripts/medir-ia.js` | Mide precisión (10 PQR) y ataques (3) de la IA |

## Controles de seguridad (evidencia en `docs/seguridad.md`)
| # | Control | Dónde |
|---|---|---|
| 1 | Autenticación con hash (bcrypt) | `server/seed.js`, `server/auth.js` |
| 2 | Rol verificado en la API; solo gerencia cambia precios | `server/auth.js`, `PUT /api/referencias/...` |
| 3 | Validación de entradas y SQL parametrizado | `server/validate.js`, `server/services/` |
| 4 | Claves en variables de entorno | `server/config.js`, `.env` (ignorado por git) |
| 5 | Solo datos del caso | `data/` |
| 6 | Usuario y hora de cada cambio | tabla `auditoria` |
| 7 | Respaldo y restauración | `scripts/respaldo.js`, `scripts/restaurar.js` |
| 8 | Clave de Gemini solo en la API; el asesor confirma | `server/ai.js` |

Además: cabeceras de seguridad (CSP estricta), CSRF por origen, límite de intentos, anti-bot en formularios públicos, doble factor opcional por correo (OTP) y RLS en Supabase.

## Uso responsable de la IA
Declarada en `docs/ia.md`: el código se generó con apoyo de Claude Code y se revisó con pruebas; Gemini solo clasifica urgencia y redacta borradores. **La IA nunca fija precios** (salen de la tabla `referencias`), un borrador con cifras o promesas se descarta, y el asesor confirma. Incluye tres ejemplos declarados y corregidos y la medición de precisión y ataques.

## Documentación (`docs/`)
`entregables.md` (checklist) · `despliegue.md` (dónde, por qué, cómo se entra, controles) · `negocio.md` (informe de negocio) · `redes-sociales.md` (lanzamiento) · `ia.md` · `seguridad.md` · `api.md` · `PARALELO.md` (trabajo en equipo por ramas).
**Power BI:** el `.pbix` no se entrega en esta versión (no hay integrante de analítica); el tablero está en el propio MVP y `/api/reporte` queda listo para conectarlo.

## Configuración (`.env`)
Ver `.env.example`. Por defecto `AI_MODE=mock` y `MAIL_MODE=log` permiten probar todo sin claves ni red. `AI_MODE=gemini` + `GEMINI_API_KEY` activa Gemini; `MAIL_MODE=smtp` + `GMAIL_USER` + `GMAIL_APP_PASSWORD` envía por Gmail. Nunca suba claves al repositorio.

## Estructura
```
server/   app Express, routes/, services/, db/ (SQLite + Postgres), ai.js, mail.js
public/   frontend de clientes (/) y del equipo (/equipo/)
data/     CSV del catálogo y expediente del caso
scripts/  respaldo, restauración, carga de CSV, medición de IA, migraciones
docs/     documentación y entregables
tests/    pruebas con node:test
api/      punto de entrada de Vercel
```

## Aportes del equipo
| Integrante | Curso / rol | Aportes |
|---|---|---|
| Andrés Felipe Arbeláez Díez | IA Generativa | Creó y configuró el proyecto en Supabase y lo conectó con Vercel (variables de entorno y base de datos en la nube). Diseñó el chat de WhatsApp del flujo de atención y mejoró los menús de navegación con apoyo de IA. |
| Danelly Andrea Mira Agudelo | Análisis y Visualización de Datos | Extrajo, limpió y preparó el dataset base (9 archivos CSV) con Python en Google Colab: trató nulos y duplicados y estandarizó fechas y precios. Diseñó la arquitectura de ciberseguridad (hash de contraseñas, roles RBAC, anti-bot, doble factor 2FA y auditoría), que se implementó en el backend, y redactó la documentación técnica de la limpieza de datos (ETL) y de la seguridad. |
| Andrés Felipe Gutiérrez Castaño | Dirección del equipo | Dirigió el equipo y supervisó las funciones de backend y frontend. Rediseñó el panel de administrador y las ventanas modales, e incorporó y conectó las APIs del sistema. |
| Johnnatan Alzate Isaza | Contenidos digitales | Diseñó las plantillas del frontend y el lanzamiento de la nueva imagen de Carsystem. Definió la estrategia de contenidos, desarrolló las piezas de marketing digital, redactó las instrucciones y los prompts para Canva, diseñó las experiencias de usuario y optimizó el flujo comercial. |
| Juan José Mira Álvarez | IA Generativa y Automatización | Conectó GitHub, Vercel y Supabase, y organizó las carpetas de entregables en Drive. Desarrolló el frontend y las funcionalidades de cliente (tienda, carrito, cuentas, cotizaciones). Coordinó el trabajo con el asistente de IA (Claude Code), que generó el backend, la integración con Gemini, las pruebas y la documentación bajo su dirección. |

**Nota sobre los commits:** el código se generó con asistentes de IA (Claude Code) desde las cuentas del equipo, por eso la mayoría de los commits figuran a nombre de «Claude» o de «JJ M.Á». Esta tabla describe quién dirigió, revisó y aportó cada pieza; el uso de IA está declarado en `docs/ia.md`.
