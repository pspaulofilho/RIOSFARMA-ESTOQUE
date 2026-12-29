/* RIOSFARMA — Endereços vazios (endereços distintos sem nenhum registro com saldo positivo). */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const { esc } = U;
  const { C, bindAddrLinks } = RF.pagesCommon;
  const P = RF.physical;

  RF.router.register('vazios', {
    title: 'Endereços vazios',
    render(el, params) {
      const an = RF.store.analysis();
      const li = RF.store.state.lastImport;
      const c = an.emptyCounts;
      let cat = params.cat || '';
      const sum = c.controlados + c.fixos + c.outros;
      const box = (k, label, n, kind, icon) => `<button class="kpi ${kind} ${cat === k ? 'selected' : ''}" data-cat="${k}" aria-pressed="${cat === k}"><span class="kpi-ico" aria-hidden="true">${icon}</span><span class="kpi-label">${label}</span><strong class="kpi-value">${an.hasImport ? U.fmtNum(n) : '—'}</strong></button>`;
      el.innerHTML = `
        ${RF.layout.heading('Endereços vazios', 'Endereço do mapa do pulmão sem nenhum produto com saldo no último relatório aplicado. Contagem por endereço distinto; a Rua 07 não participa.')}
        ${RF.layout.noImportNotice()}
        <section class="kpis four">
          ${box('', 'Total de vazios', c.total, 'green', '⬜')}
          ${box('controlados', 'Vazios da área de controlados', c.controlados, 'purple', '🔒')}
          ${box('outros', 'Endereços vazios (demais)', c.outros, 'green', '□')}
          ${box('fixos', 'Endereços fixos vazios', c.fixos, 'green', '★')}
        </section>
        ${an.hasImport ? `<p class="small ${sum === c.total ? 'ok-text' : 'warn-text'}">${sum === c.total ? '✔' : '⚠'} Conferência: ${U.fmtNum(c.controlados)} + ${U.fmtNum(c.outros)} + ${U.fmtNum(c.fixos)} = ${U.fmtNum(sum)} (total ${U.fmtNum(c.total)}). Um endereço fixo dentro da área de controlados é contado como controlados.</p>` : ''}
        <div class="alert info">ℹ A contagem representa o último relatório aplicado${li ? ` (${esc(U.fmtDateTime(li.data))})` : ''} sobre o mapa do pulmão.</div>
        ${li && li.errosDesconsiderados ? `<div class="alert warn">⚠ A última importação desconsiderou ${U.fmtNum(li.errosDesconsiderados)} linha(s) com erro. Isso pode afetar a identificação de vazios. Veja o <a href="#/historico">histórico</a>.</div>` : ''}
        <div class="filters-bar">${RF.ui.map.localHtml}</div>
        <section class="panel" id="v-sum"></section>
        <section class="panel">
          <h2>Mapa dos endereços vazios</h2>
          <p class="small muted">Mapa geral com destaque nos endereços vazios (conforme a categoria escolhida acima); os demais ficam esmaecidos e só aparecem as ruas com vazios. Clique para ver o endereço.</p>
          ${RF.ui.map.legend()}
          <div id="vmap"></div>
        </section>
        <div id="t"></div>`;
      bindAddrLinks(el);
      const loc = { galpao: params.galpao || '', rua: params.rua || '' };
      const drawMap = () => RF.ui.map.render(el.querySelector('#vmap'), an, {
        streets: loc.rua ? [loc.rua] : an.streets, galpao: loc.galpao,
        match: ((set) => (a) => set.has(a.endereco))(new Set(an.empties.filter((x) => !cat || x.categoria === cat).map((x) => x.endereco))),
        emptyText: an.hasImport ? 'Nenhum endereço vazio com este filtro.' : 'Disponível após a primeira importação.',
      });
      /** Quantidade de vazios por rua e por altura (respeita a categoria, o galpão e a rua escolhidos). */
      const heights = [...new Set(an.addresses.map((a) => String(a.endereco || a).slice(6)))].filter(Boolean).sort();
      const TRECHOS = P.trechos();
      const chave = (e) => TRECHOS.find((t) => P.noTrecho(t, e)).id + '|' + e.slice(6);
      const exists = new Set(an.addresses.map((a) => chave(a.endereco)));
      const drawSum = () => {
        const host = el.querySelector('#v-sum');
        if (!an.hasImport) { host.innerHTML = '<h2>Vazios por rua e por altura</h2><p class="muted">Disponível após a primeira importação.</p>'; return; }
        const list = an.empties.filter((x) => !cat || x.categoria === cat);
        const cnt = new Map();
        for (const x of list) { const k = chave(x.endereco); cnt.set(k, (cnt.get(k) || 0) + 1); }
        const rua = loc.rua;
        const n = (t, h) => cnt.get(t.id + '|' + h) || 0;
        // altura existe na rua? (endereço físico cadastrado no mapa)
        const has = (t, h) => exists.has(t.id + '|' + h);
        const X = '<span class="vs-x" title="Esta altura não existe nesta rua">X</span>';
        const streets = P.trechos(rua ? [rua] : null, loc.galpao);
        const byH = heights.map((h) => streets.reduce((s, r) => s + n(r, h), 0));
        const hHas = heights.map((h) => streets.some((r) => has(r, h)));
        const tot = byH.reduce((s, v) => s + v, 0);
        const catTxt = cat ? ` · categoria: ${esc(RF.analysis.CATEGORY_LABEL[cat])}` : '';
        const galpoes = P.GALPOES.filter((x) => streets.some((t) => t.galpao === x.galpao));
        const linha = (t) => { const row = heights.map((h) => n(t, h)), tr = row.reduce((s, v) => s + v, 0); return `<tr><td>${rua ? esc(t.rotulo) : `<button class="link" data-vrua="${t.id}" title="Ver vazios por altura da ${esc(t.rotulo)}">${esc(t.rotulo)}</button>`}</td>${row.map((v, i) => (has(t, heights[i]) ? `<td class="t-num${v ? '' : ' muted'}">${U.fmtNum(v)}</td>` : `<td class="t-num">${X}</td>`)).join('')}<td class="t-num"><strong>${U.fmtNum(tr)}</strong></td></tr>`; };
        const total = (rot, ts) => { const v = heights.map((h) => ts.reduce((s, t) => s + n(t, h), 0)); return `<tr class="vs-total"><td><strong>${rot}</strong></td>${v.map((x, i) => `<td class="t-num">${ts.some((t) => has(t, heights[i])) ? `<strong>${U.fmtNum(x)}</strong>` : X}</td>`).join('')}<td class="t-num"><strong>${U.fmtNum(v.reduce((s, x) => s + x, 0))}</strong></td></tr>`; };
        host.innerHTML = `<h2>${rua ? `Vazios por altura — Rua ${esc(rua)}` : 'Vazios por rua e por altura'}</h2>
          <div class="vs-heights">${heights.map((h, i) => (hHas[i] ? `<div class="vs-h"><span class="vs-l">Altura ${esc(h)}</span><strong class="vs-n">${U.fmtNum(byH[i])}</strong></div>` : '')).join('')}<div class="vs-h vs-tot"><span class="vs-l">Total${rua ? ` Rua ${esc(rua)}` : ''}</span><strong class="vs-n">${U.fmtNum(tot)}</strong></div></div>
          <div class="dt-wrap"><table class="mini vs-table"><thead><tr><th>Rua</th>${heights.map((h) => `<th class="t-num">Alt. ${esc(h)}</th>`).join('')}<th class="t-num">Total</th></tr></thead><tbody>
            ${galpoes.map((x) => { const ts = streets.filter((s) => s.galpao === x.galpao); return ts.map(linha).join('') + total(x.nome, ts); }).join('')}
            ${galpoes.length > 1 ? total('Total', streets) : ''}
          </tbody></table></div>
          <p class="small muted">Endereços distintos sem saldo${catTxt}. X = altura que não existe na rua. ${rua ? 'Escolha “Todas” para ver todas as ruas.' : 'Clique em uma rua para ver os vazios por altura dela.'}</p>`;
        host.querySelectorAll('[data-vrua]').forEach((b) => (b.onclick = () => { const x = TRECHOS.find((s) => s.id === b.dataset.vrua); loc.rua = x.rua; loc.galpao = x.lado ? x.galpao : loc.galpao; pintarLocal(); mudou(); }));
      };
      const mudou = () => { drawSum(); drawMap(); };
      const pintarLocal = RF.ui.map.ligarLocal(el, loc, mudou);
      drawSum();
      drawMap();
      const t = RF.ui.table(el.querySelector('#t'), {
        id: 'vazios', title: 'Endereços vazios', rows: an.empties, sort: 'endereco', seqKey: null,
        extraFilter: (r) => !cat || r.categoria === cat,
        extraDescribe: () => (cat ? `categoria: ${RF.analysis.CATEGORY_LABEL[cat]}` : ''),
        onShowAll: () => { cat = ''; paint(); drawSum(); drawMap(); },
        columns: [
          C.endereco,
          { key: 'rua', label: 'Rua', width: '4rem' },
          { key: 'posicao', label: 'Posição', width: '5rem', get: (r) => r.endereco.slice(3, 5) },
          { key: 'altura', label: 'Altura', width: '5rem', get: (r) => r.endereco.slice(6) },
          { key: 'categoria', label: 'Categoria', width: '12rem', get: (r) => RF.analysis.CATEGORY_LABEL[r.categoria], render: (r) => RF.ui.pill(RF.analysis.CATEGORY_LABEL[r.categoria], r.categoria === 'controlados' ? 'purple' : r.categoria === 'fixos' ? 'green' : 'green') },
          { key: 'fixoDe', label: 'Fixo de', get: (r) => { const f = RF.store.state.fixed[r.endereco]; return f ? `${f.codigo} — ${f.descricao || ''}` : ''; } },
        ],
      });
      const paint = () => el.querySelectorAll('[data-cat]').forEach((b) => { b.classList.toggle('selected', b.dataset.cat === cat); b.setAttribute('aria-pressed', String(b.dataset.cat === cat)); });
      el.querySelectorAll('[data-cat]').forEach((b) => (b.onclick = () => { cat = b.dataset.cat; paint(); drawSum(); drawMap(); t.state.page = 1; t.refresh(); }));
    },
  });
})(window);
