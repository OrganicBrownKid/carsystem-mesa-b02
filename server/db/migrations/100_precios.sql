-- Rama precios-datos (rango 100-199): costo/ficha de referencias, reglas de precio, parametros e inventario.
ALTER TABLE referencias ADD COLUMN costo REAL CHECK (costo IS NULL OR costo > 0);
ALTER TABLE referencias ADD COLUMN descripcion TEXT;
ALTER TABLE referencias ADD COLUMN foto TEXT;

-- porcentaje: variacion sobre el precio (negativo = descuento, positivo = recargo).
-- aplica_a: tipo de cliente, segmento, o (oferta) 'todas' / codigo / marca de la referencia.
CREATE TABLE IF NOT EXISTS reglas_precio (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tipo TEXT NOT NULL CHECK (tipo IN ('tipo_cliente','segmento','oferta')),
  aplica_a TEXT NOT NULL CHECK (length(aplica_a) > 0),
  porcentaje REAL NOT NULL CHECK (porcentaje > -100 AND porcentaje <= 500),
  fecha_inicio TEXT,
  fecha_fin TEXT,
  activa INTEGER NOT NULL DEFAULT 1 CHECK (activa IN (0,1)),
  CHECK (fecha_fin IS NULL OR fecha_inicio IS NULL OR fecha_fin >= fecha_inicio)
);

-- Clave/valor: margen_minimo (%), dias_vigencia, plazo_seguimiento_min, umbral_roas, costo_max_venta.
CREATE TABLE IF NOT EXISTS parametros (
  clave TEXT PRIMARY KEY CHECK (clave IN ('margen_minimo','dias_vigencia','plazo_seguimiento_min','umbral_roas','costo_max_venta')),
  valor REAL NOT NULL CHECK (valor >= 0)
);

-- cantidad es el cambio de existencias (venta = negativa, carga = positiva, ajuste = con signo).
CREATE TABLE IF NOT EXISTS movimientos_inventario (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  referencia_id INTEGER NOT NULL REFERENCES referencias(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('venta','ajuste','carga')),
  cantidad INTEGER NOT NULL CHECK (cantidad != 0),
  motivo TEXT,
  usuario TEXT NOT NULL,
  fecha TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_mov_ref ON movimientos_inventario(referencia_id);
