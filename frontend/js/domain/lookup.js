/* RIOSFARMA — Consulta do coletor: entende o que foi digitado (endereço, posição, código, nome ou lote)
 * e calcula os endereços vizinhos na mesma rua e no mesmo lado. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const P = RF.physical;
  const U = RF.util;
  const pad = U.pad2;

  /** Posição "RR.PP" existente no mapa, ou null. */
  function position(rua, pos) {
    return P.positionExists(+rua, +pos) && !P.EXCLUDED_STREETS.includes(+rua) ? `${pad(+rua)}.${pad(+pos)}` : null;
  }

  /** Produtos (um por código) com saldo que contêm o texto no código, no nome ou no lote. */
  function products(q, an, limit) {
    const f = U.fold(String(q || '').trim());
    const out = new Map();
    if (f.length < 2) return [];
    for (const r of an.recordsPositive) {
      const k = String(r.codigo);
      if (!U.fold(`${r.codigo} ${r.descricao || ''} ${r.lote || ''}`).includes(f)) continue;
      if (!out.has(k)) { if (limit && out.size >= limit) break; out.set(k, { codigo: k, descricao: r.descricao || '', enderecos: new Set() }); }
      out.get(k).enderecos.add(r.endereco);
    }
    return [...out.values()].map((p) => ({ ...p, enderecos: p.enderecos.size }));
  }

  /** → {tipo:'endereco'|'posicao'|'produto'|'lista'|'nada', ...}. Vírgula vale como ponto (teclado numérico). */
  function interpret(input, an) {
    const raw = String(input || '').trim();
    if (!raw) return { tipo: 'nada' };
    const num = raw.replace(/,/g, '.');
    const exact = (c) => an.recordsPositive.some((r) => String(r.codigo) === c);
    if (/^\d{1,2}[.\-\/ ]\d{1,2}[.\-\/ ]\d{1,2}$/.test(num)) return { tipo: 'endereco', endereco: P.normalizeAddr(num) };
    let m = num.match(/^(\d{1,2})[.\-\/ ](\d{1,2})[.\-\/ ]?$/);
    if (m) { const p = position(m[1], m[2]); return p ? { tipo: 'posicao', posicao: p } : { tipo: 'nada' }; }
    // só números: endereço do mapa tem preferência; depois código do produto; depois posição
    if (/^\d{6}$/.test(num) && an.addrIndex.has(P.normalizeAddr(num))) return { tipo: 'endereco', endereco: P.normalizeAddr(num) };
    if (exact(raw)) return { tipo: 'produto', codigo: raw };
    m = num.match(/^(\d{2})(\d{2})$/);
    if (m && position(m[1], m[2])) return { tipo: 'posicao', posicao: position(m[1], m[2]) };
    const list = products(raw, an, 2);
    if (list.length === 1) return { tipo: 'produto', codigo: list[0].codigo };
    return list.length ? { tipo: 'lista', q: raw } : { tipo: 'nada' };
  }

  /** Vizinhos do endereço: mesma rua, mesmo lado (ímpar/par). Pula posições sem aquela altura. */
  function neighbors(addr) {
    const p = P.parse(addr);
    const none = { anterior: null, proximo: null, acima: null, abaixo: null };
    if (!p || !P.isOperational(addr)) return none;
    const at = (pos, alt) => { const a = `${pad(p.rua)}.${pad(pos)}.${pad(alt)}`; return P.isOperational(a) ? a : null; };
    const walk = (d) => { for (let x = p.pos + d; P.positionExists(p.rua, x); x += d) { const a = at(x, p.alt); if (a) return a; } return null; };
    return { anterior: walk(-2), proximo: walk(2), acima: p.alt < P.MAX_HEIGHT ? at(p.pos, p.alt + 1) : null, abaixo: p.alt > 0 ? at(p.pos, p.alt - 1) : null };
  }

  /** Posições vizinhas ("RR.PP") na mesma rua e no mesmo lado. */
  function positionNeighbors(pos) {
    const [r, p] = String(pos).split('.').map(Number);
    return { anterior: position(r, p - 2), proximo: position(r, p + 2) };
  }

  /** Endereços da posição, da altura mais alta para a mais baixa (como se vê na prateleira). */
  function shelf(pos) {
    const [r, p] = String(pos).split('.').map(Number);
    return position(r, p) ? P.heightsFor(r, p).map((h) => `${pos}.${pad(h)}`).reverse() : [];
  }

  RF.lookup = { interpret, products, neighbors, positionNeighbors, shelf };
})(typeof window !== 'undefined' ? window : globalThis);
