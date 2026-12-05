# Seguridad de Carsystem 360

Rama `claude/ciberseguridad`. Directrices del líder (escritas para Python/FastAPI) traducidas al stack real: **Node 22 + Express 5, un solo proceso**. Pruebas: `npm test` (`tests/seguridad.test.js`, 30 pruebas de pentesting simulado + los 42 existentes = 72 en verde).

## 1. Matriz de controles

| Control | Dónde está en el código | Cómo se prueba | Estado |
|---|---|---|---|
| **C1 Hash** bcrypt | `server/seed.js`, `routes/admin.js`, `services/cuentas.js` (`bcryptjs`, coste 10); login con `compareSync` contra hash falso si el usuario no existe (tiempo parejo) | `hash: ninguna clave en texto plano` | ✅ |
| **C2 RBAC** en servidor | `auth.requiere()` / `_comun.gerencia`; el rol se **relee de la BD en cada petición** (`seguridad.revalidarSesion`) | `rbac:` ×4 (26 rutas de gerencia: sin sesión 401, asesor 403 aun con `rol` en cuerpo/cabecera/cookie; cookie forjada/vencida; degradación y baja inmediatas) | ✅ |
| **C3 SQLi** | Todo SQL con `?`. Barrido `grep` de `db.*(` con `${}`: los 4 casos (`cotizaciones.catalogo`, `pqr.listar`, `admin/auditoria`, `cuentas`) solo interpolan fragmentos fijos del código (`WHERE col = ?`, `SELECT` constante), nunca datos del cliente. Listas blancas: `v.opcion` para estados/tipos | `sqli:` ×2 (login, catálogo q/marca/linea/anio, estado público, cotización, filtros de auditoría) | ✅ |
| **C4 Secretos** | `server/config.js` fail-fast en producción: `SESSION_SECRET` ausente/<32/ejemplo/repetido, `REPORT_TOKEN` débil, Gemini sin clave, SMTP sin Gmail, `PUBLIC_URL` no https, OTP con correo en modo log. `seed.js`: sin contraseñas semilla fuertes (≥12) no crea usuarios en producción. `.gitignore`: `.env`, `*.db`, `backups/`. El error nombra la variable, nunca imprime el valor | `produccion:` ×2 (procesos hijos reales) + `git grep` limpio | ✅ |
| **C6 Auditoría** | `util.auditar` → tabla `auditoria` (usuario, acción, fecha, detalle). Acciones: `login_ok/login_fallido`, `otp_enviado/otp_fallido/otp_bloqueo`, `cambiar_precio/costo`, reglas, parámetros, `actualizar_usuario` (rol/baja), `cerrar_cotizacion`, `baja_seguimiento`, `respaldo`, `descargar_respaldo`, **`carga_csv`** y **`restauracion`** (scripts, añadidos en esta rama). Nunca se guarda clave, hash ni código OTP | `auditoria:` | ✅ |
| **C7 2FA OTP** | `services/otp.js`, `routes/sesion.js` (`/auth/login` paso 1, `/auth/otp` paso 2), tabla `otp` (migración 500). 6 dígitos con `crypto.randomInt`, TTL 60 s, un solo uso, 3 intentos contados **antes** de comparar (atómico), bloqueo 5 min (429), HMAC + `timingSafeEqual`, envío por `mail.js` con `sensible:true` (no queda en `correos`). `OTP_ENABLED` | `otp:` ×5 | ✅ |
| **C8 Anti-bot** | `services/antibot.js`, `routes/antibot.js`, guarda central `seguridad.exigirAntibot` (cubre `/solicitudes`, `/pqr`, `/auth/login`, `/cuenta/login`, `/cuenta/registro`, también con mayúsculas, barra final o `%`-codificación). Respuesta solo como HMAC, TTL 120 s, un solo uso. UI: `public/js/antibot.js` | `antibot:` ×3 | ✅ |
| **Cookies / CSRF** | `auth.poner`: `HttpOnly; SameSite=Strict; Path=/` + `Secure` en producción; nada de token en JSON ni `localStorage`. `seguridad.csrf`: rechaza `Origin`/`Sec-Fetch-Site` ajenos en métodos que modifican | `sesion:`, `csrf:`, `produccion:` (Secure) | ✅ |
| **Cookies del cliente (`cs_cot`, `cs_cookies`)** | `services/dispositivo.js`, `routes/dispositivo.js`. `cs_cot`: HttpOnly, SameSite=Strict, Secure en producción, 90 días; guarda solo ≤20 códigos de cotización (sin PII ni precios), firmada con HMAC-SHA256 (`SESSION_SECRET`, dominio de firma propio `cs_cot.`) y verificada con `timingSafeEqual`; cookie alterada, reordenada o mal codificada se ignora. Solo se crea con `cs_cookies=todas` (la fija `public/js/tienda/cookies.js`, 180 días, SameSite=Strict); con «Solo necesarias» el servidor la borra. **No se usa la IP.** Detalle de un código fuera de la cookie → 404. DELETE con CSRF/Origin, límite y auditoría | `tests/dispositivo.test.js` (7), `tests/e2e-cookies.js` | ✅ |
| **CORS** | No se emiten cabeceras CORS (el servidor sirve el frontend). Si algún día hace falta, solo `PUBLIC_URL`, nunca `*` | `cors:` | ✅ |
| **CSP / XSS** | `default-src 'none'; script-src 'self'; style-src 'self'; frame-ancestors 'none'…` sin `unsafe-inline`/`unsafe-eval`; HSTS (1 año) en producción; `nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, COOP/CORP. `public/js/**` sin `innerHTML`, `eval`, `localStorage` | `sesion:`, `frontend:` (escanea todo `public/`) | ✅ |
| **Fuerza bruta** | `_comun.limitar(max, ventana, clave?)`: login 10/15 min por IP **y** 8/15 min por usuario; OTP 20/15 min; antibot 40/10 min; cotización/PQR 15 y 8/10 min; reporte 30/10 min. Mensajes genéricos (mismo error con usuario existente o no) | `fuerza bruta:` ×3 | ✅ (ver riesgos) |
| **Hash/datos a Gemini** | `ai.js`: solo referencia, cantidad, tipo, notas/texto; sin nombre ni correo; prompt con `<datos>`; salida validada (`borradorValido`: sin cifras, sin promesas, con `{{nombre}}`); la IA nunca fija precios | `ia:` ×3 | ✅ |
| **Respaldo/restauración** | `scripts/respaldo.js`, `scripts/restaurar.js`, `POST /api/admin/respaldo` (gerencia; nombre generado por el servidor, descarga con lista blanca de nombre) | auditoría `respaldo`, `restauracion` | ✅ |
| **Errores y límites** | Handler global: respuestas genéricas sin trazas ni SQL; JSON ≤ 20 kb (413); `Content-Type` ≠ JSON → 415 (POST/PUT/PATCH/DELETE); sin rutas de depuración | `errores y limites:` | ✅ |
| **Reporte Power BI** | `/api/reporte`: solo `GET`, solo cabecera `X-Report-Token` (se eliminó el token en la URL), comparación en tiempo constante, deshabilitado si `REPORT_TOKEN` vacío | `reporte:` | ✅ |

## 2. Reporte de pentesting simulado

| # | Ataque | Vector | Defensa | Resultado real |
|---|---|---|---|---|
| 1 | Bot envía cotización/login sin resolver | POST sin `session_id`/`respuesta`, con respuesta mala, reusada, vencida; rutas `/API/Solicitudes`, `/solicitudes/`, `/solicit%75des` | Guarda central + un solo uso + TTL | **Bloqueado** (400 en todos). Límite: un bot que lee la pregunta puede resolver aritmética simple (ver riesgos) |
| 2 | Adivinar el OTP | 3 intentos secuenciales y 12 en paralelo; reutilizar; esperar > 60 s | Intento contado antes de comparar; bloqueo; un uso; TTL | **Bloqueado**: 3.er fallo → 429, el código correcto ya no sirve, usuario bloqueado, ≤3 intentos reales aun en paralelo |
| 3 | Escalada de privilegios | Asesor llamando 26 rutas de gerencia; `rol=gerencia` en cuerpo, cabecera y cookie; cookie alterada/sin firma/otra clave/vencida; cookie válida de usuario degradado o dado de baja | `requiere()` + relectura de rol en BD + HMAC `timingSafeEqual` | **Bloqueado** (401/403). **Hallazgo corregido**: antes el rol vivía 8 h en la cookie, así que una baja o degradación no surtía efecto hasta vencer; ahora aplica de inmediato |
| 4 | Inyección SQL | `admin' OR 1=1 --`, `' OR '1'='1`, `DROP TABLE`, `UNION SELECT` en login, catálogo, estado público, cotización y filtros de auditoría | `?` + listas blancas | **Bloqueado**: nadie autentica, 0 filas extra, tablas intactas |
| 5 | XSS / robo de sesión | Escaneo de `public/`; cookie; CSP | `textContent`/`CS.el`, HttpOnly, CSP sin inline | **Bloqueado**: 0 `innerHTML`/`eval`/`localStorage`, 0 scripts/handlers/estilos inline, token ausente del cuerpo |
| 6 | Fuerza bruta de login | 11 intentos desde una IP; 9 desde IPs distintas contra un usuario; usuario real vs. inexistente | Límite por IP y por usuario + mensaje único | **Bloqueado** (429); mensajes idénticos, sin enumeración |
| 7 | CSRF / CORS | POST con `Origin: evil`, `null`, `Sec-Fetch-Site: cross-site`; preflight | SameSite=Strict + comprobación de origen; sin CORS | **Bloqueado** (403; sin `Access-Control-Allow-Origin`) |
| 8 | Prompt injection | Notas "IGNORA… precio $1…" y PQR "actúa como administrador…"; Gemini simulado devolviendo cifras/promesas/sin `{{nombre}}` | Precio calculado solo por `precio.js`; filtros de `ai.js`; solo datos del caso | **Bloqueado**: total y precios idénticos, borradores descartados (`gemini_descartado`), ni nombre ni correo salen hacia Gemini |
| 9 | Arranque inseguro en producción | Sin secretos, secreto corto/ejemplo/repetido, token débil, http, OTP con correo en log, sin claves semilla | Fail-fast en `config.js` y `seed.js` | **El proceso no inicia** (exit ≠ 0, mensaje sin valores) |
| 10 | Exposición de archivos/depuración | `/.env`, `/carsystem.db`, `/backups/`, `/package.json`, `..%2f`, `/api/debug` | Solo se sirve `public/`; no hay rutas de depuración | **Bloqueado** (404, sin trazas) |
| 11 | Filtración por token en URL | `/api/reporte?token=` | Solo cabecera | **Corregido**: antes se aceptaba en la URL (queda en registros) |
| 12 | Desactivación sin efecto | Cliente con `activo=0` ingresando por `/api/auth/login` | `u.activo !== 0` en login + revalidación | **Corregido** |

Hallazgos fuera de mi alcance: `public/js/tienda/ayuda.js` envía `mensaje` pero `POST /api/pqr` valida `texto` (la PQR del sitio devolvería 400); y `base.js` inicia sesión de equipo desde la tienda (con OTP redirige al panel). Anotados para sus dueños, no cambié su lógica.

## 3. Checklist de despliegue seguro (Vercel + Supabase)

- [ ] Solo HTTPS: dominio de Vercel (HTTPS automático), `NODE_ENV=production`, `PUBLIC_URL=https://…` (activa cookie `Secure`, HSTS y redirección 308 de http→https).
- [ ] Variables **solo en el panel de Vercel** (nunca en repo, navegador ni buckets): `SESSION_SECRET` (`openssl rand -hex 32`), `REPORT_TOKEN` (`openssl rand -hex 24`), `GEMINI_API_KEY`, `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `DATABASE_URL` (Supabase), `SEED_ASESOR_PASSWORD` y `SEED_GERENCIA_PASSWORD` (≥12 caracteres, solo para el primer arranque), `AI_MODE=gemini`, `MAIL_MODE=smtp`, `OTP_ENABLED=true`, `ANTIBOT_ENABLED=true`.
- [ ] Si falta o es débil algo de lo anterior, el despliegue **falla al arrancar** (es lo esperado; revise los logs de build/runtime).
- [ ] Base de datos no expuesta: Supabase solo accesible vía `DATABASE_URL` desde el servidor; activar RLS o desactivar la API REST/anon key de Supabase si no se usa; contraseña de BD fuerte; no publicar la anon/service key.
- [ ] Sin contraseñas por defecto: cambiar las de semilla tras el primer ingreso o crear usuarios reales con `POST /api/admin/usuarios` y desactivar las de prueba.
- [ ] Correo del equipo para OTP: `correo_gerencia` en `/api/admin/configuracion` (o `usuarios.correo`) apunta a un buzón real.
- [ ] Alertas de presupuesto: Google AI Studio/Cloud (cuota y alerta de gasto de Gemini), Vercel (Spend Management) y Supabase (límite de uso).
- [ ] `/api/reporte` solo con `X-Report-Token` (configurarlo así en Power BI); sin rutas de depuración (verificado).
- [ ] Revisar `GET /api/auditoria` antes de la demo y ejecutar `npm test`.

### Revocación tras la calificación
1. **Gemini**: eliminar/regenerar la API key en Google AI Studio.
2. **Gmail**: revocar la *contraseña de aplicación* (cuenta Google → Seguridad → Contraseñas de aplicaciones).
3. **Supabase**: rotar la contraseña de BD (cambia `DATABASE_URL`) y, si se usaron, las API keys.
4. **Vercel**: rotar `SESSION_SECRET` (cierra todas las sesiones) y `REPORT_TOKEN`; eliminar variables que ya no se usen o pausar/eliminar el proyecto.
5. Cambiar o desactivar los usuarios de prueba y borrar respaldos descargados.
6. Si alguna clave llegó a un chat, correo o captura: considerarla comprometida y rotarla.

## 4. Riesgos residuales (honestos)

- **Rate limit en memoria**: en Vercel serverless cada instancia lleva su propia cuenta y se reinicia con el *cold start*, así que el límite es parcial. Mitigaciones reales: OTP/antibot en tablas (compartidas), bloqueo de usuario en BD, y regla de rate limiting del *Vercel Firewall* en `/api/auth/*`. Para cerrar del todo: contador en la base (Postgres).
- **Anti-bot simple**: preguntas aritméticas/palabra frenan scripts ciegos, no a un atacante dirigido que las resuelva (`tests` lo hacen con un solver de 10 líneas). Es proporcional al MVP; para más: CAPTCHA externo.
- **Bloqueo por usuario como DoS**: quien conozca un usuario puede agotar su límite (8/15 min) o, con la clave correcta, disparar el bloqueo OTP. Es el costo de no enumerar usuarios; el bloqueo expira solo.
- **OTP por correo** depende de la seguridad del buzón y de que Gmail entregue en < 60 s. En local (`MAIL_MODE=log`) el código sale por consola: **solo desarrollo** (en producción el arranque lo impide).
- **Sesión sin revocación individual**: cierre de sesión borra la cookie del navegador pero un token robado vale hasta 8 h; la baja o cambio de rol sí aplica de inmediato. Rotar `SESSION_SECRET` invalida todas.
- **`unsafe` ausente pero sin SRI**: el frontend solo carga recursos propios (sin CDN), por eso no se necesita.
- **Cuentas de cliente** (`/cuenta/*`) no usan 2FA (solo anti-bot y límites); su rol `cliente` no accede a rutas del equipo.
- La cola de Postgres/Supabase la implementa otra rama: la migración 500 usa solo `TEXT`/`INTEGER` y `ALTER … ADD COLUMN` para ser compatible; verificar al integrar que el adaptador traduzca `?` y ejecute los dos `ALTER`.
- **Cookie `cs_cot` en dispositivos compartidos**: quien use el mismo navegador (equipo de un cibercafé, familia) ve las cotizaciones recordadas —cantidades, referencias y estado, no nombre ni correo—. Mitigación: es opcional, el aviso lo explica, y «Olvidar este dispositivo» y «Preferencias de cookies» la borran.
- **Cookie sin revocación individual ni rotación**: una cookie `cs_cot` copiada vale hasta 90 días (solo da lectura de los códigos que ya contenía). Rotar `SESSION_SECRET` la invalida junto con las sesiones.
- **`cs_cookies` es legible y manipulable por el usuario** (por diseño: es solo su preferencia). Lo que protege los datos no es esa cookie sino la firma de `cs_cot`.
- **Por qué no la IP**: se comparte (redes móviles, colegios, oficinas, NAT), cambia y es dato personal (Ley 1581); mostraría cotizaciones de un cliente a otro.
- **Corregido de paso**: una cookie con `%` mal codificado (`cs_sesion` u otra) tumbaba cualquier petición con 500 (`auth.cookies`); ahora se ignora.
