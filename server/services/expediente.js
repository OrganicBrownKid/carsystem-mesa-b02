// Carga del expediente real (data/expediente/*.csv) y lineas base historicas.
// Los CSV traen BOM UTF-8, comillas (con "" y saltos de linea) y tildes: este lector los tolera.
const fs = require('node:fs');
const path = require('node:path');
const { mediana, ahora } = require('../util');
const { norm } = require('./cargaCsv');

const DIR = path.join(__dirname, '..', '..', 'data', 'expediente');

// CSV con comillas RFC 4180. Devuelve filas con las cabeceras normalizadas (sin tildes, minusculas, _).
function leer(nombre, dir = DIR) {
  const txt = fs.readFileSync(path.join(dir, `${nombre}.csv`), 'utf8').replace(/^﻿/, '');
  const filas = []; let fila = []; let cur = ''; let q = false;
  for (let i = 0; i < txt.length; i++) {
    const c = txt[i];
    if (q) {
      if (c === '"') { if (txt[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') { fila.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && txt[i + 1] === '\n') i++; fila.push(cur); cur = ''; if (fila.some((x) => x.trim())) filas.push(fila); fila = []; }
    else cur += c;
  }
  if (cur || fila.length) { fila.push(cur); if (fila.some((x) => x.trim())) filas.push(fila); }
  const cab = filas[0].map(norm);
  return filas.slice(1).map((f) => Object.fromEntries(cab.map((k, i) => [k, (f[i] ?? '').trim()])));
}
const texto = (x) => (x === undefined || x === '' ? null : x);
const num = (x) => { const n = Number(String(x ?? '').replace(',', '.')); return x === '' || x == null || !Number.isFinite(n) ? null : n; };
const ent = (x) => { const n = num(x); return n == null ? null : Math.round(n); };
const MARCAS = ['Chevrolet', 'Renault', 'Mazda', 'Kia', 'Toyota', 'Nissan', 'Hyundai', 'Suzuki', 'Ford', 'Volkswagen'];

// «Mazda 3 (2014–2019); Mazda 2 (2015–2020); CX-30 (2020–2022)» -> [{marca, linea, anio_desde, anio_hasta}].
// Cada segmento separado por «;» hereda la marca del anterior; las notas tras « · » y los parentesis sin anios se descartan.
function parseCompatibilidad(s) {
  const out = []; let marca = null;
  for (let seg of String(s || '').split(';')) {
    seg = seg.split('·')[0];
    const a = seg.match(/\((\d{4})\s*[–-]\s*(\d{4})\)/);
    const desde = a ? Number(a[1]) : null; const hasta = a ? Number(a[2]) : null;
    seg = seg.replace(/\([^)]*\)/g, ' ').trim();
    const m = MARCAS.find((x) => seg.toLowerCase().startsWith(x.toLowerCase()));
    if (m) { marca = m; seg = seg.slice(m.length).trim(); }
    if (!marca) continue; // «Varios modelos…»: no hay vehiculo concreto
    const partes = seg.split(/,|\sy\s/).map((x) => x.trim()).filter(Boolean);
    // Si hay una sola linea con numero suelto («Duster 1.6») se deja tal cual.
    for (const p of (partes.length ? partes : [seg || 'Varios'])) out.push({ marca, linea: p.replace(/^motor\s+/i, 'Motor '), anio_desde: desde, anio_hasta: hasta });
  }
  return out;
}

async function vacia(db, tabla) { return !(await db.get(`SELECT 1 x FROM ${tabla} LIMIT 1`)); }

async function cargarReferencias(db, dir) {
  const inv = new Map(leer('inventario', dir).map((r) => [r.sku, r]));
  for (const p of leer('productos', dir)) {
    const i = inv.get(p.sku) || {};
    const compat = parseCompatibilidad(p.compatibilidad);
    const desc = [p.especificacion, p.compatibilidad && `Compatibilidad: ${p.compatibilidad}`].filter(Boolean).join('. ');
    const costo = num(i.costo_promedio_cop);
    const { ultimoId: id } = await db.run(
      'INSERT INTO referencias (codigo,marca,linea,anio,nombre,precio,existencias,punto_reorden,costo,descripcion) VALUES (?,?,?,?,?,?,?,?,?,?)',
      [p.sku, p.marca || 'N/D', compat[0]?.linea || 'Varios modelos', compat[0]?.anio_hasta || 0, p.producto, num(p.precio_cop),
        Math.max(0, ent(i.stock_fisico) || 0), Math.max(0, ent(i.stock_minimo) || 0), costo > 0 ? costo : null, desc || null]);
    for (const [orden, c] of compat.entries()) {
      await db.run('INSERT INTO compatibilidad (referencia_id,orden,marca,linea,anio_desde,anio_hasta) VALUES (?,?,?,?,?,?)', [id, orden, c.marca, c.linea, c.anio_desde, c.anio_hasta]);
    }
    const reg = ent(i.stock_registrado) ?? 0; const fis = ent(i.stock_fisico) ?? 0;
    await db.run(`INSERT INTO inventario_conteo (referencia_id,sku,categoria,ubicacion,stock_registrado,stock_fisico,diferencia,tiempo_reposicion_dias,
      ultima_actualizacion_hoja,fecha_conteo_fisico,unidades_vendidas_jul_sep,referencia_fabricante,garantia_meses,proveedor) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [id, p.sku, texto(i.categoria) || texto(p.categoria), texto(i.ubicacion), reg, fis, fis - reg, ent(i.tiempo_reposicion_dias), texto(i.ultima_actualizacion_hoja),
      texto(i.fecha_conteo_fisico), ent(i.unidades_vendidas_jul_sep), texto(p.referencia_fabricante), ent(p.garantia_meses), texto(p.proveedor)]);
  }
}

// Taller + credito -> taller_credito; Taller de contado -> taller_recurrente; Particular -> particular.
const tipoCliente = (c) => (/particular/i.test(c.segmento) ? 'particular' : /cr[eé]dito/i.test(c.condicion_pago) ? 'taller_credito' : 'taller_recurrente');

async function cargarClientes(db, dir) {
  for (const c of leer('clientes', dir)) {
    const correo = `${c.cliente_id.toLowerCase()}@expediente.invalid`; // el expediente no trae correo; dominio reservado, nunca se envia nada
    const { ultimoId: id } = await db.run('INSERT INTO clientes (nombre,correo,telefono,tipo,creado_en) VALUES (?,?,?,?,?)',
      [c.nombre, correo, texto(c.telefono), tipoCliente(c), c.fecha_registro ? `${c.fecha_registro}T00:00:00.000Z` : ahora()]);
    const autoriza = /^s[ií]$/i.test(c.autoriza_tratamiento_datos);
    if (autoriza) await db.run("INSERT INTO consentimientos (cliente_id,tipo,aceptado,fecha) VALUES (?, 'datos', 1, ?)", [id, c.fecha_registro ? `${c.fecha_registro}T00:00:00.000Z` : ahora()]);
    await db.run(`INSERT INTO clientes_expediente (cliente_codigo,cliente_id,segmento,canal_preferido,ciudad,zona,fecha_registro,contacto,vehiculo_o_especialidad,condicion_pago,autoriza_tratamiento_datos)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`, [c.cliente_id, id, c.segmento, texto(c.canal_preferido), texto(c.ciudad), texto(c.zona), texto(c.fecha_registro), texto(c.contacto),
      texto(c.vehiculo_o_especialidad), texto(c.condicion_pago), texto(c.autoriza_tratamiento_datos)]);
  }
}

async function insertar(db, tabla, filas, cols) {
  const sql = `INSERT INTO ${tabla} (${cols.map((c) => c[0]).join(',')}) VALUES (${cols.map(() => '?').join(',')})`;
  for (const f of filas) await db.run(sql, cols.map(([, origen, tipo]) => { const v = f[origen || '']; return tipo === 'n' ? num(v) : tipo === 'i' ? ent(v) : tipo === 'b' ? (/^s[ií]$/i.test(v) ? 1 : 0) : texto(v); }));
}

async function cargarHistoricos(db, dir) {
  await insertar(db, 'historico_cotizaciones', leer('cotizaciones', dir), [['cotizacion_id', 'cotizacion_id'], ['fecha', 'fecha'], ['cliente_codigo', 'cliente_id'], ['sku', 'sku'],
    ['cantidad', 'cantidad', 'i'], ['canal', 'canal'], ['horas_respuesta', 'horas_respuesta', 'n'], ['estado', 'estado'], ['motivo_perdida', 'motivo_perdida']]);
  await insertar(db, 'historico_ventas', leer('ventas', dir), [['venta_id', 'venta_id'], ['cotizacion_id', 'cotizacion_id'], ['fecha', 'fecha'], ['cliente_codigo', 'cliente_id'],
    ['sku', 'sku'], ['cantidad', 'cantidad', 'i'], ['valor_cop', 'valor_cop', 'n']]);
  await insertar(db, 'historico_interacciones', leer('interacciones', dir), [['interaccion_id', 'interaccion_id'], ['fecha', 'fecha'], ['hora_entrada', 'hora_entrada'], ['canal', 'canal'],
    ['cliente_codigo', 'cliente_id'], ['origen_contacto', 'origen_contacto'], ['campana_id', 'campana_id'], ['asesor_id', 'asesor_id'], ['motivo', 'motivo'], ['cotizacion_id', 'cotizacion_id'],
    ['sku_consultado', 'sku_consultado'], ['minutos_primera_respuesta', 'minutos_primera_respuesta', 'n'], ['minutos_envio_precio', 'minutos_envio_precio', 'n'], ['resultado', 'resultado']]);
  await insertar(db, 'historico_publicaciones', leer('publicaciones', dir), [['post_id', 'post_id'], ['fecha', 'fecha'], ['red', 'red'], ['formato', 'formato'], ['tema', 'tema'], ['texto', 'texto'],
    ['campana_id', 'campana_id'], ['pagada', 'pagada', 'b'], ...['alcance', 'me_gusta', 'comentarios', 'compartidos', 'guardados', 'interacciones', 'clics_enlace', 'mensajes_directos'].map((k) => [k, k, 'i'])]);
  await insertar(db, 'historico_pqr', leer('pqr', dir), [['pqr_id', 'pqr_id'], ['fecha', 'fecha'], ['cliente_codigo', 'cliente_id'], ['venta_id', 'venta_id'], ['cotizacion_id', 'cotizacion_id'], ['sku', 'sku'],
    ['tipo', 'tipo'], ['canal', 'canal'], ['descripcion', 'descripcion'], ['estado', 'estado'], ['dias_resolucion', 'dias_resolucion', 'n'], ['responsable', 'responsable']]);
}

async function cargarCampanas(db, dir) {
  const filas = leer('campanas', dir);
  for (const c of filas) {
    await db.run('INSERT INTO campanas (codigo,nombre,costo,canal) VALUES (?,?,?,?)', [c.campana_id.toUpperCase(), c.nombre, num(c.inversion_cop) || 0, texto(c.canal)]);
  }
  await insertar(db, 'historico_campanas', filas, [['campana_id', 'campana_id'], ['tipo', 'tipo'], ['fecha_inicio', 'fecha_inicio'], ['fecha_fin', 'fecha_fin'], ['objetivo_declarado', 'objetivo_declarado'],
    ['inversion_cop', 'inversion_cop', 'n'], ...['publicaciones', 'alcance', 'interacciones', 'clics', 'mensajes_recibidos_plataforma', 'contactos_registrados', 'cotizaciones_con_origen', 'ventas_con_origen'].map((k) => [k, k, 'i']),
    ['valor_ventas_con_origen_cop', 'valor_ventas_con_origen_cop', 'n'], ['nota_medicion', 'nota_medicion']]);
}

// Carga todo solo en las tablas que esten vacias (idempotente).
async function sembrarExpediente(db, dir = DIR) {
  if (!fs.existsSync(path.join(dir, 'productos.csv'))) return { omitido: true };
  await db.tx(async (t) => {
    if (await vacia(t, 'referencias')) await cargarReferencias(t, dir);
    if (await vacia(t, 'clientes')) await cargarClientes(t, dir);
    if (await vacia(t, 'campanas')) await cargarCampanas(t, dir);
    if (await vacia(t, 'historico_cotizaciones')) await cargarHistoricos(t, dir);
  });
  return { omitido: false };
}

const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);

// Linea base historica (Jul-Sep 2026), separada de los valores actuales del tablero.
async function lineaBase(db) {
  const cots = await db.all('SELECT * FROM historico_cotizaciones');
  if (!cots.length) return null;
  const ints = await db.all('SELECT * FROM historico_interacciones');
  const segs = await db.all('SELECT cliente_codigo, segmento FROM clientes_expediente');
  const segDe = new Map(segs.map((s) => [s.cliente_codigo, s.segmento]));
  const ganada = (c) => /^ganada$/i.test(c.estado);
  const vals = (xs, k) => xs.map((x) => x[k]).filter((v) => v != null);
  const g = cots.filter(ganada).length;
  const porSegmento = [...new Set(cots.map((c) => segDe.get(c.cliente_codigo) || 'Sin segmento'))].sort().map((s) => {
    const xs = cots.filter((c) => (segDe.get(c.cliente_codigo) || 'Sin segmento') === s); const gs = xs.filter(ganada).length;
    return { segmento: s, cotizaciones: xs.length, ganadas: gs, conversion: pct(gs, xs.length) };
  });
  const camps = await db.all('SELECT h.*, c.nombre FROM historico_campanas h LEFT JOIN campanas c ON c.codigo = h.campana_id ORDER BY h.campana_id');
  const porCampana = camps.map((k) => ({ campana: k.campana_id, nombre: k.nombre, inversion: k.inversion_cop, cotizaciones_con_origen: k.cotizaciones_con_origen, ventas_con_origen: k.ventas_con_origen,
    ingresos: k.valor_ventas_con_origen_cop, roas: k.inversion_cop > 0 ? r1(k.valor_ventas_con_origen_cop / k.inversion_cop) : null,
    nota: k.inversion_cop > 0 ? null : 'Sin inversion: el ROAS no aplica' }));
  const inv = await db.get('SELECT COALESCE(SUM(stock_registrado),0) registrado, COALESCE(SUM(stock_fisico),0) fisico FROM inventario_conteo');
  const sumaOrigen = (k) => camps.reduce((x, c) => x + (c[k] || 0), 0);
  const conCampana = ints.filter((i) => i.campana_id).length;
  return {
    periodo: 'Jul-Sep 2026 (expediente del caso)',
    cotizaciones: { total: cots.length, ganadas: g, perdidas: cots.length - g, tasa_cierre: pct(g, cots.length), con_canal: pct(cots.filter((c) => c.canal).length, cots.length), mediana_horas_respuesta: r1(mediana(vals(cots, 'horas_respuesta'))) },
    interacciones: { total: ints.length, mediana_minutos_primera_respuesta: r1(mediana(vals(ints, 'minutos_primera_respuesta'))), mediana_minutos_envio_precio: r1(mediana(vals(ints, 'minutos_envio_precio'))),
      con_campana: conCampana, pct_con_campana: pct(conCampana, ints.length) },
    conversion_por_segmento: porSegmento,
    por_campana: porCampana,
    origen: { cotizaciones_con_origen: sumaOrigen('cotizaciones_con_origen'), ventas_con_origen: sumaOrigen('ventas_con_origen'), pct_cotizaciones_con_origen: pct(sumaOrigen('cotizaciones_con_origen'), cots.length),
      ventas_totales: (await db.get('SELECT COUNT(*) n FROM historico_ventas')).n },
    inventario: { stock_registrado: inv.registrado, stock_fisico: inv.fisico, diferencia: inv.fisico - inv.registrado },
  };
}

module.exports = { leer, parseCompatibilidad, sembrarExpediente, lineaBase, tipoCliente };
