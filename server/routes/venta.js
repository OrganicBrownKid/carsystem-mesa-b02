// Flujo de venta: pagina publica de aceptacion (enlace firmado) y gestion del asesor (pago, despacho, buzon, medios de pago).
const crypto = require('node:crypto');
const express = require('express');
const cfg = require('../config');
const v = require('../validate');
const venta = require('../services/venta');
const buzon = require('../services/buzon');
const { ErrorHttp, codigoAleatorio } = require('../util');
const { limitar, asesor, gerencia, id } = require('./_comun');

const opcional = (x, campo, max) => (x == null || x === '' ? null : v.texto(x, campo, 1, max));
// Texto de una respuesta de correo: conserva los saltos de línea (de ellos depende quitar el texto citado con «>» y «… escribió:»).
const textoCorreo = (x) => {
  if (typeof x !== 'string' || !x.trim() || x.length > 2000) throw new ErrorHttp(400, 'texto debe tener entre 1 y 2000 caracteres');
  return x.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').trim();
};
const codigo = (x) => { const c = v.texto(x, 'codigo', 3, 20).toUpperCase(); if (!/^[A-Z]{2,4}-[A-Z0-9]{3,12}$/.test(c)) throw new ErrorHttp(400, 'codigo invalido'); return c; };
function token(t) {
  const d = venta.leerToken(t);
  if (!d) throw new ErrorHttp(400, 'El enlace no es válido. Ábralo de nuevo desde el correo de su cotización.');
  return d;
}
// GET del cron de Vercel: Authorization: Bearer <CRON_SECRET>. Sin secreto (o con uno corto) el endpoint no existe.
function cron(req, _res, next) {
  const s = process.env.CRON_SECRET || '';
  if (s.length < 24) return next(new ErrorHttp(404, 'Ruta no encontrada'));
  const dado = crypto.createHash('sha256').update(String(req.headers.authorization || '')).digest();
  if (!crypto.timingSafeEqual(dado, crypto.createHash('sha256').update(`Bearer ${s}`).digest())) return next(new ErrorHttp(401, 'No autorizado'));
  next();
}
function metodos(body) {
  const lista = Array.isArray(body) ? body : body && body.metodos;
  if (!Array.isArray(lista) || lista.length > 10) throw new ErrorHttp(400, 'Envíe una lista de hasta 10 medios de pago');
  return lista.map((m) => {
    if (!m || typeof m !== 'object' || Array.isArray(m)) throw new ErrorHttp(400, 'medio de pago invalido');
    return { nombre: v.texto(m.nombre, 'nombre', 2, 60), detalle: v.texto(m.detalle, 'detalle', 2, 300), activo: m.activo !== false && m.activo !== 0 };
  });
}

module.exports = (db) => {
  const r = express.Router();
  buzon.programar(db); // servidor local de larga duracion: revisa el correo cada BUZON_MINUTOS (5 por defecto)

  // ---------- Publico (enlace del correo) ----------
  // El GET solo muestra el resumen: NUNCA acepta (los antivirus de correo abren los enlaces).
  r.get('/venta/token/:token', limitar(60, 10 * 60e3, (req) => `${req.ip}|venta-token`), async (req, res) => {
    res.json(await venta.resumenToken(db, token(req.params.token)));
  });
  r.post('/venta/aceptar', limitar(20, 10 * 60e3), async (req, res) => {
    const d = token(req.body.token);
    if (d.vencido) {
      const previa = await venta.resumenToken(db, d); // 410 si no habia venta; si ya estaba aceptada responde igual que antes
      return res.json({ codigo: previa.codigo, estado: previa.venta_estado, metodos: previa.metodos, mensaje: 'Su cotización ya estaba aceptada.' });
    }
    const a = await venta.aceptar(db, d.id, 'enlace', `Botón de la página de aceptación, IP ${String(req.ip || '').slice(0, 45)}`);
    res.json({
      codigo: a.codigo, estado: a.estado, metodos: a.metodos,
      mensaje: a.ya ? 'Su cotización ya estaba aceptada. Quedamos atentos a su pago.' : 'Recibimos su aceptación y le enviamos los datos de pago a su correo. Quedamos atentos a su pago.',
    });
  });
  r.get('/venta/estado/:codigo', limitar(60, 10 * 60e3, (req) => `${req.ip}|venta-estado`), async (req, res) => {
    res.json(await venta.estadoPublico(db, codigo(req.params.codigo)));
  });

  // ---------- Equipo ----------
  r.get('/ventas', asesor, async (req, res) => {
    const e = req.query.estado == null || req.query.estado === '' ? 'todas' : v.opcion(req.query.estado, 'estado', [...venta.ESTADOS, 'todas']);
    res.json(await venta.listar(db, e));
  });
  r.get('/ventas/revisar-buzon', cron, async (_req, res) => res.json(await buzon.revisar(db)));
  r.post('/ventas/revisar-buzon', asesor, async (_req, res) => {
    try { res.json(await buzon.revisar(db)); } catch (e) { console.error('[buzon]', e.message); throw new ErrorHttp(502, 'No se pudo leer el correo de Gmail. Revise IMAP y la contraseña de aplicación.'); }
  });
  r.post('/ventas/simular-respuesta', asesor, async (req, res) => {
    if (cfg.mail.mode !== 'log') throw new ErrorHttp(404, 'Ruta no encontrada'); // solo para demo y pruebas
    const cod = codigo(req.body.codigo);
    const c = await db.get('SELECT email FROM cotizaciones WHERE codigo = ?', [cod]);
    if (!c) throw new ErrorHttp(404, 'Cotización no encontrada');
    const de = req.body.de == null || req.body.de === '' ? c.email : v.texto(req.body.de, 'de', 5, 120);
    res.json(await buzon.procesarMensaje(db, {
      messageId: `<simulado-${codigoAleatorio('M', 12)}@carsystem.local>`, de, asunto: `Re: Tu cotizacion ${cod} - Carsystem`,
      texto: textoCorreo(req.body.texto), fecha: new Date().toISOString(),
    }));
  });
  r.get('/ventas/metodos-pago', asesor, async (_req, res) => res.json({ modo: cfg.mail.mode, metodos: await venta.metodosTodos(db) }));
  r.put('/ventas/metodos-pago', gerencia, async (req, res) => {
    res.json({ modo: cfg.mail.mode, metodos: await venta.guardarMetodos(db, metodos(req.body), req.sesion.usuario) });
  });
  r.post('/ventas/:cotizacionId/aceptar', asesor, async (req, res) => {
    const nota = v.texto(req.body.nota, 'nota', 3, 500);
    const a = await venta.aceptar(db, id(req, 'cotizacionId'), 'asesor', `Registrada por ${req.sesion.usuario}: ${nota}`, req.sesion.usuario);
    res.json({ codigo: a.codigo, estado: a.estado, ya: a.ya, venta_id: a.venta_id, metodos: a.metodos });
  });
  r.post('/ventas/:id/pago', asesor, async (req, res) => {
    res.json(await venta.confirmarPago(db, id(req), req.sesion.usuario, {
      metodo: v.texto(req.body.metodo, 'metodo', 2, 80), referencia: opcional(req.body.referencia, 'referencia', 120), nota: opcional(req.body.nota, 'nota', 500),
    }));
  });
  r.post('/ventas/:id/despacho', asesor, async (req, res) => {
    res.json(await venta.despachar(db, id(req), req.sesion.usuario, { transportadora: v.texto(req.body.transportadora, 'transportadora', 2, 80), guia: v.texto(req.body.guia, 'guia', 2, 60) }));
  });
  return r;
};
