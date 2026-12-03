const { pool } = require('../config/db');

async function getInt(key, fallback) {
  const [rows] = await pool.query('SELECT setting_value FROM settings WHERE setting_key = ?', [key]);
  const n = rows[0] ? parseInt(rows[0].setting_value, 10) : NaN;
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

module.exports = { getInt };
