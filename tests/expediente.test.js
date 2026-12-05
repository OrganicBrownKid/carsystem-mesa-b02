// Esta prueba usa los datos reales del expediente (npm test fija DATOS_EJEMPLO=1 para las demas).
delete process.env.DATOS_EJEMPLO;
const test = require('node:test');
const assert = require('node:assert/strict');
const { abrir } = require('../server/db/sqlite');
const { sembrar } = require('../server/seed');
const exp = require('../server/services/expediente');
const tablero = require('../server/services/tablero');
const cot = require('../server/services/cotizaciones');

let db;
test.before(async () => { db = abrir(':memory:'); await sembrar(db); });
test.after(() => db.cerrar());
const n = async (t) => (await db.get(`SELECT COUNT(*) n FROM ${t}`)).n;

test('12 referencias con existencias fisicas 127 y registradas 284', async () => {
  assert.equal(await n('referencias'), 12);
  assert.equal((await db.get('SELECT SUM(existencias) s FROM referencias')).s, 127);
  const i = await db.get('SELECT SUM(stock_registrado) r, SUM(stock_fisico) f, SUM(diferencia) d FROM inventario_conteo');
  assert.deepEqual({ ...i }, { r: 284, f: 127, d: -157 });
  const r = await db.get("SELECT precio,costo,punto_reorden FROM referencias WHERE codigo='FR-101'");
  assert.deepEqual({ ...r }, { precio: 128000, costo: 82000, punto_reorden: 15 });
});

test('historicos: 96 cotizaciones (44 ganadas, 45,8 %), 44 ventas, 204 interacciones, 5 campanas', async () => {
  assert.equal(await n('historico_cotizaciones'), 96);
  assert.equal((await db.get("SELECT COUNT(*) n FROM historico_cotizaciones WHERE estado='Ganada'")).n, 44);
  assert.equal(await n('historico_ventas'), 44);
  assert.equal(await n('historico_interacciones'), 204);
  assert.equal(await n('campanas'), 5);
  assert.equal((await db.get("SELECT costo FROM campanas WHERE codigo='CMP-02'")).costo, 850000);
  const base = (await tablero.calcular(db)).linea_base_historica;
  assert.equal(base.cotizaciones.tasa_cierre, 45.8);
  assert.equal(base.inventario.diferencia, -157);
  assert.ok(base.cotizaciones.mediana_horas_respuesta > 0 && base.interacciones.mediana_minutos_primera_respuesta > 0);
});

test('carga idempotente: sembrar de nuevo no duplica', async () => {
  const antes = [await n('referencias'), await n('clientes'), await n('historico_cotizaciones'), await n('compatibilidad'), await n('campanas')];
  await sembrar(db); await exp.sembrarExpediente(db);
  assert.deepEqual([await n('referencias'), await n('clientes'), await n('historico_cotizaciones'), await n('compatibilidad'), await n('campanas')], antes);
});

test('clientes: segmento segun condicion de pago y consentimiento solo con autorizacion', async () => {
  assert.equal((await db.get("SELECT tipo FROM clientes WHERE nombre='Taller La 80'")).tipo, 'taller_credito');
  const sin = await db.get("SELECT c.id FROM clientes c JOIN clientes_expediente e ON e.cliente_id=c.id WHERE e.autoriza_tratamiento_datos='No registrado' LIMIT 1");
  assert.ok(sin);
  assert.equal((await db.get("SELECT COUNT(*) n FROM consentimientos WHERE cliente_id=? AND tipo='datos'", [sin.id])).n, 0);
  const con = await db.get("SELECT c.id FROM clientes c JOIN clientes_expediente e ON e.cliente_id=c.id WHERE e.autoriza_tratamiento_datos='Sí' LIMIT 1");
  assert.equal((await db.get("SELECT COUNT(*) n FROM consentimientos WHERE cliente_id=? AND tipo='datos' AND aceptado=1", [con.id])).n, 1);
});

test('catalogo filtra por compatibilidad real', async () => {
  const r = await cot.catalogo(db, { marca: 'Mazda', linea: '3', anio: 2016 });
  assert.deepEqual(r.map((x) => x.codigo), ['FR-101']);
  assert.equal((await cot.catalogo(db, { marca: 'Mazda', linea: '3', anio: 2025 })).length, 0);
  const f = await cot.filtros(db);
  assert.ok(f.some((x) => x.marca === 'Renault' && x.linea === 'Logan' && x.anio === 2015));
});

test('lector de CSV: BOM, comillas y parser de compatibilidad', () => {
  const p = exp.leer('productos');
  assert.equal(p[0].sku, 'FR-101');
  assert.ok(p[2].compatibilidad.includes(','));
  assert.deepEqual(exp.parseCompatibilidad('Varios modelos · confirmar'), []);
});
