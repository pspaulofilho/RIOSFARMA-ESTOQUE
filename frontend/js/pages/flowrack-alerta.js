/* RIOSFARMA — Alerta de prioridade máxima: outro produto num endereço do flowrack (usado em várias páginas). */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const { esc } = U;
  const { C } = RF.pagesCommon;
  const chave = (t) => `${t.endereco}|${t.codigo}`;

  /** Onde o produto colocado deveria estar: o endereço dele no flowrack ou, sem ele, o fixo do pulmão. */
  function certo(t, an) {
    if (t.corretos.length) return t.corretos.join(', ');
    const f = an.fixedOf(t.codigo);
    return f.length ? `${f.join(', ')} (fixo do pulmão)` : 'sem endereço cadastrado';
  }

  /** Faixa vermelha para o alto das páginas. Vazia quando está tudo certo. */
  function aviso(an) {
    const l = an.flowTrocados;
    if (!l.length) return '';
    const n = new Set(l.map((t) => t.endereco)).size;
    return `<div class="alert error flow-max" role="alert"><p><strong>🚨 PRIORIDADE MÁXIMA — outro produto em ${U.fmtNum(n)} endereço(s) do flowrack</strong></p>
      <ul>${l.slice(0, 3).map((t) => `<li><strong>${esc(t.endereco)}</strong> é do produto ${esc(t.esperado)} — ${esc(t.esperadoDescricao)}. Foi colocado <strong>${esc(t.codigo)} — ${esc(t.descricao)}</strong>.</li>`).join('')}</ul>
      <a href="#/fora">${l.length > 3 ? `Ver todos (${U.fmtNum(l.length)})` : 'Ver detalhes'}</a></div>`;
  }

  /** Lista completa, com a opção de aceitar a troca (só no computador). */
  function painel(host, an) {
    if (!an.flowTrocados.length) { host.innerHTML = ''; return; }
    host.innerHTML = '<section class="panel flow-painel"><h2>🚨 Produto trocado no flowrack</h2><p class="small muted">Cada endereço do flowrack tem um único produto. Retire o produto colocado e leve para o endereço dele. O alerta some quando o endereço voltar a ter só o produto certo.</p><div></div></section>';
    const mob = RF.layout.isMobile();
    RF.ui.table(host.querySelector('.flow-painel > div'), {
      id: 'flow-trocados', title: 'Produto trocado no flowrack', rows: an.flowTrocados, sort: 'endereco', ruaKey: null, seqKey: null,
      columns: [
        { key: 'endereco', label: 'Flowrack', width: '7rem', render: (r) => `<div><strong>${esc(r.endereco)}</strong><br>${RF.ui.pill('Prioridade máxima', 'red', '🚨')}</div>` },
        { key: 'esperado', label: 'Produto do endereço', width: '12rem', get: (r) => `${r.esperado} — ${r.esperadoDescricao}`, render: (r) => `<div><strong>${esc(r.esperado)}</strong> — ${esc(r.esperadoDescricao)}<br><span class="small muted">${r.esperadoPresente ? 'também está no endereço' : 'não está no endereço'}</span></div>` },
        { key: 'colocado', label: 'Produto colocado', width: '12rem', get: (r) => `${r.codigo} — ${r.descricao}`, render: (r) => `<div><strong>${esc(r.codigo)}</strong> — ${esc(r.descricao)}</div>` },
        C.lote, C.estoque,
        { key: 'certo', label: 'Levar para', width: '7rem', get: (r) => certo(r, an) },
        ...(mob ? [] : [{ key: 'acoes', label: 'Ações', type: 'actions', width: '7.5rem' }]),
      ],
      actions: [{ label: 'Aceitar troca', onClick: async (r) => {
        if (!(await RF.ui.confirm('Trocar o produto do endereço', `O endereço ${r.endereco} deixa de ser do produto ${r.esperado} (${r.esperadoDescricao}) e passa a ser do ${r.codigo} (${r.descricao}). Use só se a troca foi feita de propósito.`, 'Aceitar troca', true))) return;
        try { await RF.store.trocarDono(r.endereco, r.codigo, r.descricao); } catch (e) { RF.ui.toast('Não foi possível salvar: ' + e.message, 'error'); return; }
        RF.ui.toast(`${r.endereco} agora é do produto ${r.codigo}.`);
        RF.router.refresh();
      } }],
    });
  }

  // Troca nova: avisa na hora, em qualquer página
  let vistos = null;
  RF.store.onChange(() => {
    const st = RF.store.state;
    if (!st.loaded || !st.flowrack || (RF.layout.visivel && !RF.layout.visivel())) return;
    const l = RF.store.analysis().flowTrocados, novos = l.filter((t) => !vistos || !vistos.has(chave(t)));
    vistos = new Set(l.map(chave));
    if (novos.length) RF.ui.toast(`🚨 Prioridade máxima: outro produto no flowrack ${novos.slice(0, 3).map((t) => t.endereco).join(', ')}${novos.length > 3 ? ` e mais ${novos.length - 3}` : ''}.`, 'error');
  });

  RF.flowrackUI = { aviso, painel };
})(window);
