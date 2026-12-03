/* Inicio de sesión y registro. La validación del servidor es la definitiva; esta es solo ayuda inmediata. */
function setErrors(form, errors = {}) {
  $$('[data-error]', form).forEach((s) => { s.textContent = errors[s.dataset.error] || ''; });
  $$('.input', form).forEach((i) => i.classList.toggle('invalid', Boolean(errors[i.name])));
}
function showNotice(msg, kind = 'error') {
  const box = $('#notice');
  box.innerHTML = msg ? `<div class="alert ${kind === 'info' ? 'info' : ''}" role="alert">${esc(msg)}</div>` : '';
}

const params = new URLSearchParams(location.search);
if (params.get('expired')) showNotice('Tu sesión expiró. Inicia sesión de nuevo.', 'info');
if (params.get('registered')) showNotice('Cuenta creada. Ya puedes iniciar sesión.', 'info');

function validateCommon(f, errors) {
  if (!isInstitutionalEmail(f.email.value)) errors.email = `Usa tu correo institucional (${EMAIL_DOMAIN}).`;
}

/* ---- Login ---- */
const loginForm = $('#loginForm');
if (loginForm) {
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errors = {};
    validateCommon(loginForm, errors);
    if (!loginForm.password.value) errors.password = 'Escribe tu contraseña.';
    setErrors(loginForm, errors); showNotice('');
    if (Object.keys(errors).length) return;
    const btn = $('#submitBtn'); btn.disabled = true;
    try {
      const r = await api('/auth/login', { method: 'POST', noRedirect: true, body: { email: loginForm.email.value, password: loginForm.password.value } });
      location.href = r.redirect;
    } catch (err) { showNotice(err.message); btn.disabled = false; }
  });
  // Si ya hay sesión, ir directo al panel.
  api('/auth/me', { noRedirect: true }).then((me) => { location.href = me.role === 'alumno' ? '/alumno' : '/maestro'; }).catch(() => {});
}

/* ---- Registro ---- */
const studentForm = $('#studentForm');
const teacherForm = $('#teacherForm');
if (studentForm && teacherForm) {
  $$('[data-role]').forEach((btn) => btn.addEventListener('click', () => {
    const isStudent = btn.dataset.role === 'student';
    $$('[data-role]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    studentForm.hidden = !isStudent; teacherForm.hidden = isStudent; showNotice('');
  }));

  const wire = (form, endpoint, extra) => form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errors = {};
    validateCommon(form, errors);
    ['fullName', ...extra].forEach((n) => { if (!form[n].value.trim()) errors[n] = 'Este campo es obligatorio.'; });
    if (form.password.value.length < 8 || !/[A-Za-z]/.test(form.password.value) || !/[0-9]/.test(form.password.value)) {
      errors.password = 'Mínimo 8 caracteres, con letras y números.';
    }
    if (form.password.value !== form.confirmPassword.value) errors.confirmPassword = 'Las contraseñas no coinciden.';
    setErrors(form, errors); showNotice('');
    if (Object.keys(errors).length) return;
    const btn = $('button[type=submit]', form); btn.disabled = true;
    const body = Object.fromEntries(new FormData(form).entries());
    try {
      await api(endpoint, { method: 'POST', noRedirect: true, body });
      location.href = '/login.html?registered=1';
    } catch (err) { showNotice(err.message); btn.disabled = false; window.scrollTo({ top: 0, behavior: 'smooth' }); }
  });
  wire(studentForm, '/auth/register/student', ['schoolGroup', 'controlNumber']);
  wire(teacherForm, '/auth/register/teacher', ['workArea', 'authCode']);
}
