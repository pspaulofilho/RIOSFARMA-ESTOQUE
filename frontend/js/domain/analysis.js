/* RIOSFARMA — Análise do estoque (fonte única de regras de ocupação, vazios, irregularidades).
 * Função pura: recebe o estado e devolve todos os indicadores. Dashboard, mapas e consultas
 * usam exclusivamente este resultado, garantindo a mesma regra física e de vazio em todo o sistema. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const P = RF.physical;
  const U = RF.util;

  const VALIDITY_MONTHS = 14;

  const isPositive = (r) => Number(r.estoque) > 0;
  const validSeq = (s) => Number.isInteger(s) && s >= 1;

  /** Sequência 4+ com saldo positivo nas alturas 00–04. Sequência 3 nunca gera esta irregularidade. */
  function isSeqIrregular(r) {
    if (!isPositive(r) || !validSeq(r.sequencia) || r.sequencia < 4) return false;
    const p = P.parse(r.endereco);
    return !!p && p.alt <= 4;
  }

  function isControlledProduct(r, controlledCodes) {
    if (controlledCodes && Object.prototype.hasOwnProperty.call(controlledCodes, String(r.codigo))) return true;
    if (r.controlado === true) return true;
    const gtxt = U.upperNoAccent(r.grupo || '');
    return gtxt === 'CONTROLADO' || gtxt === 'CONTROLADOS';
  }

  /** Agrupa e soma por código dentro de um endereço (registros repetidos são somados). */
  function sumByCode(recs) {
    const m = new Map();
    for (const r of recs) {
      if (!isPositive(r)) continue;
      const k = String(r.codigo);
      const v = m.get(k) || { codigo: k, descricao: r.descricao || '', quantidade: 0, registros: 0 };
      v.quantidade += Number(r.estoque);
      v.registros++;
      if (!v.descricao && r.descricao) v.descricao = r.descricao;
      m.set(k, v);
    }
    return [...m.values()];
  }

  function emptyCategory(addr, fixed) {
    if (P.isControlledArea(addr)) return 'controlados';
    if (fixed[addr]) return 'fixos';
    return 'outros';
  }

  const CATEGORY_LABEL = { controlados: 'Área de controlados', fixos: 'Endereço fixo', outros: 'Demais endereços' };

  function analyze(state, opts) {
    opts = opts || {};
    const todayIso = opts.today || U.today();
    const stock = state.stock || [];
    const fixed = state.fixed || {};
    const blocked = state.blocked || {};
    const controlledCodes = state.controlledCodes || {};
    const hasImport = !!state.lastImport;

    // ---------- Classificação física dos registros ----------
    const op = []; // operacionais (todas as linhas, inclusive saldo zero)
    const rua07 = [];
    const invalidHeight = []; // alturas inexistentes (todas)
    const otherInvalid = [];
    for (const r of stock) {
      const c = P.classify(r.endereco);
      if (c === 'operacional') op.push(r);
      else if (c === 'rua07') rua07.push(r);
      else if (c === 'altura-inexistente') invalidHeight.push(r);
      else otherInvalid.push(r);
    }
    const invalidHeightPositive = invalidHeight.filter(isPositive);
    const opPositive = op.filter(isPositive);

    // ---------- Base física conhecida ----------
    const positions = new Set(P.specialPositions());
    for (const p of state.positions || []) positions.add(p);
    for (const r of op) positions.add(String(r.endereco).slice(0, 5));
    for (const a of Object.keys(fixed)) if (P.isOperational(a)) positions.add(a.slice(0, 5));
    const allAddrs = P.expandPositions([...positions]);

    // ---------- Por endereço ----------
    const byAddr = new Map();
    for (const a of allAddrs) byAddr.set(a, { endereco: a, registros: [], total: 0, produtos: new Set() });
    for (const r of op) {
      let e = byAddr.get(r.endereco);
      if (!e) byAddr.set(r.endereco, (e = { endereco: r.endereco, registros: [], total: 0, produtos: new Set() }));
      e.registros.push(r);
      if (isPositive(r)) {
        e.total += Number(r.estoque);
        e.produtos.add(String(r.codigo));
      }
    }

    // ---------- Irregularidades ----------
    const seqIrregular = opPositive.filter(isSeqIrregular);
    const seqIrregularAddrs = new Set(seqIrregular.map((r) => r.endereco));

    // Localizações em sequência 1 com saldo positivo, por código
    const seq1ByCode = new Map();
    for (const r of opPositive) {
      if (r.sequencia !== 1) continue;
      const k = String(r.codigo);
      let m = seq1ByCode.get(k);
      if (!m) seq1ByCode.set(k, (m = new Map()));
      m.set(r.endereco, (m.get(r.endereco) || 0) + Number(r.estoque));
    }
    const seq1Locations = (code) => {
      const m = seq1ByCode.get(String(code));
      if (!m) return [];
      return [...m.entries()].map(([endereco, quantidade]) => ({ endereco, quantidade })).sort((a, b) => (a.endereco < b.endereco ? -1 : 1));
    };

    const fixedEntries = Object.entries(fixed).map(([endereco, f]) => ({ endereco, ...f }));
    const fixedValid = fixedEntries.filter((f) => P.isOperational(f.endereco));
    const fixedInvalid = fixedEntries.filter((f) => !P.isOperational(f.endereco));

    const fixedStatus = []; // um item por fixo válido
    const fixedWrong = []; // produto incorreto no fixo
    for (const f of fixedValid) {
      const e = byAddr.get(f.endereco);
      const found = sumByCode(e ? e.registros : []);
      const expected = String(f.codigo);
      const expectedFound = found.find((x) => x.codigo === expected);
      const others = found.filter((x) => x.codigo !== expected);
      let status;
      if (!hasImport) status = 'sem-info';
      else if (others.length) status = 'incorreto';
      else if (expectedFound) status = 'correto';
      else status = 'vazio';
      const item = {
        endereco: f.endereco, codigo: expected, descricao: f.descricao || '', flowrack: f.flowrack || '', obs: f.obs || '',
        encontrados: found, esperadoPresente: !!expectedFound, quantidadeEsperado: expectedFound ? expectedFound.quantidade : 0, status,
      };
      fixedStatus.push(item);
      if (status === 'incorreto') {
        fixedWrong.push({ ...item, outros: others, localizacoesSeq1: seq1Locations(expected) });
      }
    }
    const fixedWithoutCorrect = fixedStatus.filter((f) => hasImport && !f.esperadoPresente);
    const fixedWrongAddrs = new Set(fixedWrong.map((f) => f.endereco));

    const controlledOutside = opPositive.filter((r) => isControlledProduct(r, controlledCodes) && !P.isControlledArea(r.endereco));
    const controlledOutsideAddrs = new Set(controlledOutside.map((r) => r.endereco));

    // ---------- Fora do endereço correto (lista por registro) ----------
    const outOfPlace = [];
    for (const f of fixedWrong) {
      for (const r of byAddr.get(f.endereco).registros) {
        if (!isPositive(r) || String(r.codigo) === f.codigo) continue;
        outOfPlace.push({ tipo: 'Produto incorreto no fixo', ...pick(r), detalhe: `Esperado ${f.codigo}${f.descricao ? ' — ' + f.descricao : ''}${f.esperadoPresente ? ' (também presente)' : ' (ausente)'}` });
      }
    }
    for (const r of controlledOutside) outOfPlace.push({ tipo: 'Controlado fora da área', ...pick(r), detalhe: 'Área permitida: Rua 03, alturas 03–06' });
    for (const r of opPositive) if (blocked[r.endereco]) outOfPlace.push({ tipo: 'Endereço bloqueado', ...pick(r), detalhe: 'Endereço marcado como bloqueado' });

    // ---------- Status por endereço ----------
    const addresses = [];
    for (const a of allAddrs) {
      const e = byAddr.get(a);
      const isFixed = !!fixed[a];
      const ctrlArea = P.isControlledArea(a);
      let status;
      if (!hasImport) status = 'sem-info';
      else if (e.total > 0) status = 'ocupado';
      else if (blocked[a]) status = 'bloqueado';
      else status = 'vazio';
      const irregular = seqIrregularAddrs.has(a) || fixedWrongAddrs.has(a) || controlledOutsideAddrs.has(a) || (status === 'ocupado' && !!blocked[a]);
      addresses.push({
        endereco: a, rua: a.slice(0, 2), status, irregular, fixo: isFixed, areaControlados: ctrlArea, bloqueado: !!blocked[a],
        total: e.total, produtos: [...e.produtos], registros: e.registros,
        categoria: status === 'vazio' ? emptyCategory(a, fixed) : null,
      });
    }
    const addrIndex = new Map(addresses.map((x) => [x.endereco, x]));

    const empties = addresses.filter((x) => x.status === 'vazio');
    const emptyCounts = { total: empties.length, controlados: 0, fixos: 0, outros: 0 };
    for (const x of empties) emptyCounts[x.categoria]++;

    // ---------- Validades ----------
    const limit = U.addMonths(todayIso, VALIDITY_MONTHS);
    const validity = [];
    let semValidade = 0;
    for (const r of opPositive) {
      if (!r.validade) { semValidade++; continue; }
      if (r.validade < todayIso) validity.push({ ...pick(r), situacao: 'Vencido', dias: U.daysBetween(todayIso, r.validade) });
      else if (r.validade <= limit) validity.push({ ...pick(r), situacao: 'A vencer', dias: U.daysBetween(todayIso, r.validade) });
    }

    // ---------- Lotes em vários endereços ----------
    const lotGroups = new Map();
    for (const r of opPositive) {
      const k = [r.codigo, r.lote || '', r.validade || ''].join('\u0001');
      let gr = lotGroups.get(k);
      if (!gr) lotGroups.set(k, (gr = { codigo: String(r.codigo), descricao: r.descricao || '', lote: r.lote || '', validade: r.validade || null, porEndereco: new Map(), total: 0 }));
      gr.porEndereco.set(r.endereco, (gr.porEndereco.get(r.endereco) || 0) + Number(r.estoque));
      gr.total += Number(r.estoque);
    }
    const multiLots = [];
    for (const gr of lotGroups.values()) {
      if (gr.porEndereco.size < 2) continue;
      const enderecos = [...gr.porEndereco.entries()].map(([endereco, quantidade]) => ({ endereco, quantidade })).sort((a, b) => (a.endereco < b.endereco ? -1 : 1));
      multiLots.push({ codigo: gr.codigo, descricao: gr.descricao, lote: gr.lote, validade: gr.validade, enderecos, qtdEnderecos: enderecos.length, total: gr.total });
    }

    // ---------- Totais ----------
    const units = opPositive.reduce((s, r) => s + Number(r.estoque), 0);
    const occupied = addresses.filter((x) => x.status === 'ocupado').length;
    const byStreet = {};
    for (const x of addresses) {
      const s = (byStreet[x.rua] = byStreet[x.rua] || { rua: x.rua, total: 0, ocupados: 0, vazios: 0, bloqueados: 0 });
      s.total++;
      if (x.status === 'ocupado') s.ocupados++;
      else if (x.status === 'vazio') s.vazios++;
      else if (x.status === 'bloqueado') s.bloqueados++;
    }

    const result = {
      today: todayIso, validityLimit: limit, hasImport,
      records: op, recordsPositive: opPositive, rua07, invalidHeight, invalidHeightPositive, otherInvalid,
      addresses, addrIndex, byStreet: Object.values(byStreet).sort((a, b) => (a.rua < b.rua ? -1 : 1)),
      streets: [...new Set(addresses.map((x) => x.rua))].sort(),
      empties, emptyCounts,
      seqIrregular, fixedStatus, fixedWrong, fixedWithoutCorrect, fixedInvalid, controlledOutside, outOfPlace,
      validity, semValidade, multiLots, units, occupied, seq1Locations,
      isControlledProduct: (r) => isControlledProduct(r, controlledCodes),
    };
    result.suggestions = RF.suggestions ? RF.suggestions.build(result, state) : [];
    return result;
  }

  function pick(r) {
    return {
      endereco: r.endereco, codigo: String(r.codigo), descricao: r.descricao || '', fornecedor: r.fornecedor || '', lote: r.lote || '',
      validade: r.validade || null, sequencia: r.sequencia == null ? null : r.sequencia, estoque: Number(r.estoque),
    };
  }

  RF.analysis = { analyze, isSeqIrregular, isControlledProduct, sumByCode, emptyCategory, CATEGORY_LABEL, VALIDITY_MONTHS, pick };
})(typeof window !== 'undefined' ? window : globalThis);
