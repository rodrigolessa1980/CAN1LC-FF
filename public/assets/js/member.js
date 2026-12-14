(async () => {
  const { api, esc, initials, toast, msg, ROLE_LABEL, CLASS_LABEL } = window.CAN1L;
  const FUNCOES = ['Rushador 1 (abertura)', 'Rushador 2 (cobertura)', 'Rushador 3 (flanco)', 'Suporte', 'Capitão / IGL', 'Sniper', 'Coach / Treinador', 'Ainda não definida'];
  const MESES = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
  const fmtDate = s => { const [y, m, d] = s.data.split('-'); return { d, m: MESES[+m - 1], y }; };
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

  let pending = false;
  const items = [
    { id: 'painel', label: 'Painel' }, { id: 'trilhas', label: 'Trilhas' }, { id: 'agenda', label: 'Agenda' },
    { id: 'rotina', label: 'Rotina semanal' }, { id: 'matilha', label: 'Matilha' }, { id: 'perfil', label: 'Meu perfil' }
  ];
  const shell = await Shell.start({
    page: 'membros', items,
    onView: v => {
      if (pending && v !== 'perfil') { document.querySelectorAll('.view').forEach(el => el.classList.toggle('on', el.id === 'v-pendente')); return; }
      ({ painel: loadPainel, trilhas: loadTrilhas, agenda: loadAgenda, matilha: loadMatilha, perfil: loadPerfil })[v]?.();
    }
  });
  if (!shell) return;
  let me = shell.me;
  pending = me.status !== 'ativo';
  if (pending) {
    document.getElementById('pNick').textContent = me.nickname;
    document.getElementById('pClasse').textContent = CLASS_LABEL[me.classe] || me.classe;
    if (me.classe) { const pe = document.getElementById('pEmblem'); pe.src = `/assets/img/logo-${me.classe === 'CAT' ? 'cats' : 'dogs'}.jpg?v=2`; pe.hidden = false; }
    document.getElementById('recheck').onclick = () => location.reload();
  }
  shell.route();

  /* ---------- painel ---------- */
  async function loadPainel() {
    document.getElementById('hello').textContent = 'Olá, ' + me.nickname;
    document.getElementById('sClasse').textContent = me.classe || '—';
    document.getElementById('sFuncao').textContent = me.funcao || '';
    if (me.classe) { const em = document.getElementById('sEmblem'); em.src = `/assets/img/logo-${me.classe === 'CAT' ? 'cats' : 'dogs'}.jpg?v=2`; em.alt = 'Emblema ' + me.classe; em.hidden = false; }
    api('GET', '/api/me/honra').then(({ honra: h }) => {
      const el = document.getElementById('honraMe');
      if (!h) { el.textContent = 'O ranking semanal ainda não foi publicado.'; return; }
      const sem = h.semana.split('-').reverse().join('/');
      if (h.pos) el.innerHTML = `<span style="font:700 2.2rem/1 var(--display);color:#fff">${h.pos}º</span> <span style="margin-left:10px">de ${h.total} na semana de ${sem} · <b style="color:#fff">${Number(h.pontos).toLocaleString('pt-BR')}</b> pontos</span>`;
      else if (h.semTag) el.innerHTML = `<b style="color:var(--warn)">Você está sem TAG no nick.</b> Troque seu nick no jogo para ${esc(me.classe || 'DOG/CAT')} ${esc(me.nickname)} para participar dos eventos e do ranking.`;
      else el.innerHTML = `Seu nick não apareceu na lista da semana de ${sem}. Confira se o seu nick no jogo é <b style="color:#fff">${esc(me.classe || 'DOG/CAT')} ${esc(me.nickname)}</b>, igual ao cadastro do site.`;
    }).catch(() => {});
    const [{ trilhas }, { agenda }] = await Promise.all([api('GET', '/api/trilhas'), api('GET', '/api/agenda')]);
    const all = trilhas.flatMap(t => t.modulos), done = all.filter(m => m.concluido).length;
    document.getElementById('sProg').textContent = Math.round(100 * done / all.length) + '%';
    document.getElementById('sMods').textContent = `${done} de ${all.length} módulos`;
    document.getElementById('sTrilhas').textContent = trilhas.filter(t => t.modulos.every(m => m.concluido)).length;
    const next = agenda.filter(s => s.data >= today && s.status !== 'cancelado');
    document.getElementById('sAgenda').textContent = next.length;
    document.getElementById('nextEvents').innerHTML = next.length ? next.slice(0, 3).map(eventHTML).join('') :
      '<div class="empty"><b>Nenhum treino agendado</b>A liderança publica os treinos e scrims aqui.</div>';
    bindRsvp(document.getElementById('nextEvents'), loadPainel);
    document.getElementById('miniTracks').innerHTML = trilhas.map(t => {
      const p = Math.round(100 * t.modulos.filter(m => m.concluido).length / t.modulos.length);
      return `<a href="#trilhas"><div style="display:flex;justify-content:space-between;font-size:13.5px;margin-bottom:7px"><b style="color:#fff">${esc(t.titulo)}</b><span class="muted">${p}%</span></div><div class="bar"><i style="width:${p}%"></i></div></a>`;
    }).join('');
  }

  /* ---------- trilhas ---------- */
  const openTracks = new Set(['fundamentos']);
  async function loadTrilhas() {
    const { trilhas } = await api('GET', '/api/trilhas');
    const el = document.getElementById('tracks');
    el.innerHTML = trilhas.map(t => {
      const n = t.modulos.filter(m => m.concluido).length, p = Math.round(100 * n / t.modulos.length);
      return `<details class="track" data-t="${esc(t.id)}" ${openTracks.has(t.id) ? 'open' : ''}>
        <summary>
          <span><b>${esc(t.titulo)}</b><small>${esc(t.resumo)} · ${esc(t.publico)}</small></span>
          <span class="prog"><div class="pct">${n}/${t.modulos.length} · ${p}%</div><div class="bar"><i style="width:${p}%"></i></div></span>
          <svg class="chev" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg>
        </summary>
        <div class="mods">${t.modulos.map(m => `
          <div class="mod ${m.concluido ? 'done' : ''}">
            <input type="checkbox" id="cb-${esc(m.id)}" data-m="${esc(m.id)}" ${m.concluido ? 'checked' : ''}>
            <label for="cb-${esc(m.id)}" class="mod-txt"><b>${esc(m.titulo)}</b><span>${esc(m.desc)}</span></label>
            ${m.video ? `<button class="btn sm ghost" data-play="${esc(m.video)}">▶ Assistir aula</button>` : '<span class="tag">Vídeo em breve</span>'}
          </div>`).join('')}
        </div></details>`;
    }).join('');
    el.querySelectorAll('details').forEach(d => d.addEventListener('toggle', () => d.open ? openTracks.add(d.dataset.t) : openTracks.delete(d.dataset.t)));
    el.querySelectorAll('[data-play]').forEach(b => b.addEventListener('click', () => {
      const mod = b.closest('.mod'), next = mod.nextElementSibling;
      if (next && next.classList.contains('player')) { next.remove(); b.textContent = '▶ Assistir aula'; return; }
      const box = document.createElement('div'); box.className = 'player';
      box.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(b.dataset.play)}?rel=0&modestbranding=1" title="Aula" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen loading="lazy" referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
      mod.after(box); b.textContent = '✕ Fechar vídeo';
    }));
    el.querySelectorAll('input[data-m]').forEach(cb => cb.addEventListener('change', async () => {
      try { await api('POST', '/api/trilhas/progresso', { moduleId: cb.dataset.m, concluido: cb.checked }); loadTrilhas(); }
      catch (e) { toast(e.message); cb.checked = !cb.checked; }
    }));
  }

  /* ---------- agenda ---------- */
  function eventHTML(s) {
    const d = fmtDate(s);
    const st = s.status === 'cancelado' ? '<span class="tag red">Cancelado</span>' : s.status === 'realizado' ? '<span class="tag">Realizado</span>' : '';
    const can = s.status !== 'cancelado' && s.status !== 'realizado' && s.data >= today;
    return `<div class="event">
      <div class="date"><b>${d.d}</b><small>${d.m}</small></div>
      <div><h4>${esc(s.titulo)} ${st}</h4><p>${esc(s.tipo)} · ${esc(s.hora)}${s.responsavel ? ' · ' + esc(s.responsavel) : ''}${s.alvo !== 'todos' ? ' · somente ' + esc(s.alvo) + 's' : ''} · ${s.confirmados} confirmado(s)</p>${s.descricao ? `<p>${esc(s.descricao)}</p>` : ''}</div>
      <div class="acts">${can ? `
        <button class="btn sm ${s.minhaResposta === 'confirmado' ? '' : 'ghost'}" data-rsvp="confirmado" data-id="${esc(s.id)}">${s.minhaResposta === 'confirmado' ? '✓ Confirmado' : 'Confirmar'}</button>
        <button class="btn sm ghost" data-rsvp="ausente" data-id="${esc(s.id)}" ${s.minhaResposta === 'ausente' ? 'style="border-color:var(--warn);color:var(--warn)"' : ''}>${s.minhaResposta === 'ausente' ? 'Ausência informada' : 'Não poderei'}</button>` : ''}
      </div></div>`;
  }
  function bindRsvp(root, reload) {
    root.querySelectorAll('[data-rsvp]').forEach(b => b.addEventListener('click', async () => {
      let motivo = '';
      if (b.dataset.rsvp === 'ausente') { motivo = prompt('Justifique a ausência (opcional):') || ''; }
      try { await api('POST', `/api/agenda/${b.dataset.id}/resposta`, { resposta: b.dataset.rsvp, motivo }); toast('Resposta registrada.'); reload(); }
      catch (e) { toast(e.message); }
    }));
  }
  async function loadAgenda() {
    const { agenda } = await api('GET', '/api/agenda');
    const el = document.getElementById('agendaList');
    const up = agenda.filter(s => s.data >= today), past = agenda.filter(s => s.data < today).reverse();
    el.innerHTML = (up.length ? up.map(eventHTML).join('') : '<div class="empty"><b>Nenhum treino agendado</b>Quando a liderança publicar treinos e scrims, eles aparecem aqui para você confirmar presença.</div>')
      + (past.length ? `<h3 style="margin:34px 0 4px">Histórico</h3>${past.slice(0, 10).map(eventHTML).join('')}` : '');
    bindRsvp(el, loadAgenda);
  }

  /* ---------- matilha ---------- */
  let membros = [], filtro = '';
  async function loadMatilha() {
    membros = (await api('GET', '/api/membros')).membros;
    renderMatilha();
  }
  function renderMatilha() {
    const list = membros.filter(m => !filtro || m.classe === filtro);
    document.getElementById('mList').innerHTML = list.length ? list.map(m => `
      <div class="athlete"><span class="avatar ${m.classe === 'CAT' ? 'cat' : 'dog'}">${initials(m.nickname)}</span>
      <span><b>${esc(m.nickname)} <span class="badge ${esc(m.classe)}">${esc(m.classe)}</span></b><small>${esc(m.funcao)} · ${esc(ROLE_LABEL[m.role] || '')}</small></span></div>`).join('')
      : '<div class="empty" style="grid-column:1/-1"><b>Ninguém por aqui ainda</b></div>';
  }
  document.getElementById('mFilter').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    filtro = b.dataset.f; document.querySelectorAll('#mFilter button').forEach(x => x.classList.toggle('on', x === b)); renderMatilha();
  });

  /* ---------- perfil ---------- */
  document.getElementById('p-funcao').innerHTML = FUNCOES.map(f => `<option>${esc(f)}</option>`).join('');
  function loadPerfil() {
    const f = document.getElementById('profForm');
    f.nickname.value = me.nickname; f.funcao.value = me.funcao; f.uid.value = me.uid || ''; f.dispositivo.value = me.dispositivo || '';
    f.publico.checked = me.publico; document.getElementById('p-classe').value = CLASS_LABEL[me.classe] || '';
  }
  document.getElementById('profForm').addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target;
    try {
      me = (await api('PATCH', '/api/me', { nickname: f.nickname.value, funcao: f.funcao.value, uid: f.uid.value, dispositivo: f.dispositivo.value, publico: f.publico.checked })).user;
      msg(document.getElementById('profMsg'), 'Perfil atualizado.', 'ok');
    } catch (err) { msg(document.getElementById('profMsg'), err.message); }
  });
  document.getElementById('passForm').addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target;
    try { await api('PATCH', '/api/me', { senhaAtual: f.senhaAtual.value, novaSenha: f.novaSenha.value }); f.reset(); msg(document.getElementById('passMsg'), 'Senha alterada com sucesso.', 'ok'); }
    catch (err) { msg(document.getElementById('passMsg'), err.message); }
  });
})();
