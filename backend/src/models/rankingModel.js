const { pool } = require('../config/db');

// Los rankings usan los puntos ACUMULADOS (points_earned): canjear una recompensa no te baja de posición.
// El puntaje de un grupo es la suma de los puntos acumulados de sus integrantes (se calcula en cada consulta).

async function students({ search, schoolGroup, limit, offset }) {
  const conds = []; const params = [];
  if (schoolGroup) { conds.push('r.school_group = ?'); params.push(schoolGroup); }
  if (search) { conds.push('r.full_name LIKE ?'); params.push(`%${search}%`); }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const inner = `(SELECT u.id AS user_id, u.full_name, s.school_group, s.points_earned AS points,
                         RANK() OVER (ORDER BY s.points_earned DESC) AS pos
                    FROM students s JOIN users u ON u.id = s.user_id WHERE u.is_active = 1) r`;
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM ${inner} ${where}`, params);
  const [rows] = await pool.query(
    `SELECT r.* FROM ${inner} ${where} ORDER BY r.pos ASC, r.full_name ASC LIMIT ? OFFSET ?`,
    [...params, limit, offset]);
  return { rows, total };
}

async function groups({ search, limit, offset }) {
  const where = search ? 'WHERE r.name LIKE ?' : '';
  const params = search ? [`%${search}%`] : [];
  const inner = `(SELECT g.id, g.name, t.full_name AS teacher_name, COUNT(gm.id) AS members_count,
                         COALESCE(SUM(s.points_earned), 0) AS points,
                         RANK() OVER (ORDER BY COALESCE(SUM(s.points_earned), 0) DESC) AS pos
                    FROM grupos g
                    JOIN users t ON t.id = g.teacher_id
                    LEFT JOIN group_members gm ON gm.group_id = g.id
                    LEFT JOIN students s ON s.user_id = gm.student_id
                   GROUP BY g.id, g.name, t.full_name) r`;
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM ${inner} ${where}`, params);
  const [rows] = await pool.query(
    `SELECT r.* FROM ${inner} ${where} ORDER BY r.pos ASC, r.name ASC LIMIT ? OFFSET ?`, [...params, limit, offset]);
  return { rows, total };
}

async function schoolGroups() {
  const [rows] = await pool.query('SELECT DISTINCT s.school_group FROM students s JOIN users u ON u.id = s.user_id WHERE u.is_active = 1 ORDER BY s.school_group');
  return rows.map((r) => r.school_group);
}

module.exports = { students, groups, schoolGroups };
