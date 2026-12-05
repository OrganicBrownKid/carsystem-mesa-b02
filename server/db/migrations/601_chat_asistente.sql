-- carrito-chat: conversaciones abiertas desde el asistente de IA (sin cotizacion), destacadas en el panel.
-- (En SQLite cotizacion_id ya es opcional en 600; en Postgres se relaja en pg/migrations/601.)
ALTER TABLE conversaciones ADD COLUMN origen TEXT NOT NULL DEFAULT 'cotizacion';
ALTER TABLE conversaciones ADD COLUMN destacada INTEGER NOT NULL DEFAULT 0;
