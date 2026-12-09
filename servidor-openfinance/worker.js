/*
 * Servidor de conexão Open Finance para o Controle Finanças (Cloudflare Worker).
 * Só repassa chamadas à API da Pluggy; não guarda nenhum dado.
 *
 * Variáveis (Settings › Variables, marque como "Secret"):
 *   PLUGGY_CLIENT_ID, PLUGGY_CLIENT_SECRET  credenciais do painel da Pluggy
 *   APP_KEY                                  chave longa e aleatória; a mesma vai no app (Mais › Open Finance)
 *   ALLOWED_ORIGINS                          ex.: https://seu-usuario.github.io
 *
 * ATENÇÃO: ainda não testado contra a API real. Valide no sandbox da Pluggy antes de usar
 * e confira os caminhos (/auth, /connect_token, /accounts, /transactions) na documentação vigente.
 * Para oferecer a outros clientes, troque APP_KEY por autenticação individual de cada usuário.
 */
const API = 'https://api.pluggy.ai';

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    const cors = {
      'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : (allowed[0] || 'null'),
      'Access-Control-Allow-Headers': 'Content-Type, X-App-Key',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Vary': 'Origin'
    };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (!env.APP_KEY || req.headers.get('X-App-Key') !== env.APP_KEY) return json({ error: 'unauthorized' }, 401, cors);

    const url = new URL(req.url);
    try {
      const apiKey = await auth(env);
      if (url.pathname === '/connect-token' && req.method === 'POST') {
        const body = await req.json().catch(() => ({}));
        return proxy('POST', '/connect_token', apiKey, body.itemId ? { itemId: body.itemId } : {}, cors);
      }
      if (url.pathname === '/accounts' && req.method === 'GET') {
        const itemId = url.searchParams.get('itemId');
        if (!itemId) return json({ error: 'itemId obrigatório' }, 400, cors);
        return proxy('GET', '/accounts?itemId=' + encodeURIComponent(itemId), apiKey, null, cors);
      }
      if (url.pathname === '/transactions' && req.method === 'GET') {
        const accountId = url.searchParams.get('accountId');
        if (!accountId) return json({ error: 'accountId obrigatório' }, 400, cors);
        const p = new URLSearchParams({ accountId, pageSize: '500' });
        const from = url.searchParams.get('from'); if (from) p.set('from', from);
        return proxy('GET', '/transactions?' + p, apiKey, null, cors);
      }
      return json({ error: 'not_found' }, 404, cors);
    } catch (e) {
      return json({ error: 'upstream', message: String(e && e.message || e) }, 502, cors);
    }
  }
};

async function auth(env) {
  const r = await fetch(API + '/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clientId: env.PLUGGY_CLIENT_ID, clientSecret: env.PLUGGY_CLIENT_SECRET }) });
  if (!r.ok) throw new Error('auth ' + r.status);
  const j = await r.json();
  return j.apiKey;
}
async function proxy(method, path, apiKey, body, cors) {
  const r = await fetch(API + path, { method, headers: { 'Content-Type': 'application/json', 'X-API-KEY': apiKey }, body: body ? JSON.stringify(body) : undefined });
  return new Response(await r.text(), { status: r.status, headers: { ...cors, 'Content-Type': 'application/json' } });
}
function json(o, status, cors) { return new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json' } }); }
