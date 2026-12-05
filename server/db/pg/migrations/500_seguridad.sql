-- Rama ciberseguridad (rango 500-599). SQL compatible con SQLite y Postgres (sin AUTOINCREMENT).
-- Anti-bot (C8): la respuesta correcta NUNCA se guarda en claro ni viaja al cliente; solo su HMAC. Un solo uso.
CREATE TABLE IF NOT EXISTS antibot (
  id TEXT PRIMARY KEY,
  respuesta_hash TEXT NOT NULL,
  expira_en TEXT NOT NULL
);
-- 2FA por codigo (C7): un reto por intento de ingreso; el codigo se guarda solo como HMAC.
CREATE TABLE IF NOT EXISTS otp (
  id TEXT PRIMARY KEY,
  usuario TEXT NOT NULL,
  codigo_hash TEXT NOT NULL,
  expira_en TEXT NOT NULL,
  intentos INTEGER NOT NULL DEFAULT 0,
  usado INTEGER NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL
);
-- Correo donde llega el codigo y bloqueo temporal tras 3 codigos fallidos.
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS correo TEXT;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS otp_bloqueado_hasta TEXT;
