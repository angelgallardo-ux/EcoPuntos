const { pool } = require('../config/db');

const insert = (conn, { studentId, teacherId = null, groupId = null, redemptionId = null, type, amount, reason }) =>
  conn.query(
    `INSERT INTO point_transactions (student_id, teacher_id, group_id, redemption_id, type, amount, reason)
     VALUES (?, ?, ?, ?, ?, ?, ?)`, [studentId, teacherId, groupId, redemptionId, type, amount, reason]);

/** Suma puntos al alumno (disponibles y acumulados). */
const credit = (conn, studentId, amount) =>
  conn.query('UPDATE students SET points_balance = points_balance + ?, points_earned = points_earned + ? WHERE user_id = ?',
    [amount, amount, studentId]);

/** Bloquea la fila del alumno y devuelve su saldo disponible. */
async function lockBalance(conn, studentId) {
  const [rows] = await conn.query('SELECT points_balance FROM students WHERE user_id = ? FOR UPDATE', [studentId]);
  return rows[0] || null;
}

/** Resta puntos (disponibles y acumulados, para que el ranking baje). Falla si no alcanzan. */
async function debit(conn, studentId, amount) {
  const [r] = await conn.query(
    `UPDATE students SET points_balance = points_balance - ?, points_earned = points_earned - ?
      WHERE user_id = ? AND points_balance >= ? AND points_earned >= ?`, [amount, amount, studentId, amount, amount]);
  return r.affectedRows === 1;
}

async function studentHistory(studentId, limit, offset) {
  const [[{ total }]] = await pool.query('SELECT COUNT(*) AS total FROM point_transactions WHERE student_id = ?', [studentId]);
  const [rows] = await pool.query(
    `SELECT pt.id, pt.type, pt.amount, pt.reason, pt.created_at, u.full_name AS teacher_name
       FROM point_transactions pt LEFT JOIN users u ON u.id = pt.teacher_id
      WHERE pt.student_id = ? ORDER BY pt.created_at DESC, pt.id DESC LIMIT ? OFFSET ?`, [studentId, limit, offset]);
  return { rows, total };
}

async function recentAssignments(studentId, limit = 5) {
  const [rows] = await pool.query(
    `SELECT pt.id, pt.amount, pt.reason, pt.created_at, u.full_name AS teacher_name
       FROM point_transactions pt LEFT JOIN users u ON u.id = pt.teacher_id
      WHERE pt.student_id = ? AND pt.type = 'asignacion'
      ORDER BY pt.created_at DESC, pt.id DESC LIMIT ?`, [studentId, limit]);
  return rows;
}

async function teacherHistory(teacherId, limit, offset) {
  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM point_transactions WHERE teacher_id = ? AND type IN ('asignacion', 'resta')`, [teacherId]);
  const [rows] = await pool.query(
    `SELECT pt.id, pt.type, pt.amount, pt.reason, pt.created_at, su.full_name AS student_name, g.name AS group_name
       FROM point_transactions pt
       JOIN users su ON su.id = pt.student_id
       LEFT JOIN grupos g ON g.id = pt.group_id
      WHERE pt.teacher_id = ? AND pt.type IN ('asignacion', 'resta')
      ORDER BY pt.created_at DESC, pt.id DESC LIMIT ? OFFSET ?`, [teacherId, limit, offset]);
  return { rows, total };
}

module.exports = { insert, credit, lockBalance, debit, studentHistory, recentAssignments, teacherHistory };
