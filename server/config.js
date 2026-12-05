// Carga .env (si existe) y expone la configuracion. Las claves viven solo en variables de entorno.
try { process.loadEnvFile(); } catch { /* sin .env: se usan variables del sistema */ }
const crypto = require('node:crypto');
const e = process.env;

const produccion = e.NODE_ENV === 'production';
const bool = (v, def) => (v === undefined || v === '' ? def : !['0', 'false', 'no', 'off'].includes(String(v).toLowerCase()));

// Valores de ejemplo o triviales que nunca deben usarse como secreto (C4).
const PLACEHOLDER = /^(changeme|change-me|cambiar|cambia|cambie|ejemplo|example|secret|secreto|password|clave|test|dev|tu-|your-|xxx|openssl)/i;
const debil = (s, min) => s.length < min || PLACEHOLDER.test(s) || /^(.)\1+$/.test(s);
const problemas = [];

let sessionSecret = e.SESSION_SECRET;
if (!sessionSecret) {
  if (produccion) problemas.push('SESSION_SECRET es obligatorio en produccion');
  sessionSecret = crypto.randomBytes(32).toString('hex');
  console.warn('[config] SESSION_SECRET vacio: se genero uno temporal (las sesiones se pierden al reiniciar).');
} else if (produccion && debil(sessionSecret, 32)) {
  problemas.push('SESSION_SECRET es debil (minimo 32 caracteres, aleatorio y distinto del ejemplo): openssl rand -hex 32');
}

const publicUrl = (e.PUBLIC_URL || `http://localhost:${Number(e.PORT) || 3000}`).replace(/\/$/, '');
const mailMode = e.MAIL_MODE || 'log';
const aiMode = e.AI_MODE || 'mock';
const otpActivo = bool(e.OTP_ENABLED, true);
const antibotActivo = bool(e.ANTIBOT_ENABLED, true);

// Fail-fast en produccion (C4): el proceso no arranca con secretos ausentes o debiles. Solo se nombran las variables, nunca valores.
if (produccion) {
  if (!publicUrl.startsWith('https://')) problemas.push('PUBLIC_URL debe ser https:// en produccion');
  if (e.REPORT_TOKEN && debil(e.REPORT_TOKEN, 24)) problemas.push('REPORT_TOKEN es debil (minimo 24 caracteres aleatorios) o deje vacio para deshabilitar /api/reporte');
  if (aiMode === 'gemini' && !e.GEMINI_API_KEY) problemas.push('AI_MODE=gemini requiere GEMINI_API_KEY');
  if (mailMode === 'smtp' && (!e.GMAIL_USER || !e.GMAIL_APP_PASSWORD)) problemas.push('MAIL_MODE=smtp requiere GMAIL_USER y GMAIL_APP_PASSWORD');
  if (mailMode !== 'smtp' && otpActivo) problemas.push('OTP_ENABLED exige MAIL_MODE=smtp en produccion (en modo log el codigo quedaria en los registros)');
  if (!otpActivo) console.warn('[config] ADVERTENCIA: OTP_ENABLED=false en produccion; el 2FA del equipo esta desactivado.');
  if (!antibotActivo) console.warn('[config] ADVERTENCIA: ANTIBOT_ENABLED=false en produccion.');
  if (problemas.length) throw new Error(`Configuracion insegura, no se inicia: ${problemas.join('; ')}`);
}

module.exports = {
  produccion,
  port: Number(e.PORT) || 3000,
  publicUrl,
  dbFile: e.DB_FILE || 'carsystem.db',
  sessionSecret,
  sesionHoras: 8,
  // 2FA del equipo (C7) y anti-bot (C8). Se pueden apagar solo para pruebas/demo.
  otp: { activo: otpActivo, ttlSeg: 60, maxIntentos: 3, bloqueoMin: 5 },
  antibot: { activo: antibotActivo, ttlSeg: 120 },
  reportToken: e.REPORT_TOKEN || '',
  vigenciaDias: Number(e.VIGENCIA_DIAS) || 3,
  seed: { asesor: e.SEED_ASESOR_PASSWORD || '', gerencia: e.SEED_GERENCIA_PASSWORD || '', adminUsuario: (e.SEED_ADMIN_USUARIO || '').trim().toLowerCase(), admin: e.SEED_ADMIN_PASSWORD || '' },
  ai: { mode: aiMode, key: e.GEMINI_API_KEY || '', model: e.GEMINI_MODEL || 'gemini-3.5-flash-lite' },
  mail: {
    mode: mailMode,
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
