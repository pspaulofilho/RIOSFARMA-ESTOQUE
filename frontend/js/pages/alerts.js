/* RIOSFARMA — Alertas e sugestões de organização + conferência de registros fora da base física. */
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
        ['Produtos fora do endereço correto', an.outOfPlace.length, 'fora', '↪'],
        ['Produto incorreto em endereço fixo', an.fixedWrong.length, 'fixos', '★'],
        ['Controlados fora da área', an.controlledOutside.length, 'controlados?ver=fora', '🔒'],
        ['Sequência 4+ em altura 00–04', an.seqIrregular.length, 'sequencia', '⚠'],
        ['Validades vencidas ou em até 14 meses', an.validity.length, 'validades', '⏳'],
        ['Produto/lote/validade em vários endereços', an.multiLots.length, 'lotes', '🧩'],
        ['Registros com saldo em altura inexistente', an.invalidHeightPositive.length, 'alertas?sec=conferencia', '⛔'],
      ];
      el.innerHTML = `
        ${RF.layout.heading('Alertas e sugestões', 'Resumo das irregularidades e sugestões de organização. Sequência 1 em altura 05/06 é a prioridade máxima.')}
        ${RF.layout.noImportNotice()}
        <section class="alert-list">${items.map(([l, n, r, i]) => `<a class="alert-item ${n ? 'has' : 'ok'}" href="#/${r}"><span class="ai-ico" aria-hidden="true">${n ? i : '✔'}</span><span>${esc(l)}</span><strong>${an.hasImport ? U.fmtNum(n) : '—'}</strong><span class="sr">${n ? 'com ocorrências' : 'sem ocorrências'}</span></a>`).join('')}</section>
        <section class="panel">
          <h2>Sugestões de organização</h2>
          <p class="small muted">Destinos sugeridos somente entre endereços físicos existentes, vazios no último relatório, não bloqueados, respeitando vínculos fixos e a área de controlados (reservada a produtos controlados). Os relatórios não informam capacidade: confirme disponibilidade e capacidade no local antes de mover.</p>
          <div id="sug"></div>
        </section>
        <section class="panel" id="conferencia">
          <h2>Conferência da base física</h2>
          <p class="small">Registros preservados para conferência, que <strong>não</strong> contam como ocupação física válida: saldo positivo em altura declarada inexistente (${U.fmtNum(an.invalidHeightPositive.length)}), Rua 07 (${U.fmtNum(an.rua07.length)} registro(s), fora das consultas)${an.fixedInvalid.length ? `, endereços fixos em local inexistente (${an.fixedInvalid.length})` : ''}.</p>
          <div id="conf"></div>
          ${an.fixedInvalid.length ? `<h3>Endereços fixos cadastrados em local fisicamente inexistente</h3><ul>${an.fixedInvalid.map((f) => `<li>${esc(f.endereco)} — ${esc(f.codigo)} ${esc(f.descricao || '')}</li>`).join('')}</ul>` : ''}
        </section>`;
      bindAddrLinks(el);
      const prio = { 1: 'Máxima', 2: 'Alta', 3: 'Alta', 4: 'Média' };
      RF.ui.table(el.querySelector('#sug'), {
        id: 'sugestoes', title: 'Sugestões de organização', rows: an.suggestions, sort: 'prioridade',
        emptyText: an.hasImport ? 'Nenhuma sugestão no momento.' : 'Disponível após a primeira importação.',
        columns: [
          { key: 'prioridade', label: 'Prioridade', type: 'num', width: '6.5rem', render: (r) => `<span class="pill ${r.prioridade === 1 ? 'red' : r.prioridade < 4 ? 'orange' : 'blue'}">${r.prioridade === 1 ? '🔺 ' : ''}${prio[r.prioridade]}</span>`, csv: (r) => prio[r.prioridade] },
          { key: 'tipo', label: 'Tipo', width: '11rem' },
          C.codigo, C.descricao, { ...C.lote, hidden: true }, C.sequencia, { ...C.estoque, label: 'Qtd.' },
          { key: 'origem', label: 'Origem', width: '7rem', render: (r) => addrLink(r.origem) },
          { key: 'destino', label: 'Destino sugerido', width: '8rem', render: (r) => (r.destino ? addrLink(r.destino) : '<span class="muted">—</span>'), csv: (r) => r.destino || '—' },
          { key: 'observacao', label: 'Observação', width: '13rem' },
        ],
      });
      RF.ui.table(el.querySelector('#conf'), {
        id: 'conferencia', title: 'Conferência — alturas inexistentes', rows: an.invalidHeightPositive,
        emptyText: 'Nenhum registro com saldo em altura inexistente.',
        columns: [{ key: 'endereco', label: 'Endereço', width: '7rem' }, C.codigo, C.descricao, C.lote, C.validade, C.sequencia, C.estoque],
      });
      if (params.sec === 'conferencia') setTimeout(() => el.querySelector('#conferencia').scrollIntoView(), 0);
    },
  });
})(window);
