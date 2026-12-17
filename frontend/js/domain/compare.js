/* RIOSFARMA — Comparação entre dois relatórios: o estoque ficou mais perto ou mais longe do correto?
 * resumo(an): retrato compacto de um relatório.
 * comparar(anterior, atual): diferenças por indicador e por rua, e o que foi resolvido, surgiu ou continua. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});

  const TIPOS = ['Sequência 1 nas alturas 05/06', 'Sequência 5+ em altura irregular', 'Produto incorreto no fixo', 'Controlado fora da área', 'Endereço fixo vazio'];
  const FIXO_VAZIO = 4;

  function resumo(an, info) {
    const itens = []; // [tipo, endereço, código, produto, lote, sequência]
    const add = (t, list) => { for (const r of list) itens.push([t, r.endereco, String(r.codigo), r.descricao || '', t === FIXO_VAZIO ? '' : r.lote || '', t === FIXO_VAZIO || r.sequencia == null ? null : r.sequencia]); };
    add(0, an.seq1High);
    add(1, an.seqIrregular);
    add(2, an.outOfPlace.filter((r) => r.tipo === 'Produto incorreto no fixo'));
    add(3, an.controlledOutside);
    add(FIXO_VAZIO, an.fixedEmpty);
    // um registro com dois problemas conta uma vez só
    const rk = (r) => [r.endereco, r.codigo, r.lote || '', r.sequencia == null ? '' : r.sequencia].join('|');
    const ruins = new Set(itens.filter((i) => i[0] !== FIXO_VAZIO).map((i) => rk({ endereco: i[1], codigo: i[2], lote: i[4], sequencia: i[5] })));
    const registros = an.recordsPositive.length;
    return {
      data: (info && info.data) || '', arquivo: (info && info.arquivo) || '',
      registros, certos: an.recordsPositive.filter((r) => !ruins.has(rk(r))).length,
      unidades: an.units, ocupados: an.occupied, vazios: an.empties.length, lotes: an.multiLots.length, paletes: an.closedIrregular.length, itens,
    };
  }

  /** Percentual de registros com saldo no lugar certo (uma casa decimal). */
  const percentual = (r) => (r.registros ? Math.round((r.certos / r.registros) * 1000) / 10 : 0);

  function comparar(ant, atu) {
    const conta = (r, t) => r.itens.filter((i) => i[0] === t).length;
    const linha = (nome, a, b, menorMelhor) => {
      const dif = b - a;
      return { nome, anterior: a, atual: b, dif, efeito: !dif || menorMelhor == null ? 'igual' : (dif < 0) === menorMelhor ? 'melhor' : 'pior', neutro: menorMelhor == null };
    };
    const indicadores = [
      linha('Total de divergências', ant.itens.length, atu.itens.length, true),
      ...TIPOS.map((n, t) => linha(n, conta(ant, t), conta(atu, t), true)),
      linha('Palete fechado em altura irregular', ant.paletes, atu.paletes, true),
      linha('Mesmo lote em vários endereços', ant.lotes, atu.lotes, true),
      linha('Registros com saldo', ant.registros, atu.registros, null),
      linha('Unidades', ant.unidades, atu.unidades, null),
      linha('Endereços ocupados', ant.ocupados, atu.ocupados, null),
      linha('Endereços vazios', ant.vazios, atu.vazios, null),
    ];
    const porRua = (r) => r.itens.reduce((m, i) => { const k = i[1].slice(0, 2); m[k] = (m[k] || 0) + 1; return m; }, {});
    const ra = porRua(ant), rb = porRua(atu);
    const ruas = [...new Set([...Object.keys(ra), ...Object.keys(rb)])].sort().map((k) => linha('Rua ' + k, ra[k] || 0, rb[k] || 0, true));

    // registros idênticos repetidos são numerados, para os totais baterem com a diferença
    const indexar = (r) => {
      const n = new Map(), m = new Map();
      for (const i of r.itens) {
        const k = [i[0], i[1], i[2], i[4], i[5] == null ? '' : i[5]].join('|');
        n.set(k, (n.get(k) || 0) + 1);
        m.set(`${k}#${n.get(k)}`, { tipo: TIPOS[i[0]], endereco: i[1], codigo: i[2], descricao: i[3], lote: i[4], sequencia: i[5] });
      }
      return m;
    };
    const ma = indexar(ant), mb = indexar(atu);
    const pa = percentual(ant), pb = percentual(atu);
    return {
      anterior: ant, atual: atu, pctAnterior: pa, pctAtual: pb, pctDif: Math.round((pb - pa) * 10) / 10,
      situacao: pb > pa ? 'melhor' : pb < pa ? 'pior' : 'igual', indicadores, ruas,
      resolvidos: [...ma].filter(([k]) => !mb.has(k)).map(([, v]) => v),
      novos: [...mb].filter(([k]) => !ma.has(k)).map(([, v]) => v),
      continuam: [...mb].filter(([k]) => ma.has(k)).map(([, v]) => v),
    };
  }

  RF.compare = { resumo, comparar, percentual, TIPOS };
})(typeof window !== 'undefined' ? window : globalThis);
