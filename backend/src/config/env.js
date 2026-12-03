const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../../.env') });

const required = ['DB_USER', 'DB_NAME', 'JWT_SECRET', 'TEACHER_AUTH_CODE'];
const missing = required.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`\n[EcoPuntos] Faltan variables en el archivo .env: ${missing.join(', ')}`);
  console.error('Copia .env.example como .env y complétalo.\n');
  process.exit(1);
}
if (process.env.JWT_SECRET.length < 32) {
  console.error('\n[EcoPuntos] JWT_SECRET debe tener al menos 32 caracteres.\n');
  process.exit(1);
}

module.exports = {
  port: Number(process.env.PORT) || 3000,
  isProd: process.env.NODE_ENV === 'production',
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  sessionHours: Number(process.env.SESSION_HOURS) || 8,
  jwtSecret: process.env.JWT_SECRET,
  teacherAuthCode: process.env.TEACHER_AUTH_CODE,
  // Requisito del proyecto: solo correos que terminen exactamente en @cbta197.net
  emailDomain: '@cbta197.net',
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME,
  },
};
