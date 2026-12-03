const asyncHandler = require('../utils/asyncHandler');
const v = require('../utils/validators');
const rewardModel = require('../models/rewardModel');
const redemptionModel = require('../models/redemptionModel');
const rewardService = require('../services/rewardService');
const redemptionService = require('../services/redemptionService');

// Si la validación falla después de subir la imagen, se borra el archivo huérfano.
const withUploadCleanup = (fn) => asyncHandler(async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    if (req.file) rewardService.removeUpload(`/uploads/${req.file.filename}`);
    throw err;
  }
});

exports.listRewards = asyncHandler(async (req, res) => {
  const p = v.pageParams(req.query);
  const { rows, total } = await rewardModel.list({ search: v.searchParam(req.query.search), onlyActive: false, limit: p.size, offset: p.offset });
  res.json(v.paged(rows, total, p));
});

exports.createReward = withUploadCleanup(async (req, res) => res.status(201).json(await rewardService.create(req.body, req.file)));
exports.updateReward = withUploadCleanup(async (req, res) => res.json(await rewardService.update(req.params.id, req.body, req.file)));
exports.setRewardActive = asyncHandler(async (req, res) => res.json(await rewardService.setActive(req.params.id, req.body.isActive)));

exports.listRedemptions = asyncHandler(async (req, res) => {
  const p = v.pageParams(req.query);
  const status = ['pendiente', 'entregado', 'cancelado'].includes(req.query.status) ? req.query.status : '';
  const { rows, total } = await redemptionModel.search({ search: v.searchParam(req.query.search), status, limit: p.size, offset: p.offset });
  res.json(v.paged(rows, total, p));
});

exports.redemptionByCode = asyncHandler(async (req, res) => res.json(await redemptionService.findByCode(req.params.code)));
exports.deliver = asyncHandler(async (req, res) => res.json(await redemptionService.deliver(req.user.id, req.params.id)));
exports.cancel = asyncHandler(async (req, res) => res.json(await redemptionService.cancel(req.params.id)));
