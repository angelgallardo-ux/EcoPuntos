const asyncHandler = require('../utils/asyncHandler');
const v = require('../utils/validators');
const rankingModel = require('../models/rankingModel');

exports.students = asyncHandler(async (req, res) => {
  const p = v.pageParams(req.query, 10, 50);
  const schoolGroup = typeof req.query.schoolGroup === 'string' ? req.query.schoolGroup.trim().toUpperCase().slice(0, 20) : '';
  const { rows, total } = await rankingModel.students({ search: v.searchParam(req.query.search), schoolGroup, limit: p.size, offset: p.offset });
  res.json(v.paged(rows, total, p));
});

exports.groups = asyncHandler(async (req, res) => {
  const p = v.pageParams(req.query, 10, 50);
  const { rows, total } = await rankingModel.groups({ search: v.searchParam(req.query.search), limit: p.size, offset: p.offset });
  res.json(v.paged(rows, total, p));
});

exports.filters = asyncHandler(async (req, res) => res.json({ schoolGroups: await rankingModel.schoolGroups() }));
