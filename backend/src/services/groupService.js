const { pool, withTransaction } = require('../config/db');
const HttpError = require('../utils/HttpError');
const v = require('../utils/validators');
const codes = require('../utils/codes');
const groupModel = require('../models/groupModel');
const settingsModel = require('../models/settingsModel');

async function uniqueInviteCode(conn) {
  for (let i = 0; i < 10; i++) {
    const code = codes.inviteCode();
    if (!(await groupModel.inviteCodeExists(code, conn))) return code;
  }
  throw new HttpError(500, 'No se pudo generar un código único. Inténtalo de nuevo.');
}

async function parseGroupInput(body) {
  const maxCap = await settingsModel.getInt('max_group_capacity', 100);
  return {
    name: v.text(body.name, 'El nombre del grupo', 3, 60),
    description: v.text(body.description, 'La descripción', 0, 255, { optional: true }),
    maxMembers: v.int(body.maxMembers, 'La capacidad máxima', 1, maxCap),
  };
}

async function ownedOr404(groupId, teacherId, conn) {
  const id = v.int(groupId, 'El grupo', 1, 2147483647);
  const group = await groupModel.getOwned(id, teacherId, conn);
  // Misma respuesta para "no existe" y "no es tuyo": no se revela si el grupo existe.
  if (!group) throw new HttpError(404, 'No se encontró ese grupo entre tus grupos.');
  return group;
}

async function create(teacherId, body) {
  const data = await parseGroupInput(body);
  return withTransaction(async (conn) => {
    if (await groupModel.nameTaken(teacherId, data.name, 0, conn)) {
      throw new HttpError(409, 'Ya tienes un grupo con ese nombre.');
    }
    const code = await uniqueInviteCode(conn);
    const id = await groupModel.create(conn, { teacherId, ...data, code });
    return groupModel.getOwned(id, teacherId, conn);
  });
}

async function update(teacherId, groupId, body) {
  const data = await parseGroupInput(body);
  return withTransaction(async (conn) => {
    const group = await ownedOr404(groupId, teacherId, conn);
    if (await groupModel.nameTaken(teacherId, data.name, group.id, conn)) {
      throw new HttpError(409, 'Ya tienes otro grupo con ese nombre.');
    }
    // Reducir la capacidad por debajo de los integrantes actuales NO expulsa a nadie:
    // solo bloquea nuevas altas (ver join()).
    await groupModel.update(conn, group.id, data);
    return groupModel.getOwned(group.id, teacherId, conn);
  });
}

async function regenerateCode(teacherId, groupId) {
  return withTransaction(async (conn) => {
    const group = await ownedOr404(groupId, teacherId, conn);
    const code = await uniqueInviteCode(conn);
    await groupModel.setInviteCode(conn, group.id, code);
    return groupModel.getOwned(group.id, teacherId, conn);
  });
}

async function removeMember(teacherId, groupId, studentId) {
  const group = await ownedOr404(groupId, teacherId);
  const sid = v.int(studentId, 'El alumno', 1, 2147483647);
  // Solo se borra la membresía: puntos e historial del alumno permanecen intactos.
  const removed = await groupModel.removeMember(group.id, sid);
  if (!removed) throw new HttpError(404, 'Ese alumno no pertenece al grupo.');
}

/**
 * Elimina un grupo completo. Los alumnos solo se desvinculan: sus cuentas, puntos e historiales no se tocan.
 * Los movimientos de puntos que mencionaban al grupo se conservan (point_transactions.group_id pasa a NULL por la FK).
 */
async function remove(teacherId, groupId) {
  const gid = v.int(groupId, 'El grupo', 1, 2147483647);
  return withTransaction(async (conn) => {
    // Misma respuesta si no existe o es de otro maestro: no se revela la existencia de grupos ajenos.
    const group = await groupModel.lockOwned(conn, gid, teacherId);
    if (!group) throw new HttpError(404, 'No se encontró ese grupo entre tus grupos.');
    const expelled = await groupModel.countMembers(group.id, conn);
    await groupModel.removeAllMembers(conn, group.id);
    if (!(await groupModel.deleteOwned(conn, group.id, teacherId))) {
      throw new HttpError(409, 'No se pudo eliminar el grupo. Inténtalo de nuevo.');
    }
    return { name: group.name, expelled };
  });
}

async function join(studentId, rawCode) {
  const code = typeof rawCode === 'string' ? rawCode.trim().toUpperCase() : '';
  if (!/^[A-Z0-9]{8}$/.test(code)) throw new HttpError(400, 'El código de invitación debe tener 8 caracteres.');
  return withTransaction(async (conn) => {
    if (await groupModel.membershipOfStudent(studentId, conn, true)) {
      throw new HttpError(409, 'Ya perteneces a un grupo. Pide a tu maestro que te elimine antes de unirte a otro.');
    }
    // El bloqueo de la fila del grupo evita que dos alumnos ocupen a la vez el último lugar.
    const group = await groupModel.lockByInviteCode(code, conn);
    if (!group) throw new HttpError(404, 'El código de invitación no es válido o ya fue reemplazado.');
    const count = await groupModel.countMembers(group.id, conn);
    if (count >= group.max_members) throw new HttpError(409, 'Este grupo ya alcanzó su capacidad máxima.');
    await groupModel.addMember(conn, group.id, studentId);
    return { id: group.id, name: group.name };
  });
}

async function myGroup(studentId) {
  const group = await groupModel.groupOfStudent(studentId);
  if (!group) return null;
  group.members = await groupModel.memberNames(group.id);
  return group;
}

async function membersOf(teacherId, groupId, params) {
  const group = await ownedOr404(groupId, teacherId);
  const { rows, total } = await groupModel.members(group.id, params);
  return { group, rows, total };
}

module.exports = { create, update, regenerateCode, removeMember, remove, join, myGroup, membersOf, ownedOr404 };
