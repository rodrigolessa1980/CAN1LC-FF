(() => {
  const { api, esc, msg } = window.CAN1L;
  const FUNCOES = ['Rushador 1 (abertura)', 'Rushador 2 (cobertura)', 'Rushador 3 (flanco)', 'Suporte', 'Capitão / IGL', 'Sniper', 'Coach / Treinador', 'Ainda não definida'];
  document.getElementById('c-funcao').innerHTML = FUNCOES.map(f => `<option>${esc(f)}</option>`).join('');

  // já logado? vai direto ao painel
  api('GET', '/api/me').then(() => location.replace('/membros')).catch(() => {});

  const login = document.getElementById('loginForm'), reg = document.getElementById('regForm');
  const title = document.getElementById('title'), sub = document.getElementById('subtitle');
  function show(tab) {
    const isReg = tab === 'cadastro';
    login.hidden = isReg; reg.hidden = !isReg;
    title.textContent = isReg ? 'Cadastro' : 'Entrar';
    sub.textContent = isReg ? 'Solicite sua entrada na matilha como DOG ou CAT.' : 'Acesse o Training Center, a agenda e a matilha.';
    document.querySelectorAll('[data-tab]').forEach(b => { b.classList.toggle('on', b.dataset.tab === tab); b.setAttribute('aria-selected', b.dataset.tab === tab); });
  }
  document.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { show(b.dataset.tab); history.replaceState(null, '', b.dataset.tab === 'cadastro' ? '#cadastro' : '#'); }));
  if (location.hash === '#cadastro') show('cadastro');

  login.addEventListener('submit', async e => {
    e.preventDefault();
    const f = new FormData(login), out = document.getElementById('loginMsg'), btn = login.querySelector('button');
    btn.disabled = true;
    try {
      const r = await api('POST', '/api/auth/login', { email: f.get('email'), password: f.get('password') });
      location.href = ['admin', 'gestor'].includes(r.user.role) ? '/admin' : '/membros';
    } catch (err) { msg(out, err.message); btn.disabled = false; }
  });

  reg.addEventListener('submit', async e => {
    e.preventDefault();
    const f = new FormData(reg), out = document.getElementById('regMsg'), btn = reg.querySelector('button');
    btn.disabled = true;
    try {
      await api('POST', '/api/auth/register', {
        classe: f.get('classe'), nickname: f.get('nickname'), uid: f.get('uid'), funcao: f.get('funcao'),
        email: f.get('email'), password: f.get('password'),
        publico: f.get('publico') === 'on', maioridade: f.get('maioridade') === 'on', termos: f.get('termos') === 'on'
      });
      location.href = '/membros';
    } catch (err) { msg(out, err.message); btn.disabled = false; }
  });
})();
