# Pendientes de seguimiento-gerencia (para el coordinador)
- `services/cotizaciones.js` `crear`/`cerrar` (otra rama): el cierre debe aceptar `venta_cruzada` (0/1) y guardarlo en `cotizaciones.venta_cruzada` (columna creada en la migración 300). El tablero ya la lee.
- `crear` debería llamar a `require('./campanas').evaluarRoas(db)` tras cerrar una venta si se quiere alerta inmediata (hoy se evalúa en la tarea periódica y en `GET /api/campanas/resumen`).
- Usuarios desactivados: se invalida el hash con prefijo `!`; si la rama de cuentas reescribe el login, debe además respetar `usuarios.activo`.
