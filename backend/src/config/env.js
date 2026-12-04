const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../../.env') });

const fail = (msg) => { console.error(`\n[EcoPuntos] ${msg}\n`); process.exit(1); };

/**
 * Conexión a la base de datos. Dos formas (la primera tiene prioridad):
 *  1) DATABASE_URL  ->  mysql://usuario:contraseña@host:3306/base?ssl-mode=REQUIRED   (nube: Enzonic, etc.)
 *  2) DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME  (local: XAMPP). DB_SSL=true activa TLS.
 */
function databaseConfig() {
  if (process.env.DATABASE_URL) {
    let u;
    try { u = new URL(process.env.DATABASE_URL); } catch (e) { return fail('DATABASE_URL no tiene un formato válido (mysql://usuario:contraseña@host:3306/base).'); }
    const mode = (u.searchParams.get('ssl-mode') || u.searchParams.get('sslmode') || '').toUpperCase();
    return {
      host: u.hostname,
      port: Number(u.port) || 3306,
      user: decodeURIComponent(u.username),
      password: decodeURIComponent(u.password),
      database: decodeURIComponent(u.pathname.replace(/^\//, '')),
      ssl: (mode !== '' && !mode.startsWith('DISABLE')) || process.env.DB_SSL === 'true',
    };
  }
  return {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME,
    ssl: process.env.DB_SSL === 'true',
  };
}

const required = ['JWT_SECRET', 'TEACHER_AUTH_CODE'];
if (!process.env.DATABASE_URL) required.push('DB_USER', 'DB_NAME');
const missing = required.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`\n[EcoPuntos] Faltan variables de entorno: ${missing.join(', ')}`);
  console.error('Local: copia .env.example como .env y complétalo. En la nube: agrégalas en el panel del hosting.\n');
  process.exit(1);
}
if (process.env.JWT_SECRET.length < 32) fail('JWT_SECRET debe tener al menos 32 caracteres.');

module.exports = {
  port: Number(process.env.PORT) || 3000,
  isProd: process.env.NODE_ENV === 'production',
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  sessionHours: Number(process.env.SESSION_HOURS) || 8,
  jwtSecret: process.env.JWT_SECRET,
  teacherAuthCode: process.env.TEACHER_AUTH_CODE,
  // Requisito del proyecto: solo correos que terminen exactamente en @cbta197.net
  emailDomain: '@cbta197.net',
  db: databaseConfig(),
};
