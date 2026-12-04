const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const { pool } = require('../config/db');
const rateLimit = require('express-rate-limit');
const { authenticate, requireRole } = require('../middleware/auth');
const { upload } = require('../middleware/upload');
const auth = require('../controllers/authController');
const student = require('../controllers/studentController');
const teacher = require('../controllers/teacherController');
const manage = require('../controllers/manageController');
const ranking = require('../controllers/rankingController');

const router = express.Router();

// Comprobación de salud (también mantiene despierta la base si se consulta de forma periódica).
router.get('/health', asyncHandler(async (req, res) => { await pool.query('SELECT 1'); res.json({ ok: true }); }));

// --- Autenticación (público) ---
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false,
  message: { message: 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.' },
});
router.post('/auth/login', authLimiter, auth.login);
router.post('/auth/register/student', authLimiter, auth.registerStudent);
router.post('/auth/register/teacher', authLimiter, auth.registerTeacher);
router.post('/auth/logout', auth.logout);
router.get('/auth/me', authenticate, auth.me);
router.post('/auth/delete-account', authLimiter, authenticate, auth.deleteAccount);

// --- Rankings (cualquier usuario con sesión) ---
router.get('/rankings/students', authenticate, ranking.students);
router.get('/rankings/groups', authenticate, ranking.groups);
router.get('/rankings/filters', authenticate, ranking.filters);

// --- Alumno ---
const s = express.Router();
s.use(authenticate, requireRole('alumno'));
s.get('/dashboard', student.dashboard);
s.get('/rewards', student.rewards);
s.post('/redeem', student.redeem);
s.get('/redemptions', student.redemptions);
s.patch('/redemptions/:id/cancel', student.cancelRedemption);
s.get('/points-history', student.pointsHistory);
s.get('/group', student.myGroup);
s.post('/group/join', student.joinGroup);
router.use('/student', s);

// --- Maestro: grupos y puntos ---
const t = express.Router();
t.use(authenticate, requireRole('maestro'));
t.get('/dashboard', teacher.dashboard);
t.get('/groups', teacher.listGroups);
t.post('/groups', teacher.createGroup);
t.get('/groups/:id', teacher.getGroup);
t.delete('/groups/:id', teacher.deleteGroup);
t.put('/groups/:id', teacher.updateGroup);
t.post('/groups/:id/regenerate-code', teacher.regenerateCode);
t.delete('/groups/:id/members/:studentId', teacher.removeMember);
t.post('/groups/:id/points', teacher.assignPoints);
t.post('/groups/:id/deduct-points', teacher.deductPoints);
t.get('/points-history', teacher.pointsHistory);
router.use('/teacher', t);

// --- Maestro: administración de recompensas y canjes ---
const m = express.Router();
m.use(authenticate, requireRole('maestro'));
m.get('/rewards', manage.listRewards);
m.post('/rewards', upload.single('image'), manage.createReward);
m.put('/rewards/:id', upload.single('image'), manage.updateReward);
m.patch('/rewards/:id/active', manage.setRewardActive);
m.delete('/rewards/:id', manage.deleteReward);
m.get('/redemptions', manage.listRedemptions);
m.get('/redemptions/code/:code', manage.redemptionByCode);
m.patch('/redemptions/:id/deliver', manage.deliver);
m.patch('/redemptions/:id/cancel', manage.cancel);
router.use('/manage', m);

module.exports = router;
