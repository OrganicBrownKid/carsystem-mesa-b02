// Punto de entrada para Vercel (funcion serverless). En local se usa server/index.js.
// Con DATABASE_URL (postgres...) usa Supabase; sin ella:
// AVISO: con SQLite la base vive en /tmp de cada instancia (efimera y NO compartida entre instancias):
// sirve solo como vista previa. Para persistencia real se usa Postgres/Supabase (ver docs/despliegue.md).
const { abrir } = require('../server/db');
const { sembrar } = require('../server/seed');
const { crearApp } = require('../server/app');

let promesa;
const iniciar = () => {
  if (!promesa) {
    promesa = (async () => {
      const db = await abrir(process.env.DB_FILE || '/tmp/carsystem.db');
      await sembrar(db);
      return crearApp(db);
    })();
  }
  return promesa;
};
module.exports = async (req, res) => (await iniciar())(req, res);
