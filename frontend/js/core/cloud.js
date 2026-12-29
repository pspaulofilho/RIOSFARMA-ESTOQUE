/* RIOSFARMA — Sincronização com a nuvem (Supabase), sem bibliotecas externas (somente fetch).
 * O computador é a fonte dos dados: a cada alteração (importação, cadastro fixo, controlados, sugestões ignoradas)
 * envia uma cópia para a tabela `riosfarma_dados`. O coletor (versão mobile) somente LÊ essa cópia e guarda
 * no próprio navegador, para funcionar também sem internet.
 * Vai para a nuvem: estoque atual, cadastro fixo, posições, controlados, última importação e sugestões ignoradas.
 * NÃO vai: contas e senhas do sistema, histórico de importações, preferências.
 * A conexão (endereço, chave pública e sessão) fica só neste aparelho (localStorage); a senha da nuvem não é guardada. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const CFG_KEY = 'rf_cloud';
  const TABLE = 'riosfarma_dados';
  const TABLE_FEITOS = 'riosfarma_feitos';
  const ROW = 'principal';
  const SYNC_KEYS = ['stock', 'fixed', 'positions', 'blocked', 'controlledCodes', 'lastImport', 'sugMarks', 'flowrack', 'flowrackDono', 'doca'];

  const listeners = new Set();
  const status = { estado: 'desligado', msg: '', ultimaEnvio: null, ultimaLeitura: null, dadosDe: null };
  const emit = () => { for (const fn of listeners) try { fn(status); } catch (e) { console.error(e); } };
  const set = (patch) => { Object.assign(status, patch); emit(); };

  function cfg() {
    try { return JSON.parse(g.localStorage.getItem(CFG_KEY) || 'null'); } catch (_) { return null; }
  }
  function saveCfg(c) {
    try { if (c) g.localStorage.setItem(CFG_KEY, JSON.stringify(c)); else g.localStorage.removeItem(CFG_KEY); } catch (_) {}
  }
  const configured = () => { const c = cfg(); return !!(c && c.url && c.key && c.refresh); };
  const cleanUrl = (u) => String(u || '').trim().replace(/\/+$/, '');

  async function call(path, opts, c) {
    c = c || cfg();
    const res = await g.fetch(c.url + path, opts);
    const text = await res.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch (_) { body = text; }
    if (!res.ok) {
      const m = body && (body.error_description || body.msg || body.message || body.error);
      const err = new Error(m ? String(m) : `Erro ${res.status} na nuvem`);
      err.status = res.status;
      throw err;
    }
    return body;
  }

  async function token(c, grant, payload) {
    const r = await call(`/auth/v1/token?grant_type=${grant}`, {
      method: 'POST', headers: { apikey: c.key, 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    }, c);
    const next = { ...c, access: r.access_token, refresh: r.refresh_token || c.refresh, exp: Date.now() + (Number(r.expires_in) || 3600) * 1000, email: (r.user && r.user.email) || c.email };
    saveCfg(next);
    return next;
  }

  /** Conecta com e-mail e senha da nuvem (a senha não é guardada). */
  async function connect({ url, key, email, password }) {
    url = cleanUrl(url);
    if (!/^https:\/\/[^\s/]+/i.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(url)) throw new Error('Informe o endereço do projeto (começa com https://).');
    if (!String(key || '').trim()) throw new Error('Informe a chave pública (anon / publishable) do projeto.');
    if (!email || !password) throw new Error('Informe o e-mail e a senha do usuário da nuvem.');
    const c = await token({ url, key: String(key).trim(), email: String(email).trim() }, 'password', { email: String(email).trim(), password: String(password) });
    set({ estado: 'conectado', msg: '' });
    return { email: c.email };
  }

  function disconnect() { saveCfg(null); set({ estado: 'desligado', msg: '' }); }

  async function session() {
    let c = cfg();
    if (!c || !c.refresh) throw new Error('Nuvem não configurada neste aparelho.');
    if (!c.access || !c.exp || c.exp - Date.now() < 60000) c = await token(c, 'refresh_token', { refresh_token: c.refresh });
    return c;
  }

  const authHeaders = (c, extra) => ({ apikey: c.key, Authorization: `Bearer ${c.access}`, ...(extra || {}) });

  /** Monta a cópia enviada à nuvem (sem contas/senhas). */
  function payload() {
    const st = RF.store.state;
    const d = { formato: 1, app: 'RIOSFARMA', versao: RF.VERSION || '' };
    for (const k of SYNC_KEYS) d[k] = st[k] == null ? null : st[k];
    return d;
  }

  /** Envia os dados deste computador (somente fora da versão mobile). */
  async function push() {
    if (RF.auth && RF.auth.isMobile && RF.auth.isMobile()) throw new Error('A versão mobile apenas lê os dados da nuvem.');
    set({ estado: 'enviando', msg: '' });
    try {
      const c = await session();
      const agora = new Date().toISOString();
      await call(`/rest/v1/${TABLE}?on_conflict=id`, {
        method: 'POST',
        headers: authHeaders(c, { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }),
        body: JSON.stringify([{ id: ROW, dados: payload(), atualizado_em: agora, atualizado_por: (RF.auth && RF.auth.current && RF.auth.current()) || '' }]),
      }, c);
      try { g.localStorage.setItem('rf_cloud_sent', agora); } catch (_) {}
      set({ estado: 'ok', msg: '', ultimaEnvio: agora });
      return agora;
    } catch (e) {
      set({ estado: 'erro', msg: e.message });
      throw e;
    }
  }

  /** Lê da nuvem; só baixa tudo quando há versão mais nova que a deste aparelho. */
  async function pull(force) {
    set({ estado: 'lendo', msg: '' });
    try {
      const c = await session();
      const head = await call(`/rest/v1/${TABLE}?id=eq.${ROW}&select=atualizado_em`, { headers: authHeaders(c) }, c);
      if (!Array.isArray(head) || !head.length) { set({ estado: 'ok', msg: 'Ainda não há dados na nuvem. Envie pelo computador.', ultimaLeitura: new Date().toISOString() }); return { atualizado: false, vazio: true }; }
      const remote = head[0].atualizado_em;
      let local = null;
      try { local = g.localStorage.getItem('rf_cloud_seen'); } catch (_) {}
      if (!force && local && Date.parse(local) >= Date.parse(remote)) { set({ estado: 'ok', msg: '', ultimaLeitura: new Date().toISOString(), dadosDe: remote }); return { atualizado: false, dadosDe: remote }; }
      const rows = await call(`/rest/v1/${TABLE}?id=eq.${ROW}&select=dados,atualizado_em`, { headers: authHeaders(c) }, c);
      const d = rows && rows[0] && rows[0].dados;
      if (!d || d.app !== 'RIOSFARMA' || !Array.isArray(d.stock)) throw new Error('Os dados da nuvem não são do sistema RIOSFARMA.');
      await RF.store.replaceFromCloud(d);
      try { g.localStorage.setItem('rf_cloud_seen', rows[0].atualizado_em); } catch (_) {}
      set({ estado: 'ok', msg: '', ultimaLeitura: new Date().toISOString(), dadosDe: rows[0].atualizado_em });
      return { atualizado: true, dadosDe: rows[0].atualizado_em };
    } catch (e) {
      set({ estado: 'erro', msg: e.message });
      throw e;
    }
  }

  /* Movimentações feitas: tabela própria, única em que o coletor grava. Envia as pendentes e lê as demais. */
  let feitosFila = Promise.resolve();
  const feitosInfo = { erro: '', semTabela: false };
  /** `recentes`: lê só as últimas marcas (consulta leve, para repetir a cada poucos segundos). */
  function syncFeitos(recentes) {
    const run = feitosFila.then(() => doSyncFeitos(recentes === true));
    feitosFila = run.catch(() => {});
    return run;
  }
  async function doSyncFeitos(recentes) {
    if (!configured()) return { mudou: false };
    try {
      const c = await session();
      const f = RF.store.state.feitos;
      const pend = f ? Object.entries(f.marks || {}).filter(([, v]) => v.pend) : [];
      if (pend.length) {
        await call(`/rest/v1/${TABLE_FEITOS}?on_conflict=ref,chave`, {
          method: 'POST',
          headers: authHeaders(c, { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }),
          body: JSON.stringify(pend.map(([chave, v]) => ({ ref: f.ref, chave, feito: v.feito, em: v.em, por: v.por || '' }))),
        }, c);
        await RF.store.feitosEnviados(f.ref, pend.map(([k, v]) => [k, v.em]));
      }
      const li = RF.store.state.lastImport;
      let mudou = false;
      if (li && li.data) {
        const rows = await call(`/rest/v1/${TABLE_FEITOS}?ref=eq.${encodeURIComponent(li.data)}&select=chave,feito,em,por${recentes ? '&order=em.desc&limit=20' : ''}`, { headers: authHeaders(c) }, c);
        mudou = await RF.store.mergeFeitos(li.data, Array.isArray(rows) ? rows : []);
      }
      Object.assign(feitosInfo, { erro: '', semTabela: false });
      return { mudou, enviados: pend.length };
    } catch (e) {
      Object.assign(feitosInfo, { erro: e.message, semTabela: e.status === 404 });
      throw e;
    }
  }

  /* Envio automático no computador: alguns segundos depois de cada alteração dos dados sincronizados. */
  let timer = null, lastSig = null, ultimoEnvio = 0;
  const MIN_ENTRE_ENVIOS = 60000; // atualização automática do WMS: no máximo um envio por minuto
  const sig = () => { const st = RF.store.state; return [st.lastImport && st.lastImport.data, st.lastImport && st.lastImport.atualizadoEm, JSON.stringify(st.fixed).length, JSON.stringify(st.controlledCodes).length, JSON.stringify(st.sugMarks || {}).length, (st.positions || []).length, st.stock.length, st.flowrack && st.flowrack.data, st.doca && st.doca.data, JSON.stringify(st.flowrackDono || {}).length].join('|'); };
  function watch() {
    lastSig = sig();
    RF.store.onChange(() => {
      if (!configured() || (RF.auth.isMobile && RF.auth.isMobile()) || !RF.auth.current()) return;
      const s = sig();
      if (s === lastSig) return;
      lastSig = s;
      clearTimeout(timer);
      const espera = Math.max(2500, ultimoEnvio + MIN_ENTRE_ENVIOS - Date.now());
      timer = setTimeout(() => { ultimoEnvio = Date.now(); push().catch(() => {}); }, espera);
    });
  }

  /* Leitura periódica no coletor. */
  let poll = null;
  function startPolling(ms) {
    stopPolling();
    const tick = () => { if (configured() && (!g.document || !g.document.hidden)) pull().catch(() => {}); };
    tick();
    poll = setInterval(tick, ms || 120000);
  }
  function stopPolling() { if (poll) clearInterval(poll); poll = null; }

  function info() {
    const c = cfg();
    let sent = null, seen = null;
    try { sent = g.localStorage.getItem('rf_cloud_sent'); seen = g.localStorage.getItem('rf_cloud_seen'); } catch (_) {}
    return { configurado: configured(), url: c ? c.url : '', email: c ? c.email : '', ultimoEnvio: status.ultimaEnvio || sent, dadosDe: status.dadosDe || seen, ...status };
  }

  RF.cloud = { connect, disconnect, push, pull, watch, startPolling, stopPolling, syncFeitos, feitosInfo, configured, info, payload, onStatus: (fn) => listeners.add(fn), TABLE, ROW, SYNC_KEYS };
})(typeof window !== 'undefined' ? window : globalThis);
