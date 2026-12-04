const asyncHandler = require('../utils/asyncHandler');
const v = require('../utils/validators');
const userModel = require('../models/userModel');
const pointsModel = require('../models/pointsModel');
const rewardModel = require('../models/rewardModel');
const redemptionModel = require('../models/redemptionModel');
const redemptionService = require('../services/redemptionService');
const groupService = require('../services/groupService');

exports.dashboard = asyncHandler(async (req, res) => {
  const profile = await userModel.getProfile(req.user.id);
  const recent = await pointsModel.recentAssignments(req.user.id, 5);
  res.json({
    profile,
    stats: { balance: profile.points_balance, earned: profile.points_earned, spent: profile.points_earned - profile.points_balance },
    recent,
  });
});

exports.rewards = asyncHandler(async (req, res) => {
  const p = v.pageParams(req.query, 9, 24);
  const { rows, total } = await rewardModel.list({ search: v.searchParam(req.query.search), onlyActive: true, limit: p.size, offset: p.offset });
  const items = rows.map(({ created_by, created_by_name, ...r }) => r);
  res.json(v.paged(items, total, p));
});

exports.redeem = asyncHandler(async (req, res) => {
  const redemption = await redemptionService.redeem(req.user.id, req.body);
  res.status(redemption.duplicated ? 200 : 201).json(redemption);
});

exports.redemptions = asyncHandler(async (req, res) => {
  const p = v.pageParams(req.query);
  const { rows, total } = await redemptionModel.listByStudent(req.user.id, p.size, p.offset);
  res.json(v.paged(rows, total, p));
});

exports.cancelRedemption = asyncHandler(async (req, res) => {
  const r = await redemptionService.cancelOwn(req.user.id, req.params.id);
  res.json({ message: `Canje cancelado. Se devolvieron ${r.points_spent} puntos a tu cuenta.`, redemption: r });
});

exports.pointsHistory = asyncHandler(async (req, res) => {
  const p = v.pageParams(req.query);
  const { rows, total } = await pointsModel.studentHistory(req.user.id, p.size, p.offset);
  res.json(v.paged(rows, total, p));
});

exports.myGroup = asyncHandler(async (req, res) => res.json({ group: await groupService.myGroup(req.user.id) }));

exports.joinGroup = asyncHandler(async (req, res) => {
  const group = await groupService.join(req.user.id, req.body.inviteCode);
  res.json({ message: `Te uniste al grupo ${group.name}.`, group });
});
