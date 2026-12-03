/* Utilidades compartidas: API, notificaciones, modales, paginación. */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const EMAIL_DOMAIN = '@cbta197.net';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = (d) => (d ? new Date(d).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
const fmtDay = (d) => (d ? new Date(d).toLocaleDateString('es-MX', { dateStyle: 'long' }) : '—');
const fmtNum = (n) => Number(n || 0).toLocaleString('es-MX');
const debounce = (fn, ms = 350) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const qs = (o) => { const p = new URLSearchParams(); Object.entries(o).forEach(([k, v]) => { if (v !== '' && v != null) p.set(k, v); }); return p.toString(); };
const isInstitutionalEmail = (e) => /^[a-z0-9._%+-]+@cbta197\.net$/i.test(String(e).trim());

function uuid() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function api(path, { method = 'GET', body, form, noRedirect = false } = {}) {
  const opts = { method, credentials: 'same-origin', headers: {} };
  if (form) opts.body = form;
  else if (body !== undefined) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
  let res;
  try { res = await fetch(`/api${path}`, opts); } catch (e) { throw new ApiError(0, 'No se pudo conectar con el servidor. Revisa tu conexión.'); }
  let data = null;
  try { data = await res.json(); } catch (e) { /* sin cuerpo */ }
  if (!res.ok) {
    if (res.status === 401 && !noRedirect) { location.href = '/login.html?expired=1'; }
    throw new ApiError(res.status, (data && data.message) || 'Ocurrió un error inesperado.');
  }
  return data;
}

function toast(message, type = 'ok') {
  let stack = $('.toasts');
  if (!stack) { stack = document.createElement('div'); stack.className = 'toasts'; stack.setAttribute('aria-live', 'polite'); document.body.appendChild(stack); }
  const el = document.createElement('div');
  el.className = `toast ${type === 'err' ? 'err' : ''}`;
  el.textContent = message;
  stack.appendChild(el);
  setTimeout(() => el.remove(), type === 'err' ? 6000 : 3800);
}
const toastError = (e) => toast(e.message || 'Ocurrió un error.', 'err');

function modal(html, { wide = false } = {}) {
  const back = document.createElement('div');
  back.className = 'modal-backdrop';
  back.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div>`;
  const close = () => { back.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  back.addEventListener('mousedown', (e) => { if (e.target === back) close(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(back);
  const first = back.querySelector('input,select,textarea,button');
  if (first) first.focus();
  return { el: back.firstElementChild, close };
}

function confirmDialog(message, { title = '¿Confirmas esta acción?', okText = 'Confirmar', danger = false } = {}) {
  return new Promise((resolve) => {
    const m = modal(`<h2>${esc(title)}</h2><p>${esc(message)}</p>
      <div class="actions"><button class="btn btn-ghost" data-no>Cancelar</button>
      <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-yes>${esc(okText)}</button></div>`);
    m.el.querySelector('[data-yes]').focus();
    m.el.querySelector('[data-yes]').onclick = () => { m.close(); resolve(true); };
    m.el.querySelector('[data-no]').onclick = () => { m.close(); resolve(false); };
  });
}

function pager(container, data, onPage) {
  if (!container) return;
  if (data.pages <= 1) { container.innerHTML = ''; return; }
  container.innerHTML = `<button class="btn btn-sm btn-outline" data-p="${data.page - 1}" ${data.page <= 1 ? 'disabled' : ''}>Anterior</button>
    <span>Página ${data.page} de ${data.pages}</span>
    <button class="btn btn-sm btn-outline" data-p="${data.page + 1}" ${data.page >= data.pages ? 'disabled' : ''}>Siguiente</button>`;
  container.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => onPage(Number(b.dataset.p))));
}

const emptyState = (title, text = '') => `<div class="empty"><strong>${esc(title)}</strong>${esc(text)}</div>`;
const loadingHtml = '<div class="loading"><span class="spinner"></span>Cargando…</div>';
const errorHtml = (e) => `<div class="alert">${esc(e.message || 'No se pudo cargar la información.')}</div>`;
const statusBadge = (s) => `<span class="badge b-${esc(s)}">${esc(s.charAt(0).toUpperCase() + s.slice(1))}</span>`;
const imgOf = (url) => esc(url || '/img/rewards/default.svg');

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast('Copiado al portapapeles.'); }
  catch (e) { toast('No se pudo copiar. Selecciónalo manualmente.', 'err'); }
}

async function logout() {
  try { await api('/auth/logout', { method: 'POST', noRedirect: true }); } finally { location.href = '/login.html'; }
}

/** Verifica la sesión y el rol; redirige al panel correcto si no coincide. */
async function requireRole(role) {
  const me = await api('/auth/me');
  if (me.role !== role) { location.href = me.role === 'alumno' ? '/alumno' : '/maestro'; return new Promise(() => {}); }
  return me;
}
