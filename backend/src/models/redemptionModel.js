const { pool } = require('../config/db');

const FULL = `
  SELECT r.id, r.code, r.status, r.points_spent, r.created_at, r.delivered_at,
         rw.id AS reward_id, rw.name AS reward_name, rw.image_url AS reward_image,
         su.full_name AS student_name, su.email AS student_email, s.control_number, s.school_group,
         tu.full_name AS delivered_by_name
    FROM redemptions r
    JOIN rewards rw ON rw.id = r.reward_id
    JOIN students s ON s.user_id = r.student_id
    JOIN users su ON su.id = s.user_id
    LEFT JOIN users tu ON tu.id = r.delivered_by`;

async function create(conn, { studentId, rewardId, pointsSpent, code, requestId }) {
  const [r] = await conn.query(
    'INSERT INTO redemptions (student_id, reward_id, points_spent, code, request_id) VALUES (?, ?, ?, ?, ?)',
    [studentId, rewardId, pointsSpent, code, requestId]);
  return r.insertId;
}

async function codeExists(code, conn) {
  const [rows] = await conn.query('SELECT 1 FROM redemptions WHERE code = ? LIMIT 1', [code]);
  return rows.length > 0;
}

async function findByRequest(studentId, requestId, conn) {
  const [rows] = await conn.query(`${FULL} WHERE r.student_id = ? AND r.request_id = ?`, [studentId, requestId]);
  return rows[0] || null;
}

async function findFullById(id, conn) {
  const [rows] = await (conn || pool).query(`${FULL} WHERE r.id = ?`, [id]);
  return rows[0] || null;
}

async function findFullByCode(code) {
  const [rows] = await pool.query(`${FULL} WHERE r.code = ?`, [code]);
  return rows[0] || null;
}

async function lockById(id, conn) {
  const [rows] = await conn.query('SELECT * FROM redemptions WHERE id = ? FOR UPDATE', [id]);
  return rows[0] || null;
}

async function listByStudent(studentId, limit, offset) {
  const [[{ total }]] = await pool.query('SELECT COUNT(*) AS total FROM redemptions WHERE student_id = ?', [studentId]);
  const [rows] = await pool.query(`${FULL} WHERE r.student_id = ? ORDER BY r.created_at DESC, r.id DESC LIMIT ? OFFSET ?`,
    [studentId, limit, offset]);
  return { rows, total };
}

async function search({ search, status, limit, offset }) {
  const conds = []; const params = [];
  if (status) { conds.push('r.status = ?'); params.push(status); }
  if (search) {
    conds.push('(r.code LIKE ? OR su.full_name LIKE ? OR s.control_number LIKE ?)');
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM redemptions r JOIN students s ON s.user_id = r.student_id
       JOIN users su ON su.id = s.user_id ${where}`, params);
  const [rows] = await pool.query(`${FULL} ${where} ORDER BY r.created_at DESC, r.id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]);
  return { rows, total };
}

/** Solo cambia si sigue "pendiente": un canje ya entregado o cancelado nunca vuelve a procesarse. */
async function markDelivered(id, teacherId) {
  const [r] = await pool.query(
    `UPDATE redemptions SET status = 'entregado', delivered_at = NOW(), delivered_by = ?
      WHERE id = ? AND status = 'pendiente'`, [teacherId, id]);
  return r.affectedRows === 1;
}

// Solo cambia si sigue pendiente: es la última barrera contra una devolución de puntos duplicada.
const markCancelled = (conn, id) => conn.query(`UPDATE redemptions SET status = 'cancelado' WHERE id = ? AND status = 'pendiente'`, [id]);

async function lockOwnedById(id, studentId, conn) {
  const [rows] = await conn.query('SELECT * FROM redemptions WHERE id = ? AND student_id = ? FOR UPDATE', [id, studentId]);
  return rows[0] || null;
}

async function lockPendingByReward(conn, rewardId) {
  const [rows] = await conn.query(`SELECT * FROM redemptions WHERE reward_id = ? AND status = 'pendiente' FOR UPDATE`, [rewardId]);
  return rows;
}
async function lockPendingByStudent(conn, studentId) {
  const [rows] = await conn.query(`SELECT * FROM redemptions WHERE student_id = ? AND status = 'pendiente' FOR UPDATE`, [studentId]);
  return rows;
}
async function countByReward(conn, rewardId) {
  const [[{ n }]] = await conn.query('SELECT COUNT(*) AS n FROM redemptions WHERE reward_id = ?', [rewardId]);
  return n;
}

module.exports = { lockPendingByReward, lockPendingByStudent, countByReward, create, codeExists, findByRequest, findFullById, findFullByCode, lockById, lockOwnedById, listByStudent, search,
  markDelivered, markCancelled };
