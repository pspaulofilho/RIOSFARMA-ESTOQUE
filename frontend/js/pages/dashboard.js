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

  /** Gráfico simplificado: para cada sequência, uma barra 100% dividida em alturas baixas, médias e altas. */
  const BANDS = [
    { k: 'baixa', label: 'Baixas (00–02)', alts: [0, 1, 2] },
    { k: 'media', label: 'Médias (03–04)', alts: [3, 4] },
    { k: 'alta', label: 'Altas (05–06)', alts: [5, 6] },
  ];
  function seqHeightSimple(an) {
    const groups = new Map();
    for (const r of an.seqByHeight) {
      const lbl = r.seq >= 6 ? '6 ou mais' : String(r.seq);
      let gr = groups.get(lbl);
      if (!gr) groups.set(lbl, (gr = { lbl, alt: Array(7).fill(0) }));
      r.alturas.forEach((c, i) => { gr.alt[i] += c.registros; });
    }
    if (!groups.size) return '<p class="muted">Nenhum registro com sequência válida.</p>';
    const rows = [...groups.values()].map((gr) => {
      const tot = gr.alt.reduce((a, b) => a + b, 0);
      const bands = BANDS.map((b) => ({ ...b, n: b.alts.reduce((s, a) => s + gr.alt[a], 0) }));
      const max = Math.max(...gr.alt);
      const top = gr.alt.indexOf(max);
      const segs = bands.filter((b) => b.n).map((b) => {
        const pct = Math.round((b.n / tot) * 100);
        return `<span class="sb-seg sb-${b.k}" style="flex:${b.n}" title="${esc(`Sequência ${gr.lbl} · alturas ${b.label.toLowerCase()}: ${U.fmtNum(b.n)} registro(s), ${pct}%`)}">${pct >= 9 ? pct + '%' : ''}</span>`;
      }).join('');
      return `<div class="sb-row"><span class="sb-label">Seq. ${esc(gr.lbl)}</span><span class="sb-bar" role="img" aria-label="${esc(`Sequência ${gr.lbl}: ${bands.map((b) => `${b.label} ${Math.round((b.n / tot) * 100)}%`).join(', ')}`)}">${segs}</span><span class="sb-top">Mais em <b>Alt. ${U.pad2(top)}</b> <span class="muted">(${Math.round((max / tot) * 100)}%)</span> · ${U.fmtNum(tot)}</span></div>`;
    }).join('');
    const legend = `<div class="sb-legend">${BANDS.map((b) => `<span><i class="sb-key sb-${b.k}"></i>${b.label}</span>`).join('')}</div>`;
    return `${legend}<div class="sb-chart">${rows}</div>`;
  }

  /** Mapa de calor sequência × altura (uma linha por sequência, cor proporcional à parte da linha). */
  function seqHeightChart(an) {
    const H = [0, 1, 2, 3, 4, 5, 6];
    const rows = an.seqByHeight;
    if (!rows.length) return '<p class="muted">Nenhum registro com sequência válida.</p>';
    const head = `<tr><th scope="col">Sequência</th>${H.map((x) => `<th scope="col">Alt. ${U.pad2(x)}</th>`).join('')}<th scope="col">Mais comum</th><th scope="col">Total</th></tr>`;
    const body = rows.map((r) => {
      const tot = r.alturas.reduce((s, c) => s + c.registros, 0);
      const max = Math.max(...r.alturas.map((c) => c.registros));
      const top = H.filter((x) => max > 0 && r.alturas[x].registros === max);
      const cells = H.map((x) => {
        const c = r.alturas[x];
        const share = tot ? c.registros / tot : 0;
        const pct = Math.round(share * 100);
        const allowed = RF.analysis.seqAllowed(r.seq, x, false);
        const tip = `Sequência ${r.rotulo} na altura ${U.pad2(x)}: ${U.fmtNum(c.registros)} registro(s), ${pct}% da sequência, ${U.fmtNum(c.unidades)} un.${allowed ? '' : ' · fora da altura permitida (regra geral)'}`;
        const fill = c.registros ? Math.max(8, Math.round(share * 100)) : 0;
        return `<td class="hm-cell${c.registros ? '' : ' zero'}${allowed ? '' : ' off'}${top.includes(x) ? ' top' : ''}" style="--p:${fill}%" data-dark="${fill >= 55 ? 1 : 0}" title="${esc(tip)}"><span class="hm-n">${c.registros ? (top.includes(x) ? '● ' : '') + U.fmtNum(c.registros) : '·'}</span>${c.registros ? `<span class="hm-p">${pct}%</span>` : ''}</td>`;
      }).join('');
      return `<tr><th scope="row">${esc(r.rotulo)}</th>${cells}<td class="hm-top">${top.map((x) => 'Alt. ' + U.pad2(x)).join(', ') || '—'}</td><td class="t-num">${U.fmtNum(tot)}</td></tr>`;
    }).join('');
    const legend = `<div class="hm-legend small muted" aria-hidden="true"><span>Menos</span><span class="hm-ramp"></span><span>Mais da sequência</span><span class="hm-off-key"></span><span>Fora da altura permitida</span></div>`;
    return `<div class="hm-wrap"><table class="heatmap" aria-label="Registros com saldo por sequência e altura">${`<thead>${head}</thead><tbody>${body}</tbody>`}</table></div>${legend}`;
  }

  /** Total de endereços do pulmão, ocupados e vazios (mesmas cores do mapa). */
  function addrChart(an) {
    const total = an.addresses.length;
    const occ = an.occupied;
    const emp = an.emptyCounts.total;
    const pct = (n) => (total ? Math.round((n / total) * 100) : 0);
    return `<div class="ac-stats">
        <a class="ac-stat" href="#/mapa?filtro=todos"><span class="ac-n">${U.fmtNum(total)}</span><span class="ac-l">Total de endereços</span></a>
        <a class="ac-stat" href="#/mapa?filtro=ocupados"><span class="ac-n"><i class="ac-key occ"></i>${U.fmtNum(occ)}</span><span class="ac-l">Ocupados · ${pct(occ)}%</span></a>
        <a class="ac-stat" href="#/vazios"><span class="ac-n"><i class="ac-key emp"></i>${U.fmtNum(emp)}</span><span class="ac-l">Vazios · ${pct(emp)}%</span></a>
      </div>
      <div class="ac-bar" role="img" aria-label="${esc(`${U.fmtNum(total)} endereços: ${U.fmtNum(occ)} ocupados (${pct(occ)}%), ${U.fmtNum(emp)} vazios (${pct(emp)}%)`)}">
        <span class="ac-seg occ" style="flex:${occ}" title="Ocupados: ${U.fmtNum(occ)} (${pct(occ)}%)">${pct(occ) >= 8 ? `Ocupados ${pct(occ)}%` : ''}</span>
        <span class="ac-seg emp" style="flex:${emp}" title="Vazios: ${U.fmtNum(emp)} (${pct(emp)}%)">${pct(emp) >= 8 ? `Vazios ${pct(emp)}%` : ''}</span>
      </div>`;
  }

  /** Evolução nas últimas importações: um gráfico pequeno por indicador (cada um com sua escala). */
  function evolution(host, h) {
    const head = '<h2>Evolução nas últimas importações</h2>';
    if (h.length < 2) { host.innerHTML = `${head}<p class="muted">Aparece a partir da segunda importação com cópia guardada.</p>`; return; }
    const pts = h.slice().reverse(); // mais antiga → mais recente
    const metrics = [
      ['Endereços vazios', (an) => an.emptyCounts.total, 'neutral'],
      ['Alertas (sugestões)', (an) => an.suggestions.length, 'down'],
      ['Fixos com outro produto', (an) => an.fixedWrong.length, 'down'],
      ['Fixos vazios', (an) => an.fixedEmpty.length, 'down'],
    ];
    const dOnly = (iso) => U.fmtDateTime(iso).split(/[ ,]/)[0];
    const W = 260, H = 64, P = 6;
    const chart = ([label, fn, good]) => {
      const vals = pts.map((p) => fn(p.an));
      const max = Math.max(...vals), min = Math.min(...vals);
      const x = (i) => P + (i * (W - 2 * P)) / (vals.length - 1);
      const y = (v) => (max === min ? H / 2 : H - P - ((v - min) * (H - 2 * P)) / (max - min));
      const last = vals[vals.length - 1], d = last - vals[vals.length - 2];
      const cls = !d || good === 'neutral' ? 'neu' : (d < 0) === (good === 'down') ? 'good' : 'bad';
      return `<div class="evo-card"><div class="evo-top"><span class="evo-l">${esc(label)}</span><span class="evo-d ${cls}">${d > 0 ? '▲ +' : d < 0 ? '▼ ' : '= '}${U.fmtNum(d)}</span></div>
        <strong class="evo-n">${U.fmtNum(last)}</strong>
        <svg viewBox="0 0 ${W} ${H}" class="evo-svg" role="img" aria-label="${esc(`${label}: ${vals.map((v, i) => `${dOnly(pts[i].data)} ${v}`).join(', ')}`)}">
          <polyline points="${vals.map((v, i) => `${x(i)},${y(v)}`).join(' ')}" fill="none" stroke="var(--m-occ)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
          ${vals.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="${i === vals.length - 1 ? 4.5 : 3.5}" fill="var(--m-occ)" stroke="var(--surface)" stroke-width="2"><title>${esc(U.fmtDateTime(pts[i].data))}: ${U.fmtNum(v)}</title></circle>`).join('')}
        </svg>
        <div class="evo-x"><span>${esc(dOnly(pts[0].data))}</span><span>${esc(dOnly(pts[pts.length - 1].data))}</span></div></div>`;
    };
    host.innerHTML = `${head}<p class="small muted">Últimas ${pts.length} importações com cópia guardada (passe o mouse nos pontos para ver data e valor). A seta compara com a importação anterior; verde é melhora.</p>
      <div class="evo-grid">${metrics.map(chart).join('')}</div>
      <p class="small"><a href="#/historico">Ver o que mudou desde o relatório anterior →</a></p>`;
  }

  RF.router.register('dashboard', {
    title: 'Dashboard',
    render(el) {
      const an = RF.store.analysis();
      const st = RF.store.state;
      const h = an.hasImport;
      const v = (n) => (h ? U.fmtNum(n) : '—');
      const venc = an.validity.filter((x) => x.situacao === 'Vencido').length;
      el.innerHTML = `
        ${RF.layout.heading('Dashboard', 'Visão geral do pulmão calculada sobre o último relatório aplicado e o mapa do pulmão (Rua 07 não participa).')}
        ${RF.layout.noImportNotice()}${RF.flowrackUI.aviso(an)}
        <section class="kpis" aria-label="Indicadores">
          ${card('Unidades no pulmão', v(an.units), 'produtos', null, 'blue', '📦')}
          ${card('Endereços ocupados', v(an.occupied), 'mapa', { filtro: 'ocupados' }, 'blue', '■', h ? `de ${U.fmtNum(an.addresses.length)} endereços físicos` : '')}
          ${card('Total de vazios', v(an.emptyCounts.total), 'vazios', null, 'green', '⬜')}
          ${card('Vazios de controlados', v(an.emptyCounts.controlados), 'vazios', { cat: 'controlados' }, 'purple', '🔒')}
          ${card('Endereços vazios (demais)', v(an.emptyCounts.outros), 'vazios', { cat: 'outros' }, 'green', '□')}
          ${card('Endereços fixos vazios', v(an.emptyCounts.fixos), 'vazios', { cat: 'fixos' }, 'orange', '★')}
          ${card('Produtos fora do endereço correto', v(an.outOfPlace.length), 'fora', null, an.outOfPlace.length ? 'red' : '', '↪', 'registros')}
          ${card('Sequência 5+ em altura irregular', v(an.seqIrregular.length), 'sequencia', null, an.seqIrregular.length ? 'red' : '', '⚠', 'altura 04 ou abaixo')}
          ${card('Fixos abastecidos com produto incorreto', v(an.fixedWrong.length), 'fixos', null, an.fixedWrong.length ? 'red' : '', '⚠', 'outro produto no endereço fixo')}
          ${card('Palete fechado em altura irregular', v(an.closedIrregular.length), 'mapa', { filtro: 'palete-irregular' }, an.closedIrregular.length ? 'red' : '', '▣', 'prioridade máxima nas sugestões')}
          ${card('Sequência 1 em altura irregular', v(an.seq1High.length), 'sequencia', null, an.seq1High.length ? 'red' : '', '⬇', 'alturas 05 e 06 · registros')}
          ${card('Controlados irregulares', v(an.controlledOutside.length), 'controlados', { ver: 'fora' }, an.controlledOutside.length ? 'red' : '', '🔒', 'fora da área permitida')}
          ${card('Alertas de validade', v(an.validity.length), 'validades', null, an.validity.length ? 'orange' : '', '⏳', h ? `${U.fmtNum(venc)} vencido(s) · até 14 meses` : '')}
          ${card('Lotes em vários endereços', v(an.multiLots.length), 'lotes', null, '', '🧩', 'mesmo lote, validade e sequência')}
        </section>
        <section class="panel">
          <h2>Em qual altura está cada sequência</h2>
          <p class="small muted">Cada barra mostra onde ficam os registros com saldo de uma sequência: alturas baixas, médias ou altas. À direita, a altura com mais registros e o total.</p>
          ${h ? seqHeightSimple(an) : '<p class="muted">Disponível após a primeira importação.</p>'}
          ${h ? `<details class="collapsible hm-details"><summary>Ver tabela detalhada por altura</summary>${seqHeightChart(an)}</details>` : ''}
        </section>
        <section class="panel-grid">
          <div class="panel">
            <h2>Endereços do pulmão</h2>
            ${h ? addrChart(an) : '<p class="muted">Disponível após a primeira importação.</p>'}
          </div>
          <div class="panel">
            <h2>Ocupação por galpão e rua</h2>
            ${h ? RF.physical.GALPOES.map((x) => { const ts = an.byTrecho.filter((t) => t.galpao === x.galpao), soma = (k) => ts.reduce((s, t) => s + t[k], 0); return `<h3 class="gal-h">🏭 ${x.nome} <span class="small muted">${Math.round((soma('ocupados') / (soma('total') || 1)) * 100)}% ocupado · ${U.fmtNum(soma('vazios'))} vazio(s)</span></h3><div class="bars">${ts.map((s) => {
              const pct = s.total ? Math.round((s.ocupados / s.total) * 100) : 0;
              return `<a class="bar-row" href="#/mapa?rua=${s.rua}${s.lado ? '&galpao=' + s.galpao : ''}"><span class="bar-label">${s.rotulo}</span><span class="bar-track" role="img" aria-label="${s.rotulo}: ${pct}% ocupada"><span class="bar-fill" style="width:${pct}%"></span></span><span class="bar-val">${pct}% · ${U.fmtNum(s.vazios)} vazio(s)</span></a>`;
            }).join('')}</div>`; }).join('') : '<p class="muted">Disponível após a primeira importação.</p>'}
          </div>
        </section>
        <section class="panel" id="d-evo"><h2>Evolução nas últimas importações</h2><p class="muted">Calculando…</p></section>`;
      if (h) RF.store.recentAnalyses(10).then((x) => { const host = el.querySelector('#d-evo'); if (host) evolution(host, x); }).catch(() => {});
      else el.querySelector('#d-evo').remove();
    },
  });
})(window);
