# Entregables — checklist (guía §6 «Entrega y evaluación»)

Fecha límite: **12-dic-2026**. Estado: ✅ listo · 🟡 parcial · ⬜ pendiente. Responsable entre paréntesis.

## A. Lo que se entrega (3 piezas)
| # | Entregable | Dónde va | Estado |
|---|---|---|---|
| 1 | **MVP funcionando**: URL pública HTTPS (o arranque local con un comando) | URL en `integrantes.txt` y formulario | ✅ `https://carsystem-mesa-b02-bio-frame.vercel.app` · local `./iniciar.sh` |
| 2 | **Repositorio** GitHub con README, `docs/`, `integrantes.txt` | `https://github.com/OrganicBrownKid/carsystem-mesa-b02` (rama `main`) | 🟡 falta PR/merge a `main` |
| 3 | **Usuario de prueba por rol** (asesor, gerencia, cliente) | **Solo en el formulario del profesor, NUNCA en el repo** | ⬜ (coordinador) |

## B. Contenido del repositorio
| Archivo | Qué debe decir | Estado |
|---|---|---|
| `README.md` | Cómo probar (URL/arranque), scripts, evidencias, aportes por integrante, nota de IA | ✅ |
| `integrantes.txt` | Nombres, URL MVP, URL API, repo | 🟡 faltan nombres |
| `docs/despliegue.md` | Dónde corre (Vercel + Supabase), variables, desviación Gmail vs Make | 🟡 completar |
| `docs/negocio.md` | Frente de negocio (KPIs, impacto, plan) | ⬜ (equipo de negocio) |
| `docs/ia.md` | Nota de IA: **3 ejemplos declarados y corregidos** + precisión/ataques | 🟡 verificar los 3 ejemplos |
| `docs/seguridad.md` | Evidencia de los **8 controles** + pentest simulado + revocación | ✅ |
| `docs/api.md` | Contrato de endpoints | ✅ |
| Tabla de aportes | Quién hizo qué (commits por rol) | 🟡 en README, completar nombres |
| `.pbix` Power BI | Tablero conectado a `GET /api/reporte` (cabecera `X-Report-Token`) | ⬜ (negocio/datos) |

## C. Carpeta de Drive de los organizadores (MESA B-02)
Ruta: BOOTCAMP 2 → «Sábado 9am 4pm» → **MESA B-02** (hoy vacía). Subir **solo esto**, en orden:
1. `00_LEEME.txt` — URL del MVP, URL del repo, integrantes (3 líneas; no claves).
2. `01_Repositorio/` — acceso directo/enlace al repo (no copiar el código).
3. `02_Datos_Limpios/` — los 9 `clean_*.csv` (campañas, clientes, cotizaciones, interacciones, inventario, pqr, productos, publicaciones, ventas) + `Clean_data.ipynb` (Colab de limpieza).
4. `03_Seguridad/` — `Ciberseguridad.ipynb` (Colab) + `docs/seguridad.md` en PDF.
5. `04_PowerBI/` — `.pbix`.
6. `05_Documentos/` — `negocio.md`, `ia.md`, `despliegue.md` en PDF (opcional, ya están en el repo).
No subir: `.env`, claves, `carsystem.db`, `node_modules`, CSV crudos duplicados, la guía.

## D. Revisión previa a entregar
- [ ] `npm test`, `npm run test:pg` y e2e en verde.
- [ ] Copia limpia del repo + `./iniciar.sh` levanta con un comando.
- [ ] URL pública responde por HTTPS y el login de cada rol funciona.
- [ ] `git grep` sin claves; rotadas las expuestas en chat (Supabase secret, Gemini, Gmail, admin/seed).
- [ ] Correo real enviado y recibido (SMTP Gmail) — **no verificado aún**.
- [ ] Seguimiento a 2 min para el jurado: Vercel no tiene temporizadores → usar endpoint/Vercel Cron; declarar la desviación del webhook de Make.
- [ ] Vercel Authentication desactivada; alertas de presupuesto (Supabase/Vercel/Gemini).
- [ ] PR a `main` y producción desplegada desde `main`.
