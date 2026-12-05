-- Flujo de venta posterior a la cotizacion (rango 700-799): aceptacion, pago confirmado por el asesor y despacho.
-- Solo tablas nuevas. La cotizacion se cierra como ganada (motivo venta_concretada) al confirmar el pago.
CREATE TABLE IF NOT EXISTS ventas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cotizacion_id INTEGER NOT NULL UNIQUE REFERENCES cotizaciones(id),
  estado TEXT NOT NULL DEFAULT 'esperando_pago' CHECK (estado IN ('esperando_pago','pagada','despachada','cancelada')),
  aceptada_en TEXT NOT NULL,
  aceptada_via TEXT NOT NULL CHECK (aceptada_via IN ('enlace','correo','asesor')),
  aceptada_evidencia TEXT,
  pago_confirmado_en TEXT,
  pago_metodo TEXT,
  pago_referencia TEXT,
  pago_nota TEXT,
  pago_confirmado_por TEXT,
  despachado_en TEXT,
  transportadora TEXT,
  guia TEXT,
  despachado_por TEXT,
  creada_en TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ventas_estado ON ventas(estado, aceptada_en);

-- Medios de pago que se envian al cliente cuando acepta. Se deja VACIA: la llena gerencia desde el panel.
CREATE TABLE IF NOT EXISTS metodos_pago (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  detalle TEXT NOT NULL,
  activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0,1)),
  orden INTEGER NOT NULL DEFAULT 0
);

-- Respuestas de correo ya leidas del buzon (Gmail IMAP): una fila por mensaje, nunca se reprocesa.
CREATE TABLE IF NOT EXISTS buzon_procesados (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  message_id TEXT NOT NULL UNIQUE,
  remitente TEXT,
  asunto TEXT,
  recibido_en TEXT,
  resultado TEXT NOT NULL,
  cotizacion_id INTEGER REFERENCES cotizaciones(id)
);
