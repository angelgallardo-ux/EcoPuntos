const asyncHandler = require('../utils/asyncHandler');
const v = require('../utils/validators');
const userModel = require('../models/userModel');
const groupModel = require('../models/groupModel');
const pointsModel = require('../models/pointsModel');
const groupService = require('../services/groupService');
const pointsService = require('../services/pointsService');

exports.dashboard = asyncHandler(async (req, res) => {
  res.json({ profile: await userModel.getProfile(req.user.id), stats: await userModel.teacherStats(req.user.id) });
});

exports.listGroups = asyncHandler(async (req, res) => res.json({ items: await groupModel.listByTeacher(req.user.id) }));

exports.createGroup = asyncHandler(async (req, res) => res.status(201).json(await groupService.create(req.user.id, req.body)));

exports.getGroup = asyncHandler(async (req, res) => {
  const p = v.pageParams(req.query, 10, 100);
  const { group, rows, total } = await groupService.membersOf(req.user.id, req.params.id,
    { search: v.searchParam(req.query.search), limit: p.size, offset: p.offset });
  res.json({ group, members: v.paged(rows, total, p) });
});

exports.updateGroup = asyncHandler(async (req, res) =>
  res.json(await groupService.update(req.user.id, req.params.id, req.body)));

exports.deleteGroup = asyncHandler(async (req, res) => {
  const r = await groupService.remove(req.user.id, req.params.id);
  res.json({ message: `Grupo "${r.name}" eliminado. ${r.expelled} alumno(s) quedaron sin grupo y conservan sus cuentas y puntos.`, ...r });
});

exports.regenerateCode = asyncHandler(async (req, res) =>
  res.json(await groupService.regenerateCode(req.user.id, req.params.id)));

exports.removeMember = asyncHandler(async (req, res) => {
  await groupService.removeMember(req.user.id, req.params.id, req.params.studentId);
  res.json({ message: 'Alumno eliminado del grupo. Sus puntos se conservan.' });
});

exports.assignPoints = asyncHandler(async (req, res) => {
  const r = await pointsService.assign(req.user.id, req.params.id, req.body);
  res.status(201).json({ message: `Se asignaron ${r.amount} puntos.`, ...r });
});

exports.deductPoints = asyncHandler(async (req, res) => {
  const r = await pointsService.deduct(req.user.id, req.params.id, req.body);
  res.status(201).json({ message: `Se restaron ${r.amount} puntos. Saldo actual del alumno: ${r.balance}.`, ...r });
});

exports.pointsHistory = asyncHandler(async (req, res) => {
  const p = v.pageParams(req.query);
  const { rows, total } = await pointsModel.teacherHistory(req.user.id, p.size, p.offset);
  res.json(v.paged(rows, total, p));
});
