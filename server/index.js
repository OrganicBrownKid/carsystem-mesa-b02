const cfg = require('./config');
const { abrir } = require('./db/sqlite');
const { sembrar } = require('./seed');
const { crearApp } = require('./app');
const tareas = require('./tareas');

(async () => {
  const db = abrir(cfg.dbFile);
  const nuevos = await sembrar(db);
  if (nuevos.length) {
    console.log('\nUsuarios de prueba creados (se muestran UNA sola vez):');
    for (const u of nuevos) console.log(`  ${u.rol.padEnd(9)} usuario: ${u.usuario.padEnd(10)} clave: ${u.pass}`);
    console.log('');
  }
  tareas.iniciar(db);
  crearApp(db).listen(cfg.port, () => console.log(`Carsystem 360 en ${cfg.publicUrl}  (cliente: /  equipo: /equipo/)`));
})().catch((e) => { console.error(e); process.exit(1); });
