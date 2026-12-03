const { pool } = require('../config/db');

function listWhere({ search, onlyActive }) {
  const conds = []; const params = [];
  if (onlyActive) conds.push('is_active = 1');
  if (search) { conds.push('(name LIKE ? OR description LIKE ?)'); params.push(`%${search}%`, `%${search}%`); }
  return { where: conds.length ? `WHERE ${conds.join(' AND ')}` : '', params };
}

async function list({ search, onlyActive, limit, offset }) {
  const { where, params } = listWhere({ search, onlyActive });
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM rewards ${where}`, params);
  const [rows] = await pool.query(
    `SELECT id, name, description, image_url, cost_points, stock, is_active, created_at
       FROM rewards ${where} ORDER BY is_active DESC, cost_points ASC, name ASC LIMIT ? OFFSET ?`,
    [...params, limit, offset]);
  return { rows, total };
}

async function getById(id, conn, lock = false) {
  const [rows] = await (conn || pool).query(`SELECT * FROM rewards WHERE id = ? ${lock ? 'FOR UPDATE' : ''}`, [id]);
  return rows[0] || null;
}

async function nameTaken(name, exceptId) {
  const [rows] = await pool.query('SELECT 1 FROM rewards WHERE name = ? AND id <> ? LIMIT 1', [name, exceptId || 0]);
  return rows.length > 0;
}

async function create({ name, description, imageUrl, costPoints, stock, isActive }) {
  const [r] = await pool.query(
    'INSERT INTO rewards (name, description, image_url, cost_points, stock, is_active) VALUES (?, ?, ?, ?, ?, ?)',
    [name, description, imageUrl, costPoints, stock, isActive ? 1 : 0]);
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

module.exports = { list, getById, nameTaken, create, update, setActive, takeOne, putBackOne };
