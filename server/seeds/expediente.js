// Semilla del expediente real (data/expediente): referencias, compatibilidad, inventario, clientes, campanas e historicos.
// Solo carga las tablas que esten vacias.
const { sembrarExpediente } = require('../services/expediente');
// DATOS_EJEMPLO=1 (usado por las pruebas antiguas) conserva los CSV de ejemplo de data/ como respaldo.
module.exports = (db) => (process.env.DATOS_EJEMPLO === '1' ? null : sembrarExpediente(db));
