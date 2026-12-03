const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const env = require('../config/env');
const { withTransaction } = require('../config/db');
const HttpError = require('../utils/HttpError');
const v = require('../utils/validators');
const userModel = require('../models/userModel');

const BCRYPT_ROUNDS = 12;
// Hash de relleno: se compara aunque el correo no exista para que el tiempo de respuesta no revele qué cuentas existen.
const DUMMY_HASH = bcrypt.hashSync('relleno-no-valido-1', BCRYPT_ROUNDS);

function matchPasswords(body) {
  const pass = v.password(body.password);
  if (body.confirmPassword !== body.password) throw new HttpError(400, 'Las contraseñas no coinciden.');
  return pass;
}

function teacherCodeIsValid(provided) {
  if (typeof provided !== 'string' || !provided) return false;
  // Comparación en tiempo constante sobre hashes de igual longitud.
  const a = crypto.createHash('sha256').update(provided.trim()).digest();
  const b = crypto.createHash('sha256').update(env.teacherAuthCode.trim()).digest();
  return crypto.timingSafeEqual(a, b);
}

async function registerStudent(body) {
  const fullName = v.fullName(body.fullName);
  const email = v.email(body.email);
  const schoolGroup = v.schoolGroup(body.schoolGroup);
  const controlNumber = v.controlNumber(body.controlNumber);
  const password = matchPasswords(body);
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  await withTransaction(async (conn) => {
    if (await userModel.emailExists(email, conn)) throw new HttpError(409, 'Ya existe una cuenta con ese correo.');
    if (await userModel.controlNumberExists(controlNumber, conn)) {
      throw new HttpError(409, 'Ya existe una cuenta con ese número de control.');
    }
    const userId = await userModel.createUser(conn, { role: 'alumno', fullName, email, passwordHash });
    await userModel.createStudent(conn, { userId, controlNumber, schoolGroup });
  });
}

async function registerTeacher(body) {
  const fullName = v.fullName(body.fullName);
  const email = v.email(body.email);
  const workArea = v.text(body.workArea, 'El área de trabajo', 2, 100);
  const password = matchPasswords(body);
  if (!teacherCodeIsValid(body.authCode)) {
    throw new HttpError(403, 'El código de autorización para maestros no es correcto.');
  }
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  await withTransaction(async (conn) => {
    if (await userModel.emailExists(email, conn)) throw new HttpError(409, 'Ya existe una cuenta con ese correo.');
    const userId = await userModel.createUser(conn, { role: 'maestro', fullName, email, passwordHash });
    await userModel.createTeacher(conn, { userId, workArea });
  });
}

async function login(body) {
  const email = v.email(body.email);
  if (typeof body.password !== 'string' || !body.password) throw new HttpError(400, 'Escribe tu contraseña.');
  const user = await userModel.findByEmail(email);
  const ok = await bcrypt.compare(body.password, user ? user.password_hash : DUMMY_HASH);
  if (!user || !ok || !user.is_active) throw new HttpError(401, 'Correo o contraseña incorrectos.');
  return user;
}

module.exports = { registerStudent, registerTeacher, login };
