const { pool } = require('../config/db');

function listWhere({ search, onlyActive }) {
  const conds = ['r.is_deleted = 0']; const params = [];   // las recompensas eliminadas nunca se listan
  if (onlyActive) conds.push('r.is_active = 1');
  if (search) { conds.push('(r.name LIKE ? OR r.description LIKE ?)'); params.push(`%${search}%`, `%${search}%`); }
  return { where: `WHERE ${conds.join(' AND ')}`, params };
}

async function list({ search, onlyActive, limit, offset }) {
  const { where, params } = listWhere({ search, onlyActive });
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM rewards r ${where}`, params);
  const [rows] = await pool.query(
    `SELECT r.id, r.name, r.description, r.image_url, r.cost_points, r.stock, r.is_active, r.created_by, r.created_at,
            cu.full_name AS created_by_name
       FROM rewards r LEFT JOIN users cu ON cu.id = r.created_by
       ${where} ORDER BY r.is_active DESC, r.cost_points ASC, r.name ASC LIMIT ? OFFSET ?`,
    [...params, limit, offset]);
  return { rows, total };
}

async function getById(id, conn, lock = false) {
  const [rows] = await (conn || pool).query(`SELECT * FROM rewards WHERE id = ? ${lock ? 'FOR UPDATE' : ''}`, [id]);
  return rows[0] || null;
}

async function nameTaken(name, exceptId) {
  const [rows] = await pool.query('SELECT 1 FROM rewards WHERE name = ? AND id <> ? AND is_deleted = 0 LIMIT 1', [name, exceptId || 0]);
  return rows.length > 0;
}

async function create({ name, description, imageUrl, costPoints, stock, isActive, createdBy }) {
  const [r] = await pool.query(
    'INSERT INTO rewards (name, description, image_url, cost_points, stock, is_active, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [name, description, imageUrl, costPoints, stock, isActive ? 1 : 0, createdBy]);
  return r.insertId;
}

const update = (id, { name, description, imageUrl, costPoints, stock, isActive }) =>
  pool.query(
    'UPDATE rewards SET name = ?, description = ?, image_url = ?, cost_points = ?, stock = ?, is_active = ? WHERE id = ?',
    [name, description, imageUrl, costPoints, stock, isActive ? 1 : 0, id]);

const setActive = (id, isActive) => pool.query('UPDATE rewards SET is_active = ? WHERE id = ?', [isActive ? 1 : 0, id]);

/** Resta 1 existencia solo si aún hay (protección extra contra stock negativo). */
async function takeOne(conn, id) {
  const [r] = await conn.query('UPDATE rewards SET stock = stock - 1 WHERE id = ? AND stock > 0', [id]);
  return r.affectedRows === 1;
}
const putBackOne = (conn, id) => conn.query('UPDATE rewards SET stock = stock + 1 WHERE id = ?', [id]);

const hardDelete = (conn, id) => conn.query('DELETE FROM rewards WHERE id = ?', [id]);
/** Borrado lógico: conserva la fila para que los historiales de canjes sigan mostrando la recompensa. */
const softDelete = (conn, id) => conn.query('UPDATE rewards SET is_deleted = 1, is_active = 0, stock = 0 WHERE id = ?', [id]);

module.exports = { hardDelete, softDelete, list, getById, nameTaken, create, update, setActive, takeOne, putBackOne };
