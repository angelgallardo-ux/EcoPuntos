const { pool } = require('../config/db');
const run = (conn) => conn || pool;

async function findByEmail(email) {
  const [rows] = await pool.query(
    'SELECT id, role, full_name, email, password_hash, is_active FROM users WHERE email = ?', [email]);
  return rows[0] || null;
}

async function findAuthById(id) {
  const [rows] = await pool.query('SELECT id, role, full_name, is_active FROM users WHERE id = ?', [id]);
  return rows[0] || null;
}

async function findHashById(id, conn) {
  const [rows] = await (conn || pool).query('SELECT id, role, password_hash, is_active FROM users WHERE id = ?', [id]);
  return rows[0] || null;
}

async function emailExists(email, conn) {
  const [rows] = await run(conn).query('SELECT 1 FROM users WHERE email = ? LIMIT 1', [email]);
  return rows.length > 0;
}

async function controlNumberExists(controlNumber, conn) {
  const [rows] = await run(conn).query('SELECT 1 FROM students WHERE control_number = ? LIMIT 1', [controlNumber]);
  return rows.length > 0;
}

async function createUser(conn, { role, fullName, email, passwordHash }) {
  const [r] = await conn.query(
    'INSERT INTO users (role, full_name, email, password_hash) VALUES (?, ?, ?, ?)',
    [role, fullName, email, passwordHash]);
  return r.insertId;
}

const createStudent = (conn, { userId, controlNumber, schoolGroup }) =>
  conn.query('INSERT INTO students (user_id, control_number, school_group) VALUES (?, ?, ?)',
    [userId, controlNumber, schoolGroup]);

const createTeacher = (conn, { userId, workArea }) =>
  conn.query('INSERT INTO teachers (user_id, work_area) VALUES (?, ?)', [userId, workArea]);

async function getProfile(id) {
  const [rows] = await pool.query(
    `SELECT u.id, u.role, u.full_name, u.email, u.created_at,
            s.control_number, s.school_group, s.points_balance, s.points_earned,
            t.work_area
       FROM users u
       LEFT JOIN students s ON s.user_id = u.id
       LEFT JOIN teachers t ON t.user_id = u.id
      WHERE u.id = ?`, [id]);
  return rows[0] || null;
}

async function teacherStats(teacherId) {
  const [[g]] = await pool.query(
    `SELECT COUNT(DISTINCT g.id) AS groups_count, COUNT(gm.id) AS students_count
       FROM grupos g LEFT JOIN group_members gm ON gm.group_id = g.id WHERE g.teacher_id = ?`, [teacherId]);
  const [[p]] = await pool.query(
    `SELECT COALESCE(SUM(amount), 0) AS points_given FROM point_transactions
      WHERE teacher_id = ? AND type = 'asignacion'`, [teacherId]);
  const [[r]] = await pool.query(`SELECT COUNT(*) AS pending FROM redemptions WHERE status = 'pendiente'`);
  return { groups_count: g.groups_count, students_count: g.students_count,
           points_given: Number(p.points_given), pending_redemptions: r.pending };
}

module.exports = { findHashById, findByEmail, findAuthById, emailExists, controlNumberExists, createUser,
  createStudent, createTeacher, getProfile, teacherStats };
