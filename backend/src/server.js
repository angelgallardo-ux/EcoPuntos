const env = require('./config/env');
const { pool } = require('./config/db');
const app = require('./app');

// El servidor abre el puerto de inmediato (el hosting lo exige) y la base se verifica en segundo plano:
// en la nube la base gratuita puede tardar un poco en despertar.
const server = app.listen(env.port, () => console.log(`EcoPuntos listo en el puerto ${env.port}`));

(async function checkDatabase() {
  const attempts = 6;
  for (let i = 1; i <= attempts; i++) {
    try {
      await pool.query('SELECT 1');
      console.log('Conexión a la base de datos lista.');
      return;
    } catch (err) {
      console.error(`[EcoPuntos] No se pudo conectar a la base de datos (intento ${i}/${attempts}): ${err.code || err.message}`);
      if (i < attempts) await new Promise((r) => setTimeout(r, 5000));
    }
  }
  console.error('[EcoPuntos] Sin conexión a la base. Verifica que esté encendida, que importaste el SQL y que las variables de entorno sean correctas.');
})();

const shutdown = () => server.close(() => pool.end().finally(() => process.exit(0)));
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
