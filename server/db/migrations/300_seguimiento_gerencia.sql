CREATE TABLE IF NOT EXISTS configuracion (
  clave TEXT PRIMARY KEY,
  valor TEXT NOT NULL,
  actualizado_en TEXT NOT NULL DEFAULT ''
);
INSERT OR IGNORE INTO configuracion (clave, valor) VALUES ('plazo_seguimiento_min', '1440');
INSERT OR IGNORE INTO configuracion (clave, valor) VALUES ('umbral_roas', '2');
INSERT OR IGNORE INTO configuracion (clave, valor) VALUES ('costo_max_venta', '0');
ALTER TABLE cotizaciones ADD COLUMN venta_cruzada INTEGER NOT NULL DEFAULT 0;
ALTER TABLE campanas ADD COLUMN canal TEXT;
ALTER TABLE campanas ADD COLUMN umbral_roas REAL;
ALTER TABLE campanas ADD COLUMN costo_max_venta REAL;
ALTER TABLE campanas ADD COLUMN ultima_alerta_en TEXT;
-- (la columna usuarios.activo la crea la migracion 200 al reconstruir la tabla)
CREATE TABLE IF NOT EXISTS alertas_roas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campana TEXT NOT NULL,
  roas REAL NOT NULL,
  umbral REAL NOT NULL,
  creada_en TEXT NOT NULL
);
