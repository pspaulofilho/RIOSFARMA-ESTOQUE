/* RIOSFARMA — Comparação entre dois relatórios: o estoque ficou mais perto ou mais longe do correto?
 * resumo(an): retrato compacto de um relatório.
 * comparar(anterior, atual): diferenças por indicador, galpão e rua, e o que foi resolvido, surgiu ou continua.
 * movimentos(estoque anterior, estoque atual): o que mudou de endereço, entrou, saiu ou mudou de quantidade. */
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
      data: (info && (info.atualizadoEm || info.data)) || '', arquivo: (info && info.arquivo) || '',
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

    const porGalpao = (r, n) => r.itens.filter((i) => RF.physical.galpaoOf(i[1]) === n).length;
    const galpoes = RF.physical.GALPOES.map((x) => linha(x.nome, porGalpao(ant, x.galpao), porGalpao(atu, x.galpao), true));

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
      situacao: pb > pa ? 'melhor' : pb < pa ? 'pior' : 'igual', indicadores, galpoes, ruas,
      resolvidos: [...ma].filter(([k]) => !mb.has(k)).map(([, v]) => v),
      novos: [...mb].filter(([k]) => !ma.has(k)).map(([, v]) => v),
      continuam: [...mb].filter(([k]) => ma.has(k)).map(([, v]) => v),
    };
  }

  /** Diferenças entre dois estoques, por código e lote. Quantidade que saiu de um endereço e entrou em outro é mudança de endereço. */
  function movimentos(antes, depois) {
    const juntar = (recs) => {
      const m = new Map();
      for (const r of recs || []) {
        if (!(Number(r.estoque) > 0) || !RF.physical.isOperational(r.endereco)) continue;
        const k = `${r.codigo}|${r.lote || ''}`;
        if (!m.has(k)) m.set(k, { codigo: String(r.codigo), descricao: r.descricao || '', lote: r.lote || '', locais: new Map() });
        const l = m.get(k).locais;
        l.set(r.endereco, (l.get(r.endereco) || 0) + Number(r.estoque));
      }
      return m;
    };
    const A = juntar(antes), B = juntar(depois), out = [];
    for (const k of new Set([...A.keys(), ...B.keys()])) {
      const a = A.get(k), b = B.get(k), { codigo, descricao, lote } = b || a;
      const la = a ? a.locais : new Map(), lb = b ? b.locais : new Map();
      const add = (tipo, de, para, qa, qb) => out.push({ tipo, codigo, descricao, lote, de, para, endereco: para || de, antes: qa, depois: qb, dif: qb - qa });
      const sai = [...la].filter(([e]) => !lb.has(e)), entra = [...lb].filter(([e]) => !la.has(e));
      // primeiro os pares com a mesma quantidade; depois os que sobraram
      for (const igual of [true, false]) for (let i = 0; i < sai.length; i++) {
        const j = entra.findIndex((x) => !igual || x[1] === sai[i][1]);
        if (j < 0) continue;
        add('Mudou de endereço', sai[i][0], entra[j][0], sai[i][1], entra[j][1]);
        sai.splice(i--, 1); entra.splice(j, 1);
      }
      for (const [e, q] of sai) add('Saiu', e, '', q, 0);
      for (const [e, q] of entra) add('Entrou', '', e, 0, q);
      for (const [e, q] of la) if (lb.has(e) && lb.get(e) !== q) add('Quantidade mudou', e, e, q, lb.get(e));
    }
    return out.sort((x, y) => (x.endereco < y.endereco ? -1 : x.endereco > y.endereco ? 1 : 0));
  }
  const MOVIMENTOS = ['Mudou de endereço', 'Entrou', 'Saiu', 'Quantidade mudou'];

  RF.compare = { movimentos, MOVIMENTOS, resumo, comparar, percentual, TIPOS };
})(typeof window !== 'undefined' ? window : globalThis);
