const { pool, withTransaction } = require('../config/db');
const HttpError = require('../utils/HttpError');
const v = require('../utils/validators');
const codes = require('../utils/codes');
const rewardModel = require('../models/rewardModel');
const redemptionModel = require('../models/redemptionModel');
const pointsModel = require('../models/pointsModel');

const UUID_RE = /^[0-9a-fA-F-]{36}$/;

/**
 * Canje atómico. Orden de bloqueo constante (alumno -> recompensa) para evitar interbloqueos.
 * requestId funciona como llave de idempotencia: reenviar la misma operación devuelve el mismo canje
 * en lugar de descontar puntos otra vez.
 */
async function redeem(studentId, body) {
  const rewardId = v.int(body.rewardId, 'La recompensa', 1, 2147483647);
  const requestId = typeof body.requestId === 'string' && UUID_RE.test(body.requestId) ? body.requestId : null;

  return withTransaction(async (conn) => {
    const [[student]] = await conn.query('SELECT user_id, points_balance FROM students WHERE user_id = ? FOR UPDATE', [studentId]);
    if (!student) throw new HttpError(404, 'No se encontró tu perfil de alumno.');

    if (requestId) {
      const previous = await redemptionModel.findByRequest(studentId, requestId, conn);
      if (previous) return { ...previous, duplicated: true };
    }

    const reward = await rewardModel.getById(rewardId, conn, true);
    if (!reward || !reward.is_active) throw new HttpError(404, 'Esa recompensa no está disponible.');
    if (reward.stock < 1) throw new HttpError(409, 'Esta recompensa se agotó.');
    if (student.points_balance < reward.cost_points) {
      throw new HttpError(409, `Te faltan ${reward.cost_points - student.points_balance} puntos para canjear esta recompensa.`);
    }

    const [debit] = await conn.query(
      'UPDATE students SET points_balance = points_balance - ? WHERE user_id = ? AND points_balance >= ?',
      [reward.cost_points, studentId, reward.cost_points]);
    if (debit.affectedRows !== 1) throw new HttpError(409, 'No tienes puntos suficientes.');
    if (!(await rewardModel.takeOne(conn, reward.id))) throw new HttpError(409, 'Esta recompensa se agotó.');

    let code;
    for (let i = 0; i < 10; i++) {
      code = codes.redemptionCode();
      if (!(await redemptionModel.codeExists(code, conn))) break;
      code = null;
    }
    if (!code) throw new HttpError(500, 'No se pudo generar el código de canje. Inténtalo de nuevo.');

    const id = await redemptionModel.create(conn, {
      studentId, rewardId: reward.id, pointsSpent: reward.cost_points, code, requestId });
    await pointsModel.insert(conn, {
      studentId, type: 'canje', amount: -reward.cost_points, reason: `Canje: ${reward.name}`, redemptionId: id });
    return redemptionModel.findFullById(id, conn);
  });
}

async function findByCode(rawCode) {
  const code = typeof rawCode === 'string' ? rawCode.trim().toUpperCase() : '';
  if (!/^ECO-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) throw new HttpError(400, 'El código debe tener el formato ECO-XXXX-XXXX.');
  const found = await redemptionModel.findFullByCode(code);
  if (!found) throw new HttpError(404, 'No existe ningún canje con ese código.');
  return found;
}

async function deliver(teacherId, redemptionId) {
  const id = v.int(redemptionId, 'El canje', 1, 2147483647);
  // UPDATE condicionado a status = 'pendiente': un código ya usado no puede entregarse dos veces.
  const done = await redemptionModel.markDelivered(id, teacherId);
  const current = await redemptionModel.findFullById(id);
  if (!current) throw new HttpError(404, 'No se encontró ese canje.');
  if (!done) throw new HttpError(409, `Este canje ya está ${current.status === 'entregado' ? 'entregado' : 'cancelado'} y no puede entregarse de nuevo.`);
  return current;
}

/**
 * Cancela UN canje pendiente dentro de una transacción ya abierta: devuelve puntos y existencia
 * y deja constancia en el historial (movimiento "reembolso"). Lo reutilizan la cancelación manual,
 * la eliminación de recompensas y la eliminación de cuentas.
 */
async function cancelInTx(conn, r, reason) {
  const [marked] = await redemptionModel.markCancelled(conn, r.id);
  if (marked.affectedRows !== 1) throw new HttpError(409, 'Este canje ya no está pendiente.');   // nada se reembolsa dos veces
  // El reembolso devuelve puntos disponibles, pero no cambia los puntos acumulados (ranking).
  await conn.query('UPDATE students SET points_balance = points_balance + ? WHERE user_id = ?', [r.points_spent, r.student_id]);
  await rewardModel.putBackOne(conn, r.reward_id);
  await pointsModel.insert(conn, {
    studentId: r.student_id, type: 'reembolso', amount: r.points_spent,
    reason: reason || `Canje cancelado (${r.code})`, redemptionId: r.id });
}

/** Cancela un canje pendiente y devuelve puntos y existencia. */
async function cancel(redemptionId) {
  const id = v.int(redemptionId, 'El canje', 1, 2147483647);
  return withTransaction(async (conn) => {
    const r = await redemptionModel.lockById(id, conn);
    if (!r) throw new HttpError(404, 'No se encontró ese canje.');
    if (r.status !== 'pendiente') throw new HttpError(409, `Este canje ya está ${r.status} y no puede cancelarse.`);
    await cancelInTx(conn, r);
    return redemptionModel.findFullById(id, conn);
  });
}

/** El alumno cancela SU PROPIO canje pendiente: devuelve puntos y existencia en una sola transacción. */
async function cancelOwn(studentId, redemptionId) {
  const id = v.int(redemptionId, 'El canje', 1, 2147483647);
  return withTransaction(async (conn) => {
    // Bloqueo de la fila + filtro por alumno: una petición repetida espera y luego ve el canje ya cancelado.
    const r = await redemptionModel.lockOwnedById(id, studentId, conn);
    if (!r) throw new HttpError(404, 'No se encontró ese canje entre tus canjes.');   // también si es de otro alumno
    if (r.status !== 'pendiente') {
      throw new HttpError(409, r.status === 'entregado' ? 'Este canje ya fue entregado y no puede cancelarse.' : 'Este canje ya estaba cancelado.');
    }
    await cancelInTx(conn, r, `Canje cancelado por el alumno (${r.code})`);
    return redemptionModel.findFullById(id, conn);
  });
}

module.exports = { redeem, findByCode, deliver, cancel, cancelOwn, cancelInTx };
