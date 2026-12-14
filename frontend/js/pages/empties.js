/* RIOSFARMA — Endereços vazios (endereços distintos sem nenhum registro com saldo positivo). */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const { esc } = U;
  const { C, bindAddrLinks } = RF.pagesCommon;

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
        <section class="panel" id="v-sum"></section>
        <section class="panel">
          <div class="panel-head-row"><h2>Mapa dos endereços vazios</h2>
            <label class="dt-field"><span>Rua</span><select id="v-rua"><option value="">Todas</option>${an.streets.map((s) => `<option value="${s}">Rua ${s}</option>`).join('')}</select></label></div>
          <p class="small muted">Mapa geral com destaque nos endereços vazios (conforme a categoria escolhida acima); os demais ficam esmaecidos e só aparecem as ruas com vazios. Clique para ver o endereço.</p>
          ${RF.ui.map.legend()}
          <div id="vmap"></div>
        </section>
        <div id="t"></div>`;
      bindAddrLinks(el);
      let rua = params.rua || '';
      el.querySelector('#v-rua').value = rua;
      const drawMap = () => RF.ui.map.render(el.querySelector('#vmap'), an, {
        streets: rua ? [rua] : an.streets,
        match: ((set) => (a) => set.has(a.endereco))(new Set(an.empties.filter((x) => !cat || x.categoria === cat).map((x) => x.endereco))),
        emptyText: an.hasImport ? 'Nenhum endereço vazio com este filtro.' : 'Disponível após a primeira importação.',
      });
      /** Quantidade de vazios por rua e por altura (respeita a categoria e a rua escolhidas). */
      const heights = [...new Set(an.addresses.map((a) => String(a.endereco || a).slice(6)))].filter(Boolean).sort();
      const exists = new Set(an.addresses.map((a) => a.endereco.slice(0, 2) + '|' + a.endereco.slice(6)));
      const drawSum = () => {
        const host = el.querySelector('#v-sum');
        if (!an.hasImport) { host.innerHTML = '<h2>Vazios por rua e por altura</h2><p class="muted">Disponível após a primeira importação.</p>'; return; }
        const list = an.empties.filter((x) => !cat || x.categoria === cat);
        const cnt = new Map();
        for (const x of list) { const k = x.endereco.slice(0, 2) + '|' + x.endereco.slice(6); cnt.set(k, (cnt.get(k) || 0) + 1); }
        const n = (r, h) => cnt.get(r + '|' + h) || 0;
        // altura existe na rua? (endereço físico cadastrado no mapa)
        const has = (r, h) => exists.has(r + '|' + h);
        const X = '<span class="vs-x" title="Esta altura não existe nesta rua">✕</span>';
        const streets = rua ? [rua] : an.streets;
        const byH = heights.map((h) => streets.reduce((s, r) => s + n(r, h), 0));
        const hHas = heights.map((h) => streets.some((r) => has(r, h)));
        const tot = byH.reduce((s, v) => s + v, 0);
        const catTxt = cat ? ` · categoria: ${esc(RF.analysis.CATEGORY_LABEL[cat])}` : '';
        host.innerHTML = `<div class="panel-head-row"><h2>${rua ? `Vazios por altura — Rua ${esc(rua)}` : 'Vazios por rua e por altura'}</h2>
            <label class="dt-field"><span>Rua</span><select id="v-rua2"><option value="">Todas</option>${an.streets.map((s) => `<option value="${s}" ${s === rua ? 'selected' : ''}>Rua ${s}</option>`).join('')}</select></label></div>
          <div class="vs-heights">${heights.map((h, i) => `<div class="vs-h${hHas[i] ? '' : ' vs-none'}"${hHas[i] ? '' : ` title="A altura ${esc(h)} não existe ${rua ? `na Rua ${esc(rua)}` : 'em nenhuma rua'}"`}><span class="vs-l">Altura ${esc(h)}</span><strong class="vs-n">${hHas[i] ? U.fmtNum(byH[i]) : '✕'}</strong></div>`).join('')}<div class="vs-h vs-tot"><span class="vs-l">Total${rua ? ` Rua ${esc(rua)}` : ''}</span><strong class="vs-n">${U.fmtNum(tot)}</strong></div></div>
          <div class="dt-wrap"><table class="mini vs-table"><thead><tr><th>Rua</th>${heights.map((h) => `<th class="t-num">Alt. ${esc(h)}</th>`).join('')}<th class="t-num">Total</th></tr></thead><tbody>
            ${streets.map((r) => { const row = heights.map((h) => n(r, h)); const t = row.reduce((s, v) => s + v, 0); return `<tr><td>${rua ? `Rua ${esc(r)}` : `<button class="link" data-vrua="${esc(r)}" title="Ver vazios por altura da Rua ${esc(r)}">Rua ${esc(r)}</button>`}</td>${row.map((v, i) => (has(r, heights[i]) ? `<td class="t-num${v ? '' : ' muted'}">${U.fmtNum(v)}</td>` : `<td class="t-num">${X}</td>`)).join('')}<td class="t-num"><strong>${U.fmtNum(t)}</strong></td></tr>`; }).join('')}
            ${streets.length > 1 ? `<tr class="vs-total"><td><strong>Total</strong></td>${byH.map((v, i) => `<td class="t-num">${hHas[i] ? `<strong>${U.fmtNum(v)}</strong>` : X}</td>`).join('')}<td class="t-num"><strong>${U.fmtNum(tot)}</strong></td></tr>` : ''}
          </tbody></table></div>
          <p class="small muted">Endereços distintos sem saldo${catTxt}. <span class="vs-x">✕</span> = altura que não existe na rua. ${rua ? 'Escolha “Todas” para ver todas as ruas.' : 'Clique em uma rua para ver os vazios por altura dela.'}</p>`;
        host.querySelector('#v-rua2').onchange = (e) => setRua(e.target.value);
        host.querySelectorAll('[data-vrua]').forEach((b) => (b.onclick = () => setRua(b.dataset.vrua)));
      };
      const setRua = (v) => { rua = v; el.querySelector('#v-rua').value = v; drawSum(); drawMap(); };
      el.querySelector('#v-rua').onchange = (e) => setRua(e.target.value);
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
