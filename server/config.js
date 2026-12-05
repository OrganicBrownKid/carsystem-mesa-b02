// Carga .env (si existe) y expone la configuracion. Las claves viven solo en variables de entorno.
try { process.loadEnvFile(); } catch { /* sin .env: se usan variables del sistema */ }
const crypto = require('node:crypto');
const e = process.env;

const produccion = e.NODE_ENV === 'production';
let sessionSecret = e.SESSION_SECRET;
if (!sessionSecret) {
  if (produccion) throw new Error('SESSION_SECRET es obligatorio en produccion');
  sessionSecret = crypto.randomBytes(32).toString('hex');
  console.warn('[config] SESSION_SECRET vacio: se genero uno temporal (las sesiones se pierden al reiniciar).');
}

module.exports = {
  produccion,
  port: Number(e.PORT) || 3000,
  publicUrl: (e.PUBLIC_URL || `http://localhost:${Number(e.PORT) || 3000}`).replace(/\/$/, ''),
  dbFile: e.DB_FILE || 'carsystem.db',
  sessionSecret,
  sesionHoras: 8,
  reportToken: e.REPORT_TOKEN || '',
  vigenciaDias: Number(e.VIGENCIA_DIAS) || 3,
  seed: { asesor: e.SEED_ASESOR_PASSWORD || '', gerencia: e.SEED_GERENCIA_PASSWORD || '' },
  ai: { mode: e.AI_MODE || 'mock', key: e.GEMINI_API_KEY || '', model: e.GEMINI_MODEL || 'gemini-2.5-flash' },
  mail: {
    mode: e.MAIL_MODE || 'log',
    user: e.GMAIL_USER || '',
    pass: e.GMAIL_APP_PASSWORD || '',
    fromName: e.MAIL_FROM_NAME || 'Carsystem',
  },
  // Lineas base (guia del reto) y metas de trabajo. Ajustar las metas si la pagina del reto indica otras.
  indicadores: {
    tiempoBaseMin: 240, tiempoMetaMin: 15,
    autoBase: 0, autoMeta: 60,
    cierreBase: 45.8, cierreMeta: 45.8,
    canalMeta: 100,
  },
  motivosCierre: ['precio', 'tiempo_de_respuesta', 'sin_existencias', 'compro_en_otro_lugar', 'no_respondio', 'venta_concretada', 'otro'],
};
