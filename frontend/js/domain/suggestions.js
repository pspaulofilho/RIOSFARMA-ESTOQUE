/* RIOSFARMA — Sugestões: endereços que precisam de atenção. Só o que envolve endereço fixo indica de onde pegar e para onde levar.
 * Quatro situações (um endereço pode ter mais de uma):
 *  - Endereço fixo: fixo vazio ou com outro produto;
 *  - Altura irregular: sequência 1 em 05/06 ou sequência 5+ abaixo da altura permitida;
 *  - Palete fechado: endereço com um único produto;
 *  - Controlado: fora da área. Indica só a rua: "Levar para a Rua 03" (ou o endereço fixo do produto, se tiver).
 * Palete fechado sem nenhuma irregularidade não é pendência: vem de `paletes`, para consulta pelo filtro. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const P = RF.physical;
  const U = RF.util;

  const SITUACOES = [['fixo', 'Endereço fixo'], ['altura', 'Altura irregular'], ['palete', 'Palete fechado'], ['controlado', 'Controlado']];
  const ORDEM = SITUACOES.map((s) => s[0]);
  const LEVAR_CONTROLADO = 'Levar para a Rua 03';
  const recKey = (r) => [r.endereco, r.codigo, r.lote || '', r.sequencia == null ? '' : r.sequencia].join('|');
  const porEndereco = (a, b) => (a.origem < b.origem ? -1 : a.origem > b.origem ? 1 : 0);

  /** Endereços fixos do produto, com a situação e a quantidade do produto em cada um. */
  function fixosDoProduto(an, codigo) {
    const dele = new Set(an.fixedOf(codigo));
    return an.fixedStatus.filter((f) => dele.has(f.endereco)).map((f) => {
      const qtd = f.quantidadeEsperado;
      const texto = f.status === 'vazio' ? 'vazio' : f.status === 'correto' ? `tem ${U.fmtNum(qtd)} un.`
        : f.status === 'incorreto' ? (qtd ? `tem ${U.fmtNum(qtd)} un., junto com outro produto` : 'ocupado com outro produto, sem este produto') : 'sem dados';
      return { endereco: f.endereco, status: f.status, quantidade: qtd, texto };
    });
  }

  /* Vazio para o produto que ocupa o fixo de outro e não tem fixo próprio: o compatível mais próximo, com a altura da
   * sequência, o vínculo fixo e a área de controlados respeitados. A Rua 06 só recebe produto de outra rua em último caso. */
  const distancia = (from, to) => {
    const o = P.parse(from), p = P.parse(to);
    return (p.rua === o.rua ? 0 : 1000 + Math.abs(p.rua - o.rua) * 100) + Math.abs(p.pos - o.pos) * 2 + Math.abs(p.alt - o.alt) * 0.1;
  };
  const ultimoCaso = (from, to) => to.slice(0, 2) === '06' && from.slice(0, 2) !== '06';

  function escolherVazios(an, fixed, itens) {
    const dono = new Map(); // vazio → item; cada vazio é sugerido uma única vez
    const opcoes = (it) => {
      const ctrl = an.isControlledCode(it.codigo);
      const alturas = RF.analysis.allowedHeights(it.sequencia, ctrl).filter((h) => !ctrl || h >= P.CONTROLLED_MIN_HEIGHT);
      const l = an.empties.map((e) => e.endereco).filter((a) => !fixed[a] && P.isControlledArea(a) === ctrl && alturas.includes(P.parse(a).alt))
        .map((a) => [distancia(it.origem, a), a]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
      return { perto: l.filter((a) => !ultimoCaso(it.origem, a)), ultimos: l.filter((a) => ultimoCaso(it.origem, a)) };
    };
    const op = new Map(itens.map((it) => [it, opcoes(it)]));
    const ficar = (it, a) => { dono.set(a, it); it.levar = a; return true; };
    // sem vazio livre por perto, troca o destino de outro item que também caiba em outro vazio
    const tentar = (it, vistos) => {
      const l = op.get(it).perto;
      for (const a of l) if (!dono.has(a)) return ficar(it, a);
      for (const a of l) {
        if (vistos.has(a)) continue;
        vistos.add(a);
        if (tentar(dono.get(a), vistos)) return ficar(it, a);
      }
      return false;
    };
    for (const it of itens) {
      if (tentar(it, new Set())) { it.levarInfo = 'Endereço vazio mais próximo'; continue; }
      const a = op.get(it).ultimos.find((x) => !dono.has(x));
      if (a) { ficar(it, a); it.levarInfo = 'Último caso: sem vazio compatível nas demais ruas'; }
      else it.levarInfo = 'Sem endereço vazio compatível no último relatório';
    }
    for (const it of itens) if (it.levar && !ultimoCaso(it.origem, it.levar)) it.levarInfo = 'Endereço vazio mais próximo';
  }

  function build(an, state) {
    if (!an.hasImport) return [];
    const fixed = state.fixed || {};
    const isOwnFixed = (r) => fixed[r.endereco] && String(fixed[r.endereco].codigo) === String(r.codigo);
    const itens = new Map(); // um item por produto/lote/sequência no endereço, com todos os motivos

    function add(rec, situacao, prioridade, motivo, obs) {
      const k = recKey(rec);
      let o = itens.get(k);
      if (!o) {
        const fechado = an.isClosedAddr(rec.endereco);
        itens.set(k, (o = { ...RF.analysis.pick(rec), estoque: 0, origem: rec.endereco, prioridade, situacoes: new Set(fechado ? ['palete'] : []), motivos: [], obs: [], paleteFechado: fechado, recs: new Set() }));
      }
      if (!o.recs.has(rec)) { o.recs.add(rec); o.estoque += Number(rec.estoque) || 0; }
      o.prioridade = Math.min(o.prioridade, prioridade);
      o.situacoes.add(situacao);
      if (!o.motivos.includes(motivo)) o.motivos.push(motivo);
      if (obs && !o.obs.includes(obs)) o.obs.push(obs);
    }

    const closed = (r) => an.isClosedPallet(r);
    for (const r of an.controlledOutside) add(r, 'controlado', 3, 'Controlado fora da área', LEVAR_CONTROLADO);
    for (const r of an.seq1High) if (!isOwnFixed(r)) add(r, 'altura', closed(r) ? 1 : 2, 'Altura irregular: sequência 1 em 05/06');
    for (const r of an.seqIrregular) if (!isOwnFixed(r)) add(r, 'altura', closed(r) ? 1 : 5, `Altura irregular: sequência ${r.sequencia} na altura ${r.endereco.slice(6)}`);
    for (const f of an.fixedWrong) {
      for (const r of an.addrIndex.get(f.endereco).registros) {
        if (Number(r.estoque) > 0 && String(r.codigo) !== f.codigo) add(r, 'fixo', 4, 'Outro produto no endereço fixo', `${an.fixoCerto(r).length ? `Endereço fixo errado: o fixo correto dele é ${an.fixoCerto(r).join(', ')}. ` : ''}Fixo do produto ${f.codigo}${f.descricao ? ' — ' + f.descricao : ''}`);
      }
    }
    for (const f of an.fixedEmpty) {
      const o = f.origemSugerida;
      const local = o && `${o.endereco} (seq. ${o.sequencia ?? '—'}${o.lote ? ', lote ' + o.lote : ''})`;
      add({ endereco: f.endereco, codigo: f.codigo, descricao: f.descricao, estoque: 0 }, 'fixo', 3, 'Endereço fixo vazio',
        !o ? 'O produto do fixo não foi encontrado em nenhum local'
          : o.tipo === 'temporario' ? `Produto do fixo não encontrado. Por enquanto, colocar ${o.codigo} — ${o.descricao}, que está em ${local}`
            : `Pegar o produto em ${local}, com ${U.fmtNum(o.quantidade)} un.`);
      if (o) Object.assign(itens.get(recKey(f)), { pegar: o.endereco, levar: f.endereco, levarInfo: 'Endereço fixo vazio', segundaOpcao: f.segundaOpcao || [], outrosLocais: f.outrosLocais || [] });
    }

    // Para onde levar: o endereço fixo do produto (sequência 1, ou qualquer uma se estiver vazio);
    // sem ele, o produto que ocupa o fixo de outro vai para o vazio compatível mais próximo
    const semFixo = [];
    for (const it of itens.values()) {
      if (it.levar || it.motivos.includes('Endereço fixo vazio')) continue;
      const ordem = { vazio: 0, correto: 1, incorreto: 2 };
      const fx = fixosDoProduto(an, it.codigo).filter((f) => it.sequencia === 1 || f.status === 'vazio').sort((a, b) => ordem[a.status] - ordem[b.status])[0];
      it.pegar = it.origem;
      if (fx) { it.levar = fx.endereco; it.levarInfo = `Endereço fixo do produto: ${fx.texto}`; it.obs = it.obs.filter((x) => x !== LEVAR_CONTROLADO); }
      else if (it.situacoes.has('fixo') && !it.situacoes.has('controlado')) semFixo.push(it);
    }
    escolherVazios(an, fixed, semFixo.sort((a, b) => a.prioridade - b.prioridade || porEndereco(a, b)));

    return [...itens.values()].map(({ motivos, obs, recs, situacoes, ...o }) => ({
      pegar: null, levar: null, levarInfo: '', segundaOpcao: [], outrosLocais: [], ...o, tipo: motivos.join(' · '), observacao: obs.join(' · '), situacoes: ORDEM.filter((k) => situacoes.has(k)),
    })).sort((a, b) => a.prioridade - b.prioridade || porEndereco(a, b));
  }

  /** Paletes fechados sem irregularidade (um por endereço, saldo somado), só para consulta. */
  function paletes(an) {
    if (!an.hasImport) return [];
    const comSugestao = new Set(an.suggestions.map((s) => s.origem));
    const out = [];
    for (const a of an.addresses) {
      if (a.status !== 'ocupado' || !a.paleteFechado || comSugestao.has(a.endereco)) continue;
      const recs = a.registros.filter((r) => Number(r.estoque) > 0);
      const unico = (k) => { const v = new Set(recs.map((r) => r[k])); return v.size === 1 ? recs[0][k] : null; };
      out.push({
        ...RF.analysis.pick(recs[0]), lote: unico('lote') || `${new Set(recs.map((r) => r.lote)).size} lotes`, sequencia: unico('sequencia'), validade: unico('validade'), estoque: a.total,
        origem: a.endereco, prioridade: 6, info: true, paleteFechado: true, situacoes: ['palete'], pegar: null, levar: null, levarInfo: '', segundaOpcao: [], outrosLocais: [], tipo: 'Palete fechado', observacao: 'Sem irregularidade',
      });
    }
    return out.sort(porEndereco);
  }

  /** Identificação estável de uma sugestão (para marcar como feita/ignorada até o próximo relatório). */
  const keyOf = (s) => [s.situacoes.join('+'), s.codigo, s.lote || '', s.sequencia == null ? '' : s.sequencia, s.origem].join('|');

  /** Movimentação em texto, para CSV, impressão e relatórios. */
  const movimento = (s) => (s.levar ? `${s.pegar} ➜ ${s.levar} (${s.levarInfo})` : s.levarInfo || (s.observacao.includes(LEVAR_CONTROLADO) ? LEVAR_CONTROLADO : ''));
  /** Onde mais há o produto do fixo: [título, locais] — 2ª opção (tudo igual), sequência 1 e sequência 2. Grupo vazio não aparece. */
  const locais = (s) => [
    ['2ª opção (mesmo lote, validade e sequência)', s.segundaOpcao || []],
    ['Outros em sequência 1', (s.outrosLocais || []).filter((l) => l.sequencia === 1)],
    ['Em sequência 2', (s.outrosLocais || []).filter((l) => l.sequencia === 2)],
  ].filter((x) => x[1].length);
  const locaisTxt = (s) => locais(s).map(([t, l]) => `${t}: ${l.map((x) => `${x.endereco} ${U.fmtNum(x.quantidade)} un.`).join(', ')}`).join(' | ');

  RF.suggestions = { build, paletes, keyOf, fixosDoProduto, movimento, locais, locaisTxt, LEVAR_CONTROLADO, SITUACOES };
})(typeof window !== 'undefined' ? window : globalThis);
