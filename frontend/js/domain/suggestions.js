/* RIOSFARMA — Sugestões de organização.
 * Prioridade máxima: sequência 1 nas alturas 05/06 (descer para 00–04).
 * Também: sequência 4+ em 00–04 (subir para 05/06), produto incorreto no fixo e controlado fora da área.
 * Destinos: somente endereços físicos existentes, vazios no último relatório, não bloqueados,
 * respeitando vínculo fixo e área de controlados. Cada destino é sugerido uma única vez.
 * A capacidade física não consta nos relatórios: toda sugestão exige confirmação no local. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const P = RF.physical;

  function build(an, state) {
    if (!an.hasImport) return [];
    const fixed = state.fixed || {};
    const used = new Set();
    const empties = an.empties.slice(); // vazios, não bloqueados
    const out = [];

    // vínculo fixo por código (endereços fixos válidos de cada produto)
    const fixedByCode = new Map();
    for (const f of an.fixedStatus) {
      const a = fixedByCode.get(f.codigo) || [];
      a.push(f.endereco);
      fixedByCode.set(f.codigo, a);
    }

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
      // 1) endereço fixo do próprio produto, se vazio e compatível
      for (const a of fixedByCode.get(String(rec.codigo)) || []) {
        const x = an.addrIndex.get(a);
        if (x && x.status === 'vazio' && allowed(rec, a, heights)) return a;
      }
      // 2) mesma rua, posição mais próxima, altura mais baixa
      const o = P.parse(rec.endereco);
      let best = null, bestScore = Infinity;
      for (const e of empties) {
        if (!allowed(rec, e.endereco, heights)) continue;
        const p = P.parse(e.endereco);
        const score = (p.rua === o.rua ? 0 : 1000 + Math.abs(p.rua - o.rua) * 100) + Math.abs(p.pos - o.pos) * 2 + p.alt * 0.1;
        if (score < bestScore) { bestScore = score; best = e.endereco; }
      }
      return best;
    }

    function add(prioridade, tipo, rec, heights, extra) {
      const dest = choose(rec, heights);
      if (dest) used.add(dest);
      out.push({
        prioridade, tipo, ...RF.analysis.pick(rec), origem: rec.endereco,
        destino: dest || null,
        observacao: dest ? 'Confirmar disponibilidade e capacidade no local antes de mover' : 'Sem destino vazio compatível no último relatório',
        ...(extra || {}),
      });
    }

    const isOwnFixed = (r) => fixed[r.endereco] && String(fixed[r.endereco].codigo) === String(r.codigo);

    // 1) Prioridade máxima: sequência 1 em 05/06
    const seq1High = an.recordsPositive.filter((r) => r.sequencia === 1 && P.parse(r.endereco).alt >= 5 && !isOwnFixed(r));
    seq1High.sort((a, b) => (a.endereco < b.endereco ? -1 : 1));
    for (const r of seq1High) add(1, 'Sequência 1 em altura 05/06', r, [0, 1, 2, 3, 4]);

    // 2) Controlado fora da área
    for (const r of an.controlledOutside) add(2, 'Controlado fora da área', r, [3, 4, 5, 6]);

    // 3) Produto incorreto no fixo
    for (const f of an.fixedWrong) {
      for (const r of an.addrIndex.get(f.endereco).registros) {
        if (Number(r.estoque) <= 0 || String(r.codigo) === f.codigo) continue;
        const hs = Number.isInteger(r.sequencia) && r.sequencia >= 4 ? [5, 6] : r.sequencia === 1 ? [0, 1, 2, 3, 4] : [0, 1, 2, 3, 4, 5, 6];
        add(3, 'Liberar endereço fixo', r, hs);
      }
    }

    // 4) Sequência 4+ em 00–04
    for (const r of an.seqIrregular) if (!isOwnFixed(r)) add(4, 'Sequência 4+ em altura 00–04', r, [5, 6]);

    return out;
  }

  RF.suggestions = { build };
})(typeof window !== 'undefined' ? window : globalThis);
