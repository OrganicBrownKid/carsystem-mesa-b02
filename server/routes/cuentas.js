// Cuenta del cliente: registro, sesión, mis cotizaciones, mis autorizaciones y mis PQR.
const express = require('express');
const auth = require('../auth');
const ai = require('../ai');
const v = require('../validate');
const cuentas = require('../services/cuentas');
const pqr = require('../services/pqr');
const { limitar } = require('./_comun');

const cliente = auth.requiere('cliente');

module.exports = (db) => {
  ai.usarDb(db);
  const r = express.Router();
  r.post('/cuenta/registro', limitar(10, 15 * 60e3), async (req, res) => {
    const u = await cuentas.registrar(db, req.body, req.ip);
    auth.poner(res, u);
    res.status(201).json(u);
  });
  r.post('/cuenta/login', limitar(10, 15 * 60e3), async (req, res) => {
    const u = await cuentas.iniciarSesion(db, req.body);
    auth.poner(res, u);
    res.json(u);
  });
  r.get('/mi-cuenta', cliente, async (req, res) => res.json(cuentas.perfil(await cuentas.clienteActual(db, req.sesion))));
  r.put('/mi-cuenta', cliente, async (req, res) => res.json(await cuentas.actualizarPerfil(db, await cuentas.clienteActual(db, req.sesion), req.body)));
  r.get('/mis-cotizaciones', cliente, async (req, res) => res.json(await cuentas.misCotizaciones(db, await cuentas.clienteActual(db, req.sesion))));
  r.get('/mis-cotizaciones/:codigo', cliente, async (req, res) => {
    res.json(await cuentas.detalle(db, await cuentas.clienteActual(db, req.sesion), v.texto(req.params.codigo, 'codigo', 3, 20)));
  });
  r.get('/mis-consentimientos', cliente, async (req, res) => res.json(await cuentas.consentimientos(db, await cuentas.clienteActual(db, req.sesion))));
  r.post('/mis-consentimientos/:tipo/retirar', cliente, limitar(20, 15 * 60e3), async (req, res) => {
    res.json(await cuentas.retirar(db, await cuentas.clienteActual(db, req.sesion), req.params.tipo, req.ip));
  });
  r.get('/mis-pqr', cliente, async (req, res) => res.json(await pqr.delCliente(db, await cuentas.clienteActual(db, req.sesion))));
  return r;
};
