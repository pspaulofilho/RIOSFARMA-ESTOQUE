/* RIOSFARMA — Estado da aplicação e operações persistentes.
 * Toda alteração passa por aqui: grava no IndexedDB (transação atômica) e depois atualiza a memória.
 * A análise é calculada uma vez por versão do estado (cache). */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const P = RF.physical;

  const SNAPSHOT_RETENTION = 40; // importações mais recentes que mantêm cópia restaurável do estoque
  const HORARIOS = 24; // das cópias mais recentes, quantas podem ser horários intermediários do mesmo dia (comparação por horário)
  const INTERVALO_HORARIO = 30 * 60000; // na atualização automática, guarda no máximo um horário a cada 30 minutos

  const state = {
    loaded: false, version: 0,
    users: [], fixed: {}, positions: [], blocked: {}, controlledCodes: {}, lastImport: null, stock: [], settings: {},
    flowrack: null, flowrackDono: {}, doca: null,
  };
  let manuais = {}; // controlados do cadastro; state.controlledCodes soma a eles os do Flowrack 05
  let cache = { version: -1, day: null, value: null };
  const listeners = new Set();

  /** Dono de cada endereço do flowrack (aprendido na primeira leitura) e controlados que vêm dele. */
  let aprendido = {};
  function conferirFlowrack() {
    if (aprendido.stock !== state.flowrack || aprendido.donos !== state.flowrackDono) {
      const r = RF.flowrack.aprender(state.flowrack && state.flowrack.stock, state.flowrackDono, state.fixed);
      state.flowrackDono = r.donos;
      aprendido = { stock: state.flowrack, donos: r.donos };
      // o coletor só lê: quem grava o cadastro é o computador
      if (r.novos && !(RF.auth && RF.auth.isMobile && RF.auth.isMobile())) RF.db.putKv('flowrackDono', r.donos).catch((e) => console.error(e));
    }
    state.controlledCodes = { ...RF.flowrack.controlados(state.flowrackDono), ...manuais };
  }

  function changed() {
    conferirFlowrack();
    state.version++;
    for (const fn of listeners) try { fn(); } catch (e) { console.error(e); }
  }

  async function load() {
    const kv = await RF.db.getAllKv();
    state.users = kv.users || [];
    state.fixed = kv.fixed || {};
    state.positions = kv.positions || [];
    state.blocked = kv.blocked || {};
    manuais = kv.controlledCodes || {};
    state.flowrack = kv.flowrack || null;
    state.flowrackDono = kv.flowrackDono || {};
    state.doca = kv.doca || null;
    state.lastImport = kv.lastImport || null;
    state.settings = kv.settings || {};
    state.migration = kv.migration || null;
    state.sugMarks = kv.sugMarks || null;
    state.feitos = kv.feitos || null;
    state.stock = (await RF.db.get('stock', 'current')) || [];
    state.loaded = true;
    changed();
  }

  function analysis() {
    const day = U.today();
    if (cache.version !== state.version || cache.day !== day) {
      cache = { version: state.version, day, value: RF.analysis.analyze(state, { today: day }) };
    }
    return cache.value;
  }

  function mergePositions(current, records) {
    const s = new Set(current);
    for (const r of records) if (P.isWellFormed(r.endereco) && !P.isExcludedStreet(r.endereco)) s.add(r.endereco.slice(0, 5));
    return [...s].sort();
  }

  /** Substitui integralmente o estoque (atômico). */
  async function applyImport({ records, arquivo, usuario, modelo, descartadas, ignorados, observacoes, origem, flowrack, doca }) {
    if (!Array.isArray(records) || !records.length) throw new Error('Nenhum registro válido para aplicar.');
    const positions = mergePositions(state.positions, records);
    const lastImport = {
      data: U.stamp(), arquivo, usuario, quantidade: records.length, modelo: modelo || '',
      errosDesconsiderados: (descartadas || []).length, unidades: records.reduce((s, r) => s + (Number(r.estoque) > 0 ? Number(r.estoque) : 0), 0),
      ignorados: ignorados || null, observacoes: observacoes || [], ...(origem ? { origem } : {}),
    };
    const entry = { ...lastImport, linhasDesconsideradas: descartadas || [], modo: 'substituição completa', snapshot: records };
    const flow = flowrack && flowrack.length ? { data: lastImport.data, stock: flowrack } : null;
    const dc = doca ? { data: lastImport.data, stock: doca } : null; // sem a informação, fica a última doca lida
    const id = await RF.db.tx(['kv', 'stock', 'imports'], async (t) => {
      if (dc) t.put('kv', dc, 'doca');
      if (flow) t.put('kv', flow, 'flowrack');
      t.put('stock', records, 'current');
      t.put('kv', positions, 'positions');
      t.put('kv', lastImport, 'lastImport');
      const r = t.add('imports', entry);
      r.onsuccess = () => t.setResult(r.result);
    });
    if (flow) state.flowrack = flow;
    if (dc) state.doca = dc;
    state.stock = records;
    state.positions = positions;
    state.lastImport = { ...lastImport, id };
    changed();
    pruneSnapshots().catch(() => {});
    return id;
  }

  /** Atualização automática pelo WMS. A primeira mudança do dia cria um relatório novo (histórico, marcas zeradas,
   *  como ao importar o arquivo do dia); as seguintes atualizam o relatório do dia no lugar: o histórico não cresce
   *  e as marcas de Feito e Ignorar continuam valendo. Devolve true quando criou relatório novo. */
  async function applyWms({ records, descartadas, ignorados, usuario, arquivo, modelo, flowrack, doca }) {
    if (!Array.isArray(records) || !records.length) throw new Error('Nenhum registro válido para aplicar.');
    const li = state.lastImport;
    const mesmoDia = li && li.origem === 'wms' && li.id != null && U.today(new Date(li.data)) === U.today();
    if (!mesmoDia) {
      const id = await applyImport({ records, arquivo: arquivo || 'WMS (atualização automática)', usuario, modelo: modelo || 'WMS — atualização automática', descartadas, ignorados, origem: 'wms', flowrack, doca });
      await RF.db.putKv('lastImport', { ...state.lastImport, id });
      return true;
    }
    const positions = mergePositions(state.positions, records);
    const upd = {
      ...li, atualizadoEm: U.stamp(), quantidade: records.length, atualizacoes: (li.atualizacoes || 0) + 1,
      unidades: records.reduce((s, r) => s + (Number(r.estoque) > 0 ? Number(r.estoque) : 0), 0),
      errosDesconsiderados: (descartadas || []).length, ignorados: ignorados || null,
    };
    const entry = await RF.db.get('imports', li.id);
    const flow = flowrack && flowrack.length ? { data: upd.atualizadoEm, stock: flowrack } : null;
    const dc = doca ? { data: upd.atualizadoEm, stock: doca } : null;
    // guarda como estava antes desta mudança, para comparar por horário
    const ultimo = Math.max(0, ...(await listImports()).filter((x) => x.parcial).map(quando));
    let horario = null;
    if (entry && entry.snapshot && quando(entry) - ultimo >= INTERVALO_HORARIO) { horario = { ...entry, data: entry.atualizadoEm || entry.data, parcial: true }; delete horario.id; delete horario.atualizadoEm; }
    await RF.db.tx(['kv', 'stock', 'imports'], (t) => {
      if (horario) t.add('imports', horario);
      if (dc) t.put('kv', dc, 'doca');
      if (flow) t.put('kv', flow, 'flowrack');
      t.put('stock', records, 'current');
      t.put('kv', positions, 'positions');
      t.put('kv', upd, 'lastImport');
      if (entry) t.put('imports', { ...entry, quantidade: upd.quantidade, unidades: upd.unidades, errosDesconsiderados: upd.errosDesconsiderados, atualizadoEm: upd.atualizadoEm, atualizacoes: upd.atualizacoes, linhasDesconsideradas: descartadas || [], snapshot: entry.snapshot ? records : entry.snapshot });
    });
    if (flow) state.flowrack = flow;
    if (dc) state.doca = dc;
    state.stock = records;
    state.positions = positions;
    state.lastImport = upd;
    changed();
    if (horario) pruneSnapshots().catch(() => {});
    return false;
  }

  /** Momento dos dados de uma importação. */
  const quando = (x) => Date.parse(x.atualizadoEm || x.data) || 0;
  async function listImports() {
    const all = await RF.db.getAll('imports');
    return all.sort((a, b) => quando(b) - quando(a) || b.id - a.id);
  }

  async function pruneSnapshots() {
    const all = await listImports();
    const com = all.filter((x) => x.snapshot);
    const velhos = com.slice(HORARIOS).filter((x) => x.parcial); // horários intermediários antigos: fica só o último do dia
    const old = com.filter((x) => !x.parcial).slice(SNAPSHOT_RETENTION);
    if (!old.length && !velhos.length) return;
    await RF.db.tx(['imports'], (t) => {
      for (const x of velhos) t.del('imports', x.id);
      for (const x of old) t.put('imports', { ...x, snapshot: null, snapshotRemovido: true });
    });
  }

  /** Restaura somente o estoque de uma importação anterior (cadastro fixo preservado). */
  async function restoreImport(id, usuario) {
    const entry = await RF.db.get('imports', id);
    if (!entry || !Array.isArray(entry.snapshot)) throw new Error('Esta importação não possui cópia restaurável do estoque.');
    const records = entry.snapshot;
    return applyImport({
      records, arquivo: `Restauração da importação nº ${id} (${entry.arquivo || ''})`, usuario, modelo: 'restauração',
      descartadas: [], observacoes: [`Estoque restaurado a partir da importação de ${U.fmtDateTime(entry.data)}. Cadastro fixo preservado.`],
    });
  }

  async function saveKv(key, value) {
    await RF.db.putKv(key, value);
    state[key] = value;
    if (key === 'feitos' && cache.version === state.version) cache.version++; // não altera a análise: evita recalcular no coletor
    changed();
  }

  async function saveFixed(fixed) {
    const positions = [...new Set([...state.positions, ...Object.keys(fixed).filter((a) => P.isOperational(a)).map((a) => a.slice(0, 5))])].sort();
    await RF.db.tx(['kv'], (t) => {
      t.put('kv', fixed, 'fixed');
      t.put('kv', positions, 'positions');
    });
    state.fixed = fixed;
    state.positions = positions;
    changed();
  }

  /* Sugestões marcadas como feitas/ignoradas: valem somente para o relatório atual. */
  const importRef = () => (state.lastImport ? state.lastImport.data : '');
  function sugMarks() {
    const m = state.sugMarks;
    return m && m.ref === importRef() ? m.marks || {} : {};
  }
  async function setSugMark(key, value) {
    const marks = { ...sugMarks() };
    if (value) marks[key] = { estado: value, em: U.stamp(), usuario: RF.auth && RF.auth.current ? RF.auth.current() : '' };
    else delete marks[key];
    await saveKv('sugMarks', { ref: importRef(), marks });
  }
  /* Movimentações feitas, marcadas no coletor e mostradas também no computador. Ficam separadas das demais marcas porque
   * vão para uma tabela própria da nuvem. { ref, marks: { chave: {feito, em, por, pend} } }; pend = falta enviar. */
  function feitos() {
    const f = state.feitos;
    return f && f.ref === importRef() ? f.marks || {} : {};
  }
  async function setFeito(key, feito) {
    const marks = { ...feitos(), [key]: { feito: !!feito, em: U.stamp(), por: RF.auth && RF.auth.current ? RF.auth.current() || '' : '', pend: true } };
    await saveKv('feitos', { ref: importRef(), marks });
  }
  /** Junta as marcas vindas da nuvem; a marca local ainda não enviada e mais recente prevalece. */
  async function mergeFeitos(ref, rows) {
    if (ref !== importRef()) return false;
    const marks = { ...feitos() };
    let mudou = false;
    for (const r of rows) {
      const l = marks[r.chave];
      if (l && l.pend && Date.parse(l.em) >= Date.parse(r.em)) continue;
      if (l && !l.pend && l.feito === !!r.feito && Date.parse(l.em) === Date.parse(r.em)) continue;
      marks[r.chave] = { feito: !!r.feito, em: r.em, por: r.por || '' };
      mudou = true;
    }
    if (mudou) await saveKv('feitos', { ref, marks });
    return mudou;
  }
  /** Retira o "falta enviar" das marcas enviadas (se não mudaram durante o envio). */
  async function feitosEnviados(ref, sent) {
    const f = state.feitos;
    if (!f || f.ref !== ref) return;
    const marks = { ...f.marks };
    for (const [k, em] of sent) if (marks[k] && marks[k].em === em) { marks[k] = { ...marks[k] }; delete marks[k].pend; }
    await saveKv('feitos', { ref, marks });
  }
  /** Todas as marcas do relatório atual: ignoradas (computador) e feitas (coletor). */
  function allMarks() {
    const out = {};
    for (const [k, v] of Object.entries(feitos())) if (v.feito) out[k] = { estado: 'feita', em: v.em, usuario: v.por };
    return Object.assign(out, sugMarks());
  }
  function pendingSuggestions(an) {
    const m = allMarks();
    return (an || analysis()).suggestions.filter((s) => !m[RF.suggestions.keyOf(s)]);
  }

  /** Substitui os dados pelos recebidos da nuvem (coletor). Contas, senhas e histórico deste aparelho não mudam. */
  async function replaceFromCloud(d) {
    const kvKeys = ['fixed', 'positions', 'blocked', 'controlledCodes', 'lastImport', 'sugMarks', 'flowrack', 'flowrackDono', 'doca'];
    const def = { fixed: {}, positions: [], blocked: {}, controlledCodes: {}, lastImport: null, sugMarks: null, flowrack: null, flowrackDono: {}, doca: null };
    await RF.db.tx(['kv', 'stock'], (t) => {
      for (const k of kvKeys) t.put('kv', d[k] == null ? def[k] : d[k], k);
      t.put('stock', Array.isArray(d.stock) ? d.stock : [], 'current');
    });
    for (const k of kvKeys) state[k] = d[k] == null ? def[k] : d[k];
    manuais = state.controlledCodes;
    state.stock = Array.isArray(d.stock) ? d.stock : [];
    changed();
  }

  /* Análises das importações anteriores (a partir das cópias guardadas), para comparação e evolução. */
  const histCache = new Map();
  function analyzeImport(x) {
    const day = U.today();
    const k = `${x.id}|${quando(x)}|${day}|${JSON.stringify(state.fixed).length}|${Object.keys(state.controlledCodes).length}`;
    if (histCache.size > 60) histCache.clear();
    if (!histCache.has(k)) histCache.set(k, RF.analysis.analyze({ ...state, stock: x.snapshot }, { today: day }));
    return histCache.get(k);
  }
  const withSnapshot = async (n) => (await listImports()).filter((x) => Array.isArray(x.snapshot) && !x.parcial).slice(0, n);
  async function recentAnalyses(n) {
    return (await withSnapshot(n)).map((x) => ({ id: x.id, data: x.data, arquivo: x.arquivo, an: analyzeImport(x) }));
  }
  const resumoImport = (x) => RF.compare.resumo(analyzeImport(x), x);

  /** Grava só os do cadastro; os do Flowrack 05 são somados a cada leitura. */
  async function saveControlled(codes) {
    const cad = Object.fromEntries(Object.entries(codes).filter(([, v]) => !v || v.origem !== RF.flowrack.ORIGEM));
    await RF.db.putKv('controlledCodes', cad);
    manuais = cad;
    changed();
  }
  /** Aceita outro produto como o correto de um endereço do flowrack (troca feita de propósito). */
  const trocarDono = (endereco, codigo, descricao) => saveKv('flowrackDono', { ...state.flowrackDono, [endereco]: { codigo: String(codigo), descricao: descricao || '' } });
  const saveUsers = (users) => saveKv('users', users);
  const saveSettings = (s) => saveKv('settings', { ...state.settings, ...s });

  /* ---------------- Backup e restauração ---------------- */
  async function buildBackup() {
    const kv = await RF.db.getAllKv();
    delete kv.wmsArquivo; // permissão de leitura do arquivo do Excel: só vale neste navegador
    const stock = (await RF.db.get('stock', 'current')) || [];
    const imports = await RF.db.getAll('imports');
    return { app: 'RIOSFARMA', tipo: 'backup-completo', formato: 2, criadoEm: U.stamp(), banco: RF.db.name, kv, stock, imports };
  }

  /** Valida um backup e devolve um resumo. Aceita backups desta versão e do sistema anterior. */
  function inspectBackup(obj) {
    if (!obj || typeof obj !== 'object') throw new Error('Arquivo de backup inválido.');
    if (obj.app === 'RIOSFARMA' && obj.tipo === 'backup-completo') {
      if (!obj.kv || !Array.isArray(obj.stock) || !Array.isArray(obj.imports)) throw new Error('Backup incompleto: faltam dados obrigatórios.');
      if (!Array.isArray(obj.kv.users) || !obj.kv.users.length) throw new Error('Backup sem contas de acesso.');
      for (const u of obj.kv.users) if (!u.username || !u.salt || !u.hash) throw new Error('Backup com conta de acesso inválida.');
      return { tipo: 'atual', criadoEm: obj.criadoEm, usuarios: obj.kv.users.length, estoque: obj.stock.length, fixos: Object.keys(obj.kv.fixed || {}).length, historico: obj.imports.length, data: obj };
    }
    const legacy = obj.data && obj.data.users ? obj.data : obj; // backup antigo
    if (Array.isArray(legacy.users) && Array.isArray(legacy.stock)) {
      const m = RF.migrate.fromLegacy(legacy);
      if (!m.users.length) throw new Error('Backup antigo sem contas de acesso válidas.');
      return { tipo: 'sistema anterior', criadoEm: null, usuarios: m.users.length, estoque: m.stock.length, fixos: Object.keys(m.fixed).length, historico: m.imports.length, legacy: m };
    }
    throw new Error('O arquivo não é um backup do sistema RIOSFARMA.');
  }

  async function restoreBackup(info) {
    await RF.db.tx(['kv', 'stock', 'imports'], (t) => {
      t.clear('kv');
      t.clear('stock');
      t.clear('imports');
      if (info.data) {
        const d = info.data;
        for (const [k, v] of Object.entries(d.kv)) t.put('kv', v, k);
        t.put('kv', RF.migrate.normalizeUsers(d.kv.users), 'users');
        t.put('kv', RF.migrate.SCHEMA, 'schema');
        t.put('stock', d.stock, 'current');
        for (const i of d.imports) t.put('imports', i);
      } else {
        const m = info.legacy;
        t.put('kv', m.users, 'users');
        t.put('kv', m.fixed, 'fixed');
        t.put('kv', m.positions, 'positions');
        t.put('kv', m.blocked, 'blocked');
        t.put('kv', m.controlledCodes, 'controlledCodes');
        t.put('kv', m.lastImport, 'lastImport');
        t.put('kv', m.legacy, 'legacy');
        t.put('kv', RF.migrate.SCHEMA, 'schema');
        t.put('stock', m.stock, 'current');
        for (const i of m.imports) t.add('imports', i);
      }
    });
    await load();
  }

  RF.store = {
    state, load, analysis, applyImport, applyWms, listImports, restoreImport, saveFixed, saveControlled, trocarDono, quando, saveUsers, saveSettings,
    buildBackup, inspectBackup, restoreBackup, sugMarks, setSugMark, feitos, setFeito, mergeFeitos, feitosEnviados, allMarks, pendingSuggestions, pruneSnapshots, recentAnalyses, resumoImport, replaceFromCloud, onChange: (fn) => listeners.add(fn), SNAPSHOT_RETENTION,
  };
})(typeof window !== 'undefined' ? window : globalThis);
