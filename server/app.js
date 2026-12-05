const path = require('node:path');
const fs = require('node:fs');
const express = require('express');
const cfg = require('./config');
const auth = require('./auth');
const { ErrorHttp } = require('./util');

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

  app.get('/api/salud', (_req, res) => res.json({ ok: true }));

  // Cada archivo de server/routes/ (menos los que empiezan con '_') exporta (db) => Router y se monta en /api.
  const dirRutas = path.join(__dirname, 'routes');
  for (const f of fs.readdirSync(dirRutas).filter((x) => x.endsWith('.js') && !x.startsWith('_')).sort()) {
    app.use('/api', require(path.join(dirRutas, f))(db));
  }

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
