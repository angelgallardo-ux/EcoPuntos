const fs = require('fs');
const path = require('path');
const HttpError = require('../utils/HttpError');
const v = require('../utils/validators');
const rewardModel = require('../models/rewardModel');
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

async function create(body, file) {
  const data = parse(body);
  if (await rewardModel.nameTaken(data.name, 0)) throw new HttpError(409, 'Ya existe una recompensa con ese nombre.');
  const id = await rewardModel.create({ ...data, imageUrl: file ? `/uploads/${file.filename}` : null });
  return rewardModel.getById(id);
}

async function update(rawId, body, file) {
  const id = v.int(rawId, 'La recompensa', 1, 2147483647);
  const existing = await rewardModel.getById(id);
  if (!existing) throw new HttpError(404, 'No se encontró esa recompensa.');
  const data = parse(body);
  if (await rewardModel.nameTaken(data.name, id)) throw new HttpError(409, 'Ya existe otra recompensa con ese nombre.');
  const imageUrl = file ? `/uploads/${file.filename}` : existing.image_url;
  await rewardModel.update(id, { ...data, imageUrl });
  if (file) removeUpload(existing.image_url);
  return rewardModel.getById(id);
}

async function setActive(rawId, isActive) {
  const id = v.int(rawId, 'La recompensa', 1, 2147483647);
  if (!(await rewardModel.getById(id))) throw new HttpError(404, 'No se encontró esa recompensa.');
  await rewardModel.setActive(id, v.bool(isActive));
  return rewardModel.getById(id);
}

module.exports = { create, update, setActive, removeUpload };
