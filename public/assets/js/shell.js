// Estrutura comum da área interna (barra lateral, sessão, navegação por hash)
window.Shell = (() => {
  const { api, esc, initials, ROLE_LABEL } = window.CAN1L;
  const I = {
    painel: '<path d="M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z"/>',
    trilhas: '<path d="M4 19.5A2.5 2.5 0 016.5 17H20V3H6.5A2.5 2.5 0 004 5.5z"/><path d="M4 19.5A2.5 2.5 0 006.5 22H20v-5"/>',
    agenda: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    rotina: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>',
    matilha: '<path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/>',
    perfil: '<path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    admin: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    membros: '<path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M20 8v6M23 11h-6"/>',
    candidaturas: '<path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8"/>',
    auditoria: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/>',
    honra: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 01-10 0z"/><path d="M17 5h3v2a3 3 0 01-3 3M7 5H4v2a3 3 0 003 3"/>',
    avisos: '<path d="M4 4h16v12H5.17L4 17.17z"/><path d="M8 9h8M8 12h5"/>',
    galeria: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>',
    video: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M10 9l5 3-5 3z"/>',
    jogadas: '<path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/>',
    site: '<path d="M3 12l9-9 9 9M5 10v10h14V10"/>',
    sair: '<path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"/>'
  };
  const icon = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${I[k] || ''}</svg>`;

  async function start({ page, items, onView, requireStaff }) {
    let me;
    try { me = (await api('GET', '/api/me')).user; } catch { location.replace('/entrar'); return null; }
    if (me.primeiroAcesso) { location.replace('/primeiro-acesso'); return null; }
    const staff = me.role === 'admin' && me.status === 'ativo';
    if (requireStaff && !staff) { location.replace('/membros'); return null; }

    if (typeof items === 'function') items = items(me, staff);
    const side = document.getElementById('side');
    const other = page === 'admin'
      ? `<a href="/membros">${icon('trilhas')}Área do membro</a>`
      : (staff ? `<a href="/admin">${icon('admin')}Administração</a>` : '');
    side.innerHTML = `
      <a href="/" class="brand"><img src="/assets/img/logo-can1l.jpg" alt=""><span><b>CAN<span>1</span>L</b><small>${page === 'admin' ? 'Administração' : 'Training Center'}</small></span></a>
      <nav>
        ${items.map(i => `<a href="#${i.id}" data-view="${i.id}">${icon(i.icon || i.id)}${esc(i.label)}</a>`).join('')}
        <div class="sep"></div>
        ${other}
        <a href="/">${icon('site')}Ver o site</a>
        <button id="logout">${icon('sair')}Sair</button>
      </nav>
      <div class="me">
        ${me.classe ? `<img class="emblem" src="/assets/img/logo-${me.classe === 'CAT' ? 'cats' : 'dogs'}.jpg?v=2" alt="Emblema ${esc(me.classe)}">` : `<span class="avatar">${initials(me.nickname)}</span>`}
        <span><b>${esc(me.nickname)} ${me.classe ? `<span class="badge ${esc(me.classe)}">${esc(me.classe)}</span>` : ''}</b><small>${esc(ROLE_LABEL[me.role] || me.role)}</small></span>
      </div>`;
    document.getElementById('logout').addEventListener('click', async () => { await api('POST', '/api/auth/logout', {}); location.href = '/'; });
    const menuBtn = document.getElementById('menuBtn');
    if (menuBtn) menuBtn.addEventListener('click', () => side.classList.toggle('open'));
    side.addEventListener('click', e => { if (e.target.closest('a[data-view]')) side.classList.remove('open'); });

    function route() {
      const v = (location.hash || '#' + items[0].id).slice(1);
      const ok = items.some(i => i.id === v) ? v : items[0].id;
      document.querySelectorAll('.view').forEach(el => el.classList.toggle('on', el.id === 'v-' + ok));
      side.querySelectorAll('a[data-view]').forEach(a => a.classList.toggle('on', a.dataset.view === ok));
      window.scrollTo(0, 0);
      onView && onView(ok);
    }
    // aviso para confirmar o e-mail (não bloqueia o acesso)
    if (me.email && !me.emailConfirmado) {
      const main = document.querySelector('.main');
      const bar = document.createElement('div');
      bar.className = 'notice email-notice';
      bar.innerHTML = `<div style="flex:1"><b>Confirme seu e-mail</b><p>${me.envioEmail
        ? `Enviamos um link de confirmação para <strong>${esc(me.email)}</strong>. Sem e-mail confirmado não é possível recuperar a senha.`
        : `Seu e-mail <strong>${esc(me.email)}</strong> ainda não foi confirmado. O envio de confirmação será liberado em breve pela administração.`}</p></div>
        ${me.envioEmail ? '<button class="btn sm ghost" id="reenviar">Reenviar link</button>' : ''}`;
      main.prepend(bar);
      const rb = bar.querySelector('#reenviar');
      if (rb) rb.onclick = async () => {
        rb.disabled = true;
        try { const r = await api('POST', '/api/me/reenviar-confirmacao', {}); window.CAN1L.toast(r.jaConfirmado ? 'Seu e-mail já está confirmado.' : 'Link enviado! Confira sua caixa de entrada e o spam.'); }
        catch (e) { window.CAN1L.toast(e.message); }
        setTimeout(() => { rb.disabled = false; }, 30000);
      };
    }
    addEventListener('hashchange', route);
    return { me, staff, route, icon };
  }
  return { start, icon };
})();

// Rótulos das colunas em cada célula: no celular as tabelas viram cartões (ver style.css)
(() => {
  const rotular = () => document.querySelectorAll('table.table').forEach(t => {
    const heads = [...t.querySelectorAll('thead th')].map(th => th.textContent.trim());
    if (!heads.length) return;
    t.querySelectorAll('tbody tr').forEach(tr => [...tr.children].forEach((td, i) => {
      if (td.tagName === 'TD' && !td.hasAttribute('data-label') && !td.hasAttribute('colspan')) td.setAttribute('data-label', heads[i] || '');
    }));
  });
  let pend = false;
  new MutationObserver(() => { if (!pend) { pend = true; requestAnimationFrame(() => { pend = false; rotular(); }); } })
    .observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', rotular);
})();

