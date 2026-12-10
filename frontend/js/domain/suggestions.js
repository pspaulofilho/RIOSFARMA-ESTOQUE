/* RIOSFARMA — Sugestões de organização.
 * 1) Prioridade máxima: sequência 1 nas alturas 05/06 (descer). Quando o produto tem endereço fixo vazio,
 *    o destino sugerido é esse endereço fixo.
 * 2) Endereço fixo vazio: retirar o produto correto de um local em sequência 1 e levar ao fixo.
 *    Controlado fora da área.
 * 3) Liberar endereço fixo ocupado por outro produto.
 * 4) Sequência 5+ abaixo da altura permitida (subir).
 * Destinos: endereços do mapa, vazios no último relatório, respeitando vínculo fixo, área de controlados
 * e as alturas permitidas para a sequência. Cada destino é sugerido uma única vez. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const P = RF.physical;

  function build(an, state) {
    if (!an.hasImport) return [];
    const fixed = state.fixed || {};
    const A = RF.analysis;
    const used = new Set();
    const out = [];

    const isOwnFixed = (r) => fixed[r.endereco] && String(fixed[r.endereco].codigo) === String(r.codigo);

    function allowed(rec, addr, heights) {
      if (used.has(addr)) return false;
      const p = P.parse(addr);
      if (!heights.includes(p.alt)) return false;
      const f = fixed[addr];
      if (f && String(f.codigo) !== String(rec.codigo)) return false;
      const ctrl = an.isControlledProduct(rec);
      if (ctrl !== P.isControlledArea(addr)) return false;
      return true;
    }

    function choose(rec, heights) {
      // 1) endereço fixo do próprio produto, se vazio
      for (const a of an.fixedOf(rec.codigo)) {
        const x = an.addrIndex.get(a);
        if (x && x.status === 'vazio' && !used.has(a)) return a;
      }
      // 2) mesma rua, posição mais próxima, altura mais baixa
      const o = P.parse(rec.endereco);
      let best = null, bestScore = Infinity;
      for (const e of an.empties) {
        if (!allowed(rec, e.endereco, heights)) continue;
        const p = P.parse(e.endereco);
        const score = (p.rua === o.rua ? 0 : 1000 + Math.abs(p.rua - o.rua) * 100) + Math.abs(p.pos - o.pos) * 2 + p.alt * 0.1;
        if (score < bestScore) { bestScore = score; best = e.endereco; }
      }
      return best;
    }

    function push(prioridade, tipo, rec, dest, obs) {
      if (dest) used.add(dest);
      out.push({
        prioridade, tipo, ...A.pick(rec), origem: rec.endereco, destino: dest || null,
        observacao: obs || (dest ? '' : 'Sem destino vazio compatível no último relatório'),
      });
    }

    const heightsFor = (rec) => A.allowedHeights(rec.sequencia, an.isControlledProduct(rec));
    const recAt = (code, addr) => an.addrIndex.get(addr).registros
      .filter((r) => String(r.codigo) === String(code) && r.sequencia === 1 && Number(r.estoque) > 0)
      .sort((a, b) => Number(b.estoque) - Number(a.estoque))[0];

    // Abastecimento dos fixos vazios: origem escolhida na análise (sequência 1)
    const fills = new Map(); // origem → fixo
    for (const f of an.fixedEmpty) {
      if (!f.origemSugerida) continue;
      const k = `${f.codigo}|${f.origemSugerida.endereco}`;
      if (!fills.has(k)) fills.set(k, f);
    }

    // 1) Sequência 1 em 05/06
    const seq1High = an.recordsPositive.filter((r) => r.sequencia === 1 && P.parse(r.endereco).alt >= 5 && !isOwnFixed(r));
    seq1High.sort((a, b) => (a.endereco < b.endereco ? -1 : 1));
    const doneFill = new Set();
    for (const r of seq1High) {
      const k = `${r.codigo}|${r.endereco}`;
      const f = fills.get(k);
      if (f && !doneFill.has(k) && !used.has(f.endereco)) {
        doneFill.add(k);
        push(1, 'Sequência 1 em 05/06 → endereço fixo vazio', r, f.endereco, 'Leva o produto ao seu endereço fixo vazio');
      } else push(1, 'Sequência 1 em altura 05/06', r, choose(r, heightsFor(r)));
    }

    // 2) Endereço fixo vazio: pegar o produto correto em sequência 1
    for (const [k, f] of fills) {
      if (doneFill.has(k) || used.has(f.endereco)) continue;
      const r = recAt(f.codigo, f.origemSugerida.endereco);
      if (r) push(2, 'Abastecer endereço fixo vazio', r, f.endereco, 'Produto correto em sequência 1');
    }

    // 2) Controlado fora da área
    for (const r of an.controlledOutside) push(2, 'Controlado fora da área', r, choose(r, heightsFor(r).filter((h) => h >= P.CONTROLLED_MIN_HEIGHT)));

    // 3) Produto incorreto no fixo
    for (const f of an.fixedWrong) {
      for (const r of an.addrIndex.get(f.endereco).registros) {
        if (Number(r.estoque) <= 0 || String(r.codigo) === f.codigo) continue;
        push(3, 'Liberar endereço fixo', r, choose(r, heightsFor(r)));
      }
    }

    // 4) Sequência 5+ abaixo da altura permitida
    for (const r of an.seqIrregular) if (!isOwnFixed(r)) push(4, 'Sequência 5+ em altura irregular', r, choose(r, heightsFor(r)));

    return out;
  }

  RF.suggestions = { build };
})(typeof window !== 'undefined' ? window : globalThis);
