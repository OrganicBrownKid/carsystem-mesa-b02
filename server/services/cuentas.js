// Cuentas de cliente, consentimientos (Ley 1581) y "Mis cotizaciones".
const bcrypt = require('bcryptjs');
const v = require('../validate');
const ai = require('../ai');
const { ahora, ErrorHttp, auditar } = require('../util');

// Mismas reglas de correo que la solicitud de cotización (validate.js no lo exporta).
function correo(x) {
  const t = v.texto(x, 'email', 5, 120);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t)) throw new ErrorHttp(400, 'email invalido');
  return t.toLowerCase();
}
const HASH_FALSO = bcrypt.hashSync('no-existe', 10);

function validarRegistro(b = {}) {
  if (b.acepta_ley1581 !== true) throw new ErrorHttp(400, 'Debe aceptar el tratamiento de datos (Ley 1581)');
  const clave = v.texto(b.clave, 'clave', 8, 100);
  if (!/[A-Za-z]/.test(clave) || !/\d/.test(clave)) throw new ErrorHttp(400, 'La clave debe tener letras y números');
  return {
    nombre: v.texto(b.nombre, 'nombre', 2, 80),
    email: correo(b.email),
    clave,
    telefono: b.telefono == null || b.telefono === '' ? null : v.texto(b.telefono, 'telefono', 7, 20),
    tipo: b.tipo_cliente == null ? null : v.opcion(b.tipo_cliente, 'tipo_cliente', v.TIPOS),
  };
}

async function registrarConsentimiento(db, clienteId, tipo, aceptado, ip) {
  await db.run('INSERT INTO consentimientos (cliente_id, tipo, aceptado, fecha, ip) VALUES (?,?,?,?,?)', [clienteId, tipo, aceptado ? 1 : 0, ahora(), ip || null]);
}

// Busca el cliente por correo o lo crea (invitado: sin usuario_id).
async function asegurarCliente(db, { nombre, email, telefono = null, tipo = null }) {
  const c = await db.get('SELECT * FROM clientes WHERE correo = ?', [email]);
  if (c) return c;
  const { ultimoId } = await db.run('INSERT INTO clientes (nombre, correo, telefono, tipo, creado_en) VALUES (?,?,?,?,?)', [nombre, email, telefono, tipo, ahora()]);
  return db.get('SELECT * FROM clientes WHERE id = ?', [ultimoId]);
}

async function registrar(db, body, ip) {
  const i = validarRegistro(body);
  const u = await db.tx(async (tx) => {
    if (await tx.get('SELECT 1 x FROM usuarios WHERE usuario = ?', [i.email])) throw new ErrorHttp(409, 'Ya existe una cuenta con ese correo');
    const ex = await tx.get('SELECT * FROM clientes WHERE correo = ?', [i.email]);
    if (ex && ex.usuario_id) throw new ErrorHttp(409, 'Ya existe una cuenta con ese correo');
    const { ultimoId: uid } = await tx.run("INSERT INTO usuarios (usuario, nombre, rol, hash, creado_en) VALUES (?,?,'cliente',?,?)", [i.email, i.nombre, bcrypt.hashSync(i.clave, 10), ahora()]);
    let cid;
    if (ex) { cid = ex.id; await tx.run('UPDATE clientes SET usuario_id = ?, telefono = COALESCE(?, telefono), tipo = COALESCE(?, tipo) WHERE id = ?', [uid, i.telefono, i.tipo, cid]); }
    else cid = (await tx.run('INSERT INTO clientes (usuario_id, nombre, correo, telefono, tipo, creado_en) VALUES (?,?,?,?,?,?)', [uid, i.nombre, i.email, i.telefono, i.tipo, ahora()])).ultimoId;
    await registrarConsentimiento(tx, cid, 'datos', true, ip);
    await auditar(tx, i.email, 'registro_cliente', 'cliente', cid, null);
    return { usuario: i.email, nombre: i.nombre, rol: 'cliente' };
  });
  return u;
}

async function iniciarSesion(db, body) {
  const usuario = correo(body.email);
  const clave = v.texto(body.clave, 'clave', 1, 100);
  const u = await db.get("SELECT * FROM usuarios WHERE usuario = ? AND rol = 'cliente'", [usuario]);
  const ok = bcrypt.compareSync(clave, u ? u.hash : HASH_FALSO) && !!u && u.activo === 1;
  await auditar(db, usuario, ok ? 'login_ok' : 'login_fallido', 'sesion', null, null);
  if (!ok) throw new ErrorHttp(401, 'Correo o clave incorrectos');
  return { usuario: u.usuario, nombre: u.nombre, rol: u.rol };
}

// Cliente de la sesión actual (el rol se verifica antes con auth.requiere('cliente')).
async function clienteActual(db, sesion) {
  const c = await db.get('SELECT c.* FROM clientes c JOIN usuarios u ON u.id = c.usuario_id WHERE u.usuario = ? AND u.activo = 1', [sesion.usuario]);
  if (!c) throw new ErrorHttp(401, 'Inicie sesión');
  return c;
}
const perfil = ({ id, nombre, correo, telefono, tipo, creado_en }) => ({ id, nombre, correo, telefono, tipo, creado_en });

async function actualizarPerfil(db, c, b = {}) {
  const nombre = b.nombre == null ? c.nombre : v.texto(b.nombre, 'nombre', 2, 80);
  const telefono = b.telefono === undefined ? c.telefono : b.telefono === '' || b.telefono === null ? null : v.texto(b.telefono, 'telefono', 7, 20);
  const tipo = b.tipo_cliente == null ? c.tipo : v.opcion(b.tipo_cliente, 'tipo_cliente', v.TIPOS);
  await db.run('UPDATE clientes SET nombre=?, telefono=?, tipo=? WHERE id=?', [nombre, telefono, tipo, c.id]);
  await db.run('UPDATE usuarios SET nombre=? WHERE id=?', [nombre, c.usuario_id]);
  return perfil({ ...c, nombre, telefono, tipo });
}

// Tras crear una cotización: vincula al cliente y registra las dos autorizaciones por separado.
async function registrarSolicitud(db, codigo, datos, ip) {
  const c = await asegurarCliente(db, { nombre: datos.nombre, email: datos.email, tipo: datos.tipo_cliente });
  await db.run('UPDATE cotizaciones SET cliente_id = ? WHERE codigo = ?', [c.id, codigo]);
  await registrarConsentimiento(db, c.id, 'datos', true, ip);
  await registrarConsentimiento(db, c.id, 'seguimiento', datos.acepta_seguimiento === 1, ip);
  await db.run("UPDATE cotizaciones SET razon_ia = ? WHERE codigo = ? AND estado = 'pendiente_asesor' AND razon_ia IS NULL",
    [ai.respaldo({ tipo_cliente: datos.tipo_cliente, cantidad: datos.cantidad }).razon, codigo]);
  return c;
}

// ---- Mis cotizaciones (el cliente solo ve las suyas) ----
function estadoCliente(c) {
  if (c.estado === 'pendiente_asesor') return 'en_revision';
  if (c.estado === 'cerrada') return c.cierre_resultado || 'cerrada';
  return new Date(c.vigencia_hasta) < new Date() ? 'vencida' : 'respondida';
}
function vista(c) {
  const respondida = c.estado !== 'pendiente_asesor';
  return {
    codigo: c.codigo, referencia: c.referencia, marca: c.marca, linea: c.linea, anio: c.anio, cantidad: c.cantidad,
    estado: estadoCliente(c), creada_en: c.creada_en, vigencia_hasta: respondida ? c.vigencia_hasta : null,
    precio_unitario: respondida ? c.precio_unitario : null, total: respondida ? c.total : null,
  };
}
const SELECT = 'SELECT c.*, r.nombre referencia, r.marca, r.linea, r.anio FROM cotizaciones c JOIN referencias r ON r.id = c.referencia_id';

// Lineas de la cotizacion (varias referencias); el precio solo se muestra cuando ya fue respondida.
async function lineasVista(db, c) {
  const respondida = c.estado !== 'pendiente_asesor';
  return (await require('./cotizaciones').lineasDe(db, c)).map((l) => ({ referencia: l.nombre, marca: l.marca, linea: l.linea, anio: l.anio, cantidad: l.cantidad,
    precio_unitario: respondida ? l.precio_unitario : null, subtotal: respondida ? l.subtotal : null }));
}

async function misCotizaciones(db, cliente) {
  const filas = await db.all(`${SELECT} WHERE c.cliente_id = ? ORDER BY c.creada_en DESC LIMIT 200`, [cliente.id]);
  return Promise.all(filas.map(async (c) => ({ ...vista(c), lineas: await lineasVista(db, c) })));
}
async function detalle(db, cliente, codigo) {
  const c = await db.get(`${SELECT} WHERE c.codigo = ? AND c.cliente_id = ?`, [codigo, cliente.id]);
  return armarDetalle(db, c);
}
// Cotizaciones del dispositivo: solo los codigos que ya validó la cookie firmada (services/dispositivo.js). Misma forma que misCotizaciones.
async function porCodigos(db, codigos) {
  if (!codigos.length) return [];
  const filas = await db.all(`${SELECT} WHERE c.codigo IN (${codigos.map(() => '?').join(',')})`, codigos);
  filas.sort((a, b) => codigos.indexOf(a.codigo) - codigos.indexOf(b.codigo));
  return Promise.all(filas.map(async (c) => ({ ...vista(c), lineas: await lineasVista(db, c) })));
}
async function detallePorCodigo(db, codigo) {
  return armarDetalle(db, await db.get(`${SELECT} WHERE c.codigo = ?`, [codigo]));
}
async function armarDetalle(db, c) {
  if (!c) throw new ErrorHttp(404, 'Cotización no encontrada');
  const linea = [{ evento: 'solicitada', fecha: c.creada_en }];
  if (c.respondida_en) linea.push({ evento: 'respondida', fecha: c.respondida_en, origen: c.respuesta_auto ? 'automatica' : 'asesor' });
  if (c.cerrada_en) linea.push({ evento: 'cerrada', fecha: c.cerrada_en, resultado: c.cierre_resultado });
  return { ...vista(c), lineas: await lineasVista(db, c), linea_de_tiempo: linea };
}

// ---- Consentimientos ----
async function consentimientos(db, cliente) {
  const historial = await db.all('SELECT tipo, aceptado, fecha, ip, fecha_baja FROM consentimientos WHERE cliente_id = ? ORDER BY id DESC', [cliente.id]);
  const vigente = (tipo) => {
    const x = historial.find((h) => h.tipo === tipo);
    return { tipo, aceptado: !!(x && x.aceptado && !x.fecha_baja), fecha: x ? x.fecha : null, fecha_baja: x ? x.fecha_baja : null };
  };
  return { vigentes: [vigente('datos'), vigente('seguimiento')], historial };
}
// Retirar: marca la baja de las autorizaciones activas y deja constancia con un registro nuevo (aceptado = 0).
// Retirar seguimiento detiene los recordatorios de todas sus cotizaciones; retirar datos retira también el seguimiento.
async function retirar(db, cliente, tipo, ip) {
  v.opcion(tipo, 'tipo', ['datos', 'seguimiento']);
  const tipos = tipo === 'datos' ? ['datos', 'seguimiento'] : ['seguimiento'];
  await db.tx(async (tx) => {
    for (const t of tipos) {
      await tx.run('UPDATE consentimientos SET fecha_baja = ? WHERE cliente_id = ? AND tipo = ? AND aceptado = 1 AND fecha_baja IS NULL', [ahora(), cliente.id, t]);
      await registrarConsentimiento(tx, cliente.id, t, false, ip);
    }
    await tx.run('UPDATE cotizaciones SET baja = 1 WHERE cliente_id = ?', [cliente.id]);
    await auditar(tx, cliente.correo, 'retirar_consentimiento', 'cliente', cliente.id, { tipo });
  });
  return consentimientos(db, cliente);
}

module.exports = { correo, registrar, iniciarSesion, clienteActual, perfil, actualizarPerfil, asegurarCliente, registrarSolicitud, misCotizaciones, detalle, porCodigos, detallePorCodigo, consentimientos, retirar };
