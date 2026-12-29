/* RIOSFARMA — Flowrack: cada endereço tem um único produto, que não pode ser trocado.
 * O produto encontrado na primeira leitura fica registrado como o dono do endereço (cadastro `flowrackDono`).
 * Se outro produto aparecer nele, é alerta de prioridade máxima até o produto sair ou a troca ser aceita no computador.
 * Os donos dos endereços que começam com 05 são produtos controlados. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});

  const ORIGEM = 'Flowrack 05';
  const so = (s) => String(s == null ? '' : s).replace(/\D/g, '');
  const isControlado = (addr) => /^05(\D|$)/.test(String(addr || '').trim());

  /** endereço → produtos com saldo, somados por código, da maior para a menor quantidade. */
  function porEndereco(stock) {
    const m = new Map();
    for (const r of stock || []) {
      if (!r.endereco || !r.codigo || !(Number(r.estoque) > 0)) continue;
      if (!m.has(r.endereco)) m.set(r.endereco, new Map());
      const e = m.get(r.endereco), k = String(r.codigo), v = e.get(k);
      if (v) { v.estoque += Number(r.estoque); if (r.lote && !v.lotes.includes(r.lote)) v.lotes.push(r.lote); }
      else e.set(k, { codigo: k, descricao: r.descricao || '', estoque: Number(r.estoque), lotes: r.lote ? [r.lote] : [] });
    }
    return new Map([...m].map(([a, e]) => [a, [...e.values()].sort((x, y) => y.estoque - x.estoque)]));
  }

  /** Registra o dono dos endereços ainda sem cadastro. Com mais de um produto já na primeira leitura, vale o do
   *  cadastro fixo (coluna END) ou, sem ele, o de maior quantidade. Donos já registrados nunca mudam aqui. */
  function aprender(stock, donos, fixed) {
    let out = donos || {}, novos = 0, cad = null;
    for (const [a, l] of porEndereco(stock)) {
      if (out[a]) continue;
      if (!novos) out = { ...out };
      let d = l[0];
      if (l.length > 1) {
        cad = cad || new Set(Object.values(fixed || {}).filter((f) => f.flowrack).map((f) => `${so(f.flowrack)}|${f.codigo}`));
        d = l.find((x) => cad.has(`${so(a)}|${x.codigo}`)) || d;
      }
      out[a] = { codigo: d.codigo, descricao: d.descricao };
      novos++;
    }
    return { donos: out, novos };
  }

  /** Produtos diferentes do dono em cada endereço, com o endereço certo do produto colocado. */
  function trocados(stock, donos) {
    const de = new Map(); // código → endereços de que é dono
    for (const [a, d] of Object.entries(donos || {})) { const k = String(d.codigo); if (!de.has(k)) de.set(k, []); de.get(k).push(a); }
    const out = [];
    for (const [a, l] of porEndereco(stock)) {
      const d = (donos || {})[a];
      if (!d) continue;
      for (const x of l) {
        if (x.codigo === String(d.codigo)) continue;
        out.push({
          endereco: a, esperado: String(d.codigo), esperadoDescricao: d.descricao || '', esperadoPresente: l.some((y) => y.codigo === String(d.codigo)),
          codigo: x.codigo, descricao: x.descricao, estoque: x.estoque, lote: x.lotes.join(', '), corretos: de.get(x.codigo) || [],
        });
      }
    }
    return out.sort((x, y) => (x.endereco < y.endereco ? -1 : x.endereco > y.endereco ? 1 : 0));
  }

  /** Produtos controlados: os donos dos endereços que começam com 05. */
  function controlados(donos) {
    const out = {};
    for (const [a, d] of Object.entries(donos || {})) if (isControlado(a)) out[d.codigo] = { descricao: d.descricao || '', origem: ORIGEM, flowrack: a };
    return out;
  }

  RF.flowrack = { ORIGEM, isControlado, aprender, trocados, controlados };
})(typeof window !== 'undefined' ? window : globalThis);
