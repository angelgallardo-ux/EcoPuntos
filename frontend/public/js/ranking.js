/* Componente de rankings (alumnos y grupos) compartido por ambos paneles. */
function mountRankings(root, myId) {
  const state = { tab: 'students', page: 1, search: '', schoolGroup: '' };
  root.innerHTML = `
    <div class="tabs" role="tablist">
      <button class="active" data-tab="students" role="tab">Alumnos</button>
      <button data-tab="groups" role="tab">Grupos</button>
    </div>
    <div class="toolbar">
      <input class="input" id="rk-search" type="search" placeholder="Buscar por nombre…" aria-label="Buscar en el ranking">
      <select class="input" id="rk-group" aria-label="Filtrar por grupo escolar" style="max-width:200px"><option value="">Todos los grupos escolares</option></select>
    </div>
    <div id="rk-body">${loadingHtml}</div><div class="pager" id="rk-pager"></div>
    <p class="small muted">El ranking usa los puntos acumulados. Los puntos de un grupo son la suma de los de sus integrantes.</p>`;

  const body = $('#rk-body', root);
  const medal = (p) => (p === 1 ? '🥇' : p === 2 ? '🥈' : p === 3 ? '🥉' : p);

  async function load() {
    body.innerHTML = loadingHtml;
    $('#rk-group', root).hidden = state.tab !== 'students';
    try {
      const path = state.tab === 'students' ? '/rankings/students' : '/rankings/groups';
      const data = await api(`${path}?${qs({ page: state.page, search: state.search, schoolGroup: state.tab === 'students' ? state.schoolGroup : '' })}`);
      if (!data.items.length) { body.innerHTML = emptyState('Sin resultados', 'Aún no hay información para mostrar con estos filtros.'); $('#rk-pager', root).innerHTML = ''; return; }
      const rows = data.items.map((r) => state.tab === 'students'
        ? `<tr class="${r.pos <= 3 ? `top-${r.pos}` : ''} ${r.user_id === myId ? 'me' : ''}"><td><span class="rank-pos">${medal(r.pos)}</span></td>
            <td>${esc(r.full_name)}${r.user_id === myId ? ' <span class="badge b-on">Tú</span>' : ''}</td><td>${esc(r.school_group)}</td><td class="num"><span class="pts">${fmtNum(r.points)}</span></td></tr>`
        : `<tr class="${r.pos <= 3 ? `top-${r.pos}` : ''}"><td><span class="rank-pos">${medal(r.pos)}</span></td>
            <td>${esc(r.name)}</td><td>${esc(r.teacher_name)}</td><td class="num">${fmtNum(r.members_count)}</td><td class="num"><span class="pts">${fmtNum(r.points)}</span></td></tr>`).join('');
      const head = state.tab === 'students'
        ? '<th>Posición</th><th>Alumno</th><th>Grupo</th><th class="num">Puntos</th>'
        : '<th>Posición</th><th>Grupo</th><th>Maestro</th><th class="num">Integrantes</th><th class="num">Puntos</th>';
      body.innerHTML = `<div class="table-wrap"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
      pager($('#rk-pager', root), data, (p) => { state.page = p; load(); });
    } catch (e) { body.innerHTML = errorHtml(e); }
  }

  $$('[data-tab]', root).forEach((b) => b.addEventListener('click', () => {
    state.tab = b.dataset.tab; state.page = 1;
    $$('[data-tab]', root).forEach((x) => x.classList.toggle('active', x === b)); load();
  }));
  $('#rk-search', root).addEventListener('input', debounce((e) => { state.search = e.target.value.trim(); state.page = 1; load(); }));
  $('#rk-group', root).addEventListener('change', (e) => { state.schoolGroup = e.target.value; state.page = 1; load(); });
  api('/rankings/filters').then((f) => {
    $('#rk-group', root).insertAdjacentHTML('beforeend', f.schoolGroups.map((g) => `<option value="${esc(g)}">${esc(g)}</option>`).join(''));
  }).catch(() => {});
  load();
}
