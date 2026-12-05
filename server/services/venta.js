// Flujo de venta posterior a la cotizacion: aceptacion (enlace firmado, respuesta al correo o asesor),
// pago confirmado por el asesor (cierra la cotizacion como ganada) y despacho con transportadora y guia.
// El enlace del correo NUNCA acepta por si solo: los antivirus de correo abren los enlaces. Solo acepta el POST
// que hace la persona con el boton de /tienda/aceptar.html.
const crypto = require('node:crypto');
const cfg = require('../config');
const mail = require('../mail');
const { ahora, ErrorHttp, auditar } = require('../util');
const cot = require('./cotizaciones');

const ACEPTABLES = ['respondida_auto', 'respondida_asesor'];
const cop = (n) => `$${Math.round(n).toLocaleString('es-CO')}`;
const fecha = (iso) => new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });

// ---------- Token del enlace: <id en base36>.<vence en segundos, base36>.<HMAC> ----------
const firma = (id, exp) => crypto.createHmac('sha256', cfg.sessionSecret).update(`venta|${id}|${exp}`).digest('base64url').slice(0, 32);
function crearToken(cotizacionId, venceIso) {
  const id = Number(cotizacionId).toString(36); const exp = Math.floor(Date.parse(venceIso) / 1000).toString(36);
  return `${id}.${exp}.${firma(id, exp)}`;
}
// { id, vence, vencido } si la firma es autentica; null si el token esta alterado o mal formado.
function leerToken(t) {
  if (typeof t !== 'string' || t.length > 80) return null;
  const partes = t.split('.');
  if (partes.length !== 3) return null;
  const [id, exp, f] = partes;
  if (!/^[0-9a-z]{1,10}$/.test(id) || !/^[0-9a-z]{1,10}$/.test(exp) || !/^[\w-]{32}$/.test(f)) return null;
  const esperado = firma(id, exp);
  if (!crypto.timingSafeEqual(Buffer.from(f), Buffer.from(esperado))) return null;
  const vence = parseInt(exp, 36) * 1000;
  return { id: parseInt(id, 36), vence: new Date(vence).toISOString(), vencido: Date.now() > vence };
}
// Pie para los correos con precio (respuesta automatica y respuesta del asesor).
function pieAceptacion(c) {
  return `¿Desea comprar? Para aceptar esta cotización abra este enlace y confirme con el botón:\n${cfg.publicUrl}/tienda/aceptar.html?t=${crearToken(c.id, c.vigencia_hasta)}\no responda este correo con la palabra ACEPTO.`;
}

// ---------- Medios de pago ----------
async function metodosActivos(db) {
  return db.all('SELECT nombre, detalle FROM metodos_pago WHERE activo = 1 ORDER BY orden, id');
}
async function metodosTodos(db) {
  return (await db.all('SELECT id, nombre, detalle, activo, orden FROM metodos_pago ORDER BY orden, id')).map((m) => ({ ...m, activo: m.activo === 1 }));
}
// Reemplaza la lista completa (gerencia). Orden = posicion en la lista.
async function guardarMetodos(db, lista, usuario) {
  await db.tx(async (tx) => {
    await tx.run('DELETE FROM metodos_pago');
    for (const [i, m] of lista.entries()) await tx.run('INSERT INTO metodos_pago (nombre, detalle, activo, orden) VALUES (?,?,?,?)', [m.nombre, m.detalle, m.activo ? 1 : 0, i]);
    await auditar(tx, usuario, 'metodos_pago', 'metodos_pago', null, { total: lista.length, activos: lista.filter((m) => m.activo).length });
  });
  return metodosTodos(db);
}

// ---------- Aceptacion ----------
async function ventaDe(db, cotizacionId) { return db.get('SELECT * FROM ventas WHERE cotizacion_id = ?', [cotizacionId]); }

// Por que una cotizacion no se puede aceptar (null si se puede).
function motivoNoAceptable(c) {
  if (c.estado === 'cerrada') return 'La cotización ya está cerrada. Si desea comprar, pida una nueva cotización.';
  if (!ACEPTABLES.includes(c.estado)) return 'Un asesor aún está revisando esta cotización. Le escribiremos por correo con el precio.';
  if (Date.parse(c.vigencia_hasta) < Date.now()) return `La cotización venció el ${fecha(c.vigencia_hasta)}. Pida una nueva cotización para confirmar precios.`;
  return null;
}

async function correoAceptada(db, c, metodos) {
  const pago = metodos.length
    ? `Puede pagar por cualquiera de estos medios:\n${metodos.map((m) => `- ${m.nombre}: ${m.detalle}`).join('\n')}\n\nIndique el código ${c.codigo} como referencia del pago. Quedamos atentos a su pago.`
    : 'Un asesor le enviará los datos de pago en breve. Quedamos atentos a su pago.';
  return mail.enviar(db, {
    cotizacionId: c.id, para: c.email, asunto: `Cotización ${c.codigo} aceptada: datos de pago - Carsystem`,
    cuerpo: `Hola ${c.nombre}:\n\nRecibimos la aceptación de su cotización ${c.codigo} por un total de ${cop(c.total)}.\n\n${pago}\n\nCuando un asesor confirme el pago, preparamos el despacho y le enviamos la transportadora y el número de guía.\n\nCarsystem`,
  });
}

// Idempotente: si ya hay venta, devuelve la misma sin crear otra ni reenviar el correo.
async function aceptar(db, cotizacionId, via, evidencia, usuario = null) {
  const c = await cot.obtener(db, cotizacionId);
  const previa = await ventaDe(db, c.id);
  if (previa) return { ya: true, codigo: c.codigo, estado: previa.estado, metodos: await metodosActivos(db), venta_id: previa.id };
  const no = motivoNoAceptable(c);
  if (no) throw new ErrorHttp(409, no);
  const t = ahora();
  const r = await db.run(`INSERT INTO ventas (cotizacion_id, estado, aceptada_en, aceptada_via, aceptada_evidencia, creada_en)
    VALUES (?,?,?,?,?,?) ON CONFLICT (cotizacion_id) DO NOTHING`, [c.id, 'esperando_pago', t, via, String(evidencia || '').slice(0, 1000), t]);
  const metodos = await metodosActivos(db);
  const v = await ventaDe(db, c.id);
  if (!r.cambios) return { ya: true, codigo: c.codigo, estado: v.estado, metodos, venta_id: v.id }; // otra peticion gano la carrera
  await auditar(db, usuario || 'cliente', 'aceptar_cotizacion', 'cotizacion', c.id, { via, venta_id: v.id });
  await correoAceptada(db, c, metodos);
  return { ya: false, codigo: c.codigo, estado: 'esperando_pago', metodos, venta_id: v.id };
}

// ---------- Pago (lo confirma el asesor) ----------
async function obtenerVenta(db, id) {
  const v = await db.get('SELECT v.*, c.codigo, c.nombre, c.email, c.total, c.estado cot_estado, c.cierre_resultado FROM ventas v JOIN cotizaciones c ON c.id = v.cotizacion_id WHERE v.id = ?', [id]);
  if (!v) throw new ErrorHttp(404, 'Venta no encontrada');
  return v;
}

async function confirmarPago(db, id, usuario, { metodo, referencia = null, nota = null }) {
  const v = await obtenerVenta(db, id);
  if (v.estado !== 'esperando_pago') throw new ErrorHttp(409, v.estado === 'cancelada' ? 'La venta está cancelada' : 'El pago de esta venta ya fue confirmado');
  if (v.cot_estado === 'cerrada' && v.cierre_resultado !== 'ganada') throw new ErrorHttp(409, 'La cotización se cerró como perdida; no se puede confirmar el pago');
  // 1) Se toma la venta (evita doble confirmacion entre asesores). 2) Se cierra la cotizacion como ganada (descuenta inventario).
  // Si el cierre falla (p. ej. sin existencias), se devuelve la venta a 'esperando_pago'.
  const t = ahora();
  const u = await db.run("UPDATE ventas SET estado='pagada', pago_confirmado_en=?, pago_metodo=?, pago_referencia=?, pago_nota=?, pago_confirmado_por=? WHERE id=? AND estado='esperando_pago'",
    [t, metodo, referencia, nota, usuario, id]);
  if (!u.cambios) throw new ErrorHttp(409, 'El pago de esta venta ya fue confirmado');
  if (v.cot_estado !== 'cerrada') {
    try { await cot.cerrar(db, v.cotizacion_id, usuario, 'ganada', 'venta_concretada'); } catch (e) {
      await db.run("UPDATE ventas SET estado='esperando_pago', pago_confirmado_en=NULL, pago_metodo=NULL, pago_referencia=NULL, pago_nota=NULL, pago_confirmado_por=NULL WHERE id=? AND estado='pagada'", [id]);
      throw e;
    }
  }
  await auditar(db, usuario, 'confirmar_pago', 'venta', id, { cotizacion_id: v.cotizacion_id, metodo });
  const envio = await mail.enviar(db, {
    cotizacionId: v.cotizacion_id, para: v.email, asunto: `Pago confirmado de su cotización ${v.codigo} - Carsystem`,
    cuerpo: `Hola ${v.nombre}:\n\nConfirmamos el pago de su cotización ${v.codigo} por ${cop(v.total)}${metodo ? ` (${metodo})` : ''}.\n\nEstamos preparando el despacho. Le enviaremos la transportadora y el número de guía apenas salga su pedido.\n\nGracias por su compra.\n\nCarsystem`,
  });
  return { ok: true, estado: 'pagada', correo: envio.estado };
}

// ---------- Despacho ----------
async function despachar(db, id, usuario, { transportadora, guia }) {
  const v = await obtenerVenta(db, id);
  if (v.estado === 'despachada') throw new ErrorHttp(409, 'Esta venta ya fue despachada');
  if (v.estado !== 'pagada') throw new ErrorHttp(409, 'Primero confirme el pago: solo se despacha una venta pagada');
  const u = await db.run("UPDATE ventas SET estado='despachada', despachado_en=?, transportadora=?, guia=?, despachado_por=? WHERE id=? AND estado='pagada'",
    [ahora(), transportadora, guia, usuario, id]);
  if (!u.cambios) throw new ErrorHttp(409, 'Esta venta ya fue despachada');
  await auditar(db, usuario, 'despachar', 'venta', id, { cotizacion_id: v.cotizacion_id, transportadora });
  const envio = await mail.enviar(db, {
    cotizacionId: v.cotizacion_id, para: v.email, asunto: `Su pedido ${v.codigo} fue despachado - Carsystem`,
    cuerpo: `Hola ${v.nombre}:\n\nSu pedido de la cotización ${v.codigo} ya salió.\n\nTransportadora: ${transportadora}\nNúmero de guía: ${guia}\n\nCon la guía puede seguir el envío en la página de la transportadora.\n\nCarsystem`,
  });
  return { ok: true, estado: 'despachada', correo: envio.estado };
}

// ---------- Consultas ----------
const ESTADOS = ['esperando_pago', 'pagada', 'despachada', 'cancelada'];
async function lineasDeLote(db, filas) {
  if (!filas.length) return new Map();
  const ids = filas.map((f) => f.cotizacion_id);
  const xs = await db.all(`SELECT i.cotizacion_id, i.referencia_id, i.cantidad, i.precio_unitario, i.subtotal, r.codigo, r.nombre, r.marca, r.linea, r.anio
    FROM cotizacion_items i JOIN referencias r ON r.id = i.referencia_id WHERE i.cotizacion_id IN (${ids.map(() => '?').join(',')}) ORDER BY i.id`, ids);
  const por = new Map();
  for (const { cotizacion_id: k, ...l } of xs) (por.get(k) || por.set(k, []).get(k)).push(l);
  for (const f of filas) { // cotizaciones anteriores al carrito: una linea derivada de la columna legada
    if (!por.has(f.cotizacion_id)) por.set(f.cotizacion_id, (await cot.lineasDe(db, { id: f.cotizacion_id, referencia_id: f.referencia_id, cantidad: f.cantidad, precio_unitario: f.precio_unitario, total: f.total, estado: 'respondida_auto' }))
      .map(({ disponible, ...l }) => l));
  }
  return por;
}
const extracto = (s, n = 160) => (s && s.length > n ? `${s.slice(0, n - 1)}…` : s || null);

async function listar(db, estado = 'todas') {
  const filtro = estado === 'todas' ? '' : 'WHERE v.estado = ?';
  const filas = await db.all(`SELECT v.id, v.cotizacion_id, c.codigo, c.nombre cliente, c.total, c.vigencia_hasta, v.estado, v.aceptada_en, v.aceptada_via, v.aceptada_evidencia,
      v.pago_confirmado_en, v.pago_metodo, v.pago_referencia, v.pago_nota, v.pago_confirmado_por, v.despachado_en, v.transportadora, v.guia, v.despachado_por,
      c.referencia_id, c.cantidad, c.precio_unitario
    FROM ventas v JOIN cotizaciones c ON c.id = v.cotizacion_id ${filtro} ORDER BY v.aceptada_en DESC LIMIT 300`, estado === 'todas' ? [] : [estado]);
  const lineas = await lineasDeLote(db, filas);
  return filas.map(({ referencia_id, cantidad, precio_unitario, aceptada_evidencia, ...f }) => ({ ...f, aceptada_evidencia: extracto(aceptada_evidencia), lineas: lineas.get(f.cotizacion_id) }));
}

// Publico, por codigo: solo estados y fechas (sin nombre, correo ni montos).
async function estadoPublico(db, codigo) {
  const c = await db.get('SELECT id, codigo, estado FROM cotizaciones WHERE codigo = ?', [codigo]);
  if (!c) throw new ErrorHttp(404, 'Cotización no encontrada');
  const v = await ventaDe(db, c.id);
  if (!v) return { codigo: c.codigo, estado: 'sin_aceptar', aceptada_en: null, pago_confirmado_en: null, despachado_en: null, transportadora: null, guia: null };
  return { codigo: c.codigo, estado: v.estado, aceptada_en: v.aceptada_en, pago_confirmado_en: v.pago_confirmado_en, despachado_en: v.despachado_en, transportadora: v.transportadora, guia: v.guia };
}

// Resumen para la pagina de aceptacion (sin correo ni nombre).
async function resumenToken(db, datos) {
  const c = await db.get('SELECT id, codigo, estado, referencia_id, cantidad, precio_unitario, total, vigencia_hasta FROM cotizaciones WHERE id = ?', [datos.id]);
  if (!c) throw new ErrorHttp(404, 'Cotización no encontrada');
  const v = await ventaDe(db, c.id);
  if (datos.vencido && !v) throw new ErrorHttp(410, `Este enlace venció el ${fecha(datos.vence)}. Pida una nueva cotización para confirmar precios.`);
  const no = v ? null : motivoNoAceptable(c);
  const lineas = (await cot.lineasDe(db, c)).map((l) => ({ referencia: l.nombre, marca: l.marca, linea: l.linea, anio: l.anio, cantidad: l.cantidad, precio_unitario: l.precio_unitario, subtotal: l.subtotal }));
  return {
    codigo: c.codigo, lineas, total: c.total, vigencia_hasta: c.vigencia_hasta,
    aceptada: !!v, venta_estado: v ? v.estado : null, aceptada_en: v ? v.aceptada_en : null,
    aceptable: !v && !no, motivo: no, metodos: v ? await metodosActivos(db) : [],
  };
}

module.exports = { crearToken, leerToken, pieAceptacion, aceptar, confirmarPago, despachar, listar, estadoPublico, resumenToken, metodosActivos, metodosTodos, guardarMetodos, ESTADOS };
