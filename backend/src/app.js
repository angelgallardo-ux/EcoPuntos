const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const env = require('./config/env');
const routes = require('./routes');
const { pageGuard, sameOrigin } = require('./middleware/auth');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();
const FRONTEND = path.join(__dirname, '../../frontend');

app.disable('x-powered-by');
// En la nube hay un proxy delante de la app: sin esto todos los usuarios compartirían la misma IP en el limitador de intentos.
if (env.isProd) app.set('trust proxy', 1);
app.use(helmet({
  contentSecurityPolicy: { useDefaults: true, directives: { 'upgrade-insecure-requests': null } },
  hsts: env.isProd && env.cookieSecure,
}));
app.use(express.json({ limit: '50kb' }));
app.use(cookieParser());

app.use('/api', rateLimit({ windowMs: 60 * 1000, limit: 300, standardHeaders: true, legacyHeaders: false }));
app.use('/api', sameOrigin);
app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
app.use('/api', routes);
app.use('/api', notFound);

// Páginas privadas: el servidor exige sesión y rol antes de entregar el HTML.
app.get('/alumno', pageGuard('alumno'), (req, res) => res.sendFile(path.join(FRONTEND, 'views', 'alumno.html')));
app.get('/maestro', pageGuard('maestro'), (req, res) => res.sendFile(path.join(FRONTEND, 'views', 'maestro.html')));

app.use(express.static(path.join(FRONTEND, 'public')));
app.use(errorHandler);

module.exports = app;
