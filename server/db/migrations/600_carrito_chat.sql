-- Rama carrito-chat (rango 600-699): cotizacion con varias referencias y chat con el asesor.
-- Los items conviven con cotizaciones.referencia_id/cantidad (primera linea), que se conservan por compatibilidad.
CREATE TABLE IF NOT EXISTS cotizacion_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cotizacion_id INTEGER NOT NULL REFERENCES cotizaciones(id),
  referencia_id INTEGER NOT NULL REFERENCES referencias(id),
  cantidad INTEGER NOT NULL CHECK (cantidad > 0),
  precio_unitario REAL NOT NULL,
  subtotal REAL NOT NULL,
  disponible_al_cotizar INTEGER NOT NULL DEFAULT 0 CHECK (disponible_al_cotizar IN (0,1))
);
CREATE INDEX IF NOT EXISTS idx_items_cot ON cotizacion_items(cotizacion_id);

CREATE TABLE IF NOT EXISTS conversaciones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cotizacion_id INTEGER REFERENCES cotizaciones(id), -- NULL: chat abierto desde el asistente (sin cotizacion)
  estado TEXT NOT NULL DEFAULT 'abierta' CHECK (estado IN ('abierta','cerrada')),
  creada_en TEXT NOT NULL,
  ultimo_mensaje_en TEXT NOT NULL,
  primera_respuesta_en TEXT,
  atendida_por TEXT,
  cerrada_en TEXT,
  cerrada_por TEXT
);
CREATE INDEX IF NOT EXISTS idx_conv_cot ON conversaciones(cotizacion_id);
CREATE INDEX IF NOT EXISTS idx_conv_estado ON conversaciones(estado, ultimo_mensaje_en);

CREATE TABLE IF NOT EXISTS mensajes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conversacion_id INTEGER NOT NULL REFERENCES conversaciones(id),
  autor TEXT NOT NULL CHECK (autor IN ('cliente','asesor','sistema')),
  usuario TEXT,
  texto TEXT NOT NULL,
  creado_en TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_msg_conv ON mensajes(conversacion_id, id);
