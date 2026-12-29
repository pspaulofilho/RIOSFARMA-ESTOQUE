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

  /** Alturas permitidas por sequência.
   *  Produtos não controlados: seq. 1 → 00–04 (nunca 05/06) · seq. 2 → todas · seq. 3 e 4 → 03 em diante ·
   *  seq. 5 → 04 em diante · seq. 6+ → somente 05 e 06.
   *  Produtos controlados: seq. 1 → nunca 05/06; demais sequências em qualquer altura. */
  function seqAllowed(seq, alt, controlled) {
    if (!validSeq(seq)) return true;
    if (seq === 1) return alt <= 4;
    if (controlled) return true;
    if (seq === 2) return true;
    if (seq <= 4) return alt >= 3;
    if (seq === 5) return alt >= 4;
    return alt >= 5;
  }
  const allowedHeights = (seq, controlled) => [0, 1, 2, 3, 4, 5, 6].filter((h) => seqAllowed(seq, h, controlled));

  /** Alerta de sequência: somente sequência 5 ou maior, com saldo positivo, na altura 04 ou abaixo,
   *  fora das alturas permitidas (seq. 5 em 00–03; seq. 6+ em 00–04). Produtos controlados não geram este alerta. */
  function isSeqIrregular(r, controlled) {
    if (!isPositive(r) || !validSeq(r.sequencia) || r.sequencia < 5 || controlled) return false;
    const p = P.parse(r.endereco);
    return !!p && p.alt <= 4 && !seqAllowed(r.sequencia, p.alt, false);
  }

  function isControlledProduct(r, controlledCodes) {
    if (controlledCodes && Object.prototype.hasOwnProperty.call(controlledCodes, String(r.codigo))) return true;
    if (r.controlado === true) return true;
    const gtxt = U.upperNoAccent(r.grupo || '');
    return gtxt === 'CONTROLADO' || gtxt === 'CONTROLADOS';
  }

  /** Faixas de validade: [chave, rótulo, cor, de, até, dias por extenso]. 6 e 14 meses são de calendário; os dias saem da data de referência. */
  function validityRanges(todayIso) {
    const dias = (m) => U.daysBetween(todayIso, U.addMonths(todayIso, m));
    const d6 = dias(6), d14 = dias(VALIDITY_MONTHS);
    return [
      ['venc', '✖ Vencido', 'red', -Infinity, -1, ''],
      ['30', 'Vence em até 30 dias', 'red', 0, 30, ''],
      ['60', '31 a 60 dias', 'orange', 31, 60, ''],
      ['90', '61 a 90 dias', 'orange', 61, 90, ''],
      ['6m', '91 dias a 6 meses', 'blue', 91, d6, `91 a ${d6} dias`],
      ['14m', `6 a ${VALIDITY_MONTHS} meses`, 'blue', d6 + 1, d14, `${d6 + 1} a ${d14} dias`],
    ];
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
    const controlledCodes = state.controlledCodes || {};
    const hasImport = !!state.lastImport;
    const isCtrl = (r) => isControlledProduct(r, controlledCodes);

    // ---------- Classificação física dos registros ----------
    const op = []; // operacionais (todas as linhas, inclusive saldo zero)
    const rua07 = [];
    const outsideMap = []; // fora do mapa do pulmão (guardados, não exibidos nas consultas)
    for (const r of stock) {
      const c = P.classify(r.endereco);
      if (c === 'operacional') op.push(r);
      else if (c === 'rua07') rua07.push(r);
      else outsideMap.push(r);
    }
    const opPositive = op.filter(isPositive);
    // Para exibição: o código é controlado se o cadastro ou algum registro dele indicar
    const ctrlCodes = new Set(Object.keys(controlledCodes));
    for (const r of stock) if (isCtrl(r)) ctrlCodes.add(String(r.codigo));

    // ---------- Base física: mapa completo do pulmão ----------
    const allAddrs = P.allAddresses();

    // ---------- Por endereço ----------
    const byAddr = new Map();
    for (const a of allAddrs) byAddr.set(a, { endereco: a, registros: [], total: 0, produtos: new Set() });
    for (const r of op) {
      const e = byAddr.get(r.endereco);
      e.registros.push(r);
      if (isPositive(r)) {
        e.total += Number(r.estoque);
        e.produtos.add(String(r.codigo));
      }
    }

    // ---------- Vínculos fixos por código ----------
    const fixedEntries = Object.entries(fixed).map(([endereco, f]) => ({ endereco, ...f }));
    const fixedValid = fixedEntries.filter((f) => P.isOperational(f.endereco));
    const fixedInvalid = fixedEntries.filter((f) => !P.isOperational(f.endereco));
    const fixedByCode = new Map();
    for (const f of fixedValid) {
      const k = String(f.codigo);
      if (!fixedByCode.has(k)) fixedByCode.set(k, []);
      fixedByCode.get(k).push(f.endereco);
    }
    for (const v of fixedByCode.values()) v.sort();
    const fixedOf = (code) => fixedByCode.get(String(code)) || [];
    const isOwnFixed = (r) => !!fixed[r.endereco] && String(fixed[r.endereco].codigo) === String(r.codigo);
    /** Produto no endereço fixo de outro, tendo fixo próprio: devolve os fixos corretos dele (senão, lista vazia). */
    const fixoCerto = (r) => (fixed[r.endereco] && P.isOperational(r.endereco) && !isOwnFixed(r) ? fixedOf(r.codigo) : []);

    // ---------- Palete fechado: endereço com um único produto com saldo ----------
    const isClosedAddr = (addr) => { const e = byAddr.get(addr); return !!e && e.produtos.size === 1; };
    const isClosedPallet = (r) => isPositive(r) && isClosedAddr(r.endereco);

    // ---------- Irregularidades de sequência ----------
    const seqIrregular = opPositive.filter((r) => isSeqIrregular(r, isCtrl(r)));
    const seqIrregularAddrs = new Set(seqIrregular.map((r) => r.endereco));
    // Sequência 1 nas alturas 05/06 (também é alerta)
    const seq1High = opPositive.filter((r) => r.sequencia === 1 && P.parse(r.endereco).alt >= 5);
    const seq1HighAddrs = new Set(seq1High.map((r) => r.endereco));
    // Palete fechado em altura irregular (sequência 1 em 05/06 ou sequência 5+ baixa)
    const closedIrregular = [...seq1High, ...seqIrregular].filter(isClosedPallet).sort((a, b) => (a.endereco < b.endereco ? -1 : 1));

    // Localizações do produto com saldo, por código (agrupadas por endereço, lote e sequência)
    const locByCode = new Map();
    for (const r of opPositive) {
      const k = String(r.codigo);
      let m = locByCode.get(k);
      if (!m) locByCode.set(k, (m = new Map()));
      const lk = [r.endereco, r.lote || '', r.sequencia == null ? '' : r.sequencia].join('|');
      const v = m.get(lk);
      if (v) v.quantidade += Number(r.estoque);
      else m.set(lk, { ...pick(r), quantidade: Number(r.estoque) });
    }
    const bySeqAddr = (a, b) => (a.sequencia ?? 99) - (b.sequencia ?? 99) || (a.endereco < b.endereco ? -1 : a.endereco > b.endereco ? 1 : 0);
    /** Todos os locais do produto com saldo (sequência, lote e quantidade), em ordem de sequência. */
    const productLocations = (code) => [...(locByCode.get(String(code)) || new Map()).values()].sort(bySeqAddr);
    /** Locais em sequência 1, por endereço, com os lotes. */
    const seq1Locations = (code) => {
      const m = new Map();
      for (const l of productLocations(code)) {
        if (l.sequencia !== 1) continue;
        const v = m.get(l.endereco) || { endereco: l.endereco, quantidade: 0, lotes: [] };
        v.quantidade += l.quantidade;
        if (l.lote && !v.lotes.includes(l.lote)) v.lotes.push(l.lote);
        m.set(l.endereco, v);
      }
      return [...m.values()].sort((a, b) => (a.endereco < b.endereco ? -1 : 1));
    };

    const distScore = (addr, target) => {
      const p = P.parse(addr), t = P.parse(target);
      return (p.rua === t.rua ? 0 : 1000 + Math.abs(p.rua - t.rua) * 100) + Math.abs(p.pos - t.pos) * 2 + Math.abs(p.alt - t.alt) * 0.1;
    };

    /** Onde pegar o produto correto para um endereço fixo: menor sequência disponível (1, depois 2, 3…).
     *  Nunca usa outro endereço fixo do próprio produto. Na mesma sequência, vale a maior quantidade; no empate,
     *  as alturas 05/06 da sequência 1 (que também precisam descer) e depois o mais próximo. */
    function correctSource(code, target) {
      const own = new Set(fixedOf(code));
      const cands = productLocations(code).filter((l) => !own.has(l.endereco) && l.endereco !== target);
      if (!cands.length) return null;
      const seq = Math.min(...cands.map((l) => l.sequencia ?? 99));
      const desempate = (l) => (seq === 1 && P.parse(l.endereco).alt >= 5 ? 0 : 100000) + distScore(l.endereco, target);
      const best = cands.filter((l) => (l.sequencia ?? 99) === seq).sort((a, b) => b.quantidade - a.quantidade || desempate(a) - desempate(b))[0];
      return { ...best, tipo: 'correto' };
    }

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
        localizacoes: [], origemSugerida: null,
      };
      if (hasImport && !expectedFound) {
        const own = new Set(fixedOf(expected));
        item.localizacoes = productLocations(expected).filter((l) => l.endereco !== f.endereco && !own.has(l.endereco));
        item.origemSugerida = correctSource(expected, f.endereco);
        // Demais locais do produto do fixo: todos os de sequência 1 e todos os de sequência 2, com a quantidade
        const o = item.origemSugerida;
        const rest = item.localizacoes.filter((l) => !o || o.tipo === 'temporario' || l.endereco !== o.endereco || l.lote !== o.lote);
        // 2ª opção: mesmo produto, lote, validade e sequência em outro endereço, da maior para a menor quantidade
        const igual = (l) => !!o && o.tipo === 'correto' && l.lote === o.lote && (l.validade || '') === (o.validade || '') && l.sequencia === o.sequencia;
        item.segundaOpcao = rest.filter(igual).sort((a, b) => b.quantidade - a.quantidade || (a.endereco < b.endereco ? -1 : 1));
        item.outrosLocais = rest.filter((l) => (l.sequencia === 1 || l.sequencia === 2) && !igual(l))
          .sort((a, b) => a.sequencia - b.sequencia || b.quantidade - a.quantidade || (a.endereco < b.endereco ? -1 : 1));
      }
      fixedStatus.push(item);
      if (status === 'incorreto') fixedWrong.push({ ...item, outros: others, localizacoesSeq1: seq1Locations(expected) });
    }
    const fixedEmpty = fixedStatus.filter((f) => f.status === 'vazio');

    // Fixo vazio sem o produto correto em nenhum local: sugerir, por enquanto, outro produto em sequência 1
    // nas alturas 05/06 (que precisa descer de qualquer forma). Cada registro é sugerido uma única vez.
    {
      const waiting = new Set(fixedEmpty.filter((f) => f.origemSugerida).map((f) => f.codigo));
      const used = new Set();
      const pool = opPositive.filter((r) => r.sequencia === 1 && P.parse(r.endereco).alt >= 5 && !isOwnFixed(r) && !waiting.has(String(r.codigo)) && !fixedOf(r.codigo).some((a) => fixedEmpty.some((f) => f.endereco === a)));
      for (const f of fixedEmpty) {
        if (f.origemSugerida) continue;
        const alt = P.parse(f.endereco).alt;
        const area = P.isControlledArea(f.endereco);
        let best = null, bestScore = Infinity;
        for (const r of pool) {
          const k = [r.endereco, r.codigo, r.lote].join('|');
          if (used.has(k) || !seqAllowed(1, alt, isCtrl(r)) || isCtrl(r) !== area) continue;
          const score = (isClosedAddr(r.endereco) ? 0 : 50000) + distScore(r.endereco, f.endereco);
          if (score < bestScore) { bestScore = score; best = r; }
        }
        if (best) {
          used.add([best.endereco, best.codigo, best.lote].join('|'));
          f.origemSugerida = { ...pick(best), quantidade: Number(best.estoque), tipo: 'temporario', paleteFechado: isClosedAddr(best.endereco) };
        }
      }
    }
    const fixedWithoutCorrect = fixedStatus.filter((f) => hasImport && !f.esperadoPresente);
    const fixedWrongAddrs = new Set(fixedWrong.map((f) => f.endereco));

    // Controlado fora da área (o próprio endereço fixo do produto não é considerado irregular)
    const controlledOutside = opPositive.filter((r) => isCtrl(r) && !P.isControlledArea(r.endereco) && !isOwnFixed(r));
    const controlledOutsideAddrs = new Set(controlledOutside.map((r) => r.endereco));

    // ---------- Fora do endereço correto (lista por registro) ----------
    const outOfPlace = [];
    for (const f of fixedWrong) {
      for (const r of byAddr.get(f.endereco).registros) {
        if (!isPositive(r) || String(r.codigo) === f.codigo) continue;
        const certos = fixoCerto(r);
        outOfPlace.push({ tipo: 'Produto incorreto no fixo', ...pick(r), fixosCorretos: certos, detalhe: `${certos.length ? `Endereço fixo errado: o fixo correto deste produto é ${certos.join(', ')}. ` : ''}Esperado ${f.codigo}${f.descricao ? ' — ' + f.descricao : ''}${f.esperadoPresente ? ' (também presente)' : ' (ausente)'}` });
      }
    }
    for (const r of controlledOutside) outOfPlace.push({ tipo: 'Controlado fora da área', ...pick(r), detalhe: 'Área permitida: Rua 03, alturas 02–06' });

    // ---------- Status por endereço ----------
    const addresses = [];
    for (const a of allAddrs) {
      const e = byAddr.get(a);
      const isFixed = !!fixed[a];
      let status;
      if (!hasImport) status = 'sem-info';
      else if (e.total > 0) status = 'ocupado';
      else status = 'vazio';
      const irregular = seqIrregularAddrs.has(a) || seq1HighAddrs.has(a) || fixedWrongAddrs.has(a) || controlledOutsideAddrs.has(a);
      addresses.push({
        endereco: a, rua: a.slice(0, 2), status, irregular, fixo: isFixed, areaControlados: P.isControlledArea(a),
        temControlado: [...e.produtos].some((c) => ctrlCodes.has(c)),
        total: e.total, produtos: [...e.produtos], registros: e.registros, paleteFechado: e.produtos.size === 1,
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

    // ---------- Mesmo lote em vários endereços: mesmo código, lote, validade e sequência ----------
    const lotGroups = new Map();
    for (const r of opPositive) {
      const seq = r.sequencia == null ? '' : r.sequencia;
      const k = [r.codigo, r.lote || '', r.validade || '', seq].join('\u0001');
      let gr = lotGroups.get(k);
      if (!gr) lotGroups.set(k, (gr = { codigo: String(r.codigo), descricao: r.descricao || '', lote: r.lote || '', validade: r.validade || null, sequencia: r.sequencia == null ? null : r.sequencia, porEndereco: new Map(), total: 0 }));
      gr.porEndereco.set(r.endereco, (gr.porEndereco.get(r.endereco) || 0) + Number(r.estoque));
      gr.total += Number(r.estoque);
    }
    const multiLots = [];
    for (const gr of lotGroups.values()) {
      if (gr.porEndereco.size < 2) continue;
      const enderecos = [...gr.porEndereco.entries()].map(([endereco, quantidade]) => ({ endereco, quantidade })).sort((a, b) => (a.endereco < b.endereco ? -1 : 1));
      const fixos = fixedOf(gr.codigo);
      multiLots.push({ codigo: gr.codigo, descricao: gr.descricao, lote: gr.lote, validade: gr.validade, sequencia: gr.sequencia, enderecos, qtdEnderecos: enderecos.length, total: gr.total, enderecosFixos: fixos, temFixo: fixos.length > 0 });
    }

    // ---------- Sequência × altura (registros com saldo) ----------
    const seqHeight = new Map(); // rótulo → { seq, alturas[0..6]: {registros, unidades} }
    for (const r of opPositive) {
      if (!validSeq(r.sequencia)) continue;
      const lbl = r.sequencia >= 10 ? '10+' : String(r.sequencia);
      let row = seqHeight.get(lbl);
      if (!row) seqHeight.set(lbl, (row = { rotulo: lbl, seq: Math.min(r.sequencia, 10), alturas: Array.from({ length: 7 }, () => ({ registros: 0, unidades: 0 })) }));
      const c = row.alturas[P.parse(r.endereco).alt];
      c.registros++;
      c.unidades += Number(r.estoque);
    }
    const seqByHeight = [...seqHeight.values()].sort((a, b) => a.seq - b.seq);

    // ---------- Totais ----------
    const units = opPositive.reduce((s, r) => s + Number(r.estoque), 0);
    const occupied = addresses.filter((x) => x.status === 'ocupado').length;
    const byStreet = {};
    for (const x of addresses) {
      const s = (byStreet[x.rua] = byStreet[x.rua] || { rua: x.rua, total: 0, ocupados: 0, vazios: 0 });
      s.total++;
      if (x.status === 'ocupado') s.ocupados++;
      else if (x.status === 'vazio') s.vazios++;
    }

    // Ocupação por trecho de rua, separada por galpão
    const byTrecho = P.trechos().map((t) => {
      const l = addresses.filter((x) => P.noTrecho(t, x.endereco));
      return { ...t, total: l.length, ocupados: l.filter((x) => x.status === 'ocupado').length, vazios: l.filter((x) => x.status === 'vazio').length };
    });

    const result = {
      today: todayIso, validityLimit: limit, hasImport,
      records: op, recordsPositive: opPositive, rua07, outsideMap,
      addresses, addrIndex, byStreet: Object.values(byStreet).sort((a, b) => (a.rua < b.rua ? -1 : 1)), byTrecho,
      streets: [...new Set(addresses.map((x) => x.rua))].sort(),
      empties, emptyCounts,
      seqIrregular, fixedStatus, fixedEmpty, fixedWrong, fixedWithoutCorrect, fixedInvalid, controlledOutside, outOfPlace,
      validity, semValidade, multiLots, units, occupied, seq1High, closedIrregular, isClosedPallet, isClosedAddr, seqByHeight, seq1Locations, productLocations, fixedOf, fixoCerto,
      flowTrocados: RF.flowrack && state.flowrack ? RF.flowrack.trocados(state.flowrack.stock, state.flowrackDono) : [],
      isControlledProduct: isCtrl,
      isControlledCode: (c) => ctrlCodes.has(String(c)),
      isSeqIrregular: (r) => isSeqIrregular(r, isCtrl(r)),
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

  RF.analysis = { validityRanges, analyze, isSeqIrregular, seqAllowed, allowedHeights, isControlledProduct, sumByCode, emptyCategory, CATEGORY_LABEL, VALIDITY_MONTHS, pick };
})(typeof window !== 'undefined' ? window : globalThis);
