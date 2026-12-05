// Seguimiento automatico sin temporizadores (Vercel no los tiene): un disparador externo
// (Vercel Cron diario + un cron gratuito cada minuto, o gerencia con el boton) llama a este endpoint,
// que envia los recordatorios vencidos (plazo_seguimiento_min) con las mismas reglas del envio manual:
// autorizacion, sin baja y maximo 2 mensajes por cotizacion.
const crypto = require('node:crypto');
const express = require('express');
const cfg = require('../config');
const seg = require('../services/seguimiento');
const { ErrorHttp } = require('../util');
const { limitar, gerencia } = require('./_comun');

const igual = (a, b) => {
  const x = crypto.createHash('sha256').update(String(a)).digest(); const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
};
function tokenValido(req) {
  const esperados = [cfg.reportToken, process.env.CRON_SECRET].filter(Boolean);
  if (!esperados.length) return false;
  const h = String(req.headers['x-report-token'] || '') || String(req.headers.authorization || '').replace(/^Bearer /i, '');
  return !!h && esperados.some((t) => igual(h, t));
}

module.exports = (db) => {
  const r = express.Router();
  const procesar = async (req, res) => {
    const usuario = req.sesion ? req.sesion.usuario : 'sistema';
    const lista = await seg.pendientes(db);
    const out = { revisadas: lista.length, enviados: 0, omitidos: 0 };
    for (const { id } of lista.slice(0, 25)) { // tope por llamada: cabe en la duracion maxima de la funcion
      try { await seg.enviar(db, id, usuario); out.enviados += 1; } catch { out.omitidos += 1; }
    }
    res.json(out);
  };
  const entrada = (req, res, next) => {
    if (tokenValido(req)) return next();
    return gerencia(req, res, next); // sin token: solo gerencia con sesion
  };
  r.post('/seguimiento/procesar', limitar(120, 10 * 60e3), entrada, procesar);
  r.get('/seguimiento/procesar', limitar(120, 10 * 60e3), (req, res, next) => (tokenValido(req) ? next() : next(new ErrorHttp(401, 'Token invalido'))), procesar); // Vercel Cron usa GET
  // Disparador publico y acotado: cualquier pagina de la tienda lo llama como maximo una vez por minuto.
  // Solo envia recordatorios que YA estan vencidos y permitidos (autorizacion, sin baja, max. 2), asi que no
  // da ventaja a quien lo llame; no devuelve datos. Complementa al cron externo (Vercel no tiene temporizadores).
  let ultimo = 0; let corriendo = false;
  r.post('/seguimiento/tick', limitar(10, 60e3), async (_req, res) => {
    if (!corriendo && Date.now() - ultimo > 20e3) {
      corriendo = true; ultimo = Date.now();
      try { for (const { id } of (await seg.pendientes(db)).slice(0, 10)) { try { await seg.enviar(db, id, 'sistema'); } catch { /* ya omitido por reglas */ } } } finally { corriendo = false; }
    }
    res.status(202).json({ ok: true });
  });
  return r;
};
