(() => {
  const { api, msg } = window.CAN1L;
  // já logado? vai direto ao painel
  const destino = u => u.primeiroAcesso ? '/primeiro-acesso' : u.role === 'admin' ? '/admin' : '/membros';
  api('GET', '/api/me').then(r => location.replace(destino(r.user))).catch(() => {});
  const login = document.getElementById('loginForm'), esq = document.getElementById('esqueciForm');
  const q = new URLSearchParams(location.search), top = document.getElementById('topMsg');
  if (q.get('email') === 'confirmado') msg(top, 'E-mail confirmado! Agora você pode recuperar a senha quando precisar.', 'ok');
  if (q.get('email') === 'invalido') msg(top, 'Link de confirmação inválido ou expirado. Entre e peça um novo link no painel.');
  if (q.get('senha') === 'ok') msg(top, 'Senha alterada. Entre com a nova senha.', 'ok');
  const mostrar = qual => { login.hidden = qual !== 'login'; esq.hidden = qual !== 'esqueci'; document.getElementById('title').textContent = qual === 'login' ? 'Entrar' : 'Recuperar senha'; };
  document.getElementById('abrirEsqueci').onclick = () => mostrar('esqueci');
  document.getElementById('voltarLogin').onclick = () => mostrar('login');
  esq.addEventListener('submit', async e => {
    e.preventDefault(); const out = document.getElementById('esqMsg'), btn = esq.querySelector('button[type=submit]');
    btn.disabled = true;
    try { const r = await api('POST', '/api/auth/esqueci', { login: document.getElementById('e-login').value }); msg(out, r.mensagem, 'ok'); }
    catch (err) { msg(out, err.message); }
    btn.disabled = false;
  });
  login.addEventListener('submit', async e => {
    e.preventDefault();
    const f = new FormData(login), out = document.getElementById('loginMsg'), btn = login.querySelector('button');
    btn.disabled = true;
    try {
      const r = await api('POST', '/api/auth/login', { email: f.get('email'), password: f.get('password') });
      location.href = destino(r.user);
    } catch (err) { msg(out, err.message); btn.disabled = false; }
  });
})();
