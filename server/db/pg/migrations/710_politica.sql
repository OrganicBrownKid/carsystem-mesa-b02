-- politica (Postgres): versión de la Política de tratamiento de datos personales aceptada en el cuadro «Ingresar» de la tienda.
-- Las filas anteriores (registro, cotizaciones) quedan con version NULL.
ALTER TABLE consentimientos ADD COLUMN IF NOT EXISTS version TEXT;
