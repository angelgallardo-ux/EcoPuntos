const mysql = require('mysql2/promise');
const env = require('./env');

// Se usa pool.query (escapado con parámetros "?") en lugar de execute para que LIMIT/OFFSET funcionen
// en todas las versiones de MySQL/MariaDB. Todos los valores se envían como parámetros, nunca concatenados.
const pool = mysql.createPool({
  ...env.db,
  waitForConnections: true,
  connectionLimit: 10,
  charset: 'utf8mb4',
  timezone: 'Z',
  decimalNumbers: true,
});

// Toda la sesión trabaja en UTC: así las fechas (TIMESTAMP) son coherentes sin importar la zona del servidor MySQL.
pool.on('connection', (conn) => conn.query("SET time_zone = '+00:00'"));

/** Ejecuta `fn(conn)` dentro de una transacción; hace ROLLBACK ante cualquier error. */
async function withTransaction(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    try { await conn.rollback(); } catch (_) { /* conexión ya perdida */ }
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { pool, withTransaction };
