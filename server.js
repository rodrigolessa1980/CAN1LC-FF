/*
 * CAN1L eSports — servidor do portal
 * Node.js + Express. Dados em data/db.json (sem banco externo).
 * Senhas guardadas apenas como hash bcrypt. Sessão em cookie HttpOnly assinado.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const TRILHAS = require('./trilhas');

/* ---------- configuração (config.env ou .env) ---------- */
const envPath = [path.join(__dirname, 'config.env'), path.join(__dirname, '.env')].find(f => fs.existsSync(f));
if (envPath) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const PORT = Number(process.env.PORT) || 3000;
const COOKIE_SECURE = process.env.COOKIE_SECURE === 'true';
// Na Vercel só /tmp aceita gravação (dados temporários: servem para demonstração)
const ON_VERCEL = !!process.env.VERCEL;
const DATA_DIR = process.env.DATA_DIR || (ON_VERCEL ? '/tmp/can1l-data' : path.join(__dirname, 'data'));
const DB_FILE = path.join(DATA_DIR, 'db.json');
const SECRET_FILE = path.join(DATA_DIR, 'secret.key');
fs.mkdirSync(DATA_DIR, { recursive: true });

/* ---------- administrador inicial (configuração) ---------- */
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';

/* ---------- segredo da sessão ----------
   Precisa ser igual em todas as instâncias do servidor (na Vercel rodam várias). */
let SECRET = process.env.SESSION_SECRET;
if (!SECRET && ON_VERCEL && ADMIN_EMAIL && ADMIN_PASSWORD)
  SECRET = crypto.createHash('sha256').update('can1l-sessao:' + ADMIN_EMAIL + ':' + ADMIN_PASSWORD).digest('hex');
if (!SECRET) {
  if (!fs.existsSync(SECRET_FILE)) fs.writeFileSync(SECRET_FILE, crypto.randomBytes(48).toString('hex'));
  SECRET = fs.readFileSync(SECRET_FILE, 'utf8').trim();
}

/* ---------- armazenamento ----------
   Padrão: arquivo data/db.json. Se houver um banco Redis (Upstash, criado pela Vercel → Storage),
   os dados ficam nele e são permanentes, compartilhados entre todas as instâncias. */
const KV_URL = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '').replace(/\/$/, '');
const KV_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
// Supabase: tabela public.app_state (key text primary key, data jsonb, updated_at timestamptz)
const SB_URL = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, '');
const cleanKey = v => String(v || '').trim().replace(/^["']|["']$/g, '').replace(/^Bearer\s+/i, '').trim();
const SB_KEY = cleanKey(process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY);
const USE_SB = !!(SB_URL && SB_KEY);
const USE_KV = !USE_SB && !!(KV_URL && KV_TOKEN);
const USE_REMOTE = USE_SB || USE_KV;
const STATE_KEY = process.env.STATE_KEY || 'can1l:db';
const SB_HEADERS = { apikey: SB_KEY, 'Content-Type': 'application/json', ...(SB_KEY.startsWith('eyJ') ? { Authorization: `Bearer ${SB_KEY}` } : {}) };
const EMPTY = { users: [], applications: [], agenda: [], attendance: [], progress: [], audit: [], videos: {}, aulas: {}, honra: [], galeria: [], jogadas: [] };
// Cada requisição trabalha na SUA cópia do banco (AsyncLocalStorage). Antes, uma variável global era
// trocada por qualquer outra requisição no meio do caminho (ex.: enquanto o e-mail de confirmação era
// enviado), e a gravação do primeiro acesso se perdia.
const { AsyncLocalStorage } = require('async_hooks');
const ALS = new AsyncLocalStorage();
let baseDb;
try { baseDb = { ...EMPTY, ...JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) }; } catch { baseDb = structuredClone(EMPTY); }
const cur = () => { const st = ALS.getStore(); return st && st.db ? st.db : baseDb; };
const db = new Proxy({}, {
  get: (_, k) => cur()[k],
  set: (_, k, v) => { cur()[k] = v; return true; },
  has: (_, k) => k in cur(),
  deleteProperty: (_, k) => { delete cur()[k]; return true; },
  ownKeys: () => Reflect.ownKeys(cur()),
  getOwnPropertyDescriptor: (_, k) => (k in cur() ? { value: cur()[k], writable: true, enumerable: true, configurable: true } : undefined),
});
const now = () => new Date().toISOString();
const logFail = e => console.error('Falha ao gravar no banco:', e.message || e);

/* Junta as alterações desta requisição (mine x base) com o que outra gravou nesse meio tempo (theirs).
   Listas de objetos com id: item a item (novo, alterado ou removido). Objetos: chave a chave. */
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function mergeVal(base, mine, theirs) {
  if (same(base, mine)) return theirs;
  if (same(base, theirs) || theirs === undefined) return mine;
  const isIdList = v => Array.isArray(v) && v.every(x => x && typeof x === 'object' && 'id' in x);
  if (isIdList(mine) && isIdList(theirs) && (base === undefined || isIdList(base))) {
    const bm = new Map((base || []).map(x => [x.id, x])), mm = new Map(mine.map(x => [x.id, x]));
    const out = [];
    for (const t of theirs) {
      if (bm.has(t.id) && !mm.has(t.id)) continue;                     // removido aqui
      const m = mm.get(t.id), bb = bm.get(t.id);
      out.push(m && !same(bb, m) ? (bb ? mergeVal(bb, m, t) : m) : t);   // alterado aqui
    }
    const seen = new Set(out.map(x => x.id));
    for (const m of mine) if (!bm.has(m.id) && !seen.has(m.id)) out.push(m);   // novo aqui
    return out;
  }
  if (Array.isArray(mine) && Array.isArray(theirs) && mine.every(x => typeof x !== 'object')) {
    const bs = new Set(base || []); const out = theirs.filter(x => !(bs.has(x) && !mine.includes(x)));
    for (const x of mine) if (!out.includes(x)) out.push(x);
    return out;
  }
  if (mine && theirs && typeof mine === 'object' && typeof theirs === 'object' && !Array.isArray(mine) && !Array.isArray(theirs)) {
    const out = { ...theirs }, bo = (base && typeof base === 'object') ? base : {};
    for (const k of new Set([...Object.keys(mine), ...Object.keys(bo)])) {
      if (!(k in mine)) { if (k in bo) delete out[k]; continue; }
      out[k] = mergeVal(bo[k], mine[k], theirs[k]);
    }
    return out;
  }
  return mine;
}

async function fetchRemote() {
  if (USE_SB) {
    const r = await fetch(`${SB_URL}/rest/v1/app_state?key=eq.${encodeURIComponent(STATE_KEY)}&select=data`, { headers: SB_HEADERS });
    if (!r.ok) throw new Error('Supabase respondeu ' + r.status + ' ' + (await r.text()).slice(0, 200));
    const rows = await r.json(); return { exists: rows.length > 0, data: rows[0]?.data || null };
  }
  const r = await fetch(`${KV_URL}/get/${encodeURIComponent(STATE_KEY)}`, { headers: { Authorization: `Bearer ${KV_TOKEN}` } });
  if (!r.ok) throw new Error('banco respondeu ' + r.status);
  const { result } = await r.json(); return { exists: !!result, data: result ? JSON.parse(result) : null };
}

// Grava só se ninguém gravou depois da nossa leitura (rev); se gravou, junta e tenta de novo.
async function commit(st) {
  for (let tent = 0; tent < 30; tent++) {
    const rev = st.rev || 0, next = { ...st.db, rev: rev + 1 };
    if (USE_KV) {
      const r = await fetch(`${KV_URL}/set/${encodeURIComponent(STATE_KEY)}`, { method: 'POST', headers: { Authorization: `Bearer ${KV_TOKEN}` }, body: JSON.stringify(next) });
      if (!r.ok) throw new Error('KV ' + r.status);
      st.db = next; st.rev = rev + 1; st.base = JSON.stringify(next); return;
    }
    let ok = false;
    if (!st.exists) {
      const r = await fetch(`${SB_URL}/rest/v1/app_state`, { method: 'POST', headers: { ...SB_HEADERS, Prefer: 'return=minimal' }, body: JSON.stringify({ key: STATE_KEY, data: next, updated_at: now() }) });
      ok = r.ok; if (!ok && r.status !== 409) throw new Error(r.status + ' ' + await r.text());
    } else {
      const filtro = rev ? `data->>rev=eq.${rev}` : 'data->>rev=is.null';
      const r = await fetch(`${SB_URL}/rest/v1/app_state?key=eq.${encodeURIComponent(STATE_KEY)}&${filtro}`, { method: 'PATCH', headers: { ...SB_HEADERS, Prefer: 'return=representation' }, body: JSON.stringify({ data: next, updated_at: now() }) });
      if (!r.ok) throw new Error(r.status + ' ' + await r.text());
      ok = (await r.json()).length > 0;
    }
    if (ok) { st.db = next; st.rev = rev + 1; st.exists = true; st.base = JSON.stringify(next); return; }
    // alguém gravou antes: busca o atual e junta as nossas alterações por cima
    const fresh = await fetchRemote();
    const theirs = { ...EMPTY, ...(fresh.data || {}) };
    st.db = mergeVal(JSON.parse(st.base), st.db, theirs);
    st.rev = theirs.rev || 0; st.exists = fresh.exists; st.base = JSON.stringify(theirs);
    await new Promise(r => setTimeout(r, Math.min(1500, (30 + Math.random() * 150) * (1 + tent / 3))));
  }
  throw new Error('não foi possível gravar após várias tentativas (muitos acessos ao mesmo tempo)');
}

function save() {
  if (USE_REMOTE) {
    const st = ALS.getStore();
    if (!st) { logFail('gravação fora de uma requisição ignorada'); return; }
    st.pending = (st.pending || Promise.resolve()).then(() => commit(st)).catch(e => { st.failed = true; logFail(e); });
    return;
  }
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(baseDb, null, 2));
  fs.renameSync(tmp, DB_FILE);
}
const pendingWrite = { finally: f => Promise.resolve((ALS.getStore() || {}).pending).finally(f), then: (a, b) => Promise.resolve((ALS.getStore() || {}).pending).then(a, b) };
async function loadRemote() {
  const st = ALS.getStore();
  const { exists, data } = await fetchRemote();
  const fresh = { ...EMPTY, ...(data || {}) };
  if (st) { st.db = fresh; st.rev = fresh.rev || 0; st.exists = exists; st.base = JSON.stringify(fresh); }
  else baseDb = fresh;
  if (applySeeds()) save();
}
const id = () => crypto.randomUUID();
function audit(actor, action, target, detail) {
  db.audit.push({ id: id(), at: now(), actor: actor || null, action, target: target || null, detail: detail || null });
  if (db.audit.length > 3000) db.audit = db.audit.slice(-3000);
}

/* ---------- funções de jogo (até 5 por membro) ---------- */
const FUNCOES = ['Rushador 1 (Entry Fragger)', 'Rushador 2 (Second Fragger)', 'Suporte (Support)', 'Coringa (Flex)', 'Fuzileiro (Rifler)', 'Sniper',
  'Flanqueador (Flanker)', 'Capitão (IGL)', 'Batedor (Scout)', 'Âncora (Anchor)', 'Granadeiro (Grenadier)', 'Finalizador (Finisher)', 'Fullgás'];
const MAX_FUNCOES = 5;
const FUNCAO_ANTIGA = { 'Rushador 1 (abertura)': 'Rushador 1 (Entry Fragger)', 'Rushador 2 (cobertura)': 'Rushador 2 (Second Fragger)', 'Rushador 3 (flanco)': 'Flanqueador (Flanker)',
  'Suporte': 'Suporte (Support)', 'Capitão / IGL': 'Capitão (IGL)', 'Sniper': 'Sniper' };
const limpaFuncoes = v => Array.isArray(v) ? [...new Set(v.filter(x => FUNCOES.includes(x)))].slice(0, MAX_FUNCOES) : [];
// guarda a lista (funcoes) e um texto para exibição (funcao)
function setFuncoes(u, lista) { u.funcoes = limpaFuncoes(lista); u.funcao = u.funcoes.length ? u.funcoes.join(' · ') : 'Ainda não definida'; }

/* ---------- dados iniciais ----------
   seed/honra.json: semanas de Pontos de Honra gravadas no projeto.
   Administrador: criado a partir de ADMIN_EMAIL/ADMIN_PASSWORD, com código fixo (igual em todas as instâncias). */
let SEED_HONRA = [];
try { SEED_HONRA = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed', 'honra.json'), 'utf8')); } catch { /* sem seed */ }
let SEED_GALERIA = null;
try { SEED_GALERIA = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed', 'galeria.json'), 'utf8')); } catch { /* sem seed */ }
let SEED_MEMBROS = null;
try { SEED_MEMBROS = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed', 'membros.json'), 'utf8')); } catch { /* sem seed */ }
// chave de comparação de nick: sem TAG DOG/CAT, sem acentos, minúsculo
function nickKey(n) { return String(n || '').toLowerCase().replace(/^(dog|cat)'?s?\s+/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim(); }
let ADMIN_HASH = null;
const DESLIGAR = [
  { versao: 'desligar-lanyxz-2026-12-21', nick: 'LANYXZ' },
];
const RENOMEAR = [
  { versao: 'renome-rless-2026-12-17', de: 'Rless', para: 'DOGFather RL' },
  { versao: 'renome-dogfather-2026-12-17b', de: 'DOGFather RL', para: 'DOGfather RL' },
  { versao: 'renome-chefe-soneca-2026-12-21', de: 'CHEFE', para: 'SONECA' },
  { versao: 'renome-ghost-2026-12-23', de: 'DOG GHOST', para: 'GHOST' },
];
// REGRA: todo membro com foto na galeria tem conta, pronta para o primeiro acesso (senha padrão 123456, troca obrigatória)
let HASH_PADRAO = null;
const hashPadrao = () => HASH_PADRAO || (HASH_PADRAO = (SEED_MEMBROS && SEED_MEMBROS.senhaPadraoHash) || bcrypt.hashSync('123456', 12));
function contaDaGaleria(nick, classe) {
  if (!nick || db.users.some(u => nickKey(u.nickname) === nickKey(nick))) return null;
  const u = {
    id: 'seed-u-' + crypto.createHash('sha256').update('user:' + nickKey(nick)).digest('hex').slice(0, 20),
    email: '', nickname: nick, passwordHash: hashPadrao(), mustChange: true,
    classe: ['DOG', 'CAT'].includes(classe) ? classe : 'DOG', funcao: 'Ainda não definida', funcoes: [], uid: '', dispositivo: '',
    role: 'membro', status: 'ativo', publico: false, createdAt: now(), approvedAt: now(), origem: 'galeria'
  };
  db.users.push(u);
  for (const g of db.galeria) if (nickKey(g.nick) === nickKey(nick) && !g.userId) g.userId = u.id;
  return u;
}
function applySeeds() {
  let changed = false;
  if (!Array.isArray(db.seeds)) db.seeds = [];
  if (!Array.isArray(db.galeria)) { db.galeria = []; changed = true; }
  for (const u of db.users) if (!['admin', 'membro'].includes(u.role)) { u.role = u.role === 'gestor' ? 'admin' : 'membro'; changed = true; }
  for (const u of db.users) if (!Array.isArray(u.funcoes)) { setFuncoes(u, FUNCAO_ANTIGA[u.funcao] ? [FUNCAO_ANTIGA[u.funcao]] : []); changed = true; }
  for (const w of SEED_HONRA) if (w && w.semana && !db.honra.some(x => x.semana === w.semana)) { db.honra.push(w); changed = true; }
  // corrige contas duplicadas com o mesmo código (mantém a primeira, que é a original)
  const vistos = new Set(), antes = db.users.length;
  db.users = db.users.filter(u => !vistos.has(u.id) && vistos.add(u.id));
  if (db.users.length !== antes) { changed = true; console.log('Contas duplicadas removidas:', antes - db.users.length); }
  // administrador inicial: criado só uma vez (mesmo que depois ele troque o e-mail no perfil)
  const hAdm = crypto.createHash('sha256').update('can1l-admin:' + ADMIN_EMAIL).digest('hex');
  const ADMIN_ID = `${hAdm.slice(0, 8)}-${hAdm.slice(8, 12)}-${hAdm.slice(12, 16)}-${hAdm.slice(16, 20)}-${hAdm.slice(20, 32)}`;
  if (ADMIN_EMAIL && ADMIN_PASSWORD && !db.users.some(u => u.id === ADMIN_ID || u.email === ADMIN_EMAIL) && !db.seeds.includes('admin-inicial')) {
    ADMIN_HASH = ADMIN_HASH || bcrypt.hashSync(ADMIN_PASSWORD, 12);
    db.users.push({
      id: ADMIN_ID,
      email: ADMIN_EMAIL, nickname: 'DOGfather RL', passwordHash: ADMIN_HASH,
      classe: 'DOG', funcao: 'Capitão (IGL)', funcoes: ['Capitão (IGL)'], uid: '', dispositivo: '', role: 'admin', status: 'ativo',
      publico: false, createdAt: now(), approvedAt: now()
    });
    audit(null, 'seed_admin', ADMIN_EMAIL);
    console.log('Administrador criado:', ADMIN_EMAIL);
    changed = true;
  }
  if (ADMIN_EMAIL && db.users.some(u => u.id === ADMIN_ID) && !db.seeds.includes('admin-inicial')) { db.seeds.push('admin-inicial'); changed = true; }
  // contas repetidas com o mesmo nick (corrida entre instâncias): fica a conta já usada, saem as cópias nunca acessadas
  {
    const grupos = new Map();
    for (const u of db.users) { const k = nickKey(u.nickname); if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(u); }
    const nota = u => (u.mustChange ? 0 : 8) + (u.email ? 4 : 0) + (u.status === 'ativo' ? 2 : 0) + (u.role === 'adm' ? 1 : 0);
    const fora = new Map();
    for (const [, us] of grupos) {
      if (us.length < 2) continue;
      us.sort((a, b) => nota(b) - nota(a) || String(a.createdAt).localeCompare(String(b.createdAt)) || String(a.id).localeCompare(String(b.id)));
      for (const d of us.slice(1)) fora.set(d.id, us[0].id);
    }
    if (fora.size) {
      db.users = db.users.filter(u => !fora.has(u.id));
      for (const j of db.jogadas || []) { if (fora.has(j.userId)) j.userId = fora.get(j.userId); j.fogo = [...new Set((j.fogo || []).map(x => fora.get(x) || x))]; }
      for (const g of db.galeria || []) if (fora.has(g.userId)) g.userId = fora.get(g.userId);
      for (const p of db.progress || []) if (fora.has(p.userId)) p.userId = fora.get(p.userId);
      changed = true;
    }
  }
  // contas da guilda (seed/membros.json): aplicado uma única vez por versão
  if (SEED_MEMBROS && !db.seeds.includes(SEED_MEMBROS.versao)) {
    for (const m of SEED_MEMBROS.usuarios) {
      const porEmail = m.email && db.users.find(u => u.email === m.email);
      if (porEmail) { Object.assign(porEmail, { nickname: m.nick, classe: m.classe, role: m.role }); continue; }
      if (db.users.some(u => nickKey(u.nickname) === nickKey(m.nick))) continue;
      db.users.push({
        // id fixo por nick: várias instâncias aplicando o seed ao mesmo tempo geram a MESMA conta (sem duplicar)
        id: 'seed-u-' + crypto.createHash('sha256').update('user:' + nickKey(m.nick)).digest('hex').slice(0, 20),
        email: m.email || '', nickname: m.nick, passwordHash: SEED_MEMBROS.senhaPadraoHash, mustChange: true,
        classe: m.classe, funcao: 'Ainda não definida', funcoes: [], uid: '', dispositivo: '', role: m.role, status: 'ativo',
        publico: false, createdAt: now(), approvedAt: now()
      });
    }
    db.seeds.push(SEED_MEMBROS.versao); audit(null, 'seed_membros', SEED_MEMBROS.versao);
    changed = true;
  }
  // fotos iniciais da galeria (seed/galeria.json), uma vez por versão
  // trocas de nick feitas pela administração: valem no site inteiro (conta, galeria e ranking de honra), uma vez
  for (const r of RENOMEAR) {
    if (db.seeds.includes(r.versao)) continue;
    const k = nickKey(r.de);
    for (const u of db.users) if (nickKey(u.nickname) === k) u.nickname = r.para;
    for (const g of db.galeria) if (nickKey(g.nick) === k) g.nick = r.para;
    for (const w of db.honra || []) for (const e of (w.entradas || [])) if (nickKey(e.nick) === k) e.nick = r.para;
    db.seeds.push(r.versao); changed = true;
  }
  // membros desligados pela administração: perdem o acesso, saem das listas públicas e da galeria (o histórico fica)
  for (const r of DESLIGAR) {
    if (db.seeds.includes(r.versao)) continue;
    const k = nickKey(r.nick);
    for (const u of db.users) if (nickKey(u.nickname) === k) { u.status = 'desligado'; u.sessionVersion = (u.sessionVersion || 0) + 1; }
    db.galeria = db.galeria.filter(g => nickKey(g.nick) !== k);
    db.seeds.push(r.versao); changed = true;
  }
  // limpa fotos repetidas (mesmo membro e mesma imagem), mantendo a primeira
  { const vist = new Set(), antes = db.galeria.length;
    db.galeria = db.galeria.filter(x => { const k = nickKey(x.nick) + '|' + x.foto; if (vist.has(k)) return false; vist.add(k); return true; });
    if (db.galeria.length !== antes) changed = true; }
  if (SEED_GALERIA && !db.seeds.includes(SEED_GALERIA.versao)) {
    // fotos retiradas pela administração: some só a foto inicial (não mexe em fotos novas enviadas pelo painel)
    for (const r of (SEED_GALERIA.remover || [])) {
      db.galeria = db.galeria.filter(x => !(nickKey(x.nick) === nickKey(r.nick) && x.foto === r.foto));
    }
    // banners trocados pela administração: só a foto inicial antiga muda (fotos enviadas pelo painel ficam)
    for (const r of (SEED_GALERIA.trocar || [])) {
      for (const x of db.galeria) if (nickKey(x.nick) === nickKey(r.nick) && x.foto === r.de) x.foto = r.para;
    }
    for (const g of SEED_GALERIA.itens) {
      if (db.galeria.some(x => nickKey(x.nick) === nickKey(g.nick))) continue;
      const u = db.users.find(x => nickKey(x.nickname) === nickKey(g.nick));
      // id fixo por membro: se dois acessos aplicarem a mesma atualização ao mesmo tempo, a junção não duplica
      db.galeria.push({ id: 'seed-' + crypto.createHash('sha256').update('gal:' + nickKey(g.nick)).digest('hex').slice(0, 20), nick: g.nick, classe: g.classe, funcao: u && u.funcoes && u.funcoes[0] ? u.funcoes[0] : '', legenda: g.legenda || '',
        ordem: db.galeria.length + 1, visivel: true, userId: u ? u.id : null, foto: g.foto, arquivo: null, createdAt: now() });
    }
    db.seeds.push(SEED_GALERIA.versao);
    changed = true;
  }
  // contas para quem já está na galeria e ainda não tem (aplicado uma vez por versão da galeria)
  const verContas = 'contas-galeria:' + (SEED_GALERIA ? SEED_GALERIA.versao : '0');
  if (!db.seeds.includes(verContas)) {
    for (const g of db.galeria) if (contaDaGaleria(g.nick, g.classe)) changed = true;
    db.seeds.push(verContas); changed = true;
  }
  return changed;
}
if (!USE_REMOTE && applySeeds()) save();

/* ---------- envio de e-mails (Brevo ou Resend) ----------
   BREVO_API_KEY ou RESEND_API_KEY + MAIL_FROM (remetente) e MAIL_FROM_NAME (opcional). */
const MAIL_FROM = (process.env.MAIL_FROM || '').trim();
const MAIL_FROM_NAME = process.env.MAIL_FROM_NAME || 'CAN1L eSports';
const BREVO_KEY = (process.env.BREVO_API_KEY || '').trim(), RESEND_KEY = (process.env.RESEND_API_KEY || '').trim();
// SMTP (ex.: Gmail da guilda com "senha de app"): SMTP_USER + SMTP_PASS; host/porta padrão do Gmail
const SMTP_USER = (process.env.SMTP_USER || '').trim(), SMTP_PASS = (process.env.SMTP_PASS || '').replace(/\s+/g, '');
const SMTP_ON = !!(SMTP_USER && SMTP_PASS);
const MAIL_ON = SMTP_ON ? true : !!(MAIL_FROM && (BREVO_KEY || RESEND_KEY));
let smtp = null;
function transporte() {
  if (!smtp) smtp = require('nodemailer').createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com', port: Number(process.env.SMTP_PORT) || 465,
    secure: (Number(process.env.SMTP_PORT) || 465) === 465, auth: { user: SMTP_USER, pass: SMTP_PASS }
  });
  return smtp;
}
const SITE_URL = (process.env.SITE_URL || (ON_VERCEL ? 'https://' + (process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL || 'can1l.vercel.app') : `http://localhost:${PORT}`)).replace(/\/+$/, '');
async function enviarEmail(to, assunto, html, bcc) {
  if (!MAIL_ON) return false;
  if (SMTP_ON) {
    try {
      await transporte().sendMail({ from: `"${MAIL_FROM_NAME}" <${MAIL_FROM || SMTP_USER}>`, to, bcc, subject: assunto, html });
      return true;
    } catch (e) { console.error('Falha no envio (SMTP):', e.message); return false; }
  }
  if (bcc) { // provedores por API: envia um por um
    let ok = true;
    for (const b of [].concat(bcc)) ok = (await enviarEmail(b, assunto, html)) && ok;
    return ok;
  }
  try {
    const r = BREVO_KEY
      ? await fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST', headers: { 'api-key': BREVO_KEY, 'Content-Type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ sender: { email: MAIL_FROM, name: MAIL_FROM_NAME }, to: [{ email: to }], subject: assunto, htmlContent: html }) })
      : await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${RESEND_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: `${MAIL_FROM_NAME} <${MAIL_FROM}>`, to: [to], subject: assunto, html }) });
    if (!r.ok) console.error('Falha no envio de e-mail:', r.status, (await r.text()).slice(0, 300));
    return r.ok;
  } catch (e) { console.error('Falha no envio de e-mail:', e.message); return false; }
}
const escHtml = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const modeloEmail = (titulo, texto, botao, link) => `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#050506;font-family:Arial,Helvetica,sans-serif;color:#ecebef">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#050506;padding:32px 12px"><tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="width:100%;max-width:520px;background:#101013;border:1px solid #2a1a45;border-radius:8px;overflow:hidden">
<tr><td style="padding:28px 32px 8px;text-align:center"><img src="${SITE_URL}/assets/img/logo-can1l.jpg" width="120" height="120" alt="CAN1L" style="border-radius:50%"></td></tr>
<tr><td style="padding:8px 32px 0;text-align:center"><div style="font-size:12px;letter-spacing:4px;color:#b04dff;text-transform:uppercase">CAN1L eSports</div>
<h1 style="font-size:24px;margin:10px 0 14px;color:#ffffff">${titulo}</h1>
<p style="font-size:15px;line-height:1.6;color:#c7c6cd;margin:0 0 24px">${texto}</p>
<a href="${link}" style="display:inline-block;background:#8a1cff;color:#ffffff;text-decoration:none;font-weight:bold;letter-spacing:2px;font-size:13px;text-transform:uppercase;padding:14px 28px;border-radius:4px">${botao}</a>
<p style="font-size:12px;color:#8d8c95;margin:24px 0 0;word-break:break-all">Se o botão não funcionar, copie este endereço no navegador:<br>${link}</p></td></tr>
<tr><td style="padding:24px 32px 28px;text-align:center;font-size:12px;color:#5f5e66">Se você não pediu isto, ignore este e-mail.<br>A matilha não recua.</td></tr>
</table></td></tr></table></body></html>`;
const novoToken = () => crypto.randomBytes(32).toString('hex');
const hashToken = t => crypto.createHash('sha256').update(String(t)).digest('hex');
async function enviarConfirmacao(u) {
  if (!u.email) return false;
  const t = novoToken();
  u.emailToken = { hash: hashToken(t), exp: Date.now() + 1000 * 60 * 60 * 48, email: u.email };
  const link = `${SITE_URL}/api/auth/confirmar-email?token=${t}`;
  return enviarEmail(u.email, 'Confirme seu e-mail · CAN1L eSports',
    modeloEmail(`Olá, ${escHtml(u.nickname)}!`, 'Confirme o seu e-mail para poder recuperar a senha da área do membro quando precisar. O link vale por 48 horas.', 'Confirmar e-mail', link));
}

/* ---------- constantes de domínio ---------- */
const CLASSES = ['DOG', 'CAT'];               // DOG = masculino · CAT = feminino
// etiquetas que o próprio membro escolhe no perfil (aparecem na lista pública da matilha)
const ETIQUETAS = ['Competidor', 'Streamer', 'Criador de conteúdo', 'Rushador', 'Suporte', 'Sniper', 'IGL', 'Coach'];
const MAX_ETIQUETAS = 4;
const limpaEtiquetas = v => Array.isArray(v) ? [...new Set(v.filter(x => ETIQUETAS.includes(x)))].slice(0, MAX_ETIQUETAS) : [];
const ROLES = ['admin', 'membro'];   // ADM (acesso total) e Membro
const STATUS = ['pendente', 'ativo', 'recusado', 'desligado'];
// Vídeos de treinamento: apenas o ID do YouTube é guardado (nada de arquivo de vídeo no servidor)
function youtubeId(url) {
  const m = String(url || '').trim().match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/)|youtu\.be\/|youtube-nocookie\.com\/embed\/)([A-Za-z0-9_-]{11})/);
  if (m) return m[1];
  return /^[A-Za-z0-9_-]{11}$/.test(String(url || '').trim()) ? String(url).trim() : null;
}
/* ---------- Pontos de Honra: interpreta a lista colada do WhatsApp ----------
   Ex.: "· DOG CHEFE: 1795" · "• CAT SOL: 14.456" · "T4 KIKI: 6269" (sem TAG) */
function parseHonra(text) {
  const entradas = [], semTag = [], ignoradas = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.replace(/^[\s·•\-*–—>]+/, '').trim();
    if (!line) continue;
    const m = line.match(/^(.+?)\s*[:=\-–]\s*([\d][\d.,\s]*)\s*(?:pts?|pontos)?\.?$/i);
    if (!m) { ignoradas.push(line.slice(0, 120)); continue; }
    const pontos = parseInt(m[2].replace(/[.,\s]/g, ''), 10);
    const nome = m[1].replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!Number.isFinite(pontos) || !nome) { ignoradas.push(line.slice(0, 120)); continue; }
    const tag = nome.match(/^(DOG|CAT)'?S?\s+(.+)$/i);
    // nick que já começa com a TAG colada (ex.: DOGfather RL) e é de um membro cadastrado: conta como com TAG
    const colado = !tag && /^(dog|cat)/i.test(nome) ? db.users.find(u => nickKey(u.nickname) === nickKey(nome) && /^(DOG|CAT)/.test(u.nickname)) : null;
    if (tag) entradas.push({ nick: tag[2].trim(), classe: tag[1].toUpperCase(), pontos });
    else if (colado) entradas.push({ nick: colado.nickname, classe: colado.classe || nome.slice(0, 3).toUpperCase(), pontos });
    else semTag.push({ nick: nome, pontos });
  }
  entradas.sort((a, b) => b.pontos - a.pontos || a.nick.localeCompare(b.nick));
  let pos = 0, last = null;
  entradas.forEach((e, i) => { if (e.pontos !== last) { pos = i + 1; last = e.pontos; } e.pos = pos; });
  semTag.sort((a, b) => b.pontos - a.pontos);
  return { entradas, semTag, ignoradas };
}
const normNick = n => String(n || '').toLowerCase().replace(/^(dog|cat)'?s?\s+/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
const isStaff = u => u && u.role === 'admin';
// trilhas liberadas: ADM e Coach veem todas; membro vê as comuns + as da sua função
// Todas as trilhas ficam abertas para todos os membros (as funções continuam no perfil, só como informação)
const trilhasDo = () => TRILHAS;

/* ---------- sessão ---------- */
const COOKIE = 'canil_sess';
const b64 = s => Buffer.from(s).toString('base64url');
const sign = p => crypto.createHmac('sha256', SECRET).update(p).digest('base64url');
function makeToken(uid, ver) {
  const payload = b64(JSON.stringify({ uid, ver, exp: Date.now() + 1000 * 60 * 60 * 24 * 7 }));
  return payload + '.' + sign(payload);
}
function readToken(tok) {
  if (!tok || !tok.includes('.')) return null;
  const [p, s] = tok.split('.');
  const expected = sign(p);
  if (s.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(expected))) return null;
  try { const d = JSON.parse(Buffer.from(p, 'base64url').toString()); return d.exp > Date.now() ? d : null; } catch { return null; }
}
function getCookie(req, name) {
  const c = req.headers.cookie || '';
  for (const part of c.split(';')) { const [k, ...v] = part.trim().split('='); if (k === name) return decodeURIComponent(v.join('=')); }
  return null;
}
function setSession(res, user) {
  const tok = makeToken(user.id, user.sessionVersion || 0);
  res.setHeader('Set-Cookie', `${COOKIE}=${tok}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 7}${COOKIE_SECURE ? '; Secure' : ''}`);
}
function clearSession(res) { res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`); }

/* ---------- app ---------- */
const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Content-Security-Policy', [
    "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com", "img-src 'self' data: blob: https://i.ytimg.com https://*.supabase.co", "frame-src https://www.youtube-nocookie.com",
    "connect-src 'self'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'self'"
  ].join('; '));
  next();
});
const jsonSmall = express.json({ limit: '50kb' }), jsonBig = express.json({ limit: '4mb' });
app.use((req, res, next) => (req.path.startsWith('/api/admin/galeria') || req.path === '/api/me/foto' ? jsonBig : jsonSmall)(req, res, next));
if (USE_REMOTE) {
  app.use('/api', (req, res, next) => ALS.run({}, () => next()));
  app.use('/api', async (req, res, next) => {
    try { await loadRemote(); }
    catch (e) {
      console.error(e);
      // páginas públicas continuam funcionando com os dados do projeto (seed); login e gravações aguardam o banco
      if (req.method === 'GET' && req.path.startsWith('/public/')) { applySeeds(); return next(); }
      return res.status(503).json({ error: 'Banco de dados indisponível no momento. Avise a administração.' });
    }
    const json = res.json.bind(res);
    res.json = body => {
      const st = ALS.getStore();
      Promise.resolve(st && st.pending).finally(() => {
        if (st && st.failed && res.statusCode < 400) { res.status(503); return json({ error: 'Não foi possível salvar agora (muitos acessos ao mesmo tempo). Tente de novo em alguns segundos.' }); }
        json(body);
      });
      return res;
    };
    next();
  });
}

// Rotas que alteram dados exigem JSON (protege contra envio de formulário de outro site)
app.use('/api', (req, res, next) => {
  if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method) && !req.is('application/json'))
    return res.status(415).json({ error: 'Envie os dados em JSON.' });
  next();
});

function auth(req, res, next) {
  const d = readToken(getCookie(req, COOKIE));
  const u = d && db.users.find(x => x.id === d.uid);
  if (!u || (u.sessionVersion || 0) !== (d.ver || 0) || ['recusado', 'desligado'].includes(u.status)) {
    clearSession(res); return res.status(401).json({ error: 'Faça login para continuar.' });
  }
  req.user = u;
  if (precisaCompletar(u) && !LIVRE_PRIMEIRO_ACESSO.includes(req.path))
    return res.status(403).json({ error: 'Conclua seu primeiro acesso: crie uma nova senha e cadastre seu e-mail.', primeiroAcesso: true });
  next();
}
const precisaCompletar = u => !!u.mustChange || !u.email;
const LIVRE_PRIMEIRO_ACESSO = ['/api/me', '/api/me/primeiro-acesso', '/api/auth/logout'];
const ativo = (req, res, next) => req.user.status === 'ativo' ? next() : res.status(403).json({ error: 'Seu cadastro ainda aguarda aprovação da liderança.' });
const staff = (req, res, next) => isStaff(req.user) && req.user.status === 'ativo' ? next() : res.status(403).json({ error: 'Acesso restrito à administração.' });

const pub = u => ({
  id: u.id, email: u.email, nickname: u.nickname, classe: u.classe, funcao: u.funcao, funcoes: u.funcoes || [], uid: u.uid,
  dispositivo: u.dispositivo, role: u.role, status: u.status, publico: !!u.publico, createdAt: u.createdAt, approvedAt: u.approvedAt || null,
  etiquetas: u.etiquetas || [], mustChange: !!u.mustChange, primeiroAcesso: precisaCompletar(u), emailConfirmado: !!(u.email && u.emailConfirmado), envioEmail: MAIL_ON
});
const str = (v, max = 120) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const emailOk = e => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

/* ---------- limite de tentativas de login ---------- */
const attempts = new Map();
function limited(key) {
  const t = Date.now(), win = 15 * 60 * 1000;
  const list = (attempts.get(key) || []).filter(x => t - x < win);
  attempts.set(key, list);
  return list.length >= 8;
}
function hit(key) { (attempts.get(key) || attempts.set(key, []).get(key)).push(Date.now()); }

/* ================= AUTENTICAÇÃO ================= */
app.post('/api/auth/register', (req, res) => res.status(403).json({ error: 'O cadastro de membros é feito somente pela administração.' }));
app.post('/api/auth/register-desativado', (req, res) => {
  const b = req.body || {};
  const email = str(b.email, 160).toLowerCase();
  const nickname = str(b.nickname, 24);
  const classe = str(b.classe, 3).toUpperCase();
  const funcao = FUNCOES.includes(b.funcao) ? b.funcao : 'Ainda não definida';
  if (!emailOk(email)) return res.status(400).json({ error: 'Informe um e-mail válido.' });
  if (nickname.length < 2) return res.status(400).json({ error: 'Informe seu nickname (mínimo 2 caracteres).' });
  if (!CLASSES.includes(classe)) return res.status(400).json({ error: 'Escolha sua classe: DOG ou CAT.' });
  if (typeof b.password !== 'string' || b.password.length < 8 || b.password.length > 72) return res.status(400).json({ error: 'A senha deve ter entre 8 e 72 caracteres.' });
  if (!b.termos) return res.status(400).json({ error: 'É preciso aceitar as regras da guilda e a política de privacidade.' });
  if (!b.maioridade) return res.status(400).json({ error: 'Confirme que tem 18 anos ou autorização do responsável.' });
  if (limited('reg:' + req.ip)) return res.status(429).json({ error: 'Muitas tentativas. Aguarde alguns minutos.' });
  hit('reg:' + req.ip);
  if (db.users.some(u => u.email === email)) return res.status(409).json({ error: 'Este e-mail já está cadastrado.' });
  if (db.users.some(u => u.nickname.toLowerCase() === nickname.toLowerCase())) return res.status(409).json({ error: 'Este nickname já está em uso na matilha.' });
  const u = {
    id: id(), email, nickname, passwordHash: bcrypt.hashSync(b.password, 12), classe, funcao,
    uid: str(b.uid, 20), dispositivo: str(b.dispositivo, 60), role: 'membro', status: 'pendente',
    publico: !!b.publico, createdAt: now()
  };
  db.users.push(u); audit(u.id, 'register', u.id); save();
  setSession(res, u);
  res.status(201).json({ user: pub(u) });
});

app.post('/api/auth/login', (req, res) => {
  const ident = str(req.body?.email ?? req.body?.login, 160);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const key = req.ip + '|' + ident.toLowerCase();
  if (limited(key)) return res.status(429).json({ error: 'Muitas tentativas. Aguarde 15 minutos.' });
  const u = ident.includes('@') ? db.users.find(x => x.email && x.email === ident.toLowerCase()) : db.users.find(x => nickKey(x.nickname) === nickKey(ident));
  if (!ident || !u || !bcrypt.compareSync(password, u.passwordHash)) { hit(key); return res.status(401).json({ error: 'Nick/e-mail ou senha incorretos.' }); }
  if (u.status === 'recusado') return res.status(403).json({ error: 'Seu cadastro não foi aprovado. Fale com a liderança.' });
  if (u.status === 'desligado') return res.status(403).json({ error: 'Seu acesso à área interna foi encerrado.' });
  attempts.delete(key);
  u.lastLoginAt = now(); audit(u.id, 'login', u.id); save();
  setSession(res, u);
  res.json({ user: pub(u) });
});

app.post('/api/auth/logout', (req, res) => { clearSession(res); res.json({ ok: true }); });

// dados privados do perfil: somente o próprio membro vê (não aparecem para o ADM nem no site)
const perfilDe = u => ({ telefone: u.telefone || '', localidade: u.localidade || '', videos: [0, 1, 2].map(i => (u.videos || [])[i] || ''), foto: u.fotoPerfil || null });
app.get('/api/me', auth, (req, res) => res.json({ user: pub(req.user), perfil: perfilDe(req.user), funcoes: FUNCOES, maxFuncoes: MAX_FUNCOES, etiquetas: ETIQUETAS, maxEtiquetas: MAX_ETIQUETAS }));
app.post('/api/me/foto', auth, async (req, res) => {
  try {
    const u = req.user, antigo = u.fotoPerfilArquivo;
    const f = await guardarFoto(req.body?.foto, 'perfis/');
    u.fotoPerfil = f.url; u.fotoPerfilArquivo = f.arquivo;
    if (antigo) apagarFoto(antigo);
    audit(u.id, 'perfil_foto', u.id); save();
    res.json({ perfil: perfilDe(u) });
  } catch (e) { res.status(e.status || 500).json({ error: e.message || 'Erro ao salvar a foto.' }); }
});
app.delete('/api/me/foto', auth, (req, res) => {
  const u = req.user;
  if (u.fotoPerfilArquivo) apagarFoto(u.fotoPerfilArquivo);
  u.fotoPerfil = null; u.fotoPerfilArquivo = null; save();
  res.json({ perfil: perfilDe(u) });
});

app.post('/api/me/primeiro-acesso', auth, async (req, res) => {
  const u = req.user, b = req.body || {};
  const email = str(b.email, 160).toLowerCase();
  if (!emailOk(email)) return res.status(400).json({ error: 'Informe um e-mail válido. Ele será usado para recuperar sua senha.' });
  if (db.users.some(x => x.id !== u.id && x.email === email)) return res.status(409).json({ error: 'Este e-mail já está em uso por outro membro.' });
  if (u.mustChange) {
    const nova = typeof b.novaSenha === 'string' ? b.novaSenha : '';
    if (nova.length < 8 || nova.length > 72) return res.status(400).json({ error: 'A nova senha deve ter entre 8 e 72 caracteres.' });
    if (nova === '123456' || bcrypt.compareSync(nova, u.passwordHash)) return res.status(400).json({ error: 'Escolha uma senha diferente da senha padrão.' });
    u.passwordHash = bcrypt.hashSync(nova, 12);
    u.mustChange = false;
    u.sessionVersion = (u.sessionVersion || 0) + 1;
  }
  let enviado = false;
  if (u.email !== email || !u.emailConfirmado) { u.email = email; u.emailConfirmado = false; enviado = await enviarConfirmacao(u); }
  audit(u.id, 'primeiro_acesso', u.id); save();
  setSession(res, u);
  res.json({ user: pub(u), emailEnviado: enviado });
});

app.patch('/api/me', auth, async (req, res) => {
  const u = req.user, b = req.body || {};
  if (b.email !== undefined) {
    const email = str(b.email, 160).toLowerCase();
    if (!emailOk(email)) return res.status(400).json({ error: 'O e-mail é obrigatório e precisa ser válido.' });
    if (db.users.some(x => x.id !== u.id && x.email === email)) return res.status(409).json({ error: 'Este e-mail já está em uso por outro membro.' });
    if (email !== u.email) { u.email = email; u.emailConfirmado = false; res.locals.enviarConfirmacao = true; }
  }
  if (b.nickname !== undefined) {
    const n = str(b.nickname, 24);
    if (n.length < 2) return res.status(400).json({ error: 'Nickname muito curto.' });
    if (db.users.some(x => x.id !== u.id && nickKey(x.nickname) === nickKey(n))) return res.status(409).json({ error: 'Nickname já em uso.' });
    u.nickname = n;
  }
  // classe é definida pela administração; funções podem ser marcadas pelo membro (até 5)
  if (b.telefone !== undefined) {
    const t = str(b.telefone, 25);
    if (t && !/^[0-9+()\-\s]{8,25}$/.test(t)) return res.status(400).json({ error: 'Telefone inválido. Use só números, espaço, +, ( ) e -.' });
    u.telefone = t;
  }
  if (b.localidade !== undefined) u.localidade = str(b.localidade, 80);
  if (b.videos !== undefined) {
    const vids = (Array.isArray(b.videos) ? b.videos : []).slice(0, 3).map(v => str(v, 300));
    for (const v of vids) if (v && !/^https?:\/\/[^\s]+$/i.test(v)) return res.status(400).json({ error: 'Os links de vídeo devem começar com http:// ou https://' });
    u.videos = vids;
  }
  if (b.funcoes !== undefined) setFuncoes(u, b.funcoes);
  if (b.etiquetas !== undefined) u.etiquetas = limpaEtiquetas(b.etiquetas);
  if (b.uid !== undefined) u.uid = str(b.uid, 20);
  if (b.dispositivo !== undefined) u.dispositivo = str(b.dispositivo, 60);
  if (b.publico !== undefined) u.publico = !!b.publico;
  if (b.novaSenha) {
    if (!bcrypt.compareSync(String(b.senhaAtual || ''), u.passwordHash)) return res.status(400).json({ error: 'Senha atual incorreta.' });
    if (String(b.novaSenha).length < 8 || String(b.novaSenha).length > 72) return res.status(400).json({ error: 'A nova senha deve ter entre 8 e 72 caracteres.' });
    u.passwordHash = bcrypt.hashSync(String(b.novaSenha), 12);
    u.sessionVersion = (u.sessionVersion || 0) + 1;   // encerra outras sessões
    setSession(res, u);
    audit(u.id, 'password_change', u.id);
  }
  let emailEnviado = false;
  if (res.locals.enviarConfirmacao) emailEnviado = await enviarConfirmacao(u);
  audit(u.id, 'profile_update', u.id); save();
  res.json({ user: pub(u), perfil: perfilDe(u), emailEnviado });
});

/* ---------- confirmação de e-mail e recuperação de senha ---------- */
app.get('/api/auth/confirmar-email', async (req, res) => {
  const h = hashToken(req.query.token || '');
  const u = db.users.find(x => x.emailToken && x.emailToken.hash === h);
  if (!u || u.emailToken.exp < Date.now() || u.emailToken.email !== u.email) return res.redirect('/entrar?email=invalido');
  u.emailConfirmado = true; delete u.emailToken;
  audit(u.id, 'email_confirmado', u.id); save(); await pendingWrite;
  res.redirect('/entrar?email=confirmado');
});
app.post('/api/me/reenviar-confirmacao', auth, async (req, res) => {
  const u = req.user;
  if (!u.email) return res.status(400).json({ error: 'Cadastre um e-mail primeiro.' });
  if (u.emailConfirmado) return res.json({ ok: true, jaConfirmado: true });
  if (!MAIL_ON) return res.status(503).json({ error: 'O envio de e-mails ainda não foi configurado pela administração.' });
  if (limited('conf:' + u.id)) return res.status(429).json({ error: 'Aguarde alguns minutos antes de pedir outro link.' });
  hit('conf:' + u.id);
  const ok = await enviarConfirmacao(u); save();
  if (!ok) return res.status(502).json({ error: 'Não foi possível enviar o e-mail agora. Tente mais tarde.' });
  res.json({ ok: true });
});
app.post('/api/auth/esqueci', async (req, res) => {
  const ident = str(req.body?.login, 160);
  if (limited('esq:' + req.ip)) return res.status(429).json({ error: 'Muitas tentativas. Aguarde 15 minutos.' });
  hit('esq:' + req.ip);
  if (!MAIL_ON) return res.status(503).json({ error: 'A recuperação por e-mail ainda não está disponível. Fale com um ADM da guilda.' });
  const u = ident.includes('@') ? db.users.find(x => x.email && x.email === ident.toLowerCase()) : db.users.find(x => nickKey(x.nickname) === nickKey(ident));
  if (u && u.email && u.emailConfirmado && u.status === 'ativo') {
    const t = novoToken();
    u.resetToken = { hash: hashToken(t), exp: Date.now() + 1000 * 60 * 60 };
    save();
    await enviarEmail(u.email, 'Redefinir senha · CAN1L eSports',
      modeloEmail(`Olá, ${escHtml(u.nickname)}!`, 'Recebemos um pedido para redefinir a sua senha da área do membro. O link vale por 1 hora.', 'Criar nova senha', `${SITE_URL}/redefinir-senha?token=${t}`));
    audit(u.id, 'reset_solicitado', u.id); save();
  }
  // resposta igual para todos (não revela quem existe)
  res.json({ ok: true, mensagem: 'Se este nick ou e-mail tiver um e-mail confirmado, enviamos um link para redefinir a senha. Sem e-mail confirmado? Fale com um ADM.' });
});
app.post('/api/auth/redefinir', (req, res) => {
  const h = hashToken(req.body?.token || '');
  const u = db.users.find(x => x.resetToken && x.resetToken.hash === h);
  if (!u || u.resetToken.exp < Date.now()) return res.status(400).json({ error: 'Link inválido ou expirado. Peça um novo em "Esqueci minha senha".' });
  const nova = typeof req.body?.novaSenha === 'string' ? req.body.novaSenha : '';
  if (nova.length < 8 || nova.length > 72) return res.status(400).json({ error: 'A nova senha deve ter entre 8 e 72 caracteres.' });
  if (nova === '123456') return res.status(400).json({ error: 'Escolha uma senha diferente da senha padrão.' });
  u.passwordHash = bcrypt.hashSync(nova, 12); u.mustChange = false; delete u.resetToken;
  u.sessionVersion = (u.sessionVersion || 0) + 1;
  audit(u.id, 'senha_redefinida', u.id); save();
  res.json({ ok: true });
});

/* ================= PÚBLICO ================= */
app.get('/api/public/matilha', (req, res) => {
  const ativos = db.users.filter(u => u.status === 'ativo');
  res.json({
    total: ativos.length,
    dogs: ativos.filter(u => u.classe === 'DOG').length,
    cats: ativos.filter(u => u.classe === 'CAT').length,
    // lista pública da matilha: somente nick, classe e se é ADM (ordem alfabética)
    membros: ativos.filter(u => CLASSES.includes(u.classe)).map(u => ({ nickname: u.nickname, classe: u.classe, etiquetas: u.etiquetas || [] }))
      .sort((a, b) => a.nickname.localeCompare(b.nickname, 'pt-BR', { sensitivity: 'base' }))
  });
});

app.post('/api/public/recrutamento', (req, res) => {
  const b = req.body || {};
  if (limited('rec:' + req.ip)) return res.status(429).json({ error: 'Muitas inscrições enviadas. Tente mais tarde.' });
  const a = {
    id: id(), nickname: str(b.nickname, 24), contato: str(b.contato, 120), classe: CLASSES.includes(b.classe) ? b.classe : '',
    funcao: FUNCOES.includes(b.funcao) ? b.funcao : '', disponibilidade: str(b.disponibilidade, 200),
    experiencia: str(b.experiencia, 800), video: str(b.video, 300), status: 'recebida', notas: '', createdAt: now()
  };
  if (a.nickname.length < 2 || a.contato.length < 5) return res.status(400).json({ error: 'Informe nickname e um contato (Discord, Instagram ou e-mail).' });
  if (!b.consentimento) return res.status(400).json({ error: 'É preciso autorizar o uso dos dados para a seletiva.' });
  hit('rec:' + req.ip);
  db.applications.push(a); audit(null, 'application', a.id); save();
  res.status(201).json({ ok: true, protocolo: a.id.slice(0, 8).toUpperCase() });
});

/* ---------- Pontos de Honra (público) ---------- */
app.get('/api/public/honra', (req, res) => {
  const semanas = [...db.honra].sort((a, b) => b.semana.localeCompare(a.semana));
  const sel = (req.query.semana && semanas.find(w => w.semana === req.query.semana)) || semanas[0] || null;
  let anterior = null;
  if (sel) anterior = semanas.find(w => w.semana < sel.semana) || null;
  const prevPos = new Map((anterior?.entradas || []).map(e => [normNick(e.nick), e.pos]));
  res.json({
    semanas: semanas.map(w => ({ semana: w.semana, titulo: w.titulo })),
    atual: sel && {
      semana: sel.semana, titulo: sel.titulo, publicadoEm: sel.publicadoEm,
      entradas: sel.entradas.map(e => ({ ...e, anterior: anterior ? (prevPos.get(normNick(e.nick)) || null) : undefined })),
      semTag: sel.semTag
    }
  });
});

/* ================= ÁREA DO MEMBRO ================= */
app.get('/api/me/honra', auth, (req, res) => {
  const w = [...db.honra].sort((a, b) => b.semana.localeCompare(a.semana))[0];
  if (!w) return res.json({ honra: null });
  const e = w.entradas.find(x => normNick(x.nick) === normNick(req.user.nickname));
  const t = w.semTag.find(x => normNick(x.nick) === normNick(req.user.nickname));
  res.json({ honra: { semana: w.semana, titulo: w.titulo, total: w.entradas.length, pos: e?.pos || null, pontos: e?.pontos ?? t?.pontos ?? null, semTag: !!t } });
});

/* ---------- Jogadas da matilha: cada membro posta até 3 vídeos do YouTube ---------- */
const MAX_JOGADAS = 3;
const jogadaPub = (j, me) => {
  const u = db.users.find(x => x.id === j.userId);
  return { id: j.id, videoId: j.videoId, desc: j.desc, funcao: j.funcao, createdAt: j.createdAt, destaque: !!j.destaque,
    nickname: u?.nickname || '—', classe: u?.classe || '', fogo: (j.fogo || []).length, curti: (j.fogo || []).includes(me.id), minha: j.userId === me.id };
};
const jogadaOk = j => db.users.some(u => u.id === j.userId && u.status === 'ativo');
function lerJogada(b) {
  const vid = youtubeId(str(b.url, 300));
  if (!vid) return { erro: 'Cole um link do YouTube válido (youtube.com/watch?v=…, youtu.be/… ou /shorts/…).' };
  const desc = str(b.desc, 140);
  if (!desc) return { erro: 'Escreva em poucas palavras do que se trata a jogada.' };
  return { videoId: vid, desc, funcao: FUNCOES.includes(b.funcao) ? b.funcao : '' };
}
// página principal (pública): jogadas dos membros ativos, da mais nova para a mais antiga
app.get('/api/public/jogadas', (req, res) => {
  const lista = (db.jogadas || []).filter(jogadaOk).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(j => {
    const u = db.users.find(x => x.id === j.userId);
    return { id: j.id, videoId: j.videoId, desc: j.desc, funcao: j.funcao, createdAt: j.createdAt, destaque: !!j.destaque, nickname: u.nickname, classe: u.classe || '', fogo: (j.fogo || []).length };
  });
  res.json({ jogadas: lista });
});
app.get('/api/jogadas', auth, ativo, (req, res) => {
  const lista = (db.jogadas || []).filter(jogadaOk).map(j => jogadaPub(j, req.user))
    .sort((a, b) => (b.destaque - a.destaque) || b.createdAt.localeCompare(a.createdAt));
  res.json({ jogadas: lista, funcoes: FUNCOES, max: MAX_JOGADAS });
});
app.post('/api/jogadas', auth, ativo, (req, res) => {
  db.jogadas = db.jogadas || [];
  if (db.jogadas.filter(j => j.userId === req.user.id).length >= MAX_JOGADAS) return res.status(400).json({ error: `Você já postou ${MAX_JOGADAS} jogadas. Remova uma para postar outra.` });
  const d = lerJogada(req.body || {}); if (d.erro) return res.status(400).json({ error: d.erro });
  if (db.jogadas.some(j => j.userId === req.user.id && j.videoId === d.videoId)) return res.status(400).json({ error: 'Você já postou esse vídeo.' });
  const j = { id: id(), userId: req.user.id, ...d, createdAt: now(), fogo: [] };
  db.jogadas.push(j); save(); res.json({ jogada: jogadaPub(j, req.user) });
});
app.put('/api/jogadas/:id', auth, ativo, (req, res) => {
  const j = (db.jogadas || []).find(x => x.id === req.params.id);
  if (!j || j.userId !== req.user.id) return res.status(404).json({ error: 'Jogada não encontrada.' });
  const d = lerJogada(req.body || {}); if (d.erro) return res.status(400).json({ error: d.erro });
  if (d.videoId !== j.videoId) j.fogo = [];
  Object.assign(j, d, { editedAt: now() }); save(); res.json({ jogada: jogadaPub(j, req.user) });
});
app.delete('/api/jogadas/:id', auth, ativo, (req, res) => {
  const i = (db.jogadas || []).findIndex(x => x.id === req.params.id);
  if (i < 0) return res.status(404).json({ error: 'Jogada não encontrada.' });
  const j = db.jogadas[i];
  if (j.userId !== req.user.id && !isStaff(req.user)) return res.status(403).json({ error: 'Só o autor ou a administração pode remover.' });
  if (j.userId !== req.user.id) audit(req.user.id, 'jogada_remove', db.users.find(u => u.id === j.userId)?.nickname || '', j.desc);
  db.jogadas.splice(i, 1); save(); res.json({ ok: true });
});
app.post('/api/jogadas/:id/fogo', auth, ativo, (req, res) => {
  const j = (db.jogadas || []).find(x => x.id === req.params.id);
  if (!j) return res.status(404).json({ error: 'Jogada não encontrada.' });
  if (j.userId === req.user.id) return res.status(400).json({ error: 'Não dá para curtir a própria jogada.' });
  j.fogo = j.fogo || [];
  const k = j.fogo.indexOf(req.user.id);
  if (k >= 0) j.fogo.splice(k, 1); else j.fogo.push(req.user.id);
  save(); res.json({ fogo: j.fogo.length, curti: k < 0 });
});
app.post('/api/jogadas/:id/destaque', auth, staff, (req, res) => {
  const j = (db.jogadas || []).find(x => x.id === req.params.id);
  if (!j) return res.status(404).json({ error: 'Jogada não encontrada.' });
  const virar = !j.destaque;
  db.jogadas.forEach(x => { if (x.destaque) delete x.destaque; });
  if (virar) { j.destaque = true; audit(req.user.id, 'jogada_destaque', db.users.find(u => u.id === j.userId)?.nickname || '', j.desc); }
  save(); res.json({ destaque: virar });
});

app.get('/api/trilhas', auth, ativo, (req, res) => {
  const mine = new Set(db.progress.filter(p => p.userId === req.user.id).map(p => p.moduleId));
  res.json({ funcao: req.user.funcao, funcoes: req.user.funcoes || [], // na área de membros só aparecem aulas com vídeo vinculado (e trilhas que tenham ao menos uma)
    trilhas: trilhasDo(req.user).map(t => ({ ...t, modulos: t.modulos.filter(m => db.videos[m.id]?.videoId).map(m => ({ ...m, ...textoAula(m), concluido: mine.has(m.id), video: db.videos[m.id].videoId })) })).filter(t => t.modulos.length) });
});

app.post('/api/trilhas/progresso', auth, ativo, (req, res) => {
  const moduleId = str(req.body?.moduleId, 60);
  if (!trilhasDo(req.user).some(t => t.modulos.some(m => m.id === moduleId))) return res.status(404).json({ error: 'Módulo não disponível para você.' });
  const i = db.progress.findIndex(p => p.userId === req.user.id && p.moduleId === moduleId);
  if (req.body.concluido && i < 0) db.progress.push({ userId: req.user.id, moduleId, at: now() });
  if (!req.body.concluido && i >= 0) db.progress.splice(i, 1);
  save(); res.json({ ok: true });
});

app.get('/api/agenda', auth, staff, (req, res) => {
  const list = db.agenda.filter(s => s.alvo === 'todos' || s.alvo === req.user.classe).sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
  res.json({
    agenda: list.map(s => {
      const att = db.attendance.find(x => x.sessionId === s.id && x.userId === req.user.id);
      return { ...s, minhaResposta: att ? att.resposta : null, confirmados: db.attendance.filter(x => x.sessionId === s.id && x.resposta === 'confirmado').length };
    })
  });
});

app.post('/api/agenda/:id/resposta', auth, staff, (req, res) => {
  const s = db.agenda.find(x => x.id === req.params.id);
  if (!s) return res.status(404).json({ error: 'Treino não encontrado.' });
  const resposta = ['confirmado', 'ausente'].includes(req.body?.resposta) ? req.body.resposta : null;
  if (!resposta) return res.status(400).json({ error: 'Resposta inválida.' });
  const att = db.attendance.find(x => x.sessionId === s.id && x.userId === req.user.id);
  if (att) { att.resposta = resposta; att.motivo = str(req.body.motivo, 200); att.at = now(); }
  else db.attendance.push({ sessionId: s.id, userId: req.user.id, resposta, motivo: str(req.body.motivo, 200), at: now() });
  save(); res.json({ ok: true });
});

app.get('/api/membros', auth, staff, (req, res) => {
  res.json({ membros: db.users.filter(u => u.status === 'ativo').map(u => ({ nickname: u.nickname, classe: u.classe, funcao: u.funcao, role: u.role })) });
});

/* ================= ADMINISTRAÇÃO ================= */
const progressoDo = u => {
  const mods = new Set(trilhasDo(u).flatMap(t => t.modulos.map(m => m.id)));
  return mods.size ? Math.round(100 * db.progress.filter(p => p.userId === u.id && mods.has(p.moduleId)).length / mods.size) : 0;
};

app.get('/api/admin/resumo', auth, staff, (req, res) => {
  const ativos = db.users.filter(u => u.status === 'ativo');
  res.json({
    ativos: ativos.length, dogs: ativos.filter(u => u.classe === 'DOG').length, cats: ativos.filter(u => u.classe === 'CAT').length,
    pendentes: db.users.filter(u => u.status === 'pendente').length,
    candidaturas: db.applications.filter(a => a.status === 'recebida').length,
    treinos: db.agenda.filter(s => s.status !== 'cancelado' && s.data >= new Date().toISOString().slice(0, 10)).length
  });
});

app.get('/api/admin/usuarios', auth, staff, (req, res) => {
  res.json({
    usuarios: db.users.map(u => ({ ...pub(u), progresso: progressoDo(u), lastLoginAt: u.lastLoginAt || null })),
    funcoes: FUNCOES, roles: ROLES, status: STATUS
  });
});

app.patch('/api/admin/usuarios/:id', auth, staff, (req, res) => {
  const u = db.users.find(x => x.id === req.params.id);
  if (!u) return res.status(404).json({ error: 'Membro não encontrado.' });
  const b = req.body || {};
  if (b.role !== undefined) {
    if (!ROLES.includes(b.role)) return res.status(400).json({ error: 'Papel inválido.' });
    if (b.role === 'admin' && req.user.role !== 'admin') return res.status(403).json({ error: 'Somente administradores podem promover a administrador.' });
    if (u.role === 'admin' && b.role !== 'admin' && db.users.filter(x => x.role === 'admin' && x.status === 'ativo').length <= 1) return res.status(400).json({ error: 'É preciso manter ao menos um administrador ativo.' });
    if (u.role === 'admin' && req.user.role !== 'admin') return res.status(403).json({ error: 'Somente administradores alteram outro administrador.' });
    u.role = b.role;
  }
  if (b.status !== undefined) {
    if (!STATUS.includes(b.status)) return res.status(400).json({ error: 'Status inválido.' });
    if (u.id === req.user.id && b.status !== 'ativo') return res.status(400).json({ error: 'Você não pode desativar a própria conta.' });
    if (u.role === 'admin' && req.user.role !== 'admin') return res.status(403).json({ error: 'Somente administradores alteram outro administrador.' });
    if (b.status === 'ativo' && u.status !== 'ativo') u.approvedAt = now();
    if (['desligado', 'recusado'].includes(b.status)) u.sessionVersion = (u.sessionVersion || 0) + 1; // revoga acesso imediatamente
    u.status = b.status;
  }
  if (b.classe !== undefined && CLASSES.includes(b.classe)) u.classe = b.classe;
  if (b.funcoes !== undefined) setFuncoes(u, b.funcoes);
  if (b.etiquetas !== undefined) u.etiquetas = limpaEtiquetas(b.etiquetas);
  if (b.nickname !== undefined) {
    const n = str(b.nickname, 24);
    if (n.length < 2) return res.status(400).json({ error: 'Nickname muito curto.' });
    if (db.users.some(x => x.id !== u.id && nickKey(x.nickname) === nickKey(n))) return res.status(409).json({ error: 'Nickname já em uso.' });
    u.nickname = n;
  }
  if (b.novaSenha !== undefined) {
    if (typeof b.novaSenha !== 'string' || b.novaSenha.length < 6 || b.novaSenha.length > 72) return res.status(400).json({ error: 'A senha provisória deve ter entre 6 e 72 caracteres.' });
    u.passwordHash = bcrypt.hashSync(b.novaSenha, 12);
    u.mustChange = true;   // o membro cria a própria senha no próximo acesso
    u.sessionVersion = (u.sessionVersion || 0) + 1;
    audit(req.user.id, 'admin_reset_password', u.id); save();
    return res.json({ user: pub(u) });
  }
  audit(req.user.id, 'admin_update_user', u.id, b); save();
  res.json({ user: pub(u) });
});

app.post('/api/admin/usuarios', auth, staff, (req, res) => {
  // cadastro feito pelo ADM: entra ativo, com senha provisória e troca obrigatória no primeiro acesso
  const b = req.body || {};
  const email = str(b.email, 160).toLowerCase(), nickname = str(b.nickname, 24), classe = str(b.classe, 3).toUpperCase();
  if (nickname.length < 2 || !CLASSES.includes(classe)) return res.status(400).json({ error: 'Preencha o nickname e a classe (DOG/CAT).' });
  if (email && !emailOk(email)) return res.status(400).json({ error: 'E-mail inválido (pode deixar em branco: o membro cadastra no primeiro acesso).' });
  const senha = typeof b.password === 'string' && b.password ? b.password : '123456';
  if (senha.length < 6) return res.status(400).json({ error: 'Senha provisória com no mínimo 6 caracteres.' });
  if (email && db.users.some(u => u.email === email)) return res.status(409).json({ error: 'E-mail já cadastrado.' });
  if (db.users.some(u => nickKey(u.nickname) === nickKey(nickname))) return res.status(409).json({ error: 'Nickname já em uso.' });
  const role = ROLES.includes(b.role) ? b.role : 'membro';
  const u = { id: id(), email, nickname, passwordHash: bcrypt.hashSync(senha, 12), mustChange: true, classe, uid: '', dispositivo: '', role, status: 'ativo', publico: false, createdAt: now(), approvedAt: now() };
  setFuncoes(u, b.funcoes || (b.funcao ? [b.funcao] : []));
  db.users.push(u); audit(req.user.id, 'admin_create_user', u.id); save();
  res.status(201).json({ user: pub(u) });
});

app.get('/api/admin/candidaturas', auth, staff, (req, res) => res.json({ candidaturas: [...db.applications].reverse() }));
app.patch('/api/admin/candidaturas/:id', auth, staff, (req, res) => {
  const a = db.applications.find(x => x.id === req.params.id);
  if (!a) return res.status(404).json({ error: 'Candidatura não encontrada.' });
  const st = ['recebida', 'em avaliação', 'convocada', 'aprovada', 'recusada'];
  if (req.body.status && st.includes(req.body.status)) a.status = req.body.status;
  if (req.body.notas !== undefined) a.notas = str(req.body.notas, 1000);
  audit(req.user.id, 'application_update', a.id, { status: a.status }); save();
  res.json({ candidatura: a });
});

app.get('/api/admin/agenda', auth, staff, (req, res) => {
  res.json({
    agenda: [...db.agenda].sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora)).map(s => ({
      ...s,
      respostas: db.attendance.filter(x => x.sessionId === s.id).map(x => ({ nickname: db.users.find(u => u.id === x.userId)?.nickname || '—', resposta: x.resposta, motivo: x.motivo }))
    }))
  });
});
app.post('/api/admin/agenda', auth, staff, async (req, res) => {
  const b = req.body || {};
  const s = {
    id: id(), titulo: str(b.titulo, 80), tipo: ['Treino individual', 'Treino por função', 'Treino de squad', 'Scrim', 'Revisão de gameplay', 'Competição'].includes(b.tipo) ? b.tipo : 'Treino de squad',
    data: /^\d{4}-\d{2}-\d{2}$/.test(b.data) ? b.data : '', hora: /^\d{2}:\d{2}$/.test(b.hora) ? b.hora : '',
    responsavel: str(b.responsavel, 40), alvo: ['todos', 'DOG', 'CAT'].includes(b.alvo) ? b.alvo : 'todos',
    descricao: str(b.descricao, 400), status: 'planejado', createdBy: req.user.id, createdAt: now()
  };
  if (!s.titulo || !s.data || !s.hora) return res.status(400).json({ error: 'Informe título, data e horário.' });
  db.agenda.push(s); audit(req.user.id, 'agenda_create', s.id); save();
  let aviso = null;
  if (b.avisar && MAIL_ON) {
    const [y, m, d] = s.data.split('-');
    aviso = await enviarAviso(s.alvo, `Novo treino: ${s.titulo}`, `${s.tipo} marcado para ${d}/${m}/${y} às ${s.hora}${s.responsavel ? ' com ' + s.responsavel : ''}.${s.descricao ? '\n\n' + s.descricao : ''}\n\nConfirme sua presença na área do membro.`);
  }
  res.status(201).json({ sessao: s, aviso });
});
app.patch('/api/admin/agenda/:id', auth, staff, (req, res) => {
  const s = db.agenda.find(x => x.id === req.params.id);
  if (!s) return res.status(404).json({ error: 'Treino não encontrado.' });
  if (['planejado', 'confirmado', 'realizado', 'cancelado'].includes(req.body.status)) s.status = req.body.status;
  if (req.body.observacoes !== undefined) s.observacoes = str(req.body.observacoes, 600);
  audit(req.user.id, 'agenda_update', s.id, { status: s.status }); save();
  res.json({ sessao: s });
});

const textoAula = m => { const a = (db.aulas || {})[m.id] || {}; return { titulo: a.titulo || m.titulo, desc: a.desc || m.desc }; };
app.get('/api/admin/videos', auth, staff, (req, res) => {
  res.json({ trilhas: TRILHAS.map(t => ({ id: t.id, titulo: t.titulo, modulos: t.modulos.map(m => ({ id: m.id, ...textoAula(m), tituloPadrao: m.titulo, descPadrao: m.desc, video: db.videos[m.id]?.videoId || null })) })) });
});
app.put('/api/admin/videos/:moduleId', auth, staff, (req, res) => {
  const mid = req.params.moduleId, b = req.body || {};
  const mod = TRILHAS.flatMap(t => t.modulos).find(m => m.id === mid);
  if (!mod) return res.status(404).json({ error: 'Módulo não encontrado.' });
  // confere o link antes de salvar qualquer coisa
  if (b.url !== undefined && str(b.url, 300) && !youtubeId(str(b.url, 300))) return res.status(400).json({ error: 'Link do YouTube inválido. Use youtube.com/watch?v=…, youtu.be/… ou /shorts/…' });
  // título e descrição digitados pelo ADM (vazio = volta ao texto padrão)
  if (b.titulo !== undefined || b.desc !== undefined) {
    db.aulas = db.aulas || {};
    const a = { ...(db.aulas[mid] || {}) };
    if (b.titulo !== undefined) { const t = str(b.titulo, 80); if (t && t !== mod.titulo) a.titulo = t; else delete a.titulo; }
    if (b.desc !== undefined) { const d = str(b.desc, 400); if (d && d !== mod.desc) a.desc = d; else delete a.desc; }
    if (a.titulo || a.desc) db.aulas[mid] = { ...a, at: now(), by: req.user.id }; else delete db.aulas[mid];
    audit(req.user.id, 'aula_texto', mid);
  }
  if (b.url !== undefined) {
    const url = str(b.url, 300);
    if (!url) { if (db.videos[mid]) { delete db.videos[mid]; audit(req.user.id, 'video_remove', mid); } }
    else {
      const vid = youtubeId(url);
      if (!vid) return res.status(400).json({ error: 'Link do YouTube inválido. Use youtube.com/watch?v=…, youtu.be/… ou /shorts/…' });
      if (db.videos[mid]?.videoId !== vid) { db.videos[mid] = { videoId: vid, at: now(), by: req.user.id }; audit(req.user.id, 'video_set', mid); }
    }
  }
  save();
  res.json({ video: db.videos[mid]?.videoId || null, ...textoAula(mod) });
});

/* ---------- Galeria de membros ----------
   Fotos: Supabase Storage (bucket público "galeria") quando configurado; senão, pasta public/uploads/galeria. */
const GAL_BUCKET = 'galeria';
let bucketOk = false;
async function guardarFoto(dataUrl, pasta = '') {
  const m = String(dataUrl || '').match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!m) throw Object.assign(new Error('Foto inválida. Envie JPG, PNG ou WEBP.'), { status: 400 });
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 3 * 1024 * 1024) throw Object.assign(new Error('Foto muito grande (máximo 3 MB).'), { status: 400 });
  const ext = m[1] === 'jpeg' ? 'jpg' : m[1], nome = `${pasta}${id()}.${ext}`;
  if (USE_SB) {
    const h = { apikey: SB_KEY, ...(SB_KEY.startsWith('eyJ') ? { Authorization: `Bearer ${SB_KEY}` } : {}) };
    if (!bucketOk) {
      await fetch(`${SB_URL}/storage/v1/bucket`, { method: 'POST', headers: { ...h, 'Content-Type': 'application/json' }, body: JSON.stringify({ id: GAL_BUCKET, name: GAL_BUCKET, public: true, file_size_limit: 3145728 }) }).catch(() => {});
      bucketOk = true;
    }
    const r = await fetch(`${SB_URL}/storage/v1/object/${GAL_BUCKET}/${nome}`, { method: 'POST', headers: { ...h, 'Content-Type': 'image/' + m[1], 'x-upsert': 'true', 'cache-control': '31536000' }, body: buf });
    if (!r.ok) { console.error('Upload Supabase:', r.status, await r.text()); throw Object.assign(new Error('Não foi possível salvar a foto no armazenamento.'), { status: 502 }); }
    return { url: `${SB_URL}/storage/v1/object/public/${GAL_BUCKET}/${nome}`, arquivo: nome };
  }
  if (ON_VERCEL) throw Object.assign(new Error('Para salvar fotos na Vercel, configure o Supabase.'), { status: 400 });
  const dir = path.join(__dirname, 'public', 'uploads', 'galeria', pasta);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(__dirname, 'public', 'uploads', 'galeria', nome), buf);
  return { url: `/uploads/galeria/${nome}`, arquivo: nome };
}
async function apagarFoto(arquivo) {
  if (!arquivo) return;
  try {
    if (USE_SB) await fetch(`${SB_URL}/storage/v1/object/${GAL_BUCKET}/${arquivo}`, { method: 'DELETE', headers: { apikey: SB_KEY, ...(SB_KEY.startsWith('eyJ') ? { Authorization: `Bearer ${SB_KEY}` } : {}) } });
    else if (!ON_VERCEL) fs.unlinkSync(path.join(__dirname, 'public', 'uploads', 'galeria', arquivo));
  } catch { /* ignora */ }
}
const galPub = g => ({ id: g.id, nick: g.nick, classe: g.classe, funcao: g.funcao, legenda: g.legenda, foto: g.foto, ordem: g.ordem });
const galSort = (a, b) => a.nick.localeCompare(b.nick, 'pt-BR', { sensitivity: 'base' });   // galeria em ordem alfabética
app.get('/api/public/galeria', (req, res) => res.json({ galeria: db.galeria.filter(g => g.visivel !== false).sort(galSort).map(galPub) }));
app.get('/api/admin/galeria', auth, staff, (req, res) => res.json({ galeria: [...db.galeria].sort(galSort), funcoes: FUNCOES }));
function galCampos(g, b) {
  if (b.nick !== undefined) { const n = str(b.nick, 30); if (n.length < 2) throw Object.assign(new Error('Informe o nickname.'), { status: 400 }); g.nick = n; }
  if (b.classe !== undefined) { if (!CLASSES.includes(b.classe)) throw Object.assign(new Error('Escolha DOG ou CAT.'), { status: 400 }); g.classe = b.classe; }
  if (b.funcao !== undefined) g.funcao = FUNCOES.includes(b.funcao) ? b.funcao : '';
  if (b.legenda !== undefined) g.legenda = str(b.legenda, 140);
  if (b.ordem !== undefined) g.ordem = Math.max(0, Math.min(9999, parseInt(b.ordem, 10) || 0));
  if (b.visivel !== undefined) g.visivel = !!b.visivel;
  if (b.userId !== undefined) g.userId = db.users.some(u => u.id === b.userId) ? b.userId : null;
}
app.post('/api/admin/galeria', auth, staff, async (req, res) => {
  try {
    const b = req.body || {};
    const g = { id: id(), nick: '', classe: '', funcao: '', legenda: '', ordem: db.galeria.length + 1, visivel: true, userId: null, foto: null, arquivo: null, createdAt: now() };
    galCampos(g, { classe: 'DOG', ...b });
    if (!g.nick) throw Object.assign(new Error('Informe o nickname.'), { status: 400 });
    if (!b.foto) throw Object.assign(new Error('Escolha uma foto.'), { status: 400 });
    const f = await guardarFoto(b.foto); g.foto = f.url; g.arquivo = f.arquivo;
    db.galeria.push(g); audit(req.user.id, 'galeria_add', g.nick);
    const conta = contaDaGaleria(g.nick, g.classe);
    if (conta) { g.userId = conta.id; audit(req.user.id, 'conta_pela_galeria', conta.nickname); }
    save();
    res.status(201).json({ item: g, contaCriada: conta ? conta.nickname : null });
  } catch (e) { res.status(e.status || 500).json({ error: e.message || 'Erro ao salvar.' }); }
});
app.patch('/api/admin/galeria/:id', auth, staff, async (req, res) => {
  try {
    const g = db.galeria.find(x => x.id === req.params.id);
    if (!g) return res.status(404).json({ error: 'Foto não encontrada.' });
    galCampos(g, req.body || {});
    if (req.body?.foto) { const antigo = g.arquivo; const f = await guardarFoto(req.body.foto); g.foto = f.url; g.arquivo = f.arquivo; apagarFoto(antigo); }
    audit(req.user.id, 'galeria_edit', g.nick); save();
    res.json({ item: g });
  } catch (e) { res.status(e.status || 500).json({ error: e.message || 'Erro ao salvar.' }); }
});
app.delete('/api/admin/galeria/:id', auth, staff, (req, res) => {
  const i = db.galeria.findIndex(x => x.id === req.params.id);
  if (i < 0) return res.status(404).json({ error: 'Foto não encontrada.' });
  const [g] = db.galeria.splice(i, 1); apagarFoto(g.arquivo);
  audit(req.user.id, 'galeria_delete', g.nick); save();
  res.json({ ok: true });
});

/* ---------- Avisos por e-mail (ADM) ---------- */
function destinatarios(alvo) {
  return db.users.filter(u => u.status === 'ativo' && u.email && u.emailConfirmado && (alvo === 'DOG' || alvo === 'CAT' ? u.classe === alvo : true)).map(u => u.email);
}
async function enviarAviso(alvo, assunto, mensagem, botao = 'Abrir a área do membro') {
  const lista = destinatarios(alvo);
  if (!lista.length) return { enviados: 0 };
  const html = modeloEmail(escHtml(assunto), escHtml(mensagem).replace(/\n/g, '<br>'), botao, `${SITE_URL}/entrar`);
  let enviados = 0;
  for (let i = 0; i < lista.length; i += 40) { // em cópia oculta, até 40 por envio
    const grupo = lista.slice(i, i + 40);
    if (await enviarEmail(MAIL_FROM || SMTP_USER, `${assunto} · CAN1L eSports`, html, grupo)) enviados += grupo.length;
  }
  return { enviados, total: lista.length };
}
app.get('/api/admin/avisos/info', auth, staff, (req, res) => res.json({
  envioAtivo: MAIL_ON, todos: destinatarios('todos').length, dogs: destinatarios('DOG').length, cats: destinatarios('CAT').length,
  semConfirmar: db.users.filter(u => u.status === 'ativo' && !(u.email && u.emailConfirmado)).length
}));
app.post('/api/admin/avisos', auth, staff, async (req, res) => {
  if (!MAIL_ON) return res.status(503).json({ error: 'O envio de e-mails ainda não está configurado.' });
  const assunto = str(req.body?.assunto, 100), mensagem = str(req.body?.mensagem, 3000);
  const alvo = ['todos', 'DOG', 'CAT'].includes(req.body?.alvo) ? req.body.alvo : 'todos';
  if (!assunto || !mensagem) return res.status(400).json({ error: 'Preencha o assunto e a mensagem.' });
  const r = await enviarAviso(alvo, assunto, mensagem);
  audit(req.user.id, 'aviso_email', alvo, { assunto, enviados: r.enviados }); save();
  res.json(r);
});

/* ---------- Pontos de Honra (admin) ---------- */
app.post('/api/admin/honra/preview', auth, staff, (req, res) => res.json(parseHonra(str(req.body?.texto, 20000))));
app.get('/api/admin/honra', auth, staff, (req, res) => {
  res.json({ semanas: [...db.honra].sort((a, b) => b.semana.localeCompare(a.semana)).map(w => ({ semana: w.semana, titulo: w.titulo, publicadoEm: w.publicadoEm, total: w.entradas.length, semTag: w.semTag.length, lider: w.entradas[0] || null })) });
});
app.post('/api/admin/honra', auth, staff, (req, res) => {
  const semana = String(req.body?.semana || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(semana)) return res.status(400).json({ error: 'Informe a data da semana.' });
  const r = parseHonra(str(req.body?.texto, 20000));
  if (!r.entradas.length && !r.semTag.length) return res.status(400).json({ error: 'Nenhuma linha reconhecida. Use o formato "DOG NICK: 1234".' });
  const titulo = str(req.body?.titulo, 60) || 'Pontos de Honra';
  const existente = db.honra.findIndex(w => w.semana === semana);
  if (existente >= 0 && !req.body?.substituir) return res.status(409).json({ error: 'Já existe um ranking publicado para esta semana.', existe: true });
  const w = { semana, titulo, entradas: r.entradas, semTag: r.semTag, publicadoEm: now(), by: req.user.id };
  if (existente >= 0) db.honra[existente] = w; else db.honra.push(w);
  audit(req.user.id, 'honra_publish', semana, { membros: r.entradas.length, semTag: r.semTag.length }); save();
  res.status(201).json({ ok: true, total: r.entradas.length, semTag: r.semTag.length, ignoradas: r.ignoradas });
});
app.delete('/api/admin/honra/:semana', auth, staff, (req, res) => {
  const i = db.honra.findIndex(w => w.semana === req.params.semana);
  if (i < 0) return res.status(404).json({ error: 'Semana não encontrada.' });
  db.honra.splice(i, 1); audit(req.user.id, 'honra_delete', req.params.semana); save();
  res.json({ ok: true });
});

app.get('/api/admin/auditoria', auth, staff, (req, res) => {
  const nick = uid => db.users.find(u => u.id === uid)?.nickname || (uid ? uid.slice(0, 8) : 'sistema');
  res.json({ eventos: db.audit.slice(-200).reverse().map(e => ({ ...e, actor: nick(e.actor), target: db.users.find(u => u.id === e.target)?.nickname || e.target })) });
});

/* ---------- arquivos do site ---------- */
// Área administrativa: a página só é entregue a ADM ativo; membro vai para a área de membros
app.get(['/admin', '/admin.html'], (req, res, next) => ALS.run({}, () => next()), async (req, res, next) => {
  const d = readToken(getCookie(req, COOKIE));
  if (!d) return res.redirect(302, '/entrar');
  try { if (USE_REMOTE) await loadRemote(); } catch { return res.redirect(302, '/membros'); }
  const u = db.users.find(x => x.id === d.uid);
  if (!u || (u.sessionVersion || 0) !== (d.ver || 0)) return res.redirect(302, '/entrar');
  if (!isStaff(u) || u.status !== 'ativo') return res.redirect(302, '/membros');
  res.setHeader('Cache-Control', 'no-store');
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));
app.use('/api', (req, res) => res.status(404).json({ error: 'Rota não encontrada.' }));
app.use((req, res) => res.status(404).sendFile(path.join(__dirname, 'public', 'index.html')));

if (!ON_VERCEL) app.listen(PORT, () => console.log(`CAN1L eSports no ar → http://localhost:${PORT}`));
module.exports = app;
