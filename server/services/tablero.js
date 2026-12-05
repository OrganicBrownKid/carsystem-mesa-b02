const cfg = require('../config');
const { mediana, ahora } = require('../util');

const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
const redondo = (x) => (x == null ? null : Math.round(x * 10) / 10);

async function calcular(db) {
  const cs = await db.all('SELECT * FROM cotizaciones');
  const seg = await db.all('SELECT cotizacion_id, version FROM seguimientos');
  const camp = await db.all('SELECT * FROM campanas');
  const I = cfg.indicadores;

  const tiempos = cs.filter((c) => c.respondida_en).map((c) => (new Date(c.respondida_en) - new Date(c.creada_en)) / 60000);
  const med = redondo(mediana(tiempos));
  const ganadas = cs.filter((c) => c.cierre_resultado === 'ganada');
  const cerradas = cs.filter((c) => c.estado === 'cerrada');
  const auto = pct(cs.filter((c) => c.respuesta_auto).length, cs.length);
  const cierre = pct(ganadas.length, cerradas.length);
  const canal = pct(cs.filter((c) => c.canal).length, cs.length);
  const conSeg = new Set(seg.map((s) => s.cotizacion_id));
  const recuperadas = ganadas.filter((c) => conSeg.has(c.id)).length;

  const ind = (id, nombre, valor, unidad, base, meta, cumple, nota) => ({ id, nombre, valor, unidad, linea_base: base, meta, cumple, nota: nota || null });
  const indicadores = [
    ind('tiempo_respuesta', 'Tiempo de respuesta (mediana)', med, 'min', I.tiempoBaseMin, I.tiempoMetaMin, med == null ? null : med <= I.tiempoMetaMin, 'Mediana de minutos entre la solicitud y la primera respuesta'),
    ind('respuestas_auto', 'Respuestas automaticas', auto, '%', I.autoBase, I.autoMeta, auto == null ? null : auto >= I.autoMeta, 'Cotizaciones respondidas por la API sin intervencion humana'),
    ind('tasa_cierre', 'Tasa de cierre', cierre, '%', I.cierreBase, I.cierreMeta, cierre == null ? null : cierre >= I.cierreMeta, 'Ganadas / cerradas (la linea base historica es 44 de 96)'),
    ind('cotizaciones_canal', 'Cotizaciones con canal', canal, '%', null, I.canalMeta, canal == null ? null : canal >= I.canalMeta, 'El canal es obligatorio en la solicitud'),
    ind('recuperadas', 'Recuperadas tras recordatorio', recuperadas, 'cotizaciones', null, null, null, 'Ganadas que recibieron al menos un seguimiento'),
    ind('venta_cruzada', 'Venta cruzada', null, '%', null, null, null, 'Sin registro aun: a cargo de E-Commerce'),
  ];

  const porSegmento = ['taller_recurrente', 'taller_credito', 'particular'].map((s) => {
    const xs = cs.filter((c) => c.tipo_cliente === s);
    const g = xs.filter((c) => c.cierre_resultado === 'ganada').length;
    const cer = xs.filter((c) => c.estado === 'cerrada').length;
    return { segmento: s, cotizaciones: xs.length, cerradas: cer, ganadas: g, conversion: pct(g, cer) };
  });
  const codigos = new Set([...camp.map((c) => c.codigo), ...cs.map((c) => c.campana).filter(Boolean)]);
  const porCampana = [...codigos].map((cod) => {
    const k = camp.find((c) => c.codigo === cod);
    const xs = cs.filter((c) => c.campana === cod);
    const ingresos = xs.filter((c) => c.cierre_resultado === 'ganada').reduce((a, c) => a + c.total, 0);
    const costo = k ? k.costo : 0;
    return { campana: cod, nombre: k ? k.nombre : null, costo, cotizaciones: xs.length, ventas: xs.filter((c) => c.cierre_resultado === 'ganada').length,
      ingresos, roas: costo > 0 ? redondo(ingresos / costo) : null };
  });
  const porVersion = ['A', 'B'].map((v) => {
    const ids = new Set(seg.filter((s) => s.version === v).map((s) => s.cotizacion_id));
    const g = cs.filter((c) => ids.has(c.id) && c.cierre_resultado === 'ganada').length;
    return { version: v, enviados: ids.size, ganadas: g, conversion: pct(g, ids.size) };
  });
  const ganadora = porVersion[0].conversion != null && porVersion[1].conversion != null && porVersion[0].conversion !== porVersion[1].conversion
    ? (porVersion[0].conversion > porVersion[1].conversion ? 'A' : 'B') : null;

  const refs = await db.all('SELECT codigo,nombre,marca,linea,anio,existencias,punto_reorden FROM referencias');
  return {
    generado_en: ahora(),
    totales: { cotizaciones: cs.length, pendientes: cs.filter((c) => c.estado === 'pendiente_asesor').length, cerradas: cerradas.length },
    indicadores, por_segmento: porSegmento, por_campana: porCampana, ab: { versiones: porVersion, ganadora },
    inventario: { unidades_sistema: refs.reduce((a, r) => a + r.existencias, 0), referencias: refs.length, bajo_reorden: refs.filter((r) => r.existencias <= r.punto_reorden) },
  };
}
module.exports = { calcular };
