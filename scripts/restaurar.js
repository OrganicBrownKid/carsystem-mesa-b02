// Uso: npm run restaurar -- backups/carsystem-XXXX.db   (detener el servidor antes)
const fs = require('node:fs'); const path = require('node:path'); const cfg = require('../server/config');
const origen = process.argv[2];
if (!origen || !fs.existsSync(origen)) { console.error('Indique un archivo de respaldo existente.'); process.exit(1); }
for (const ext of ['-wal', '-shm']) fs.rmSync(cfg.dbFile + ext, { force: true });
fs.copyFileSync(origen, cfg.dbFile); console.log(`Base restaurada desde ${origen} en ${cfg.dbFile}`);
// C6: la restauracion queda registrada en la auditoria de la base restaurada.
(async () => {
  const { abrir } = require('../server/db/sqlite'); const { auditar } = require('../server/util');
  const db = abrir(cfg.dbFile);
  await auditar(db, 'script', 'restauracion', 'base', null, { origen: path.basename(origen) });
  db.cerrar();
})().catch((e) => console.error('[auditoria] no se pudo registrar la restauracion:', e.message));
