// Utilitários compartilhados
window.CAN1L = (() => {
  async function api(method, url, body) {
    const opt = { method, headers: {}, credentials: 'same-origin' };
    if (body !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    const r = await fetch(url, opt);
    let data = {};
    try { data = await r.json(); } catch { /* sem corpo */ }
    if (r.status === 403 && data.primeiroAcesso && location.pathname !== '/primeiro-acesso') { location.href = '/primeiro-acesso'; }
    if (!r.ok) { const e = new Error(data.error || 'Algo deu errado. Tente novamente.'); e.status = r.status; throw e; }
    return data;
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const initials = n => esc(String(n || '?').trim().slice(0, 2).toUpperCase());
  function toast(text) {
    let t = document.querySelector('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = text; t.classList.add('show');
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 3200);
  }
  function msg(el, text, type = 'err') { el.textContent = text; el.className = 'msg show ' + type; }
  const ROLE_LABEL = { admin: 'ADM', membro: 'Membro' };
  const CLASS_LABEL = { DOG: 'DOG · Masculino', CAT: 'CAT · Feminino' };
  function reveal() {
    const els = document.querySelectorAll('.reveal');
    if (!('IntersectionObserver' in window)) { els.forEach(e => e.classList.add('in')); return; }
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .12 });
    els.forEach(e => io.observe(e));
  }
  return { api, esc, initials, toast, msg, reveal, ROLE_LABEL, CLASS_LABEL };
})();
