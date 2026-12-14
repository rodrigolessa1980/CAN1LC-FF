(() => {
  const { api, msg } = window.CAN1L;
  // já logado? vai direto ao painel
  const destino = u => u.primeiroAcesso ? '/primeiro-acesso' : u.role === 'admin' ? '/admin' : '/membros';
  api('GET', '/api/me').then(r => location.replace(destino(r.user))).catch(() => {});
  const login = document.getElementById('loginForm');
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
