// Uso: npm run respaldo  -> copia consistente de la base en backups/
const fs = require('node:fs'); const path = require('node:path');
const cfg = require('../server/config'); const { abrir } = require('../server/db');
const dir = path.join(__dirname, '..', 'backups'); fs.mkdirSync(dir, { recursive: true });
const destino = path.join(dir, `carsystem-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
(async () => {
  const db = await abrir(cfg.dbFile);
  try { await db.respaldar(destino); console.log('Respaldo creado:', destino); } catch (e) { console.error(e.message); process.exitCode = 1; }
  await db.cerrar();
})();
