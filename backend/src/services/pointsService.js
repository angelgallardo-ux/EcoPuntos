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

module.exports = { assign };
