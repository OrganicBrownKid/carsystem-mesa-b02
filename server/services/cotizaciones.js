const cfg = require('../config');
const ai = require('../ai');
const mail = require('../mail');
const { ahora, codigoAleatorio, ErrorHttp, auditar } = require('../util');
const precios = require('./precio');

const cop = (n) => `$${Math.round(n).toLocaleString('es-CO')}`;
const fecha = (iso) => new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
const detalleRef = (r) => `${r.nombre} (${r.marca} ${r.linea} ${r.anio})`;

async function catalogo(db, { marca, linea, anio, q } = {}) {
  const w = []; const p = [];
  if (marca) { w.push('marca = ?'); p.push(String(marca)); }
  if (linea) { w.push('linea = ?'); p.push(String(linea)); }
  if (anio) { w.push('anio = ?'); p.push(Number(anio) || 0); }
  if (q) { w.push('(nombre LIKE ? OR codigo LIKE ?)'); p.push(`%${String(q).slice(0, 40)}%`, `%${String(q).slice(0, 40)}%`); }
  const rows = await db.all(`SELECT id,codigo,marca,linea,anio,nombre,precio,existencias FROM referencias ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY marca,linea,anio,nombre`, p);
  // El publico solo ve disponibilidad, no el inventario exacto.
  return rows.map(({ existencias, ...r }) => ({ ...r, disponible: existencias > 0, existencias_bajas: existencias > 0 && existencias <= 3 }));
}
const filtros = (db) => db.all('SELECT DISTINCT marca, linea, anio FROM referencias ORDER BY marca, linea, anio');

async function crear(db, i) {
  const ref = await db.get('SELECT * FROM referencias WHERE id = ?', [i.referencia_id]);
  if (!ref) throw new ErrorHttp(404, 'Referencia no encontrada');
  const t = ahora();
  const auto = ref.existencias >= i.cantidad;
  const vigencia = new Date(Date.now() + cfg.vigenciaDias * 864e5).toISOString();
  const codigo = codigoAleatorio('CS');
  const pr = await precios.calcularPrecio(db, { referencia: ref, tipo_cliente: i.tipo_cliente });
  const total = pr.precio * i.cantidad;
  const { ultimoId: id } = await db.run(
    `INSERT INTO cotizaciones (codigo,nombre,email,tipo_cliente,canal,campana,referencia_id,cantidad,notas,acepta_ley1581,acepta_seguimiento,
      estado,precio_unitario,total,vigencia_hasta,creada_en,respondida_en,respuesta_auto) VALUES (?,?,?,?,?,?,?,?,?,1,?,?,?,?,?,?,?,?)`,
    [codigo, i.nombre, i.email, i.tipo_cliente, i.canal, i.campana, i.referencia_id, i.cantidad, i.notas, i.acepta_seguimiento,
      auto ? 'respondida_auto' : 'pendiente_asesor', pr.precio, total, vigencia, t, auto ? t : null, auto ? 1 : 0],
  );
  await auditar(db, 'cliente', 'crear_cotizacion', 'cotizacion', id, { codigo, auto });

  if (auto) {
    await mail.enviar(db, {
      cotizacionId: id, para: i.email, asunto: `Tu cotizacion ${codigo} - Carsystem`,
      cuerpo: `Hola ${i.nombre},\n\nTenemos disponible lo que buscas:\n${i.cantidad} x ${detalleRef(ref)}\nPrecio unitario: ${cop(pr.precio)}\nTotal: ${cop(total)}\nCotizacion vigente hasta el ${fecha(vigencia)}.\n\nCodigo de cotizacion: ${codigo}\n\nCarsystem`,
    });
    return { codigo, estado: 'respondida_auto', precio_unitario: pr.precio, total, vigencia_hasta: vigencia,
      mensaje: 'Tu cotizacion esta lista. Tambien la enviamos a tu correo.' };
  }
  const a = await ai.analizar({ tipo_cliente: i.tipo_cliente, canal: i.canal, referencia: detalleRef(ref), cantidad: i.cantidad, notas: i.notas });
  await db.run('UPDATE cotizaciones SET urgencia=?, borrador=?, ia_fuente=? WHERE id=?', [a.urgencia, a.borrador, a.fuente, id]);
  return { codigo, estado: 'pendiente_asesor', mensaje: 'Por ahora no tenemos todas las unidades. Un asesor te escribira por correo con los tiempos.' };
}

async function estadoPublico(db, codigo) {
  const r = await db.get(`SELECT c.codigo,c.estado,c.cantidad,c.precio_unitario,c.total,c.vigencia_hasta,c.creada_en,c.respondida_en,
    r.nombre referencia, r.marca, r.linea, r.anio FROM cotizaciones c JOIN referencias r ON r.id=c.referencia_id WHERE c.codigo = ?`, [codigo]);
  if (!r) throw new ErrorHttp(404, 'Cotizacion no encontrada');
  const respondida = r.estado !== 'pendiente_asesor';
  return { ...r, precio_unitario: respondida ? r.precio_unitario : null, total: respondida ? r.total : null };
}

async function listar(db, estado) {
  const filtro = estado === 'abiertas' || !estado ? "c.estado != 'cerrada'" : 'c.estado = ?';
  const p = estado && estado !== 'abiertas' ? [estado] : [];
  return db.all(`SELECT c.*, r.nombre referencia, r.marca, r.linea, r.anio, r.existencias,
      (SELECT COUNT(*) FROM seguimientos s WHERE s.cotizacion_id=c.id) seguimientos
    FROM cotizaciones c JOIN referencias r ON r.id=c.referencia_id WHERE ${filtro}
    ORDER BY CASE c.urgencia WHEN 'alta' THEN 0 WHEN 'media' THEN 1 ELSE 2 END, c.creada_en LIMIT 300`, p);
}

async function obtener(db, id) {
  const c = await db.get('SELECT c.*, r.nombre referencia, r.marca, r.linea, r.anio FROM cotizaciones c JOIN referencias r ON r.id=c.referencia_id WHERE c.id = ?', [id]);
  if (!c) throw new ErrorHttp(404, 'Cotizacion no encontrada');
  return c;
}

async function responder(db, id, usuario, mensaje) {
  const c = await obtener(db, id);
  if (c.estado !== 'pendiente_asesor') throw new ErrorHttp(409, 'La cotizacion ya fue respondida');
  const cuerpo = `${mensaje.replaceAll('{{nombre}}', c.nombre)}\n\nReferencia: ${detalleRef(c)}\nPrecio de lista: ${cop(c.precio_unitario)} por unidad (vigente hasta el ${fecha(c.vigencia_hasta)}).\nCodigo de cotizacion: ${c.codigo}\n\nCarsystem`;
  const r = await db.run("UPDATE cotizaciones SET estado='respondida_asesor', respondida_en=?, atendida_por=? WHERE id=? AND estado='pendiente_asesor'", [ahora(), usuario, id]);
  if (!r.cambios) throw new ErrorHttp(409, 'La cotizacion ya fue respondida');
  await auditar(db, usuario, 'responder_cotizacion', 'cotizacion', id, { ia_fuente: c.ia_fuente, editado: mensaje !== c.borrador });
  const envio = await mail.enviar(db, { cotizacionId: id, para: c.email, asunto: `Respuesta a tu cotizacion ${c.codigo} - Carsystem`, cuerpo });
  return { ok: true, correo: envio.estado };
}

async function cerrar(db, id, usuario, resultado, motivo) {
  const c = await obtener(db, id);
  if (c.estado === 'cerrada') throw new ErrorHttp(409, 'La cotizacion ya esta cerrada');
  if (resultado === 'ganada' && c.estado === 'pendiente_asesor') throw new ErrorHttp(409, 'Responda la cotizacion antes de cerrarla como ganada');
  await db.tx(async (tx) => {
    if (resultado === 'ganada') {
      const d = await tx.run('UPDATE referencias SET existencias = existencias - ? WHERE id = ? AND existencias >= ?', [c.cantidad, c.referencia_id, c.cantidad]);
      if (!d.cambios) throw new ErrorHttp(409, 'No hay existencias suficientes para descontar');
      await precios.registrarMovimiento(tx, { referencia_id: c.referencia_id, tipo: 'venta', cantidad: -c.cantidad, motivo: `Cotización ${c.codigo} ganada`, usuario });
    }
    const u = await tx.run("UPDATE cotizaciones SET estado='cerrada', cierre_resultado=?, cierre_motivo=?, cerrada_en=?, cerrada_por=? WHERE id=? AND estado != 'cerrada'",
      [resultado, motivo, ahora(), usuario, id]);
    if (!u.cambios) throw new ErrorHttp(409, 'La cotizacion ya esta cerrada');
    await auditar(tx, usuario, 'cerrar_cotizacion', 'cotizacion', id, { resultado, motivo, descuenta: resultado === 'ganada' ? c.cantidad : 0 });
  });
  return { ok: true };
}

async function seguimiento(db, id, usuario) {
  const c = await obtener(db, id);
  if (!['respondida_auto', 'respondida_asesor'].includes(c.estado)) throw new ErrorHttp(409, 'Solo se hace seguimiento a cotizaciones respondidas y abiertas');
  if (!c.acepta_seguimiento) throw new ErrorHttp(403, 'El cliente no autorizo el seguimiento');
  if (c.baja) throw new ErrorHttp(403, 'El cliente se dio de baja del seguimiento');
  const { n } = await db.get('SELECT COUNT(*) n FROM seguimientos WHERE cotizacion_id = ?', [id]);
  if (n >= 2) throw new ErrorHttp(409, 'Maximo dos mensajes de seguimiento por cotizacion');
  const { total } = await db.get('SELECT COUNT(*) total FROM seguimientos');
  const version = total % 2 === 0 ? 'A' : 'B'; // alternancia para comparar A/B
  const baja = `${cfg.publicUrl}/baja.html?c=${c.codigo}`;
  const cuerpo = version === 'A'
    ? `Hola ${c.nombre},\n\nTe recordamos tu cotizacion ${c.codigo} de ${detalleRef(c)}. Si tienes dudas, respondenos este correo y con gusto te ayudamos.\n\nPara no recibir mas mensajes: ${baja}\n\nCarsystem`
    : `Hola ${c.nombre},\n\nTu cotizacion ${c.codigo} de ${detalleRef(c)} vence el ${fecha(c.vigencia_hasta)}. Confirma tu compra respondiendo este correo y asegura el precio.\n\nPara no recibir mas mensajes: ${baja}\n\nCarsystem`;
  await db.run('INSERT INTO seguimientos (cotizacion_id, version, enviado_en, enviado_por) VALUES (?,?,?,?)', [id, version, ahora(), usuario]);
  await auditar(db, usuario, 'seguimiento', 'cotizacion', id, { version });
  const envio = await mail.enviar(db, { cotizacionId: id, para: c.email, asunto: `Recordatorio de tu cotizacion ${c.codigo}`, cuerpo });
  return { ok: true, version, correo: envio.estado };
}

async function baja(db, codigo) {
  const r = await db.run('UPDATE cotizaciones SET baja = 1 WHERE codigo = ?', [codigo]);
  if (!r.cambios) throw new ErrorHttp(404, 'Cotizacion no encontrada');
  await auditar(db, 'cliente', 'baja_seguimiento', 'cotizacion', codigo, null);
  return { ok: true };
}

module.exports = { catalogo, filtros, crear, estadoPublico, listar, obtener, responder, cerrar, seguimiento, baja };
