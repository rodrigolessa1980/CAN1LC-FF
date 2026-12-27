// Nome com a TAG da classe, sem repetir quando o nick já começa com ela (ex.: DOGfather RL)
const comTag = (classe, nick) => { nick = String(nick || ''); classe = String(classe || ''); return !classe || nick.startsWith(classe.toUpperCase()) ? nick : classe + ' ' + nick; };
(async () => {
  const { api, esc, initials, toast, msg, ROLE_LABEL } = window.CAN1L;
  const items = [
    { id: 'resumo', label: 'Resumo', icon: 'painel' }, { id: 'membros', label: 'Membros' },
    { id: 'candidaturas', label: 'Candidaturas' }, { id: 'agenda', label: 'Agenda' }, { id: 'honra', label: 'Pontos de Honra', icon: 'honra' }, { id: 'galeria', label: 'Galeria', icon: 'galeria' }, { id: 'avisos', label: 'Avisos por e-mail', icon: 'avisos' }, { id: 'videos', label: 'Vídeos das trilhas', icon: 'video' }, { id: 'auditoria', label: 'Auditoria' }
  ];
  const loaders = { resumo: loadResumo, membros: loadUsers, candidaturas: loadCand, agenda: loadAgenda, honra: loadHonra, galeria: loadGaleria, avisos: loadAvisos, videos: loadVideos, auditoria: loadAudit };
  const shell = await Shell.start({ page: 'admin', items, requireStaff: true, onView: v => loaders[v]?.() });
  if (!shell) return;
  const me = shell.me;
  let users = [], meta = { funcoes: [], roles: [], status: [] }, filtro = '', busca = '';
  const STATUS_TAG = { pendente: 'warn', ativo: 'ok', recusado: 'red', desligado: '' };
  const fmt = iso => iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—';
  const opts = (list, cur, label = x => x) => list.map(x => `<option value="${esc(x)}" ${x === cur ? 'selected' : ''}>${esc(label(x))}</option>`).join('');

  async function fetchUsers() { const d = await api('GET', '/api/admin/usuarios'); users = d.usuarios; meta = d; }
  shell.route();

  /* ---------- resumo ---------- */
  async function loadResumo() {
    const [r] = await Promise.all([api('GET', '/api/admin/resumo'), fetchUsers()]);
    kAtivos.textContent = r.ativos; kDogs.textContent = r.dogs; kCats.textContent = r.cats;
    kPend.textContent = r.pendentes; kCand.textContent = r.candidaturas; kTreinos.textContent = r.treinos;
    renderFuncoes();
    const pend = users.filter(u => u.status === 'pendente');
    pendList.innerHTML = pend.length ? pend.map(u => `
      <div class="event" style="grid-template-columns:52px 1fr auto">
        <span class="avatar ${u.classe === 'CAT' ? 'cat' : 'dog'}">${initials(u.nickname)}</span>
        <div><h4>${esc(u.nickname)} <span class="badge ${esc(u.classe)}">${esc(u.classe)}</span></h4><p>${esc(u.email)} · ${esc(u.funcao)} · cadastrado em ${fmt(u.createdAt)}</p></div>
        <div class="acts"><button class="btn sm" data-approve="${esc(u.id)}">Aprovar</button><button class="btn sm ghost" data-refuse="${esc(u.id)}">Recusar</button></div>
      </div>`).join('') : '<div class="empty"><b>Nenhum cadastro pendente</b>Novos pedidos de entrada aparecem aqui.</div>';
    pendList.querySelectorAll('[data-approve]').forEach(b => b.onclick = () => setUser(b.dataset.approve, { status: 'ativo' }, 'Membro aprovado.', loadResumo));
    pendList.querySelectorAll('[data-refuse]').forEach(b => b.onclick = () => confirm('Recusar este cadastro?') && setUser(b.dataset.refuse, { status: 'recusado' }, 'Cadastro recusado.', loadResumo));
  }

  /* cards de função: clique filtra a lista abaixo */
  const CARDS_FUNCAO = [
    { id: '', nome: 'Total de membros', sub: 'membros ativos' },
    { id: 'Rushador 1 (Entry Fragger)', nome: 'Rushador 1', sub: 'Entry Fragger' },
    { id: 'Rushador 2 (Second Fragger)', nome: 'Rushador 2', sub: 'Second Fragger' },
    { id: 'Suporte (Support)', nome: 'Suporte', sub: 'Support' },
    { id: 'Flanqueador (Flanker)', nome: 'Flanqueador', sub: 'Flanker' },
    { id: 'Fullgás', nome: 'Fullgás', sub: 'agressivo total' }
  ];
  let filtroFuncao = '';
  function renderFuncoes() {
    const ativos = users.filter(u => u.status === 'ativo');
    const com = f => f ? ativos.filter(u => (u.funcoes || []).includes(f)) : ativos;
    fCards.innerHTML = CARDS_FUNCAO.map(c => `
      <button type="button" class="fcard ${c.id === filtroFuncao ? 'on' : ''}" data-fn="${esc(c.id)}">
        <small>${esc(c.nome)}</small><b>${com(c.id).length}</b><span>${esc(c.sub)}</span>
      </button>`).join('');
    fCards.querySelectorAll('[data-fn]').forEach(b => b.onclick = () => { filtroFuncao = b.dataset.fn; renderFuncoes(); });
    const card = CARDS_FUNCAO.find(c => c.id === filtroFuncao);
    const lista = com(filtroFuncao).sort((a, b) => a.classe.localeCompare(b.classe) || a.nickname.localeCompare(b.nickname, 'pt-BR'));
    fTitulo.textContent = filtroFuncao ? card.nome : 'Todos os membros';
    fQtd.textContent = lista.length + (lista.length === 1 ? ' membro' : ' membros');
    fList.innerHTML = lista.length ? lista.map(u => `
      <div class="fmem">
        <span class="avatar ${u.classe === 'CAT' ? 'cat' : 'dog'}">${initials(u.nickname)}</span>
        <div><h4>${esc(comTag(u.classe, u.nickname))}</h4>
          <p>${(u.funcoes || []).length ? u.funcoes.map(f => `<span class="tag ${f === filtroFuncao ? 'hl' : ''}">${esc(f)}</span>`).join('') : '<span class="muted">Funções não marcadas</span>'}</p></div>
      </div>`).join('') : '<div class="empty"><b>Ninguém com essa função</b>Os membros marcam as funções em "Meu perfil".</div>';
  }

  async function setUser(id, body, ok, reload) {
    try { await api('PATCH', '/api/admin/usuarios/' + id, body); toast(ok); reload && reload(); }
    catch (e) { toast(e.message); reload && reload(); }
  }

  /* ---------- membros ---------- */
  async function loadUsers() { await fetchUsers(); renderUsers(); }
  function renderUsers() {
    const q = busca.toLowerCase();
    const list = users.filter(u => (!filtro || u.classe === filtro || u.status === filtro) && (!q || u.nickname.toLowerCase().includes(q) || (u.email || '').includes(q)));
    uBody.innerHTML = list.length ? list.map(u => `
      <tr data-id="${esc(u.id)}">
        <td><div style="display:flex;gap:12px;align-items:center"><span class="avatar ${u.classe === 'CAT' ? 'cat' : 'dog'}" style="width:38px;height:38px;font-size:13px">${initials(u.nickname)}</span>
          <span><b style="color:#fff">${esc(u.nickname)}</b>${u.id === me.id ? ' <span class="tag">você</span>' : ''}<br><small class="muted">${u.email ? esc(u.email) + (u.emailConfirmado ? ' ✓' : ' · não confirmado') : 'sem e-mail'}</small>${u.primeiroAcesso ? '<br><span class="tag warn" style="margin-top:6px">1º acesso pendente</span>' : ''}</span></div></td>
        <td><select class="mini-select" data-k="classe">${opts(['DOG', 'CAT'], u.classe)}</select></td>
        <td style="max-width:260px"><span style="font-size:12.5px;color:#cfced5">${(u.funcoes || []).length ? u.funcoes.map(esc).join('<br>') : '<span class="muted">—</span>'}</span><br><button class="btn sm ghost" style="margin-top:6px" data-func="${esc(u.id)}">Editar</button></td>
        <td><select class="mini-select" data-k="role">${opts(meta.roles, u.role, r => ROLE_LABEL[r])}</select></td>
        <td><select class="mini-select" data-k="status">${opts(meta.status, u.status, s => s[0].toUpperCase() + s.slice(1))}</select>
            <div style="margin-top:6px"><span class="tag ${STATUS_TAG[u.status]}">${esc(u.status)}</span></div></td>
        <td style="min-width:110px"><div class="pct" style="font-size:11.5px;color:var(--muted);margin-bottom:6px">${u.progresso}%</div><div class="bar"><i style="width:${u.progresso}%"></i></div></td>
        <td class="muted" style="font-size:12px;white-space:nowrap">Último acesso<br>${fmt(u.lastLoginAt)}<br><button class="btn sm ghost" style="margin-top:8px" data-pw="${esc(u.id)}">Redefinir senha</button></td>
      </tr>`).join('') : '<tr><td colspan="7"><div class="empty" style="border:0"><b>Nenhum membro encontrado</b></div></td></tr>';
    uBody.querySelectorAll('select').forEach(s => s.addEventListener('change', () => {
      const id = s.closest('tr').dataset.id, k = s.dataset.k;
      if (k === 'status' && s.value === 'desligado' && !confirm('Desligar este membro? O acesso interno é revogado na hora.')) { renderUsers(); return; }
      setUser(id, { [k]: s.value }, 'Membro atualizado.', loadUsers);
    }));
  }
  // editar funções (até 5)
  const fDlg = document.getElementById('fDialog'); let fUser = null;
  fDlg.querySelector('[data-close]').onclick = () => fDlg.close();
  const pickHTML = (lista, marcadas) => lista.map(t => `<label><input type="checkbox" value="${esc(t)}" ${marcadas.includes(t) ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('');
  const limitar = (box, max) => box.onchange = e => { if (box.querySelectorAll('input:checked').length > max) { e.target.checked = false; toast(`No máximo ${max} funções.`); } };
  document.getElementById('fSalvar').onclick = async () => {
    const funcoes = [...document.querySelectorAll('#fPick input:checked')].map(i => i.value);
    try { await api('PATCH', '/api/admin/usuarios/' + fUser.id, { funcoes }); fDlg.close(); toast('Funções atualizadas.'); loadUsers(); } catch (err) { toast(err.message); }
  };
  uBody.addEventListener('click', e => {
    const b = e.target.closest('[data-func]'); if (!b) return;
    fUser = users.find(x => x.id === b.dataset.func);
    document.getElementById('fTitle').textContent = 'Funções de ' + fUser.nickname;
    const box = document.getElementById('fPick'); box.innerHTML = pickHTML(meta.funcoes, fUser.funcoes || []); limitar(box, 5);
    fDlg.showModal();
  });
  uBody.addEventListener('click', async e => {
    const b = e.target.closest('[data-pw]'); if (!b) return;
    const u = users.find(x => x.id === b.dataset.pw);
    const nova = prompt(`Senha provisória para ${u.nickname} (mínimo 6 caracteres).\nNo próximo acesso o membro será obrigado a criar uma senha nova.`, '123456');
    if (!nova) return;
    try { await api('PATCH', '/api/admin/usuarios/' + u.id, { novaSenha: nova }); toast('Senha redefinida. O membro vai criar uma nova no próximo acesso.'); }
    catch (err) { toast(err.message); }
  });
  uFilter.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; filtro = b.dataset.f; uFilter.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); renderUsers(); });
  uSearch.addEventListener('input', () => { busca = uSearch.value.trim(); renderUsers(); });

  /* ---------- cadastrar membro ---------- */
  const dlg = document.getElementById('addDialog');
  document.querySelectorAll('[data-open="addDialog"]').forEach(b => b.addEventListener('click', async () => {
    if (!meta.roles.length) await fetchUsers();
    addForm.role.innerHTML = opts(meta.roles.filter(r => r !== 'admin' || me.role === 'admin'), 'membro', r => ROLE_LABEL[r]);
    const nf = document.getElementById('n-func'); nf.innerHTML = meta.funcoes.map(t => `<label><input type="checkbox" value="${esc(t)}"><span>${esc(t)}</span></label>`).join('');
    nf.onchange = e => { if (nf.querySelectorAll('input:checked').length > 5) { e.target.checked = false; toast('No máximo 5 funções.'); } };
    dlg.showModal();
  }));
  dlg.querySelector('[data-close]').onclick = () => dlg.close();
  addForm.addEventListener('submit', async e => {
    e.preventDefault(); const f = new FormData(addForm);
    try {
      const body = Object.fromEntries(f); body.funcoes = [...document.querySelectorAll('#n-func input:checked')].map(i => i.value);
      await api('POST', '/api/admin/usuarios', body);
      addForm.reset(); dlg.close(); toast('Membro cadastrado e ativo.');
      shell.route();
    } catch (err) { msg(addMsg, err.message); }
  });

  /* ---------- candidaturas ---------- */
  const CST = ['recebida', 'em avaliação', 'convocada', 'aprovada', 'recusada'];
  async function loadCand() {
    const { candidaturas } = await api('GET', '/api/admin/candidaturas');
    cList.innerHTML = candidaturas.length ? candidaturas.map(c => `
      <div class="box" data-id="${esc(c.id)}">
        <h3><span>${esc(c.nickname)} ${c.classe ? `<span class="badge ${esc(c.classe)}">${esc(c.classe)}</span>` : ''} <small class="muted" style="font-weight:500">· protocolo ${esc(c.id.slice(0, 8).toUpperCase())}</small></span>
          <select class="mini-select" data-cst>${opts(CST, c.status)}</select></h3>
        <div class="grid g3" style="margin-bottom:16px">
          <div class="card" style="padding:18px"><span class="idx" style="margin-bottom:8px">Contato</span><p>${esc(c.contato)}</p></div>
          <div class="card" style="padding:18px"><span class="idx" style="margin-bottom:8px">Função</span><p>${esc(c.funcao || '—')}</p></div>
          <div class="card" style="padding:18px"><span class="idx" style="margin-bottom:8px">Disponibilidade</span><p>${esc(c.disponibilidade || '—')}</p></div>
        </div>
        ${c.experiencia ? `<p class="muted" style="font-size:14px">${esc(c.experiencia)}</p>` : ''}
        ${c.video ? `<p style="font-size:14px">Vídeo: <span class="red">${esc(c.video)}</span></p>` : ''}
        <div class="field" style="margin-top:14px"><label>Notas privadas da avaliação</label><textarea data-notas maxlength="1000" style="min-height:70px">${esc(c.notas)}</textarea></div>
        <p class="muted" style="font-size:12px;margin:10px 0 0">Recebida em ${fmt(c.createdAt)}</p>
      </div>`).join('') : '<div class="empty"><b>Nenhuma candidatura ainda</b>As inscrições feitas na seção Recrutamento do site aparecem aqui.</div>';
    cList.querySelectorAll('[data-cst]').forEach(s => s.onchange = () => patchCand(s.closest('.box').dataset.id, { status: s.value }));
    cList.querySelectorAll('[data-notas]').forEach(t => t.onchange = () => patchCand(t.closest('.box').dataset.id, { notas: t.value }));
  }
  async function patchCand(id, body) { try { await api('PATCH', '/api/admin/candidaturas/' + id, body); toast('Candidatura atualizada.'); } catch (e) { toast(e.message); } }

  /* ---------- agenda ---------- */
  async function loadAgenda() {
    const { agenda } = await api('GET', '/api/admin/agenda');
    aList.innerHTML = agenda.length ? agenda.slice().reverse().map(s => {
      const conf = s.respostas.filter(r => r.resposta === 'confirmado'), aus = s.respostas.filter(r => r.resposta === 'ausente');
      return `<div class="event" style="grid-template-columns:74px 1fr" data-id="${esc(s.id)}">
        <div class="date"><b>${esc(s.data.slice(8))}</b><small>${esc(s.data.slice(5, 7))}/${esc(s.data.slice(2, 4))}</small></div>
        <div><h4>${esc(s.titulo)} <span class="tag">${esc(s.alvo === 'todos' ? 'Todos' : s.alvo)}</span></h4>
          <p>${esc(s.tipo)} · ${esc(s.hora)}${s.responsavel ? ' · ' + esc(s.responsavel) : ''}</p>
          <p style="margin-top:6px">✓ ${conf.length} confirmado(s)${conf.length ? ': ' + conf.map(r => esc(r.nickname)).join(', ') : ''}${aus.length ? ` · ✕ ${aus.length} ausência(s): ` + aus.map(r => esc(r.nickname) + (r.motivo ? ` (${esc(r.motivo)})` : '')).join(', ') : ''}</p>
          <div style="margin-top:10px"><select class="mini-select" data-st>${opts(['planejado', 'confirmado', 'realizado', 'cancelado'], s.status)}</select></div>
        </div></div>`;
    }).join('') : '<div class="empty"><b>Agenda vazia</b>Publique o primeiro treino no formulário ao lado.</div>';
    aList.querySelectorAll('[data-st]').forEach(sel => sel.onchange = async () => {
      try { await api('PATCH', '/api/admin/agenda/' + sel.closest('.event').dataset.id, { status: sel.value }); toast('Status do treino atualizado.'); } catch (e) { toast(e.message); }
    });
  }
  aForm.addEventListener('submit', async e => {
    e.preventDefault();
    try {
      const body = Object.fromEntries(new FormData(aForm)); body.avisar = !!body.avisar;
      const r = await api('POST', '/api/admin/agenda', body); aForm.reset();
      msg(aMsg, 'Treino publicado na agenda dos membros.' + (r.aviso ? ` Aviso enviado para ${r.aviso.enviados} membro(s) por e-mail.` : body.avisar ? ' (Envio de e-mails ainda não configurado.)' : ''), 'ok'); loadAgenda();
    }
    catch (err) { msg(aMsg, err.message); }
  });

  /* ---------- pontos de honra ---------- */
  const nf = n => Number(n).toLocaleString('pt-BR');
  const brDate = d => d.split('-').reverse().join('/');
  if (!hForm.semana.value) hForm.semana.value = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  async function loadHonra() {
    const { semanas } = await api('GET', '/api/admin/honra');
    hWeeks.innerHTML = semanas.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Semana</th><th>Título</th><th>No ranking</th><th>Sem TAG</th><th>1º lugar</th><th></th></tr></thead><tbody>${semanas.map(w => `
      <tr><td><b style="color:#fff">${brDate(w.semana)}</b></td><td>${esc(w.titulo)}</td><td>${w.total}</td><td>${w.semTag}</td>
      <td>${w.lider ? `<span class="badge ${esc(w.lider.classe)}">${esc(w.lider.classe)}</span> ${esc(w.lider.nick)} · ${nf(w.lider.pontos)}` : '—'}</td>
      <td style="text-align:right"><button class="btn sm" data-hart="${esc(w.semana)}">Gerar imagem</button> <a class="btn sm ghost" href="/#ranking" target="_blank">Ver no site</a> <button class="btn sm ghost" data-hdel="${esc(w.semana)}">Excluir</button></td></tr>`).join('')}</tbody></table></div>`
      : '<div class="empty"><b>Nenhuma semana publicada ainda</b></div>';
    hWeeks.querySelectorAll('[data-hart]').forEach(b => b.onclick = () => openArt(b.dataset.hart));
    hWeeks.querySelectorAll('[data-hdel]').forEach(b => b.onclick = async () => {
      if (!confirm(`Excluir o ranking da semana ${brDate(b.dataset.hdel)}? Essa ação não pode ser desfeita.`)) return;
      try { await api('DELETE', '/api/admin/honra/' + b.dataset.hdel, {}); toast('Semana excluída.'); loadHonra(); } catch (e) { toast(e.message); }
    });
  }
  async function previewHonra() {
    const r = await api('POST', '/api/admin/honra/preview', { texto: hForm.texto.value });
    hCount.textContent = `${r.entradas.length} no ranking · ${r.semTag.length} sem TAG`;
    hPrevBox.innerHTML = (r.entradas.length ? `<table class="table"><thead><tr><th>#</th><th>Classe</th><th>Nick</th><th style="text-align:right">Pontos</th></tr></thead><tbody>${r.entradas.map(e => `<tr><td>${e.pos}</td><td><span class="badge ${esc(e.classe)}">${esc(e.classe)}</span></td><td>${esc(e.nick)}</td><td style="text-align:right">${nf(e.pontos)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty"><b>Nenhum DOG ou CAT encontrado</b></div>')
      + (r.semTag.length ? `<div class="notag" style="margin-top:16px"><b>Sem TAG (não participam)</b><ul>${r.semTag.map(x => `<li>${esc(x.nick)} <span>${nf(x.pontos)}</span></li>`).join('')}</ul></div>` : '')
      + (r.ignoradas.length ? `<p class="muted" style="font-size:12.5px;margin-top:14px">Linhas ignoradas: ${r.ignoradas.map(esc).join(' · ')}</p>` : '');
    return r;
  }
  hPrev.onclick = () => previewHonra().catch(e => toast(e.message));
  hForm.addEventListener('submit', async e => {
    e.preventDefault();
    const body = { semana: hForm.semana.value, titulo: hForm.titulo.value, texto: hForm.texto.value };
    try {
      await previewHonra();
      let r;
      try { r = await api('POST', '/api/admin/honra', body); }
      catch (err) {
        if (err.status === 409 && confirm(`Já existe um ranking da semana ${brDate(body.semana)}. Substituir pelo novo?`)) r = await api('POST', '/api/admin/honra', { ...body, substituir: true });
        else throw err;
      }
      msg(hMsg, `Ranking publicado: ${r.total} membros no ranking e ${r.semTag} sem TAG. Já está no site.`, 'ok');
      loadHonra();
    } catch (err) { msg(hMsg, err.message); }
  });

  /* ---------- avisos por e-mail ---------- */
  async function loadAvisos() {
    const i = await api('GET', '/api/admin/avisos/info');
    avInfo.innerHTML = i.envioAtivo
      ? `<div><b>Envio ativo pelo e-mail da guilda.</b><p>Recebem avisos: ${i.todos} membro(s) com e-mail confirmado (${i.dogs} DOGs · ${i.cats} CATs). ${i.semConfirmar} ainda sem e-mail confirmado.</p></div>`
      : `<div><b>O envio de e-mails ainda não está configurado.</b><p>Falta cadastrar na Vercel a senha de app do Gmail da guilda (variável SMTP_PASS). Depois disso, os avisos, as confirmações e a recuperação de senha passam a funcionar.</p></div>`;
    avEnviar.disabled = !i.envioAtivo;
  }
  avForm.addEventListener('submit', async e => {
    e.preventDefault();
    const alvo = document.getElementById('av-alvo'), nome = alvo.options[alvo.selectedIndex].text;
    if (!confirm(`Enviar este aviso por e-mail para: ${nome}?`)) return;
    avEnviar.disabled = true;
    try {
      const r = await api('POST', '/api/admin/avisos', { alvo: alvo.value, assunto: document.getElementById('av-assunto').value, mensagem: document.getElementById('av-msg').value });
      msg(avMsg, r.total ? `Aviso enviado para ${r.enviados} de ${r.total} membro(s).` : 'Nenhum membro com e-mail confirmado nesse grupo ainda.', r.enviados || !r.total ? 'ok' : 'err');
      if (r.enviados) avForm.reset();
    } catch (err) { msg(avMsg, err.message); }
    avEnviar.disabled = false;
  });

  /* ---------- galeria de membros ---------- */
  let gal = [], gEdit = null, gFoto = null;
  const gDlg = document.getElementById('gDialog');
  gDlg.querySelector('[data-close]').onclick = () => gDlg.close();
  async function loadGaleria() {
    const d = await api('GET', '/api/admin/galeria'); gal = d.galeria;
    if (!meta.funcoes.length) await fetchUsers();
    gList.innerHTML = gal.length ? gal.map(g => `
      <div class="gitem ${g.visivel === false ? 'off' : ''}">
        <img src="${esc(g.foto)}" alt="${esc(g.nick)}" loading="lazy">
        <div class="gm"><b><span class="badge ${esc(g.classe)}">${esc(g.classe)}</span> ${esc(g.nick)}</b><small>${esc(g.legenda || g.funcao || '—')}${g.visivel === false ? ' · oculta' : ''}</small>
          <div class="ga"><button class="btn sm ghost" data-gedit="${esc(g.id)}">Editar</button><button class="btn sm ghost" data-gvis="${esc(g.id)}">${g.visivel === false ? 'Mostrar' : 'Ocultar'}</button><button class="btn sm ghost" data-gdel="${esc(g.id)}">Excluir</button></div></div>
      </div>`).join('') : '<div class="empty" style="grid-column:1/-1"><b>Galeria vazia</b>Clique em "Adicionar foto" para publicar o primeiro membro.</div>';
  }
  function abrirGal(g) {
    gEdit = g || null; gFoto = null; gMsg.className = 'msg';
    gDlgTitle.textContent = g ? 'Editar foto' : 'Adicionar foto';
    document.getElementById('g-user').innerHTML = '<option value="">— nenhum —</option>' + users.filter(u => u.status === 'ativo').map(u => `<option value="${esc(u.id)}">${esc(u.classe || '')} ${esc(u.nickname)}</option>`).join('');
    document.getElementById('g-funcao').innerHTML = '<option value="">—</option>' + meta.funcoes.map(f => `<option>${esc(f)}</option>`).join('');
    document.getElementById('g-user').value = g?.userId || '';
    document.getElementById('g-nick').value = g?.nick || '';
    document.getElementById('g-classe').value = g?.classe || 'DOG';
    document.getElementById('g-funcao').value = g?.funcao || '';
    document.getElementById('g-leg').value = g?.legenda || '';
    document.getElementById('g-vis').checked = g ? g.visivel !== false : true;
    gPrev.src = g?.foto || 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
    gFile.value = ''; gDlg.showModal();
  }
  gNovo.onclick = async () => { if (!users.length) await fetchUsers(); abrirGal(null); };
  document.getElementById('g-user').onchange = e => {
    const u = users.find(x => x.id === e.target.value); if (!u) return;
    document.getElementById('g-nick').value = u.nickname; document.getElementById('g-classe').value = u.classe || 'DOG';
    if (u.funcoes && u.funcoes[0]) document.getElementById('g-funcao').value = u.funcoes[0];
  };
  // reduz a foto no navegador antes de enviar (máx. 1000 px, JPEG)
  gFile.onchange = () => {
    const f = gFile.files[0]; if (!f) return;
    const img = new Image();
    img.onload = () => {
      const max = 1000, k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      gFoto = c.toDataURL('image/jpeg', 0.86); gPrev.src = gFoto; URL.revokeObjectURL(img.src);
    };
    img.onerror = () => toast('Não foi possível ler esta imagem.');
    img.src = URL.createObjectURL(f);
  };
  gForm.addEventListener('submit', async e => {
    e.preventDefault();
    const body = { userId: document.getElementById('g-user').value || null, nick: document.getElementById('g-nick').value, classe: document.getElementById('g-classe').value,
      funcao: document.getElementById('g-funcao').value, legenda: document.getElementById('g-leg').value, visivel: document.getElementById('g-vis').checked };
    if (gFoto) body.foto = gFoto;
    if (!gEdit && !gFoto) return msg(gMsg, 'Escolha uma foto.');
    gSalvar.disabled = true;
    try {
      let r = null;
      if (gEdit) await api('PATCH', '/api/admin/galeria/' + gEdit.id, body); else r = await api('POST', '/api/admin/galeria', body);
      gDlg.close();
      toast(r && r.contaCriada ? `Foto adicionada e conta de ${r.contaCriada} criada: primeiro acesso com o nick e a senha 123456.` : 'Galeria atualizada.');
      loadGaleria();
    } catch (err) { msg(gMsg, err.message); }
    gSalvar.disabled = false;
  });
  gList.addEventListener('click', async e => {
    const ed = e.target.closest('[data-gedit]'), vis = e.target.closest('[data-gvis]'), del = e.target.closest('[data-gdel]');
    try {
      if (ed) { if (!users.length) await fetchUsers(); abrirGal(gal.find(g => g.id === ed.dataset.gedit)); }
      if (vis) { const g = gal.find(x => x.id === vis.dataset.gvis); await api('PATCH', '/api/admin/galeria/' + g.id, { visivel: g.visivel === false }); loadGaleria(); }
      if (del) { const g = gal.find(x => x.id === del.dataset.gdel); if (confirm(`Excluir a foto de ${g.nick} da galeria? Essa ação não pode ser desfeita.`)) { await api('DELETE', '/api/admin/galeria/' + g.id, {}); toast('Foto excluída.'); loadGaleria(); } }
    } catch (err) { toast(err.message); }
  });

  /* ---------- quadro de honra (imagem para divulgação) ---------- */
  // posições medidas na arte original (900 x 1600)
  const ART = { rows: [553, 627, 699, 773, 847, 921, 993, 1067, 1139, 1213, 1281, 1351], h: 58,
    em: [132, 197], nome: [213, 643], a: [661, 752], pt: [768, 858] };
  const loadImg = src => new Promise((ok, err) => { const i = new Image(); i.onload = () => ok(i); i.onerror = err; i.src = src; });
  let artData = null, artSemana = '';
  const artDlg = document.getElementById('artDialog');
  artDlg.querySelector('[data-close]').onclick = () => artDlg.close();
  async function openArt(semana) {
    artSemana = semana;
    artData = (await api('GET', '/api/public/honra?semana=' + encodeURIComponent(semana))).atual;
    artDlg.showModal(); drawArt();
  }
  function fit(ctx, text, max, size, weight = 800) {
    let s = size; ctx.font = `${weight} ${s}px Manrope, 'Segoe UI', sans-serif`;
    while (ctx.measureText(text).width > max && s > 14) { s -= 1; ctx.font = `${weight} ${s}px Manrope, 'Segoe UI', sans-serif`; }
  }
  async function drawArt() {
    const c = document.getElementById('artCanvas'), ctx = c.getContext('2d');
    const [bg, dog, cat] = await Promise.all(['/assets/img/quadro-honra.jpg', '/assets/img/logo-dogs.jpg?v=2', '/assets/img/logo-cats.jpg?v=2'].map(loadImg));
    await document.fonts.ready;
    ctx.drawImage(bg, 0, 0, 900, 1600);
    const quem = document.getElementById('art-quem').value, colA = document.getElementById('art-a').value;
    const lista = artData.entradas.filter(e => !quem || e.classe === quem).slice(0, 12);
    lista.forEach((e, i) => {
      const y = ART.rows[i], top = y - ART.h / 2;
      // emblema da classe
      const em = e.classe === 'CAT' ? cat : dog, ew = ART.em[1] - ART.em[0] - 8;
      ctx.save(); ctx.beginPath(); ctx.rect(ART.em[0] + 4, top + 2, ew, ART.h - 4); ctx.clip();
      ctx.drawImage(em, ART.em[0] + 4 + (ew - (ART.h - 4)) / 2, top + 2, ART.h - 4, ART.h - 4); ctx.restore();
      ctx.textBaseline = 'middle'; ctx.shadowColor = 'rgba(160,60,255,.85)'; ctx.shadowBlur = 10;
      // nick
      const nome = comTag(e.classe, e.nick).toUpperCase();
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'left'; fit(ctx, nome, ART.nome[1] - ART.nome[0] - 36, 30);
      ctx.fillText(nome, ART.nome[0] + 18, y + 1);
      // coluna A
      let a = '';
      if (colA === 'classe') a = e.classe;
      if (colA === 'mov') a = e.anterior === undefined ? '' : e.anterior === null ? 'NOVO' : (e.anterior - e.pos > 0 ? '▲' + (e.anterior - e.pos) : e.anterior - e.pos < 0 ? '▼' + (e.pos - e.anterior) : '=');
      ctx.textAlign = 'center';
      if (a) { ctx.fillStyle = e.classe === 'CAT' && colA === 'classe' ? '#e7a8ff' : '#cfa8ff'; fit(ctx, a, ART.a[1] - ART.a[0] - 14, 24); ctx.fillText(a, (ART.a[0] + ART.a[1]) / 2, y + 1); }
      // pontos
      const pt = Number(e.pontos).toLocaleString('pt-BR');
      ctx.fillStyle = '#ffffff'; fit(ctx, pt, ART.pt[1] - ART.pt[0] - 12, 26); ctx.fillText(pt, (ART.pt[0] + ART.pt[1]) / 2, y + 1);
      ctx.shadowBlur = 0;
    });
    document.getElementById('artInfo').textContent = `Semana de ${brDate(artSemana)} · ${lista.length} membros no quadro.`;
  }
  document.getElementById('art-quem').onchange = drawArt;
  document.getElementById('art-a').onchange = drawArt;
  document.getElementById('artDown').onclick = () => {
    document.getElementById('artCanvas').toBlob(b => {
      const a = document.createElement('a'); a.href = URL.createObjectURL(b);
      const q = document.getElementById('art-quem').value;
      a.download = `quadro-honra-${artSemana}${q ? '-' + q.toLowerCase() + 's' : ''}.png`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, 'image/png');
  };

  /* ---------- vídeos (YouTube) ---------- */
  const thumb = id => id ? `style="background-image:url(https://i.ytimg.com/vi/${encodeURIComponent(id)}/mqdefault.jpg)"` : '';
  async function loadVideos() {
    const { trilhas } = await api('GET', '/api/admin/videos');
    vList.innerHTML = trilhas.map(t => `
      <div class="box"><h3>${esc(t.titulo)} <span class="tag">${t.modulos.filter(m => m.video).length}/${t.modulos.length} com vídeo</span></h3>
        ${t.modulos.map(m => `<div class="vrow" data-id="${esc(m.id)}">
          <div class="thumb" ${thumb(m.video)}>${m.video ? '' : 'sem vídeo'}</div>
          <div class="vcampos">
            <label>Título da aula<input data-f="titulo" maxlength="80" value="${esc(m.titulo)}" placeholder="${esc(m.tituloPadrao)}"></label>
            <label>Do que se trata o vídeo<textarea data-f="desc" maxlength="400" rows="2" placeholder="${esc(m.descPadrao)}">${esc(m.desc)}</textarea></label>
            <label>Link do YouTube<input data-f="url" placeholder="https://youtu.be/…" value="${m.video ? 'https://youtu.be/' + esc(m.video) : ''}"></label>
          </div>
          <div class="acts" style="display:flex;gap:8px"><button class="btn sm" data-save>Salvar</button>${m.video ? '<button class="btn sm ghost" data-del>Remover vídeo</button>' : ''}</div>
        </div>`).join('')}
      </div>`).join('');
    vList.querySelectorAll('[data-save],[data-del]').forEach(b => b.onclick = async () => {
      const row = b.closest('.vrow'), f = k => row.querySelector(`[data-f="${k}"]`).value;
      const body = b.hasAttribute('data-del') ? { url: '' } : { titulo: f('titulo'), desc: f('desc'), url: f('url') };
      try { await api('PUT', '/api/admin/videos/' + row.dataset.id, body); toast(b.hasAttribute('data-del') ? 'Vídeo removido.' : 'Aula salva.'); loadVideos(); }
      catch (e) { toast(e.message); }
    });
  }

  /* ---------- auditoria ---------- */
  const ACT = { login: 'Login', register: 'Novo cadastro', seed_admin: 'Admin inicial criado', profile_update: 'Atualizou perfil', password_change: 'Trocou senha', admin_update_user: 'Alterou membro', admin_create_user: 'Cadastrou membro', application: 'Nova candidatura', application_update: 'Avaliou candidatura', agenda_create: 'Criou treino', agenda_update: 'Atualizou treino', video_set: 'Vinculou vídeo', honra_publish: 'Publicou Pontos de Honra', honra_delete: 'Excluiu Pontos de Honra', galeria_add: 'Adicionou foto à galeria', aviso_email: 'Enviou aviso por e-mail', perfil_foto: 'Trocou a foto de perfil', galeria_edit: 'Editou foto da galeria', galeria_delete: 'Excluiu foto da galeria', admin_reset_password: 'Redefiniu senha', primeiro_acesso: 'Concluiu o primeiro acesso', email_confirmado: 'Confirmou o e-mail', reset_solicitado: 'Pediu recuperação de senha', senha_redefinida: 'Redefiniu a senha por e-mail', seed_membros: 'Contas da guilda criadas', video_remove: 'Removeu vídeo', aula_texto: 'Editou título/descrição de aula', jogada_remove: 'Removeu jogada de membro', jogada_destaque: 'Marcou Jogada da semana', conta_pela_galeria: 'Conta criada pela foto da galeria' };
  async function loadAudit() {
    const { eventos } = await api('GET', '/api/admin/auditoria');
    logBody.innerHTML = eventos.map(e => `<tr><td class="muted">${fmt(e.at)}</td><td>${esc(e.actor)}</td><td>${esc(ACT[e.action] || e.action)}${e.detail && typeof e.detail === 'object' ? ` <small class="muted">${esc(Object.entries(e.detail).map(([k, v]) => k + ': ' + v).join(', '))}</small>` : ''}</td><td>${esc(e.target || '')}</td></tr>`).join('');
  }
})();
