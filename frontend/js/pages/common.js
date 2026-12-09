/* RIOSFARMA — Definições de colunas compartilhadas entre as páginas. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const { esc } = U;

  const addrLink = (a) => `<button class="link addr" data-open-addr="${esc(a)}" title="Abrir conteúdo do endereço">${esc(a)}</button>`;

  const C = {
    endereco: { key: 'endereco', label: 'Endereço', type: 'addr', width: '7.5rem', render: (r) => addrLink(r.endereco) },
    codigo: { key: 'codigo', label: 'Código', width: '6rem' },
    descricao: { key: 'descricao', label: 'Descrição', width: 'auto' },
    fornecedor: { key: 'fornecedor', label: 'Fornecedor', width: '10rem' },
    lote: { key: 'lote', label: 'Lote', width: '8rem' },
    validade: { key: 'validade', label: 'Validade', type: 'date', width: '6.8rem' },
    sequencia: { key: 'sequencia', label: 'Seq.', type: 'seq', width: '4rem' },
    estoque: { key: 'estoque', label: 'Estoque', type: 'num', width: '6rem' },
  };

  /** Liga cliques em [data-open-addr] dentro de um elemento (abre o endereço exato). */
  function bindAddrLinks(el) {
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-open-addr]');
      if (b) { e.preventDefault(); RF.ui.map.showAddress(b.dataset.openAddr); }
    });
  }

  const locList = (list) => list.length
    ? list.map((l) => `<span class="loc">${addrLink(l.endereco)} <b>${U.fmtNum(l.quantidade)}</b></span>`).join(' ')
    : '<span class="muted">nenhuma</span>';

  RF.pagesCommon = { C, addrLink, bindAddrLinks, locList };
})(window);
