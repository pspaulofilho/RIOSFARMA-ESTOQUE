/* RIOSFARMA — Lotes em vários endereços: mesmo código, lote e validade com saldo em mais de um endereço distinto. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const { C, bindAddrLinks, locList } = RF.pagesCommon;

  RF.router.register('lotes', {
    title: 'Lotes em vários endereços',
    render(el) {
      const an = RF.store.analysis();
      el.innerHTML = `
        ${RF.layout.heading('Lotes em vários endereços', 'Mesmo código, lote e validade com saldo positivo em mais de um endereço distinto. Várias linhas no mesmo endereço contam como um único endereço.')}
        ${RF.layout.noImportNotice()}
        <div id="t"></div>`;
      bindAddrLinks(el);
      RF.ui.table(el.querySelector('#t'), {
        id: 'lotes', title: 'Produto-lote-validade em vários endereços', rows: an.multiLots, sort: 'qtdEnderecos', dir: 'desc', ruaKey: null, seqKey: null,
        searchKeys: ['codigo', 'descricao', 'lote', 'enderecosTxt'],
        emptyText: an.hasImport ? 'Nenhum lote distribuído em vários endereços.' : 'Disponível após a primeira importação.',
        columns: [
          C.codigo, C.descricao, C.lote, C.validade,
          { key: 'enderecos', label: 'Endereços e quantidades', width: '30%', get: (r) => r.enderecos.map((x) => `${x.endereco}: ${x.quantidade}`).join(' | '), render: (r) => locList(r.enderecos) },
          { key: 'qtdEnderecos', label: 'Nº end.', type: 'num', width: '5rem' },
          { key: 'total', label: 'Total', type: 'num', width: '6rem' },
        ],
      });
    },
  });

})(window);
