/* Panel del alumno */
(async function () {
  const me = await requireRole('alumno');
  const view = $('#view');
  let myId = me.id;
  $('#userName').textContent = me.full_name;
  $('#logoutBtn').addEventListener('click', logout);
  $('#deleteAccountBtn').addEventListener('click', () => startDeleteAccount('alumno'));
  const setPoints = (n) => { $('#pointsChip').textContent = fmtNum(n); };
  setPoints(me.points_balance);
  const refreshPoints = () => api('/auth/me').then((p) => setPoints(p.points_balance)).catch(() => {});

  function route() {
    const key = routes[location.hash.slice(1)] ? location.hash.slice(1) : 'resumen';
    $$('.nav a').forEach((a) => a.classList.toggle('active', a.dataset.section === key));
    view.innerHTML = loadingHtml;
    routes[key]().catch((e) => { view.innerHTML = errorHtml(e); });
  }

  const title = (t, sub = '') => `<div class="page-title"><div><h1 style="font-size:1.8rem;margin:0">${t}</h1>${sub ? `<span class="muted">${sub}</span>` : ''}</div></div>`;

  /* ---------- Resumen ---------- */
  async function renderResumen() {
    const { profile: p, stats, recent } = await api('/student/dashboard');
    setPoints(stats.balance);
    view.innerHTML = `${title(`Hola, ${esc(p.full_name.split(' ')[0])}`, 'Este es el resumen de tus EcoPuntos.')}
      <div class="stats">
        <div class="stat hero"><div class="label">Puntos disponibles</div><div class="value">${fmtNum(stats.balance)}</div></div>
        <div class="stat"><div class="label">Puntos acumulados</div><div class="value">${fmtNum(stats.earned)}</div></div>
        <div class="stat"><div class="label">Usados en canjes</div><div class="value">${fmtNum(stats.spent)}</div></div>
      </div>
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
        <section class="card"><h2>Mis datos</h2><dl class="info">
          <dt>Nombre</dt><dd>${esc(p.full_name)}</dd><dt>Correo</dt><dd>${esc(p.email)}</dd>
          <dt>Número de control</dt><dd>${esc(p.control_number)}</dd><dt>Grupo escolar</dt><dd>${esc(p.school_group)}</dd>
          <dt>Registro</dt><dd>${fmtDay(p.created_at)}</dd></dl></section>
        <section class="card"><h2>Últimas actividades</h2>
          ${recent.length ? `<ul class="list">${recent.map((r) => `<li><div><strong>${esc(r.reason)}</strong><div class="small muted">${fmtDate(r.created_at)} · ${esc(r.teacher_name || 'Maestro')}</div></div><span class="pts">+${fmtNum(r.amount)}</span></li>`).join('')}</ul>`
            : emptyState('Todavía no tienes puntos', 'Participa en las actividades de tu escuela y tu maestro los registrará aquí.')}
          <a class="btn btn-outline btn-sm mt" href="#historial">Ver historial completo</a></section>
      </div>`;
  }

  /* ---------- Tienda ---------- */
  async function renderTienda() {
    const st = { page: 1, search: '' };
    view.innerHTML = `${title('Tienda de recompensas', 'Canjea tus puntos disponibles.')}
      <div class="toolbar"><input class="input" id="shopSearch" type="search" placeholder="Buscar recompensas…" aria-label="Buscar recompensas"></div>
      <div id="shopBody">${loadingHtml}</div><div class="pager" id="shopPager"></div>`;
    const body = $('#shopBody');
    async function load() {
      try {
        const [data, prof] = await Promise.all([api(`/student/rewards?${qs({ page: st.page, search: st.search })}`), api('/auth/me')]);
        setPoints(prof.points_balance);
        if (!data.items.length) { body.innerHTML = emptyState('No hay recompensas', st.search ? 'Prueba con otra búsqueda.' : 'Pronto habrá nuevas recompensas.'); $('#shopPager').innerHTML = ''; return; }
        body.innerHTML = `<div class="grid">${data.items.map((r) => {
          const soldOut = r.stock < 1; const missing = r.cost_points - prof.points_balance;
          return `<article class="card reward ${soldOut ? 'soldout' : ''}"><img src="${imgOf(r.image_url)}" alt="" loading="lazy">
            <div class="body"><h3>${esc(r.name)}</h3><p>${esc(r.description)}</p>
            <div class="row between"><span class="pts">${fmtNum(r.cost_points)} pts</span><span class="small muted">${soldOut ? 'Agotado' : `Disponibles: ${fmtNum(r.stock)}`}</span></div>
            <button class="btn btn-primary" data-redeem="${r.id}" ${soldOut || missing > 0 ? 'disabled' : ''}>${soldOut ? 'Agotado' : missing > 0 ? `Te faltan ${fmtNum(missing)} pts` : 'Canjear'}</button></div></article>`;
        }).join('')}</div>`;
        $$('[data-redeem]', body).forEach((b) => b.addEventListener('click', () => redeem(data.items.find((x) => x.id === Number(b.dataset.redeem)), b)));
        pager($('#shopPager'), data, (p) => { st.page = p; load(); });
      } catch (e) { body.innerHTML = errorHtml(e); }
    }
    async function redeem(reward, btn) {
      const ok = await confirmDialog(`Se descontarán ${fmtNum(reward.cost_points)} puntos de tu saldo para canjear "${reward.name}".`, { title: 'Confirmar canje', okText: 'Canjear ahora' });
      if (!ok) return;
      btn.disabled = true;
      try {
        const r = await api('/student/redeem', { method: 'POST', body: { rewardId: reward.id, requestId: uuid() } });
        const m = modal(`<h2>¡Canje realizado!</h2><p>Presenta este código en dirección para recoger tu <strong>${esc(r.reward_name)}</strong>.</p>
          <div class="code-box">${esc(r.code)}</div><p class="small muted">Puedes consultarlo después en “Mis canjes”. Cada código se puede usar una sola vez.</p>
          <div class="actions"><button class="btn btn-outline" data-copy>Copiar código</button><button class="btn btn-primary" data-ok>Listo</button></div>`);
        m.el.querySelector('[data-copy]').onclick = () => copyText(r.code);
        m.el.querySelector('[data-ok]').onclick = m.close;
      } catch (e) { toastError(e); }
      load();
    }
    $('#shopSearch').addEventListener('input', debounce((e) => { st.search = e.target.value.trim(); st.page = 1; load(); }));
    load();
  }

  /* ---------- Tablas paginadas simples ---------- */
  async function pagedTable(heading, sub, endpoint, head, rowFn, emptyTitle, emptyText, after) {
    view.innerHTML = `${title(heading, sub)}<div id="tb">${loadingHtml}</div><div class="pager" id="tbPager"></div>`;
    async function load(page = 1) {
      try {
        const data = await api(`${endpoint}?page=${page}`);
        if (!data.items.length) { $('#tb').innerHTML = emptyState(emptyTitle, emptyText); $('#tbPager').innerHTML = ''; return; }
        $('#tb').innerHTML = `<div class="table-wrap"><table><thead><tr>${head}</tr></thead><tbody>${data.items.map(rowFn).join('')}</tbody></table></div>`;
        pager($('#tbPager'), data, load);
        if (after) after($('#tb'), () => load(page));
      } catch (e) { $('#tb').innerHTML = errorHtml(e); }
    }
    await load();
  }

  const renderCanjes = () => pagedTable('Mis canjes', 'Presenta el código en dirección para recoger tu recompensa.', '/student/redemptions',
    '<th>Recompensa</th><th>Fecha</th><th class="num">Puntos</th><th>Código</th><th>Estado</th>',
    (r) => `<tr><td>${esc(r.reward_name)}</td><td>${fmtDate(r.created_at)}</td><td class="num"><span class="pts">${fmtNum(r.points_spent)}</span></td>
      <td><span class="code-inline">${esc(r.code)}</span></td><td>${statusBadge(r.status)}${r.status === 'entregado' ? `<div class="small muted">${fmtDate(r.delivered_at)}</div>` : ''}
      ${r.status === 'pendiente' ? `<div><button class="btn btn-sm btn-ghost" data-cancel="${r.id}" data-code="${esc(r.code)}" data-reward="${esc(r.reward_name)}" data-points="${r.points_spent}">Cancelar canje</button></div>` : ''}</td></tr>`,
    'Aún no has canjeado recompensas', 'Visita la tienda cuando tengas puntos disponibles.',
    (scope, reloadTable) => $$('[data-cancel]', scope).forEach((b) => b.addEventListener('click', async () => {
      const ok = await confirmDialog(`Se cancelará el canje ${b.dataset.code} de "${b.dataset.reward}". Los ${fmtNum(b.dataset.points)} puntos que usaste volverán a tu cuenta. Esta acción no se puede deshacer desde aquí.`,
        { title: 'Cancelar canje', okText: 'Confirmar cancelación', cancelText: 'Volver', danger: true });
      if (!ok) return;
      try {
        const r = await api(`/student/redemptions/${b.dataset.cancel}/cancel`, { method: 'PATCH' });
        toast(r.message); refreshPoints();
      } catch (e) { toastError(e); }
      reloadTable();   // en ambos casos se muestra el estado real del canje
    })));

  const typeLabel = { asignacion: 'Puntos recibidos', resta: 'Puntos restados', canje: 'Canje', reembolso: 'Reembolso' };
  const renderHistorial = () => pagedTable('Historial de puntos', 'Todos los movimientos de tu saldo.', '/student/points-history',
    '<th>Fecha</th><th>Tipo</th><th>Motivo</th><th>Registró</th><th class="num">Puntos</th>',
    (r) => `<tr><td>${fmtDate(r.created_at)}</td><td>${typeLabel[r.type] || esc(r.type)}</td><td>${esc(r.reason)}</td><td>${esc(r.teacher_name || '—')}</td>
      <td class="num"><span class="pts ${r.amount < 0 ? 'neg' : ''}">${r.amount > 0 ? '+' : ''}${fmtNum(r.amount)}</span></td></tr>`,
    'Sin movimientos todavía', 'Cuando recibas o canjees puntos aparecerán aquí.');

  /* ---------- Mi grupo ---------- */
  async function renderGrupo() {
    const { group } = await api('/student/group');
    if (!group) {
      view.innerHTML = `${title('Mi grupo', 'Únete a un grupo para competir en equipo.')}
        <section class="card" style="max-width:480px"><h2>Aún no perteneces a un grupo</h2>
        <p class="muted">Pide a tu maestro el código de invitación de 8 caracteres.</p>
        <form id="joinForm" novalidate><div class="field"><label for="inviteCode">Código de invitación</label>
        <input class="input" id="inviteCode" maxlength="8" autocomplete="off" style="text-transform:uppercase;letter-spacing:.15em" required><span class="error-text" id="joinErr"></span></div>
        <button class="btn btn-primary" type="submit">Unirme al grupo</button></form></section>`;
      $('#joinForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const code = $('#inviteCode').value.trim().toUpperCase();
        if (!/^[A-Z0-9]{8}$/.test(code)) { $('#joinErr').textContent = 'El código tiene 8 letras o números.'; return; }
        try { const r = await api('/student/group/join', { method: 'POST', body: { inviteCode: code } }); toast(r.message); renderGrupo().catch((er) => { view.innerHTML = errorHtml(er); }); }
        catch (er) { $('#joinErr').textContent = er.message; }
      });
      return;
    }
    const pct = Math.min(100, Math.round((group.members_count / group.max_members) * 100));
    view.innerHTML = `${title(esc(group.name), 'Tu grupo')}
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
        <section class="card"><h2>Información</h2><dl class="info"><dt>Descripción</dt><dd>${esc(group.description || 'Sin descripción')}</dd>
          <dt>Maestro</dt><dd>${esc(group.teacher_name)}</dd><dt>Área</dt><dd>${esc(group.teacher_area)}</dd><dt>Contacto</dt><dd>${esc(group.teacher_email)}</dd>
          <dt>Te uniste</dt><dd>${fmtDay(group.joined_at)}</dd><dt>Puntos del grupo</dt><dd><span class="pts">${fmtNum(group.total_points)}</span></dd></dl>
          <div class="small muted mt">Integrantes: ${group.members_count} de ${group.max_members}</div><div class="progress"><i style="width:${pct}%"></i></div></section>
        <section class="card"><h2>Integrantes</h2><ul class="list">${group.members.map((m) => `<li><span>${esc(m.full_name)}${m.id === myId ? ' <span class="badge b-on">Tú</span>' : ''}<span class="small muted"> · ${esc(m.school_group)}</span></span><span class="pts">${fmtNum(m.points_earned)}</span></li>`).join('')}</ul></section>
      </div>`;
  }

  async function renderRankings() {
    view.innerHTML = `${title('Rankings', 'Compara tu avance con el de tus compañeros y grupos.')}<div id="rk"></div>`;
    mountRankings($('#rk'), myId);
  }

  // Se inicia al final para que todas las funciones (const) ya estén definidas.
  const routes = { resumen: renderResumen, tienda: renderTienda, canjes: renderCanjes, historial: renderHistorial, grupo: renderGrupo, rankings: renderRankings };
  window.addEventListener('hashchange', route);
  route();
})();
