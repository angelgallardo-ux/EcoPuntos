/* Panel del maestro */
(async function () {
  const me = await requireRole('maestro');
  const view = $('#view');
  $('#userName').textContent = me.full_name;
  $('#logoutBtn').addEventListener('click', logout);
  const preselect = { groupId: null, studentId: null };

  const routes = { resumen: renderResumen, grupos: renderGrupos, puntos: renderPuntos, recompensas: renderRecompensas, canjes: renderCanjes, rankings: renderRankings };
  function route() {
    const key = routes[location.hash.slice(1)] ? location.hash.slice(1) : 'resumen';
    $$('.nav a').forEach((a) => a.classList.toggle('active', a.dataset.section === key));
    view.innerHTML = loadingHtml;
    routes[key]().catch((e) => { view.innerHTML = errorHtml(e); });
  }
  window.addEventListener('hashchange', route);
  route();

  const title = (t, sub = '', action = '') => `<div class="page-title"><div><h1 style="font-size:1.8rem;margin:0">${t}</h1>${sub ? `<span class="muted">${sub}</span>` : ''}</div>${action}</div>`;
  const reload = () => route();

  /* ---------- Resumen ---------- */
  async function renderResumen() {
    const { profile: p, stats } = await api('/teacher/dashboard');
    view.innerHTML = `${title(`Hola, ${esc(p.full_name.split(' ')[0])}`, 'Panel del maestro')}
      <div class="stats">
        <div class="stat"><div class="label">Mis grupos</div><div class="value">${fmtNum(stats.groups_count)}</div></div>
        <div class="stat"><div class="label">Alumnos en mis grupos</div><div class="value">${fmtNum(stats.students_count)}</div></div>
        <div class="stat"><div class="label">Puntos que he asignado</div><div class="value">${fmtNum(stats.points_given)}</div></div>
        <div class="stat hero"><div class="label">Canjes por entregar</div><div class="value">${fmtNum(stats.pending_redemptions)}</div></div>
      </div>
      <section class="card" style="max-width:520px"><h2>Mis datos</h2><dl class="info">
        <dt>Nombre</dt><dd>${esc(p.full_name)}</dd><dt>Correo</dt><dd>${esc(p.email)}</dd>
        <dt>Área de trabajo</dt><dd>${esc(p.work_area)}</dd><dt>Registro</dt><dd>${fmtDay(p.created_at)}</dd></dl></section>`;
  }

  /* ---------- Grupos ---------- */
  async function renderGrupos() {
    const { items } = await api('/teacher/groups');
    view.innerHTML = `${title('Mis grupos', 'Crea grupos y comparte el código de invitación con tus alumnos.', '<button class="btn btn-primary" id="newGroup">Crear grupo</button>')}
      ${items.length ? `<div class="grid">${items.map((g) => {
        const over = g.members_count > g.max_members; const pct = Math.min(100, Math.round((g.members_count / g.max_members) * 100));
        return `<article class="card group-card"><h3>${esc(g.name)}</h3><p class="muted small">${esc(g.description || 'Sin descripción')}</p>
          <div class="small">Integrantes: <strong>${g.members_count}</strong> de ${g.max_members} ${over ? '<span class="badge b-pendiente">Sin nuevos ingresos</span>' : ''}</div>
          <div class="progress"><i style="width:${pct}%"></i></div>
          <div class="small">Puntos del grupo: <span class="pts">${fmtNum(g.total_points)}</span></div>
          <div class="invite"><span class="small muted">Código</span><code>${esc(g.invite_code)}</code><button class="btn btn-sm btn-ghost" data-copy="${esc(g.invite_code)}">Copiar</button></div>
          <div class="row"><button class="btn btn-sm btn-primary" data-members="${g.id}">Integrantes</button>
          <button class="btn btn-sm btn-outline" data-edit="${g.id}">Editar</button>
          <button class="btn btn-sm btn-ghost" data-regen="${g.id}">Nuevo código</button></div></article>`;
      }).join('')}</div>` : emptyState('Aún no tienes grupos', 'Crea tu primer grupo para recibir alumnos y asignarles puntos.')}`;

    $('#newGroup').addEventListener('click', () => groupForm());
    $$('[data-copy]').forEach((b) => b.addEventListener('click', () => copyText(b.dataset.copy)));
    $$('[data-members]').forEach((b) => b.addEventListener('click', () => openMembers(Number(b.dataset.members))));
    $$('[data-edit]').forEach((b) => b.addEventListener('click', () => groupForm(items.find((g) => g.id === Number(b.dataset.edit)))));
    $$('[data-regen]').forEach((b) => b.addEventListener('click', async () => {
      if (!(await confirmDialog('El código anterior dejará de funcionar. Los alumnos que ya están en el grupo no se verán afectados.', { title: '¿Generar un nuevo código?', okText: 'Generar' }))) return;
      try { await api(`/teacher/groups/${b.dataset.regen}/regenerate-code`, { method: 'POST' }); toast('Código de invitación actualizado.'); reload(); } catch (e) { toastError(e); }
    }));
  }

  function groupForm(group) {
    const m = modal(`<h2>${group ? 'Editar grupo' : 'Crear grupo'}</h2>
      <form id="gForm" novalidate>
        <div class="field"><label for="g-name">Nombre del grupo</label><input class="input" id="g-name" name="name" maxlength="60" value="${esc(group?.name)}" required></div>
        <div class="field"><label for="g-desc">Descripción</label><textarea class="input" id="g-desc" name="description" rows="3" maxlength="255">${esc(group?.description)}</textarea></div>
        <div class="field"><label for="g-max">Capacidad máxima de integrantes</label><input class="input" id="g-max" name="maxMembers" type="number" min="1" max="100" value="${group ? group.max_members : 30}" required>
        ${group ? '<span class="hint">Si la reduces por debajo de los integrantes actuales, nadie es expulsado: solo se bloquean nuevos ingresos.</span>' : ''}</div>
        <div class="alert" id="gErr" hidden></div>
        <div class="actions"><button type="button" class="btn btn-ghost" data-cancel>Cancelar</button><button class="btn btn-primary" type="submit">${group ? 'Guardar cambios' : 'Crear grupo'}</button></div>
      </form>`);
    m.el.querySelector('[data-cancel]').onclick = m.close;
    m.el.querySelector('#gForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target; const body = { name: f.elements.name.value, description: f.elements.description.value, maxMembers: Number(f.elements.maxMembers.value) };
      try {
        await api(group ? `/teacher/groups/${group.id}` : '/teacher/groups', { method: group ? 'PUT' : 'POST', body });
        m.close(); toast(group ? 'Grupo actualizado.' : 'Grupo creado.'); reload();
      } catch (err) { const box = $('#gErr', m.el); box.textContent = err.message; box.hidden = false; }
    });
  }

  async function openMembers(groupId) {
    const st = { page: 1, search: '' };
    const m = modal(`<div id="mHead"></div><div class="toolbar"><input class="input" id="mSearch" type="search" placeholder="Buscar alumno o número de control…" aria-label="Buscar alumno"></div>
      <div id="mBody">${loadingHtml}</div><div class="pager" id="mPager"></div><div class="actions"><button class="btn btn-primary" data-close>Cerrar</button></div>`, { wide: true });
    m.el.querySelector('[data-close]').onclick = () => { m.close(); reload(); };
    async function load() {
      try {
        const { group, members } = await api(`/teacher/groups/${groupId}?${qs({ page: st.page, search: st.search, size: 8 })}`);
        $('#mHead', m.el).innerHTML = `<h2>${esc(group.name)}</h2><p class="muted small">${group.members_count} de ${group.max_members} integrantes · Código: <span class="code-inline">${esc(group.invite_code)}</span></p>`;
        $('#mBody', m.el).innerHTML = members.items.length ? `<div class="table-wrap"><table><thead><tr><th>Alumno</th><th>Control</th><th>Grupo</th><th class="num">Disponibles</th><th class="num">Acumulados</th><th></th></tr></thead><tbody>
          ${members.items.map((s) => `<tr><td>${esc(s.full_name)}<div class="small muted">${esc(s.email)}</div></td><td>${esc(s.control_number)}</td><td>${esc(s.school_group)}</td>
          <td class="num"><span class="pts">${fmtNum(s.points_balance)}</span></td><td class="num">${fmtNum(s.points_earned)}</td>
          <td><div class="row" style="flex-wrap:nowrap"><button class="btn btn-sm btn-outline" data-give="${s.id}">Dar puntos</button><button class="btn btn-sm btn-danger" data-kick="${s.id}" data-name="${esc(s.full_name)}">Quitar</button></div></td></tr>`).join('')}
          </tbody></table></div>` : emptyState('Sin integrantes', st.search ? 'Ningún alumno coincide con la búsqueda.' : 'Comparte el código de invitación para que se unan.');
        pager($('#mPager', m.el), members, (p) => { st.page = p; load(); });
        $$('[data-give]', m.el).forEach((b) => b.addEventListener('click', () => { preselect.groupId = groupId; preselect.studentId = Number(b.dataset.give); m.close(); location.hash = '#puntos'; }));
        $$('[data-kick]', m.el).forEach((b) => b.addEventListener('click', async () => {
          if (!(await confirmDialog(`${b.dataset.name} saldrá del grupo, pero conservará sus puntos y su historial.`, { title: '¿Quitar alumno del grupo?', okText: 'Quitar', danger: true }))) return;
          try { await api(`/teacher/groups/${groupId}/members/${b.dataset.kick}`, { method: 'DELETE' }); toast('Alumno eliminado del grupo.'); load(); } catch (e) { toastError(e); }
        }));
      } catch (e) { $('#mBody', m.el).innerHTML = errorHtml(e); }
    }
    $('#mSearch', m.el).addEventListener('input', debounce((e) => { st.search = e.target.value.trim(); st.page = 1; load(); }));
    load();
  }

  /* ---------- Asignar puntos ---------- */
  async function renderPuntos() {
    const { items: groups } = await api('/teacher/groups');
    if (!groups.length) { view.innerHTML = `${title('Asignar puntos')}${emptyState('Primero crea un grupo', 'Solo puedes asignar puntos a alumnos de tus propios grupos.')}<div class="center"><a class="btn btn-primary" href="#grupos">Ir a Mis grupos</a></div>`; return; }
    const startGroup = groups.find((g) => g.id === preselect.groupId) ? preselect.groupId : groups[0].id;
    view.innerHTML = `${title('Asignar puntos', 'Los puntos se suman al alumno, no al grupo.')}
      <section class="card" style="max-width:640px"><form id="pForm" novalidate>
        <div class="field"><label for="p-group">1. Grupo</label><select class="input" id="p-group">${groups.map((g) => `<option value="${g.id}" ${g.id === startGroup ? 'selected' : ''}>${esc(g.name)} (${g.members_count})</option>`).join('')}</select></div>
        <div class="field"><label for="p-search">2. Alumno</label><input class="input" id="p-search" type="search" placeholder="Buscar por nombre o número de control…"><div class="pick" id="pick" style="margin-top:.4rem"></div></div>
        <div class="form-grid"><div class="field"><label for="p-amount">3. Puntos</label><input class="input" id="p-amount" type="number" min="1" step="1" inputmode="numeric" required></div>
        <div class="field"><label for="p-reason">4. Motivo o actividad</label><input class="input" id="p-reason" maxlength="255" placeholder="Ej. Limpieza del jardín" required></div></div>
        <div class="alert" id="pErr" hidden></div>
        <button class="btn btn-primary" type="submit">5. Confirmar y asignar</button></form></section>
      <h2 class="mt">Mis asignaciones recientes</h2><div id="hist">${loadingHtml}</div><div class="pager" id="histPager"></div>`;

    const pick = $('#pick'); let selected = preselect.studentId; preselect.groupId = null; preselect.studentId = null;
    async function loadMembers() {
      pick.innerHTML = '<div class="loading">Cargando…</div>';
      try {
        const { members } = await api(`/teacher/groups/${$('#p-group').value}?${qs({ search: $('#p-search').value.trim(), size: 100 })}`);
        pick.innerHTML = members.items.length ? members.items.map((s) => `<label><input type="radio" name="student" value="${s.id}" ${s.id === selected ? 'checked' : ''}>
          <span class="grow">${esc(s.full_name)}<span class="small muted"> · ${esc(s.control_number)}</span></span><span class="pts">${fmtNum(s.points_balance)}</span></label>`).join('')
          : emptyState('Sin alumnos', 'Este grupo no tiene alumnos que coincidan.');
        $$('input[name=student]', pick).forEach((r) => r.addEventListener('change', () => { selected = Number(r.value); }));
      } catch (e) { pick.innerHTML = errorHtml(e); }
    }
    async function loadHistory(page = 1) {
      try {
        const data = await api(`/teacher/points-history?page=${page}`);
        $('#hist').innerHTML = data.items.length ? `<div class="table-wrap"><table><thead><tr><th>Fecha</th><th>Alumno</th><th>Grupo</th><th>Motivo</th><th class="num">Puntos</th></tr></thead><tbody>
          ${data.items.map((r) => `<tr><td>${fmtDate(r.created_at)}</td><td>${esc(r.student_name)}</td><td>${esc(r.group_name || '—')}</td><td>${esc(r.reason)}</td><td class="num"><span class="pts">+${fmtNum(r.amount)}</span></td></tr>`).join('')}</tbody></table></div>`
          : emptyState('Aún no has asignado puntos', 'Tus asignaciones aparecerán aquí.');
        pager($('#histPager'), data, loadHistory);
      } catch (e) { $('#hist').innerHTML = errorHtml(e); }
    }
    $('#p-group').addEventListener('change', () => { selected = null; loadMembers(); });
    $('#p-search').addEventListener('input', debounce(loadMembers));
    $('#pForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = $('#pErr'); err.hidden = true;
      const amount = Number($('#p-amount').value); const reason = $('#p-reason').value.trim();
      const fail = (t) => { err.textContent = t; err.hidden = false; };
      if (!selected) return fail('Selecciona al alumno que recibirá los puntos.');
      if (!Number.isInteger(amount) || amount < 1) return fail('Escribe una cantidad entera mayor que cero.');
      if (reason.length < 3) return fail('Escribe el motivo o la actividad realizada.');
      const name = $('input[name=student]:checked')?.closest('label').querySelector('.grow').firstChild.textContent || 'el alumno';
      if (!(await confirmDialog(`Se asignarán ${fmtNum(amount)} puntos a ${name} por: ${reason}.`, { title: 'Confirmar asignación', okText: 'Asignar puntos' }))) return;
      try {
        const r = await api(`/teacher/groups/${$('#p-group').value}/points`, { method: 'POST', body: { studentId: selected, amount, reason } });
        toast(r.message); $('#p-amount').value = ''; $('#p-reason').value = ''; loadMembers(); loadHistory();
      } catch (er) { fail(er.message); }
    });
    loadMembers(); loadHistory();
  }

  /* ---------- Recompensas ---------- */
  async function renderRecompensas() {
    const st = { page: 1, search: '' };
    view.innerHTML = `${title('Recompensas', 'Administra el catálogo de la tienda.', '<button class="btn btn-primary" id="newReward">Nueva recompensa</button>')}
      <div class="toolbar"><input class="input" id="rSearch" type="search" placeholder="Buscar recompensas…" aria-label="Buscar recompensas"></div>
      <div id="rBody">${loadingHtml}</div><div class="pager" id="rPager"></div>`;
    async function load() {
      try {
        const data = await api(`/manage/rewards?${qs({ page: st.page, search: st.search })}`);
        $('#rBody').innerHTML = data.items.length ? `<div class="table-wrap"><table><thead><tr><th></th><th>Recompensa</th><th class="num">Costo</th><th class="num">Existencias</th><th>Estado</th><th></th></tr></thead><tbody>
          ${data.items.map((r) => `<tr><td><img class="thumb" src="${imgOf(r.image_url)}" alt=""></td><td><strong>${esc(r.name)}</strong><div class="small muted">${esc(r.description)}</div></td>
          <td class="num"><span class="pts">${fmtNum(r.cost_points)}</span></td><td class="num">${fmtNum(r.stock)}</td>
          <td><span class="badge ${r.is_active ? 'b-on' : 'b-off'}">${r.is_active ? 'Activa' : 'Inactiva'}</span></td>
          <td><div class="row" style="flex-wrap:nowrap"><button class="btn btn-sm btn-outline" data-edit="${r.id}">Editar</button><button class="btn btn-sm btn-ghost" data-toggle="${r.id}" data-active="${r.is_active}">${r.is_active ? 'Desactivar' : 'Activar'}</button></div></td></tr>`).join('')}</tbody></table></div>`
          : emptyState('No hay recompensas', st.search ? 'Prueba con otra búsqueda.' : 'Registra la primera recompensa.');
        pager($('#rPager'), data, (p) => { st.page = p; load(); });
        $$('[data-edit]').forEach((b) => b.addEventListener('click', () => rewardForm(data.items.find((r) => r.id === Number(b.dataset.edit)), load)));
        $$('[data-toggle]').forEach((b) => b.addEventListener('click', async () => {
          const next = b.dataset.active !== '1' && b.dataset.active !== 'true';
          try { await api(`/manage/rewards/${b.dataset.toggle}/active`, { method: 'PATCH', body: { isActive: next } }); toast(next ? 'Recompensa activada.' : 'Recompensa desactivada.'); load(); } catch (e) { toastError(e); }
        }));
      } catch (e) { $('#rBody').innerHTML = errorHtml(e); }
    }
    $('#newReward').addEventListener('click', () => rewardForm(null, load));
    $('#rSearch').addEventListener('input', debounce((e) => { st.search = e.target.value.trim(); st.page = 1; load(); }));
    load();
  }

  function rewardForm(reward, done) {
    const m = modal(`<h2>${reward ? 'Editar recompensa' : 'Nueva recompensa'}</h2>
      <form id="rForm" novalidate>
        <div class="field"><label for="r-name">Nombre</label><input class="input" id="r-name" name="name" maxlength="80" value="${esc(reward?.name)}" required></div>
        <div class="field"><label for="r-desc">Descripción</label><textarea class="input" id="r-desc" name="description" rows="3" maxlength="500">${esc(reward?.description)}</textarea></div>
        <div class="form-grid"><div class="field"><label for="r-cost">Costo en puntos</label><input class="input" id="r-cost" name="costPoints" type="number" min="1" value="${reward ? reward.cost_points : ''}" required></div>
        <div class="field"><label for="r-stock">Existencias</label><input class="input" id="r-stock" name="stock" type="number" min="0" value="${reward ? reward.stock : 0}" required></div></div>
        <div class="field"><label for="r-img">Imagen (JPG, PNG o WEBP, máx. 2 MB)</label>${reward?.image_url ? `<img class="thumb" style="width:96px;height:72px" src="${imgOf(reward.image_url)}" alt="Imagen actual">` : ''}
        <input class="input" id="r-img" name="image" type="file" accept="image/jpeg,image/png,image/webp"></div>
        <label class="row"><input type="checkbox" name="isActive" ${!reward || reward.is_active ? 'checked' : ''}> Visible en la tienda</label>
        <div class="alert mt" id="rErr" hidden></div>
        <div class="actions"><button type="button" class="btn btn-ghost" data-cancel>Cancelar</button><button class="btn btn-primary" type="submit">${reward ? 'Guardar cambios' : 'Registrar recompensa'}</button></div>
      </form>`);
    m.el.querySelector('[data-cancel]').onclick = m.close;
    m.el.querySelector('#rForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target; const err = $('#rErr', m.el);
      const file = f.image.files[0];
      if (file && file.size > 2 * 1024 * 1024) { err.textContent = 'La imagen no debe pesar más de 2 MB.'; err.hidden = false; return; }
      const fd = new FormData();
      ['name', 'description', 'costPoints', 'stock'].forEach((k) => fd.append(k, f.elements[k].value));
      fd.append('isActive', f.isActive.checked ? 'true' : 'false');
      if (file) fd.append('image', file);
      try {
        await api(reward ? `/manage/rewards/${reward.id}` : '/manage/rewards', { method: reward ? 'PUT' : 'POST', form: fd });
        m.close(); toast(reward ? 'Recompensa actualizada.' : 'Recompensa registrada.'); done();
      } catch (er) { err.textContent = er.message; err.hidden = false; }
    });
  }

  /* ---------- Canjes ---------- */
  async function renderCanjes() {
    const st = { page: 1, search: '', status: '' };
    view.innerHTML = `${title('Canjes', 'Verifica códigos y entrega recompensas.')}
      <section class="card mb"><h2>Verificar código</h2>
        <form class="row" id="codeForm"><input class="input" id="codeInput" placeholder="ECO-XXXX-XXXX" maxlength="13" style="max-width:240px;text-transform:uppercase" aria-label="Código de canje"><button class="btn btn-primary" type="submit">Buscar</button></form>
        <div id="codeResult" class="mt"></div></section>
      <div class="toolbar"><input class="input" id="cSearch" type="search" placeholder="Buscar por código, alumno o número de control…" aria-label="Buscar canjes">
        <select class="input" id="cStatus" style="max-width:190px" aria-label="Filtrar por estado"><option value="">Todos los estados</option><option value="pendiente">Pendientes</option><option value="entregado">Entregados</option><option value="cancelado">Cancelados</option></select></div>
      <div id="cBody">${loadingHtml}</div><div class="pager" id="cPager"></div>`;

    const actions = (r) => r.status === 'pendiente'
      ? `<div class="row" style="flex-wrap:nowrap"><button class="btn btn-sm btn-primary" data-deliver="${r.id}" data-code="${esc(r.code)}">Marcar entregado</button><button class="btn btn-sm btn-ghost" data-cancel="${r.id}" data-code="${esc(r.code)}">Cancelar</button></div>`
      : `<span class="small muted">${r.status === 'entregado' ? `Entregado ${fmtDate(r.delivered_at)}` : 'Puntos reembolsados'}</span>`;

    function bind(scope) {
      $$('[data-deliver]', scope).forEach((b) => b.addEventListener('click', async () => {
        if (!(await confirmDialog(`Confirma que ya entregaste la recompensa del código ${b.dataset.code}. Esta acción no se puede deshacer.`, { title: 'Marcar como entregado', okText: 'Marcar entregado' }))) return;
        try { await api(`/manage/redemptions/${b.dataset.deliver}/deliver`, { method: 'PATCH' }); toast('Canje marcado como entregado.'); refreshAll(); } catch (e) { toastError(e); refreshAll(); }
      }));
      $$('[data-cancel]', scope).forEach((b) => b.addEventListener('click', async () => {
        if (!(await confirmDialog(`Se cancelará el canje ${b.dataset.code}, se devolverán los puntos al alumno y la recompensa volverá al inventario.`, { title: '¿Cancelar canje?', okText: 'Cancelar canje', danger: true }))) return;
        try { await api(`/manage/redemptions/${b.dataset.cancel}/cancel`, { method: 'PATCH' }); toast('Canje cancelado y puntos reembolsados.'); refreshAll(); } catch (e) { toastError(e); refreshAll(); }
      }));
    }
    let lastCode = '';
    async function lookup(code) {
      const box = $('#codeResult'); lastCode = code;
      if (!code) { box.innerHTML = ''; return; }
      try {
        const r = await api(`/manage/redemptions/code/${encodeURIComponent(code)}`);
        box.innerHTML = `<div class="card flat"><div class="row between"><div><span class="code-inline">${esc(r.code)}</span> ${statusBadge(r.status)}</div><span class="small muted">${fmtDate(r.created_at)}</span></div>
          <dl class="info mt"><dt>Recompensa</dt><dd>${esc(r.reward_name)}</dd><dt>Alumno</dt><dd>${esc(r.student_name)} · ${esc(r.control_number)} · ${esc(r.school_group)}</dd><dt>Puntos</dt><dd>${fmtNum(r.points_spent)}</dd></dl>
          <div class="mt">${actions(r)}</div></div>`;
        bind(box);
      } catch (e) { box.innerHTML = `<div class="alert">${esc(e.message)}</div>`; }
    }
    async function load() {
      try {
        const data = await api(`/manage/redemptions?${qs({ page: st.page, search: st.search, status: st.status })}`);
        $('#cBody').innerHTML = data.items.length ? `<div class="table-wrap"><table><thead><tr><th>Código</th><th>Alumno</th><th>Recompensa</th><th>Fecha</th><th>Estado</th><th></th></tr></thead><tbody>
          ${data.items.map((r) => `<tr><td><span class="code-inline">${esc(r.code)}</span></td><td>${esc(r.student_name)}<div class="small muted">${esc(r.control_number)} · ${esc(r.school_group)}</div></td><td>${esc(r.reward_name)}</td><td>${fmtDate(r.created_at)}</td><td>${statusBadge(r.status)}</td><td>${actions(r)}</td></tr>`).join('')}</tbody></table></div>`
          : emptyState('No hay canjes', 'Aquí aparecerán los canjes de los alumnos.');
        pager($('#cPager'), data, (p) => { st.page = p; load(); });
        bind($('#cBody'));
      } catch (e) { $('#cBody').innerHTML = errorHtml(e); }
    }
    const refreshAll = () => { load(); if (lastCode) lookup(lastCode); };
    $('#codeForm').addEventListener('submit', (e) => { e.preventDefault(); lookup($('#codeInput').value.trim().toUpperCase()); });
    $('#cSearch').addEventListener('input', debounce((e) => { st.search = e.target.value.trim(); st.page = 1; load(); }));
    $('#cStatus').addEventListener('change', (e) => { st.status = e.target.value; st.page = 1; load(); });
    load();
  }

  async function renderRankings() {
    view.innerHTML = `${title('Rankings', 'Alumnos y grupos de toda la escuela.')}<div id="rk"></div>`;
    mountRankings($('#rk'), me.id);
  }
})();
