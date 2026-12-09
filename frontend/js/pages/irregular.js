/* RIOSFARMA — Fora do endereço correto (com detalhe de produto incorreto no fixo) e Sequência 4+ irregular. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const { esc } = U;
  const { C, addrLink, bindAddrLinks, locList } = RF.pagesCommon;

  /** Detalhe de "Produto incorreto no fixo" (usado também na página de fixos). */
  function fixedWrongDetail(list) {
    if (!list.length) return '<p class="muted">Nenhum endereço fixo com produto incorreto.</p>';
    return `<div class="cards">${list.map((f) => `
      <article class="card issue">
        <header>${addrLink(f.endereco)} <span class="pill red">⚠ Produto incorreto</span></header>
        <dl class="facts">
          <dt>Produto esperado</dt><dd><strong>${esc(f.codigo)}</strong> — ${esc(f.descricao || 'sem descrição no cadastro')}${f.flowrack ? ` <span class="muted">(flowrack ${esc(f.flowrack)})</span>` : ''}</dd>
          <dt>Situação do esperado</dt><dd>${f.esperadoPresente ? `<span class="pill orange">também presente</span> ${U.fmtNum(f.quantidadeEsperado)} un. neste endereço` : '<span class="pill red">ausente deste endereço</span>'}</dd>
          <dt>Encontrado(s)</dt><dd>${f.outros.map((o) => `<div><strong>${esc(o.codigo)}</strong> — ${esc(o.descricao)} · ${U.fmtNum(o.quantidade)} un.${o.registros > 1 ? ` <span class="muted">(${o.registros} registros somados)</span>` : ''}</div>`).join('')}</dd>
          <dt>Esperado em sequência 1 (saldo positivo)</dt><dd>${f.localizacoesSeq1.length ? locList(f.localizacoesSeq1) : '<span class="muted">Não encontrado em sequência 1 com saldo positivo no último relatório.</span>'}</dd>
        </dl>
      </article>`).join('')}</div>`;
  }

  RF.router.register('fora', {
    title: 'Fora do endereço',
    render(el) {
      const an = RF.store.analysis();
      el.innerHTML = `
        ${RF.layout.heading('Produtos fora do endereço correto', 'Produto incorreto em endereço fixo, produto controlado fora da área permitida e produto em endereço bloqueado. Cada irregularidade é listada separadamente.')}
        ${RF.layout.noImportNotice()}
        <div id="t"></div>
        <section class="panel"><h2>★ Produto incorreto no fixo — detalhe</h2>${fixedWrongDetail(an.fixedWrong)}</section>`;
      bindAddrLinks(el);
      RF.ui.table(el.querySelector('#t'), {
        id: 'fora', title: 'Fora do endereço correto', rows: an.outOfPlace, sort: 'endereco',
        emptyText: an.hasImport ? 'Nenhum produto fora do endereço correto.' : 'Disponível após a primeira importação.',
        columns: [
          { key: 'tipo', label: 'Irregularidade', width: '11rem', render: (r) => RF.ui.pill(r.tipo, r.tipo.startsWith('Controlado') ? 'purple' : r.tipo.startsWith('Endereço') ? 'gray' : 'red') },
          C.endereco, C.codigo, C.descricao, C.lote, C.validade, C.sequencia, C.estoque, { key: 'detalhe', label: 'Detalhe', width: '13rem' },
        ],
      });
    },
  });

  RF.router.register('sequencia', {
    title: 'Sequência 4+ irregular',
    render(el) {
      const an = RF.store.analysis();
      el.innerHTML = `
        ${RF.layout.heading('Sequência 4+ irregular', 'Registros com sequência 4 ou maior, saldo positivo e altura 00 a 04. Sequência 4+ nas alturas 05 e 06 é regular; sequência 3 não gera esta irregularidade. A sequência é exatamente a informada na planilha.')}
        ${RF.layout.noImportNotice()}
        <div id="t"></div>`;
      bindAddrLinks(el);
      RF.ui.table(el.querySelector('#t'), {
        id: 'sequencia', title: 'Sequência 4+ em altura irregular', rows: an.seqIrregular, sort: 'endereco',
        emptyText: an.hasImport ? 'Nenhuma irregularidade de sequência.' : 'Disponível após a primeira importação.',
        columns: [C.endereco, { key: 'altura', label: 'Altura', width: '4.5rem', get: (r) => r.endereco.slice(6) }, C.codigo, C.descricao, C.lote, C.validade, C.sequencia, C.estoque],
      });
    },
  });

  RF.pagesCommon.fixedWrongDetail = fixedWrongDetail;
})(window);
