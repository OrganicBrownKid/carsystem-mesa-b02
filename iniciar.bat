@echo off
REM Un solo comando: instala dependencias, crea la base, carga los CSV y levanta la API + frontend.
cd /d "%~dp0"
where node >nul 2>nul || (echo Se requiere Node.js 22.5 o superior & exit /b 1)
if not exist node_modules call npm ci --no-audit --no-fund
if not exist .env copy .env.example .env >nul
node --disable-warning=ExperimentalWarning server\index.js
