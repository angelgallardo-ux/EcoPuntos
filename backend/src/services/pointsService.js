const { withTransaction } = require('../config/db');
const HttpError = require('../utils/HttpError');
const v = require('../utils/validators');
const groupModel = require('../models/groupModel');
const pointsModel = require('../models/pointsModel');
const settingsModel = require('../models/settingsModel');

/**
 * Asigna puntos a UN alumno. Los grupos nunca reciben puntos.
 * Reglas validadas en servidor: el grupo debe ser del maestro y el alumno debe ser miembro.
 */
async function assign(teacherId, groupId, body) {
  const gid = v.int(groupId, 'El grupo', 1, 2147483647);
  const studentId = v.int(body.studentId, 'El alumno', 1, 2147483647);
  const maxPoints = await settingsModel.getInt('max_points_per_assignment', 500);
  const amount = v.int(body.amount, 'La cantidad de puntos', 1, maxPoints);
  const reason = v.text(body.reason, 'El motivo', 3, 255);

  return withTransaction(async (conn) => {
    const group = await groupModel.getOwned(gid, teacherId, conn);
    if (!group) throw new HttpError(403, 'Solo puedes asignar puntos en tus propios grupos.');
    if (!(await groupModel.isMember(gid, studentId, conn, true))) {
      throw new HttpError(403, 'Ese alumno no pertenece al grupo seleccionado.');
    }
    await pointsModel.credit(conn, studentId, amount);
    await pointsModel.insert(conn, { studentId, teacherId, groupId: gid, type: 'asignacion', amount, reason });
    return { studentId, amount };
  });
}

/**
 * Resta puntos a UN alumno. Se registra como un movimiento independiente y negativo
 * (el historial anterior no se modifica). El saldo nunca puede quedar por debajo de cero.
 */
async function deduct(teacherId, groupId, body) {
  const gid = v.int(groupId, 'El grupo', 1, 2147483647);
  const studentId = v.int(body.studentId, 'El alumno', 1, 2147483647);
  const amount = v.int(body.amount, 'La cantidad de puntos', 1, 1000000);
  const reason = v.text(body.reason, 'El motivo', 3, 255);

  return withTransaction(async (conn) => {
    const group = await groupModel.getOwned(gid, teacherId, conn);
    if (!group) throw new HttpError(403, 'Solo puedes restar puntos en tus propios grupos.');
    if (!(await groupModel.isMember(gid, studentId, conn, true))) {
      throw new HttpError(403, 'Ese alumno no pertenece al grupo seleccionado.');
    }
    const student = await pointsModel.lockBalance(conn, studentId);
    if (!student) throw new HttpError(404, 'No se encontró al alumno.');
    if (amount > student.points_balance) {
      throw new HttpError(409, `El alumno solo tiene ${student.points_balance} puntos disponibles; no se pueden restar ${amount}.`);
    }
    if (!(await pointsModel.debit(conn, studentId, amount))) throw new HttpError(409, 'No se pudo restar: el saldo no alcanza.');
    await pointsModel.insert(conn, { studentId, teacherId, groupId: gid, type: 'resta', amount: -amount, reason });
    return { studentId, amount, balance: student.points_balance - amount };
  });
}

module.exports = { assign, deduct };
