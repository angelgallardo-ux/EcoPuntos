const fs = require('fs');
const path = require('path');
const HttpError = require('../utils/HttpError');
const v = require('../utils/validators');
const { withTransaction } = require('../config/db');
const rewardModel = require('../models/rewardModel');
const redemptionModel = require('../models/redemptionModel');
const redemptionService = require('./redemptionService');
const { UPLOAD_DIR } = require('../middleware/upload');

const removeUpload = (url) => {
  if (url && url.startsWith('/uploads/')) fs.unlink(path.join(UPLOAD_DIR, path.basename(url)), () => {});
};

function parse(body) {
  return {
    name: v.text(body.name, 'El nombre', 3, 80),
    description: v.text(body.description, 'La descripción', 0, 500, { optional: true }) || '',
    costPoints: v.int(body.costPoints, 'El costo en puntos', 1, 100000),
    stock: v.int(body.stock, 'Las existencias', 0, 100000),
    isActive: body.isActive === undefined ? true : v.bool(body.isActive),
  };
}

async function create(body, file, teacherId) {
  const data = parse(body);
  if (await rewardModel.nameTaken(data.name, 0)) throw new HttpError(409, 'Ya existe una recompensa con ese nombre.');
  const id = await rewardModel.create({ ...data, imageUrl: file ? `/uploads/${file.filename}` : null, createdBy: teacherId });
  return rewardModel.getById(id);
}

async function update(rawId, body, file) {
  const id = v.int(rawId, 'La recompensa', 1, 2147483647);
  const existing = await rewardModel.getById(id);
  if (!existing || existing.is_deleted) throw new HttpError(404, 'No se encontró esa recompensa.');
  const data = parse(body);
  if (await rewardModel.nameTaken(data.name, id)) throw new HttpError(409, 'Ya existe otra recompensa con ese nombre.');
  const imageUrl = file ? `/uploads/${file.filename}` : existing.image_url;
  await rewardModel.update(id, { ...data, imageUrl });
  if (file) removeUpload(existing.image_url);
  return rewardModel.getById(id);
}

async function setActive(rawId, isActive) {
  const id = v.int(rawId, 'La recompensa', 1, 2147483647);
  const current = await rewardModel.getById(id);
  if (!current || current.is_deleted) throw new HttpError(404, 'No se encontró esa recompensa.');
  await rewardModel.setActive(id, v.bool(isActive));
  return rewardModel.getById(id);
}

/** Una recompensa sin dueño (creada antes de esta función o cuyo maestro eliminó su cuenta) la puede eliminar cualquier maestro. */
const canDelete = (reward, teacherId) => reward.created_by === null || reward.created_by === teacherId;

/**
 * Elimina una recompensa.
 *  - Los canjes PENDIENTES se cancelan y se reembolsan los puntos a cada alumno.
 *  - Sin canjes asociados: se borra la fila. Con canjes (entregados, cancelados...): borrado lógico,
 *    para que los historiales de los alumnos sigan intactos.
 */
async function remove(teacherId, rawId) {
  const id = v.int(rawId, 'La recompensa', 1, 2147483647);
  const result = await withTransaction(async (conn) => {
    const reward = await rewardModel.getById(id, conn, true);
    if (!reward || reward.is_deleted) throw new HttpError(404, 'No se encontró esa recompensa.');
    if (!canDelete(reward, teacherId)) throw new HttpError(403, 'Solo el maestro que creó esta recompensa puede eliminarla.');

    const pending = await redemptionModel.lockPendingByReward(conn, id);
    for (const r of pending) await redemptionService.cancelInTx(conn, r, `Recompensa eliminada: ${reward.name} (${r.code})`);

    if ((await redemptionModel.countByReward(conn, id)) === 0) {
      await rewardModel.hardDelete(conn, id);
      return { name: reward.name, archived: false, refunded: 0, image: reward.image_url };
    }
    await rewardModel.softDelete(conn, id);
    return { name: reward.name, archived: true, refunded: pending.length, image: null };
  });
  removeUpload(result.image);   // solo si se borró la fila; ya con la transacción confirmada
  return result;
}

module.exports = { create, update, setActive, remove, canDelete, removeUpload };
