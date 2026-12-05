// Aceptación de la Política de tratamiento de datos personales (casilla obligatoria del cuadro «Ingresar» de la tienda).
// Se guarda como consentimiento `datos` del cliente de la sesión, con la versión aceptada (migración 710).
const express = require('express');
const v = require('../validate');
const { ahora, auditar } = require('../util');
const { limitar, autenticado } = require('./_comun');

// Versiones publicadas en /tienda/legal.html#politica. Al publicar una nueva, agregarla aquí y en public/js/tienda/base.js.
const VERSIONES = ['1.0'];

module.exports = (db) => {
  const r = express.Router();
  r.post('/politica/aceptar', autenticado, limitar(20, 15 * 60e3), async (req, res) => {
    const version = v.opcion(req.body.version, 'version', VERSIONES);
    const c = await db.get('SELECT c.id FROM clientes c JOIN usuarios u ON u.id = c.usuario_id WHERE u.usuario = ? AND u.activo = 1', [req.sesion.usuario]);
    // Personas del equipo (asesor, gerencia) sin ficha de cliente: no hay a quién asociar la aceptación.
    if (!c) return res.json({ ok: true, registrado: false, version });
    // Si la última autorización de datos ya es esta misma versión y sigue vigente, no se repite la fila.
    const ultima = await db.get("SELECT aceptado, fecha_baja, version FROM consentimientos WHERE cliente_id = ? AND tipo = 'datos' ORDER BY id DESC LIMIT 1", [c.id]);
    if (ultima && Number(ultima.aceptado) === 1 && !ultima.fecha_baja && ultima.version === version) return res.json({ ok: true, registrado: false, version });
    await db.tx(async (tx) => {
      await tx.run("INSERT INTO consentimientos (cliente_id, tipo, aceptado, fecha, ip, version) VALUES (?, 'datos', 1, ?, ?, ?)", [c.id, ahora(), req.ip || null, version]);
      await auditar(tx, req.sesion.usuario, 'aceptar_politica', 'cliente', c.id, { version });
    });
    res.json({ ok: true, registrado: true, version });
  });
  return r;
};
