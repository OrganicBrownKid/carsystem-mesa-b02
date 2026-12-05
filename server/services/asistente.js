// Asistente del carrito: ayuda a encontrar repuestos del catalogo. Nunca fija precios ni promete descuentos.
// Modo mock (por defecto): busqueda por palabras en el catalogo. Modo gemini: ai.asistenteCatalogo, con respaldo mock.
const ai = require('../ai');
const v = require('../validate');

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const VACIAS = new Set(['para', 'como', 'tiene', 'tienen', 'necesito', 'busco', 'quiero', 'cual', 'cuales', 'sirve', 'sirven', 'este', 'esta', 'esto', 'unos', 'unas', 'con', 'una', 'del', 'los', 'las', 'que', 'por', 'hay', 'favor', 'hola', 'repuesto', 'repuestos', 'carro', 'moto']);
const PRECIO = /precio|cuesta|cu[aá]nto|valor|descuento|rebaja|barat|oferta|regal|gratis/i;
const GENERICA = 'Con gusto le ayudo a encontrar repuestos del catálogo. Cuénteme la marca, la línea y el año de su vehículo y qué repuesto necesita. Los precios los ve en «Ver cotización».';
const SEGURA = 'Solo puedo ayudarle a buscar repuestos del catálogo y resolver dudas de compatibilidad. Los precios y descuentos los define el sistema al cotizar; un asesor puede confirmarle lo demás.';

function candidatos(refs, texto) {
  const t = norm(texto);
  const palabras = [...new Set(t.split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !VACIAS.has(w)))].slice(0, 12);
  if (!palabras.length) return [];
  return refs.map((r) => {
    const h = norm(`${r.nombre} ${r.marca} ${r.linea} ${r.anio} ${r.codigo} ${r.descripcion || ''}`);
    return { r, n: palabras.filter((w) => h.includes(w)).length };
  }).filter((x) => x.n > 0).sort((a, b) => b.n - a.n || a.r.nombre.localeCompare(b.r.nombre)).slice(0, 6).map((x) => x.r);
}

const vista = (r) => ({ id: r.id, nombre: r.nombre, marca: r.marca, linea: r.linea, anio: r.anio, disponible: r.existencias > 0 });

async function responder(db, entrada = {}) {
  const mensaje = v.texto(entrada.mensaje, 'mensaje', 1, 500);
  const refs = await db.all('SELECT id, codigo, marca, linea, anio, nombre, descripcion, existencias FROM referencias ORDER BY id LIMIT 1000');
  const manipulacion = ai.hayManipulacion(mensaje);
  const cand = candidatos(refs, mensaje);
  const conPrecio = PRECIO.test(mensaje);
  let texto = null; let ids = null; let fuente = 'mock';
  if (manipulacion) { texto = SEGURA; fuente = 'bloqueado'; ids = cand.slice(0, 3).map((r) => r.id); }
  else {
    const g = await ai.asistenteCatalogo({ pregunta: mensaje, candidatos: cand.map((r) => ({ ...vista(r), descripcion: r.descripcion })) });
    if (g) { texto = g.texto; ids = g.ids; fuente = 'gemini'; }
  }
  if (texto == null) {
    ids = cand.slice(0, 4).map((r) => r.id);
    texto = cand.length
      ? `Encontré ${ids.length === 1 ? 'esta referencia' : `${ids.length} referencias`} que pueden servirle: ${cand.slice(0, 4).map((r) => `${r.nombre} (${r.marca} ${r.linea} ${r.anio})`).join('; ')}. Puede agregarla a su cotización con un clic.`
      : GENERICA;
  }
  if (conPrecio && fuente !== 'bloqueado') texto = `${texto} Los precios no los doy yo: los ve calculados al abrir «Ver cotización».`;
  if (!ai.respuestaSegura(texto)) texto = GENERICA; // red de seguridad final: nada de cifras ni promesas
  const por = new Map(refs.map((r) => [r.id, r]));
  const carrito = new Set((Array.isArray(entrada.carrito) ? entrada.carrito : []).map(Number));
  const sugerencias = [...new Set(ids || [])].filter((id) => por.has(id) && !carrito.has(id)).map((id) => vista(por.get(id)));
  return { respuesta: texto, sugerencias, fuente };
}

module.exports = { responder, candidatos };
