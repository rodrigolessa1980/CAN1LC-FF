// Nome com a TAG da classe, sem repetir quando o nick já começa com ela (ex.: DOGfather RL)
const comTag = (classe, nick) => { nick = String(nick || ''); classe = String(classe || ''); return !classe || nick.startsWith(classe.toUpperCase()) ? nick : classe + ' ' + nick; };
(async () => {
  const { api, esc, initials, toast, msg, ROLE_LABEL, CLASS_LABEL } = window.CAN1L;
  const MESES = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
  const fmtDate = s => { const [y, m, d] = s.data.split('-'); return { d, m: MESES[+m - 1], y }; };
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const emblem = c => `/assets/img/logo-${c === 'CAT' ? 'cats' : 'dogs'}.jpg?v=2`;

  // Membro: Área do membro, Vídeos das trilhas, Ver site, Sair. ADM: tudo.
  const itemsFor = (me, staff) => staff
    ? [{ id: 'painel', label: 'Área do membro', icon: 'painel' }, { id: 'perfil', label: 'Meu perfil', icon: 'perfil' }, { id: 'trilhas', label: 'Vídeos das trilhas', icon: 'video' }, { id: 'jogadas', label: 'Jogadas da matilha', icon: 'jogadas' },
       { id: 'agenda', label: 'Agenda' }, { id: 'rotina', label: 'Rotina semanal' }, { id: 'matilha', label: 'Matilha' }]
    : [{ id: 'painel', label: 'Área do membro', icon: 'painel' }, { id: 'perfil', label: 'Meu perfil', icon: 'perfil' }, { id: 'trilhas', label: 'Vídeos das trilhas', icon: 'video' }, { id: 'jogadas', label: 'Jogadas da matilha', icon: 'jogadas' }];

  const fem = (t, c) => c === 'CAT' ? ({ Competidor: 'Competidora', 'Criador de conteúdo': 'Criadora de conteúdo' }[t] || t) : t;
  let pending = false;
  const shell = await Shell.start({
    page: 'membros', items: itemsFor,
    onView: v => {
      if (pending) { document.querySelectorAll('.view').forEach(el => el.classList.toggle('on', el.id === 'v-pendente')); return; }
      ({ painel: loadPainel, perfil: loadPerfil, trilhas: loadTrilhas, jogadas: loadJogadas, agenda: loadAgenda, matilha: loadMatilha })[v]?.();
    }
  });
  if (!shell) return;
  let me = shell.me;
  const staff = shell.staff;
  pending = me.status !== 'ativo';
  if (pending) {
    document.getElementById('pNick').textContent = me.nickname;
    document.getElementById('pClasse').textContent = CLASS_LABEL[me.classe] || me.classe;
    if (me.classe) { const pe = document.getElementById('pEmblem'); pe.src = emblem(me.classe); pe.hidden = false; }
    document.getElementById('recheck').onclick = () => location.reload();
  }
  shell.route();

  /* ---------- área do membro (painel) ---------- */
  async function loadPainel() {
    document.getElementById('hello').textContent = 'Olá, ' + me.nickname;
    loadRecentes();
    document.getElementById('sClasse').textContent = me.classe || '—';
    document.getElementById('sFuncao').textContent = me.funcao || '';
    if (me.classe) { const em = document.getElementById('sEmblem'); em.src = emblem(me.classe); em.alt = 'Emblema ' + me.classe; em.hidden = false; }

    api('GET', '/api/me/honra').then(({ honra: h }) => {
      const el = document.getElementById('honraMe'), sH = document.getElementById('sHonra'), sI = document.getElementById('sHonraInfo');
      if (!h) { el.textContent = 'O ranking semanal ainda não foi publicado.'; return; }
      const sem = h.semana.split('-').reverse().join('/');
      if (h.pos) {
        sH.textContent = h.pos + 'º'; sI.textContent = Number(h.pontos).toLocaleString('pt-BR') + ' pontos';
        el.innerHTML = `<span style="font:700 2.2rem/1 var(--display);color:#fff">${h.pos}º</span> <span style="margin-left:10px">de ${h.total} na semana de ${sem} · <b style="color:#fff">${Number(h.pontos).toLocaleString('pt-BR')}</b> pontos</span>`;
      } else if (h.semTag) {
        sI.textContent = 'sem TAG no nick';
        el.innerHTML = `<b style="color:var(--warn)">Você está sem TAG no nick.</b> Troque seu nick no jogo para ${esc(me.classe ? comTag(me.classe, me.nickname) : 'DOG/CAT ' + me.nickname)} para participar dos eventos e do ranking.`;
      } else {
        sI.textContent = 'fora da lista desta semana';
        el.innerHTML = `Seu nick não apareceu na lista da semana de ${sem}. Confira se o seu nick no jogo é <b style="color:#fff">${esc(me.classe ? comTag(me.classe, me.nickname) : 'DOG/CAT ' + me.nickname)}</b>, igual ao cadastro do site.`;
      }
    }).catch(() => {});

    const { trilhas } = await api('GET', '/api/trilhas');
    const all = trilhas.flatMap(t => t.modulos), done = all.filter(m => m.concluido).length;
    document.getElementById('sProg').textContent = (all.length ? Math.round(100 * done / all.length) : 0) + '%';
    document.getElementById('sMods').textContent = `${done} de ${all.length} módulos`;
    document.getElementById('sTrilhas').textContent = trilhas.filter(t => t.modulos.every(m => m.concluido)).length;
    document.getElementById('sTrilhasDe').textContent = `de ${trilhas.length} trilhas`;
    document.getElementById('miniTracks').innerHTML = trilhas.map(t => {
      const p = Math.round(100 * t.modulos.filter(m => m.concluido).length / t.modulos.length);
      return `<a href="#trilhas"><div style="display:flex;justify-content:space-between;font-size:13.5px;margin-bottom:7px"><b style="color:#fff">${esc(t.titulo)}</b><span class="muted">${p}%</span></div><div class="bar"><i style="width:${p}%"></i></div></a>`;
    }).join('');

    if (staff) {
      document.getElementById('agendaMini').hidden = false;
      const { agenda } = await api('GET', '/api/agenda');
      const next = agenda.filter(s => s.data >= today && s.status !== 'cancelado');
      document.getElementById('nextEvents').innerHTML = next.length ? next.slice(0, 3).map(eventHTML).join('') :
        '<div class="empty"><b>Nenhum treino agendado</b></div>';
      bindRsvp(document.getElementById('nextEvents'), loadPainel);
    }
  }

  /* ---------- meu perfil (privado) ---------- */
  let perfil = null, ETIQ = [], MAXE = 4, FUNC = [], MAXF = 5;
  const ytId = u => (String(u).match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/) || [])[1];
  function thumbVideo(i) {
    const v = document.getElementById('pf-v' + i).value.trim(), th = document.getElementById('pf-th' + i), id = ytId(v);
    th.style.backgroundImage = id ? `url(https://i.ytimg.com/vi/${id}/mqdefault.jpg)` : '';
    th.textContent = id ? '' : (v ? 'link' : 'sem vídeo');
  }
  function fotoPerfil() {
    const box = document.getElementById('pfImg');
    box.style.backgroundImage = perfil.foto ? `url("${perfil.foto}")` : '';
    document.getElementById('pfIni').textContent = perfil.foto ? '' : initials(me.nickname);
    document.getElementById('pfDel').hidden = !perfil.foto;
  }
  async function loadPerfil() {
    loadMinhas();
    const d = await api('GET', '/api/me');
    me = d.user; perfil = d.perfil; ETIQ = d.etiquetas || []; MAXE = d.maxEtiquetas || 4; FUNC = d.funcoes || []; MAXF = d.maxFuncoes || 5;
    document.getElementById('pf-nick').value = me.nickname;
    document.getElementById('pf-classe').value = CLASS_LABEL[me.classe] || '—';
    document.getElementById('pf-email').value = me.email || '';
    document.getElementById('pfEmailHint').textContent = me.emailConfirmado ? 'E-mail confirmado ✓ · usado para avisos da guilda e recuperação de senha.' : 'Usado para confirmações, avisos da guilda e recuperação de senha. Ainda não confirmado.';
    document.getElementById('pf-tel').value = perfil.telefone;
    document.getElementById('pf-loc').value = perfil.localidade;
    document.getElementById('pf-uid').value = me.uid || '';
    document.getElementById('pf-disp').value = me.dispositivo || '';
    const minhas = new Set(me.funcoes || []), fbox = document.getElementById('pf-func');
    fbox.innerHTML = FUNC.map(t => `<label><input type="checkbox" value="${esc(t)}" ${minhas.has(t) ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('');
    fbox.onchange = e => { if (fbox.querySelectorAll('input:checked').length > MAXF) { e.target.checked = false; toast(`Escolha no máximo ${MAXF} funções.`); } };
    const mine = new Set(me.etiquetas || []), box = document.getElementById('pf-etiq');
    box.innerHTML = ETIQ.map(t => `<label><input type="checkbox" value="${esc(t)}" ${mine.has(t) ? 'checked' : ''}><span>${esc(fem(t, me.classe))}</span></label>`).join('');
    box.onchange = e => { if (box.querySelectorAll('input:checked').length > MAXE) { e.target.checked = false; toast(`Escolha no máximo ${MAXE} etiquetas.`); } };
    document.getElementById('pfVideos').innerHTML = [0, 1, 2].map(i => `
      <div class="pf-video"><div class="th" id="pf-th${i}"></div>
        <div class="field"><label for="pf-v${i}">Vídeo ${i + 1}</label><input id="pf-v${i}" type="url" maxlength="300" placeholder="https://youtu.be/..." value="${esc(perfil.videos[i] || '')}"></div></div>`).join('');
    [0, 1, 2].forEach(i => { thumbVideo(i); document.getElementById('pf-v' + i).addEventListener('input', () => thumbVideo(i)); });
    fotoPerfil();
  }
  document.getElementById('perfilForm').addEventListener('submit', async e => {
    e.preventDefault();
    const out = document.getElementById('pfMsg'), btn = document.getElementById('pfSalvar'); btn.disabled = true;
    try {
      const r = await api('PATCH', '/api/me', {
        nickname: document.getElementById('pf-nick').value, email: document.getElementById('pf-email').value,
        telefone: document.getElementById('pf-tel').value, localidade: document.getElementById('pf-loc').value,
        uid: document.getElementById('pf-uid').value, dispositivo: document.getElementById('pf-disp').value,
        etiquetas: [...document.querySelectorAll('#pf-etiq input:checked')].map(i => i.value),
        funcoes: [...document.querySelectorAll('#pf-func input:checked')].map(i => i.value),
        videos: [0, 1, 2].map(i => document.getElementById('pf-v' + i).value.trim())
      });
      me = r.user; perfil = r.perfil;
      msg(out, r.emailEnviado ? 'Perfil salvo. Enviamos um link para confirmar o novo e-mail.' : 'Perfil salvo.', 'ok');
    } catch (err) { msg(out, err.message); }
    btn.disabled = false;
  });
  document.getElementById('pfFile').addEventListener('change', e => {
    const f = e.target.files[0]; if (!f) return;
    const img = new Image();
    img.onload = async () => {
      const max = 800, k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src);
      try { perfil = (await api('POST', '/api/me/foto', { foto: c.toDataURL('image/jpeg', 0.86) })).perfil; fotoPerfil(); toast('Foto atualizada.'); }
      catch (err) { toast(err.message); }
      e.target.value = '';
    };
    img.onerror = () => toast('Não foi possível ler esta imagem.');
    img.src = URL.createObjectURL(f);
  });
  document.getElementById('pfDel').onclick = async () => {
    if (!confirm('Remover sua foto de perfil?')) return;
    try { perfil = (await api('DELETE', '/api/me/foto', {})).perfil; fotoPerfil(); } catch (err) { toast(err.message); }
  };
  document.getElementById('passForm').addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target;
    try { await api('PATCH', '/api/me', { senhaAtual: f.senhaAtual.value, novaSenha: f.novaSenha.value }); f.reset(); msg(document.getElementById('passMsg'), 'Senha alterada com sucesso.', 'ok'); }
    catch (err) { msg(document.getElementById('passMsg'), err.message); }
  });

  /* ---------- vídeos das trilhas (somente as do membro) ---------- */
  const openTracks = new Set();
  async function loadTrilhas() {
    const { trilhas, funcoes } = await api('GET', '/api/trilhas');
    if (!openTracks.size && trilhas[0]) openTracks.add(trilhas[0].id);
    document.getElementById('trilhasNota').textContent = staff
      ? 'Aqui aparecem só as aulas que já têm vídeo. Para vincular vídeos, use Administração → Vídeos das trilhas.'
      : 'Todas as trilhas estão liberadas para você. Assista às aulas e marque cada módulo ao concluí-lo.';
    const el = document.getElementById('tracks');
    el.innerHTML = trilhas.length ? trilhas.map(t => {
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
    }).join('') : '<div class="empty"><b>Nenhum vídeo publicado ainda</b>As aulas aparecem aqui assim que a administração vincular os vídeos.</div>';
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

  /* ---------- jogadas da matilha ---------- */
  const FILTROS_JG = [['', 'Todos'], ['Rushador 1 (Entry Fragger)', 'Rushador 1'], ['Rushador 2 (Second Fragger)', 'Rushador 2'], ['Suporte (Support)', 'Suporte'], ['Flanqueador (Flanker)', 'Flanqueador'], ['Fullgás', 'Fullgás'], ['🔥', '🔥 Mais curtidas']];
  const curta = f => String(f || '').replace(/\s*\(.*\)$/, '');
  const thumb = v => `https://i.ytimg.com/vi/${encodeURIComponent(v)}/hqdefault.jpg`;
  const quando = iso => { const d = Math.floor((Date.now() - new Date(iso)) / 86400000); return d <= 0 ? 'hoje' : d === 1 ? 'há 1 dia' : `há ${d} dias`; };
  let jgCache = { jogadas: [], funcoes: [], max: 3 }, jgFiltro = '';
  async function fetchJogadas() { jgCache = await api('GET', '/api/jogadas'); return jgCache; }

  function cardJogada(j, opt = {}) {
    return `<div class="jg" data-j="${esc(j.id)}">
      <button type="button" class="jg-th" data-v="${esc(j.videoId)}" style="background-image:url('${thumb(j.videoId)}')" aria-label="Assistir jogada de ${esc(j.nickname)}">
        <span class="jg-play">▶</span>${j.destaque && !opt.semSelo ? '<span class="jg-star">★ Jogada da semana</span>' : ''}</button>
      <div class="jg-b">
        <div class="jg-top"><b>${esc(comTag(j.classe, j.nickname))}</b>${j.funcao ? `<span class="tag">${esc(curta(j.funcao))}</span>` : ''}</div>
        <p>${esc(j.desc)}</p>
        <div class="jg-ft">
          <button type="button" class="jg-fire ${j.curti ? 'on' : ''}" data-fogo="${esc(j.id)}" ${j.minha ? 'disabled title="Sua jogada"' : 'title="Curtir"'}>🔥 <span>${j.fogo}</span></button>
          <small>${quando(j.createdAt)}</small>
        </div>
        ${staff && !opt.semAdm ? `<div class="jg-adm"><button type="button" data-dest="${esc(j.id)}">${j.destaque ? '★ Tirar destaque' : '☆ Jogada da semana'}</button><button type="button" data-del="${esc(j.id)}">Remover</button></div>` : ''}
      </div></div>`;
  }
  function ligarCards(root, recarregar) {
    root.querySelectorAll('.jg-th').forEach(b => b.onclick = () => {
      const f = document.createElement('div'); f.className = 'jg-th jg-on';
      f.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(b.dataset.v)}?autoplay=1&rel=0&modestbranding=1" title="Jogada" allow="autoplay; accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
      b.replaceWith(f);
    });
    root.querySelectorAll('[data-fogo]').forEach(b => b.onclick = async () => {
      try { const r = await api('POST', `/api/jogadas/${b.dataset.fogo}/fogo`, {}); b.classList.toggle('on', r.curti); b.querySelector('span').textContent = r.fogo;
        const j = jgCache.jogadas.find(x => x.id === b.dataset.fogo); if (j) { j.fogo = r.fogo; j.curti = r.curti; } }
      catch (e) { toast(e.message); }
    });
    root.querySelectorAll('[data-dest]').forEach(b => b.onclick = async () => {
      try { const r = await api('POST', `/api/jogadas/${b.dataset.dest}/destaque`, {}); toast(r.destaque ? 'Marcada como Jogada da semana.' : 'Destaque removido.'); recarregar(); } catch (e) { toast(e.message); }
    });
    root.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      if (!confirm('Remover esta jogada da página?')) return;
      try { await api('DELETE', '/api/jogadas/' + b.dataset.del, {}); toast('Jogada removida.'); recarregar(); } catch (e) { toast(e.message); }
    });
  }

  async function loadJogadas() {
    await fetchJogadas();
    const filt = document.getElementById('jgFiltro');
    filt.innerHTML = FILTROS_JG.map(([k, l]) => `<button type="button" class="${k === jgFiltro ? 'on' : ''}" data-f="${esc(k)}">${esc(l)}</button>`).join('');
    filt.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { jgFiltro = b.dataset.f; loadJogadas(); });
    let lista = jgCache.jogadas;
    if (jgFiltro === '🔥') lista = [...lista].sort((a, b) => b.fogo - a.fogo || b.createdAt.localeCompare(a.createdAt));
    else if (jgFiltro) lista = lista.filter(j => j.funcao === jgFiltro);
    const grid = document.getElementById('jgGrid');
    grid.innerHTML = lista.length ? lista.map(j => cardJogada(j)).join('')
      : `<div class="empty" style="grid-column:1/-1"><b>${jgFiltro ? 'Nenhuma jogada nessa função ainda' : 'Nenhuma jogada postada ainda'}</b>Seja o primeiro: clique em "Postar minha jogada" e cole o link do YouTube.</div>`;
    ligarCards(grid, loadJogadas);
  }
  document.getElementById('jgPostar').addEventListener('click', () => { irParaMinhas = true; });
  let irParaMinhas = false;

  async function loadRecentes() {
    const box = document.getElementById('jgRecentes');
    try { await fetchJogadas(); } catch { return; }
    const rec = [...jgCache.jogadas].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4);
    box.innerHTML = rec.length ? `<div class="jg-grid jg-4">${rec.map(j => cardJogada(j, { semSelo: true, semAdm: true })).join('')}</div>`
      : `<div class="empty"><b>Nenhuma jogada postada ainda</b>Mostre sua melhor jogada para a matilha: <a href="#perfil" class="red" data-ir-minhas>postar agora →</a></div>`;
    box.querySelector('[data-ir-minhas]')?.addEventListener('click', () => { irParaMinhas = true; });
    ligarCards(box, loadRecentes);
  }

  async function loadMinhas() {
    const el = document.getElementById('mjLista');
    try { await fetchJogadas(); } catch { return; }
    const minhas = jgCache.jogadas.filter(j => j.minha).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    document.getElementById('mjQtd').textContent = `· ${minhas.length} de ${jgCache.max} vagas usadas`;
    const optF = cur => `<option value="">Escolher…</option>` + jgCache.funcoes.map(f => `<option value="${esc(f)}" ${f === cur ? 'selected' : ''}>${esc(curta(f))}</option>`).join('');
    const linha = j => `<form class="mine-row ${j ? '' : 'vazio'}" data-id="${j ? esc(j.id) : ''}" novalidate>
      ${j ? `<div class="th" style="background-image:url('${thumb(j.videoId)}')"></div>` : '<div class="th">vaga livre</div>'}
      <label><span class="mk">Link do YouTube</span><input name="url" type="url" inputmode="url" placeholder="https://youtu.be/…" value="${j ? 'https://youtu.be/' + esc(j.videoId) : ''}" required></label>
      <label><span class="mk">Do que se trata</span><input name="desc" maxlength="140" placeholder="Ex.: capa de 3 no último círculo" value="${j ? esc(j.desc) : ''}" required></label>
      <label><span class="mk">Função na jogada</span><select name="funcao">${optF(j?.funcao)}</select></label>
      <div class="mine-acts">${j ? '<button class="btn sm" type="submit">Salvar</button><button class="btn sm ghost" type="button" data-rm>Remover</button>' : '<button class="btn sm" type="submit">Postar</button>'}</div>
    </form>`;
    el.innerHTML = minhas.map(linha).join('') + (minhas.length < jgCache.max ? linha(null) : '');
    el.querySelectorAll('form').forEach(f => {
      f.addEventListener('submit', async e => {
        e.preventDefault();
        const body = { url: f.url.value.trim(), desc: f.desc.value.trim(), funcao: f.funcao.value };
        const btn = f.querySelector('[type=submit]'); btn.disabled = true;
        try {
          if (f.dataset.id) { await api('PUT', '/api/jogadas/' + f.dataset.id, body); toast('Jogada atualizada.'); }
          else { await api('POST', '/api/jogadas', body); toast('Jogada postada! A matilha já pode ver e curtir. 🔥'); }
          loadMinhas();
        } catch (err) { toast(err.message); btn.disabled = false; }
      });
      f.querySelector('[data-rm]')?.addEventListener('click', async () => {
        if (!confirm('Remover esta jogada?')) return;
        try { await api('DELETE', '/api/jogadas/' + f.dataset.id, {}); toast('Jogada removida.'); loadMinhas(); } catch (err) { toast(err.message); }
      });
    });
    if (irParaMinhas) { irParaMinhas = false; setTimeout(() => document.getElementById('minhasJogadas').scrollIntoView({ behavior: 'smooth', block: 'start' }), 80); }
  }

  /* ---------- agenda (ADM) ---------- */
  function eventHTML(s) {
    const d = fmtDate(s);
    const st = s.status === 'cancelado' ? '<span class="tag red">Cancelado</span>' : s.status === 'realizado' ? '<span class="tag">Realizado</span>' : '';
    const can = s.status !== 'cancelado' && s.status !== 'realizado' && s.data >= today;
    return `<div class="event">
      <div class="date"><b>${d.d}</b><small>${d.m}</small></div>
      <div><h4>${esc(s.titulo)} ${st}</h4><p>${esc(s.tipo)} · ${esc(s.hora)}${s.responsavel ? ' · ' + esc(s.responsavel) : ''}${s.alvo !== 'todos' ? ' · somente ' + esc(s.alvo) + 's' : ''} · ${s.confirmados} confirmado(s)</p>${s.descricao ? `<p>${esc(s.descricao)}</p>` : ''}</div>
      <div class="acts">${can ? `
        <button class="btn sm ${s.minhaResposta === 'confirmado' ? '' : 'ghost'}" data-rsvp="confirmado" data-id="${esc(s.id)}">${s.minhaResposta === 'confirmado' ? '✓ Confirmado' : 'Confirmar'}</button>
        <button class="btn sm ghost" data-rsvp="ausente" data-id="${esc(s.id)}">${s.minhaResposta === 'ausente' ? 'Ausência informada' : 'Não poderei'}</button>` : ''}
      </div></div>`;
  }
  function bindRsvp(root, reload) {
    root.querySelectorAll('[data-rsvp]').forEach(b => b.addEventListener('click', async () => {
      let motivo = '';
      if (b.dataset.rsvp === 'ausente') motivo = prompt('Justifique a ausência (opcional):') || '';
      try { await api('POST', `/api/agenda/${b.dataset.id}/resposta`, { resposta: b.dataset.rsvp, motivo }); toast('Resposta registrada.'); reload(); }
      catch (e) { toast(e.message); }
    }));
  }
  async function loadAgenda() {
    const { agenda } = await api('GET', '/api/agenda');
    const el = document.getElementById('agendaList');
    const up = agenda.filter(s => s.data >= today), past = agenda.filter(s => s.data < today).reverse();
    el.innerHTML = (up.length ? up.map(eventHTML).join('') : '<div class="empty"><b>Nenhum treino agendado</b>Crie treinos em Administração → Agenda.</div>')
      + (past.length ? `<h3 style="margin:34px 0 4px">Histórico</h3>${past.slice(0, 10).map(eventHTML).join('')}` : '');
    bindRsvp(el, loadAgenda);
  }

  /* ---------- matilha (ADM) ---------- */
  let membros = [], filtro = '';
  async function loadMatilha() { membros = (await api('GET', '/api/membros')).membros; renderMatilha(); }
  function renderMatilha() {
    const list = membros.filter(m => !filtro || m.classe === filtro);
    document.getElementById('mList').innerHTML = list.length ? list.map(m => `
      <div class="athlete"><span class="avatar ${m.classe === 'CAT' ? 'cat' : 'dog'}">${initials(m.nickname)}</span>
      <span><b>${esc(m.nickname)} <span class="badge ${esc(m.classe)}">${esc(m.classe)}</span></b><small>${esc(m.funcao)} · ${esc(ROLE_LABEL[m.role] || 'Membro')}</small></span></div>`).join('')
      : '<div class="empty" style="grid-column:1/-1"><b>Ninguém por aqui ainda</b></div>';
  }
  document.getElementById('mFilter').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    filtro = b.dataset.f; document.querySelectorAll('#mFilter button').forEach(x => x.classList.toggle('on', x === b)); renderMatilha();
  });
})();
