// Chat con el asesor. Cliente: pase firmado en la cabecera X-Chat-Pase (o sesion de cliente con el mismo correo). Equipo: rol asesor/gerencia.
const express = require('express');
const ch = require('../services/conversaciones');
const { limitar, asesor, id } = require('./_comun');

module.exports = (db) => {
  const r = express.Router();
  const acceso = (req) => ({ pase: req.get('x-chat-pase'), sesion: req.sesion });
  const clave = (req) => `${req.ip}|chat|${req.params.id || ''}`;

  // Desde el asistente de IA: sin codigo ni correo; solo el resumen del chat y la lista actual.
  r.post('/conversaciones/asistente', limitar(5, 10 * 60e3), async (req, res) => {
    res.status(201).json(await ch.iniciarDesdeAsistente(db, { historial: req.body.historial, carrito: req.body.carrito }));
  });
  r.post('/conversaciones', limitar(15, 10 * 60e3), async (req, res) => {
    res.status(201).json(await ch.iniciar(db, { codigo: req.body.codigo, email: req.body.email, pase: req.get('x-chat-pase') || req.body.pase, sesion: req.sesion }));
  });
  // Consulta corta (polling cada 5-10 s): limite holgado por IP y conversacion.
  r.get('/conversaciones/:id/mensajes', limitar(200, 10 * 60e3, clave), async (req, res) => {
    const n = id(req); await ch.exigirCliente(db, n, acceso(req));
    res.json(await ch.mensajesDesde(db, n, req.query.despues));
  });
  r.post('/conversaciones/:id/mensajes', limitar(30, 10 * 60e3, clave), async (req, res) => {
    const n = id(req); await ch.exigirCliente(db, n, acceso(req));
    res.status(201).json(await ch.enviarCliente(db, n, req.body.mensaje));
  });

  r.get('/chats', asesor, async (req, res) => res.json(await ch.listarAsesor(db, req.query.estado === 'cerradas' ? 'cerradas' : 'abiertas')));
  r.get('/chats/:id', asesor, async (req, res) => res.json(await ch.detalleAsesor(db, id(req))));
  r.get('/chats/:id/mensajes', asesor, async (req, res) => {
    const n = id(req); res.json(await ch.mensajesDesde(db, n, req.query.despues));
  });
  r.post('/chats/:id/mensajes', asesor, limitar(120, 10 * 60e3, (req) => `${req.sesion && req.sesion.usuario}|chat`), async (req, res) => {
    res.status(201).json(await ch.responderAsesor(db, id(req), req.sesion.usuario, req.body.mensaje));
  });
  r.post('/chats/:id/cerrar', asesor, async (req, res) => res.json(await ch.cerrar(db, id(req), req.sesion.usuario)));
  return r;
};
