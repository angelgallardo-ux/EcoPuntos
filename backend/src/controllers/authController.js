const asyncHandler = require('../utils/asyncHandler');
const authService = require('../services/authService');
const userModel = require('../models/userModel');
const { signToken, setAuthCookie, clearAuthCookie } = require('../middleware/auth');

exports.registerStudent = asyncHandler(async (req, res) => {
  await authService.registerStudent(req.body);
  res.status(201).json({ message: 'Cuenta creada. Ya puedes iniciar sesión.' });
});

exports.registerTeacher = asyncHandler(async (req, res) => {
  await authService.registerTeacher(req.body);
  res.status(201).json({ message: 'Cuenta de maestro creada. Ya puedes iniciar sesión.' });
});

exports.login = asyncHandler(async (req, res) => {
  const user = await authService.login(req.body);
  setAuthCookie(res, signToken(user));
  res.json({ role: user.role, redirect: user.role === 'alumno' ? '/alumno' : '/maestro' });
});

exports.logout = (req, res) => {
  clearAuthCookie(res);
  res.json({ message: 'Sesión cerrada.' });
};

exports.me = asyncHandler(async (req, res) => {
  res.json(await userModel.getProfile(req.user.id));
});
