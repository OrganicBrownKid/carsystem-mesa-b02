// PQR (peticiones, quejas, reclamos y sugerencias): entran con urgencia y borrador de la IA; el asesor confirma.
const v = require('../validate');
const ai = require('../ai');
const mail = require('../mail');
const { asegurarCliente, correo } = require('./cuentas');
const { ahora, ErrorHttp, auditar } = require('../util');

const TIPOS = ['peticion', 'queja', 'reclamo', 'sugerencia'];

async function crear(db, b = {}, ip) {
  if (b.acepta_ley1581 !== true) throw new ErrorHttp(400, 'Debe aceptar el tratamiento de datos (Ley 1581)');
  const i = { nombre: v.texto(b.nombre, 'nombre', 2, 80), email: correo(b.email), tipo: v.opcion(b.tipo, 'tipo', TIPOS), texto: v.texto(b.texto, 'texto', 10, 1000) };
  const cliente = await asegurarCliente(db, { nombre: i.nombre, email: i.email });
  // A la IA solo le llega el tipo y el texto: nunca el nombre ni el correo.
  const a = await ai.clasificarPqr({ tipo: i.tipo, texto: i.texto });
  const { ultimoId } = await db.run(
    'INSERT INTO pqr (cliente_id, nombre, correo, tipo, texto, urgencia_ia, razon_ia, borrador_ia, ia_fuente, creada_en) VALUES (?,?,?,?,?,?,?,?,?,?)',
    [cliente.id, i.nombre, i.email, i.tipo, i.texto, a.urgencia, a.razon, a.borrador, a.fuente, ahora()],
  );
  await db.run('INSERT INTO consentimientos (cliente_id, tipo, aceptado, fecha, ip) VALUES (?,?,?,?,?)', [cliente.id, 'datos', 1, ahora(), ip || null]);
  await auditar(db, 'cliente', 'crear_pqr', 'pqr', ultimoId, { tipo: i.tipo });
  return { numero: ultimoId, mensaje: 'Recibimos su solicitud. Un asesor le responderá por correo.' };
}

async function listar(db, estado = 'pendiente') {
  const w = estado === 'todas' ? '' : 'WHERE estado = ?';
  return db.all(`SELECT id, tipo, nombre, texto, urgencia_ia, razon_ia, estado, creada_en, respondida_en FROM pqr ${w}
    ORDER BY estado, CASE urgencia_ia WHEN 'alta' THEN 0 WHEN 'media' THEN 1 ELSE 2 END, creada_en LIMIT 300`, estado === 'todas' ? [] : [v.opcion(estado, 'estado', ['pendiente', 'respondida'])]);
}
async function obtener(db, id) {
  const p = await db.get('SELECT * FROM pqr WHERE id = ?', [id]);
  if (!p) throw new ErrorHttp(404, 'PQR no encontrada');
  return p;
}
async function responder(db, id, usuario, mensaje) {
  const p = await obtener(db, id);
  if (p.estado !== 'pendiente') throw new ErrorHttp(409, 'La PQR ya fue respondida');
  const texto = mensaje == null || mensaje === '' ? p.borrador_ia : v.texto(mensaje, 'mensaje', 10, 2000);
  if (!texto) throw new ErrorHttp(400, 'Escriba la respuesta: no hay borrador de la IA');
  const cuerpo = `${texto.replaceAll('{{nombre}}', p.nombre)}\n\nNúmero de su solicitud: ${p.id}\n\nCarsystem`;
  const r = await db.run("UPDATE pqr SET estado='respondida', respuesta=?, respondida_por=?, respondida_en=? WHERE id=? AND estado='pendiente'", [cuerpo, usuario, ahora(), id]);
  if (!r.cambios) throw new ErrorHttp(409, 'La PQR ya fue respondida');
  await auditar(db, usuario, 'responder_pqr', 'pqr', id, { ia_fuente: p.ia_fuente, editado: texto !== p.borrador_ia });
  const envio = await mail.enviar(db, { para: p.correo, asunto: `Respuesta a su solicitud ${p.id} - Carsystem`, cuerpo });
  return { ok: true, correo: envio.estado };
}
const delCliente = (db, cliente) => db.all('SELECT id, tipo, texto, estado, respuesta, creada_en, respondida_en FROM pqr WHERE cliente_id = ? ORDER BY id DESC LIMIT 100', [cliente.id]);

module.exports = { crear, listar, obtener, responder, delCliente, TIPOS };
