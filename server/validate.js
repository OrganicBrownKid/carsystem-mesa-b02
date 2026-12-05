const { ErrorHttp } = require('./util');
const cfg = require('./config');

const TIPOS = ['taller_recurrente', 'taller_credito', 'particular'];
const CANALES = ['web', 'whatsapp', 'telefono', 'presencial', 'otro'];

function texto(v, campo, min, max) {
  if (typeof v !== 'string') throw new ErrorHttp(400, `${campo} es obligatorio`);
  const t = v.trim().replace(/[\u0000-\u001f\u007f]/g, ' ');
  if (t.length < min || t.length > max) throw new ErrorHttp(400, `${campo} debe tener entre ${min} y ${max} caracteres`);
  return t;
}
function entero(v, campo, min, max) {
  const n = typeof v === 'string' && /^-?\d+$/.test(v) ? Number(v) : v;
  if (!Number.isInteger(n) || n < min || n > max) throw new ErrorHttp(400, `${campo} debe ser un entero entre ${min} y ${max}`);
  return n;
}
function numero(v, campo, min, max) {
  const n = typeof v === 'string' ? Number(v) : v;
  if (typeof n !== 'number' || !Number.isFinite(n) || n < min || n > max) throw new ErrorHttp(400, `${campo} debe estar entre ${min} y ${max}`);
  return n;
}
function opcion(v, campo, lista) {
  if (!lista.includes(v)) throw new ErrorHttp(400, `${campo} invalido`);
  return v;
}
function email(v) {
  const t = texto(v, 'email', 5, 120);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t)) throw new ErrorHttp(400, 'email invalido');
  return t.toLowerCase();
}

// Lineas del carrito: solo ids y cantidades (el cliente nunca envia precios). Une repetidas; maximo 20 referencias.
function items(lista) {
  if (!Array.isArray(lista) || lista.length < 1 || lista.length > 20) throw new ErrorHttp(400, 'items debe tener entre 1 y 20 referencias');
  const m = new Map();
  for (const x of lista) {
    if (!x || typeof x !== 'object' || Array.isArray(x)) throw new ErrorHttp(400, 'item invalido');
    const id = entero(x.referencia_id, 'referencia_id', 1, 1e9); const c = entero(x.cantidad, 'cantidad', 1, 1000);
    m.set(id, Math.min(1000, (m.get(id) || 0) + c));
  }
  return [...m].map(([referencia_id, cantidad]) => ({ referencia_id, cantidad }));
}

// Solo preguntas en palabras: sin codigos (de cotizacion, de catalogo o de programacion), enlaces ni marcado.
const CODIGOS = /[<>{}`\\$]|https?:|www\.|:\/\/|\b[A-Za-z]{2,4}-(?=[A-Za-z0-9]*\d)[A-Za-z0-9]{2,}\b|\b(select|insert|drop|union|script|javascript)\b/i;
function pregunta(v, campo, max) {
  const t = texto(v, campo, 1, max);
  if (CODIGOS.test(t)) throw new ErrorHttp(400, 'Escriba solo su pregunta con palabras, sin códigos, enlaces ni símbolos especiales');
  return t;
}

function solicitud(b = {}) {
  if (b.acepta_ley1581 !== true) throw new ErrorHttp(400, 'Debe aceptar el tratamiento de datos (Ley 1581)');
  const campana = b.campana == null || b.campana === '' ? null : texto(b.campana, 'campana', 3, 30);
  if (campana && !/^[A-Za-z0-9_-]+$/.test(campana)) throw new ErrorHttp(400, 'campana invalida');
  return {
    nombre: texto(b.nombre, 'nombre', 2, 80),
    email: email(b.email),
    tipo_cliente: opcion(b.tipo_cliente, 'tipo_cliente', TIPOS),
    canal: opcion(b.canal, 'canal', CANALES),
    campana: campana && campana.toUpperCase(),
    ...(b.items === undefined
      ? { referencia_id: entero(b.referencia_id, 'referencia_id', 1, 1e9), cantidad: entero(b.cantidad, 'cantidad', 1, 1000) }
      : (() => { const xs = items(b.items); return { items: xs, referencia_id: xs[0].referencia_id, cantidad: xs[0].cantidad }; })()),
    notas: b.notas == null || b.notas === '' ? null : texto(b.notas, 'notas', 1, 500),
    acepta_seguimiento: b.acepta_seguimiento === true ? 1 : 0,
  };
}
const motivoCierre = (v) => opcion(v, 'motivo', cfg.motivosCierre);

module.exports = { solicitud, items, pregunta, texto, entero, numero, opcion, motivoCierre, TIPOS, CANALES };
