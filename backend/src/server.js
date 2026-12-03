const env = require('./config/env');
const { pool } = require('./config/db');
const app = require('./app');

(async () => {
  try {
    await pool.query('SELECT 1');
  } catch (err) {
    console.error(`\n[EcoPuntos] No se pudo conectar a MySQL (${err.code || err.message}).`);
    console.error('Verifica que MySQL esté encendido, que importaste database/ecopuntos.sql y que los datos de .env sean correctos.\n');
    process.exit(1);
  }
  const server = app.listen(env.port, () => console.log(`EcoPuntos listo en http://localhost:${env.port}`));
  const shutdown = () => server.close(() => pool.end().finally(() => process.exit(0)));
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
})();
