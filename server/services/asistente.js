// Asistente del carrito: ayuda a encontrar repuestos del catalogo. Nunca fija precios, plazos ni descuentos.
// Frugal con la cuota gratuita de Gemini: primero reglas locales (catalogo/asesor); Gemini solo para dudas que el catalogo no resuelve,
// con tope diario global. Si Gemini falla (429/5xx/timeout) o responde algo no seguro, se usa la respuesta local y se ofrece al asesor.
// Solo se aceptan preguntas en palabras (validate.pregunta): sin codigos, enlaces ni archivos.
const ai = require('../ai');
const v = require('../validate');

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const VACIAS = new Set(['para', 'como', 'tiene', 'tienen', 'necesito', 'busco', 'quiero', 'cual', 'cuales', 'sirve', 'sirven', 'este', 'esta', 'esto', 'unos', 'unas', 'con', 'una', 'del', 'los', 'las', 'que', 'por', 'hay', 'favor', 'hola', 'repuesto', 'repuestos', 'carro', 'moto']);
const PRECIO = /precio|cuesta|cu[aá]nto|valor|descuento|rebaja|barat|oferta|regal|gratis/i;
const PIDE_ASESOR = /asesor|humano|persona real|encargado|vendedor|hablar con alguien|llamen|ll[aá]meme/;
const RECLAMO = /reclam|garantia|queja|devoluc|devolver|danad|defectuos|equivocad|no (ha )?llego|cobro|pqr|demanda/;
const NEGOCIA = /descuento|rebaja|negoci|mas barato|precio especial|por mayor|al por mayor|credito/;
const DUDA = /sirve|compatible|funciona|diferencia|mejor|original|se puede|puedo usar|equivale/; // dudas que el catalogo solo no resuelve
const GENERICA = 'Con gusto le ayudo a encontrar repuestos del catálogo. Cuénteme la marca, la línea y el año de su vehículo y qué repuesto necesita. Los precios los ve en «Ver cotización».';
const SEGURA = 'Solo puedo ayudarle a buscar repuestos del catálogo y resolver dudas de compatibilidad. Los precios y descuentos los define el sistema al cotizar; un asesor puede confirmarle lo demás.';
const ASESOR_TXT = 'Para esto lo mejor es que lo atienda un asesor.';

// Tope diario global de llamadas a Gemini (cuota gratuita). Por instancia; ASISTENTE_TOPE_DIARIO lo ajusta.
const TOPE = Number(process.env.ASISTENTE_TOPE_DIARIO) || 300;
const uso = { dia: '', n: 0 };
function cupo() {
  const hoy = new Date().toISOString().slice(0, 10);
  if (uso.dia !== hoy) { uso.dia = hoy; uso.n = 0; }
  if (uso.n >= TOPE) return false;
  uso.n += 1; return true;
}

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

// Historial reciente (hasta 6 turnos), solo texto plano ya validado como pregunta/respuesta corta.
function historial(h) {
  if (!Array.isArray(h)) return [];
  return h.slice(-6).filter((x) => x && (x.rol === 'usuario' || x.rol === 'asistente') && typeof x.texto === 'string')
    .map((x) => ({ rol: x.rol, texto: x.texto.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 300) })).filter((x) => x.texto);
}

async function responder(db, entrada = {}) {
  const mensaje = v.pregunta(entrada.mensaje, 'mensaje', 300);
  const hist = historial(entrada.historial);
  const refs = await db.all('SELECT id, codigo, marca, linea, anio, nombre, descripcion, existencias FROM referencias ORDER BY id LIMIT 1000');
  const n = norm(mensaje);
  const cand = candidatos(refs, mensaje);
  const manipulacion = ai.hayManipulacion(mensaje);
  let texto = null; let ids = null; let fuente = 'mock'; let asesor = false;

  if (manipulacion) { texto = SEGURA; fuente = 'bloqueado'; ids = cand.slice(0, 3).map((r) => r.id); }
  else if (PIDE_ASESOR.test(n) || RECLAMO.test(n) || NEGOCIA.test(n)) { texto = ASESOR_TXT; fuente = 'reglas'; asesor = true; ids = []; }
  else {
    const local = cand.length > 0 && !DUDA.test(n); // el catalogo lo resuelve: no se gasta cuota
    if (!local) {
      const g = cupo() ? await ai.asistenteCatalogo({ pregunta: mensaje, candidatos: cand.map((r) => ({ ...vista(r), descripcion: r.descripcion })), historial: hist }) : null;
      if (g) { texto = g.texto; ids = g.ids; asesor = g.necesita_asesor; fuente = 'gemini'; }
      else if (ai.cfgIA().mode === 'gemini') asesor = true; // Gemini no respondio: modo respaldo + ofrecer asesor
    }
  }
  if (texto == null) {
    ids = cand.slice(0, 4).map((r) => r.id);
    texto = cand.length
      ? `Encontré ${ids.length === 1 ? 'esta referencia' : `${ids.length} referencias`} que pueden servirle: ${cand.slice(0, 4).map((r) => `${r.nombre} (${r.marca} ${r.linea} ${r.anio})`).join('; ')}. Puede agregarla a su cotización con un clic.`
      : GENERICA;
    if (!cand.length) asesor = true; // la referencia no esta en el catalogo
    if (cand.length && cand.every((r) => r.existencias <= 0)) asesor = true; // todas sin existencias
  }
  if (!cand.length) asesor = true; // referencia fuera del catalogo: siempre se ofrece al asesor
  if (PRECIO.test(mensaje) && fuente !== 'bloqueado') texto = `${texto} Los precios no los doy yo: los ve calculados al abrir «Ver cotización».`;
  if (!ai.respuestaSegura(texto)) { texto = GENERICA; asesor = true; } // red de seguridad final: nada de cifras, plazos ni promesas
  const por = new Map(refs.map((r) => [r.id, r]));
  const carrito = new Set((Array.isArray(entrada.carrito) ? entrada.carrito : []).map(Number));
  const sugerencias = [...new Set(ids || [])].filter((id) => por.has(id) && !carrito.has(id)).map((id) => vista(por.get(id)));
  return { respuesta: texto, sugerencias, necesita_asesor: asesor, fuente };
}

module.exports = { responder, candidatos, historial };
