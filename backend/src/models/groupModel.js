const { pool } = require('../config/db');
const run = (conn) => conn || pool;

const GROUP_SELECT = `
  SELECT g.id, g.name, g.description, g.max_members, g.invite_code, g.created_at,
    (SELECT COUNT(*) FROM group_members gm WHERE gm.group_id = g.id) AS members_count,
    (SELECT COALESCE(SUM(s.points_earned), 0) FROM group_members gm
       JOIN students s ON s.user_id = gm.student_id WHERE gm.group_id = g.id) AS total_points
  FROM grupos g`;

async function listByTeacher(teacherId) {
  const [rows] = await pool.query(`${GROUP_SELECT} WHERE g.teacher_id = ? ORDER BY g.created_at DESC, g.id DESC`, [teacherId]);
  return rows;
}

async function getOwned(groupId, teacherId, conn) {
  const [rows] = await run(conn).query(`${GROUP_SELECT} WHERE g.id = ? AND g.teacher_id = ?`, [groupId, teacherId]);
  return rows[0] || null;
}

async function inviteCodeExists(code, conn) {
  const [rows] = await run(conn).query('SELECT 1 FROM grupos WHERE invite_code = ? LIMIT 1', [code]);
  return rows.length > 0;
}

async function nameTaken(teacherId, name, exceptId, conn) {
  const [rows] = await run(conn).query(
    'SELECT 1 FROM grupos WHERE teacher_id = ? AND name = ? AND id <> ? LIMIT 1', [teacherId, name, exceptId || 0]);
  return rows.length > 0;
}

async function create(conn, { teacherId, name, description, maxMembers, code }) {
  const [r] = await conn.query(
    'INSERT INTO grupos (teacher_id, name, description, max_members, invite_code) VALUES (?, ?, ?, ?, ?)',
    [teacherId, name, description, maxMembers, code]);
  return r.insertId;
}

const update = (conn, id, { name, description, maxMembers }) =>
  conn.query('UPDATE grupos SET name = ?, description = ?, max_members = ? WHERE id = ?',
    [name, description, maxMembers, id]);

const setInviteCode = (conn, id, code) => conn.query('UPDATE grupos SET invite_code = ? WHERE id = ?', [code, id]);

async function members(groupId, { search, limit, offset }) {
  const like = `%${search}%`;
  const where = search ? 'AND (u.full_name LIKE ? OR s.control_number LIKE ?)' : '';
  const params = search ? [groupId, like, like] : [groupId];
  const base = `FROM group_members gm
      JOIN students s ON s.user_id = gm.student_id
      JOIN users u ON u.id = s.user_id
     WHERE gm.group_id = ? ${where}`;
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total ${base}`, params);
  const [rows] = await pool.query(
    `SELECT u.id, u.full_name, u.email, s.control_number, s.school_group,
            s.points_balance, s.points_earned, gm.joined_at
       ${base} ORDER BY u.full_name LIMIT ? OFFSET ?`, [...params, limit, offset]);
  return { rows, total };
}

async function isMember(groupId, studentId, conn, lock = false) {
  const [rows] = await run(conn).query(
    `SELECT id FROM group_members WHERE group_id = ? AND student_id = ? ${lock ? 'FOR UPDATE' : ''}`, [groupId, studentId]);
  return rows.length > 0;
}

async function removeMember(groupId, studentId) {
  const [r] = await pool.query('DELETE FROM group_members WHERE group_id = ? AND student_id = ?', [groupId, studentId]);
  return r.affectedRows;
}

// --- Lado del alumno ---
async function membershipOfStudent(studentId, conn, lock = false) {
  const [rows] = await run(conn).query(
    `SELECT group_id FROM group_members WHERE student_id = ? ${lock ? 'FOR UPDATE' : ''}`, [studentId]);
  return rows[0] || null;
}

async function lockByInviteCode(code, conn) {
  const [rows] = await conn.query('SELECT id, name, max_members FROM grupos WHERE invite_code = ? FOR UPDATE', [code]);
  return rows[0] || null;
}

async function countMembers(groupId, conn) {
  const [[{ n }]] = await conn.query('SELECT COUNT(*) AS n FROM group_members WHERE group_id = ?', [groupId]);
  return n;
}

const addMember = (conn, groupId, studentId) =>
  conn.query('INSERT INTO group_members (group_id, student_id) VALUES (?, ?)', [groupId, studentId]);

async function groupOfStudent(studentId) {
  const [rows] = await pool.query(
    `SELECT g.id, g.name, g.description, g.max_members, gm.joined_at,
            t.full_name AS teacher_name, t.email AS teacher_email, tt.work_area AS teacher_area,
            (SELECT COUNT(*) FROM group_members x WHERE x.group_id = g.id) AS members_count,
            (SELECT COALESCE(SUM(s.points_earned), 0) FROM group_members x
               JOIN students s ON s.user_id = x.student_id WHERE x.group_id = g.id) AS total_points
       FROM group_members gm
       JOIN grupos g ON g.id = gm.group_id
       JOIN users t ON t.id = g.teacher_id
       JOIN teachers tt ON tt.user_id = t.id
      WHERE gm.student_id = ?`, [studentId]);
  return rows[0] || null;
}

async function memberNames(groupId) {
  const [rows] = await pool.query(
    `SELECT u.id, u.full_name, s.school_group, s.points_earned
       FROM group_members gm JOIN students s ON s.user_id = gm.student_id JOIN users u ON u.id = s.user_id
      WHERE gm.group_id = ? ORDER BY u.full_name`, [groupId]);
  return rows;
}

/** Bloquea la fila del grupo (mismo orden de bloqueo que unirse a un grupo) solo si es del maestro. */
async function lockOwned(conn, groupId, teacherId) {
  const [rows] = await conn.query('SELECT id, name FROM grupos WHERE id = ? AND teacher_id = ? FOR UPDATE', [groupId, teacherId]);
  return rows[0] || null;
}
const removeAllMembers = (conn, groupId) => conn.query('DELETE FROM group_members WHERE group_id = ?', [groupId]);
async function deleteOwned(conn, groupId, teacherId) {
  const [r] = await conn.query('DELETE FROM grupos WHERE id = ? AND teacher_id = ?', [groupId, teacherId]);
  return r.affectedRows === 1;
}

module.exports = { lockOwned, removeAllMembers, deleteOwned, listByTeacher, getOwned, inviteCodeExists, nameTaken, create, update, setInviteCode, members,
  isMember, removeMember, membershipOfStudent, lockByInviteCode, countMembers, addMember, groupOfStudent, memberNames };
