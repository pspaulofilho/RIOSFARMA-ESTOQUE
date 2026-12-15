/* RIOSFARMA — Validades: vencidos e a vencer em até 14 meses de calendário . */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const { C, bindAddrLinks, locList } = RF.pagesCommon;

  RF.router.register('validades', {
    title: 'Validades',
    render(el, params) {
      const an = RF.store.analysis();
      const FX = [['venc', '✖ Vencido', 'red', (d) => d < 0], ['30', 'Vence em até 30 dias', 'red', (d) => d >= 0 && d <= 30], ['60', '31 a 60 dias', 'orange', (d) => d > 30 && d <= 60], ['90', '61 a 90 dias', 'orange', (d) => d > 60 && d <= 90], ['mais', 'Mais de 90 dias', 'blue', (d) => d > 90]];
      const faixa = (r) => FX.find((f) => f[3](r.dias)) || FX[4];
      let fx = params.faixa || (params.situacao === 'Vencido' ? 'venc' : '');
      const cnt = Object.fromEntries(FX.map((f) => [f[0], an.validity.filter((r) => f[3](r.dias)).length]));
      // Aviso: lote que vence antes está mais alto que outro lote do mesmo produto que vence depois
      const alt = (r) => Number(String(r.endereco).slice(6));
      const byCode = new Map();
      for (const r of an.recordsPositive) if (r.validade) { const k = String(r.codigo); if (!byCode.has(k)) byCode.set(k, []); byCode.get(k).push(r); }
      const fefo = [];
      for (const list of byCode.values()) {
        if (list.length < 2) continue;
        for (const a of list) {
          let best = null;
          for (const b of list) if (b.lote !== a.lote && b.validade > a.validade && alt(b) < alt(a) && (!best || alt(b) < alt(best) || (alt(b) === alt(best) && b.validade > best.validade))) best = b;
          if (best && a.validade <= an.validityLimit) fefo.push({ codigo: a.codigo, descricao: a.descricao, lote: a.lote, validade: a.validade, endereco: a.endereco, altura: String(a.endereco).slice(6), loteDepois: best.lote, validadeDepois: best.validade, enderecoDepois: best.endereco, alturaDepois: String(best.endereco).slice(6), sequencia: a.sequencia });
        }
      }
      el.innerHTML = `
        ${RF.layout.heading('Validades', `Produtos com saldo positivo vencidos ou a vencer em até ${RF.analysis.VALIDITY_MONTHS} meses de calendário (até ${U.fmtDate(an.validityLimit)}). Referência: ${U.fmtDate(an.today)}.`)}
        ${RF.layout.noImportNotice()}
        <section class="kpis five">${FX.map((f) => `<button class="kpi ${f[2]} ${fx === f[0] ? 'selected' : ''}" data-fx="${f[0]}" aria-pressed="${fx === f[0]}"><span class="kpi-label">${f[1]}</span><strong class="kpi-value">${an.hasImport ? U.fmtNum(cnt[f[0]]) : '—'}</strong></button>`).join('')}</section>
        <p class="small"><a href="#/mapa?filtro=validade90">🗺 Ver no mapa os endereços com produto vencido ou vencendo em até 90 dias →</a></p>
        ${an.semValidade ? `<p class="small muted">${U.fmtNum(an.semValidade)} registro(s) com saldo não informam validade.</p>` : ''}
        <div id="t"></div>
        <section class="panel"><h2>⚠ Lote que vence antes está mais alto</h2>
          <p class="small muted">Apenas aviso, sem mudar regras: o lote da esquerda vence antes, mas está numa altura mais alta (mais difícil de pegar) do que outro lote do mesmo produto que vence depois. Considera lotes que vencem até ${U.fmtDate(an.validityLimit)}.</p>
          <div id="t-fefo"></div></section>`;
      bindAddrLinks(el);
      const t = RF.ui.table(el.querySelector('#t'), {
        id: 'validades', title: 'Alertas de validade', rows: an.validity, sort: 'validade',
        extraFilter: (r) => !fx || faixa(r)[0] === fx,
        extraDescribe: () => (fx ? `faixa: ${FX.find((f) => f[0] === fx)[1]}` : ''),
        onShowAll: () => { fx = ''; paint(); },
        columns: [
          { key: 'faixa', label: 'Faixa', width: '9rem', get: (r) => faixa(r)[1], render: (r) => RF.ui.pill(faixa(r)[1], faixa(r)[2]) },
          C.validade, { key: 'dias', label: 'Dias', type: 'num', width: '5rem' }, C.codigo, C.descricao, C.lote, C.endereco, C.sequencia, C.estoque,
          { key: 'rua', label: 'Rua', width: '3.5rem', get: (r) => r.endereco.slice(0, 2), hidden: true },
        ],
      });
      const paint = () => el.querySelectorAll('[data-fx]').forEach((b) => { b.classList.toggle('selected', b.dataset.fx === fx); b.setAttribute('aria-pressed', String(b.dataset.fx === fx)); });
      el.querySelectorAll('[data-fx]').forEach((b) => (b.onclick = () => { fx = fx === b.dataset.fx ? '' : b.dataset.fx; paint(); t.state.page = 1; t.refresh(); }));
      RF.ui.table(el.querySelector('#t-fefo'), {
        id: 'validades-fefo', title: 'Lote que vence antes está mais alto', rows: fefo, sort: 'validade', seqKey: null,
        emptyText: an.hasImport ? 'Nenhum caso encontrado.' : 'Disponível após a primeira importação.',
        columns: [
          C.codigo, C.descricao,
          { key: 'lote', label: 'Lote que vence antes', width: '8rem' }, { ...C.validade, label: 'Vence em' },
          { ...C.endereco, label: 'Está em' },
          { key: 'loteDepois', label: 'Lote que vence depois', width: '8rem' },
          { key: 'validadeDepois', label: 'Vence em', type: 'date', width: '6.8rem' },
          { key: 'enderecoDepois', label: 'Está em (mais baixo)', type: 'addr', width: '8rem', render: (r) => `<button class="link addr" data-open-addr="${U.esc(r.enderecoDepois)}">${U.esc(r.enderecoDepois)}</button>` },
        ],
      });
    },
  });

})(window);
