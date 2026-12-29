/* RIOSFARMA — Atualização automática com os dados do WMS (somente no computador). Três fontes:
 *  - "arquivo" (padrão): acompanha o arquivo do Excel que já atualiza com o WMS. Não instala nada: o navegador
 *    pede permissão de leitura uma vez, e cada vez que o Excel salva o arquivo os dados entram no sistema.
 *  - "ponte": pede os dados à Ponte WMS instalada neste computador (http://127.0.0.1:8765), que roda a mesma
 *    consulta somente leitura do relatório do Excel.
 *  - "portal": usa o mesmo serviço do Portal da Logística (http://127.0.0.1:4180/estoque), para o computador que já o tem.
 * Os dados passam pela mesma validação da importação manual.
 * Só aplica quando algo mudou: a primeira mudança do dia vira relatório novo no histórico; as seguintes
 * atualizam o relatório do dia (as marcas de Feito e Ignorar continuam valendo). */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const KEY = 'rf_wms';
  const PADRAO = { ativo: false, intervalo: 10, porta: 8765, fonte: 'arquivo', arquivoSig: '' };
  const URL_PORTAL = 'http://127.0.0.1:4180/estoque';
  const SEM_PORTAL = 'O serviço de WMS do portal não respondeu a este sistema. Ele precisa estar ligado neste computador, aceitar o endereço deste site, e o navegador precisa permitir o acesso à rede local. Se continuar assim, use a “Ponte WMS” ou o “Arquivo do Excel”.';
  const FONTES = ['arquivo', 'ponte', 'portal'];
  const INTERVALOS = [10, 30, 60, 300];

  function config() {
    try { return { ...PADRAO, ...JSON.parse(g.localStorage.getItem(KEY) || '{}') }; } catch (_) { return { ...PADRAO }; }
  }
  function salvar(c) { try { g.localStorage.setItem(KEY, JSON.stringify({ ...config(), ...c })); } catch (_) {} }

  const status = { estado: 'desligado', msg: '', ultimaLeitura: null, ultimaMudanca: null, registros: 0, erros: 0, ms: 0, total: 0, arquivo: '', salvoEm: null };
  const listeners = new Set();
  function set(p) {
    Object.assign(status, p);
    for (const fn of listeners) try { fn(status); } catch (e) { console.error(e); }
  }

  async function pedir(caminho, limiteMs, semResposta) {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const t = setTimeout(() => ctl && ctl.abort(), limiteMs);
    try {
      const r = await g.fetch(/^http/.test(caminho) ? caminho : `http://127.0.0.1:${config().porta}${caminho}`, { cache: 'no-store', signal: ctl ? ctl.signal : undefined });
      let b = null;
      try { b = await r.json(); } catch (_) {}
      if (!r.ok) throw new Error((b && b.erro) || `Erro ${r.status} no serviço do WMS.`);
      return b;
    } catch (e) {
      if (e && e.name === 'AbortError') throw new Error('O WMS demorou demais para responder. O sistema tenta de novo em seguida.');
      if (e instanceof TypeError) throw new Error(semResposta || 'O programa “Ponte WMS” não respondeu. Isso não quer dizer que falta o WMS: a Ponte é um programa à parte, que precisa ser instalado neste computador (botão “Baixar pasta”). Para não instalar nada, escolha “Arquivo do Excel”.');
      throw e;
    } finally {
      clearTimeout(t);
    }
  }

  /** Converte a resposta da ponte (colunas + linhas) em registros. */
  function paraRegistros(d) {
    if (!d || !Array.isArray(d.colunas) || !Array.isArray(d.linhas)) throw new Error('Resposta do WMS em formato inesperado.');
    const raw = [d.colunas, ...d.linhas];
    return validar([{ name: 'WMS', raw, text: raw.map((r) => r.map((v) => U.cellText(v))) }], 'A consulta do WMS');
  }

  /** Reconhece as colunas e valida as linhas, como na importação manual. */
  function validar(sheets, quem) {
    const det = RF.mapping.detect(sheets, RF.mapping.STOCK_FIELDS);
    const falta = det ? RF.mapping.missingRequired(det.map, RF.mapping.STOCK_FIELDS) : RF.mapping.STOCK_FIELDS.filter((f) => f.required);
    if (falta.length) throw new Error(quem + ' não traz: ' + falta.map((f) => f.label).join(', ') + '.');
    const v = RF.validate.validateStock(sheets[det.sheet], det.headerRow, det.map);
    if (!v.records.length) throw new Error(quem + ' não trouxe nenhum registro do pulmão. Nada foi alterado.');
    return v;
  }

  /** Assinatura dos dados: muda quando qualquer informação do estoque muda. */
  const assinatura = (recs) => JSON.stringify((recs || []).map((r) => [r.endereco, r.codigo, r.lote, r.validade, r.sequencia, r.estoque, r.descricao, r.fornecedor, r.classificacao, r.grupo]));

  /* ---------------- Arquivo do Excel ---------------- */
  const ARQ_KEY = 'wmsArquivo'; // guardado no banco deste navegador; não vai para backup nem para a nuvem
  let arq = null;
  let recusado = null; // { sig, msg }: versão do arquivo que não serviu; não é relida até o arquivo mudar
  const podeArquivo = () => typeof g.showOpenFilePicker === 'function';

  async function arquivo() {
    if (!arq) {
      const h = await RF.db.get('kv', ARQ_KEY).catch(() => null);
      if (h && typeof h.getFile === 'function') arq = h;
    }
    return arq;
  }
  /** Passa a acompanhar este arquivo. */
  async function usarArquivo(h) {
    arq = h;
    recusado = null;
    salvar({ arquivoSig: '' });
    set({ arquivo: h.name, salvoEm: null, estado: 'desligado', msg: '' });
    try { await RF.db.putKv(ARQ_KEY, h); } catch (_) { /* fica valendo só até fechar a página */ }
  }
  /** Abre a janela de escolha. Devolve false se a pessoa cancelar. */
  async function escolherArquivo() {
    if (!podeArquivo()) throw new Error('Este navegador não permite acompanhar um arquivo. Abra o sistema no Chrome ou no Edge do computador.');
    let h;
    try {
      [h] = await g.showOpenFilePicker({ id: 'riosfarma-wms', types: [{ description: 'Relatório do pulmão (Excel)', accept: { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx', '.xlsm'], 'application/vnd.ms-excel': ['.xls', '.xlsb'], 'text/csv': ['.csv'] } }] });
    } catch (e) {
      if (e && e.name === 'AbortError') return false;
      throw e;
    }
    await usarArquivo(h);
    return true;
  }

  /** Lê o arquivo se ele foi salvo desde a última vez. `gesto`: veio de um clique (pode pedir permissão e reler). */
  async function lerArquivo(gesto) {
    const h = await arquivo();
    if (!h) throw new Error('Escolha o arquivo do Excel que atualiza com o WMS.');
    if (h.queryPermission && (await h.queryPermission({ mode: 'read' })) !== 'granted') {
      if (!gesto || (await h.requestPermission({ mode: 'read' })) !== 'granted') {
        throw Object.assign(new Error('O navegador precisa da sua permissão para continuar lendo o arquivo. Clique em “Atualizar agora” e permita.'), { permissao: true });
      }
    }
    const ini = Date.now();
    let f;
    try {
      f = await h.getFile();
      const sig = [f.name, f.lastModified, f.size].join('|');
      const info = { arquivo: f.name, salvoEm: new Date(f.lastModified).toISOString() };
      if (!gesto && sig === config().arquivoSig) return { igual: true, info };
      if (!gesto && recusado && recusado.sig === sig) throw new Error(recusado.msg);
      const buf = await f.arrayBuffer(); // se o Excel estiver salvando, falha aqui e tenta de novo depois
      let v;
      try {
        const lido = await RF.readers.readFile({ name: f.name, arrayBuffer: async () => buf });
        v = validar(lido.sheets, 'O arquivo');
      } catch (e) { recusado = { sig, msg: e.message }; throw e; }
      return { v, info, sig, ms: Date.now() - ini, total: 0, nome: f.name };
    } catch (e) {
      if (e && e.name === 'NotFoundError') throw new Error('O arquivo não foi encontrado. Se ele mudou de pasta ou de nome, escolha de novo.');
      if (e && e.name === 'NotReadableError') throw new Error('O arquivo está sendo salvo ou está bloqueado. O sistema tenta de novo em seguida.');
      throw e;
    }
  }

  async function lerPonte() {
    const d = config().fonte === 'portal' ? await pedir(URL_PORTAL, 90000, SEM_PORTAL) : await pedir('/dados', 150000);
    return { v: paraRegistros(d), info: { arquivo: '', salvoEm: null }, ms: Number(d.ms) || 0, total: Number(d.total) || 0 };
  }

  let rodando = null;
  /** Lê da fonte escolhida e aplica se houver mudança. */
  function atualizar(opts) {
    if (rodando) return rodando;
    const gesto = !!(opts && opts.gesto);
    rodando = (async () => {
      if (config().fonte !== 'arquivo' || gesto) set({ estado: 'lendo' });
      try {
        const lido = config().fonte !== 'arquivo' ? await lerPonte() : await lerArquivo(gesto);
        if (lido.igual) {
          set({ estado: 'ok', msg: '', ultimaLeitura: new Date().toISOString(), ...lido.info });
          return { mudou: false, novo: false, registros: RF.store.state.stock.length, erros: 0 };
        }
        const v = lido.v;
        const flow = RF.store.state.flowrack;
        const mudou = assinatura(v.records) !== assinatura(RF.store.state.stock) || (v.flowrack.length > 0 && assinatura(v.flowrack) !== assinatura(flow && flow.stock))
          || (!!v.doca && (!RF.store.state.doca || assinatura(v.doca) !== assinatura(RF.store.state.doca.stock)));
        let novo = false;
        if (mudou) {
          novo = await RF.store.applyWms({
            records: v.records, flowrack: v.flowrack, doca: v.doca, descartadas: v.errors, usuario: (RF.auth && RF.auth.current && RF.auth.current()) || '',
            ...(lido.nome ? { arquivo: lido.nome, modelo: 'Arquivo do Excel — atualização automática' } : {}),
            ignorados: { ...v.ignored, rua07: v.rua07, alturaInexistente: v.alturaInexistente.length, semSequencia: v.hasSeq ? 0 : v.semSequencia },
          });
        }
        if (lido.sig) salvar({ arquivoSig: lido.sig });
        const agora = new Date().toISOString();
        set({ estado: 'ok', msg: '', ultimaLeitura: agora, ...(mudou ? { ultimaMudanca: agora } : {}), registros: v.records.length, erros: v.errors.length, ms: lido.ms, total: lido.total, ...lido.info });
        if (mudou && g.document) g.document.dispatchEvent(new CustomEvent('rf-dados', { detail: { origem: 'wms', novo } }));
        return { mudou, novo, registros: v.records.length, erros: v.errors.length };
      } catch (e) {
        set({ estado: e.permissao ? 'permissao' : 'erro', msg: e.message });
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
    const f = config().fonte;
    const minimo = f === 'portal' ? 60 : f === 'ponte' && status.estado === 'erro' ? 30 : 5; // o serviço do portal consulta o WMS a cada pedido
    const seg = Math.max(minimo, config().intervalo);
    timer = setTimeout(async () => { try { await atualizar(); } catch (_) {} agendar(); }, seg * 1000);
  }
  function start() {
    clearTimeout(timer);
    if (!ligado()) { set({ estado: 'desligado', msg: '' }); return; }
    atualizar().catch(() => {}).finally(agendar);
  }
  function stop() { pararEspera(); clearTimeout(timer); timer = null; set({ estado: 'desligado', msg: '' }); }
  function ativar(on, intervalo) {
    salvar({ ativo: !!on, ...(intervalo ? { intervalo: Number(intervalo) } : {}) });
    if (on) start(); else stop();
  }

  /** Vincula à Ponte: confere se responde, passa a usá-la e liga a atualização automática. */
  async function vincular() {
    const s = await testar();
    pararEspera();
    salvar({ fonte: 'ponte', ativo: true });
    start();
    return s;
  }
  let espera = null;
  function pararEspera() { clearTimeout(espera); espera = null; }
  /** Depois de baixar a pasta: espera a instalação terminar (até 30 min) e vincula sozinho. */
  function esperarPonte(aoVincular) {
    pararEspera();
    const fim = Date.now() + 30 * 60000;
    const tentar = async () => {
      if (config().fonte !== 'ponte' || !(RF.auth.current && RF.auth.current())) { pararEspera(); return; }
      try { const s = await vincular(); if (aoVincular) aoVincular(s); return; } catch (_) {}
      if (Date.now() < fim) espera = setTimeout(tentar, 5000);
    };
    espera = setTimeout(tentar, 5000);
  }

  /** Troca a fonte dos dados: 'arquivo' ou 'ponte'. */
  function usarFonte(f) {
    salvar({ fonte: FONTES.includes(f) ? f : 'arquivo' });
    set({ msg: '', ultimaLeitura: null, registros: 0, erros: 0, ms: 0, salvoEm: null });
    start();
  }

  RF.wms = { vincular, esperarPonte, usarFonte, arquivo, usarArquivo, escolherArquivo, podeArquivo, config, ativar, start, stop, atualizar, testar, paraRegistros, status, INTERVALOS, onStatus: (fn) => listeners.add(fn), offStatus: (fn) => listeners.delete(fn) };
})(typeof window !== 'undefined' ? window : globalThis);
