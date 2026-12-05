// Calculo de precio: SOLO reglas de la API; la IA nunca interviene aqui.
const { ErrorHttp, auditar } = require('../util');

const PARAM_DEF = { margen_minimo: 15, dias_vigencia: 3, plazo_seguimiento_min: 2880, umbral_roas: 3, costo_max_venta: 2000000 };
const dia = (f) => (f instanceof Date ? f : f ? new Date(f) : new Date()).toISOString().slice(0, 10);

async function parametros(db) {
  const out = { ...PARAM_DEF };
  for (const p of await db.all('SELECT clave, valor FROM parametros')) out[p.clave] = p.valor;
  return out;
}

async function obtenerReferencia(db, ref) {
  if (ref && typeof ref === 'object' && ref.precio != null && 'costo' in ref) return ref;
  const id = ref && typeof ref === 'object' ? ref.id : ref;
  const r = await db.get('SELECT * FROM referencias WHERE id = ? OR codigo = ?', [Number(id) || 0, String(id)]);
  if (!r) throw new ErrorHttp(404, 'Referencia no encontrada');
  return r;
}

const pisoDe = (costo, margen) => (costo > 0 ? Math.ceil(costo * (1 + margen / 100)) : null);

// precio base -> regla por tipo -> regla por segmento -> oferta vigente; nunca por debajo del piso.
async function calcularPrecio(db, { referencia, tipo_cliente, segmento, fecha } = {}) {
  const ref = await obtenerReferencia(db, referencia);
  const par = await parametros(db);
  const hoy = dia(fecha);
  const reglas = await db.all('SELECT * FROM reglas_precio WHERE activa = 1 ORDER BY id');
  const vigente = (r) => (!r.fecha_inicio || r.fecha_inicio <= hoy) && (!r.fecha_fin || r.fecha_fin >= hoy);
  const etapas = [
    ['tipo_cliente', (r) => r.aplica_a === tipo_cliente],
    ['segmento', (r) => segmento && r.aplica_a === segmento],
    ['oferta', (r) => ['todas', ref.codigo, ref.marca].includes(r.aplica_a)],
  ];
  let precio = ref.precio; const pasos = [];
  for (const [tipo, coincide] of etapas) {
    for (const r of reglas.filter((x) => x.tipo === tipo && vigente(x) && coincide(x))) {
      precio *= 1 + r.porcentaje / 100;
      pasos.push({ etapa: tipo, regla_id: r.id, aplica_a: r.aplica_a, porcentaje: r.porcentaje, precio: Math.round(precio) });
    }
  }
  precio = Math.round(precio);
  const piso = pisoDe(ref.costo, par.margen_minimo);
  const piso_aplicado = piso != null && precio < piso;
  if (piso_aplicado) precio = piso;
  return { referencia_id: ref.id, precio_base: ref.precio, precio, costo: ref.costo ?? null, margen_minimo: par.margen_minimo, piso, piso_aplicado, pasos };
}

// Cambio de precio y/o costo validando que el precio base respete el margen minimo.
async function cambiarPrecioCosto(db, usuario, id, { precio, costo }) {
  const ref = await db.get('SELECT id, precio, costo FROM referencias WHERE id = ?', [id]);
  if (!ref) throw new ErrorHttp(404, 'Referencia no encontrada');
  const nuevoPrecio = precio ?? ref.precio; const nuevoCosto = costo === undefined ? ref.costo : costo;
  const { margen_minimo: m } = await parametros(db);
  const piso = pisoDe(nuevoCosto, m);
  if (piso != null && nuevoPrecio < piso) {
    throw new ErrorHttp(400, `El precio $${Math.round(nuevoPrecio).toLocaleString('es-CO')} queda por debajo del margen mínimo de ${m} % sobre el costo $${Math.round(nuevoCosto).toLocaleString('es-CO')}. El precio mínimo permitido es $${piso.toLocaleString('es-CO')}.`);
  }
  await db.run('UPDATE referencias SET precio = ?, costo = ? WHERE id = ?', [nuevoPrecio, nuevoCosto, id]);
  const det = precio !== undefined ? { antes: ref.precio, despues: nuevoPrecio } : { antes: ref.costo, despues: nuevoCosto };
  await auditar(db, usuario, precio !== undefined ? 'cambiar_precio' : 'cambiar_costo', 'referencia', id, det);
  return { ok: true, precio: nuevoPrecio, costo: nuevoCosto, piso };
}

async function registrarMovimiento(db, { referencia_id, tipo, cantidad, motivo, usuario }) {
  await db.run('INSERT INTO movimientos_inventario (referencia_id,tipo,cantidad,motivo,usuario,fecha) VALUES (?,?,?,?,?,?)',
    [referencia_id, tipo, cantidad, motivo || null, usuario, new Date().toISOString()]);
}

module.exports = { calcularPrecio, cambiarPrecioCosto, parametros, registrarMovimiento, PARAM_DEF };
