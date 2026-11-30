(() => {
  const { api, esc, initials, msg, reveal, ROLE_LABEL } = window.CAN1L;
  const FUNCOES = ['Rushador 1 (abertura)', 'Rushador 2 (cobertura)', 'Rushador 3 (flanco)', 'Suporte', 'Capitão / IGL', 'Sniper', 'Coach / Treinador', 'Ainda não definida'];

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
    const cta = document.getElementById('navCta'); cta.href = '/membros'; cta.textContent = 'Meu painel';
  }).catch(() => {});

  // matilha (dados reais do cadastro)
  api('GET', '/api/public/matilha').then(d => {
    document.querySelector('[data-count="dogs"]').textContent = d.dogs;
    document.querySelector('[data-count="cats"]').textContent = d.cats;
    const r = document.getElementById('roster');
    if (!d.membros.length) {
      r.innerHTML = '<div class="empty" style="grid-column:1/-1"><b>Line-ups oficiais em breve</b>Os perfis aparecem aqui quando a liderança aprova o membro e ele autoriza o perfil público.</div>';
      return;
    }
    r.innerHTML = d.membros.map(m => `
      <div class="athlete">
        <span class="avatar ${m.classe === 'CAT' ? 'cat' : 'dog'}">${initials(m.nickname)}</span>
        <span><b>${esc(m.nickname)} <span class="badge ${esc(m.classe)}">${esc(m.classe)}</span></b>
        <small>${esc(m.funcao)}${m.role !== 'membro' ? ' · ' + esc(ROLE_LABEL[m.role] || '') : ''}</small></span>
      </div>`).join('');
  }).catch(() => {
    document.getElementById('roster').innerHTML = '<div class="empty" style="grid-column:1/-1"><b>Não foi possível carregar a matilha</b>Tente novamente em instantes.</div>';
  });

  // abas do ranking
  const col = document.getElementById('rankCol');
  document.querySelectorAll('[data-rank]').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('[data-rank]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); });
    col.textContent = b.dataset.rank === 'eq' ? 'Equipe' : b.dataset.rank === 'hall' ? 'Conquista' : 'Atleta';
  }));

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
