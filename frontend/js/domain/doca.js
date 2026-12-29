/* RIOSFARMA — Doca: produtos conferidos que ainda estão nos endereços DC… do WMS e onde guardar cada um.
 * Sequência provável: a posição do lote por validade, juntando o que está no pulmão com o que está na doca
 * (a sequência que o WMS mostra na doca não considera o pulmão).
 * Destino: 1º endereço que já tem o mesmo lote, se a altura servir; 2º endereço vazio, começando pelo fixo do
 * próprio produto. Sequência 1 vai para as alturas de baixo; as demais, para o vazio mais alto permitido.
 * Cada vazio é sugerido uma única vez. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util, P = RF.physical;
  const lote = (r) => `${r.validade || '9999-12-31'}|${r.lote || ''}`;
  const menor = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  const por = (...fs) => (a, b) => { for (const f of fs) { const d = f(a, b); if (d) return d; } return 0; };

  /** Itens da doca com { seqPrevista, aFrente, alturas, mesmoLote, vazio, vazioFixo, foraDaAltura }. */
  function sugestoes(stock, an, fixed) {
    fixed = fixed || {};
    const itens = (stock || []).filter((r) => Number(r.estoque) > 0);
    const pulmao = new Map(), lotes = new Map(); // por código
    for (const r of an.recordsPositive) { const c = String(r.codigo); if (!pulmao.has(c)) pulmao.set(c, []); pulmao.get(c).push(r); }
    for (const it of itens) {
      const c = String(it.codigo);
      if (lotes.has(c)) continue;
      const m = new Map();
      for (const r of [...(pulmao.get(c) || []), ...itens.filter((x) => String(x.codigo) === c)]) m.set(lote(r), (m.get(lote(r)) || 0) + Number(r.estoque));
      lotes.set(c, [...m].sort((a, b) => menor(a[0], b[0])));
    }
    const usados = new Set();
    return itens.map((it) => {
      const l = lotes.get(String(it.codigo)), i = l.findIndex((x) => x[0] === lote(it));
      return { ...it, seqPrevista: i + 1, aFrente: l.slice(0, i).reduce((s, x) => s + x[1], 0) };
    }).sort(por((a, b) => a.seqPrevista - b.seqPrevista, (a, b) => menor(a.endereco, b.endereco))).map((it) => {
      const cod = String(it.codigo), controlado = an.isControlledProduct(it), seq = it.seqPrevista;
      const alturas = RF.analysis.allowedHeights(seq, controlado).filter((h) => !controlado || h >= P.CONTROLLED_MIN_HEIGHT);
      const alt = (a) => P.parse(a).alt;
      const serve = (a) => P.isOperational(a) && (!fixed[a] || String(fixed[a].codigo) === cod) && P.isControlledArea(a) === controlado && alturas.includes(alt(a));
      const altura = (a, b) => (seq === 1 ? alt(a) - alt(b) : alt(b) - alt(a));
      const doProduto = (pulmao.get(cod) || []).filter((r) => P.isOperational(r.endereco));
      const iguais = doProduto.filter((r) => lote(r) === lote(it));
      const misturado = (a) => { const x = an.addrIndex.get(a); return !(x && x.produtos.length === 1); };
      const mesmoLote = iguais.filter((r) => serve(r.endereco))
        .sort(por((a, b) => misturado(a.endereco) - misturado(b.endereco), (a, b) => altura(a.endereco, b.endereco), (a, b) => b.estoque - a.estoque))
        .slice(0, 3).map((r) => ({ endereco: r.endereco, estoque: r.estoque, misturado: misturado(r.endereco) }));
      const ref = (mesmoLote.length ? [mesmoLote[0]] : doProduto).map((r) => P.parse(r.endereco));
      const dist = (a) => { const p = P.parse(a); return ref.length ? Math.min(...ref.map((o) => Math.abs(p.rua - o.rua) * 100 + Math.abs(p.pos - o.pos))) : p.rua * 100 + p.pos; };
      const rua6 = (a) => (P.parse(a).rua === 6 && !ref.some((o) => o.rua === 6) ? 1 : 0); // Rua 06 só em último caso
      const vazio = an.empties.map((e) => e.endereco).filter((a) => !usados.has(a) && serve(a)).map((a) => ({ a, d: dist(a) }))
        .sort(por((x, y) => !fixed[x.a] - !fixed[y.a], (x, y) => rua6(x.a) - rua6(y.a), (x, y) => altura(x.a, y.a), (x, y) => x.d - y.d, (x, y) => menor(x.a, y.a)))
        .map((x) => x.a)[0] || '';
      if (vazio) usados.add(vazio);
      return { ...it, controlado, alturas, mesmoLote, vazio, vazioFixo: !!(vazio && fixed[vazio]), foraDaAltura: iguais.length && !mesmoLote.length ? iguais[0].endereco : '' };
    }).sort(por((a, b) => menor(a.endereco, b.endereco), (a, b) => a.seqPrevista - b.seqPrevista));
  }

  /** Procura por doca (com ou sem pontos), código, nome ou lote. */
  function buscar(q, itens) {
    const t = U.fold(String(q || '').trim()), so = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!t) return itens;
    return itens.filter((r) => (/^dc/i.test(t) && so(r.endereco).startsWith(so(q))) || U.fold(`${r.codigo} ${r.descricao} ${r.lote}`).includes(t));
  }

  RF.doca = { sugestoes, buscar };
})(typeof window !== 'undefined' ? window : globalThis);
