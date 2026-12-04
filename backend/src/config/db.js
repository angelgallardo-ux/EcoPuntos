const mysql = require('mysql2/promise');
const env = require('./env');

// Se usa pool.query (escapado con parámetros "?") en lugar de execute para que LIMIT/OFFSET funcionen
// en todas las versiones de MySQL/MariaDB. Todos los valores se envían como parámetros, nunca concatenados.
const pool = mysql.createPool({
  ...env.db,
  ssl: env.db.ssl ? { minVersion: 'TLSv1.2' } : undefined,   // nube: TLS obligatorio, con verificación del certificado
  waitForConnections: true,
  connectionLimit: 10,
  connectTimeout: 30000,        // la base gratuita puede tardar en "despertar" tras estar inactiva
  maxIdle: 2,
  idleTimeout: 30000,           // cierra conexiones ociosas antes de que la base dormida las deje inservibles
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
  charset: 'utf8mb4',
  timezone: 'Z',
  decimalNumbers: true,
});

// Toda la sesión trabaja en UTC: así las fechas (TIMESTAMP) son coherentes sin importar la zona del servidor MySQL.
pool.on('connection', (conn) => conn.query("SET time_zone = '+00:00'"));

const TRANSIENT = new Set(['PROTOCOL_CONNECTION_LOST', 'ECONNRESET', 'ETIMEDOUT', 'EPIPE', 'ECONNREFUSED', 'ENOTFOUND']);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Abre la transacción; si la base estaba dormida o la conexión murió, reintenta (aún no se ha ejecutado nada). */
async function openTransaction() {
  for (let attempt = 1; ; attempt++) {
    let conn;
    try {
      conn = await pool.getConnection();
      await conn.beginTransaction();
      return conn;
    } catch (err) {
      if (conn) conn.destroy();
      if (!TRANSIENT.has(err.code) || attempt >= 3) throw err;
      await sleep(1500 * attempt);
    }
  }
}

/** Ejecuta `fn(conn)` dentro de una transacción; hace ROLLBACK ante cualquier error. */
async function withTransaction(fn) {
  const conn = await openTransaction();
  try {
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
