/* RIOSFARMA — Mapa do pulmão (componente compartilhado pelo mapa geral, controlados e fixos).
 * Rua central; posições ímpares à esquerda e pares à direita; alturas identificadas.
 * Alturas inexistentes aparecem hachuradas e não são vagas. Clique abre o conteúdo exato do endereço. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const P = RF.physical;
  const { esc } = U;

  const STATUS_LABEL = { ocupado: 'Ocupado', vazio: 'Vazio', bloqueado: 'Bloqueado', 'sem-info': 'Sem informação' };

  function cellHtml(a, h, matchFn) {
    if (!a) return `<div class="cell none" title="Altura ${U.pad2(h)} inexistente nesta posição" aria-hidden="true"><span class="h">${U.pad2(h)}</span><span class="c">—</span></div>`;
    const cls = ['cell', 'st-' + a.status];
    if (a.fixo) cls.push('fixo');
    if (a.irregular) cls.push('irregular');
    if (a.areaControlados) cls.push('ctrl');
    if (matchFn && !matchFn(a)) cls.push('dim');
    const icons = (a.fixo ? '★' : '') + (a.irregular ? '⚠' : '') + (a.bloqueado ? '⛔' : '');
    let main = '', qty = '';
    if (a.status === 'ocupado') {
      main = a.produtos[0] + (a.produtos.length > 1 ? ` +${a.produtos.length - 1}` : '');
      qty = U.fmtNum(a.total);
    } else if (a.status === 'vazio') main = 'vazio';
    else if (a.status === 'bloqueado') main = 'bloq.';
    else main = '?';
    const tip = `${a.endereco} — ${STATUS_LABEL[a.status]}${a.fixo ? ' · Endereço fixo' : ''}${a.areaControlados ? ' · Área de controlados' : ''}${a.irregular ? ' · Irregularidade' : ''}${a.status === 'ocupado' ? ` · ${a.produtos.length} produto(s), ${U.fmtNum(a.total)} un.` : ''}`;
    return `<button type="button" class="${cls.join(' ')}" data-addr="${a.endereco}" title="${esc(tip)}" aria-label="${esc(tip)}"><span class="h">${a.endereco.slice(6)}${icons ? `<i aria-hidden="true">${icons}</i>` : ''}</span><span class="c">${esc(main)}</span>${qty ? `<span class="q">${qty}</span>` : ''}</button>`;
  }

  /**
   * opts: { streets:[ '01',... ], heights:[0..6], match:(addr)=>bool, onlyAddrs:Set|null, title }
   */
  function render(host, an, opts) {
    opts = opts || {};
    const heights = opts.heights || [0, 1, 2, 3, 4, 5, 6];
    const streets = opts.streets || an.streets;
    const parts = [];
    let matched = 0, shown = 0;
    for (const rua of streets) {
      const positions = new Map();
      for (const a of an.addresses) {
        if (a.rua !== rua) continue;
        if (opts.onlyAddrs && !opts.onlyAddrs.has(a.endereco)) continue;
        if (!heights.includes(+a.endereco.slice(6))) continue;
        const pos = +a.endereco.slice(3, 5);
        if (!positions.has(pos)) positions.set(pos, new Map());
        positions.get(pos).set(+a.endereco.slice(6), a);
        shown++;
        if (!opts.match || opts.match(a)) matched++;
      }
      if (!positions.size) continue;
      const odd = [...positions.keys()].filter((p) => p % 2 === 1).sort((a, b) => a - b);
      const even = [...positions.keys()].filter((p) => p % 2 === 0).sort((a, b) => a - b);
      const n = Math.max(odd.length, even.length);
      const hcount = heights.length;
      const side = (pos) => {
        if (pos == null) return `<div class="pos empty"></div>` + heights.map(() => '<div class="cell placeholder"></div>').join('');
        const m = positions.get(pos);
        return `<div class="pos">${U.pad2(pos)}</div>` + heights.map((h) => {
          const a = m.get(h);
          if (a) return cellHtml(a, h, opts.match);
          // altura não listada: inexistente fisicamente ou fora do filtro de endereços
          const exists = P.heightExists(`${rua}.${U.pad2(pos)}.${U.pad2(h)}`);
          return exists ? '<div class="cell placeholder"></div>' : cellHtml(null, h);
        }).join('');
      };
      const headSide = `<div class="pos head">Pos.</div>` + heights.map((h) => `<div class="hh">Alt. ${U.pad2(h)}</div>`).join('');
      let rowsHtml = '';
      for (let i = 0; i < n; i++) rowsHtml += side(odd[i]) + side(even[i]);
      parts.push(`
        <section class="map-street" aria-label="Rua ${rua}">
          <h3>Rua ${rua}</h3>
          <div class="map-sides"><span>◀ Lado ímpar</span><span>Lado par ▶</span></div>
          <div class="map-grid" style="--h:${hcount}">
            <div class="street" style="grid-column:${hcount + 2};grid-row: 1 / span ${n + 1}"><span>RUA ${rua}</span></div>
            ${headSide}${headSide}
            ${rowsHtml}
          </div>
        </section>`);
    }
    host.innerHTML = parts.length ? parts.join('') : '<p class="muted">Nenhum endereço para exibir com estes filtros.</p>';
    host.onclick = (e) => {
      const b = e.target.closest('[data-addr]');
      if (b) showAddress(b.dataset.addr);
    };
    return { matched, shown };
  }

  function legend(extra) {
    return `<div class="legend" aria-label="Legenda">
      <span class="lg st-ocupado">■ Ocupado</span><span class="lg st-vazio">□ Vazio</span><span class="lg st-bloqueado">⛔ Bloqueado</span>
      <span class="lg st-sem-info">? Sem informação</span><span class="lg irregular">⚠ Irregular</span><span class="lg fixo">★ Endereço fixo</span>
      <span class="lg ctrl">▌Área de controlados</span><span class="lg none">— Altura inexistente</span>${extra || ''}</div>`;
  }

  /** Conteúdo exato de um endereço (independe de filtros anteriores). */
  function showAddress(addr) {
    const an = RF.store.analysis();
    const a = an.addrIndex.get(addr);
    const st = RF.store.state;
    const recs = a ? a.registros : RF.store.state.stock.filter((r) => r.endereco === addr);
    const f = st.fixed[addr];
    const issues = [];
    if (a && a.irregular) {
      if (an.seqIrregular.some((r) => r.endereco === addr)) issues.push('Sequência 4+ em altura 00–04');
      const fw = an.fixedWrong.find((x) => x.endereco === addr);
      if (fw) issues.push(`Produto incorreto no fixo (esperado ${fw.codigo}${fw.esperadoPresente ? ', também presente' : ', ausente'})`);
      if (an.controlledOutside.some((r) => r.endereco === addr)) issues.push('Produto controlado fora da área');
      if (a.bloqueado && a.status === 'ocupado') issues.push('Endereço bloqueado com produto');
    }
    const physical = P.classify(addr);
    const rows = recs.slice().sort((x, y) => (String(x.codigo) < String(y.codigo) ? -1 : 1));
    const body = `
      <div class="addr-head">
        <div class="addr-big">${esc(addr)}</div>
        <div class="addr-tags">
          ${a ? RF.ui.pill(STATUS_LABEL[a.status], 'st-' + a.status) : RF.ui.pill(physical === 'rua07' ? 'Rua 07 — fora das consultas' : 'Altura inexistente', 'warn')}
          ${a && a.areaControlados ? RF.ui.pill('Área de controlados', 'purple', '▌') : ''}
          ${f ? RF.ui.pill('Endereço fixo', 'orange', '★') : ''}
          ${a && a.bloqueado ? RF.ui.pill('Bloqueado', 'gray', '⛔') : ''}
        </div>
      </div>
      ${f ? `<p class="fixed-info"><strong>★ Fixo de:</strong> ${esc(f.codigo)} — ${esc(f.descricao || 'sem descrição')}${f.flowrack ? ` · <strong>Flowrack (END):</strong> ${esc(f.flowrack)}` : ''}</p>` : ''}
      ${issues.length ? `<div class="alert warn"><strong>⚠ Irregularidades:</strong> ${esc(issues.join(' · '))}</div>` : ''}
      ${!an.hasImport ? '<div class="alert info">Nenhum relatório aplicado ainda: a ocupação deste endereço é desconhecida.</div>' : ''}
      <p><strong>${rows.length}</strong> registro(s) neste endereço · <strong>${U.fmtNum(a ? a.total : rows.reduce((s, r) => s + Math.max(0, Number(r.estoque)), 0))}</strong> unidade(s) com saldo positivo</p>
      ${rows.length ? `<table class="mini"><thead><tr><th>Código</th><th>Descrição</th><th>Lote</th><th>Validade</th><th>Seq.</th><th>Estoque</th></tr></thead><tbody>
        ${rows.map((r) => `<tr class="${Number(r.estoque) > 0 ? '' : 'zero'}"><td>${esc(r.codigo)}</td><td>${esc(r.descricao)}${an.isControlledProduct(r) ? ' <span class="pill purple sm">controlado</span>' : ''}</td><td>${esc(r.lote)}</td><td>${U.fmtDate(r.validade)}</td><td>${r.sequencia == null ? '—' : r.sequencia}</td><td class="t-num">${U.fmtNum(r.estoque)}</td></tr>`).join('')}
      </tbody></table>` : '<p class="muted">Nenhum produto registrado neste endereço no último relatório.</p>'}`;
    const actions = [
      { label: 'Ver na lista de produtos', cls: 'secondary', value: 'list', onClick: () => { RF.router.go('produtos', { endereco: addr }); } },
    ];
    if (a) actions.push({ label: a.bloqueado ? 'Desbloquear endereço' : 'Marcar como bloqueado', cls: 'secondary', value: 'block', onClick: async () => {
      const ok = await RF.ui.confirm(a.bloqueado ? 'Desbloquear endereço' : 'Bloquear endereço', a.bloqueado ? `Liberar ${addr} para uso?` : `Marcar ${addr} como bloqueado? Endereços bloqueados não contam como vazios e não recebem sugestões.`, a.bloqueado ? 'Desbloquear' : 'Bloquear');
      if (!ok) return false;
      await RF.store.setBlocked(addr, !a.bloqueado);
      RF.ui.toast(a.bloqueado ? 'Endereço desbloqueado.' : 'Endereço bloqueado.');
      RF.router.refresh();
    } });
    actions.push({ label: 'Fechar', cls: 'primary', value: null });
    RF.ui.modal({ title: `Endereço ${addr}`, body: RF.ui.raw(body), actions, wide: true });
  }

  RF.ui = RF.ui || {};
  RF.ui.map = { render, legend, showAddress, STATUS_LABEL };
})(window);
