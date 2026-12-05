// Uso: npm run restaurar -- backups/carsystem-XXXX.db   (detener el servidor antes)
const fs = require('node:fs'); const cfg = require('../server/config');
const origen = process.argv[2];
if (!origen || !fs.existsSync(origen)) { console.error('Indique un archivo de respaldo existente.'); process.exit(1); }
for (const ext of ['-wal', '-shm']) fs.rmSync(cfg.dbFile + ext, { force: true });
fs.copyFileSync(origen, cfg.dbFile); console.log(`Base restaurada desde ${origen} en ${cfg.dbFile}`);
