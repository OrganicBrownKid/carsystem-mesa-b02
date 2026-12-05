const cfg = require('../config');
const { mediana, ahora } = require('../util');
const seg = require('./seguimiento');
const campanas = require('./campanas');
const expediente = require('./expediente');

const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
const redondo = (x) => (x == null ? null : Math.round(x * 10) / 10);
const minutos = (c) => (c.respondida_en ? Math.round(((new Date(c.respondida_en) - new Date(c.creada_en)) / 60000) * 10) / 10 : null);

async function calcular(db) {
  const cs = await db.all('SELECT * FROM cotizaciones');
  const segs = await db.all('SELECT cotizacion_id, version FROM seguimientos ORDER BY id');
  const I = cfg.indicadores;
  const meta = async (id, defecto) => { const v = await seg.config(db, `meta_${id}`, null); return v === null || v === '' ? defecto : Number(v); };

  const med = redondo(mediana(cs.map(minutos).filter((x) => x != null)));
  const ganadas = cs.filter((c) => c.cierre_resultado === 'ganada');
  const cerradas = cs.filter((c) => c.estado === 'cerrada');
  const auto = pct(cs.filter((c) => c.respuesta_auto).length, cs.length);
  const cierre = pct(ganadas.length, cerradas.length);
  const canal = pct(cs.filter((c) => c.canal).length, cs.length);
  const conSeg = new Set(segs.map((s) => s.cotizacion_id));
  const recuperadas = ganadas.filter((c) => conSeg.has(c.id)).length;
  const cruzada = pct(ganadas.filter((c) => c.venta_cruzada).length, ganadas.length);

  const porSegmento = ['taller_recurrente', 'taller_credito', 'particular'].map((s) => {
    const xs = cs.filter((c) => c.tipo_cliente === s);
    const g = xs.filter((c) => c.cierre_resultado === 'ganada').length; const cer = xs.filter((c) => c.estado === 'cerrada').length;
    return { segmento: s, cotizaciones: xs.length, cerradas: cer, ganadas: g, conversion: pct(g, cer) };
  });
  const porCampana = (await campanas.resumen(db)).map((k) => ({ campana: k.codigo, nombre: k.nombre, canal: k.canal, costo: k.inversion,
    cotizaciones: k.cotizaciones, ventas: k.ventas, ingresos: k.ingresos, roas: k.roas, umbral_roas: k.umbral_roas, bajo_umbral: k.bajo_umbral,
    costo_por_venta: k.costo_por_venta, costo_max_venta: k.costo_max_venta, escenario_menos_20: k.escenario_menos_20 }));
  const porVersion = ['A', 'B'].map((v) => {
    const ids = new Set(segs.filter((s) => s.version === v).map((s) => s.cotizacion_id));
    const g = cs.filter((c) => ids.has(c.id) && c.cierre_resultado === 'ganada').length;
    return { version: v, enviados: ids.size, ganadas: g, conversion: pct(g, ids.size) };
  });
  const [a, b] = porVersion;
  const ganadora = a.conversion != null && b.conversion != null && a.conversion !== b.conversion ? (a.conversion > b.conversion ? 'A' : 'B') : null;
  const segConv = pct(porSegmento.reduce((x, s) => x + s.ganadas, 0), porSegmento.reduce((x, s) => x + s.cerradas, 0));
  const conIngresos = porCampana.filter((k) => k.costo > 0);
  const roasGlobal = conIngresos.length ? redondo(conIngresos.reduce((x, k) => x + k.ingresos, 0) / conIngresos.reduce((x, k) => x + k.costo, 0)) : null;
  const umbralRoas = Number(await seg.config(db, 'umbral_roas', 2));

  const ind = (id, nombre, valor, unidad, base, metaV, sentido, nota) => {
    const cumple = valor == null || metaV == null ? null : (sentido === 'menor' ? valor <= metaV : valor >= metaV);
    return { id, nombre, valor, unidad, linea_base: base, meta: metaV, cumple, estado: valor == null ? 'sin_datos' : cumple == null ? 'sin_meta' : cumple ? 'en_meta' : 'bajo_meta', nota };
  };
  const indicadores = [
    ind('tiempo_respuesta', 'Tiempo de respuesta (mediana)', med, 'min', I.tiempoBaseMin, await meta('tiempo_respuesta', I.tiempoMetaMin), 'menor', 'Mediana de minutos entre la solicitud y la primera respuesta'),
    ind('respuestas_auto', 'Respuestas automaticas', auto, '%', I.autoBase, await meta('respuestas_auto', I.autoMeta), 'mayor', 'Respondidas por la API sin intervencion humana'),
    ind('tasa_cierre', 'Tasa de cierre', cierre, '%', I.cierreBase, await meta('tasa_cierre', I.cierreMeta), 'mayor', 'Ganadas / cerradas (base historica: 44 de 96)'),
    ind('cotizaciones_canal', 'Cotizaciones con canal', canal, '%', null, await meta('cotizaciones_canal', I.canalMeta), 'mayor', 'El canal es obligatorio en la solicitud'),
    ind('recuperadas', 'Recuperadas tras recordatorio', recuperadas, 'cotizaciones', null, await meta('recuperadas', null), 'mayor', 'Ganadas que recibieron al menos un recordatorio'),
    ind('venta_cruzada', 'Venta cruzada', cruzada, '%', null, await meta('venta_cruzada', null), 'mayor', 'Ganadas con venta de otra referencia al mismo cliente (se marca al cerrar)'),
    ind('conversion_segmento', 'Conversion por segmento', segConv, '%', null, await meta('conversion_segmento', null), 'mayor', 'Conversion general; el detalle esta en por_segmento'),
    ind('roas', 'ROAS por campana', roasGlobal, 'x', null, await meta('roas', umbralRoas), 'mayor', 'Ingresos de ventas ganadas / inversion; el detalle esta en por_campana'),
    ind('conversion_ab', 'Conversion por version A/B', ganadora ? porVersion.find((x) => x.version === ganadora).conversion : null, '%', null, null, 'mayor', ganadora ? `Gana la version ${ganadora}` : 'Aun sin version ganadora'),
  ];
  const refs = await db.all('SELECT codigo,nombre,marca,linea,anio,existencias,punto_reorden FROM referencias');
  return {
    generado_en: ahora(),
    totales: { cotizaciones: cs.length, pendientes: cs.filter((c) => c.estado === 'pendiente_asesor').length, cerradas: cerradas.length },
    linea_base_historica: await expediente.lineaBase(db),
    indicadores, por_segmento: porSegmento, por_campana: porCampana, ab: { versiones: porVersion, ganadora },
    inventario: { unidades_sistema: refs.reduce((x, r) => x + r.existencias, 0), referencias: refs.length, bajo_reorden: refs.filter((r) => r.existencias <= r.punto_reorden) },
  };
}
module.exports = { calcular, minutos };
