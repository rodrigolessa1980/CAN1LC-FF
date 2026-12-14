(() => {
  const { api, msg } = window.CAN1L;
  const token = new URLSearchParams(location.search).get('token') || '';
  const form = document.getElementById('rsForm'), out = document.getElementById('rsMsg');
  if (!token) msg(out, 'Link inválido. Peça um novo em "Esqueci minha senha".');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const pw = document.getElementById('rs-pw').value, pw2 = document.getElementById('rs-pw2').value;
    if (pw !== pw2) return msg(out, 'As duas senhas não são iguais.');
    const btn = form.querySelector('button'); btn.disabled = true;
    try { await api('POST', '/api/auth/redefinir', { token, novaSenha: pw }); location.href = '/entrar?senha=ok'; }
    catch (err) { msg(out, err.message); btn.disabled = false; }
  });
})();
