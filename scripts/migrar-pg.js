// Aplica server/db/pg/schema.sql y pg/migrations/*.sql a DATABASE_URL (una sola vez cada una).
// Uso: DATABASE_URL=... node scripts/migrar-pg.js   (la URL nunca va en el repositorio)
try { process.loadEnvFile(); } catch { /* sin .env */ }
const { motorPg, migrar } = require('../server/db/postgres');
const url = process.env.DATABASE_URL || '';
if (!/^postgres(ql)?:\/\//i.test(url)) { console.error('Defina DATABASE_URL (postgresql://...) en el entorno.'); process.exit(1); }
const motor = motorPg(url);
(async () => {
  const nuevas = await migrar(motor);
  console.log(nuevas.length ? `Migraciones aplicadas: ${nuevas.join(', ')}` : 'La base ya está al día.');
})().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(() => motor.cerrar());
