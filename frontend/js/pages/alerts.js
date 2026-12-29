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
        ['Outro produto em endereço do flowrack (prioridade máxima)', an.flowTrocados.length, 'fora', '🚨'],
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
        ${RF.layout.noImportNotice()}${RF.flowrackUI.aviso(an)}
        <section class="alert-list">${items.map(([l, n, r, i]) => `<a class="alert-item ${n ? 'has' : 'ok'}" href="#/${r}"><span class="ai-ico" aria-hidden="true">${n ? i : '✔'}</span><span>${esc(l)}</span><strong>${an.hasImport ? U.fmtNum(n) : '—'}</strong><span class="sr">${n ? 'com ocorrências' : 'sem ocorrências'}</span></a>`).join('')}</section>
        <section class="panel">
          <h2>Sugestões de organização</h2>
          <p class="small muted">Endereços com situação de endereço fixo, altura irregular, palete fechado ou controlado. Endereço fixo mostra de onde pegar e para onde levar o produto; controlado fora da área indica somente a Rua 03, a não ser que o produto tenha endereço fixo. Ligue o filtro <strong>Palete fechado</strong> para ver também os que não têm irregularidade.</p>
          <div id="sug-aviso"></div>
          <div id="sug"></div>
        </section>`;
      bindAddrLinks(el);
      const prio = { 1: 'Máxima', 2: 'Alta', 3: 'Alta', 4: 'Média', 5: 'Média', 6: '—' };
      const rows = [...an.suggestions, ...RF.suggestions.paletes(an)];
      const SIT = RF.suggestions.SITUACOES;
      const K = RF.suggestions.keyOf;
      const markOf = (r) => RF.store.allMarks()[K(r)];
      const mem = (RF.__memSug = RF.__memSug || {});
      const tipos = new Set(RF.router.auto && mem.tipos ? mem.tipos : params.palete === '1' ? ['palete'] : []);
      const tipoOk = (r) => (tipos.size ? r.situacoes.some((k) => tipos.has(k)) : !r.info); // palete sem irregularidade: só com o filtro
      let sit = (RF.router.auto && mem.sit) || params.sit || 'pendentes';
      const lembrar = () => { mem.sit = sit; mem.tipos = [...tipos]; };
      const sitOk = (r) => { const m = markOf(r); return sit === 'todas' || (sit === 'pendentes' ? !m : !!m && m.estado === (sit === 'feitas' ? 'feita' : 'ignorada')); };
      const counts = () => { const m = RF.store.allMarks(); const l = rows.filter(tipoOk); const n = (e) => l.filter((s) => m[K(s)] && m[K(s)].estado === e).length; const f = n('feita'), i = n('ignorada'); return { pendentes: l.length - f - i, feitas: f, ignoradas: i, todas: l.length }; };
      const panel = el.querySelector('#sug');
      panel.insertAdjacentHTML('beforebegin', `<div class="sug-bar"><button class="btn primary sm" id="sug-print">🖨 Lista de sugestões por rua</button>
        <label class="dt-field"><span>Rua da lista</span><select id="sug-rua"><option value="">Todas (uma folha por rua)</option>${an.streets.map((x) => `<option value="${x}">Rua ${x}</option>`).join('')}</select></label>
        <span class="small muted">Imprime as sugestões pendentes (com os filtros desta tabela) na ordem de percurso, com quadrado para marcar “feito”.</span></div>`);
      const t = RF.ui.table(panel, {
        id: 'sugestoes', title: 'Sugestões de organização', rows, sort: 'prioridade',
        extraFilter: (r) => tipoOk(r) && sitOk(r),
        extraDescribe: () => [sit !== 'todas' ? `situação: ${sit}` : '', tipos.size ? SIT.filter((x) => tipos.has(x[0])).map((x) => x[1]).join(' ou ') : ''].filter(Boolean).join(' · '),
        extraFilters: (box, apply) => {
          const paint = () => { const c = counts(); box.innerHTML = `<div class="seg" role="group" aria-label="Situação">${[['pendentes', 'Pendentes'], ['feitas', '✔ Feitas'], ['ignoradas', '⊘ Ignoradas'], ['todas', 'Todas']].map(([k, l]) => `<button class="btn sm ${sit === k ? 'primary' : 'secondary'}" data-sit="${k}" aria-pressed="${sit === k}">${l} (${U.fmtNum(c[k])})</button>`).join('')}</div> ${SIT.map(([k, l]) => `<label class="check"><input type="checkbox" data-tipo="${k}" ${tipos.has(k) ? 'checked' : ''}> ${l} (${U.fmtNum(rows.filter((r) => r.situacoes.includes(k) && sitOk(r)).length)})</label>`).join(' ')}`;
            box.querySelectorAll('[data-tipo]').forEach((b) => (b.onchange = () => { if (b.checked) tipos.add(b.dataset.tipo); else tipos.delete(b.dataset.tipo); lembrar(); paint(); apply(); }));
            box.querySelectorAll('[data-sit]').forEach((b) => (b.onclick = () => { sit = b.dataset.sit; lembrar(); paint(); apply(); })); };
          box.__paint = paint;
          paint();
        },
        emptyText: an.hasImport ? (sit === 'pendentes' && an.suggestions.length ? 'Nenhuma sugestão pendente. 👍' : 'Nenhuma sugestão nesta situação.') : 'Disponível após a primeira importação.',
        columns: [
          { key: 'acoes', label: 'Ignorar', type: 'actions', width: '6.2rem' },
          { key: 'prioridade', label: 'Prioridade', type: 'num', width: '6.5rem', render: (r) => `<span class="pill ${r.prioridade === 1 ? 'red' : r.prioridade < 4 ? 'orange' : 'blue'}">${r.prioridade === 1 ? '🔺 ' : ''}${prio[r.prioridade]}</span>`, csv: (r) => prio[r.prioridade] },
          { key: 'tipo', label: 'Situação encontrada', width: '13rem', render: (r) => { const m = markOf(r); return (m && m.estado === 'feita' ? `${RF.ui.pill('Feito', 'green', '✔')} <span class="small muted">${esc(U.fmtDateTime(m.em))}</span><br>` : '') + esc(r.tipo); } },
          { key: 'paleteFechado', label: 'Palete', width: '6.5rem', get: (r) => (r.paleteFechado ? 'Palete fechado' : ''), render: (r) => (r.paleteFechado ? RF.ui.pill('▣ Fechado', 'blue') : '') },
          C.codigo, C.descricao, C.lote, C.sequencia, { ...C.estoque, label: 'Qtd.' },
          { key: 'origem', label: 'Endereço', width: '7rem', render: (r) => addrLink(r.origem) },
          { key: 'movimento', label: 'Pegar em ➜ levar para', width: '13rem', get: RF.suggestions.movimento, render: (r) => (r.levar ? `${addrLink(r.pegar)} ➜ ${addrLink(r.levar)}<br><span class="small">★ ${esc(r.levarInfo)}</span>${RF.suggestions.locais(r).map(([t, l]) => `<br><span class="small"><b>${t}:</b> ${l.map((x) => `${addrLink(x.endereco)} ${U.fmtNum(x.quantidade)} un.`).join(' · ')}</span>`).join('')}` : esc(RF.suggestions.movimento(r)) || '<span class="muted">—</span>') },
          { key: 'observacao', label: 'Observação', width: '15rem' },
          { key: 'situacao', label: 'Situação', width: '7.5rem', hidden: true, get: (r) => { const m = markOf(r); return !m ? 'Pendente' : m.estado === 'feita' ? '✔ Feita' : '⊘ Ignorada'; }, render: (r) => { const m = markOf(r); return m ? `${RF.ui.pill(m.estado === 'feita' ? '✔ Feita' : '⊘ Ignorada', m.estado === 'feita' ? 'green' : 'gray')}<br><span class="small muted">${esc(U.fmtDateTime(m.em))}</span>` : '<span class="muted">Pendente</span>'; } },
        ],
        actions: [
          { label: '⊘ Ignorar', show: (r) => !r.info && !markOf(r), onClick: (r) => mark(r, 'ignorada') },
          { label: '↺ Desfazer', show: (r) => { const m = markOf(r); return !!m && m.estado === 'ignorada'; }, onClick: (r) => mark(r, null) },
        ],
      });
      const aviso = el.querySelector('#sug-aviso');
      const pintarAviso = () => { aviso.innerHTML = RF.cloud.configured() && RF.cloud.feitosInfo.semTabela ? '<div class="alert warn">O que é marcado como Feito no coletor não chega aqui: falta criar a tabela de movimentações no Supabase.</div>' : ''; };
      pintarAviso();
      RF.layout.aoReceberFeitos(panel, () => {
        pintarAviso();
        const box = el.querySelector('.dt-extra'); if (box && box.__paint) box.__paint();
        t.refresh();
      });
      async function mark(r, v) {
        try {
          await RF.store.setSugMark(K(r), v);
        } catch (e) { RF.ui.toast && RF.ui.toast('Não foi possível salvar: ' + e.message, 'error'); return; }
        const box = el.querySelector('.dt-extra'); if (box && box.__paint) box.__paint();
        t.refresh();
      }

      /* Lista de sugestões por rua (impressão): pendentes, filtros da tabela, ordem de percurso. */
      el.querySelector('#sug-print').onclick = () => {
        const rua = el.querySelector('#sug-rua').value;
        const list = t.getFiltered().filter((r) => !markOf(r) && (!rua || r.origem.slice(0, 2) === rua));
        if (!list.length) { alert('Nenhuma sugestão pendente para imprimir com estes filtros.'); return; }
        const order = (a, b) => (a.origem < b.origem ? -1 : a.origem > b.origem ? 1 : a.prioridade - b.prioridade);
        const groups = new Map();
        for (const r of list.slice().sort(order)) { const k = r.origem.slice(0, 2); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
        const html = [...groups].map(([k, rows], gi) => `<section class="mov-page${gi ? ' pb' : ''}"><h2 class="print-sub">Rua ${esc(k)} — ${rows.length} sugestão(ões)</h2>
          <table class="print-table mov"><thead><tr><th class="ck">Feito</th><th>Endereço</th><th>Prior.</th><th>Código</th><th class="col-descricao">Produto</th><th>Lote</th><th>Seq.</th><th>Qtd.</th><th>Situação</th><th>Pegar em ➜ levar para</th><th>Observação</th></tr></thead><tbody>
          ${rows.map((r) => `<tr><td class="ck">☐</td><td class="nw"><strong>${esc(r.origem)}</strong></td><td>${esc(prio[r.prioridade])}</td><td class="nw">${esc(r.codigo)}</td><td class="col-descricao">${RF.ui.prodName(r)}</td><td>${esc(r.lote || '')}</td><td>${r.sequencia ?? '—'}</td><td class="nw">${U.fmtNum(r.estoque)}</td><td>${esc(r.tipo)}</td><td>${esc(RF.suggestions.movimento(r))}${RF.suggestions.locais(r).length ? `<br>${esc(RF.suggestions.locaisTxt(r))}` : ''}</td><td>${esc(r.observacao)}</td></tr>`).join('')}
          </tbody></table><p class="small">Responsável: ____________________ &nbsp; Data: ___/___/______</p></section>`).join('');
        RF.ui.printHtml(rua ? `Sugestões — Rua ${rua}` : 'Sugestões por rua', html);
      };
    },
  });
})(window);
