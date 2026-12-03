const jwt = require('jsonwebtoken');
const env = require('../config/env');
const HttpError = require('../utils/HttpError');
const asyncHandler = require('../utils/asyncHandler');
const userModel = require('../models/userModel');

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'strict',
  secure: env.cookieSecure,
  path: '/',
});

const signToken = (user) =>
  jwt.sign({ sub: user.id, role: user.role }, env.jwtSecret, { expiresIn: `${env.sessionHours}h` });

const setAuthCookie = (res, token) =>
  res.cookie('token', token, { ...cookieOptions(), maxAge: env.sessionHours * 3600 * 1000 });

const clearAuthCookie = (res) => res.clearCookie('token', cookieOptions());

/** Verifica la sesión y confirma en la BD que el usuario sigue existiendo y activo. */
const authenticate = asyncHandler(async (req, res, next) => {
  const token = req.cookies && req.cookies.token;
  if (!token) throw new HttpError(401, 'Inicia sesión para continuar.');
  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch (e) {
    throw new HttpError(401, 'Tu sesión expiró. Inicia sesión de nuevo.');
  }
  const user = await userModel.findAuthById(payload.sub);
  if (!user || !user.is_active) throw new HttpError(401, 'Tu sesión ya no es válida. Inicia sesión de nuevo.');
  // El rol SIEMPRE se toma de la base de datos, no del token.
  req.user = { id: user.id, role: user.role, fullName: user.full_name };
  next();
});

const requireRole = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return next(new HttpError(403, 'No tienes permiso para realizar esta acción.'));
  }
  next();
};

/** Protege las páginas HTML privadas (redirige al login si no hay sesión válida). */
const pageGuard = (role) => (req, res, next) => {
  const token = req.cookies && req.cookies.token;
  if (!token) return res.redirect('/login.html');
  try {
    const payload = jwt.verify(token, env.jwtSecret);
    if (payload.role !== role) return res.redirect(payload.role === 'alumno' ? '/alumno' : '/maestro');
    next();
  } catch (e) {
    res.redirect('/login.html?expired=1');
  }
};

/** Bloquea peticiones que modifican datos desde otro origen (defensa extra contra CSRF). */
const sameOrigin = (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  if (origin) {
    let host;
    try { host = new URL(origin).host; } catch (e) { host = ''; }
    if (host !== req.get('host')) return next(new HttpError(403, 'Origen de la solicitud no permitido.'));
  }
  next();
};

module.exports = { signToken, setAuthCookie, clearAuthCookie, authenticate, requireRole, pageGuard, sameOrigin };
