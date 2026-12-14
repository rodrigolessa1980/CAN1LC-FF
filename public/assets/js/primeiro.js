(async () => {
  const { api, msg } = window.CAN1L;
  let me;
  try { me = (await api('GET', '/api/me')).user; } catch { location.replace('/entrar'); return; }
  const destino = () => me.role === 'admin' ? '/admin' : '/membros';
  if (!me.primeiroAcesso) { location.replace(destino()); return; }
  document.getElementById('nick').textContent = me.nickname;
  document.getElementById('pa-email').value = me.email || '';
  if (!me.mustChange) {
    document.getElementById('senhaBox').hidden = true;
    document.getElementById('sub').textContent = 'Para continuar, cadastre o seu e-mail. Ele é obrigatório e será usado se você precisar recuperar a senha.';
  }
  document.getElementById('sair').onclick = async () => { await api('POST', '/api/auth/logout', {}); location.href = '/entrar'; };
  document.getElementById('paForm').addEventListener('submit', async e => {
    e.preventDefault();
    const out = document.getElementById('paMsg'), btn = e.target.querySelector('button[type=submit]');
    const email = document.getElementById('pa-email').value.trim(), pw = document.getElementById('pa-pw').value, pw2 = document.getElementById('pa-pw2').value;
    if (me.mustChange && pw !== pw2) return msg(out, 'As duas senhas não são iguais.');
    btn.disabled = true;
    try {
      const r = await api('POST', '/api/me/primeiro-acesso', { email, novaSenha: pw });
      me = r.user;
      if (r.emailEnviado) sessionStorage.setItem('can1l-aviso', 'Enviamos um link de confirmação para o seu e-mail.');
      location.href = destino();
    } catch (err) { msg(out, err.message); btn.disabled = false; }
  });
})();
