/* RIOSFARMA — Mapa do pulmão (componente compartilhado: mapa geral, vazios, controlados e fixos).
 * Separado por galpão: a Rua 03 aparece nos dois, só com o lado de cada um. No coletor, só o mapa plano.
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

  function defaultContent(a, full) {
    if (!full && RF.layout.isMobile()) return { main: a.status === 'ocupado' ? (a.paleteFechado ? 'Fech.' : `${a.produtos.length} pr.`) : a.status === 'vazio' ? (a.fixo ? 'Fixo' : 'vazio') : '', qty: a.status === 'ocupado' ? U.fmtNum(a.total) : '' };
    if (a.status === 'ocupado') return { main: a.paleteFechado ? 'Palete fech.' : `${a.produtos.length} prod.`, qty: `${U.fmtNum(a.total)} un.` };
    if (a.status === 'vazio') return { main: a.fixo ? 'Fixo vazio' : 'vazio', qty: '' };
    return { main: '', qty: '' };
  }

  /** Textos de um endereço (mapa plano e 3D). `full`: sem abreviar no coletor. */
  function cellInfo(a, opts, full) {
    const { main, qty, tip: extraTip } = (opts.cellContent || defaultContent)(a, full);
    const tip = `${a.endereco} — ${STATUS_LABEL[a.status]}${a.fixo ? ' · Endereço fixo' : ''}${a.areaControlados ? ' · Área de controlados' : ''}${a.irregular ? ' · Irregularidade' : ''}${a.status === 'ocupado' ? (a.paleteFechado ? ` · Palete fechado (1 produto), ${U.fmtNum(a.total)} un.` : ` · ${a.produtos.length} produto(s), ${U.fmtNum(a.total)} un.`) : ''}${extraTip ? ' · ' + extraTip : ''}`;
    return { main, qty, tip };
  }

  function cellHtml(a, opts) {
    const cls = ['cell', +a.endereco.slice(3, 5) % 2 ? 'sd-o' : 'sd-e', 'st-' + a.status];
    if (a.fixo) cls.push('fixo');
    if (a.irregular) cls.push('irregular');
    if (a.areaControlados || a.temControlado) cls.push('ctrl');
    if (a.status === 'ocupado' && a.paleteFechado) cls.push('palete');
    if (opts.match && !opts.match(a)) cls.push('dim');
    if (opts.cellClass) cls.push(opts.cellClass(a) || '');
    const icons = (a.status === 'ocupado' && a.paleteFechado ? '▣' : '') + (a.fixo ? '★' : '') + (a.irregular ? '<b class="al">⚠</b>' : '');
    const { main, qty, tip } = cellInfo(a, opts);
    return `<button type="button" class="${cls.join(' ')}" data-addr="${a.endereco}" title="${esc(tip)}" aria-label="${esc(tip)}"><span class="h">${a.endereco.slice(6)}${icons ? `<i aria-hidden="true">${icons}</i>` : ''}</span><span class="c">${esc(main)}</span>${qty ? `<span class="q">${esc(qty)}</span>` : ''}</button>`;
  }

  /* Coletor: um lado da rua por vez, para os quadrados caberem na tela e serem fáceis de tocar. */
  let lastSide = 'o';
  function mobSide(odd, even, positions, opts, lado) {
    if (!RF.layout.isMobile()) return lado ? 'um-' + lado : '';
    if (lado) return 'fixo side-' + lado;
    const has = (ps) => ps.some((p) => [...positions.get(p).values()].some((a) => !opts.match || opts.match(a)));
    const [first, other, alt] = lastSide === 'o' ? [odd, even, 'e'] : [even, odd, 'o'];
    return 'side-' + (!has(first) && has(other) ? alt : lastSide);
  }
  function setSide(sec, s) {
    lastSide = s;
    sec.classList.toggle('side-o', s === 'o');
    sec.classList.toggle('side-e', s === 'e');
    paintSide(sec);
  }
  function paintSide(sec) {
    for (const b of sec.querySelectorAll('[data-side]')) {
      const on = sec.classList.contains('side-' + b.dataset.side);
      b.className = 'btn ' + (on ? 'primary' : 'secondary');
      b.setAttribute('aria-pressed', String(on));
    }
  }
  function bindSides(host) {
    for (const sec of host.querySelectorAll('.map-street:not(.fixo)')) {
      paintSide(sec);
      RF.mobile.swipe(sec.querySelector('.map-grid'), () => setSide(sec, 'e'), () => setSide(sec, 'o'));
    }
  }

  /**
   * opts: { streets, galpao, heights, match(a)→bool (destaca estes, esmaece os demais e omite ruas sem nenhum), onlyAddrs:Set (exibe só estes),
   *         hideEmptyPositions (omite posições sem endereço exibido), cellClass(a), cellContent(a)→{main,qty,tip} }
   */
  function renderPlano(host, an, opts) {
    opts = opts || {};
    const baseHeights = opts.heights || [0, 1, 2, 3, 4, 5, 6];
    const streets = opts.streets || an.streets;
    const parts = [];
    let matched = 0, shown = 0, galpao = '';
    for (const t of P.trechos(streets, opts.galpao)) {
      const { rua, lado } = t;
      const st = P.STREETS[+rua];
      if (!st) continue;
      let heights = baseHeights.filter((h) => h >= st.min);
      const positions = new Map();
      let streetMatched = 0, streetShown = 0;
      for (const a of an.addresses) {
        if (!P.noTrecho(t, a.endereco)) continue;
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
      const side = (pos, sd) => {
        if (pos == null) return `<div class="pos empty ${sd}"></div>` + heights.map(() => `<div class="cell placeholder ${sd}"></div>`).join('');
        const m = positions.get(pos);
        return `<div class="pos ${sd}"${RF.layout.isMobile() ? ` role="button" tabindex="0" data-pos="${rua}.${U.pad2(pos)}" aria-label="Posição inteira ${rua}.${U.pad2(pos)}"` : ''}>${U.pad2(pos)}</div>` + heights.map((h) => {
          const a = m.get(h);
          if (a) return cellHtml(a, opts);
          const exists = P.heightExists(`${rua}.${U.pad2(pos)}.${U.pad2(h)}`);
          return exists ? `<div class="cell placeholder ${sd}"></div>` : `<div class="cell none ${sd}" aria-hidden="true"></div>`;
        }).join('');
      };
      const headSide = (sd) => `<div class="pos head ${sd}">Pos.</div>` + heights.map((h) => `<div class="hh ${sd}">Alt. ${U.pad2(h)}</div>`).join('');
      let rowsHtml = '';
      for (let i = 0; i < n; i++) rowsHtml += (lado === 'e' ? '' : side(odd[i], 'sd-o')) + (lado === 'o' ? '' : side(even[i], 'sd-e'));
      if (galpao !== t.galpao) { galpao = t.galpao; parts.push(`<h2 class="galpao-t">🏭 ${t.nome} <span class="small">${P.trechos(null, t.galpao).map((x) => x.rotulo).join(' · ')}</span></h2>`); }
      const lados = [lado === 'e' ? '' : `ímpar 01–${U.pad2(st.impar)}`, lado === 'o' ? '' : `par 02–${U.pad2(st.par)}`].filter(Boolean).join(' · ');
      parts.push(`
        <section class="map-street ${mobSide(odd, even, positions, opts, lado)}" aria-label="${t.rotulo}">
          <h3>${t.rotulo} <span class="muted small">${lados} · alturas ${opts.compactHeights ? heights.map(U.pad2).join(', ') : `${U.pad2(st.min)}–06`}</span></h3>
          ${lado ? '' : RF.layout.isMobile() ? '<div class="map-sides seg big" role="group" aria-label="Lado da rua"><button type="button" data-side="o">◀ Lado ímpar</button><button type="button" data-side="e">Lado par ▶</button></div>' : '<div class="map-sides"><span>◀ Lado ímpar</span><span>Lado par ▶</span></div>'}
          <div class="map-grid" style="--h:${heights.length}">
            <div class="street" style="grid-column:${lado === 'e' ? 1 : heights.length + 2};grid-row: 1 / span ${n + 1}"><span>RUA ${rua}</span></div>
            ${lado === 'e' ? '' : headSide('sd-o')}${lado === 'o' ? '' : headSide('sd-e')}
            ${rowsHtml}
          </div>
        </section>`);
    }
    host.innerHTML = parts.length ? parts.join('') : `<p class="muted">${esc(opts.emptyText || 'Nenhum endereço para exibir com estes filtros.')}</p>`;
    if (RF.layout.isMobile()) bindSides(host);
    host.onclick = (e) => {
      const s = e.target.closest('[data-side]');
      if (s) { setSide(s.closest('.map-street'), s.dataset.side); return; }
      const p = e.target.closest('[data-pos]');
      if (p) { RF.mobile.openPosition(p.dataset.pos); return; }
      const b = e.target.closest('[data-addr]');
      if (b) showAddress(b.dataset.addr);
    };
    return { matched, shown };
  }

  /* ---------------- 3D ou plano: preferência deste aparelho ---------------- */
  const MODO_KEY = 'rf_mapa_modo';
  const modo = () => { try { return g.localStorage.getItem(MODO_KEY) === 'plano' ? 'plano' : '3d'; } catch (_) { return '3d'; } };

  /** Mapa em 3D (padrão) ou plano, com o botão de troca. No coletor, sem WebGL ou com opts.plano (impressão), só o plano. */
  function render(host, an, opts) {
    opts = opts || {};
    if (opts.plano || RF.layout.isMobile() || !RF.ui.map3d || !RF.ui.map3d.ok()) return renderPlano(host, an, opts);
    host.onclick = null;
    host.classList.add('mapa-host');
    host.innerHTML = `<div class="mapa-modo seg" role="group" aria-label="Tipo de mapa" data-noprint>${[['3d', '🧊 3D'], ['plano', '▦ Plano']].map(([k, l]) => `<button type="button" class="btn sm" data-modo="${k}">${l}</button>`).join('')}</div><div class="mapa-corpo"></div>`;
    const corpo = host.querySelector('.mapa-corpo');
    const desenhar = () => {
      const m = modo();
      for (const b of host.querySelectorAll('[data-modo]')) {
        const on = b.dataset.modo === m;
        b.classList.toggle('primary', on); b.classList.toggle('secondary', !on);
        b.setAttribute('aria-pressed', String(on));
      }
      corpo.onclick = null;
      return m === '3d' ? RF.ui.map3d.render(corpo, an, opts, host.id || 'mapa') : renderPlano(corpo, an, opts);
    };
    for (const b of host.querySelectorAll('[data-modo]')) b.onclick = () => { try { g.localStorage.setItem(MODO_KEY, b.dataset.modo); } catch (_) {} desenhar(); };
    // a impressão da página sai sempre com o mapa plano
    host.__plano = () => { const t = document.createElement('div'); renderPlano(t, an, opts); return t.innerHTML; };
    return desenhar();
  }

  /** Filtros de galpão e rua, ligados entre si. `mem` guarda { galpao, rua }; `fn` é chamada a cada troca. */
  const localHtml = '<label class="dt-field"><span>Galpão</span><select data-loc="galpao"></select></label><label class="dt-field"><span>Rua</span><select data-loc="rua"></select></label>';
  function ligarLocal(el, mem, fn) {
    const sg = el.querySelector('[data-loc=galpao]'), sr = el.querySelector('[data-loc=rua]');
    const pintar = () => {
      const l = P.trechos(null, mem.galpao);
      if (!l.some((t) => t.rua === mem.rua)) mem.rua = '';
      sg.innerHTML = '<option value="">Todos</option>' + P.GALPOES.map((x) => `<option value="${x.galpao}">${x.nome}</option>`).join('');
      sr.innerHTML = '<option value="">Todas</option>' + [...new Set(l.map((t) => t.rua))].map((r) => `<option value="${r}">${mem.galpao ? l.find((t) => t.rua === r).rotulo : 'Rua ' + r}</option>`).join('');
      sg.value = mem.galpao || ''; sr.value = mem.rua || '';
    };
    sg.onchange = () => { mem.galpao = sg.value; pintar(); fn(); };
    sr.onchange = () => { mem.rua = sr.value; fn(); };
    pintar();
    return pintar;
  }

  /** Legenda padrão — as mesmas cores em todos os mapas. */
  function legend(extra) {
    const html = `<div class="legend" aria-label="Legenda">
      <span class="lg st-ocupado">■ Ocupado (2+ produtos)</span><span class="lg st-ocupado palete">▣ Palete fechado (1 produto)</span>
      <span class="lg st-vazio">□ Vazio</span><span class="lg fixo-vazio">★ Fixo vazio</span>
      <span class="lg irregular">⚠ Com alerta</span><span class="lg fixo">★ Endereço fixo</span>
      <span class="lg ctrl">🔒 Controlado</span><span class="lg ctrl">🔒 Controlado com irregularidade <b class="al">⚠</b></span>${extra || ''}</div>`;
    return RF.layout.isMobile() ? `<details class="leg-box"><summary>🎨 Legenda das cores</summary>${html}</details>` : html;
  }

  /** Texto de onde pegar o produto para um fixo vazio (com sequência e lote). */
  function fixedPickHtml(fs) {
    const o = fs.origemSugerida;
    const loc = (l) => `<strong>${esc(l.endereco)}</strong> (seq. ${l.sequencia ?? '—'}${l.lote ? `, lote ${esc(l.lote)}` : ''}, ${U.fmtNum(l.quantidade)} un.)`;
    let h;
    if (!o) h = `O produto ${esc(fs.codigo)} não foi encontrado em nenhum local e não há produto em sequência 1 nas alturas 05/06 compatível para ocupar o fixo temporariamente.`;
    else if (o.tipo === 'temporario') h = `O produto ${esc(fs.codigo)} não foi encontrado em nenhum local. Por enquanto, coloque o produto <strong>${esc(o.codigo)}</strong> — ${RF.ui.prodName(o)} (sequência 1 em altura 05/06) que está em ${loc(o)}.`;
    else h = `Pegar o produto ${esc(fs.codigo)} em ${loc(o)}${o.sequencia !== 1 ? ' — não há o produto em sequência 1 em outro local' : ''}.`;
    return h + RF.suggestions.locais(fs).map(([t, l]) => `<br><strong>${t}:</strong> ${l.map(loc).join(', ')}.`).join('');
  }

  /** Produto no endereço fixo de outro, ou em sequência 1 fora do fixo dele: mostra qual é o fixo certo e quanto há lá. */
  function fixoDoProduto(r, an, addr) {
    const errado = Number(r.estoque) > 0 && an.fixoCerto(r).length > 0;
    if (!an.hasImport || (r.sequencia !== 1 && !errado) || !(Number(r.estoque) > 0)) return '';
    const fixos = RF.suggestions.fixosDoProduto(an, r.codigo);
    if (!fixos.length || fixos.some((f) => f.endereco === addr)) return '';
    return `<div class="fx-hint${errado ? ' errado' : ''}"><b>${errado ? '⚠ Está no endereço fixo errado. O fixo correto dele é:' : '★ Tem endereço fixo:'}</b> ${fixos.map((f) => `<button type="button" class="link addr" data-go-addr="${esc(f.endereco)}">${esc(f.endereco)}</button> <span>${esc(f.texto)}</span>`).join(' · ')}</div>`;
  }

  /** Conteúdo exato de um endereço (independe de filtros anteriores). */
  /** Coletor: um cartão por registro, com todas as informações do produto no endereço. */
  function mobileCard(r, an, f, addr) {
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
      <h4>${RF.ui.prodName(r, 'Produto sem nome')}</h4>
      ${fixoDoProduto(r, an, addr)}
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
      if (an.controlledOutside.some((r) => r.endereco === addr)) issues.push('Produto controlado fora da área: levar para a Rua 03');
    }
    const fs = f ? an.fixedStatus.find((x) => x.endereco === addr) : null;
    const physical = P.classify(addr);
    const rows = recs.slice().sort((x, y) => (String(x.codigo) < String(y.codigo) ? -1 : 1));
    const mob = RF.layout.isMobile();
    const body = `
      ${mob ? RF.mobile.addrNav(addr) : ''}
      <div class="addr-head">
        <div class="addr-big">${esc(addr)}</div>
        <div class="addr-tags">
          ${a ? RF.ui.pill(STATUS_LABEL[a.status], 'st-' + a.status) : RF.ui.pill(physical === 'rua07' ? 'Rua 07 — fora das consultas' : 'Fora do mapa do pulmão', 'warn')}
          ${a && a.status === 'ocupado' && a.paleteFechado ? RF.ui.pill('Palete fechado', 'blue', '▣') : ''}
          ${a && a.areaControlados ? RF.ui.pill('Área de controlados', 'purple', '▌') : ''}
          ${f ? RF.ui.pill('Endereço fixo', 'orange', '★') : ''}
          ${P.galpaoOf(addr) ? RF.ui.pill(P.galpaoNome(P.galpaoOf(addr)), 'gray', '🏭') : ''}
        </div>
      </div>
      ${f ? `<p class="fixed-info"><strong>★ Fixo de:</strong> ${esc(f.codigo)} — ${RF.ui.prodName(f, 'sem nome no cadastro')}</p>` : ''}
      ${fs && fs.status === 'vazio' ? `<div class="alert info">★ Fixo vazio. ${fixedPickHtml(fs)}</div>` : ''}
      ${issues.length ? `<div class="alert warn"><strong>⚠ Irregularidades:</strong> ${esc(issues.join(' · '))}</div>` : ''}
      ${!an.hasImport ? '<div class="alert info">Nenhum relatório aplicado ainda: a ocupação deste endereço é desconhecida.</div>' : ''}
      <p><strong>${rows.length}</strong> registro(s) neste endereço · <strong>${U.fmtNum(a ? a.total : rows.reduce((s, r) => s + Math.max(0, Number(r.estoque)), 0))}</strong> unidade(s)</p>
      ${rows.length && RF.layout.isMobile() ? `<div class="pcards">${rows.map((r) => mobileCard(r, an, f, addr)).join('')}</div>` : rows.length ? `<table class="mini"><thead><tr><th>Código</th><th>Produto</th><th>Lote</th><th>Validade</th><th>Seq.</th><th>Estoque</th></tr></thead><tbody>
        ${rows.map((r) => `<tr class="${Number(r.estoque) > 0 ? '' : 'zero'}"><td>${esc(r.codigo)}</td><td>${RF.ui.prodName(r)}${fixoDoProduto(r, an, addr)}</td><td>${esc(r.lote)}</td><td>${U.fmtDate(r.validade)}</td><td>${r.sequencia == null ? '—' : r.sequencia}</td><td class="t-num">${U.fmtNum(r.estoque)}</td></tr>`).join('')}
      </tbody></table>` : '<p class="muted">Nenhum produto registrado neste endereço no último relatório.</p>'}`;
    RF.ui.modal({
      title: `Endereço ${addr}`, body: RF.ui.raw(body), wide: true,
      actions: [
...(RF.layout.isMobile() ? [] : [{ label: '🖨 Imprimir', cls: 'secondary', onClick: (dlg) => { RF.ui.printHtml(`Endereço ${addr}`, dlg.querySelector('.modal-body') ? dlg.querySelector('.modal-body').innerHTML : body); return false; } }]),
        ...(RF.layout.isMobile() ? [] : [{ label: 'Ver na lista de produtos', cls: 'secondary', value: 'list', onClick: () => { RF.router.go('produtos', { endereco: addr }); } }]),
        { label: 'Fechar', cls: 'primary', value: null },
      ],
    });
    const dlg = [...document.querySelectorAll('.modal-back')].pop().querySelector('.modal');
    if (mob) RF.mobile.enhanceAddress(dlg, addr);
    else dlg.addEventListener('click', (e) => { const b = e.target.closest('[data-go-addr]'); if (b) { dlg.querySelector('header .close').click(); showAddress(b.dataset.goAddr); } });
  }

  RF.ui = RF.ui || {};
  RF.ui.map = { render, localHtml, ligarLocal, cellInfo, legend, showAddress, STATUS_LABEL };
})(window);
