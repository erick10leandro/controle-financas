'use strict';
/* Controle Finanças — PWA offline. Dados ficam só no aparelho (IndexedDB). */
(() => {
const VERSION = '1.0.0';
// Widget oficial da Pluggy. Confirme a versão vigente em docs.pluggy.ai antes de publicar.
const PLUGGY_WIDGET = 'https://cdn.pluggy.ai/pluggy-connect/v2.8.2/pluggy-connect.js';

/* ---------- utilidades ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const hoje = () => iso(new Date());
const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addD = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return iso(d); };
const addM = (s, n) => { const [y, m, d] = s.split('-').map(Number); const last = new Date(y, m - 1 + n + 1, 0).getDate(); return iso(new Date(y, m - 1 + n, Math.min(d, last))); };
const diffD = (a, b) => Math.round((pd(b) - pd(a)) / 864e5);
const fimMes = s => { const [y, m] = s.split('-').map(Number); return iso(new Date(y, m, 0)); };
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const dbr = s => s ? s.slice(8, 10) + '/' + s.slice(5, 7) : '';
const nomeMes = ym => MESES[Number(ym.slice(5, 7)) - 1] + ' ' + ym.slice(0, 4);
const dia = s => { const t = hoje(); if (s === t) return 'Hoje'; if (s === addD(t, -1)) return 'Ontem'; if (s === addD(t, 1)) return 'Amanhã'; return SEM[pd(s).getDay()] + ', ' + dbr(s); };
const brl = v => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const kbrl = v => Math.abs(v) >= 10000 ? (v < 0 ? '−' : '') + 'R$ ' + (Math.abs(v) / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : brl(v);
const M = (v, cls = '') => `<span class="money ${cls}">${esc(brl(v))}</span>`;
const K = (v, cls = '') => `<span class="money ${cls}">${esc(kbrl(v))}</span>`;
const parseCent = s => { const d = String(s || '').replace(/\D/g, ''); return d ? Number(d) / 100 : 0; };
const fmtCent = v => v ? v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const parseBR = s => { s = String(s || '').trim(); const neg = /^-|−/.test(s); const n = Number(s.replace(/[^\d,.-]/g, '').replace(/-/g, '').replace(/\./g, '').replace(',', '.')); return isFinite(n) ? (neg ? -n : n) : 0; };
const sum = (a, f = x => x.valor) => a.reduce((s, x) => s + (Number(f(x)) || 0), 0);
const CORES = ['#e8b04b', '#3b82f6', '#10b981', '#a855f7', '#ec4899', '#f97316', '#14b8a6', '#64748b'];
const ETAPAS = ['A atender', 'Em andamento', 'Emitir NF', 'Aguardando pagamento'];
const NATUREZAS = { transf: 'Transferência', prolabore: 'Pró-labore', distribuicao: 'Distribuição de lucros', aporte: 'Aporte na empresa', emprestimo: 'Empréstimo entre titulares' };
const TIPOS_CONTA = { corrente: 'Conta corrente', cartao: 'Cartão de crédito', dinheiro: 'Dinheiro', investimento: 'Investimento' };
const SVG = {
  eye: '<svg viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeOff: '<svg viewBox="0 0 24 24"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6C3.8 8.3 2 12 2 12s3.5 7 10 7c1.6 0 3-.4 4.3-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
  alert: '<svg viewBox="0 0 24 24"><path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/></svg>',
  info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.5"/></svg>',
  ok: '<svg viewBox="0 0 24 24"><path d="M5 12l4 4 10-10"/></svg>',
  back: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 6l-6 6 6 6"/></svg>'
};

/* ---------- banco local ---------- */
const STORES = ['perfis', 'contas', 'categorias', 'lanc', 'importados', 'config'];
const S = { perfis: [], contas: [], categorias: [], lanc: [], importados: [], cfg: { id: 'cfg' } };
let idb = null;
function openDB() {
  return new Promise((ok, err) => {
    const r = indexedDB.open('controle-financas', 1);
    r.onupgradeneeded = () => STORES.forEach(n => { if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n, { keyPath: 'id' }); });
    r.onsuccess = () => ok(r.result); r.onerror = () => err(r.error);
  });
}
function tx(store, mode, fn) {
  return new Promise((ok, err) => {
    const t = idb.transaction(store, mode); const req = fn(t.objectStore(store));
    t.oncomplete = () => ok(req && req.result); t.onerror = () => err(t.error); t.onabort = () => err(t.error);
  });
}
async function loadAll() {
  for (const n of STORES) {
    const all = await tx(n, 'readonly', s => s.getAll()) || [];
    if (n === 'config') S.cfg = all.find(x => x.id === 'cfg') || { id: 'cfg' }; else S[n] = all;
  }
}
async function put(store, obj) {
  const a = S[store]; const i = a.findIndex(x => x.id === obj.id);
  if (i >= 0) a[i] = obj; else a.push(obj);
  await tx(store, 'readwrite', s => s.put(obj));
}
async function putMany(store, list) {
  if (!list.length) return;
  for (const obj of list) { const i = S[store].findIndex(x => x.id === obj.id); if (i >= 0) S[store][i] = obj; else S[store].push(obj); }
  await tx(store, 'readwrite', s => { let r; list.forEach(o => { r = s.put(o); }); return r; });
}
async function del(store, id) { S[store] = S[store].filter(x => x.id !== id); await tx(store, 'readwrite', s => s.delete(id)); }
const saveCfg = () => tx('config', 'readwrite', s => s.put(S.cfg));
async function wipe() { for (const n of STORES) await tx(n, 'readwrite', s => s.clear()); STORES.forEach(n => { if (n !== 'config') S[n] = []; }); S.cfg = { id: 'cfg' }; }

/* ---------- regras de domínio ---------- */
const perfil = id => S.perfis.find(p => p.id === id);
const conta = id => S.contas.find(c => c.id === id);
const cat = id => S.categorias.find(c => c.id === id);
const contaP = id => (conta(id) || {}).perfil;
const ent = () => S.cfg.ent && (S.cfg.ent === 'all' || perfil(S.cfg.ent)) ? S.cfg.ent : 'all';
const inE = (pid, e = ent()) => e === 'all' || pid === e;
const ativas = () => S.contas.filter(c => c.ativa !== false);
const lancVis = (l, e = ent()) => e === 'all' || l.perfil === e || contaP(l.conta) === e || (l.tipo === 't' && contaP(l.destino) === e);
const atrasado = l => !l.pago && l.data < hoje();
const dataEf = l => l.pago ? (l.pagoEm || l.data) : l.data;
const mistura = l => l.tipo !== 't' && !l.trat && conta(l.conta) && l.perfil && l.perfil !== contaP(l.conta);
function saldoConta(c) {
  let s = Number(c.saldoInicial) || 0;
  for (const l of S.lanc) {
    if (!l.pago) continue;
    if (l.conta === c.id) s += l.tipo === 'r' ? l.valor : -l.valor;
    if (l.tipo === 't' && l.destino === c.id) s += l.valor;
  }
  return Math.round(s * 100) / 100;
}
function fluxo(e = ent(), cons = false) {
  const t = hoje(); const ids = new Set(ativas().filter(c => inE(c.perfil, e)).map(c => c.id));
  const start = ativas().filter(c => ids.has(c.id)).reduce((s, c) => s + saldoConta(c), 0);
  const ev = new Array(91).fill(0);
  const eff = l => { let v = 0; if (l.tipo === 't') { if (ids.has(l.conta)) v -= l.valor; if (ids.has(l.destino)) v += l.valor; } else if (ids.has(l.conta)) v += l.tipo === 'r' ? l.valor : -l.valor; return v; };
  for (const l of S.lanc) {
    if (l.pago) continue; const v = eff(l); if (!v) continue;
    let i = diffD(t, l.data);
    if (i < 0) { if (cons && l.tipo === 'r') continue; i = 0; }
    if (i <= 90) ev[i] += v;
    if (l.rec === 'mensal') for (let k = 1; k <= 3; k++) { const j = diffD(t, addM(l.data, k)); if (j >= 0 && j <= 90) ev[j] += v; }
  }
  const daily = []; let s = start; for (let i = 0; i <= 90; i++) { s += ev[i]; daily.push(Math.round(s * 100) / 100); }
  let mi = 0; daily.forEach((v, i) => { if (v < daily[mi]) mi = i; });
  return { start, daily, mi, min: daily[mi], minData: addD(t, mi) };
}
async function ensureRec(l) {
  if (l.rec !== 'mensal' || !l.pago || !l.g) return;
  if (S.lanc.some(x => x.g === l.g && x.data > l.data)) return;
  await put('lanc', { ...l, id: uid(), data: addM(l.data, 1), pago: false, pagoEm: '', fitid: '', origem: 'recorrente', criado: Date.now() });
}
async function pagar(l, data, extra = {}) {
  const antes = { ...l };
  const novo = { ...l, ...extra, pago: true, pagoEm: data || hoje() };
  await put('lanc', novo); await ensureRec(novo);
  return antes;
}
function catUso() { const u = {}; S.lanc.forEach(l => { if (l.cat) u[l.cat] = (u[l.cat] || 0) + 1; }); return u; }
function palpite(desc) {
  const d = String(desc || '').trim().toLowerCase(); if (!d) return null;
  const hit = [...S.lanc].sort((a, b) => (b.criado || 0) - (a.criado || 0)).find(l => (l.desc || '').toLowerCase() === d || (d.length > 5 && (l.desc || '').toLowerCase().includes(d.slice(0, 12))));
  return hit || null;
}
function perfilSugerido(catId, contaId) {
  const c = cat(catId), p = contaP(contaId); if (!c || !p) return p;
  const tp = (perfil(p) || {}).tipo;
  if (c.escopo === 'pf' && tp === 'pj') return (S.perfis.find(x => x.tipo === 'pf') || {}).id || p;
  if (c.escopo === 'pj' && tp === 'pf') return (S.perfis.find(x => x.tipo === 'pj') || {}).id || p;
  return p;
}

/* ---------- categorias padrão ---------- */
function categoriasPadrao(temPJ) {
  const L = [];
  const add = (nome, tipo, escopo, extra = {}) => L.push({ id: uid(), nome, tipo, escopo, cor: CORES[L.length % CORES.length], orcamento: 0, ...extra });
  ['Moradia', 'Mercado', 'Alimentação fora', 'Transporte', 'Saúde', 'Educação', 'Lazer', 'Compras', 'Assinaturas', 'Cartão e financiamentos', 'Outros gastos'].forEach(n => add(n, 'd', 'pf'));
  ['Rendimentos', 'Reembolsos', 'Outras receitas'].forEach(n => add(n, 'r', 'pf'));
  if (temPJ) {
    ['Aluguel e condomínio', 'Fornecedores', 'Sistemas e software', 'Marketing', 'Tarifas bancárias', 'Contador e jurídico', 'Outras despesas da empresa'].forEach(n => add(n, 'd', 'pj'));
    add('Impostos', 'd', 'pj', { imposto: true });
    ['Serviços prestados', 'Vendas', 'Outras receitas da empresa'].forEach(n => add(n, 'r', 'pj'));
  }
  return L;
}
const catPorNome = n => S.categorias.find(c => c.nome === n);

/* ---------- interface: base ---------- */
const view = $('#view');
let route = 'inicio';
const xt = { modo: 'tudo', mes: hoje().slice(0, 7), q: '' };
const rp = { aba: 'fluxo', cons: false, mes: hoje().slice(0, 7) };
const ob = { step: 1, perfis: [{ nome: 'Pessoal', tipo: 'pf' }], contas: [] };

function toast(msg, undo) {
  const t = $('#toast'); t.innerHTML = `<span>${esc(msg)}</span>` + (undo ? '<button type="button">Desfazer</button>' : '');
  if (undo) t.querySelector('button').onclick = async () => { t.classList.remove('on'); await undo(); render(); };
  t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), undo ? 5000 : 2600);
}
let sheetOpen = false;
function openSheet(html, mount) {
  const w = $('#sheetWrap'), s = $('#sheet');
  s.innerHTML = '<div class="grab"></div>' + html; w.hidden = false;
  if (!sheetOpen) { history.pushState({ sheet: 1 }, ''); sheetOpen = true; }
  mount && mount(s);
  const f = s.querySelector('[autofocus]'); if (f) setTimeout(() => f.focus(), 60);
}
let depoisDeFechar = null;
function closeSheet(fromPop, destino) {
  if (!sheetOpen) { if (destino) location.hash = destino; return; }
  sheetOpen = false; $('#sheetWrap').hidden = true; $('#sheet').innerHTML = '';
  if (fromPop) { if (destino) location.hash = destino; return; }
  depoisDeFechar = destino || null; history.back();
}
window.addEventListener('popstate', () => {
  if (sheetOpen) closeSheet(true);
  if (depoisDeFechar) { const h = depoisDeFechar; depoisDeFechar = null; location.hash = h; }
});
$('#sheetWrap').addEventListener('click', e => { if (e.target.id === 'sheetWrap') closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

function chipsEnt() {
  if (S.perfis.length < 2) return '';
  return `<div class="chips" role="group" aria-label="Filtrar por titular">${[['all', 'Tudo', ''], ...S.perfis.map(p => [p.id, p.nome, p.cor])].map(([k, n, c]) => `<button class="chip" type="button" data-act="ent" data-id="${esc(k)}" aria-pressed="${ent() === k}">${c ? `<span class="dot" style="background:${esc(c)}"></span>` : ''}${esc(n)}</button>`).join('')}</div>`;
}
function rowL(l) {
  const c = cat(l.cat), ct = conta(l.conta), late = atrasado(l);
  const cor = l.tipo === 't' ? '#64748b' : (c && c.cor) || (perfil(l.perfil) || {}).cor || '#64748b';
  const ini = l.tipo === 't' ? '⇄' : esc(((c && c.nome) || l.desc || '?').slice(0, 2));
  const sub = l.tipo === 't'
    ? `${esc(NATUREZAS[l.natureza] || 'Transferência')} · ${esc((ct || {}).nome || '')} → ${esc((conta(l.destino) || {}).nome || '')}`
    : `${esc((c || {}).nome || 'Sem categoria')} · ${esc((ct || {}).nome || '')}`;
  const sinal = l.tipo === 'r' ? '+ ' : l.tipo === 'd' ? '− ' : '';
  const estado = l.pago ? '' : late ? `<small class="late">atrasado · ${dbr(l.data)}</small>` : `<small>vence ${dbr(l.data)}</small>`;
  const mix = mistura(l) ? ' · <span style="color:var(--warn)">PF×PJ</span>' : '';
  return `<li><button class="row" type="button" data-act="edit" data-id="${esc(l.id)}"><span class="ico" style="background:${esc(cor)}">${ini}</span><span><span class="t" style="display:block">${esc(l.desc || (c || {}).nome || 'Lançamento')}</span><span class="s" style="display:block">${sub}${mix}</span></span><span class="v ${l.tipo === 'r' ? 'pos' : 'neg'}"><span class="money">${sinal}${esc(brl(l.valor))}</span>${estado}</span></button></li>`;
}
const vazio = (txt, acao = '') => `<div class="empty">${txt}${acao ? `<div style="margin-top:12px">${acao}</div>` : ''}</div>`;

/* ---------- Início ---------- */
function vInicio() {
  const t = hoje(), e = ent(), eom = fimMes(t), lim30 = addD(t, 30);
  const L = S.lanc.filter(l => lancVis(l));
  if (!S.lanc.length) {
    return `<h1>Tudo pronto para começar</h1><p class="sub">Lance a primeira conta a pagar ou a receber, ou importe o extrato do banco.</p>${chipsEnt()}
    <div class="card" style="display:flex;flex-direction:column;gap:10px"><button class="btn block" type="button" data-act="novo">+ Primeiro lançamento</button><a class="btn ghost block" href="#/importar">Importar extrato (OFX)</a><a class="btn ghost block" href="#/openfinance">Conectar banco (Open Finance)</a></div>${blocoContas()}`;
  }
  const contasE = ativas().filter(c => inE(c.perfil));
  const saldo = sum(contasE.filter(c => c.tipo !== 'cartao'), c => saldoConta(c));
  const pend = L.filter(l => !l.pago);
  const rec = pend.filter(l => l.tipo === 'r' && inE(l.perfil));
  const pag30 = pend.filter(l => l.tipo === 'd' && l.data <= lim30 && inE(l.perfil));
  const late = pend.filter(l => l.data < t && l.tipo !== 't');
  const fl = fluxo(e);
  const livre = fl.daily[Math.min(90, diffD(t, eom))];
  const quem = e === 'all' ? 'Seu caixa' : perfil(e).nome;
  let h1;
  if (fl.min < 0) h1 = `${esc(quem)} fica no vermelho em ${dbr(fl.minData)}`;
  else if (late.length) h1 = `${late.length} ${late.length > 1 ? 'contas atrasadas somam' : 'conta atrasada soma'} ${K(sum(late))}`;
  else h1 = livre >= 0 ? `Sobram ${K(livre)} até ${dbr(eom)}` : `Faltam ${K(-livre)} até ${dbr(eom)}`;
  const alerts = [];
  S.perfis.filter(p => e === 'all' || p.id === e).forEach(p => { const f = fluxo(p.id); if (f.min < 0 && S.perfis.length > 1) alerts.push(`<div class="alert red">${SVG.alert}<span class="grow">${esc(p.nome)}: saldo previsto de ${M(f.min)} em ${dbr(f.minData)}.</span><a class="btn-link" href="#/relatorios">Ver fluxo</a></div>`); });
  if (late.length) alerts.push(`<div class="alert red">${SVG.alert}<span class="grow">${late.length} ${late.length > 1 ? 'itens atrasados' : 'item atrasado'}: ${M(sum(late.filter(l => l.tipo === 'r')))} a receber e ${M(sum(late.filter(l => l.tipo === 'd')))} a pagar.</span><button type="button" data-act="xtpend">Ver</button></div>`);
  const mix = L.filter(mistura);
  if (mix.length) alerts.push(`<div class="alert warn">${SVG.alert}<span class="grow">${mix.length} ${mix.length > 1 ? 'lançamentos misturam' : 'lançamento mistura'} pessoal e empresa.</span><button type="button" data-act="goEmp">Resolver</button></div>`);
  const imp = S.importados.filter(i => i.status === 'novo' && inE(contaP(i.conta))).length;
  if (imp) alerts.push(`<div class="alert ok">${SVG.info}<span class="grow">${imp} ${imp > 1 ? 'movimentos importados esperam' : 'movimento importado espera'} revisão.</span><a class="btn-link" href="#/revisar">Revisar</a></div>`);
  const prox = pend.filter(l => l.data <= addD(t, 7)).sort((a, b) => a.data.localeCompare(b.data));
  const etapas = rec.filter(l => l.etapa);
  return `<h1>${h1}</h1><p class="sub">Previsto com o que já está lançado, incluindo recorrências.</p>${chipsEnt()}
  <section class="hero" aria-label="Resumo"><div class="label">Previsto para ${dbr(eom)} (fim do mês)</div><div class="big">${M(livre)}</div>
  <div class="stats"><div><b>${K(saldo)}</b><span>saldo hoje</span></div><div><b>${K(sum(rec))}</b><span>a receber</span></div><div><b>${K(sum(pag30))}</b><span>a pagar 30 dias</span></div></div></section>
  ${alerts.join('')}
  <h2>Próximos 7 dias <a href="#/extrato" data-act="xtpend">ver todos</a></h2>
  ${prox.length ? `<ul class="list">${prox.slice(0, 8).map(rowL).join('')}</ul>` : vazio('Nada vencendo nos próximos 7 dias.')}
  ${etapas.length ? blocoEtapas(etapas) : ''}
  ${blocoContas()}`;
}
function blocoContas() {
  const cs = ativas().filter(c => inE(c.perfil));
  return `<h2>Contas <a href="#/contas">gerenciar</a></h2>${cs.length ? `<div class="grid2">${cs.map(c => { const s = saldoConta(c), p = perfil(c.perfil) || {}; return `<a class="card acct" href="#/contas" style="--c:${esc(p.cor || '#2563eb')};text-decoration:none"><small>${esc(c.nome)} · ${esc(p.nome || '')}</small><b>${c.tipo === 'cartao' ? M(-s) : M(s)}</b><small>${c.tipo === 'cartao' ? 'fatura em aberto' : esc(TIPOS_CONTA[c.tipo] || '')}</small></a>`; }).join('')}</div>` : vazio('Nenhuma conta cadastrada.', '<a class="btn sm" href="#/contas">Adicionar conta</a>')}`;
}
function blocoEtapas(it) {
  const rows = ETAPAS.map(f => ({ f, a: it.filter(l => l.etapa === f) })); const mx = Math.max(1, ...rows.map(r => sum(r.a)));
  return `<h2>A receber por etapa</h2><div class="list">${rows.map(r => `<div class="brow"><div class="h"><span>${esc(r.f)} <small style="color:var(--muted)">· ${r.a.length}</small></span><b>${K(sum(r.a))}</b></div><div class="bar">${S.perfis.map(p => { const v = sum(r.a.filter(l => l.perfil === p.id)); return v ? `<i style="width:${(v / mx * 100).toFixed(2)}%;background:${esc(p.cor)}"></i>` : ''; }).join('')}</div></div>`).join('')}</div>`;
}

/* ---------- Extrato ---------- */
function vExtrato() {
  const t = hoje(); const q = xt.q.toLowerCase();
  const hit = l => !q || [l.desc, l.ref, l.obs, (cat(l.cat) || {}).nome, (conta(l.conta) || {}).nome, brl(l.valor)].join(' ').toLowerCase().includes(q);
  let L = S.lanc.filter(l => lancVis(l) && hit(l));
  const mesL = S.lanc.filter(l => lancVis(l) && dataEf(l).slice(0, 7) === xt.mes);
  const ent_ = sum(mesL.filter(l => l.tipo === 'r' && inE(l.perfil))), sai = sum(mesL.filter(l => l.tipo === 'd' && inE(l.perfil)));
  if (xt.modo === 'pend') L = L.filter(l => !l.pago).sort((a, b) => a.data.localeCompare(b.data));
  else L = L.filter(l => dataEf(l).slice(0, 7) === xt.mes && (xt.modo === 'tudo' || l.pago)).sort((a, b) => dataEf(b).localeCompare(dataEf(a)) || (b.criado || 0) - (a.criado || 0));
  const grupos = []; L.forEach(l => { const d = xt.modo === 'pend' ? (l.data < t ? 'Atrasados' : dia(l.data)) : dia(dataEf(l)); const g = grupos[grupos.length - 1]; if (g && g.d === d) g.a.push(l); else grupos.push({ d, a: [l] }); });
  const seg = [['tudo', 'Tudo'], ['pend', 'Pendentes'], ['pagos', 'Pagos']].map(([k, n]) => `<button type="button" data-act="xtmodo" data-id="${k}" aria-pressed="${xt.modo === k}">${n}</button>`).join('');
  return `<h1>Extrato</h1>${chipsEnt()}<div class="seg" role="group" aria-label="Filtro">${seg}</div>
  ${xt.modo !== 'pend' ? `<div style="display:flex;justify-content:space-between;align-items:center;margin:12px 0 4px"><button class="icon-btn" type="button" data-act="mes" data-id="-1" aria-label="Mês anterior">${SVG.back}</button><b style="color:var(--ink);text-transform:capitalize">${nomeMes(xt.mes)}</b><button class="icon-btn" type="button" data-act="mes" data-id="1" aria-label="Próximo mês" style="transform:scaleX(-1)">${SVG.back}</button></div>
  <div class="card stats" style="border-top:1px solid var(--rule);margin-bottom:12px"><div><b class="pos">${K(ent_)}</b><span>entradas</span></div><div><b>${K(sai)}</b><span>saídas</span></div><div><b class="${ent_ - sai < 0 ? 'late' : ''}">${K(ent_ - sai)}</b><span>resultado</span></div></div>` : '<div style="height:12px"></div>'}
  <input class="search" type="search" id="busca" placeholder="Buscar descrição, categoria, valor…" value="${esc(xt.q)}" aria-label="Buscar">
  ${grupos.length ? grupos.map(g => `<div class="daysep"><span>${esc(g.d)}</span><span class="money">${esc(brl(sum(g.a.filter(l => l.tipo === 'r')) - sum(g.a.filter(l => l.tipo === 'd'))))}</span></div><ul class="list">${g.a.map(rowL).join('')}</ul>`).join('') : vazio(xt.modo === 'pend' ? 'Nenhuma conta pendente.' : 'Nenhum lançamento neste mês.', '<button class="btn sm" type="button" data-act="novo">+ Lançamento</button>')}`;
}

/* ---------- Relatórios ---------- */
function vRelatorios() {
  const abas = [['fluxo', 'Fluxo'], ['cat', 'Categorias'], ['orc', 'Orçamento']];
  if (S.perfis.some(p => p.tipo === 'pj')) abas.push(['emp', 'Empresas']);
  if (!abas.some(a => a[0] === rp.aba)) rp.aba = 'fluxo';
  const seg = abas.map(([k, n]) => `<button type="button" data-act="rpaba" data-id="${k}" aria-pressed="${rp.aba === k}">${n}</button>`).join('');
  const corpo = rp.aba === 'fluxo' ? rFluxo() : rp.aba === 'cat' ? rCat() : rp.aba === 'orc' ? rOrc() : rEmp();
  return `<h1>Relatórios</h1>${chipsEnt()}<div class="seg" role="group" aria-label="Relatório">${seg}</div>${corpo}`;
}
function mesNav() { return `<div style="display:flex;justify-content:space-between;align-items:center;margin:12px 0 4px"><button class="icon-btn" type="button" data-act="rpmes" data-id="-1" aria-label="Mês anterior">${SVG.back}</button><b style="color:var(--ink);text-transform:capitalize">${nomeMes(rp.mes)}</b><button class="icon-btn" type="button" data-act="rpmes" data-id="1" aria-label="Próximo mês" style="transform:scaleX(-1)">${SVG.back}</button></div>`; }
function rFluxo() {
  const e = ent(), f = fluxo(e, rp.cons), t = hoje();
  const pts = []; for (let i = 0; i <= 90; i += 7) pts.push(i); if (pts[pts.length - 1] !== 90) pts.push(90);
  const vals = f.daily; const hi = Math.max(0, ...vals), lo = Math.min(0, ...vals); const span = (hi - lo) || 1;
  const W = 340, H = 180, X = i => 8 + i / 90 * (W - 16), Y = v => 12 + (hi - v) / span * (H - 30);
  const line = pts.map((i, k) => (k ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(vals[i]).toFixed(1)).join(' ');
  const area = line + ` L${X(90).toFixed(1)} ${Y(lo).toFixed(1)} L${X(0).toFixed(1)} ${Y(lo).toFixed(1)} Z`;
  const cor = e === 'all' ? '#3b82f6' : (perfil(e) || {}).cor || '#3b82f6';
  const nome = e === 'all' ? 'todos os titulares' : perfil(e).nome;
  const rows = pts.slice(1).map((i, k) => { const prev = vals[pts[k]]; const v = vals[i]; return `<div class="kv"><span>${i === 90 ? dbr(addD(t, 90)) : 'semana de ' + dbr(addD(t, i - 6))}</span><span class="money" style="color:var(--muted)">${v - prev >= 0 ? '+' : '−'} ${esc(brl(Math.abs(v - prev)))}</span><b class="money ${v < 0 ? 'late' : ''}">${esc(brl(v))}</b></div>`; }).join('');
  return `<div class="seg" role="group" aria-label="Cenário" style="margin-top:10px"><button type="button" data-act="cons" data-id="0" aria-pressed="${!rp.cons}">Esperado</button><button type="button" data-act="cons" data-id="1" aria-pressed="${rp.cons}">Conservador</button></div>
  <h2>${f.min < 0 ? `Saldo negativo em ${dbr(f.minData)}` : 'Caixa positivo nos próximos 90 dias'}</h2>
  <div class="card"><svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Saldo previsto de ${esc(nome)}: hoje ${esc(brl(f.start))}, menor ${esc(brl(f.min))} em ${dbr(f.minData)}, em 90 dias ${esc(brl(vals[90]))}">
  <line x1="8" x2="${W - 8}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" stroke="currentColor" opacity=".35" stroke-dasharray="3 4"/>
  <path d="${area}" fill="${esc(cor)}" opacity=".14"/><path d="${line}" fill="none" stroke="${esc(cor)}" stroke-width="2.5" stroke-linejoin="round"/>
  <circle cx="${X(f.mi).toFixed(1)}" cy="${Y(f.min).toFixed(1)}" r="5" fill="${f.min < 0 ? 'var(--red)' : esc(cor)}" stroke="var(--surface)" stroke-width="2"/>
  <text x="8" y="${H - 2}" font-size="11" fill="currentColor" opacity=".7">hoje</text><text x="${W - 8}" y="${H - 2}" font-size="11" fill="currentColor" opacity=".7" text-anchor="end">${dbr(addD(t, 90))}</text></svg>
  <p class="note">Menor saldo: ${M(f.min, f.min < 0 ? 'late' : '')} em ${dbr(f.minData)}. ${rp.cons ? 'Conservador: recebimentos atrasados não entram.' : 'Esperado: tudo entra na data lançada; atrasados contam hoje.'}</p></div>
  <h2>Semana a semana</h2><div class="card">${rows}</div>`;
}
function rCat() {
  const L = S.lanc.filter(l => l.pago && l.tipo !== 't' && inE(l.perfil) && dataEf(l).slice(0, 7) === rp.mes);
  const bloco = (tipo, titulo) => {
    const a = L.filter(l => l.tipo === tipo); const tot = sum(a);
    const by = {}; a.forEach(l => { by[l.cat || '-'] = (by[l.cat || '-'] || 0) + l.valor; });
    const rows = Object.entries(by).sort((x, y) => y[1] - x[1]); const mx = Math.max(1, ...rows.map(r => r[1]));
    return `<h2>${titulo} <small class="money">${esc(brl(tot))}</small></h2>${rows.length ? `<div class="list">${rows.map(([k, v]) => { const c = cat(k) || { nome: 'Sem categoria', cor: '#64748b' }; return `<div class="brow"><div class="h"><span><span class="dot" style="background:${esc(c.cor)};margin-right:6px"></span>${esc(c.nome)}</span><b class="money">${esc(brl(v))} <small style="color:var(--muted);font-weight:500">${Math.round(v / tot * 100)}%</small></b></div><div class="bar"><i style="width:${(v / mx * 100).toFixed(1)}%;background:${esc(c.cor)}"></i></div></div>`; }).join('')}</div>` : vazio('Nada pago neste mês.')}`;
  };
  return mesNav() + bloco('d', 'Despesas') + bloco('r', 'Receitas');
}
function rOrc() {
  const cs = S.categorias.filter(c => c.tipo === 'd' && Number(c.orcamento) > 0);
  const L = S.lanc.filter(l => l.tipo === 'd' && inE(l.perfil) && dataEf(l).slice(0, 7) === rp.mes);
  const tot = sum(cs, c => c.orcamento), gasto = sum(cs, c => sum(L.filter(l => l.cat === c.id)));
  return mesNav() + `<div class="hero" style="margin-top:6px"><div class="label">Gasto planejado no mês</div><div class="big">${M(gasto)} <small style="font-size:15px;color:var(--muted);font-weight:500">de ${esc(brl(tot))}</small></div><div class="bar"><i style="width:${Math.min(100, gasto / (tot || 1) * 100).toFixed(1)}%;background:${gasto > tot ? 'var(--red)' : 'var(--blue)'}"></i></div></div>
  <h2>Por categoria <a href="#" data-act="editOrc">definir limites</a></h2>
  ${cs.length ? `<div class="list">${cs.map(c => { const g = sum(L.filter(l => l.cat === c.id)), p = g / c.orcamento; return `<div class="brow"><div class="h"><span><span class="dot" style="background:${esc(c.cor)};margin-right:6px"></span>${esc(c.nome)}</span><b class="money ${p > 1 ? 'late' : ''}">${esc(brl(g))}</b></div><div class="bar"><i style="width:${Math.min(100, p * 100).toFixed(1)}%;background:${p > 1 ? 'var(--red)' : p > .85 ? '#e8b04b' : esc(c.cor)}"></i></div><div class="f">${p > 1 ? `Passou ${esc(brl(g - c.orcamento))} do limite de ${esc(brl(c.orcamento))}` : `Restam ${esc(brl(c.orcamento - g))} de ${esc(brl(c.orcamento))}`}</div></div>`; }).join('')}</div>` : vazio('Defina um limite mensal para as categorias que quer acompanhar.', '<button class="btn sm" type="button" data-act="editOrc">Definir limites</button>')}`;
}
function rEmp() {
  const m = rp.mes; const pagoMes = l => l.pago && dataEf(l).slice(0, 7) === m;
  const pjs = S.perfis.filter(p => p.tipo === 'pj' && (ent() === 'all' || ent() === p.id || (perfil(ent()) || {}).tipo === 'pf'));
  const cards = pjs.map(p => {
    const rec = sum(S.lanc.filter(l => l.tipo === 'r' && l.perfil === p.id && pagoMes(l)));
    const dsp = S.lanc.filter(l => l.tipo === 'd' && l.perfil === p.id && pagoMes(l));
    const imp = sum(dsp.filter(l => (cat(l.cat) || {}).imposto)), out = sum(dsp) - imp;
    const pro = sum(S.lanc.filter(l => l.tipo === 't' && l.natureza === 'prolabore' && contaP(l.conta) === p.id && pagoMes(l)));
    const dist = sum(S.lanc.filter(l => ((l.tipo === 't' && l.natureza === 'distribuicao') || (l.tipo === 'd' && l.trat === 'distribuicao')) && contaP(l.conta) === p.id && pagoMes(l)));
    const res = rec - out - imp - pro;
    return `<div class="card acct" style="--c:${esc(p.cor)};margin-bottom:10px"><small>${esc(p.nome)}</small><div class="kv"><span>Receitas</span><b class="money">${esc(brl(rec))}</b></div><div class="kv"><span>Despesas</span><b class="money">− ${esc(brl(out))}</b></div><div class="kv"><span>Impostos</span><b class="money">− ${esc(brl(imp))}</b></div><div class="kv"><span>Pró-labore</span><b class="money">− ${esc(brl(pro))}</b></div><div class="kv total"><span>Resultado</span><b class="money ${res < 0 ? 'late' : ''}">${esc(brl(res))}</b></div><div class="kv"><span>Lucros já distribuídos</span><b class="money">${esc(brl(dist))}</b></div><div class="kv total"><span>Livre para distribuir</span><b class="money ${res - dist < 0 ? 'late' : ''}">${esc(brl(res - dist))}</b></div></div>`;
  }).join('');
  const pfs = S.perfis.filter(p => p.tipo === 'pf').map(p => p.id);
  const retir = sum(S.lanc.filter(l => pagoMes(l) && ((l.tipo === 't' && ['prolabore', 'distribuicao'].includes(l.natureza) && pfs.includes(contaP(l.destino))) || (l.tipo === 'd' && l.trat === 'distribuicao'))));
  const vida = sum(S.lanc.filter(l => pagoMes(l) && l.tipo === 'd' && pfs.includes(l.perfil)));
  const mix = S.lanc.filter(mistura);
  return mesNav() + `<h2>Resultado por empresa <small>regime de caixa</small></h2>${cards || vazio('Nenhuma empresa cadastrada.')}
  <h2>Pessoal × empresas</h2><div class="card"><div class="kv"><span>Retiradas (pró-labore e lucros)</span><b class="money">${esc(brl(retir))}</b></div><div class="kv"><span>Custo de vida pessoal</span><b class="money">${esc(brl(vida))}</b></div><div class="kv total"><span>${retir - vida >= 0 ? 'Sobrou' : 'Faltou'}</span><b class="money ${retir - vida < 0 ? 'late' : 'pos'}">${esc(brl(Math.abs(retir - vida)))}</b></div></div>
  <h2>Mistura patrimonial <small>${mix.length ? mix.length + ' a revisar' : 'nada a revisar'}</small></h2>
  ${mix.length ? mix.map(l => { const pc = perfil(contaP(l.conta)) || {}, pl = perfil(l.perfil) || {}; const op = pl.tipo === 'pf' ? 'Tratar como distribuição de lucros' : 'Tratar como aporte do sócio'; return `<div class="card" style="margin-bottom:10px;display:flex;flex-direction:column;gap:8px"><div style="display:flex;justify-content:space-between;gap:10px"><b style="color:var(--ink)">${esc(l.desc || (cat(l.cat) || {}).nome)}</b><b class="money">${esc(brl(l.valor))}</b></div><span class="note" style="margin:0">${dbr(dataEf(l))} · gasto de ${esc(pl.nome)} pago pela conta ${esc((conta(l.conta) || {}).nome)} (${esc(pc.nome)})</span><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm" type="button" data-act="trat" data-id="${esc(l.id)}">${op}</button><button class="btn sm ghost" type="button" data-act="mixdono" data-id="${esc(l.id)}">É de ${esc(pc.nome)}</button></div></div>`; }).join('') : `<div class="alert ok">${SVG.ok}<span>Nenhum gasto pessoal pago por conta de empresa (nem o contrário).</span></div>`}
  <p class="note">Pró-labore tem INSS de 11% retido. Lucro distribuído é isento de IR quando há lucro apurado; acima de R$ 50 mil por mês da mesma empresa há retenção de 10% (Lei 15.270/2025). Confirme com seu contador.</p>`;
}

/* ---------- Mais e subtelas ---------- */
function vMais() {
  const imp = S.importados.filter(i => i.status === 'novo').length;
  const tema = S.cfg.tema || 'auto';
  return `<h1>Mais</h1>
  <h2>Cadastros</h2><ul class="menu"><li><a href="#/contas">Contas e cartões <small>${ativas().length}</small></a></li><li><a href="#/titulares">Titulares <small>${S.perfis.length}</small></a></li><li><a href="#/categorias">Categorias <small>${S.categorias.length}</small></a></li></ul>
  <h2>Bancos</h2><ul class="menu"><li><a href="#/importar">Importar extrato (OFX) <small>›</small></a></li><li><a href="#/revisar">Revisar importados <small>${imp || ''}</small></a></li><li><a href="#/openfinance">Open Finance <small>${(S.cfg.ofItems || []).length ? (S.cfg.ofItems.length + ' conectado(s)') : 'configurar'}</small></a></li></ul>
  <h2>Seus dados</h2><ul class="menu"><li><button type="button" data-act="backup">Fazer backup (arquivo) <small>${S.cfg.ultimoBackup ? 'último ' + dbr(S.cfg.ultimoBackup) : 'nunca'}</small></button></li><li><button type="button" data-act="restaurar">Restaurar backup</button></li><li><button type="button" data-act="csv">Exportar lançamentos (CSV)</button></li></ul>
  <h2>Aparência</h2><div class="seg" role="group" aria-label="Tema">${[['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']].map(([k, n]) => `<button type="button" data-act="tema" data-id="${k}" aria-pressed="${tema === k}">${n}</button>`).join('')}</div>
  <h2>Sobre</h2><div class="card"><p style="margin:0 0 6px;color:var(--ink)"><b>Controle Finanças</b> · versão ${VERSION}</p><p class="note" style="margin:0">Seus dados ficam só neste aparelho. O app nunca faz pagamentos nem Pix: ele apenas lê extratos. Faça backup com frequência. <a href="privacidade.html">Política de privacidade</a>.</p></div>
  <div style="margin-top:22px"><button class="btn danger block" type="button" data-act="apagar">Apagar todos os dados</button></div>`;
}
function voltar(h, titulo) { return `<a href="${h}" style="display:inline-flex;align-items:center;gap:4px;min-height:40px;text-decoration:none;font-size:14px">${SVG.back}${titulo}</a>`; }
function vContas() {
  const by = S.perfis.map(p => ({ p, cs: S.contas.filter(c => c.perfil === p.id) }));
  return voltar('#/mais', 'Mais') + `<h1>Contas e cartões</h1><p class="sub">O saldo é calculado pelos lançamentos pagos. Toque numa conta para ajustar o saldo.</p>
  ${by.map(({ p, cs }) => `<h2><span><span class="dot" style="background:${esc(p.cor)};margin-right:8px"></span>${esc(p.nome)}</span></h2>${cs.length ? `<ul class="list">${cs.map(c => { const s = saldoConta(c); return `<li><button class="row" type="button" data-act="editConta" data-id="${esc(c.id)}"><span class="ico" style="background:${esc(p.cor)}">${esc(c.nome.slice(0, 2))}</span><span><span class="t" style="display:block">${esc(c.nome)}${c.ativa === false ? ' (arquivada)' : ''}</span><span class="s" style="display:block">${esc(TIPOS_CONTA[c.tipo] || '')}</span></span><span class="v">${c.tipo === 'cartao' ? M(-s) + '<small>fatura</small>' : M(s)}</span></button></li>`; }).join('')}</ul>` : vazio('Sem contas.')}`).join('')}
  <div style="margin-top:16px"><button class="btn block" type="button" data-act="editConta">+ Nova conta ou cartão</button></div>`;
}
function vTitulares() {
  return voltar('#/mais', 'Mais') + `<h1>Titulares</h1><p class="sub">Quem é dono de cada dinheiro: você (pessoa física) e cada empresa.</p><ul class="list">${S.perfis.map(p => `<li><button class="row" type="button" data-act="editPerfil" data-id="${esc(p.id)}"><span class="ico" style="background:${esc(p.cor)}">${esc(p.nome.slice(0, 2))}</span><span><span class="t" style="display:block">${esc(p.nome)}</span><span class="s" style="display:block">${p.tipo === 'pf' ? 'Pessoa física' : 'Empresa'}</span></span><span class="v"></span></button></li>`).join('')}</ul><div style="margin-top:16px"><button class="btn block" type="button" data-act="editPerfil">+ Novo titular</button></div>`;
}
function vCategorias() {
  const g = (tipo, t) => `<h2>${t}</h2><ul class="list">${S.categorias.filter(c => c.tipo === tipo).sort((a, b) => a.escopo.localeCompare(b.escopo) || a.nome.localeCompare(b.nome)).map(c => `<li><button class="row" type="button" data-act="editCat" data-id="${esc(c.id)}"><span class="ico" style="background:${esc(c.cor)}">${esc(c.nome.slice(0, 2))}</span><span><span class="t" style="display:block">${esc(c.nome)}</span><span class="s" style="display:block">${c.escopo === 'pf' ? 'Pessoal' : c.escopo === 'pj' ? 'Empresa' : 'Pessoal e empresa'}${c.imposto ? ' · imposto' : ''}</span></span><span class="v">${c.orcamento ? `<small>limite ${esc(brl(c.orcamento))}</small>` : ''}</span></button></li>`).join('')}</ul>`;
  return voltar('#/mais', 'Mais') + `<h1>Categorias</h1>${g('d', 'Despesas')}${g('r', 'Receitas')}<div style="margin-top:16px"><button class="btn block" type="button" data-act="editCat">+ Nova categoria</button></div>`;
}
function vImportar() {
  return voltar('#/mais', 'Mais') + `<h1>Importar extrato</h1><p class="sub">No app ou no site do seu banco, exporte o extrato no formato <b>OFX</b> (às vezes chamado de "Money" ou "Quicken"). Depois escolha o arquivo aqui.</p>
  <div class="card" style="display:flex;flex-direction:column;gap:10px"><button class="btn block" type="button" data-act="escolherOfx">Escolher arquivo OFX</button><p class="note" style="margin:0">O app compara cada movimento com o que já está lançado: se achar o mesmo valor, sugere a baixa; se não, propõe criar o lançamento. Movimentos repetidos são ignorados.</p></div>`;
}
function vRevisar() {
  const L = S.importados.filter(i => i.status === 'novo' && inE(contaP(i.conta))).sort((a, b) => b.data.localeCompare(a.data));
  const dif = Object.entries(S.cfg.saldoBanco || {}).map(([cid, b]) => { const c = conta(cid); if (!c) return ''; const s = saldoConta(c); return Math.abs(s - b.saldo) > 0.009 ? `<div class="alert warn">${SVG.info}<span class="grow">${esc(c.nome)}: o banco informa ${M(b.saldo)} em ${dbr(b.data)}; o app calcula ${M(s)}.</span><button type="button" data-act="ajSaldo" data-id="${esc(cid)}">Igualar</button></div>` : ''; }).join('');
  return voltar('#/mais', 'Mais') + `<h1>${L.length ? `${L.length} ${L.length > 1 ? 'movimentos para revisar' : 'movimento para revisar'}` : 'Nada para revisar'}</h1><p class="sub">Confirme as correspondências sugeridas ou crie os lançamentos que faltam.</p>${chipsEnt()}
  ${L.length ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px"><button class="btn sm" type="button" data-act="impTodosOk">Confirmar todas as sugestões</button><button class="btn sm ghost" type="button" data-act="impTodosNovos">Criar os sem correspondência</button></div>` : ''}
  ${dif}
  ${L.length ? L.map(i => { const s = i.sugestao && S.lanc.find(l => l.id === i.sugestao && !l.pago); const c = conta(i.conta) || {}; return `<div class="card" style="margin-bottom:10px;display:flex;flex-direction:column;gap:8px;border-top:3px solid ${esc((perfil(c.perfil) || {}).cor || 'var(--rule)')}"><div style="display:flex;justify-content:space-between;gap:10px"><span class="note" style="margin:0">${dbr(i.data)} · ${esc(c.nome || '')}</span><b class="money ${i.valor > 0 ? 'pos' : ''}">${i.valor > 0 ? '+ ' : '− '}${esc(brl(Math.abs(i.valor)))}</b></div><span style="font-family:ui-monospace,Consolas,monospace;font-size:13px;color:var(--ink);overflow-wrap:anywhere">${esc(i.desc)}</span>${s ? `<div class="alert ok" style="margin:0">${SVG.ok}<span class="grow">Corresponde a <b>${esc(s.desc)}</b>, previsto para ${dbr(s.data)}.</span></div>` : ''}<div style="display:flex;gap:8px;flex-wrap:wrap">${s ? `<button class="btn sm" type="button" data-act="impOk" data-id="${esc(i.id)}">Dar baixa</button>` : ''}<button class="btn sm ${s ? 'ghost' : ''}" type="button" data-act="impNovo" data-id="${esc(i.id)}">Criar lançamento</button><button class="btn sm ghost" type="button" data-act="impIgn" data-id="${esc(i.id)}">Ignorar</button></div></div>`; }).join('') : vazio('Importe um extrato OFX ou sincronize o Open Finance.', '<a class="btn sm" href="#/importar">Importar OFX</a>')}`;
}
function vOpenFinance() {
  const items = S.cfg.ofItems || []; const ok = S.cfg.ofUrl && S.cfg.ofKey;
  return voltar('#/mais', 'Mais') + `<h1>Open Finance</h1><p class="sub">Conecte seus bancos para trazer extratos automaticamente. A conexão usa um servidor seu que só repassa os dados para o app; nada fica guardado nele.</p>
  <div class="card"><div class="fields" style="margin:0"><label class="field">Endereço do servidor de conexão<input id="ofUrl" type="url" inputmode="url" placeholder="https://seu-servidor.workers.dev" value="${esc(S.cfg.ofUrl || '')}"></label><label class="field">Chave do app<input id="ofKey" type="password" autocomplete="off" placeholder="definida no servidor" value="${esc(S.cfg.ofKey || '')}"></label><button class="btn ghost" type="button" data-act="ofSalvar">Salvar configuração</button></div></div>
  <h2>Bancos conectados</h2>
  ${items.length ? `<ul class="menu">${items.map(it => `<li><button type="button" data-act="ofMap" data-id="${esc(it.id)}">${esc(it.nome)} <small>${it.sync ? 'sincronizado ' + dbr(it.sync) : 'ligar às contas'}</small></button></li>`).join('')}</ul>` : vazio(ok ? 'Nenhum banco conectado ainda.' : 'Configure o servidor acima para conectar.')}
  <div style="display:flex;flex-direction:column;gap:10px;margin-top:14px"><button class="btn block" type="button" data-act="ofConectar" ${ok ? '' : 'disabled'}>Conectar um banco</button>${items.length ? '<button class="btn ghost block" type="button" data-act="ofSync">Sincronizar agora</button>' : ''}</div>
  <p class="note">Sem servidor? Use a importação de OFX, que funciona com qualquer banco e não tem custo.</p>`;
}

/* ---------- boas-vindas ---------- */
function vOnb() {
  if (ob.step === 1) return `<div class="onb"><div class="step">Passo 1 de 3</div><h1>De quem é o dinheiro que você controla?</h1><p class="sub">Separe você e cada empresa. Assim o app mostra o resultado de cada um e avisa quando um paga a conta do outro.</p>
  <div class="fields" id="obPerfis">${ob.perfis.map((p, i) => `<div class="inline"><label class="field">${i === 0 ? 'Você (pessoa física)' : 'Empresa ' + i}<input data-ob="${i}" value="${esc(p.nome)}" placeholder="${i === 0 ? 'Pessoal' : 'Nome da empresa'}" autocomplete="off"></label>${i ? `<button class="icon-btn" type="button" data-act="obRem" data-id="${i}" aria-label="Remover empresa" style="align-self:flex-end;flex:none;width:48px">✕</button>` : ''}</div>`).join('')}</div>
  <button class="btn ghost block" type="button" data-act="obAddPJ" style="margin-top:12px">+ Adicionar empresa</button>
  <div class="actions"><button class="btn" type="button" data-act="obNext">Continuar</button></div>
  <p class="note" style="text-align:center"><button type="button" data-act="demo" style="background:none;border:0;color:var(--sky);text-decoration:underline;cursor:pointer;min-height:44px">Explorar com dados de exemplo</button></p></div>`;
  if (ob.step === 2) {
    const ps = ob.perfis;
    if (!ob.contas.length) ob.contas = ps.map((p, i) => ({ nome: '', perfil: i, tipo: 'corrente', saldo: '' }));
    return `<div class="onb"><div class="step">Passo 2 de 3</div><h1>Quais contas e cartões você usa?</h1><p class="sub">Informe o saldo de hoje. Para cartão, informe a fatura em aberto.</p>
    ${ob.contas.map((c, i) => `<div class="card" style="margin-bottom:10px"><div class="fields" style="margin:0"><label class="field">Banco ou nome da conta<input data-oc="${i}" data-k="nome" value="${esc(c.nome)}" placeholder="Ex.: Nubank, Itaú, Caixa"></label><div class="inline"><label class="field">Titular<select data-oc="${i}" data-k="perfil">${ps.map((p, k) => `<option value="${k}" ${k === Number(c.perfil) ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}</select></label><label class="field">Tipo<select data-oc="${i}" data-k="tipo">${Object.entries(TIPOS_CONTA).map(([k, n]) => `<option value="${k}" ${k === c.tipo ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div><label class="field">${c.tipo === 'cartao' ? 'Fatura em aberto (R$)' : 'Saldo hoje (R$)'}<input data-oc="${i}" data-k="saldo" inputmode="decimal" value="${esc(c.saldo)}" placeholder="0,00"></label></div></div>`).join('')}
    <button class="btn ghost block" type="button" data-act="obAddConta">+ Outra conta ou cartão</button>
    <div class="actions"><button class="btn ghost" type="button" data-act="obBack">Voltar</button><button class="btn" type="button" data-act="obFim">Concluir</button></div></div>`;
  }
  return '';
}

/* ---------- render ---------- */
const VIEWS = { inicio: vInicio, extrato: vExtrato, relatorios: vRelatorios, mais: vMais, contas: vContas, titulares: vTitulares, categorias: vCategorias, importar: vImportar, revisar: vRevisar, openfinance: vOpenFinance };
function render() {
  const onb = !S.perfis.length;
  document.body.classList.toggle('onb', onb);
  $('.tabbar').hidden = onb;
  route = (location.hash.replace(/^#\/?/, '') || 'inicio').split('?')[0];
  if (!VIEWS[route]) route = 'inicio';
  view.innerHTML = onb ? vOnb() : VIEWS[route]();
  const tabRoute = ['contas', 'titulares', 'categorias', 'importar', 'revisar', 'openfinance'].includes(route) ? 'mais' : route;
  document.querySelectorAll('.tabbar a').forEach(a => a.setAttribute('aria-current', a.dataset.r === tabRoute ? 'page' : 'false'));
  document.body.classList.toggle('hide', !!S.cfg.ocultar);
  $('#eye').innerHTML = S.cfg.ocultar ? SVG.eyeOff : SVG.eye;
  $('#eye').setAttribute('aria-pressed', String(!!S.cfg.ocultar));
  $('#eye').setAttribute('aria-label', S.cfg.ocultar ? 'Mostrar valores' : 'Ocultar valores');
  const b = $('#busca'); if (b) b.oninput = e => { xt.q = e.target.value; const pos = e.target.selectionStart; render(); const nb = $('#busca'); nb.focus(); nb.setSelectionRange(pos, pos); };
  view.querySelectorAll('[data-ob]').forEach(inp => inp.oninput = e => { ob.perfis[Number(e.target.dataset.ob)].nome = e.target.value; });
  view.querySelectorAll('[data-oc]').forEach(inp => inp.oninput = inp.onchange = e => { const c = ob.contas[Number(e.target.dataset.oc)]; c[e.target.dataset.k] = e.target.value; if (e.type === 'change' && e.target.dataset.k === 'tipo') render(); });
}
window.addEventListener('hashchange', () => { closeSheet(true); render(); window.scrollTo(0, 0); });

/* ---------- formulário de lançamento ---------- */
function openLanc(l, opts = {}) {
  const novo = !l; const t = hoje();
  const pre = opts.pre || {};
  const tipoIni = pre.tipo || (l && l.tipo) || 'd';
  const contaIni = (l && l.conta) || pre.conta || S.cfg.ultConta || (ativas()[0] || {}).id;
  const f = l ? { ...l, valorTxt: fmtCent(l.valor) } : { tipo: tipoIni, valor: pre.valor || 0, valorTxt: fmtCent(pre.valor || 0), desc: pre.desc || '', cat: '', conta: contaIni, destino: '', natureza: 'transf', data: pre.data || t, pago: pre.pago ?? true, perfil: contaP(contaIni), perfilManual: false, ref: '', etapa: '', rec: '', parcelas: 2, obs: '', trat: '' };
  let confirmDel = false, primeira = true;
  const descs = [...new Set(S.lanc.slice(-400).map(x => x.desc).filter(Boolean))].slice(-150);
  const draw = () => {
    const uso = catUso();
    const cats = S.categorias.filter(c => c.tipo === (f.tipo === 'r' ? 'r' : 'd'));
    const top = [...cats].sort((a, b) => (uso[b.id] || 0) - (uso[a.id] || 0)).slice(0, 6);
    if (f.cat && !top.some(c => c.id === f.cat) && cat(f.cat)) top.push(cat(f.cat));
    const optConta = sel => ativas().map(c => `<option value="${esc(c.id)}" ${c.id === sel ? 'selected' : ''}>${esc(c.nome)} · ${esc((perfil(c.perfil) || {}).nome || '')}</option>`).join('');
    if (!f.perfilManual && f.tipo !== 't') f.perfil = perfilSugerido(f.cat, f.conta);
    const mix = f.tipo !== 't' && f.perfil && contaP(f.conta) && f.perfil !== contaP(f.conta);
    const pl = perfil(f.perfil) || {}, pc = perfil(contaP(f.conta)) || {};
    const ehOntem = f.data === addD(t, -1), ehHoje = f.data === t;
    const lbl = { d: ['Pago com', 'Já foi pago'], r: ['Recebido em', 'Já recebi'], t: ['De', 'Já transferi'] }[f.tipo];
    openSheet(`<h3>${novo ? 'Novo lançamento' : 'Editar lançamento'}<button class="icon-btn" type="button" data-x aria-label="Fechar">✕</button></h3>
    <div class="seg" role="group" aria-label="Tipo">${[['d', 'Despesa'], ['r', 'Receita'], ['t', 'Transferência']].map(([k, n]) => `<button type="button" data-tipo="${k}" aria-pressed="${f.tipo === k}">${n}</button>`).join('')}</div>
    <label class="amount"><span>R$</span><input id="fValor" inputmode="numeric" autocomplete="off" placeholder="0,00" value="${esc(f.valorTxt)}" aria-label="Valor" ${novo && !pre.valor && primeira ? 'autofocus' : ''}></label>
    ${f.rec === 'parcelado' && novo ? '<p class="note" style="text-align:center;margin:0">valor de cada parcela</p>' : ''}
    <div class="fields">
    <label class="field">Descrição<input id="fDesc" list="dlDesc" value="${esc(f.desc)}" placeholder="${f.tipo === 'r' ? 'Ex.: Cliente, NF 412' : f.tipo === 't' ? 'Ex.: Pró-labore de dezembro' : 'Ex.: Mercado, aluguel'}" autocomplete="off"><datalist id="dlDesc">${descs.map(d => `<option value="${esc(d)}">`).join('')}</datalist></label>
    ${f.tipo !== 't' ? `<div class="field">Categoria<div class="pills">${top.map(c => `<button type="button" class="pill" data-cat="${esc(c.id)}" aria-pressed="${f.cat === c.id}"><span class="dot" style="background:${esc(c.cor)}"></span>${esc(c.nome)}</button>`).join('')}</div><select id="fCat" aria-label="Todas as categorias"><option value="">Outra categoria…</option>${['pf', 'pj', 'ambos'].map(sc => { const g = cats.filter(c => c.escopo === sc); return g.length ? `<optgroup label="${sc === 'pf' ? 'Pessoal' : sc === 'pj' ? 'Empresa' : 'Ambos'}">${g.map(c => `<option value="${esc(c.id)}" ${c.id === f.cat ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}</optgroup>` : ''; }).join('')}</select></div>`
      : `<div class="field">Natureza<div class="pills">${Object.entries(NATUREZAS).map(([k, n]) => `<button type="button" class="pill" data-nat="${k}" aria-pressed="${f.natureza === k}">${n}</button>`).join('')}</div></div>`}
    <div class="inline"><label class="field">${lbl[0]}<select id="fConta">${optConta(f.conta)}</select></label>${f.tipo === 't' ? `<label class="field">Para<select id="fDest"><option value="">Escolha…</option>${optConta(f.destino)}</select></label>` : ''}</div>
    ${mix ? `<div class="alert warn" style="margin:0;flex-direction:column">${pl.tipo === 'pf' ? `<span>Gasto pessoal pago pela conta de <b>${esc(pc.nome)}</b>. Isso mistura pessoal e empresa.</span>` : `<span>Gasto de <b>${esc(pl.nome)}</b> pago pela conta de <b>${esc(pc.nome)}</b>.</span>`}<span class="pills"><button type="button" class="pill" data-trat="${pl.tipo === 'pf' ? 'distribuicao' : 'aporte'}" aria-pressed="${!!f.trat}">${pl.tipo === 'pf' ? 'Tratar como distribuição de lucros' : 'Tratar como aporte do sócio'}</button><button type="button" class="pill" data-dono>É de ${esc(pc.nome)}</button></span></div>` : ''}
    <div class="field">Data<div class="pills"><button type="button" class="pill" data-dia="0" aria-pressed="${ehHoje}">Hoje</button><button type="button" class="pill" data-dia="-1" aria-pressed="${ehOntem}">Ontem</button><input id="fData" type="date" value="${esc(f.data)}" aria-label="Escolher data" style="min-height:36px;border:1px solid var(--rule);border-radius:999px;background:var(--surface);padding:0 10px;color:var(--ink)"></div></div>
    <label class="switch">${lbl[1]}<input id="fPago" type="checkbox" ${f.pago ? 'checked' : ''}></label>
    <details class="more" ${f.ref || f.etapa || f.rec || f.obs || (f.perfilManual) ? 'open' : ''}><summary>Mais detalhes</summary><div class="fields" style="margin-top:4px">
      ${f.tipo !== 't' ? `<label class="field">Este lançamento é de<select id="fPerfil">${S.perfis.map(p => `<option value="${esc(p.id)}" ${p.id === f.perfil ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}</select></label>` : ''}
      <label class="field">Referência (NF, OS, contrato)<input id="fRef" value="${esc(f.ref || '')}" autocomplete="off"></label>
      ${f.tipo === 'r' && !f.pago ? `<label class="field">Etapa (opcional)<select id="fEtapa"><option value="">—</option>${ETAPAS.map(e => `<option ${e === f.etapa ? 'selected' : ''}>${e}</option>`).join('')}</select></label>` : ''}
      <label class="field">Repetir<select id="fRec"><option value="">Não repete</option><option value="mensal" ${f.rec === 'mensal' ? 'selected' : ''}>Todo mês</option>${novo ? `<option value="parcelado" ${f.rec === 'parcelado' ? 'selected' : ''}>Parcelado</option>` : ''}</select></label>
      ${f.rec === 'parcelado' && novo ? `<label class="field">Número de parcelas<input id="fParc" type="number" min="2" max="120" inputmode="numeric" value="${esc(f.parcelas)}"></label>` : ''}
      <label class="field">Observação<textarea id="fObs" rows="2">${esc(f.obs || '')}</textarea></label>
    </div></details></div>
    <p class="note late" id="fErr" role="alert"></p>
    <div class="actions"><button class="btn" type="button" data-save>Salvar</button>${!novo && !l.pago ? `<button class="btn ghost" type="button" data-pay>${f.tipo === 'r' ? 'Recebido hoje' : 'Pago hoje'}</button>` : ''}</div>
    ${!novo ? `<div style="margin-top:10px"><button class="btn danger block" type="button" data-del>Excluir</button></div>` : ''}`, s => {
      const v = s.querySelector('#fValor');
      v.oninput = () => { f.valor = parseCent(v.value); f.valorTxt = fmtCent(f.valor); v.value = f.valorTxt; };
      const d = s.querySelector('#fDesc');
      d.oninput = () => { f.desc = d.value; };
      d.onchange = () => { const p = novo && palpite(d.value); if (p && p.tipo === f.tipo) { if (!f.cat) f.cat = p.cat || ''; if (p.conta && conta(p.conta)) f.conta = p.conta; if (!f.valor && p.valor) { f.valor = p.valor; f.valorTxt = fmtCent(p.valor); } draw(); } };
      s.querySelector('[data-x]').onclick = () => closeSheet();
      primeira = false;
      s.querySelectorAll('[data-tipo]').forEach(b => b.onclick = () => { f.tipo = b.dataset.tipo; f.cat = ''; f.perfilManual = false; draw(); });
      s.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { f.cat = b.dataset.cat; f.perfilManual = false; f.trat = ''; draw(); });
      s.querySelectorAll('[data-nat]').forEach(b => b.onclick = () => { f.natureza = b.dataset.nat; draw(); });
      const fc = s.querySelector('#fCat'); if (fc) fc.onchange = () => { f.cat = fc.value; f.perfilManual = false; f.trat = ''; draw(); };
      s.querySelector('#fConta').onchange = e => { f.conta = e.target.value; f.perfilManual = false; f.trat = ''; draw(); };
      const fd = s.querySelector('#fDest'); if (fd) fd.onchange = e => { f.destino = e.target.value; };
      s.querySelectorAll('[data-dia]').forEach(b => b.onclick = () => { f.data = addD(t, Number(b.dataset.dia)); if (f.data <= t && novo) f.pago = true; draw(); });
      s.querySelector('#fData').onchange = e => { if (e.target.value) { f.data = e.target.value; if (novo) f.pago = f.data <= t; draw(); } };
      s.querySelector('#fPago').onchange = e => { f.pago = e.target.checked; draw(); };
      const tr = s.querySelector('[data-trat]'); if (tr) tr.onclick = () => { f.trat = f.trat ? '' : tr.dataset.trat; draw(); };
      const dn = s.querySelector('[data-dono]'); if (dn) dn.onclick = () => { f.perfil = contaP(f.conta); f.perfilManual = true; f.trat = ''; const c = cat(f.cat); if (c && c.escopo !== 'ambos' && c.escopo !== (perfil(f.perfil) || {}).tipo) f.cat = ''; draw(); };
      const fp = s.querySelector('#fPerfil'); if (fp) fp.onchange = e => { f.perfil = e.target.value; f.perfilManual = true; f.trat = ''; draw(); };
      const bind = (id, k) => { const el = s.querySelector(id); if (el) el.oninput = el.onchange = e => { f[k] = e.target.value; if (k === 'rec') draw(); }; };
      bind('#fRef', 'ref'); bind('#fEtapa', 'etapa'); bind('#fRec', 'rec'); bind('#fParc', 'parcelas'); bind('#fObs', 'obs');
      s.querySelector('[data-save]').onclick = () => salvar();
      const pb = s.querySelector('[data-pay]'); if (pb) pb.onclick = async () => { const antes = await pagar(l, t); closeSheet(); render(); toast(f.tipo === 'r' ? 'Marcado como recebido' : 'Marcado como pago', async () => { await put('lanc', antes); }); };
      const db = s.querySelector('[data-del]'); if (db) db.onclick = async () => { if (!confirmDel) { confirmDel = true; db.textContent = 'Toque de novo para excluir'; return; } const antes = { ...l }; await del('lanc', l.id); closeSheet(); render(); toast('Lançamento excluído', async () => { await put('lanc', antes); }); };
    });
  };
  async function salvar() {
    const err = m => { $('#fErr').textContent = m; };
    if (!(f.valor > 0)) return err('Informe o valor.');
    if (!conta(f.conta)) return err('Escolha a conta.');
    if (f.tipo === 't' && (!conta(f.destino) || f.destino === f.conta)) return err('Escolha a conta de destino (diferente da de origem).');
    const c = cat(f.cat);
    const base = { id: (l && l.id) || uid(), tipo: f.tipo, valor: Math.round(f.valor * 100) / 100, desc: (f.desc || '').trim() || (f.tipo === 't' ? NATUREZAS[f.natureza] : (c || {}).nome || 'Lançamento'), cat: f.tipo === 't' ? '' : f.cat, conta: f.conta, destino: f.tipo === 't' ? f.destino : '', natureza: f.tipo === 't' ? f.natureza : '', data: f.data, pago: !!f.pago, pagoEm: f.pago ? ((l && l.pago && l.pagoEm) || (f.data <= t ? f.data : t)) : '', perfil: f.tipo === 't' ? contaP(f.conta) : f.perfil, ref: f.ref || '', etapa: f.tipo === 'r' && !f.pago ? (f.etapa || '') : '', rec: f.rec === 'mensal' ? 'mensal' : '', g: (l && l.g) || '', obs: f.obs || '', trat: f.tipo === 't' ? '' : (f.trat || ''), fitid: (l && l.fitid) || pre.fitid || '', origem: (l && l.origem) || pre.origem || 'manual', criado: (l && l.criado) || Date.now() };
    if (base.rec === 'mensal' && !base.g) base.g = uid();
    if (novo && f.rec === 'parcelado') {
      const n = Math.max(2, Math.min(120, Number(f.parcelas) || 2)); const g = uid(); const lista = [];
      for (let i = 0; i < n; i++) lista.push({ ...base, id: uid(), g, desc: `${base.desc} (${i + 1}/${n})`, data: addM(base.data, i), pago: i === 0 && base.pago, pagoEm: i === 0 ? base.pagoEm : '', rec: '' });
      await putMany('lanc', lista);
    } else { await put('lanc', base); await ensureRec(base); }
    if (opts.importado) { const im = S.importados.find(i => i.id === opts.importado); if (im) await put('importados', { ...im, status: 'ok', lanc: base.id }); }
    S.cfg.ultConta = f.conta; await saveCfg();
    closeSheet(); render(); toast(novo ? 'Lançamento salvo' : 'Alterações salvas');
  }
  draw();
}

/* ---------- outros formulários ---------- */
function openConta(c) {
  const novo = !c; const s0 = c ? saldoConta(c) : 0;
  const mostra = c ? (c.tipo === 'cartao' ? -s0 : s0) : 0;
  const valTxt = mostra ? (mostra < 0 ? '-' : '') + fmtCent(Math.abs(mostra)) : '';
  openSheet(`<h3>${novo ? 'Nova conta' : 'Editar conta'}<button class="icon-btn" type="button" data-x aria-label="Fechar">✕</button></h3><div class="fields">
  <label class="field">Nome<input id="cNome" value="${esc(c ? c.nome : '')}" placeholder="Ex.: Nubank, Itaú PJ" autofocus></label>
  <div class="inline"><label class="field">Titular<select id="cPerfil">${S.perfis.map(p => `<option value="${esc(p.id)}" ${c && c.perfil === p.id ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}</select></label><label class="field">Tipo<select id="cTipo">${Object.entries(TIPOS_CONTA).map(([k, n]) => `<option value="${k}" ${c && c.tipo === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
  <label class="field" id="cSaldoL">${c && c.tipo === 'cartao' ? 'Fatura em aberto hoje (R$)' : 'Saldo hoje (R$)'}<input id="cSaldo" inputmode="decimal" value="${esc(valTxt)}" placeholder="0,00"></label>
  ${!novo ? `<label class="switch">Conta ativa<input id="cAtiva" type="checkbox" ${c.ativa !== false ? 'checked' : ''}></label>` : ''}</div>
  <p class="note late" id="cErr"></p><div class="actions"><button class="btn" type="button" data-save>Salvar</button></div>`, s => {
    s.querySelector('[data-x]').onclick = () => closeSheet();
    s.querySelector('#cTipo').onchange = e => { s.querySelector('#cSaldoL').firstChild.textContent = e.target.value === 'cartao' ? 'Fatura em aberto hoje (R$)' : 'Saldo hoje (R$)'; };
    s.querySelector('[data-save]').onclick = async () => {
      const nome = s.querySelector('#cNome').value.trim(); if (!nome) { s.querySelector('#cErr').textContent = 'Informe o nome.'; return; }
      const tipo = s.querySelector('#cTipo').value; let alvo = parseBR(s.querySelector('#cSaldo').value); if (tipo === 'cartao') alvo = -Math.abs(alvo);
      const obj = c ? { ...c } : { id: uid(), saldoInicial: 0, dataInicial: hoje(), ativa: true };
      obj.nome = nome; obj.perfil = s.querySelector('#cPerfil').value; obj.tipo = tipo;
      const atual = c ? saldoConta(c) : 0; obj.saldoInicial = Math.round(((Number(obj.saldoInicial) || 0) + (alvo - atual)) * 100) / 100;
      const at = s.querySelector('#cAtiva'); if (at) obj.ativa = at.checked;
      await put('contas', obj); closeSheet(); render(); toast('Conta salva');
    };
  });
}
function openPerfil(p) {
  const novo = !p; let cor = p ? p.cor : CORES[S.perfis.length % CORES.length];
  const usado = p && (S.contas.some(c => c.perfil === p.id) || S.lanc.some(l => l.perfil === p.id));
  openSheet(`<h3>${novo ? 'Novo titular' : 'Editar titular'}<button class="icon-btn" type="button" data-x aria-label="Fechar">✕</button></h3><div class="fields">
  <label class="field">Nome<input id="pNome" value="${esc(p ? p.nome : '')}" placeholder="Ex.: Minha Empresa Ltda" autofocus></label>
  <label class="field">Tipo<select id="pTipo"><option value="pj" ${p && p.tipo === 'pj' ? 'selected' : ''}>Empresa</option><option value="pf" ${p && p.tipo === 'pf' ? 'selected' : ''}>Pessoa física</option></select></label>
  <div class="field">Cor<div class="pills">${CORES.map(c => `<button type="button" class="pill" data-cor="${c}" aria-pressed="${c === cor}" aria-label="Cor ${c}"><span class="dot" style="background:${c};width:16px;height:16px"></span></button>`).join('')}</div></div></div>
  <div class="actions"><button class="btn" type="button" data-save>Salvar</button></div>${!novo ? `<div style="margin-top:10px"><button class="btn danger block" type="button" data-del ${usado ? 'disabled' : ''}>${usado ? 'Tem contas ou lançamentos: não pode excluir' : 'Excluir'}</button></div>` : ''}`, s => {
    s.querySelector('[data-x]').onclick = () => closeSheet();
    s.querySelectorAll('[data-cor]').forEach(b => b.onclick = () => { cor = b.dataset.cor; s.querySelectorAll('[data-cor]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); });
    s.querySelector('[data-save]').onclick = async () => {
      const nome = s.querySelector('#pNome').value.trim(); if (!nome) return;
      const tipo = s.querySelector('#pTipo').value;
      const tinhaPJ = S.perfis.some(x => x.tipo === 'pj');
      await put('perfis', { ...(p || { id: uid() }), nome, tipo, cor });
      if (tipo === 'pj' && !tinhaPJ && !S.categorias.some(c => c.escopo === 'pj')) await putMany('categorias', categoriasPadrao(true).filter(c => c.escopo === 'pj'));
      closeSheet(); render(); toast('Titular salvo');
    };
    const d = s.querySelector('[data-del]'); if (d && !usado) d.onclick = async () => { await del('perfis', p.id); if (S.cfg.ent === p.id) { S.cfg.ent = 'all'; await saveCfg(); } closeSheet(); render(); };
  });
}
function openCat(c) {
  const novo = !c; let cor = c ? c.cor : CORES[S.categorias.length % CORES.length];
  const usado = c && S.lanc.some(l => l.cat === c.id);
  openSheet(`<h3>${novo ? 'Nova categoria' : 'Editar categoria'}<button class="icon-btn" type="button" data-x aria-label="Fechar">✕</button></h3><div class="fields">
  <label class="field">Nome<input id="kNome" value="${esc(c ? c.nome : '')}" autofocus></label>
  <div class="inline"><label class="field">Tipo<select id="kTipo"><option value="d" ${c && c.tipo === 'd' ? 'selected' : ''}>Despesa</option><option value="r" ${c && c.tipo === 'r' ? 'selected' : ''}>Receita</option></select></label><label class="field">Uso<select id="kEsc"><option value="pf" ${c && c.escopo === 'pf' ? 'selected' : ''}>Pessoal</option><option value="pj" ${c && c.escopo === 'pj' ? 'selected' : ''}>Empresa</option><option value="ambos" ${c && c.escopo === 'ambos' ? 'selected' : ''}>Ambos</option></select></label></div>
  <label class="field">Limite mensal (R$, opcional)<input id="kOrc" inputmode="decimal" value="${esc(c && c.orcamento ? fmtCent(c.orcamento) : '')}"></label>
  <label class="switch">É imposto (aparece separado no resultado)<input id="kImp" type="checkbox" ${c && c.imposto ? 'checked' : ''}></label>
  <div class="field">Cor<div class="pills">${CORES.map(x => `<button type="button" class="pill" data-cor="${x}" aria-pressed="${x === cor}" aria-label="Cor ${x}"><span class="dot" style="background:${x};width:16px;height:16px"></span></button>`).join('')}</div></div></div>
  <div class="actions"><button class="btn" type="button" data-save>Salvar</button></div>${!novo ? `<div style="margin-top:10px"><button class="btn danger block" type="button" data-del ${usado ? 'disabled' : ''}>${usado ? 'Em uso: não pode excluir' : 'Excluir'}</button></div>` : ''}`, s => {
    s.querySelector('[data-x]').onclick = () => closeSheet();
    s.querySelectorAll('[data-cor]').forEach(b => b.onclick = () => { cor = b.dataset.cor; s.querySelectorAll('[data-cor]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); });
    s.querySelector('[data-save]').onclick = async () => {
      const nome = s.querySelector('#kNome').value.trim(); if (!nome) return;
      await put('categorias', { ...(c || { id: uid() }), nome, tipo: s.querySelector('#kTipo').value, escopo: s.querySelector('#kEsc').value, orcamento: parseBR(s.querySelector('#kOrc').value), imposto: s.querySelector('#kImp').checked, cor });
      closeSheet(); render(); toast('Categoria salva');
    };
    const d = s.querySelector('[data-del]'); if (d && !usado) d.onclick = async () => { await del('categorias', c.id); closeSheet(); render(); };
  });
}
function openOrc() {
  const cs = S.categorias.filter(c => c.tipo === 'd');
  openSheet(`<h3>Limites mensais<button class="icon-btn" type="button" data-x aria-label="Fechar">✕</button></h3><p class="note">Deixe em branco as categorias que não quer acompanhar.</p><div class="fields">${cs.map(c => `<label class="field"><span><span class="dot" style="background:${esc(c.cor)};margin-right:6px"></span>${esc(c.nome)}</span><input data-orc="${esc(c.id)}" inputmode="decimal" value="${esc(c.orcamento ? fmtCent(c.orcamento) : '')}" placeholder="sem limite"></label>`).join('')}</div><div class="actions"><button class="btn" type="button" data-save>Salvar limites</button></div>`, s => {
    s.querySelector('[data-x]').onclick = () => closeSheet();
    s.querySelector('[data-save]').onclick = async () => { const L = []; s.querySelectorAll('[data-orc]').forEach(i => { const c = cat(i.dataset.orc); const v = parseBR(i.value); if (c && (c.orcamento || 0) !== v) L.push({ ...c, orcamento: v }); }); await putMany('categorias', L); closeSheet(); render(); toast('Limites salvos'); };
  });
}

/* ---------- OFX e importação ---------- */
async function lerArquivo(file) {
  const buf = await file.arrayBuffer(); const head = new TextDecoder('ascii').decode(buf.slice(0, 600));
  const utf8 = /ENCODING:UTF-8|encoding="utf-8"|CHARSET:UTF-8/i.test(head);
  return new TextDecoder(utf8 ? 'utf-8' : 'windows-1252').decode(buf);
}
function parseOfx(t) {
  const tag = (b, n) => { const m = b.match(new RegExp('<' + n + '>([^<\\r\\n]*)', 'i')); return m ? m[1].trim() : ''; };
  const tx = t.split(/<STMTTRN>/i).slice(1).map(b => { const d = tag(b, 'DTPOSTED'); return { fitid: tag(b, 'FITID'), data: d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6, 8), valor: Number(tag(b, 'TRNAMT').replace(',', '.')), desc: (tag(b, 'MEMO') || tag(b, 'NAME')).slice(0, 200) }; }).filter(x => /^\d{4}-\d\d-\d\d$/.test(x.data) && isFinite(x.valor) && x.valor !== 0);
  const lb = t.match(/<LEDGERBAL>[\s\S]*?<BALAMT>([^<\r\n]*)[\s\S]*?<DTASOF>(\d{8})/i);
  return { tx, saldo: lb ? Number(lb[1].replace(',', '.')) : null, saldoData: lb ? lb[2].slice(0, 4) + '-' + lb[2].slice(4, 6) + '-' + lb[2].slice(6, 8) : null };
}
async function importar(contaId, tx, origem) {
  const have = new Set([...S.importados.map(i => i.id), ...S.lanc.filter(l => l.fitid).map(l => contaId + '|' + l.fitid)]);
  const usados = new Set(S.importados.filter(i => i.status === 'novo' && i.sugestao).map(i => i.sugestao));
  const novos = []; const cp = contaP(contaId);
  for (const t of tx) {
    const fid = t.fitid || (t.data + '_' + t.valor + '_' + t.desc.slice(0, 30));
    const id = contaId + '|' + fid; if (have.has(id)) continue; have.add(id);
    const tipo = t.valor > 0 ? 'r' : 'd'; const v = Math.abs(t.valor);
    const cands = S.lanc.filter(l => !l.pago && l.tipo === tipo && Math.abs(l.valor - v) < 0.005 && !usados.has(l.id) && (l.conta === contaId || contaP(l.conta) === cp) && Math.abs(diffD(l.data, t.data)) <= 15).sort((a, b) => Math.abs(diffD(a.data, t.data)) - Math.abs(diffD(b.data, t.data)));
    const sug = cands[0] ? cands[0].id : ''; if (sug) usados.add(sug);
    novos.push({ id, conta: contaId, data: t.data, valor: t.valor, desc: t.desc, fitid: fid, status: 'novo', sugestao: sug, origem, criado: Date.now() });
  }
  await putMany('importados', novos); return novos.length;
}
async function impConfirmar(i) {
  const l = S.lanc.find(x => x.id === i.sugestao); if (!l) return;
  await pagar(l, i.data, { conta: i.conta, fitid: i.fitid }); await put('importados', { ...i, status: 'ok', lanc: l.id });
}
async function impCriarDireto(i) {
  const tipo = i.valor > 0 ? 'r' : 'd'; const p = palpite(i.desc); const cp = contaP(i.conta); const tp = (perfil(cp) || {}).tipo;
  const fallback = S.categorias.find(c => c.tipo === tipo && /^outr/i.test(c.nome) && (c.escopo === tp || c.escopo === 'ambos')) || S.categorias.find(c => c.tipo === tipo);
  const catId = p && p.tipo === tipo && p.cat ? p.cat : (fallback || {}).id || '';
  const l = { id: uid(), tipo, valor: Math.abs(i.valor), desc: (p && p.desc) || i.desc.slice(0, 60), cat: catId, conta: i.conta, destino: '', natureza: '', data: i.data, pago: true, pagoEm: i.data, perfil: perfilSugerido(catId, i.conta), ref: '', etapa: '', rec: '', g: '', obs: '', trat: '', fitid: i.fitid, origem: i.origem || 'ofx', criado: Date.now() };
  await put('lanc', l); await put('importados', { ...i, status: 'ok', lanc: l.id });
}
function escolherConta(titulo, cb) {
  openSheet(`<h3>${esc(titulo)}<button class="icon-btn" type="button" data-x aria-label="Fechar">✕</button></h3><ul class="menu">${ativas().map(c => `<li><button type="button" data-c="${esc(c.id)}">${esc(c.nome)} <small>${esc((perfil(c.perfil) || {}).nome || '')}</small></button></li>`).join('')}</ul>${ativas().length ? '' : vazio('Cadastre uma conta primeiro.', '<a class="btn sm" href="#/contas">Contas</a>')}`, s => {
    s.querySelector('[data-x]').onclick = () => closeSheet();
    s.querySelectorAll('[data-c]').forEach(b => b.onclick = () => cb(b.dataset.c));
  });
}
$('#fileOfx').onchange = async e => {
  const file = e.target.files[0]; e.target.value = ''; if (!file) return;
  const r = parseOfx(await lerArquivo(file));
  if (!r.tx.length) { toast('Não encontrei movimentos neste arquivo OFX.'); return; }
  escolherConta(`De qual conta é este extrato? (${r.tx.length} movimentos)`, async cid => {
    const n = await importar(cid, r.tx, 'ofx');
    if (r.saldo != null) { S.cfg.saldoBanco = { ...(S.cfg.saldoBanco || {}), [cid]: { saldo: r.saldo, data: r.saldoData || hoje() } }; await saveCfg(); }
    closeSheet(false, '#/revisar'); toast(n ? `${n} movimento(s) novo(s) para revisar` : 'Nenhum movimento novo neste arquivo');
  });
};

/* ---------- Open Finance (via servidor próprio) ---------- */
async function ofFetch(path, opt = {}) {
  const base = String(S.cfg.ofUrl || '').replace(/\/+$/, '');
  const r = await fetch(base + path, { ...opt, headers: { 'Content-Type': 'application/json', 'X-App-Key': S.cfg.ofKey || '' } });
  if (!r.ok) throw new Error('Servidor respondeu ' + r.status);
  return r.json();
}
const arr = p => Array.isArray(p) ? p : (p && Array.isArray(p.results) ? p.results : []);
function loadScript(src) { return new Promise((ok, err) => { if (document.querySelector(`script[src="${src}"]`)) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => err(new Error('Não carregou o widget de conexão')); document.head.appendChild(s); }); }
async function ofConectar() {
  try {
    toast('Abrindo conexão segura…');
    const { accessToken } = await ofFetch('/connect-token', { method: 'POST', body: '{}' });
    await loadScript(PLUGGY_WIDGET);
    new window.PluggyConnect({
      connectToken: accessToken, includeSandbox: true,
      onSuccess: async d => { const it = d && d.item; if (!it) return; S.cfg.ofItems = [...(S.cfg.ofItems || []).filter(x => x.id !== it.id), { id: it.id, nome: (it.connector && it.connector.name) || 'Banco' }]; await saveCfg(); render(); toast('Banco conectado. Agora ligue as contas.'); ofMapear(it.id); },
      onError: () => toast('A conexão não foi concluída.')
    }).init();
  } catch (e) { toast('Falha ao conectar: ' + e.message); }
}
async function ofMapear(itemId) {
  try {
    const accs = arr(await ofFetch('/accounts?itemId=' + encodeURIComponent(itemId)));
    const map = S.cfg.ofMap || {};
    openSheet(`<h3>Ligar contas do banco<button class="icon-btn" type="button" data-x aria-label="Fechar">✕</button></h3><p class="note">Para cada conta encontrada, escolha a conta do app que ela alimenta.</p><div class="fields">${accs.map(a => `<label class="field">${esc(a.name || a.marketingName || 'Conta')} ${a.number ? '· ' + esc(a.number) : ''}<select data-acc="${esc(a.id)}"><option value="">Não importar</option>${ativas().map(c => `<option value="${esc(c.id)}" ${map[a.id] === c.id ? 'selected' : ''}>${esc(c.nome)} · ${esc((perfil(c.perfil) || {}).nome || '')}</option>`).join('')}</select></label>`).join('') || vazio('O banco não devolveu contas.')}</div><div class="actions"><button class="btn" type="button" data-save>Salvar</button></div>`, s => {
      s.querySelector('[data-x]').onclick = () => closeSheet();
      s.querySelector('[data-save]').onclick = async () => { s.querySelectorAll('[data-acc]').forEach(x => { map[x.dataset.acc] = x.value; }); S.cfg.ofMap = map; S.cfg.ofAccItem = { ...(S.cfg.ofAccItem || {}), ...Object.fromEntries(accs.map(a => [a.id, itemId])) }; await saveCfg(); closeSheet(); render(); toast('Contas ligadas'); };
    });
  } catch (e) { toast('Falha ao ler contas: ' + e.message); }
}
async function ofSync() {
  const map = S.cfg.ofMap || {}; const ids = Object.entries(map).filter(([, c]) => c && conta(c));
  if (!ids.length) { toast('Ligue as contas do banco primeiro.'); return; }
  let total = 0;
  try {
    for (const [accId, cid] of ids) {
      const from = (S.cfg.ofLast || {})[accId] || addD(hoje(), -60);
      const tx = arr(await ofFetch(`/transactions?accountId=${encodeURIComponent(accId)}&from=${from}`)).map(t => {
        let v = Number(t.amount); const ty = String(t.type || '').toUpperCase(); if (ty === 'DEBIT' && v > 0) v = -v; if (ty === 'CREDIT' && v < 0) v = -v;
        return { fitid: String(t.id || ''), data: String(t.date || '').slice(0, 10), valor: v, desc: String(t.description || t.descriptionRaw || '').slice(0, 200) };
      }).filter(x => /^\d{4}-\d\d-\d\d$/.test(x.data) && isFinite(x.valor) && x.valor);
      total += await importar(cid, tx, 'openfinance');
      S.cfg.ofLast = { ...(S.cfg.ofLast || {}), [accId]: addD(hoje(), -3) };
    }
    S.cfg.ofItems = (S.cfg.ofItems || []).map(x => ({ ...x, sync: hoje() })); await saveCfg();
    location.hash = '#/revisar'; render(); toast(`${total} movimento(s) novo(s)`);
  } catch (e) { toast('Falha ao sincronizar: ' + e.message); }
}

/* ---------- backup ---------- */
function baixar(nome, conteudo, tipo) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo })); a.download = nome; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
async function backup() {
  const data = {}; STORES.forEach(n => { data[n] = n === 'config' ? [S.cfg] : S[n]; });
  baixar(`controle-financas-backup-${hoje()}.json`, JSON.stringify({ app: 'controle-financas', v: 1, exportadoEm: new Date().toISOString(), data }), 'application/json');
  S.cfg.ultimoBackup = hoje(); await saveCfg(); render();
}
$('#fileBackup').onchange = async e => {
  const file = e.target.files[0]; e.target.value = ''; if (!file) return;
  try {
    const j = JSON.parse(await file.text()); if (j.app !== 'controle-financas' || !j.data) throw new Error('arquivo não é um backup deste app');
    openSheet(`<h3>Restaurar backup?</h3><p>Isso substitui todos os dados deste aparelho pelos do arquivo de ${esc((j.exportadoEm || '').slice(0, 10).split('-').reverse().join('/'))}.</p><div class="actions"><button class="btn ghost" type="button" data-x>Cancelar</button><button class="btn" type="button" data-ok>Restaurar</button></div>`, s => {
      s.querySelector('[data-x]').onclick = () => closeSheet();
      s.querySelector('[data-ok]').onclick = async () => { await wipe(); for (const n of STORES) { const list = j.data[n] || []; if (n === 'config') { S.cfg = list[0] || { id: 'cfg' }; S.cfg.id = 'cfg'; await saveCfg(); } else await putMany(n, list); } closeSheet(); aplicaTema(); render(); toast('Backup restaurado'); };
    });
  } catch (er) { toast('Não foi possível ler: ' + er.message); }
};
function csv() {
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const linhas = [['data', 'pago_em', 'tipo', 'descricao', 'categoria', 'conta', 'destino', 'titular', 'valor', 'situacao', 'referencia', 'observacao'].join(';')];
  [...S.lanc].sort((a, b) => a.data.localeCompare(b.data)).forEach(l => linhas.push([l.data, l.pagoEm, { d: 'despesa', r: 'receita', t: 'transferencia' }[l.tipo], l.desc, (cat(l.cat) || {}).nome, (conta(l.conta) || {}).nome, (conta(l.destino) || {}).nome, (perfil(l.perfil) || {}).nome, String(l.valor).replace('.', ','), l.pago ? 'pago' : 'pendente', l.ref, l.obs].map(q).join(';')));
  baixar(`controle-financas-lancamentos-${hoje()}.csv`, '﻿' + linhas.join('\r\n'), 'text/csv;charset=utf-8');
}

/* ---------- dados de exemplo ---------- */
async function carregarDemo() {
  const t = hoje(), d = n => addD(t, n), ini = t.slice(0, 8) + '01', dm = n => { const x = addD(t, -n); return x < ini ? ini : x; };
  const P = [{ id: uid(), nome: 'Pessoal', tipo: 'pf', cor: '#e8b04b' }, { id: uid(), nome: 'Consultoria Alfa', tipo: 'pj', cor: '#3b82f6' }, { id: uid(), nome: 'Escritório Beta', tipo: 'pj', cor: '#10b981' }];
  await putMany('perfis', P); await putMany('categorias', categoriasPadrao(true));
  const C = [{ id: uid(), nome: 'Banco PJ Alfa', perfil: P[1].id, tipo: 'corrente', saldoInicial: 14000, dataInicial: d(-30), ativa: true }, { id: uid(), nome: 'Banco PJ Beta', perfil: P[2].id, tipo: 'corrente', saldoInicial: 6000, dataInicial: d(-30), ativa: true }, { id: uid(), nome: 'Conta pessoal', perfil: P[0].id, tipo: 'corrente', saldoInicial: 5000, dataInicial: d(-30), ativa: true }, { id: uid(), nome: 'Cartão pessoal', perfil: P[0].id, tipo: 'cartao', saldoInicial: 0, dataInicial: d(-30), ativa: true }];
  await putMany('contas', C);
  const c = n => (catPorNome(n) || {}).id;
  const L = (tipo, valor, desc, catN, ci, dd, pago, extra = {}) => ({ id: uid(), tipo, valor, desc, cat: catN ? c(catN) : '', conta: C[ci].id, destino: '', natureza: '', data: dd, pago, pagoEm: pago ? dd : '', perfil: C[ci].perfil, ref: '', etapa: '', rec: '', g: '', obs: '', trat: '', fitid: '', origem: 'exemplo', criado: Date.now(), ...extra });
  const lista = [
    L('r', 9800, 'Cooperativa Vale Verde', 'Serviços prestados', 0, dm(6), true, { ref: 'NF 405' }),
    L('r', 5400, 'Restaurante Maré Alta', 'Serviços prestados', 1, dm(6), true, { ref: 'NF 86' }),
    L('r', 6800, 'Clínica Bem Viver', 'Serviços prestados', 0, d(-5), false, { ref: 'NF 412', etapa: 'Aguardando pagamento' }),
    L('r', 4200, 'Construtora Lago Azul', 'Serviços prestados', 0, d(2), false, { ref: 'NF 415', etapa: 'Aguardando pagamento' }),
    L('r', 7500, 'Instituto Horizonte', 'Serviços prestados', 0, d(14), false, { ref: 'OS 231', etapa: 'Emitir NF' }),
    L('r', 12000, 'Escola Primeiros Passos', 'Serviços prestados', 0, d(40), false, { ref: 'Contrato 09', etapa: 'Em andamento' }),
    L('r', 3900, 'Mercadinho Três Irmãos', 'Serviços prestados', 1, d(-7), false, { ref: 'NF 88', etapa: 'Aguardando pagamento' }),
    L('r', 3500, 'Auto Peças Norte', 'Serviços prestados', 1, d(7), false, { ref: 'NF 90', etapa: 'Aguardando pagamento' }),
    L('r', 2600, 'Farmácia Central', 'Serviços prestados', 1, d(25), false, { ref: 'OS 77', etapa: 'Emitir NF' }),
    L('d', 1200, 'Fornecedor de impressão', 'Fornecedores', 0, dm(3), true),
    L('d', 2400, 'Aluguel da sala', 'Aluguel e condomínio', 0, d(2), false, { rec: 'mensal', g: uid() }),
    L('d', 1870, 'DAS Simples', 'Impostos', 0, d(12), false, { rec: 'mensal', g: uid() }),
    L('d', 380, 'ISS fixo', 'Impostos', 1, d(7), false, { rec: 'mensal', g: uid() }),
    L('d', 2180, 'Sistema contábil (anual)', 'Sistemas e software', 1, d(10), false),
    L('d', 1140, 'DAS Simples', 'Impostos', 1, d(12), false, { rec: 'mensal', g: uid() }),
    L('d', 1290, 'Escola das crianças', 'Educação', 2, d(-3), false, { rec: 'mensal', g: uid() }),
    L('d', 2180, 'Financiamento do apartamento', 'Cartão e financiamentos', 2, d(2), false, { rec: 'mensal', g: uid() }),
    L('d', 860, 'Supermercado', 'Mercado', 3, dm(2), true),
    L('d', 320, 'Restaurante', 'Alimentação fora', 3, dm(4), true),
    L('d', 186.4, 'Drogaria Popular', 'Saúde', 0, dm(4), true, { perfil: P[0].id }),
    { ...L('t', 3000, 'Pró-labore', '', 0, dm(8), true), destino: C[2].id, natureza: 'prolabore' },
    { ...L('t', 6000, 'Distribuição de lucros', '', 0, dm(8), true), destino: C[2].id, natureza: 'distribuicao' },
    { ...L('t', 2500, 'Distribuição de lucros', '', 1, dm(8), true), destino: C[2].id, natureza: 'distribuicao' }
  ];
  const orc = { Mercado: 1500, 'Alimentação fora': 600, Lazer: 500, Saúde: 400, Transporte: 700 };
  await putMany('categorias', S.categorias.filter(k => orc[k.nome]).map(k => ({ ...k, orcamento: orc[k.nome] })));
  await putMany('lanc', lista);
  S.cfg.demo = true; await saveCfg();
}

/* ---------- ações ---------- */
const ACT = {
  ent: async id => { S.cfg.ent = id; await saveCfg(); render(); },
  novo: () => openLanc(null),
  edit: id => { const l = S.lanc.find(x => x.id === id); if (l) openLanc(l); },
  xtpend: (id, b, e) => { e.preventDefault(); xt.modo = 'pend'; location.hash = '#/extrato'; render(); },
  xtmodo: id => { xt.modo = id; render(); },
  mes: id => { const [y, m] = xt.mes.split('-').map(Number); const d = new Date(y, m - 1 + Number(id), 1); xt.mes = iso(d).slice(0, 7); render(); },
  rpmes: id => { const [y, m] = rp.mes.split('-').map(Number); const d = new Date(y, m - 1 + Number(id), 1); rp.mes = iso(d).slice(0, 7); render(); },
  rpaba: id => { rp.aba = id; render(); },
  cons: id => { rp.cons = id === '1'; render(); },
  goEmp: () => { rp.aba = 'emp'; location.hash = '#/relatorios'; render(); },
  editOrc: (id, b, e) => { e.preventDefault(); openOrc(); },
  trat: async id => { const l = S.lanc.find(x => x.id === id); if (!l) return; const antes = { ...l }; await put('lanc', { ...l, trat: (perfil(l.perfil) || {}).tipo === 'pf' ? 'distribuicao' : 'aporte' }); render(); toast('Classificado', async () => put('lanc', antes)); },
  mixdono: async id => { const l = S.lanc.find(x => x.id === id); if (!l) return; const antes = { ...l }; const p = contaP(l.conta); const c = cat(l.cat); const tp = (perfil(p) || {}).tipo; let nc = l.cat; if (c && c.escopo !== 'ambos' && c.escopo !== tp) nc = (S.categorias.find(k => k.tipo === l.tipo && /^outr/i.test(k.nome) && k.escopo === tp) || {}).id || l.cat; await put('lanc', { ...l, perfil: p, cat: nc }); render(); toast('Atualizado', async () => put('lanc', antes)); },
  editConta: id => openConta(id ? conta(id) : null),
  editPerfil: id => openPerfil(id ? perfil(id) : null),
  editCat: id => openCat(id ? cat(id) : null),
  escolherOfx: () => $('#fileOfx').click(),
  impOk: async id => { const i = S.importados.find(x => x.id === id); if (i) { await impConfirmar(i); render(); toast('Baixa feita'); } },
  impNovo: id => { const i = S.importados.find(x => x.id === id); if (!i) return; openLanc(null, { importado: i.id, pre: { tipo: i.valor > 0 ? 'r' : 'd', valor: Math.abs(i.valor), desc: i.desc.slice(0, 60), conta: i.conta, data: i.data, pago: true, fitid: i.fitid, origem: i.origem } }); },
  impIgn: async id => { const i = S.importados.find(x => x.id === id); if (i) { await put('importados', { ...i, status: 'ign' }); render(); toast('Ignorado', async () => put('importados', i)); } },
  impTodosOk: async () => { const L = S.importados.filter(i => i.status === 'novo' && i.sugestao && inE(contaP(i.conta))); for (const i of L) await impConfirmar(i); render(); toast(`${L.length} baixa(s) feita(s)`); },
  impTodosNovos: async () => { const L = S.importados.filter(i => i.status === 'novo' && !(i.sugestao && S.lanc.some(l => l.id === i.sugestao && !l.pago)) && inE(contaP(i.conta))); for (const i of L) await impCriarDireto(i); render(); toast(`${L.length} lançamento(s) criado(s). Confira as categorias no Extrato.`); },
  ajSaldo: async id => { const c = conta(id), b = (S.cfg.saldoBanco || {})[id]; if (!c || !b) return; await put('contas', { ...c, saldoInicial: Math.round(((Number(c.saldoInicial) || 0) + b.saldo - saldoConta(c)) * 100) / 100 }); render(); toast('Saldo igualado ao do banco'); },
  ofSalvar: async () => { S.cfg.ofUrl = $('#ofUrl').value.trim(); S.cfg.ofKey = $('#ofKey').value.trim(); await saveCfg(); render(); toast('Configuração salva'); },
  ofConectar: () => ofConectar(),
  ofMap: id => ofMapear(id),
  ofSync: () => ofSync(),
  backup: () => backup(),
  restaurar: () => $('#fileBackup').click(),
  csv: () => csv(),
  tema: async id => { S.cfg.tema = id; await saveCfg(); aplicaTema(); render(); },
  apagar: (id, b) => { if (b.dataset.ok) { wipe().then(() => { location.hash = '#/inicio'; ob.step = 1; ob.perfis = [{ nome: 'Pessoal', tipo: 'pf' }]; ob.contas = []; aplicaTema(); render(); toast('Dados apagados'); }); } else { b.dataset.ok = 1; b.textContent = 'Toque de novo para apagar tudo (sem volta)'; } },
  obAddPJ: () => { ob.perfis.push({ nome: '', tipo: 'pj' }); render(); const ins = view.querySelectorAll('[data-ob]'); ins[ins.length - 1].focus(); },
  obRem: id => { ob.perfis.splice(Number(id), 1); render(); },
  obNext: () => { ob.perfis = ob.perfis.map(p => ({ ...p, nome: p.nome.trim() })).filter((p, i) => i === 0 || p.nome); if (!ob.perfis[0].nome) ob.perfis[0].nome = 'Pessoal'; ob.contas = []; ob.step = 2; render(); },
  obBack: () => { ob.step = 1; render(); },
  obAddConta: () => { ob.contas.push({ nome: '', perfil: 0, tipo: 'corrente', saldo: '' }); render(); },
  obFim: async () => {
    const cs = ob.contas.filter(c => c.nome.trim()); if (!cs.length) { toast('Cadastre ao menos uma conta.'); return; }
    const P = ob.perfis.map((p, i) => ({ id: uid(), nome: p.nome, tipo: i === 0 ? 'pf' : 'pj', cor: CORES[i % CORES.length] }));
    await putMany('perfis', P); await putMany('categorias', categoriasPadrao(P.some(p => p.tipo === 'pj')));
    await putMany('contas', cs.map(c => { let s = parseBR(c.saldo); if (c.tipo === 'cartao') s = -Math.abs(s); return { id: uid(), nome: c.nome.trim(), perfil: P[Number(c.perfil)].id, tipo: c.tipo, saldoInicial: s, dataInicial: hoje(), ativa: true }; }));
    location.hash = '#/inicio'; render(); toast('Tudo pronto! Toque em + para lançar.');
  },
  demo: async () => { await carregarDemo(); location.hash = '#/inicio'; render(); toast('Dados de exemplo carregados. Apague em Mais quando quiser começar.'); }
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const f = ACT[b.dataset.act]; if (!f) return;
  if (b.tagName === 'A' && b.getAttribute('href') === '#') e.preventDefault();
  f(b.dataset.id, b, e);
});
$('#fab').onclick = () => { if (!ativas().length) { location.hash = '#/contas'; toast('Cadastre uma conta antes do primeiro lançamento.'); return; } openLanc(null); };
$('#eye').onclick = async () => { S.cfg.ocultar = !S.cfg.ocultar; await saveCfg(); render(); };
function aplicaTema() { const t = S.cfg.tema; if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; }

/* ---------- início ---------- */
(async () => {
  try { idb = await openDB(); await loadAll(); }
  catch (e) { view.innerHTML = `<h1>Não foi possível abrir o armazenamento</h1><p class="sub">O navegador bloqueou o banco de dados local (${esc(e && e.message || 'erro')}). Saia do modo anônimo ou libere o armazenamento do site.</p>`; return; }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  aplicaTema(); render();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
})();
