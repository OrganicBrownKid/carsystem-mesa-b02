# Despliegue

**Estado: publicado.** Frontend + API en un solo proceso (Express 5, Node 22) sobre **Vercel**; datos en **Supabase (Postgres)**. También arranca en local con un comando (SQLite).

| Qué | Dónde |
|---|---|
| MVP / API | `https://carsystem-mesa-b02-bio-frame.vercel.app` · `/api` |
| Base de datos | Supabase, proyecto en `ca-central-1`, acceso solo por el *pooler* de transacciones; RLS activado en todas las tablas públicas (sin políticas: nada se lee con la llave pública) |
| Repositorio | `https://github.com/OrganicBrownKid/carsystem-mesa-b02` |
| Local | `./iniciar.sh` o `iniciar.bat` (SQLite, `carsystem.db` fuera del repo) |

## Por qué esta elección
- Vercel y Supabase tienen plan gratuito, URL pública con HTTPS y no piden pago (regla 2 de la guía).
- Vercel no conserva archivos entre ejecuciones, por eso en la nube la base es Postgres y no SQLite; el adaptador `server/db/postgres.js` tiene la misma interfaz que `server/db/sqlite.js` y las migraciones están duplicadas en `server/db/pg/migrations/`.
- La API, las claves y la base **nunca** están en el navegador: el frontend solo llama a `/api`.

## Cómo se entra
- Clientes: URL pública `/`.
- Equipo: `/equipo/` con usuario y clave por rol. Las claves de prueba se entregan por el formulario docente, **nunca** en el repositorio.

## Controles activados
Ver la tabla de controles del README. Al publicar: solo HTTPS, la base sin exponer, claves solo en variables de entorno de Vercel, usuarios de prueba sin contraseñas por defecto y alerta de presupuesto. Tras la calificación: retirar la publicación y revocar claves.

## Desviación declarada frente a la guía
La guía propone Make (webhook) para correos, seguimiento y alerta de ROAS. Este equipo no usa Make ni Zapier: la API envía los correos con Gmail (nodemailer, contraseña de aplicación), el seguimiento sale del endpoint de arriba y la alerta de ROAS sale por correo a gerencia (máx. una cada 24 h). Misma función, sin servicio externo adicional.


## Seguimiento a 2 minutos sin temporizadores
Vercel no ejecuta procesos en segundo plano ni temporizadores. Se resolvió así:
- `POST|GET /api/seguimiento/procesar` envía los recordatorios cuyo plazo (`plazo_seguimiento_min`) ya venció, con las mismas reglas del envío manual: autorización de seguimiento, sin baja y **máximo 2 por cotización**. Acepta gerencia con sesión o un token (`X-Report-Token` / `Authorization: Bearer`, valor de `REPORT_TOKEN` o `CRON_SECRET`).
- **Disparador automático sin servicios externos:** `POST /api/seguimiento/tick` (público, limitado a 10 por minuto y sin devolver datos). Las páginas de la tienda lo llaman como máximo una vez por minuto por navegador y envía solo lo que ya venció y está permitido. Así el seguimiento sale aunque no haya cron externo, mientras alguien use el sitio.
- Respaldo diario con **Vercel Cron** (`vercel.json`, `crons`).
- Para la **prueba del jurado**: gerencia pone `plazo_seguimiento_min = 2` (Administración → configuración, o `PUT /api/admin/configuracion`) y un disparador externo gratuito (p. ej. cron-job.org) llama cada minuto a la URL con la cabecera del token. También se puede ejecutar a mano:
```
curl -X POST -H "X-Report-Token: $REPORT_TOKEN" https://carsystem-mesa-b02-bio-frame.vercel.app/api/seguimiento/procesar
```

## Variables de entorno en producción
`NODE_ENV=production`, `SESSION_SECRET`, `CRON_SECRET` (necesario para el Vercel Cron; puede ser igual a REPORT_TOKEN), `DATABASE_URL` (Supabase), `AI_MODE=gemini`, `GEMINI_API_KEY`, `MAIL_MODE=smtp`, `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `PUBLIC_URL`, `REPORT_TOKEN`, `SEED_ASESOR_PASSWORD`, `SEED_GERENCIA_PASSWORD`.

## Supabase (Postgres)
`server/db/index.js` elige la base: si `DATABASE_URL` empieza por `postgres`, usa Postgres (`server/db/postgres.js`, paquete `pg`, SSL, máximo 3 conexiones por instancia, sin prepared statements con nombre); si no, usa SQLite (`DB_FILE`). Local y pruebas siguen con SQLite.

**1. Variables en Vercel** (Project → Settings → Environment Variables): `DATABASE_URL` con la cadena del **pooler de transacción** de Supabase (Project Settings → Database → Connection string → *Transaction pooler*, puerto 6543), `NODE_ENV=production`, `SESSION_SECRET`, `CRON_SECRET` (necesario para el Vercel Cron; puede ser igual a REPORT_TOKEN), `PUBLIC_URL`, `REPORT_TOKEN`, `AI_MODE`/`GEMINI_API_KEY`, `MAIL_MODE`/`GMAIL_USER`/`GMAIL_APP_PASSWORD`, `SEED_ASESOR_PASSWORD`, `SEED_GERENCIA_PASSWORD`. Opcional: `PG_SSL_STRICT=1` para validar el certificado del servidor.

**2. Crear las tablas.** Las migraciones corren solas al arrancar (con candado de Postgres, `PG_MIGRAR=0` lo desactiva). Para correrlas a mano desde su equipo con la cadena en el entorno, nunca escrita en un archivo del repositorio:

```
DATABASE_URL='postgresql://...' npm run migrar:pg
```
Aplica `server/db/pg/schema.sql` y `server/db/pg/migrations/*.sql` en orden de nombre, una sola vez cada una (tabla `migraciones`). Cada migración nueva de `server/db/migrations/NNN_*.sql` necesita su equivalente en `server/db/pg/migrations/` con el mismo nombre (tipos `BIGINT GENERATED BY DEFAULT AS IDENTITY`, `DOUBLE PRECISION`, banderas 0/1 en `SMALLINT`, fechas como texto ISO).

**3. Datos iniciales:** al primer arranque la API siembra catálogo y usuarios si las tablas están vacías (las claves salen de `SEED_*`).

**4. Respaldos:** en Supabase los hace la plataforma (Database → Backups); `POST /api/admin/respaldo` responde 501 en ese modo.

**Seguridad:** la `DATABASE_URL` contiene la contraseña de la base: **nunca** va en el repositorio, en un `.env` versionado ni en un chat. Solo en las variables de entorno de Vercel y en su terminal al migrar.

**Pruebas del dialecto Postgres sin servidor:** `npm run test:pg` (o `DB_ENGINE=pglite npm test`) corre toda la suite sobre Postgres en memoria (`@electric-sql/pglite`).
