/* RIOSFARMA — Dashboard: indicadores calculados sobre a base operacional válida. Cada cartão abre a consulta. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const { esc } = U;

  function card(label, value, route, params, kind, icon, hint) {
    const qs = params ? '?' + Object.entries(params).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&') : '';
    return `<a class="kpi ${kind || ''}" href="#/${route}${qs}"><span class="kpi-ico" aria-hidden="true">${icon || ''}</span><span class="kpi-label">${esc(label)}</span><strong class="kpi-value">${value}</strong>${hint ? `<span class="kpi-hint">${esc(hint)}</span>` : ''}</a>`;
  }

  RF.router.register('dashboard', {
    title: 'Dashboard',
    render(el) {
      const an = RF.store.analysis();
      const st = RF.store.state;
      const li = st.lastImport;
      const h = an.hasImport;
      const v = (n) => (h ? U.fmtNum(n) : '—');
      const venc = an.validity.filter((x) => x.situacao === 'Vencido').length;
      el.innerHTML = `
        ${RF.layout.heading('Dashboard', 'Visão geral do pulmão calculada sobre o último relatório aplicado e a base física conhecida (Rua 07 e alturas inexistentes não participam).')}
        ${RF.layout.noImportNotice()}
        <section class="kpis" aria-label="Indicadores">
          ${card('Unidades no pulmão', v(an.units), 'produtos', null, 'blue', '📦')}
          ${card('Endereços ocupados', v(an.occupied), 'mapa', { filtro: 'ocupados' }, 'blue', '■', h ? `de ${U.fmtNum(an.addresses.length)} endereços físicos` : '')}
          ${card('Total de vazios', v(an.emptyCounts.total), 'vazios', null, 'green', '⬜')}
          ${card('Vazios de controlados', v(an.emptyCounts.controlados), 'vazios', { cat: 'controlados' }, 'purple', '🔒')}
          ${card('Endereços vazios (demais)', v(an.emptyCounts.outros), 'vazios', { cat: 'outros' }, 'green', '□')}
          ${card('Endereços fixos vazios', v(an.emptyCounts.fixos), 'vazios', { cat: 'fixos' }, 'orange', '★')}
          ${card('Produtos fora do endereço correto', v(an.outOfPlace.length), 'fora', null, an.outOfPlace.length ? 'red' : '', '↪', 'registros')}
          ${card('Sequência 4+ em altura irregular', v(an.seqIrregular.length), 'sequencia', null, an.seqIrregular.length ? 'red' : '', '⚠', 'alturas 00–04')}
          ${card('Fixos sem produto correto', v(an.fixedWithoutCorrect.length), 'fixos', null, an.fixedWithoutCorrect.length ? 'orange' : '', '★', h ? `${an.fixedWrong.length} com produto incorreto` : '')}
          ${card('Controlados irregulares', v(an.controlledOutside.length), 'controlados', { ver: 'fora' }, an.controlledOutside.length ? 'red' : '', '🔒', 'fora da área permitida')}
          ${card('Alertas de validade', v(an.validity.length), 'validades', null, an.validity.length ? 'orange' : '', '⏳', h ? `${U.fmtNum(venc)} vencido(s) · até 14 meses` : '')}
          ${card('Lotes em vários endereços', v(an.multiLots.length), 'lotes', null, '', '🧩', 'produto/lote/validade')}
          ${card('Conferência: alturas inexistentes', v(an.invalidHeightPositive.length), 'alertas', { sec: 'conferencia' }, an.invalidHeightPositive.length ? 'red' : '', '⛔', 'registros com saldo')}
        </section>
        <section class="panel-grid">
          <div class="panel">
            <h2>Última importação</h2>
            ${li ? `<dl class="facts">
              <dt>Data</dt><dd>${esc(U.fmtDateTime(li.data))}</dd>
              <dt>Arquivo</dt><dd>${esc(li.arquivo || '—')}</dd>
              <dt>Usuário</dt><dd>${esc(li.usuario || '—')}</dd>
              <dt>Registros aplicados</dt><dd>${U.fmtNum(li.quantidade)}</dd>
              <dt>Linhas com erro desconsideradas</dt><dd>${U.fmtNum(li.errosDesconsiderados || 0)}${li.errosDesconsiderados ? ' <span class="pill warn">⚠ podem afetar a identificação de vazios</span>' : ''}</dd>
            </dl>` : '<p class="muted">Nenhum relatório aplicado.</p>'}
            <p class="small muted">Registros da Rua 07 mantidos fora das consultas: ${U.fmtNum(an.rua07.length)}.</p>
          </div>
          <div class="panel">
            <h2>Ocupação por rua</h2>
            ${h ? `<div class="bars">${an.byStreet.map((s) => {
              const pct = s.total ? Math.round((s.ocupados / s.total) * 100) : 0;
              return `<a class="bar-row" href="#/mapa?rua=${s.rua}"><span class="bar-label">Rua ${s.rua}</span><span class="bar-track" role="img" aria-label="Rua ${s.rua}: ${pct}% ocupada"><span class="bar-fill" style="width:${pct}%"></span></span><span class="bar-val">${pct}% · ${U.fmtNum(s.vazios)} vazio(s)</span></a>`;
            }).join('')}</div>` : '<p class="muted">Disponível após a primeira importação.</p>'}
          </div>
        </section>`;
    },
  });
})(window);
