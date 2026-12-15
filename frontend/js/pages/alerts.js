/* RIOSFARMA — Alertas e sugestões de organização. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const { esc } = U;
  const { C, addrLink, bindAddrLinks } = RF.pagesCommon;

  RF.router.register('alertas', {
    title: 'Alertas e sugestões',
    render(el, params) {
      const an = RF.store.analysis();
      const items = [
        ['Palete fechado em altura irregular', an.closedIrregular.length, 'mapa?filtro=palete-irregular', '▣'],
        ['Sequência 1 em altura irregular (05/06)', an.seq1High.length, 'sequencia', '⬇'],
        ['Produtos fora do endereço correto', an.outOfPlace.length, 'fora', '↪'],
        ['Produto incorreto em endereço fixo', an.fixedWrong.length, 'fixos', '★'],
        ['Controlados fora da área', an.controlledOutside.length, 'controlados?ver=fora', '🔒'],
        ['Endereços fixos vazios', an.fixedEmpty.length, 'fixos', '★'],
        ['Sequência 5+ em altura irregular', an.seqIrregular.length, 'sequencia', '⚠'],
        ['Validades vencidas ou em até 14 meses', an.validity.length, 'validades', '⏳'],
        ['Mesmo lote em vários endereços', an.multiLots.length, 'lotes', '🧩'],
      ];
      el.innerHTML = `
        ${RF.layout.heading('Alertas e sugestões', 'Resumo das irregularidades e sugestões de organização. Prioridade máxima: palete fechado (endereço com um único produto) em altura irregular. Depois, sequência 1 nas alturas 05/06.')}
        ${RF.layout.noImportNotice()}
        <section class="alert-list">${items.map(([l, n, r, i]) => `<a class="alert-item ${n ? 'has' : 'ok'}" href="#/${r}"><span class="ai-ico" aria-hidden="true">${n ? i : '✔'}</span><span>${esc(l)}</span><strong>${an.hasImport ? U.fmtNum(n) : '—'}</strong><span class="sr">${n ? 'com ocorrências' : 'sem ocorrências'}</span></a>`).join('')}</section>
        <section class="panel">
          <h2>Sugestões de organização</h2>
          <p class="small muted">Destinos sugeridos entre endereços do mapa vazios no último relatório, respeitando os vínculos fixos, a área de controlados e as alturas permitidas para cada sequência. Endereço fixo vazio: indica onde pegar o produto correto (ou, sem ele, um palete fechado em sequência 1 de 05/06, temporariamente).</p>
          <div id="sug"></div>
        </section>`;
      bindAddrLinks(el);
      const prio = { 1: 'Máxima', 2: 'Alta', 3: 'Alta', 4: 'Média', 5: 'Média' };
      const K = RF.suggestions.keyOf;
      const markOf = (r) => RF.store.sugMarks()[K(r)];
      const ESTADO = { feita: ['✔ Feita', 'green'], ignorada: ['⊘ Ignorada', 'gray'] };
      let soPalete = params.palete === '1';
      let sit = params.sit || 'pendentes';
      const sitOk = (r) => { const m = markOf(r); return sit === 'todas' || (sit === 'pendentes' ? !m : m && m.estado === (sit === 'feitas' ? 'feita' : 'ignorada')); };
      const counts = () => { const m = RF.store.sugMarks(); let f = 0, i = 0; for (const s of an.suggestions) { const x = m[K(s)]; if (x) x.estado === 'feita' ? f++ : i++; } return { pendentes: an.suggestions.length - f - i, feitas: f, ignoradas: i, todas: an.suggestions.length }; };
      const panel = el.querySelector('#sug');
      panel.insertAdjacentHTML('beforebegin', `<div class="sug-bar"><button class="btn primary sm" id="sug-print">🖨 Lista de movimentações por rua</button>
        <label class="dt-field"><span>Rua da lista</span><select id="sug-rua"><option value="">Todas (uma folha por rua)</option>${an.streets.map((x) => `<option value="${x}">Rua ${x}</option>`).join('')}</select></label>
        <span class="small muted">Imprime as sugestões pendentes (com os filtros desta tabela) na ordem de percurso, com quadrado para marcar “feito”.</span></div>`);
      const t = RF.ui.table(panel, {
        id: 'sugestoes', title: 'Sugestões de organização', rows: an.suggestions, sort: 'prioridade',
        extraFilter: (r) => (!soPalete || r.paleteFechado) && sitOk(r),
        extraDescribe: () => [sit !== 'todas' ? `situação: ${sit}` : '', soPalete ? 'somente palete fechado' : ''].filter(Boolean).join(' · '),
        extraFilters: (box, apply) => {
          const paint = () => { const c = counts(); box.innerHTML = `<div class="seg" role="group" aria-label="Situação">${[['pendentes', 'Pendentes'], ['feitas', '✔ Feitas'], ['ignoradas', '⊘ Ignoradas'], ['todas', 'Todas']].map(([k, l]) => `<button class="btn sm ${sit === k ? 'primary' : 'secondary'}" data-sit="${k}" aria-pressed="${sit === k}">${l} (${U.fmtNum(c[k])})</button>`).join('')}</div> <label class="check"><input type="checkbox" data-pal ${soPalete ? 'checked' : ''}> Somente palete fechado</label>`;
            box.querySelector('[data-pal]').onchange = (e) => { soPalete = e.target.checked; apply(); };
            box.querySelectorAll('[data-sit]').forEach((b) => (b.onclick = () => { sit = b.dataset.sit; paint(); apply(); })); };
          box.__paint = paint;
          paint();
        },
        emptyText: an.hasImport ? (sit === 'pendentes' && an.suggestions.length ? 'Nenhuma sugestão pendente. 👍' : 'Nenhuma sugestão nesta situação.') : 'Disponível após a primeira importação.',
        columns: [
          { key: 'acoes', label: 'Marcar', type: 'actions', width: '6.2rem' },
          { key: 'prioridade', label: 'Prioridade', type: 'num', width: '6.5rem', render: (r) => `<span class="pill ${r.prioridade === 1 ? 'red' : r.prioridade < 4 ? 'orange' : 'blue'}">${r.prioridade === 1 ? '🔺 ' : ''}${prio[r.prioridade]}</span>`, csv: (r) => prio[r.prioridade] },
          { key: 'tipo', label: 'Tipo', width: '11rem' },
          { key: 'paleteFechado', label: 'Palete', width: '6.5rem', get: (r) => (r.paleteFechado ? 'Palete fechado' : ''), render: (r) => (r.paleteFechado ? RF.ui.pill('▣ Fechado', 'blue') : '') },
          C.codigo, C.descricao, C.lote, C.sequencia, { ...C.estoque, label: 'Qtd.' },
          { key: 'origem', label: 'Origem', width: '7rem', render: (r) => addrLink(r.origem) },
          { key: 'destino', label: 'Destino sugerido', width: '8rem', render: (r) => (r.destino ? addrLink(r.destino) : '<span class="muted">—</span>'), csv: (r) => r.destino || '—' },
          { key: 'observacao', label: 'Observação', width: '12rem' },
          { key: 'situacao', label: 'Situação', width: '7.5rem', hidden: true, get: (r) => { const m = markOf(r); return m ? ESTADO[m.estado][0] : 'Pendente'; }, render: (r) => { const m = markOf(r); return m ? `${RF.ui.pill(ESTADO[m.estado][0], ESTADO[m.estado][1])}<br><span class="small muted">${esc(U.fmtDateTime(m.em))}</span>` : '<span class="muted">Pendente</span>'; } },
        ],
        actions: [
          { label: '✔ Feita', cls: 'primary', show: (r) => !markOf(r), onClick: (r) => mark(r, 'feita') },
          { label: '⊘ Ignorar', show: (r) => !markOf(r), onClick: (r) => mark(r, 'ignorada') },
          { label: '↺ Desfazer', show: (r) => !!markOf(r), onClick: (r) => mark(r, null) },
        ],
      });
      async function mark(r, v) {
        try { await RF.store.setSugMark(K(r), v); } catch (e) { RF.ui.toast && RF.ui.toast('Não foi possível salvar: ' + e.message, 'error'); return; }
        const box = el.querySelector('.dt-extra'); if (box && box.__paint) box.__paint();
        t.refresh();
      }

      /* Lista de movimentações por rua (impressão): pendentes, filtros da tabela, ordem de percurso. */
      el.querySelector('#sug-print').onclick = () => {
        const rua = el.querySelector('#sug-rua').value;
        const list = t.getFiltered().filter((r) => !markOf(r) && (!rua || r.origem.slice(0, 2) === rua));
        if (!list.length) { alert('Nenhuma sugestão pendente para imprimir com estes filtros.'); return; }
        const order = (a, b) => (a.origem < b.origem ? -1 : a.origem > b.origem ? 1 : a.prioridade - b.prioridade);
        const groups = new Map();
        for (const r of list.slice().sort(order)) { const k = r.origem.slice(0, 2); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
        const html = [...groups].map(([k, rows], gi) => `<section class="mov-page${gi ? ' pb' : ''}"><h2 class="print-sub">Rua ${esc(k)} — ${rows.length} movimentação(ões)</h2>
          <table class="print-table mov"><thead><tr><th class="ck">Feito</th><th>Origem</th><th>Prior.</th><th>Código</th><th class="col-descricao">Produto</th><th>Lote</th><th>Seq.</th><th>Qtd.</th><th>Destino</th><th>Observação</th></tr></thead><tbody>
          ${rows.map((r) => `<tr><td class="ck">☐</td><td class="nw"><strong>${esc(r.origem)}</strong></td><td>${esc(prio[r.prioridade])}</td><td class="nw">${esc(r.codigo)}</td><td class="col-descricao">${esc(r.descricao || '')}</td><td>${esc(r.lote || '')}</td><td>${r.sequencia ?? '—'}</td><td class="nw">${U.fmtNum(r.estoque)}</td><td class="nw"><strong>${esc(r.destino || '—')}</strong></td><td>${esc(r.tipo)}${r.observacao ? ' — ' + esc(r.observacao) : ''}</td></tr>`).join('')}
          </tbody></table><p class="small">Responsável: ____________________ &nbsp; Data: ___/___/______</p></section>`).join('');
        RF.ui.printHtml(rua ? `Movimentações — Rua ${rua}` : 'Movimentações por rua', html);
      };
    },
  });
})(window);
