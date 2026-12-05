-- carrito-chat (Postgres): conversaciones abiertas desde el asistente de IA (sin cotizacion), destacadas en el panel.
ALTER TABLE conversaciones ALTER COLUMN cotizacion_id DROP NOT NULL;
ALTER TABLE conversaciones ADD COLUMN IF NOT EXISTS origen TEXT NOT NULL DEFAULT 'cotizacion';
ALTER TABLE conversaciones ADD COLUMN IF NOT EXISTS destacada SMALLINT NOT NULL DEFAULT 0;
