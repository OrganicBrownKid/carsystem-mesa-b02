-- Rama cuentas-pqr-ia. SQLite no permite alterar un CHECK: se reconstruye `usuarios` conservando ids.
-- (Ninguna tabla tiene claves foraneas hacia usuarios en este punto, asi que el DROP es seguro.)
CREATE TABLE usuarios_nueva (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL,
  rol TEXT NOT NULL CHECK (rol IN ('cliente','asesor','gerencia')),
  hash TEXT NOT NULL,
  activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0,1)),
  creado_en TEXT NOT NULL
);
INSERT INTO usuarios_nueva (id, usuario, nombre, rol, hash, activo, creado_en)
  SELECT id, usuario, nombre, rol, hash, 1, creado_en FROM usuarios;
DROP TABLE usuarios;
ALTER TABLE usuarios_nueva RENAME TO usuarios;

CREATE TABLE IF NOT EXISTS clientes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id INTEGER UNIQUE REFERENCES usuarios(id),
  nombre TEXT NOT NULL,
  correo TEXT NOT NULL UNIQUE,
  telefono TEXT,
  tipo TEXT CHECK (tipo IN ('taller_recurrente','taller_credito','particular')),
  segmento_rfm TEXT,
  creado_en TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS consentimientos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cliente_id INTEGER NOT NULL REFERENCES clientes(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('datos','seguimiento')),
  aceptado INTEGER NOT NULL CHECK (aceptado IN (0,1)),
  fecha TEXT NOT NULL,
  ip TEXT,
  fecha_baja TEXT
);
CREATE INDEX IF NOT EXISTS idx_cons_cliente ON consentimientos(cliente_id, tipo);
CREATE TABLE IF NOT EXISTS pqr (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cliente_id INTEGER REFERENCES clientes(id),
  nombre TEXT NOT NULL,
  correo TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('peticion','queja','reclamo','sugerencia')),
  texto TEXT NOT NULL,
  urgencia_ia TEXT CHECK (urgencia_ia IN ('alta','media','baja')),
  razon_ia TEXT,
  borrador_ia TEXT,
  ia_fuente TEXT,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','respondida')),
  respuesta TEXT,
  respondida_por TEXT,
  creada_en TEXT NOT NULL,
  respondida_en TEXT
);
CREATE INDEX IF NOT EXISTS idx_pqr_estado ON pqr(estado);
CREATE TABLE IF NOT EXISTS base_conocimiento (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pregunta TEXT NOT NULL,
  respuesta TEXT NOT NULL,
  activa INTEGER NOT NULL DEFAULT 1 CHECK (activa IN (0,1))
);
CREATE TABLE IF NOT EXISTS prompts_ia (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  version INTEGER NOT NULL UNIQUE,
  texto TEXT NOT NULL,
  activa INTEGER NOT NULL DEFAULT 0 CHECK (activa IN (0,1)),
  fecha TEXT NOT NULL,
  casos_prueba TEXT NOT NULL DEFAULT '[]'
);
ALTER TABLE cotizaciones ADD COLUMN cliente_id INTEGER REFERENCES clientes(id);
ALTER TABLE cotizaciones ADD COLUMN razon_ia TEXT;
