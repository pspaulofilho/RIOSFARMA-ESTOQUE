/* RIOSFARMA — Mapa do pulmão (componente compartilhado: mapa geral, vazios, controlados e fixos).
 * Rua central; posições ímpares à esquerda e pares à direita; alturas identificadas.
 * Alturas que não existem numa posição aparecem como espaço vazio (não são vagas).
 * Clique abre o conteúdo exato do endereço. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const P = RF.physical;
  const { esc } = U;

  const STATUS_LABEL = { ocupado: 'Ocupado', vazio: 'Vazio', 'sem-info': 'Aguardando relatório' };

  function defaultContent(a) {
    if (a.status === 'ocupado') return { main: a.paleteFechado ? 'Palete fech.' : `${a.produtos.length} prod.`, qty: `${U.fmtNum(a.total)} un.` };
    if (a.status === 'vazio') return { main: a.fixo ? 'Fixo vazio' : 'vazio', qty: '' };
    return { main: '', qty: '' };
  }

  function cellHtml(a, opts) {
    const cls = ['cell', 'st-' + a.status];
    if (a.fixo) cls.push('fixo');
    if (a.irregular) cls.push('irregular');
    if (a.areaControlados) cls.push('ctrl');
    if (a.status === 'ocupado' && a.paleteFechado) cls.push('palete');
    if (opts.match && !opts.match(a)) cls.push('dim');
    if (opts.cellClass) cls.push(opts.cellClass(a) || '');
    const icons = (a.status === 'ocupado' && a.paleteFechado ? '▣' : '') + (a.fixo ? '★' : '') + (a.irregular ? '⚠' : '');
    const { main, qty, tip: extraTip } = (opts.cellContent || defaultContent)(a);
    const tip = `${a.endereco} — ${STATUS_LABEL[a.status]}${a.fixo ? ' · Endereço fixo' : ''}${a.areaControlados ? ' · Área de controlados' : ''}${a.irregular ? ' · Irregularidade' : ''}${a.status === 'ocupado' ? (a.paleteFechado ? ` · Palete fechado (1 produto), ${U.fmtNum(a.total)} un.` : ` · ${a.produtos.length} produto(s), ${U.fmtNum(a.total)} un.`) : ''}${extraTip ? ' · ' + extraTip : ''}`;
    return `<button type="button" class="${cls.join(' ')}" data-addr="${a.endereco}" title="${esc(tip)}" aria-label="${esc(tip)}"><span class="h">${a.endereco.slice(6)}${icons ? `<i aria-hidden="true">${icons}</i>` : ''}</span><span class="c">${esc(main)}</span>${qty ? `<span class="q">${esc(qty)}</span>` : ''}</button>`;
  }

  /**
   * opts: { streets, heights, match(a)→bool (destaca estes, esmaece os demais e omite ruas sem nenhum), onlyAddrs:Set (exibe só estes),
   *         hideEmptyPositions (omite posições sem endereço exibido), cellClass(a), cellContent(a)→{main,qty,tip} }
   */
  function render(host, an, opts) {
    opts = opts || {};
    const baseHeights = opts.heights || [0, 1, 2, 3, 4, 5, 6];
    const streets = opts.streets || an.streets;
    const parts = [];
    let matched = 0, shown = 0;
    for (const rua of streets) {
      const st = P.STREETS[+rua];
      if (!st) continue;
      let heights = baseHeights.filter((h) => h >= st.min);
      const positions = new Map();
      let streetMatched = 0, streetShown = 0;
      for (const a of an.addresses) {
        if (a.rua !== rua) continue;
        const pos = +a.endereco.slice(3, 5);
        if (!positions.has(pos)) positions.set(pos, new Map());
        if (opts.onlyAddrs && !opts.onlyAddrs.has(a.endereco)) continue;
        if (!heights.includes(+a.endereco.slice(6))) continue;
        positions.get(pos).set(+a.endereco.slice(6), a);
        streetShown++;
        if (!opts.match || opts.match(a)) streetMatched++;
      }
      // Com destaque (match), ruas sem nenhum endereço relacionado não são exibidas
      if (opts.match && !streetMatched) continue;
      shown += streetShown;
      matched += streetMatched;
      if (opts.hideEmptyPositions) for (const [p, m] of [...positions]) if (!m.size) positions.delete(p);
      if (![...positions.values()].some((m) => m.size)) continue;
      if (opts.compactHeights) {
        const used = new Set();
        for (const m of positions.values()) for (const h of m.keys()) used.add(h);
        heights = heights.filter((h) => used.has(h));
      }
      const odd = [...positions.keys()].filter((p) => p % 2 === 1).sort((a, b) => a - b);
      const even = [...positions.keys()].filter((p) => p % 2 === 0).sort((a, b) => a - b);
      const n = Math.max(odd.length, even.length);
      const side = (pos) => {
        if (pos == null) return `<div class="pos empty"></div>` + heights.map(() => '<div class="cell placeholder"></div>').join('');
        const m = positions.get(pos);
        return `<div class="pos">${U.pad2(pos)}</div>` + heights.map((h) => {
          const a = m.get(h);
          if (a) return cellHtml(a, opts);
          const exists = P.heightExists(`${rua}.${U.pad2(pos)}.${U.pad2(h)}`);
          return exists ? '<div class="cell placeholder"></div>' : '<div class="cell none" aria-hidden="true"></div>';
        }).join('');
      };
      const headSide = `<div class="pos head">Pos.</div>` + heights.map((h) => `<div class="hh">Alt. ${U.pad2(h)}</div>`).join('');
      let rowsHtml = '';
      for (let i = 0; i < n; i++) rowsHtml += side(odd[i]) + side(even[i]);
      parts.push(`
        <section class="map-street" aria-label="Rua ${rua}">
          <h3>Rua ${rua} <span class="muted small">ímpar 01–${U.pad2(st.impar)} · par 02–${U.pad2(st.par)} · alturas ${opts.compactHeights ? heights.map(U.pad2).join(', ') : `${U.pad2(st.min)}–06`}</span></h3>
          <div class="map-sides"><span>◀ Lado ímpar</span><span>Lado par ▶</span></div>
          <div class="map-grid" style="--h:${heights.length}">
            <div class="street" style="grid-column:${heights.length + 2};grid-row: 1 / span ${n + 1}"><span>RUA ${rua}</span></div>
            ${headSide}${headSide}
            ${rowsHtml}
          </div>
        </section>`);
    }
    host.innerHTML = parts.length ? parts.join('') : `<p class="muted">${esc(opts.emptyText || 'Nenhum endereço para exibir com estes filtros.')}</p>`;
    host.onclick = (e) => {
      const b = e.target.closest('[data-addr]');
      if (b) showAddress(b.dataset.addr);
    };
    return { matched, shown };
  }

  /** Legenda padrão — as mesmas cores em todos os mapas. */
  function legend(extra) {
    return `<div class="legend" aria-label="Legenda">
      <span class="lg st-ocupado">■ Ocupado (2+ produtos)</span><span class="lg st-ocupado palete">▣ Palete fechado (1 produto)</span>
      <span class="lg st-vazio">□ Vazio</span><span class="lg fixo-vazio">★ Fixo vazio</span>
      <span class="lg irregular">⚠ Com alerta</span><span class="lg fixo">★ Endereço fixo</span>
      <span class="lg ctrl">🔒 Área de controlados</span>${extra || ''}</div>`;
  }

  /** Texto de onde pegar o produto para um fixo vazio (com sequência e lote). */
  function fixedPickHtml(fs) {
    const o = fs.origemSugerida;
    const loc = (l) => `<strong>${esc(l.endereco)}</strong> (seq. ${l.sequencia ?? '—'}${l.lote ? `, lote ${esc(l.lote)}` : ''}, ${U.fmtNum(l.quantidade)} un.)`;
    let h;
    if (!o) h = `O produto ${esc(fs.codigo)} não foi encontrado em nenhum local e não há produto em sequência 1 nas alturas 05/06 compatível para ocupar o fixo temporariamente.`;
    else if (o.tipo === 'temporario') h = `O produto ${esc(fs.codigo)} não foi encontrado em nenhum local. Por enquanto, coloque o produto <strong>${esc(o.codigo)}</strong> — ${esc(o.descricao)} (sequência 1 em altura 05/06) que está em ${loc(o)}.`;
    else h = `Pegar o produto ${esc(fs.codigo)} em ${loc(o)}${o.sequencia !== 1 ? ' — não há o produto em sequência 1 em outro local' : ''}.`;
    const outros = fs.outrosLocais || [];
    return h + (outros.length ? ` Outros locais do produto${outros[0].sequencia === 2 ? ' (sem outro em sequência 1, sequência 2)' : ' em sequência 1'}: ${outros.map(loc).join(', ')}.` : '');
  }

  /** Conteúdo exato de um endereço (independe de filtros anteriores). */
  /** Coletor: um cartão por registro, com todas as informações do produto no endereço. */
  function mobileCard(r, an, f) {
    const t = new Date();
    const todayIso = U.isoFromParts ? U.isoFromParts(t.getFullYear(), t.getMonth() + 1, t.getDate()) : t.toISOString().slice(0, 10);
    let venc = '';
    if (r.validade) {
      const dias = U.daysBetween(todayIso, String(r.validade).slice(0, 10));
      if (!isNaN(dias)) venc = dias < 0 ? `<span class="pill red sm">vencido</span>` : dias <= 90 ? `<span class="pill orange sm">${dias} dia(s)</span>` : '';
    }
    const tags = [
      an.isControlledProduct(r) ? RF.ui.pill('Controlado', 'purple', '🔒') : '',
      f ? (String(f.codigo) === String(r.codigo) ? RF.ui.pill('Fixo correto', 'green', '★') : RF.ui.pill('Fora do fixo', 'red', '⚠')) : '',
      an.isClosedPallet && an.isClosedPallet(r) ? RF.ui.pill('Palete fechado', 'blue', '▣') : '',
    ].filter(Boolean).join(' ');
    return `<article class="pcard${Number(r.estoque) > 0 ? '' : ' zero'}">
      <h4>${an.isControlledProduct(r) ? `<span class="ctrl-name">${esc(r.descricao || 'Produto sem nome')}</span>` : esc(r.descricao || 'Produto sem nome')}</h4>
      <dl>
        <dt>Código</dt><dd><strong>${esc(r.codigo)}</strong></dd>
        <dt>Estoque</dt><dd><strong>${U.fmtNum(r.estoque)}</strong></dd>
        <dt>Lote</dt><dd>${esc(r.lote || '—')}</dd>
        <dt>Seq.</dt><dd>${r.sequencia == null ? '—' : esc(r.sequencia)}</dd>
        <dt>Validade</dt><dd>${r.validade ? esc(U.fmtDate(r.validade)) : '—'} ${venc}</dd>
        ${r.fornecedor ? `<dt>Fornecedor</dt><dd>${esc(r.fornecedor)}</dd>` : ''}
      </dl>
      ${tags ? `<div class="pcard-tags">${tags}</div>` : ''}
    </article>`;
  }

  function showAddress(addr) {
    const an = RF.store.analysis();
    const a = an.addrIndex.get(addr);
    const st = RF.store.state;
    const recs = a ? a.registros : RF.store.state.stock.filter((r) => r.endereco === addr);
    const f = st.fixed[addr];
    const issues = [];
    if (a && a.irregular) {
      if (an.seq1High.some((r) => r.endereco === addr)) issues.push('Sequência 1 em altura 05/06');
      if (an.seqIrregular.some((r) => r.endereco === addr)) issues.push('Sequência 5+ abaixo da altura permitida');
      const fw = an.fixedWrong.find((x) => x.endereco === addr);
      if (fw) issues.push(`Produto incorreto no fixo (esperado ${fw.codigo}${fw.esperadoPresente ? ', também presente' : ', ausente'})`);
      if (an.controlledOutside.some((r) => r.endereco === addr)) issues.push('Produto controlado fora da área');
    }
    const fs = f ? an.fixedStatus.find((x) => x.endereco === addr) : null;
    // Vazios mais próximos permitidos para cada produto com alerta neste endereço
    const alertRecs = [];
    if (a && a.irregular) {
      const fw = an.fixedWrong.find((x) => x.endereco === addr);
      for (const r of a.registros) {
        if (!(Number(r.estoque) > 0)) continue;
        const why = an.seq1High.includes(r) ? 'sequência 1 em 05/06' : an.seqIrregular.includes(r) ? 'sequência 5+ baixa' : an.controlledOutside.includes(r) ? 'controlado fora da área' : fw && String(r.codigo) !== String(fw.codigo) ? 'outro produto no fixo' : '';
        if (why) alertRecs.push({ r, why, near: RF.suggestions.nearestEmpties(an, st, r, 3) });
      }
    }
    const nearHtml = alertRecs.length ? `<div class="near-box"><strong>📍 Vazios mais próximos para levar o produto</strong> <span class="small muted">(altura permitida para a sequência, vínculo fixo e área de controlados; sem reservar — confira antes de mover)</span>
      ${alertRecs.map((x) => `<div class="near-row"><span><b>${esc(x.r.codigo)}</b> ${esc(x.r.descricao || '')} · lote ${esc(x.r.lote || '—')} · seq. ${x.r.sequencia ?? '—'} <span class="pill sm orange">${esc(x.why)}</span></span>
        <span class="near-list">${x.near.length ? x.near.map((n, i) => `<button class="link addr" data-near="${esc(n.endereco)}" title="Abrir ${esc(n.endereco)}">${i + 1}º ${esc(n.endereco)}</button>${n.fixoProprio ? ' <span class="pill sm green">★ fixo do produto</span>' : ''}`).join(' · ') : '<span class="muted">Nenhum vazio compatível no último relatório</span>'}</span></div>`).join('')}</div>` : '';
    const physical = P.classify(addr);
    const rows = recs.slice().sort((x, y) => (String(x.codigo) < String(y.codigo) ? -1 : 1));
    const body = `
      <div class="addr-head">
        <div class="addr-big">${esc(addr)}</div>
        <div class="addr-tags">
          ${a ? RF.ui.pill(STATUS_LABEL[a.status], 'st-' + a.status) : RF.ui.pill(physical === 'rua07' ? 'Rua 07 — fora das consultas' : 'Fora do mapa do pulmão', 'warn')}
          ${a && a.status === 'ocupado' && a.paleteFechado ? RF.ui.pill('Palete fechado', 'blue', '▣') : ''}
          ${a && a.areaControlados ? RF.ui.pill('Área de controlados', 'purple', '▌') : ''}
          ${f ? RF.ui.pill('Endereço fixo', 'orange', '★') : ''}
        </div>
      </div>
      ${f ? `<p class="fixed-info"><strong>★ Fixo de:</strong> ${esc(f.codigo)} — ${esc(f.descricao || 'sem nome no cadastro')}</p>` : ''}
      ${fs && fs.status === 'vazio' ? `<div class="alert info">★ Fixo vazio. ${fixedPickHtml(fs)}</div>` : ''}
      ${issues.length ? `<div class="alert warn"><strong>⚠ Irregularidades:</strong> ${esc(issues.join(' · '))}</div>` : ''}
      ${nearHtml}
      ${!an.hasImport ? '<div class="alert info">Nenhum relatório aplicado ainda: a ocupação deste endereço é desconhecida.</div>' : ''}
      <p><strong>${rows.length}</strong> registro(s) neste endereço · <strong>${U.fmtNum(a ? a.total : rows.reduce((s, r) => s + Math.max(0, Number(r.estoque)), 0))}</strong> unidade(s)</p>
      ${rows.length && RF.layout.isMobile() ? `<div class="pcards">${rows.map((r) => mobileCard(r, an, f)).join('')}</div>` : rows.length ? `<table class="mini"><thead><tr><th>Código</th><th>Produto</th><th>Lote</th><th>Validade</th><th>Seq.</th><th>Estoque</th></tr></thead><tbody>
        ${rows.map((r) => `<tr class="${Number(r.estoque) > 0 ? '' : 'zero'}"><td>${esc(r.codigo)}</td><td>${an.isControlledProduct(r) ? `<span class="ctrl-name">${esc(r.descricao)}</span>` : esc(r.descricao)}</td><td>${esc(r.lote)}</td><td>${U.fmtDate(r.validade)}</td><td>${r.sequencia == null ? '—' : r.sequencia}</td><td class="t-num">${U.fmtNum(r.estoque)}</td></tr>`).join('')}
      </tbody></table>` : '<p class="muted">Nenhum produto registrado neste endereço no último relatório.</p>'}`;
    setTimeout(() => {
      const dlg = [...document.querySelectorAll('.modal-back')].pop();
      if (dlg) dlg.addEventListener('click', (e) => { const b = e.target.closest('[data-near]'); if (b) { e.preventDefault(); dlg.remove(); showAddress(b.dataset.near); } });
    }, 0);
    RF.ui.modal({
      title: `Endereço ${addr}`, body: RF.ui.raw(body), wide: true,
      actions: [
...(RF.layout.isMobile() ? [] : [{ label: '🖨 Imprimir', cls: 'secondary', onClick: (dlg) => { RF.ui.printHtml(`Endereço ${addr}`, dlg.querySelector('.modal-body') ? dlg.querySelector('.modal-body').innerHTML : body); return false; } }]),
        ...(RF.layout.isMobile() ? [] : [{ label: 'Ver na lista de produtos', cls: 'secondary', value: 'list', onClick: () => { RF.router.go('produtos', { endereco: addr }); } }]),
        { label: 'Fechar', cls: 'primary', value: null },
      ],
    });
  }

  RF.ui = RF.ui || {};
  RF.ui.map = { render, legend, showAddress, STATUS_LABEL };
})(window);
