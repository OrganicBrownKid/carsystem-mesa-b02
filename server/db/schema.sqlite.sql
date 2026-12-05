CREATE TABLE IF NOT EXISTS usuarios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL,
  rol TEXT NOT NULL CHECK (rol IN ('asesor','gerencia')),
  hash TEXT NOT NULL,
  creado_en TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS referencias (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  codigo TEXT NOT NULL UNIQUE,
  marca TEXT NOT NULL,
  linea TEXT NOT NULL,
  anio INTEGER NOT NULL,
  nombre TEXT NOT NULL,
  precio REAL NOT NULL CHECK (precio > 0),
  existencias INTEGER NOT NULL CHECK (existencias >= 0),
  punto_reorden INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS campanas (
  codigo TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  costo REAL NOT NULL DEFAULT 0 CHECK (costo >= 0)
);
CREATE TABLE IF NOT EXISTS cotizaciones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  codigo TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL,
  email TEXT NOT NULL,
  tipo_cliente TEXT NOT NULL CHECK (tipo_cliente IN ('taller_recurrente','taller_credito','particular')),
  canal TEXT NOT NULL CHECK (canal IN ('web','whatsapp','telefono','presencial','otro')),
  campana TEXT,
  referencia_id INTEGER NOT NULL REFERENCES referencias(id),
  cantidad INTEGER NOT NULL CHECK (cantidad > 0),
  notas TEXT,
  acepta_ley1581 INTEGER NOT NULL CHECK (acepta_ley1581 = 1),
  acepta_seguimiento INTEGER NOT NULL DEFAULT 0,
  baja INTEGER NOT NULL DEFAULT 0,
  estado TEXT NOT NULL CHECK (estado IN ('respondida_auto','pendiente_asesor','respondida_asesor','cerrada')),
  precio_unitario REAL NOT NULL,
  total REAL NOT NULL,
  vigencia_hasta TEXT NOT NULL,
  creada_en TEXT NOT NULL,
  respondida_en TEXT,
  respuesta_auto INTEGER NOT NULL DEFAULT 0,
  atendida_por TEXT,
  urgencia TEXT CHECK (urgencia IN ('alta','media','baja')),
  borrador TEXT,
  ia_fuente TEXT,
  cierre_resultado TEXT CHECK (cierre_resultado IN ('ganada','perdida')),
  cierre_motivo TEXT,
  cerrada_en TEXT,
  cerrada_por TEXT
);
CREATE INDEX IF NOT EXISTS idx_cot_estado ON cotizaciones(estado);
CREATE TABLE IF NOT EXISTS seguimientos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cotizacion_id INTEGER NOT NULL REFERENCES cotizaciones(id),
  version TEXT NOT NULL CHECK (version IN ('A','B')),
  enviado_en TEXT NOT NULL,
  enviado_por TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS correos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cotizacion_id INTEGER,
  destinatario TEXT NOT NULL,
  asunto TEXT NOT NULL,
  cuerpo TEXT NOT NULL,
  modo TEXT NOT NULL,
  estado TEXT NOT NULL,
  error TEXT,
  creado_en TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS auditoria (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario TEXT NOT NULL,
  accion TEXT NOT NULL,
  entidad TEXT NOT NULL,
  entidad_id TEXT,
  detalle TEXT,
  fecha TEXT NOT NULL
);
