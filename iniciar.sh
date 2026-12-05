#!/usr/bin/env bash
# Un solo comando: instala dependencias, crea la base, carga los CSV y levanta la API + frontend.
set -euo pipefail
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "Se requiere Node.js >= 22.5"; exit 1; }
[ -d node_modules ] || npm ci --no-audit --no-fund
[ -f .env ] || cp .env.example .env
exec node --disable-warning=ExperimentalWarning server/index.js
