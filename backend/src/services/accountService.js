const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { withTransaction } = require('../config/db');
const HttpError = require('../utils/HttpError');
const userModel = require('../models/userModel');
const redemptionModel = require('../models/redemptionModel');
const redemptionService = require('./redemptionService');

/**
 * Eliminación de cuenta (requiere la contraseña actual).
 *
 * ALUMNO  -> se ANONIMIZA (no se borra la fila): sus historiales de puntos y canjes deben conservarse y las
 *            claves foráneas los ligan a su usuario. Se borran nombre, correo, número de control y contraseña,
 *            se le saca del grupo y se cancelan (con reembolso) sus canjes pendientes. La cuenta queda
 *            inactiva, así que la sesión deja de ser válida de inmediato y no aparece en los rankings.
 * MAESTRO -> se ELIMINA. Sus grupos se eliminan con él (los alumnos quedan sin grupo pero conservan sus puntos);
 *            historiales y canjes entregados conservan su registro sin el nombre del maestro (SET NULL);
 *            las recompensas que creó quedan sin dueño (cualquier maestro puede administrarlas).
 * Todo ocurre en una sola transacción: o se completa entero o no cambia nada.
 */
async function deleteAccount(user, password) {
  if (typeof password !== 'string' || !password) throw new HttpError(400, 'Escribe tu contraseña para confirmar.');
  const row = await userModel.findHashById(user.id);
  if (!row || !row.is_active) throw new HttpError(401, 'Tu sesión ya no es válida.');
  if (!(await bcrypt.compare(password, row.password_hash))) throw new HttpError(403, 'La contraseña no es correcta. No se eliminó nada.');

  await withTransaction(async (conn) => {
    const locked = await userModel.findHashById(user.id, conn);   // revalida dentro de la transacción
    if (!locked || !locked.is_active) throw new HttpError(401, 'Tu sesión ya no es válida.');

    if (locked.role === 'alumno') {
      await conn.query('SELECT user_id FROM students WHERE user_id = ? FOR UPDATE', [user.id]);
      const pending = await redemptionModel.lockPendingByStudent(conn, user.id);
      for (const r of pending) await redemptionService.cancelInTx(conn, r, `Cuenta eliminada: canje cancelado (${r.code})`);
      await conn.query('DELETE FROM group_members WHERE student_id = ?', [user.id]);
      await conn.query(
        `UPDATE users SET full_name = 'Alumno eliminado', email = CONCAT('eliminado-', id, '@eliminado.invalid'),
                password_hash = ?, is_active = 0, deleted_at = NOW() WHERE id = ?`,
        [`!${crypto.randomBytes(24).toString('hex')}`, user.id]);   // "!" nunca es un hash bcrypt válido
      await conn.query(`UPDATE students SET control_number = CONCAT('ELIM-', user_id), school_group = '—' WHERE user_id = ?`, [user.id]);
    } else {
      await conn.query('DELETE FROM grupos WHERE teacher_id = ?', [user.id]);   // las membresías se eliminan en cascada
      await conn.query('DELETE FROM users WHERE id = ?', [user.id]);            // teachers en cascada; resto SET NULL
    }
  });
}

module.exports = { deleteAccount };
