# Pendientes de precios-datos
- `routes/gerencia.js` `PUT /referencias/:id/existencias` debería registrar un `movimientos_inventario` (tipo `ajuste`) con `registrarMovimiento` de `services/precio.js`.
- `crear` aún usa `cfg.vigenciaDias`; debería leer `dias_vigencia` de `parametros` (`precio.parametros(db)`).
- Cargador de cotizaciones históricas y clientes: falta su MAPEO cuando lleguen los CSV reales.
