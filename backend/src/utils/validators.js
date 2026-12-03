const HttpError = require('./HttpError');
const env = require('../config/env');

const bad = (msg) => new HttpError(400, msg);
const clean = (v) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '');

function email(raw) {
  const value = clean(raw).toLowerCase();
  const re = /^[a-z0-9._%+-]+@cbta197\.net$/;
  if (!value.endsWith(env.emailDomain) || !re.test(value)) {
    throw bad(`Usa tu correo institucional, que debe terminar en ${env.emailDomain}.`);
  }
  if (value.length > 150) throw bad('El correo es demasiado largo.');
  return value;
}

function fullName(raw) {
  const v = clean(raw);
  if (!/^[\p{L}][\p{L}\s.'-]{2,99}$/u.test(v)) throw bad('Escribe tu nombre completo (solo letras, entre 3 y 100 caracteres).');
  return v;
}

function password(raw) {
  if (typeof raw !== 'string' || raw.length < 8 || raw.length > 72) throw bad('La contraseña debe tener entre 8 y 72 caracteres.');
  if (!/[A-Za-z]/.test(raw) || !/[0-9]/.test(raw)) throw bad('La contraseña debe incluir al menos una letra y un número.');
  return raw;
}

function controlNumber(raw) {
  const v = clean(raw).toUpperCase();
  if (!/^[A-Z0-9]{5,20}$/.test(v)) throw bad('El número de control debe tener entre 5 y 20 letras o números, sin espacios.');
  return v;
}

function schoolGroup(raw) {
  const v = clean(raw).toUpperCase();
  if (!/^[\p{L}0-9 .-]{1,20}$/u.test(v)) throw bad('Escribe tu grupo escolar (por ejemplo, 4A). Máximo 20 caracteres.');
  return v;
}

function text(raw, label, min, max, { optional = false } = {}) {
  const v = clean(raw);
  if (!v && optional) return null;
  if (v.length < min || v.length > max) {
    throw bad(`${label} debe tener entre ${min} y ${max} caracteres.`);
  }
  return v;
}

function int(raw, label, min, max) {
  const n = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : raw;
  if (typeof n !== 'number' || !Number.isInteger(n) || n < min || n > max) {
    throw bad(`${label} debe ser un número entero entre ${min} y ${max}.`);
  }
  return n;
}

function bool(raw) {
  return raw === true || raw === 'true' || raw === '1' || raw === 1;
}

function pageParams(query, defaultSize = 10, maxSize = 50) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const size = Math.min(maxSize, Math.max(1, parseInt(query.size, 10) || defaultSize));
  return { page, size, offset: (page - 1) * size };
}

const paged = (items, total, { page, size }) => ({
  items, page, size, total, pages: Math.max(1, Math.ceil(total / size)),
});

const searchParam = (q) => (typeof q === 'string' ? q.trim().slice(0, 60) : '');

module.exports = { email, fullName, password, controlNumber, schoolGroup, text, int, bool, pageParams, paged, searchParam };
