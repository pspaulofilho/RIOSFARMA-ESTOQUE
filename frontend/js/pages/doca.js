/* RIOSFARMA — Doca: endereços da doca com produto e onde guardar cada um (computador e coletor). */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const { esc } = U;
  const mem = { q: '', dc: '' }; // filtros mantidos quando a tela se atualiza
  const un = (n) => `${U.fmtNum(n)} un.`;

  function cartao(s) {
    const link = RF.pagesCommon.addrLink, a = s.alturas;
    const faixa = !a.length ? 'nenhuma altura' : a.length === 1 ? `altura ${U.pad2(a[0])}` : `alturas ${U.pad2(a[0])} a ${U.pad2(a[a.length - 1])}`;
    const op = [];
    if (s.mesmoLote.length) op.push(`<b>Juntar ao mesmo lote:</b> ${s.mesmoLote.map((m) => `${link(m.endereco)} <small>${un(m.estoque)}${m.misturado ? ' · com outros produtos' : ''}</small>`).join(' ')}`);
    if (s.vazio) op.push(`<b>${s.vazioFixo ? 'Endereço fixo vazio do produto' : 'Endereço vazio'}:</b> ${link(s.vazio)}`);
    return `<article class="dc-item"><h4>${esc(s.descricao)}${s.controlado ? ' 🔒' : ''}</h4>
      <p>${esc(s.codigo)} · lote ${esc(s.lote || '—')} · validade ${s.validade ? esc(U.fmtDate(s.validade)) : '—'} · <strong>${un(s.estoque)}</strong></p>
      <p><span class="pill">Sequência provável <strong>${s.seqPrevista}</strong></span> <span class="muted">${s.aFrente > 0 ? `${un(s.aFrente)} vencem antes` : 'nenhum lote vence antes'}</span></p>
      <p>Guardar em <strong>${faixa}</strong></p>
      ${op.length ? `<ol>${op.map((o) => `<li>${o}</li>`).join('')}</ol>` : '<p class="warn-text">Nenhum endereço compatível agora.</p>'}
      ${s.foraDaAltura ? `<p class="small muted">O mesmo lote está em ${link(s.foraDaAltura)}, que não serve para esta sequência.</p>` : ''}</article>`;
  }

  RF.router.register('doca', {
    title: 'Doca',
    render(el, params) {
      if (params && params.q != null) { mem.q = params.q; mem.dc = ''; }
      const st = RF.store.state, d = st.doca;
      const cab = RF.layout.heading('Doca', 'Endereços da doca que estão com produto e onde guardar cada um.');
      if (!d) {
        el.innerHTML = `${cab}<div class="alert info">ℹ A doca ainda não foi carregada. ${RF.layout.isMobile() ? 'Ela aparece depois que o computador atualizar o estoque.' : 'Ela vem com o relatório do Excel (setor STAGING) ou com a atualização do WMS, em <a href="#/importar">Importar relatórios</a>.'}</div>`;
        return;
      }
      RF.pagesCommon.bindAddrLinks(el);
      const todos = RF.doca.sugestoes(d.stock, RF.store.analysis(), st.fixed);
      const conta = new Map();
      for (const s of todos) conta.set(s.endereco, (conta.get(s.endereco) || 0) + 1);
      if (!conta.has(mem.dc)) mem.dc = '';
      const itensTxt = (n) => `${n} ${n === 1 ? 'item' : 'itens'}`;
      const box = (ico, nome, n, cor) => `<div class="kpi ${cor}"><span class="kpi-ico" aria-hidden="true">${ico}</span><span class="kpi-label">${nome}</span><strong class="kpi-value">${U.fmtNum(n)}</strong></div>`;
      el.innerHTML = `${cab}
        <section class="kpis">${box('📥', 'Docas com produto', conta.size, 'blue')}${box('📦', 'Produtos na doca', new Set(todos.map((s) => String(s.codigo))).size, 'orange')}${box('∑', 'Unidades na doca', todos.reduce((t, s) => t + Number(s.estoque), 0), 'green')}</section>
        <div class="filters-bar" data-noprint>
          <label class="dt-field"><span>Doca</span><select id="dc-sel"><option value="">Todas (${conta.size})</option>${[...conta].map(([e, n]) => `<option value="${esc(e)}">${esc(e)} · ${itensTxt(n)}</option>`).join('')}</select></label>
          <label class="dt-field"><span>Buscar</span><input id="dc-q" type="search" autocomplete="off" placeholder="Doca, código, produto ou lote"></label>
        </div>
        <div id="dc-lista"></div>
        <p class="small muted">Situação da doca em ${esc(U.fmtDateTime(d.data))}. Confira no local se a carga cabe no endereço.</p>`;
      const sel = el.querySelector('#dc-sel'), q = el.querySelector('#dc-q'), lista = el.querySelector('#dc-lista');
      sel.value = mem.dc; q.value = mem.q;
      const pintar = () => {
        const grupos = new Map();
        for (const s of RF.doca.buscar(mem.q, todos)) if (!mem.dc || s.endereco === mem.dc) grupos.set(s.endereco, [...(grupos.get(s.endereco) || []), s]);
        lista.innerHTML = grupos.size ? [...grupos].map(([e, l]) => `<section class="panel"><h3>📥 ${esc(e)} <small class="muted">${itensTxt(l.length)}</small></h3>
          ${new Set(l.map((s) => String(s.codigo))).size > 1 ? '<p class="alert warn">Mais de um produto nesta doca: separe e guarde cada um no seu destino.</p>' : ''}
          <div class="dc-lista">${l.map(cartao).join('')}</div></section>`).join('')
          : `<div class="alert info">${todos.length ? 'Nenhum produto na doca com este filtro.' : 'Nenhuma doca está com produto agora.'}</div>`;
      };
      sel.onchange = () => { mem.dc = sel.value; pintar(); };
      q.oninput = () => { mem.q = q.value; pintar(); };
      pintar();
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
