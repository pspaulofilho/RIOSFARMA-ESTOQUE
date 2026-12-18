/* RIOSFARMA — Atualização automática pelo WMS (somente no computador).
 * Pede os dados à Ponte WMS instalada neste computador (http://127.0.0.1:8765), que roda a mesma consulta
 * somente leitura do relatório do Excel. Os dados passam pela mesma validação da importação manual.
 * Só aplica quando algo mudou: a primeira mudança do dia vira relatório novo no histórico; as seguintes
 * atualizam o relatório do dia (as marcas de Feito e Ignorar continuam valendo). */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const KEY = 'rf_wms';
  const PADRAO = { ativo: false, intervalo: 10, porta: 8765 };
  const INTERVALOS = [10, 30, 60, 300];

  function config() {
    try { return { ...PADRAO, ...JSON.parse(g.localStorage.getItem(KEY) || '{}') }; } catch (_) { return { ...PADRAO }; }
  }
  function salvar(c) { try { g.localStorage.setItem(KEY, JSON.stringify({ ...config(), ...c })); } catch (_) {} }

  const status = { estado: 'desligado', msg: '', ultimaLeitura: null, ultimaMudanca: null, registros: 0, erros: 0, ms: 0, total: 0 };
  const listeners = new Set();
  function set(p) {
    Object.assign(status, p);
    for (const fn of listeners) try { fn(status); } catch (e) { console.error(e); }
  }

  async function pedir(caminho, limiteMs) {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const t = setTimeout(() => ctl && ctl.abort(), limiteMs);
    try {
      const r = await g.fetch(`http://127.0.0.1:${config().porta}${caminho}`, { cache: 'no-store', signal: ctl ? ctl.signal : undefined });
      let b = null;
      try { b = await r.json(); } catch (_) {}
      if (!r.ok) throw new Error((b && b.erro) || `Erro ${r.status} na ponte.`);
      return b;
    } catch (e) {
      if (e && e.name === 'AbortError') throw new Error('A ponte demorou demais para responder.');
      if (e instanceof TypeError) throw new Error('Ponte WMS não encontrada neste computador. Confira se ela está instalada e se o navegador tem permissão para acessar a rede local.');
      throw e;
    } finally {
      clearTimeout(t);
    }
  }

  /** Converte a resposta da ponte (colunas + linhas) em registros, com a mesma validação da importação manual. */
  function paraRegistros(d) {
    if (!d || !Array.isArray(d.colunas) || !Array.isArray(d.linhas)) throw new Error('Resposta da ponte em formato inesperado.');
    const raw = [d.colunas, ...d.linhas];
    const sheet = { name: 'WMS', raw, text: raw.map((r) => r.map((v) => U.cellText(v))) };
    const det = RF.mapping.detect([sheet], RF.mapping.STOCK_FIELDS);
    const falta = det ? RF.mapping.missingRequired(det.map, RF.mapping.STOCK_FIELDS) : RF.mapping.STOCK_FIELDS.filter((f) => f.required);
    if (falta.length) throw new Error('A consulta do WMS não traz: ' + falta.map((f) => f.label).join(', ') + '.');
    const v = RF.validate.validateStock(sheet, det.headerRow, det.map);
    if (!v.records.length) throw new Error('A consulta do WMS não trouxe nenhum registro do pulmão. Nada foi alterado.');
    return v;
  }

  /** Assinatura dos dados: muda quando qualquer informação do estoque muda. */
  const assinatura = (recs) => JSON.stringify((recs || []).map((r) => [r.endereco, r.codigo, r.lote, r.validade, r.sequencia, r.estoque, r.descricao, r.fornecedor, r.classificacao, r.grupo]));

  let rodando = null;
  /** Lê da ponte e aplica se houver mudança. */
  function atualizar() {
    if (rodando) return rodando;
    rodando = (async () => {
      set({ estado: 'lendo' });
      try {
        const d = await pedir('/dados', 150000);
        const v = paraRegistros(d);
        const mudou = assinatura(v.records) !== assinatura(RF.store.state.stock);
        let novo = false;
        if (mudou) {
          novo = await RF.store.applyWms({
            records: v.records, descartadas: v.errors, usuario: (RF.auth && RF.auth.current && RF.auth.current()) || '',
            ignorados: { ...v.ignored, rua07: v.rua07, alturaInexistente: v.alturaInexistente.length, semSequencia: v.hasSeq ? 0 : v.semSequencia },
          });
        }
        const agora = new Date().toISOString();
        set({ estado: 'ok', msg: '', ultimaLeitura: agora, ...(mudou ? { ultimaMudanca: agora } : {}), registros: v.records.length, erros: v.errors.length, ms: Number(d.ms) || 0, total: Number(d.total) || 0 });
        if (mudou && g.document) g.document.dispatchEvent(new CustomEvent('rf-dados', { detail: { origem: 'wms', novo } }));
        return { mudou, novo, registros: v.records.length, erros: v.errors.length };
      } catch (e) {
        set({ estado: 'erro', msg: e.message });
        throw e;
      } finally {
        rodando = null;
      }
    })();
    return rodando;
  }

  async function testar() {
    const s = await pedir('/status', 8000);
    if (!s || s.app !== 'RIOSFARMA-PONTE') throw new Error('Outro programa respondeu na porta da ponte.');
    return s;
  }

  let timer = null;
  const ligado = () => config().ativo && RF.auth && RF.auth.current && RF.auth.current() && !RF.auth.isMobile();
  function agendar() {
    clearTimeout(timer);
    if (!ligado()) return;
    const seg = status.estado === 'erro' ? Math.max(30, config().intervalo) : Math.max(5, config().intervalo);
    timer = setTimeout(async () => { try { await atualizar(); } catch (_) {} agendar(); }, seg * 1000);
  }
  function start() {
    clearTimeout(timer);
    if (!ligado()) { set({ estado: 'desligado', msg: '' }); return; }
    atualizar().catch(() => {}).finally(agendar);
  }
  function stop() { clearTimeout(timer); timer = null; set({ estado: 'desligado', msg: '' }); }
  function ativar(on, intervalo) {
    salvar({ ativo: !!on, ...(intervalo ? { intervalo: Number(intervalo) } : {}) });
    if (on) start(); else stop();
  }

  RF.wms = { config, ativar, start, stop, atualizar, testar, paraRegistros, status, INTERVALOS, onStatus: (fn) => listeners.add(fn), offStatus: (fn) => listeners.delete(fn) };
})(typeof window !== 'undefined' ? window : globalThis);
