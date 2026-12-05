// Contenidos: preguntas frecuentes públicas, base de conocimiento y prompts de la IA (estos dos, solo gerencia).
const express = require('express');
const ai = require('../ai');
const k = require('../services/conocimiento');
const { gerencia, id } = require('./_comun');

module.exports = (db) => {
  ai.usarDb(db);
  const r = express.Router();
  r.get('/ayuda/preguntas', async (_req, res) => res.json(await k.preguntasPublicas(db)));

  r.get('/conocimiento', gerencia, async (_req, res) => res.json(await k.listarBase(db)));
  r.post('/conocimiento', gerencia, async (req, res) => res.status(201).json(await k.crearEntrada(db, req.body, req.sesion.usuario)));
  r.put('/conocimiento/:id', gerencia, async (req, res) => res.json(await k.editarEntrada(db, id(req), req.body, req.sesion.usuario)));
  r.delete('/conocimiento/:id', gerencia, async (req, res) => res.json(await k.borrarEntrada(db, id(req), req.sesion.usuario)));

  r.get('/prompts', gerencia, async (_req, res) => res.json(await k.listarPrompts(db)));
  r.post('/prompts', gerencia, async (req, res) => res.status(201).json(await k.crearPrompt(db, req.body, req.sesion.usuario)));
  r.get('/prompts/:id', gerencia, async (req, res) => res.json(await k.obtenerPrompt(db, id(req))));
  r.post('/prompts/:id/activar', gerencia, async (req, res) => res.json(await k.activarPrompt(db, id(req), req.sesion.usuario)));
  r.post('/prompts/:id/probar', gerencia, async (req, res) => res.json(await k.probarPrompt(db, id(req))));
  return r;
};
