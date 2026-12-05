const cfg = require('../config');
const ai = require('../ai');
const mail = require('../mail');
const { ahora, codigoAleatorio, ErrorHttp, auditar } = require('../util');
const precios = require('./precio');

const cop = (n) => `$${Math.round(n).toLocaleString('es-CO')}`;
const fecha = (iso) => new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
// Detalle de lineas para el correo del asesor: una referencia conserva el texto de siempre.
const detalleLineas = (c) => (c.lineas.length > 1
  ? `Referencias:\n${c.lineas.map((l) => `- ${l.cantidad} x ${detalleRef(l)}: ${cop(l.precio_unitario)} c/u = ${cop(l.subtotal)}`).join('\n')}\nTotal de lista: ${cop(c.total)} (vigente hasta el ${fecha(c.vigencia_hasta)}).`
  : `Referencia: ${detalleRef(c.lineas[0])}\nPrecio de lista: ${cop(c.precio_unitario)} por unidad (vigente hasta el ${fecha(c.vigencia_hasta)}).`);
const detalleRef = (r) => `${r.nombre} (${r.marca} ${r.linea} ${r.anio})`;
// Flujo de venta (rama flujo-venta): enlace de aceptacion y «responda ACEPTO» en los dos correos con precio. Carga diferida (venta.js usa este modulo).
const pieVenta = (c) => require('./venta').pieAceptacion(c);

// marca/linea/anio filtran por vehiculo compatible (tabla compatibilidad: una fila por vehiculo, anio dentro de [desde, hasta]);
// una referencia sin filas de compatibilidad se filtra por sus columnas marca/linea/anio.
async function catalogo(db, { marca, linea, anio, q } = {}) {
  const w = []; const p = [];
  const compat = []; const cp = []; const legado = []; const lp = [];
  if (marca) { compat.push('c.marca = ?'); cp.push(String(marca)); legado.push('marca = ?'); lp.push(String(marca)); }
  if (linea) { compat.push('c.linea = ?'); cp.push(String(linea)); legado.push('linea = ?'); lp.push(String(linea)); }
  if (anio) { const a = Number(anio) || 0; compat.push('(c.anio_desde IS NULL OR (c.anio_desde <= ? AND c.anio_hasta >= ?))'); cp.push(a, a); legado.push('anio = ?'); lp.push(a); }
  if (compat.length) {
    w.push(`(id IN (SELECT c.referencia_id FROM compatibilidad c WHERE ${compat.join(' AND ')}) OR (NOT EXISTS (SELECT 1 FROM compatibilidad c WHERE c.referencia_id = referencias.id) AND ${legado.join(' AND ')}))`);
    p.push(...cp, ...lp);
  }
  if (q) { w.push('(LOWER(nombre) LIKE LOWER(?) OR LOWER(codigo) LIKE LOWER(?))'); p.push(`%${String(q).slice(0, 40)}%`, `%${String(q).slice(0, 40)}%`); }
  const rows = await db.all(`SELECT id,codigo,marca,linea,anio,nombre,precio,existencias FROM referencias ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY marca,linea,anio,nombre`, p);
  // El publico solo ve disponibilidad, no el inventario exacto.
  return rows.map(({ existencias, ...r }) => ({ ...r, disponible: existencias > 0, existencias_bajas: existencias > 0 && existencias <= 3 }));
}
// Vehiculos del catalogo: uno por marca/linea/anio de compatibilidad (los rangos se expanden por anio).
async function filtros(db) {
  const set = new Map();
  const add = (marca, linea, anio) => set.set(`${marca}|${linea}|${anio}`, { marca, linea, anio });
  for (const c of await db.all('SELECT marca, linea, anio_desde, anio_hasta FROM compatibilidad')) {
    if (c.anio_desde == null) add(c.marca, c.linea, 0); else for (let a = c.anio_desde; a <= c.anio_hasta; a++) add(c.marca, c.linea, a);
  }
  for (const r of await db.all('SELECT DISTINCT marca, linea, anio FROM referencias WHERE id NOT IN (SELECT referencia_id FROM compatibilidad)')) add(r.marca, r.linea, r.anio);
  return [...set.values()].sort((a, b) => a.marca.localeCompare(b.marca) || a.linea.localeCompare(b.linea) || a.anio - b.anio);
}

// Lineas de una cotizacion (una por referencia). Las cotizaciones anteriores al carrito no tienen filas: se derivan de la columna legada.
async function lineasDe(db, c) {
  const xs = await db.all(`SELECT i.referencia_id, i.cantidad, i.precio_unitario, i.subtotal, i.disponible_al_cotizar disponible, r.codigo, r.nombre, r.marca, r.linea, r.anio
    FROM cotizacion_items i JOIN referencias r ON r.id = i.referencia_id WHERE i.cotizacion_id = ? ORDER BY i.id`, [c.id]);
  if (xs.length) return xs.map((x) => ({ ...x, disponible: x.disponible === 1 }));
  const r = await db.get('SELECT codigo, nombre, marca, linea, anio FROM referencias WHERE id = ?', [c.referencia_id]);
  return [{ referencia_id: c.referencia_id, cantidad: c.cantidad, precio_unitario: c.precio_unitario, subtotal: c.total, disponible: c.estado !== 'pendiente_asesor', ...r }];
}
// Une las lineas a un lote de cotizaciones (una sola consulta, `?` generados por cantidad).
async function conLineas(db, filas) {
  if (!filas.length) return filas;
  const ids = filas.map((c) => c.id);
  const xs = await db.all(`SELECT i.cotizacion_id, i.referencia_id, i.cantidad, i.precio_unitario, i.subtotal, i.disponible_al_cotizar disponible, r.codigo, r.nombre, r.marca, r.linea, r.anio
    FROM cotizacion_items i JOIN referencias r ON r.id = i.referencia_id WHERE i.cotizacion_id IN (${ids.map(() => '?').join(',')}) ORDER BY i.id`, ids);
  const por = new Map();
  for (const x of xs) { const { cotizacion_id: k, ...l } = x; (por.get(k) || por.set(k, []).get(k)).push({ ...l, disponible: l.disponible === 1 }); }
  return filas.map((c) => ({ ...c, lineas: por.get(c.id) || [{ referencia_id: c.referencia_id, cantidad: c.cantidad, precio_unitario: c.precio_unitario, subtotal: c.total, disponible: c.estado !== 'pendiente_asesor', codigo: null, nombre: c.referencia, marca: c.marca, linea: c.linea, anio: c.anio }] }));
}

// Calcula precios por linea con el motor de precios (el cliente solo aporta ids y cantidades).
async function cotizarLineas(db, lineas, tipo_cliente) {
  const out = [];
  for (const l of lineas) {
    const ref = await db.get('SELECT * FROM referencias WHERE id = ?', [l.referencia_id]);
    if (!ref) throw new ErrorHttp(404, 'Referencia no encontrada');
    const pr = await precios.calcularPrecio(db, { referencia: ref, tipo_cliente });
    out.push({ ref, cantidad: l.cantidad, precio_unitario: pr.precio, subtotal: pr.precio * l.cantidad, disponible: ref.existencias >= l.cantidad });
  }
  return out;
}

async function crear(db, i) {
  const calc = await cotizarLineas(db, i.items || [{ referencia_id: i.referencia_id, cantidad: i.cantidad }], i.tipo_cliente);
  const multi = calc.length > 1;
  const t = ahora();
  const auto = calc.every((x) => x.disponible);
  const dias = Number((await precios.parametros(db)).dias_vigencia) || cfg.vigenciaDias;
  const vigencia = new Date(Date.now() + dias * 864e5).toISOString();
  const codigo = codigoAleatorio('CS');
  const total = calc.reduce((a, x) => a + x.subtotal, 0);
  const p = calc[0];
  const id = await db.tx(async (tx) => {
    const { ultimoId } = await tx.run(
      `INSERT INTO cotizaciones (codigo,nombre,email,tipo_cliente,canal,campana,referencia_id,cantidad,notas,acepta_ley1581,acepta_seguimiento,
        estado,precio_unitario,total,vigencia_hasta,creada_en,respondida_en,respuesta_auto) VALUES (?,?,?,?,?,?,?,?,?,1,?,?,?,?,?,?,?,?)`,
      [codigo, i.nombre, i.email, i.tipo_cliente, i.canal, i.campana, p.ref.id, p.cantidad, i.notas, i.acepta_seguimiento,
        auto ? 'respondida_auto' : 'pendiente_asesor', p.precio_unitario, total, vigencia, t, auto ? t : null, auto ? 1 : 0],
    );
    for (const x of calc) {
      await tx.run('INSERT INTO cotizacion_items (cotizacion_id, referencia_id, cantidad, precio_unitario, subtotal, disponible_al_cotizar) VALUES (?,?,?,?,?,?)',
        [ultimoId, x.ref.id, x.cantidad, x.precio_unitario, x.subtotal, x.disponible ? 1 : 0]);
    }
    return ultimoId;
  });
  await auditar(db, 'cliente', 'crear_cotizacion', 'cotizacion', id, { codigo, auto, lineas: calc.length });
  const lineasTxt = calc.map((x) => `${x.cantidad} x ${detalleRef(x.ref)}${multi ? ` - ${cop(x.precio_unitario)} c/u = ${cop(x.subtotal)}${x.disponible ? '' : ' (sin existencias: un asesor confirma tiempos)'}` : ''}`).join('\n');

  if (auto) {
    await mail.enviar(db, {
      cotizacionId: id, para: i.email, asunto: `Tu cotizacion ${codigo} - Carsystem`,
      cuerpo: `Hola ${i.nombre},\n\nTenemos disponible lo que buscas:\n${lineasTxt}\n${multi ? '' : `Precio unitario: ${cop(p.precio_unitario)}\n`}Total: ${cop(total)}\nCotizacion vigente hasta el ${fecha(vigencia)}.\n\nCodigo de cotizacion: ${codigo}\n\n${pieVenta({ id, vigencia_hasta: vigencia })}\n\nCarsystem`,
    });
    return { codigo, estado: 'respondida_auto', precio_unitario: p.precio_unitario, total, vigencia_hasta: vigencia, ...(multi ? { lineas: calc.length } : {}),
      mensaje: 'Tu cotizacion esta lista. Tambien la enviamos a tu correo.' };
  }
  const a = await ai.analizar({ tipo_cliente: i.tipo_cliente, canal: i.canal, referencia: multi ? `${calc.length} referencias: ${calc.map((x) => `${x.cantidad} x ${detalleRef(x.ref)}`).join('; ')}` : detalleRef(p.ref), cantidad: calc.reduce((n, x) => n + x.cantidad, 0), notas: i.notas });
  await db.run('UPDATE cotizaciones SET urgencia=?, borrador=?, ia_fuente=? WHERE id=?', [a.urgencia, a.borrador, a.fuente, id]);
  return { codigo, estado: 'pendiente_asesor', ...(multi ? { lineas: calc.length } : {}), mensaje: 'Por ahora no tenemos todas las unidades. Un asesor te escribira por correo con los tiempos.' };
}

async function estadoPublico(db, codigo) {
  const r = await db.get(`SELECT c.codigo,c.estado,c.cantidad,c.precio_unitario,c.total,c.vigencia_hasta,c.creada_en,c.respondida_en,
    r.nombre referencia, r.marca, r.linea, r.anio FROM cotizaciones c JOIN referencias r ON r.id=c.referencia_id WHERE c.codigo = ?`, [codigo]);
  if (!r) throw new ErrorHttp(404, 'Cotizacion no encontrada');
  const respondida = r.estado !== 'pendiente_asesor';
  const c = await db.get('SELECT id, referencia_id, cantidad, precio_unitario, total, estado FROM cotizaciones WHERE codigo = ?', [codigo]);
  const lineas = (await lineasDe(db, c)).map((l) => ({ referencia: l.nombre, marca: l.marca, linea: l.linea, anio: l.anio, cantidad: l.cantidad, disponible: l.disponible,
    precio_unitario: respondida ? l.precio_unitario : null, subtotal: respondida ? l.subtotal : null }));
  return { ...r, lineas, precio_unitario: respondida ? r.precio_unitario : null, total: respondida ? r.total : null };
}

async function listar(db, estado) {
  const filtro = estado === 'abiertas' || !estado ? "c.estado != 'cerrada'" : 'c.estado = ?';
  const p = estado && estado !== 'abiertas' ? [estado] : [];
  return conLineas(db, await db.all(`SELECT c.*, r.nombre referencia, r.marca, r.linea, r.anio, r.existencias,
      (SELECT COUNT(*) FROM seguimientos s WHERE s.cotizacion_id=c.id) seguimientos
    FROM cotizaciones c JOIN referencias r ON r.id=c.referencia_id WHERE ${filtro}
    ORDER BY CASE c.urgencia WHEN 'alta' THEN 0 WHEN 'media' THEN 1 ELSE 2 END, c.creada_en LIMIT 300`, p));
}

async function obtener(db, id) {
  const c = await db.get('SELECT c.*, r.nombre referencia, r.marca, r.linea, r.anio FROM cotizaciones c JOIN referencias r ON r.id=c.referencia_id WHERE c.id = ?', [id]);
  if (!c) throw new ErrorHttp(404, 'Cotizacion no encontrada');
  return { ...c, lineas: await lineasDe(db, c) };
}

async function responder(db, id, usuario, mensaje) {
  const c = await obtener(db, id);
  if (c.estado !== 'pendiente_asesor') throw new ErrorHttp(409, 'La cotizacion ya fue respondida');
  const cuerpo = `${mensaje.replaceAll('{{nombre}}', c.nombre)}\n\n${detalleLineas(c)}\nCodigo de cotizacion: ${c.codigo}\n\n${pieVenta(c)}\n\nCarsystem`;
  const r = await db.run("UPDATE cotizaciones SET estado='respondida_asesor', respondida_en=?, atendida_por=? WHERE id=? AND estado='pendiente_asesor'", [ahora(), usuario, id]);
  if (!r.cambios) throw new ErrorHttp(409, 'La cotizacion ya fue respondida');
  await auditar(db, usuario, 'responder_cotizacion', 'cotizacion', id, { ia_fuente: c.ia_fuente, editado: mensaje !== c.borrador });
  const envio = await mail.enviar(db, { cotizacionId: id, para: c.email, asunto: `Respuesta a tu cotizacion ${c.codigo} - Carsystem`, cuerpo });
  return { ok: true, correo: envio.estado };
}

async function cerrar(db, id, usuario, resultado, motivo, ventaCruzada = false) {
  const c = await obtener(db, id);
  if (c.estado === 'cerrada') throw new ErrorHttp(409, 'La cotizacion ya esta cerrada');
  if (resultado === 'ganada' && c.estado === 'pendiente_asesor') throw new ErrorHttp(409, 'Responda la cotizacion antes de cerrarla como ganada');
  await db.tx(async (tx) => {
    if (resultado === 'ganada') {
      for (const l of c.lineas) { // descuenta por linea; si una falla, la transaccion completa se revierte
        const d = await tx.run('UPDATE referencias SET existencias = existencias - ? WHERE id = ? AND existencias >= ?', [l.cantidad, l.referencia_id, l.cantidad]);
        if (!d.cambios) throw new ErrorHttp(409, 'No hay existencias suficientes para descontar');
        await precios.registrarMovimiento(tx, { referencia_id: l.referencia_id, tipo: 'venta', cantidad: -l.cantidad, motivo: `Cotización ${c.codigo} ganada`, usuario });
      }
    }
    const u = await tx.run("UPDATE cotizaciones SET estado='cerrada', cierre_resultado=?, cierre_motivo=?, cerrada_en=?, cerrada_por=?, venta_cruzada=? WHERE id=? AND estado != 'cerrada'",
      [resultado, motivo, ahora(), usuario, resultado === 'ganada' && ventaCruzada ? 1 : 0, id]);
    if (!u.cambios) throw new ErrorHttp(409, 'La cotizacion ya esta cerrada');
    await auditar(tx, usuario, 'cerrar_cotizacion', 'cotizacion', id, { resultado, motivo, venta_cruzada: ventaCruzada ? 1 : 0, descuenta: resultado === 'ganada' ? c.lineas.reduce((n, l) => n + l.cantidad, 0) : 0 });
  });
  return { ok: true };
}

async function seguimiento(db, id, usuario) {
  return require('./seguimiento').enviar(db, id, usuario);
}

async function baja(db, datos) {
  return require('./seguimiento').baja(db, typeof datos === 'string' ? { codigo: datos } : datos);
}

module.exports = { catalogo, filtros, cotizarLineas, lineasDe, crear, estadoPublico, listar, obtener, responder, cerrar, seguimiento, baja };
