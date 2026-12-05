// Carga inicial: referencias y campanas desde data/*.csv y usuarios de prueba (solo si las tablas estan vacias).
const path = require('node:path');
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const cfg = require('./config');
const { leerCsv, ahora } = require('./util');

const DATA = path.join(__dirname, '..', 'data');
const clave = () => crypto.randomBytes(9).toString('base64url');

async function sembrar(db) {
  const creadas = [];
  // Datos reales del expediente primero: si cargan, los CSV de ejemplo de data/ ya no se usan.
  await require('./seeds/expediente')(db);
  if (!(await db.get('SELECT 1 x FROM referencias LIMIT 1'))) {
    for (const r of leerCsv(path.join(DATA, 'referencias.csv'))) {
      await db.run('INSERT INTO referencias (codigo,marca,linea,anio,nombre,precio,existencias,punto_reorden) VALUES (?,?,?,?,?,?,?,?)',
        [r.codigo, r.marca, r.linea, Number(r.anio), r.nombre, Number(r.precio), Number(r.existencias), Number(r.punto_reorden || 0)]);
    }
  }
  if (!(await db.get('SELECT 1 x FROM campanas LIMIT 1'))) {
    for (const c of leerCsv(path.join(DATA, 'campanas.csv'))) {
      await db.run('INSERT INTO campanas (codigo,nombre,costo) VALUES (?,?,?)', [c.codigo.toUpperCase(), c.nombre, Number(c.costo)]);
    }
  }
  if (!(await db.get('SELECT 1 x FROM usuarios LIMIT 1'))) {
    // C4: en produccion no hay contrasenas por defecto ni generadas (saldrian en los registros): deben venir del entorno.
    if (cfg.produccion) {
      const flojas = [['SEED_ASESOR_PASSWORD', cfg.seed.asesor], ['SEED_GERENCIA_PASSWORD', cfg.seed.gerencia]]
        .filter(([, p]) => p.length < 12 || /^(.)\1+$/.test(p) || /^(changeme|cambiar|password|admin|test)/i.test(p) || /^(asesor|gerencia)[\d!#.-]*$/i.test(p)).map(([k]) => k);
      if (flojas.length) throw new Error(`Contrasenas semilla ausentes o debiles en produccion (minimo 12 caracteres): ${flojas.join(', ')}`);
    }
    for (const [usuario, nombre, rol, fija] of [
      ['asesor1', 'Asesor de prueba', 'asesor', cfg.seed.asesor],
      ['gerencia1', 'Gerencia de prueba', 'gerencia', cfg.seed.gerencia],
    ]) {
      const pass = fija || clave();
      await db.run('INSERT INTO usuarios (usuario,nombre,rol,hash,creado_en) VALUES (?,?,?,?,?)', [usuario, nombre, rol, bcrypt.hashSync(pass, 10), ahora()]);
      creadas.push({ usuario, rol, pass: fija ? '(definida en .env)' : pass });
    }
  }
  // Administrador del equipo (rol gerencia) definido por entorno: SEED_ADMIN_USUARIO (p. ej. un correo) y SEED_ADMIN_PASSWORD.
  // El entorno es la fuente de verdad: si la clave cambia alli, se actualiza el hash. Nunca se guarda ni se registra en claro.
  if (cfg.seed.adminUsuario && cfg.seed.admin) {
    if (cfg.produccion && cfg.seed.admin.length < 12) throw new Error('SEED_ADMIN_PASSWORD debe tener minimo 12 caracteres en produccion');
    const a = await db.get('SELECT id, hash FROM usuarios WHERE usuario = ?', [cfg.seed.adminUsuario]);
    if (!a) {
      await db.run('INSERT INTO usuarios (usuario,nombre,rol,hash,activo,correo,creado_en) VALUES (?,?,?,?,1,?,?)',
        [cfg.seed.adminUsuario, 'Administrador', 'gerencia', bcrypt.hashSync(cfg.seed.admin, 10), cfg.seed.adminUsuario.includes('@') ? cfg.seed.adminUsuario : null, ahora()]);
    } else if (!bcrypt.compareSync(cfg.seed.admin, a.hash)) {
      await db.run('UPDATE usuarios SET hash = ?, rol = ?, activo = 1 WHERE id = ?', [bcrypt.hashSync(cfg.seed.admin, 10), 'gerencia', a.id]);
    }
  }
  // Semillas adicionales: server/seeds/*.js exportan async (db) => void (solo deben cargar si su tabla esta vacia).
  const dirSemillas = path.join(__dirname, 'seeds');
  for (const f of require('node:fs').readdirSync(dirSemillas).filter((x) => x.endsWith('.js')).sort()) await require(path.join(dirSemillas, f))(db);
  return creadas;
}
module.exports = { sembrar };
