const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const cfg = require('./config');
const auth = require('./auth');
const v = require('./validate');
const cot = require('./services/cotizaciones');
const tablero = require('./services/tablero');
const { ErrorHttp, auditar, ahora } = require('./util');

// Limitador en memoria (suficiente para el MVP; en serverless cada instancia lleva su cuenta).
function limitar(max, ventanaMs) {
  const hits = new Map();
  return (req, _res, next) => {
    const k = `${req.ip}|${req.path}`; const t = Date.now();
    const xs = (hits.get(k) || []).filter((x) => t - x < ventanaMs);
    if (xs.length >= max) return next(new ErrorHttp(429, 'Demasiados intentos, espere unos minutos'));
    xs.push(t); hits.set(k, xs); next();
  };
}
const HASH_FALSO = bcrypt.hashSync('no-existe', 10);

function crearApp(db) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((req, res, next) => {
    res.set({
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer',
    });
    if (cfg.produccion) res.set('Strict-Transport-Security', 'max-age=15552000');
    if (req.path.startsWith('/api/')) res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(express.json({ limit: '20kb' }));
  app.use((req, _res, next) => {
    if (['POST', 'PUT'].includes(req.method) && Number(req.headers['content-length'] || 0) > 0 && !req.is('application/json')) {
      return next(new ErrorHttp(415, 'Use application/json'));
    }
    req.body = req.body || {}; next();
  });
  app.use(auth.cargarSesion);
  app.use(express.static(path.join(__dirname, '..', 'public'), { extensions: ['html'] }));

  const asesor = auth.requiere('asesor', 'gerencia');
  const gerencia = auth.requiere('gerencia');
  const id = (req) => v.entero(req.params.id, 'id', 1, 1e9);

  app.get('/api/salud', (_req, res) => res.json({ ok: true }));

  // ---------- Clientes (publico) ----------
  app.get('/api/catalogo/filtros', async (_req, res) => res.json(await cot.filtros(db)));
  app.get('/api/catalogo', async (req, res) => res.json(await cot.catalogo(db, req.query)));
  app.post('/api/solicitudes', limitar(15, 10 * 60e3), async (req, res) => {
    res.status(201).json(await cot.crear(db, v.solicitud(req.body)));
  });
  app.get('/api/solicitudes/:codigo', async (req, res) => {
    res.json(await cot.estadoPublico(db, v.texto(req.params.codigo, 'codigo', 3, 20)));
  });
  app.post('/api/baja', limitar(15, 10 * 60e3), async (req, res) => {
    res.json(await cot.baja(db, v.texto(req.body.codigo, 'codigo', 3, 20)));
  });

  // ---------- Sesion ----------
  app.post('/api/auth/login', limitar(10, 15 * 60e3), async (req, res) => {
    const usuario = v.texto(req.body.usuario, 'usuario', 2, 40);
    const clave = v.texto(req.body.clave, 'clave', 1, 100);
    const u = await db.get('SELECT * FROM usuarios WHERE usuario = ?', [usuario]);
    const ok = bcrypt.compareSync(clave, u ? u.hash : HASH_FALSO) && !!u;
    await auditar(db, usuario, ok ? 'login_ok' : 'login_fallido', 'sesion', null, { ip: req.ip });
    if (!ok) throw new ErrorHttp(401, 'Usuario o clave incorrectos');
    auth.poner(res, u);
    res.json({ usuario: u.usuario, nombre: u.nombre, rol: u.rol });
  });
  app.post('/api/auth/logout', (_req, res) => { auth.quitar(res); res.json({ ok: true }); });
  app.get('/api/auth/me', (req, res) => (req.sesion ? res.json(req.sesion) : res.status(401).json({ error: 'Inicie sesion' })));

  // ---------- Equipo Carsystem ----------
  app.get('/api/cotizaciones', asesor, async (req, res) => {
    const estados = ['abiertas', 'pendiente_asesor', 'respondida_auto', 'respondida_asesor', 'cerrada'];
    res.json(await cot.listar(db, req.query.estado ? v.opcion(req.query.estado, 'estado', estados) : 'abiertas'));
  });
  app.post('/api/cotizaciones/:id/responder', asesor, async (req, res) => {
    res.json(await cot.responder(db, id(req), req.sesion.usuario, v.texto(req.body.mensaje, 'mensaje', 20, 1500)));
  });
  app.post('/api/cotizaciones/:id/cerrar', asesor, async (req, res) => {
    res.json(await cot.cerrar(db, id(req), req.sesion.usuario, v.opcion(req.body.resultado, 'resultado', ['ganada', 'perdida']), v.motivoCierre(req.body.motivo)));
  });
  app.post('/api/cotizaciones/:id/seguimiento', asesor, async (req, res) => {
    res.json(await cot.seguimiento(db, id(req), req.sesion.usuario));
  });
  app.get('/api/tablero', asesor, async (_req, res) => res.json(await tablero.calcular(db)));
  app.get('/api/inventario', asesor, async (_req, res) => {
    res.json(await db.all('SELECT * FROM referencias ORDER BY marca, linea, anio, nombre'));
  });
  app.get('/api/motivos', asesor, (_req, res) => res.json(cfg.motivosCierre));

  // ---------- Solo gerencia ----------
  app.put('/api/referencias/:id/precio', gerencia, async (req, res) => {
    const precio = v.numero(req.body.precio, 'precio', 1, 1e9);
    const antes = await db.get('SELECT precio FROM referencias WHERE id = ?', [id(req)]);
    if (!antes) throw new ErrorHttp(404, 'Referencia no encontrada');
    await db.run('UPDATE referencias SET precio = ? WHERE id = ?', [precio, id(req)]);
    await auditar(db, req.sesion.usuario, 'cambiar_precio', 'referencia', id(req), { antes: antes.precio, despues: precio });
    res.json({ ok: true });
  });
  app.put('/api/referencias/:id/existencias', gerencia, async (req, res) => {
    const existencias = v.entero(req.body.existencias, 'existencias', 0, 1e6);
    const antes = await db.get('SELECT existencias FROM referencias WHERE id = ?', [id(req)]);
    if (!antes) throw new ErrorHttp(404, 'Referencia no encontrada');
    await db.run('UPDATE referencias SET existencias = ? WHERE id = ?', [existencias, id(req)]);
    await auditar(db, req.sesion.usuario, 'ajustar_existencias', 'referencia', id(req), { antes: antes.existencias, despues: existencias, motivo: v.texto(req.body.motivo, 'motivo', 3, 200) });
    res.json({ ok: true });
  });
  app.get('/api/campanas', gerencia, async (_req, res) => res.json(await db.all('SELECT * FROM campanas ORDER BY codigo')));
  app.put('/api/campanas/:codigo', gerencia, async (req, res) => {
    const codigo = v.texto(req.params.codigo, 'codigo', 3, 30).toUpperCase();
    if (!/^[A-Z0-9_-]+$/.test(codigo)) throw new ErrorHttp(400, 'codigo invalido');
    const nombre = v.texto(req.body.nombre, 'nombre', 2, 80); const costo = v.numero(req.body.costo, 'costo', 0, 1e12);
    await db.run('INSERT INTO campanas (codigo,nombre,costo) VALUES (?,?,?) ON CONFLICT(codigo) DO UPDATE SET nombre=excluded.nombre, costo=excluded.costo', [codigo, nombre, costo]);
    await auditar(db, req.sesion.usuario, 'guardar_campana', 'campana', codigo, { nombre, costo });
    res.json({ ok: true });
  });
  app.get('/api/auditoria', gerencia, async (_req, res) => res.json(await db.all('SELECT * FROM auditoria ORDER BY id DESC LIMIT 200')));
  app.post('/api/admin/respaldo', gerencia, async (req, res) => {
    const dir = path.join(__dirname, '..', 'backups'); fs.mkdirSync(dir, { recursive: true });
    const archivo = path.join(dir, `carsystem-${ahora().replace(/[:.]/g, '-')}.db`);
    await db.respaldar(archivo);
    await auditar(db, req.sesion.usuario, 'respaldo', 'base', null, { archivo: path.basename(archivo) });
    res.json({ ok: true, archivo: path.basename(archivo) });
  });

  // ---------- Power BI: endpoint de SOLO LECTURA protegido con token ----------
  app.get('/api/reporte', async (req, res) => {
    if (!cfg.reportToken) throw new ErrorHttp(404, 'No disponible');
    const t = String(req.headers['x-report-token'] || req.query.token || '');
    const a = crypto.createHash('sha256').update(t).digest(); const b = crypto.createHash('sha256').update(cfg.reportToken).digest();
    if (!crypto.timingSafeEqual(a, b)) throw new ErrorHttp(401, 'Token invalido');
    res.json(await tablero.calcular(db));
  });

  app.use('/api', (_req, _res, next) => next(new ErrorHttp(404, 'Ruta no encontrada')));
  app.use((err, _req, res, _next) => {
    if (err instanceof ErrorHttp) return res.status(err.estado).json({ error: err.message });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON invalido' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Solicitud demasiado grande' });
    console.error('[error]', err);
    res.status(500).json({ error: 'Error interno' });
  });
  return app;
}
module.exports = { crearApp };
