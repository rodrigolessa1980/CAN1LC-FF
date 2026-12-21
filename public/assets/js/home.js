// Nome com a TAG da classe, sem repetir quando o nick já começa com ela (ex.: DOGfather RL)
const comTag = (classe, nick) => { nick = String(nick || ''); classe = String(classe || ''); return !classe || nick.startsWith(classe.toUpperCase()) ? nick : classe + ' ' + nick; };
(() => {
  const { api, esc, msg, reveal } = window.CAN1L;
  const FUNCOES = ['Rushador 1 (Entry Fragger)', 'Rushador 2 (Second Fragger)', 'Suporte (Support)', 'Coringa (Flex)', 'Fuzileiro (Rifler)', 'Sniper', 'Flanqueador (Flanker)', 'Capitão (IGL)', 'Batedor (Scout)', 'Âncora (Anchor)', 'Granadeiro (Grenadier)', 'Finalizador (Finisher)', 'Fullgás'];

  // navegação
  const nav = document.getElementById('nav');
  const onScroll = () => nav.classList.toggle('scrolled', scrollY > 30);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  const burger = document.getElementById('burger'), links = document.getElementById('navLinks');
  burger.addEventListener('click', () => { const o = links.classList.toggle('open'); burger.setAttribute('aria-expanded', o); });
  links.addEventListener('click', e => { if (e.target.tagName === 'A') { links.classList.remove('open'); burger.setAttribute('aria-expanded', false); } });
  document.getElementById('year').textContent = new Date().getFullYear();
  reveal();

  // se já estiver logado, o botão leva direto ao painel
  api('GET', '/api/me').then(() => {
    const cta = document.getElementById('navCta'); cta.href = '/membros'; cta.textContent = 'Área do membro';
  }).catch(() => {});

  const fem = (t, c) => c === 'CAT' ? ({ Competidor: 'Competidora', 'Criador de conteúdo': 'Criadora de conteúdo' }[t] || t) : t;
  // contagem real de DOGs e CATs
  api('GET', '/api/public/matilha').then(d => {
    document.querySelector('[data-count="dogs"]').textContent = d.dogs;
    document.querySelector('[data-count="cats"]').textContent = d.cats;
    for (const c of ['DOG', 'CAT'])
      document.getElementById('lista' + c).innerHTML = d.membros.filter(m => m.classe === c)
        .map(m => `<li><span class="nk">${esc(m.nickname)}</span><span class="ps">${(m.etiquetas || []).length ? m.etiquetas.map(t => `<em>${esc(fem(t, c))}</em>`).join('') : '<i>—</i>'}</span></li>`).join('');
    encaixaEtiquetas();
  }).catch(() => {});
  // no máximo 2 linhas de etiquetas por quadro; o que não couber vira "+N"
  function encaixaEtiquetas() {
    document.querySelectorAll('.klass-list .ps').forEach(ps => {
      ps.querySelectorAll('em.mais').forEach(e => e.remove());
      const tags = [...ps.querySelectorAll('em')]; tags.forEach(e => { e.hidden = false; });
      const fora = () => tags.filter(e => !e.hidden && e.offsetTop + e.offsetHeight > ps.offsetTop + ps.clientHeight + 1);
      if (!fora().length) return;
      const mais = document.createElement('em'); mais.className = 'mais'; ps.appendChild(mais);
      for (let i = tags.length - 1; i >= 0 && (fora().length || mais.offsetTop + mais.offsetHeight > ps.offsetTop + ps.clientHeight + 1); i--) {
        tags[i].hidden = true; mais.textContent = '+' + tags.filter(e => e.hidden).length;
        mais.title = tags.filter(e => e.hidden).map(e => e.textContent).join(', ');
      }
    });
  }
  let encTimer; addEventListener('resize', () => { clearTimeout(encTimer); encTimer = setTimeout(encaixaEtiquetas, 150); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(encaixaEtiquetas);

  // galeria de membros (gerenciada pela administração)
  let galeria = [], gFiltro = '';
  const gEm = c => `/assets/img/logo-${c === 'CAT' ? 'cats' : 'dogs'}.jpg?v=2`;
  function renderGaleria() {
    const el = document.getElementById('galeriaGrid');
    const list = galeria.filter(g => !gFiltro || g.classe === gFiltro);
    el.innerHTML = list.length ? list.map(g => `
      <button class="gcard ${g.classe === 'CAT' ? 'cat' : 'dog'}" data-g="${esc(g.id)}" aria-label="Ver ${esc(g.nick)}">
        <span class="gimg"><img src="${esc(g.foto)}" alt="${esc(g.nick)}" loading="lazy"></span>
        <span class="gi"><img class="em" src="${gEm(g.classe)}" alt=""><span><b>${esc(comTag(g.classe, g.nick))}</b><small>${esc(g.legenda || g.funcao || 'Membro da CAN1L')}</small></span></span>
      </button>`).join('') : `<div class="empty" style="grid-column:1/-1"><b>${galeria.length ? 'Ninguém nesta categoria' : 'Galeria em breve'}</b>${galeria.length ? '' : 'As fotos da matilha serão publicadas pela administração.'}</div>`;
  }
  /* jogadas da matilha (mais recentes primeiro) */
  (() => {
    const grid = document.getElementById('jgHome'), mais = document.getElementById('jgMais');
    if (!grid) return;
    const POR_VEZ = 8; let todas = [], mostrando = POR_VEZ;
    const curta = f => String(f || '').replace(/\s*\(.*\)$/, '');
    const quando = iso => { const d = Math.floor((Date.now() - new Date(iso)) / 86400000); return d <= 0 ? 'hoje' : d === 1 ? 'há 1 dia' : `há ${d} dias`; };
    const card = j => `<div class="jg">
        <button type="button" class="jg-th" data-v="${esc(j.videoId)}" style="background-image:url('https://i.ytimg.com/vi/${encodeURIComponent(j.videoId)}/hqdefault.jpg')" aria-label="Assistir jogada de ${esc(j.nickname)}">
          <span class="jg-play">▶</span>${j.destaque ? '<span class="jg-star">★ Jogada da semana</span>' : ''}</button>
        <div class="jg-b">
          <div class="jg-top"><b>${esc(comTag(j.classe, j.nickname))}</b>${j.funcao ? `<span class="tag">${esc(curta(j.funcao))}</span>` : ''}</div>
          <p>${esc(j.desc)}</p>
          <div class="jg-ft"><span class="jg-fire" aria-label="${j.fogo} curtidas">🔥 ${j.fogo}</span><small>${quando(j.createdAt)}</small></div>
        </div></div>`;
    function render() {
      grid.innerHTML = todas.length ? todas.slice(0, mostrando).map(card).join('')
        : '<div class="empty" style="grid-column:1/-1"><b>As jogadas da matilha aparecem aqui</b>Os membros postam seus melhores lances na área de membros.</div>';
      mais.hidden = todas.length <= mostrando;
      grid.querySelectorAll('.jg-th').forEach(b => b.onclick = () => {
        const f = document.createElement('div'); f.className = 'jg-th jg-on';
        f.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(b.dataset.v)}?autoplay=1&rel=0&modestbranding=1" title="Jogada" allow="autoplay; accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
        b.replaceWith(f);
      });
    }
    mais.onclick = () => { mostrando += POR_VEZ; render(); };
    api('GET', '/api/public/jogadas').then(d => { todas = d.jogadas || []; render(); }).catch(() => { todas = []; render(); });
  })();

  api('GET', '/api/public/galeria').then(d => { galeria = d.galeria; renderGaleria(); }).catch(() => { galeria = []; renderGaleria(); });
  document.getElementById('galFiltro').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    gFiltro = b.dataset.f; document.querySelectorAll('#galFiltro button').forEach(x => x.classList.toggle('on', x === b)); renderGaleria();
  });
  const gd = document.getElementById('galDialog');
  document.getElementById('galeriaGrid').addEventListener('click', e => {
    const c = e.target.closest('[data-g]'); if (!c) return;
    const g = galeria.find(x => x.id === c.dataset.g); if (!g) return;
    document.getElementById('galImg').src = g.foto; document.getElementById('galImg').alt = g.nick;
    document.getElementById('galNick').textContent = comTag(g.classe, g.nick);
    document.getElementById('galInfo').textContent = g.funcao || '';
    document.getElementById('galLeg').textContent = g.legenda || '';
    gd.showModal();
  });
  gd.querySelector('.gal-close').onclick = () => gd.close();
  gd.addEventListener('click', e => { if (e.target === gd) gd.close(); });

  // pontos de honra
  const nf = n => Number(n).toLocaleString('pt-BR');
  const emblem = c => `/assets/img/logo-${c === 'CAT' ? 'cats' : 'dogs'}.jpg?v=2`;
  let honra = null, hFiltro = '', hTudo = false;
  function mv(e) {
    if (e.anterior === undefined) return '<span class="mv"></span>';
    if (e.anterior === null) return '<span class="mv new" title="Novo no ranking">NOVO</span>';
    const d = e.anterior - e.pos;
    return d > 0 ? `<span class="mv up" title="Subiu ${d}">▲ ${d}</span>` : d < 0 ? `<span class="mv down" title="Caiu ${-d}">▼ ${-d}</span>` : '<span class="mv">—</span>';
  }
  function renderHonra() {
    const lista = document.getElementById('honraLista'), mais = document.getElementById('honraMais');
    if (!honra) {
      lista.innerHTML = '<div class="empty"><b>Ranking da semana em breve</b>A liderança publica aqui a classificação de pontos de honra.</div>';
      mais.hidden = true; return;
    }
    const all = honra.entradas.filter(e => !hFiltro || e.classe === hFiltro);
    const show = hTudo ? all : all.slice(0, 12);
    lista.innerHTML = show.map(e => `
      <div class="hrow ${e.pos <= 3 ? 'top' : ''} ${e.pos === 1 ? 'top1' : ''}">
        <span class="p">${e.pos}</span>
        <img class="em" src="${emblem(e.classe)}" alt="${esc(e.classe)}" loading="lazy">
        <span class="nm"><span class="badge ${esc(e.classe)}">${esc(e.classe)}</span><span class="n">${esc(e.nick)}</span></span>
        ${mv(e)}
        <span class="pt">${nf(e.pontos)}</span>
      </div>`).join('') || '<div class="empty"><b>Ninguém nesta categoria</b></div>';
    mais.hidden = all.length <= 12;
    mais.textContent = hTudo ? 'Mostrar só o top 12' : `Ver classificação completa (${all.length})`;
  }
  function renderLideres() {
    const box = (el, c, label) => {
      const e = honra && honra.entradas.find(x => x.classe === c);
      el.innerHTML = `<img src="${emblem(c)}" alt=""><div><small>${label}</small><b>${e ? esc(e.nick) : '—'}</b><span>${e ? nf(e.pontos) + ' pontos · ' + e.pos + 'º geral' : 'Aguardando ranking'}</span></div>`;
    };
    box(document.getElementById('liderDog'), 'DOG', 'Líder DOG da semana');
    box(document.getElementById('liderCat'), 'CAT', 'Líder CAT da semana');
    const st = honra ? honra.semTag : [];
    document.getElementById('semTagBox').hidden = !st.length;
    document.getElementById('semTagLista').innerHTML = st.map(x => `<li>${esc(x.nick)} <span>${nf(x.pontos)}</span></li>`).join('');
  }
  async function loadHonra(semana) {
    try {
      const d = await api('GET', '/api/public/honra' + (semana ? '?semana=' + encodeURIComponent(semana) : ''));
      honra = d.atual;
      const sel = document.getElementById('honraSemana');
      if (d.semanas.length) {
        sel.hidden = false;
        sel.innerHTML = d.semanas.map(w => { const [y, m, dd] = w.semana.split('-'); return `<option value="${esc(w.semana)}" ${honra && w.semana === honra.semana ? 'selected' : ''}>Semana de ${dd}/${m}/${y}</option>`; }).join('');
      }
      if (honra) document.getElementById('honraTitulo').textContent = honra.titulo;
    } catch { honra = null; }
    renderHonra(); renderLideres();
  }
  document.getElementById('honraSemana').addEventListener('change', e => loadHonra(e.target.value));
  document.getElementById('honraFiltro').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    hFiltro = b.dataset.f; document.querySelectorAll('#honraFiltro button').forEach(x => x.classList.toggle('on', x === b)); renderHonra();
  });
  document.getElementById('honraMais').addEventListener('click', () => { hTudo = !hTudo; renderHonra(); });
  loadHonra();

  // recrutamento
  const sel = document.getElementById('r-funcao');
  sel.innerHTML = FUNCOES.map(f => `<option>${esc(f)}</option>`).join('');
  const form = document.getElementById('recruitForm'), out = document.getElementById('recruitMsg');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const f = new FormData(form);
    const btn = form.querySelector('button'); btn.disabled = true;
    try {
      const r = await api('POST', '/api/public/recrutamento', {
        nickname: f.get('nickname'), contato: f.get('contato'), classe: f.get('classe') || '', funcao: f.get('funcao'),
        disponibilidade: f.get('disponibilidade'), experiencia: f.get('experiencia'), video: f.get('video'), consentimento: f.get('consentimento') === 'on'
      });
      form.reset();
      msg(out, `Candidatura recebida! Protocolo ${r.protocolo}. A liderança entrará em contato.`, 'ok');
    } catch (err) { msg(out, err.message); }
    btn.disabled = false;
  });
})();
