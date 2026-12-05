-- Rama carga-datos-reales (rango 400-499): datos historicos del expediente del caso.
-- DDL portable (SQLite/Postgres): solo CREATE TABLE IF NOT EXISTS, sin AUTOINCREMENT. Fechas como TEXT ISO.

-- Una fila por vehiculo compatible con una referencia (marca/linea y rango de anios opcional).
CREATE TABLE IF NOT EXISTS compatibilidad (
  referencia_id INTEGER NOT NULL REFERENCES referencias(id),
  orden INTEGER NOT NULL,
  marca TEXT NOT NULL,
  linea TEXT NOT NULL,
  anio_desde INTEGER,
  anio_hasta INTEGER,
  PRIMARY KEY (referencia_id, orden)
);

-- Inventario del expediente: lo que dice la hoja (registrado) frente al conteo fisico. Datos de ficha internos.
CREATE TABLE IF NOT EXISTS inventario_conteo (
  referencia_id INTEGER PRIMARY KEY REFERENCES referencias(id),
  sku TEXT NOT NULL,
  categoria TEXT,
  ubicacion TEXT,
  stock_registrado INTEGER NOT NULL,
  stock_fisico INTEGER NOT NULL,
  diferencia INTEGER NOT NULL,
  tiempo_reposicion_dias INTEGER,
  ultima_actualizacion_hoja TEXT,
  fecha_conteo_fisico TEXT,
  unidades_vendidas_jul_sep INTEGER,
  referencia_fabricante TEXT,
  garantia_meses INTEGER,
  proveedor TEXT
);

-- Datos del cliente del expediente que no caben en `clientes` (segmento original, condicion de pago, etc.).
CREATE TABLE IF NOT EXISTS clientes_expediente (
  cliente_codigo TEXT PRIMARY KEY,
  cliente_id INTEGER REFERENCES clientes(id),
  segmento TEXT,
  canal_preferido TEXT,
  ciudad TEXT,
  zona TEXT,
  fecha_registro TEXT,
  contacto TEXT,
  vehiculo_o_especialidad TEXT,
  condicion_pago TEXT,
  autoriza_tratamiento_datos TEXT
);

CREATE TABLE IF NOT EXISTS historico_cotizaciones (
  cotizacion_id TEXT PRIMARY KEY,
  fecha TEXT,
  cliente_codigo TEXT,
  sku TEXT,
  cantidad INTEGER,
  canal TEXT,
  horas_respuesta DOUBLE PRECISION,
  estado TEXT,
  motivo_perdida TEXT
);
CREATE TABLE IF NOT EXISTS historico_ventas (
  venta_id TEXT PRIMARY KEY,
  cotizacion_id TEXT,
  fecha TEXT,
  cliente_codigo TEXT,
  sku TEXT,
  cantidad INTEGER,
  valor_cop DOUBLE PRECISION
);
CREATE TABLE IF NOT EXISTS historico_interacciones (
  interaccion_id TEXT PRIMARY KEY,
  fecha TEXT,
  hora_entrada TEXT,
  canal TEXT,
  cliente_codigo TEXT,
  origen_contacto TEXT,
  campana_id TEXT,
  asesor_id TEXT,
  motivo TEXT,
  cotizacion_id TEXT,
  sku_consultado TEXT,
  minutos_primera_respuesta DOUBLE PRECISION,
  minutos_envio_precio DOUBLE PRECISION,
  resultado TEXT
);
CREATE TABLE IF NOT EXISTS historico_publicaciones (
  post_id TEXT PRIMARY KEY,
  fecha TEXT,
  red TEXT,
  formato TEXT,
  tema TEXT,
  texto TEXT,
  campana_id TEXT,
  pagada INTEGER,
  alcance INTEGER,
  me_gusta INTEGER,
  comentarios INTEGER,
  compartidos INTEGER,
  guardados INTEGER,
  interacciones INTEGER,
  clics_enlace INTEGER,
  mensajes_directos INTEGER
);
CREATE TABLE IF NOT EXISTS historico_pqr (
  pqr_id TEXT PRIMARY KEY,
  fecha TEXT,
  cliente_codigo TEXT,
  venta_id TEXT,
  cotizacion_id TEXT,
  sku TEXT,
  tipo TEXT,
  canal TEXT,
  descripcion TEXT,
  estado TEXT,
  dias_resolucion DOUBLE PRECISION,
  responsable TEXT
);
-- Metricas de campana reportadas por las plataformas (la inversion tambien va en campanas.costo).
CREATE TABLE IF NOT EXISTS historico_campanas (
  campana_id TEXT PRIMARY KEY,
  tipo TEXT,
  fecha_inicio TEXT,
  fecha_fin TEXT,
  objetivo_declarado TEXT,
  inversion_cop DOUBLE PRECISION,
  publicaciones INTEGER,
  alcance INTEGER,
  interacciones INTEGER,
  clics INTEGER,
  mensajes_recibidos_plataforma INTEGER,
  contactos_registrados INTEGER,
  cotizaciones_con_origen INTEGER,
  ventas_con_origen INTEGER,
  valor_ventas_con_origen_cop DOUBLE PRECISION,
  nota_medicion TEXT
);
