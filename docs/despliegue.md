# Despliegue (borrador — se completa en la Fase 2)

> Estado: **local funcionando**. Vercel y Supabase los crea otro integrante; esta sección se completa al conectarlos.

## Dónde se publica y por qué (decisión del equipo)
- **Local (ya disponible):** `./iniciar.sh` o `iniciar.bat`; un solo proceso con SQLite. Cumple la regla del reto de poder levantarse con un comando siguiendo el README.
- **Nube (pendiente):** frontend + API en Vercel y datos en Supabase (Postgres), con URL pública HTTPS.
  - Vercel no conserva archivos entre ejecuciones, por eso en la nube la base es Postgres y **no** SQLite.
  - Falta: adaptador `server/db/postgres.js` (misma interfaz que `server/db/sqlite.js`), `schema.pg.sql` y el punto de entrada para Vercel.

## Cómo se entra
- Clientes: URL pública `/`.
- Equipo: `/equipo/` con usuario y clave por rol. Las claves de prueba se entregan por el formulario docente, **nunca** en el repositorio.

## Controles activados
Ver la tabla de controles del README. Al publicar: solo HTTPS, la base sin exponer, claves solo en variables de entorno de Vercel, usuarios de prueba sin contraseñas por defecto y alerta de presupuesto. Tras la calificación: retirar la publicación y revocar claves.

## Desviación declarada frente a la guía
La guía propone Make para correos y seguimiento. Este equipo envía los correos desde la propia API con Gmail (contraseña de aplicación) y deja el seguimiento con autorización separada, baja y máximo dos mensajes dentro de la API. Si el frente de negocio necesita un webhook de Make, se añade como salida opcional.

## Variables de entorno en producción
`NODE_ENV=production`, `SESSION_SECRET`, `DATABASE_URL` (Supabase), `AI_MODE=gemini`, `GEMINI_API_KEY`, `MAIL_MODE=smtp`, `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `PUBLIC_URL`, `REPORT_TOKEN`, `SEED_ASESOR_PASSWORD`, `SEED_GERENCIA_PASSWORD`.
