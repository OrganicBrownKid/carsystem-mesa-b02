// Uso: npm run respaldo  -> copia consistente de la base en backups/
const fs = require('node:fs'); const path = require('node:path');
const cfg = require('../server/config'); const { abrir } = require('../server/db/sqlite');
const dir = path.join(__dirname, '..', 'backups'); fs.mkdirSync(dir, { recursive: true });
const destino = path.join(dir, `carsystem-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
const db = abrir(cfg.dbFile); db.respaldar(destino).then(() => { console.log('Respaldo creado:', destino); db.cerrar(); });
