/* RIOSFARMA — Comparação de relatórios: como estava no relatório anterior e como está no atual.
 * Somente no computador. Gráficos: evolução do percentual no lugar certo e barras anterior × atual. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const { esc } = U;
  const { C, bindAddrLinks } = RF.pagesCommon;
  const pct = (n) => `${n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
  const VEREDITO = {
    melhor: ['✔ Melhorou', 'O estoque está mais perto do correto.'],
    pior: ['⚠ Piorou', 'O estoque está mais longe do correto.'],
    igual: ['= Sem mudança', 'O percentual de registros no lugar certo é o mesmo.'],
  };

  function difCell(l) {
    const cls = l.efeito === 'melhor' ? 'good' : l.efeito === 'pior' ? 'bad' : 'neu';
    const txt = l.efeito === 'melhor' ? 'melhorou' : l.efeito === 'pior' ? 'piorou' : l.dif ? '' : 'igual';
    return `<td class="t-num"><span class="evo-d ${cls}">${l.dif > 0 ? '▲ +' : l.dif < 0 ? '▼ ' : ''}${l.dif ? U.fmtNum(l.dif) : ''} ${txt}</span></td>`;
  }
  const tabela = (titulo, linhas) => `<table class="mini cmp-t"><thead><tr><th>${titulo}</th><th class="t-num">Anterior</th><th class="t-num">Atual</th><th class="t-num">Diferença</th></tr></thead><tbody>${linhas
    .map((l) => `<tr><td>${esc(l.nome)}</td><td class="t-num">${U.fmtNum(l.anterior)}</td><td class="t-num"><strong>${U.fmtNum(l.atual)}</strong></td>${difCell(l)}</tr>`).join('')}</tbody></table>`;

  const legenda = '<div class="cb-legend"><span><i class="cb-key ant"></i>Anterior</span><span><i class="cb-key atu"></i>Atual</span></div>';
  /** Barras horizontais: anterior e atual lado a lado, na mesma escala, com o valor escrito. */
  function barras(linhas, rotulo) {
    const max = Math.max(1, ...linhas.map((l) => Math.max(l.anterior, l.atual)));
    const barra = (l, k, nome) => `<div class="cb-line" title="${esc(`${l.nome} — ${nome}: ${U.fmtNum(l[k])}`)}"><span class="cb-track"><span class="cb-bar ${k === 'atual' ? 'atu' : 'ant'}" style="width:${(l[k] / max) * 100}%"></span></span><b>${U.fmtNum(l[k])}</b></div>`;
    return `${legenda}<div class="cb" role="img" aria-label="${esc(`${rotulo}: ${linhas.map((l) => `${l.nome}, anterior ${l.anterior}, atual ${l.atual}`).join('; ')}`)}">${linhas
      .map((l) => `<div class="cb-row"><span class="cb-l">${esc(l.nome)}</span><div>${barra(l, 'anterior', 'anterior')}${barra(l, 'atual', 'atual')}</div></div>`).join('')}</div>`;
  }

  /** Linha: percentual no lugar certo nas últimas importações (pontos: [data, arquivo, percentual, marca]). */
  function evolucao(pts) {
    const W = 900, H = 230, L = 52, R = 30, T = 26, B = 34;
    const v = pts.map((p) => p.pct);
    let lo = Math.min(...v), hi = Math.max(...v);
    const folga = Math.max((hi - lo) * 0.25, 0.5);
    lo = Math.max(0, lo - folga); hi = Math.min(100, hi + folga);
    const x = (i) => L + 30 + (pts.length < 2 ? 0 : (i * (W - L - 30 - R)) / (pts.length - 1)); // 30: o 1º valor não encosta no eixo
    const y = (n) => T + ((hi - n) * (H - T - B)) / (hi - lo || 1);
    const grade = [0, 1, 2, 3].map((i) => lo + ((hi - lo) * i) / 3);
    const dia = (iso) => U.fmtDateTime(iso).slice(0, 5);
    return `<svg class="cl" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`Registros no lugar certo: ${pts.map((p) => `${U.fmtDateTime(p.data)} ${pct(p.pct)}`).join('; ')}`)}">
      ${grade.map((n) => `<line class="cl-g" x1="${L}" x2="${W - R}" y1="${y(n)}" y2="${y(n)}"/><text class="cl-t" x="${L - 8}" y="${y(n) + 4}" text-anchor="end">${pct(n)}</text>`).join('')}
      <polyline class="cl-l" points="${pts.map((p, i) => `${x(i)},${y(p.pct)}`).join(' ')}"/>
      ${pts.map((p, i) => `<g class="cl-p${p.marca ? ' on' : ''}"><circle cx="${x(i)}" cy="${y(p.pct)}" r="${p.marca ? 6 : 4}"/>
        ${p.marca || pts.length <= 6 ? `<text class="cl-v" x="${x(i)}" y="${y(p.pct) - 12}" text-anchor="middle">${pct(p.pct)}</text>` : ''}
        <text class="cl-t" x="${x(i)}" y="${H - 10}" text-anchor="middle">${esc(dia(p.data))}</text>
        <circle class="cl-hit" cx="${x(i)}" cy="${y(p.pct)}" r="20"><title>${esc(`${U.fmtDateTime(p.data)}${p.arquivo ? ' — ' + p.arquivo : ''}: ${pct(p.pct)} no lugar certo`)}</title></circle></g>`).join('')}</svg>`;
  }

  function paint(host, c, pts) {
    const [tit, txt] = VEREDITO[c.situacao];
    const lado = (nome, r, p) => `<div class="cmp-side"><span>${nome}</span><strong>${pct(p)}</strong><small>${esc(U.fmtDateTime(r.data))}</small><small class="muted">${esc(r.arquivo || '')}</small></div>`;
    host.innerHTML = `
      <section class="panel cmp-top ${c.situacao}">
        <h2>${tit}</h2>
        <p>${txt}</p>
        <div class="cmp-sides">${lado('Anterior', c.anterior, c.pctAnterior)}<span class="cmp-arrow" aria-hidden="true">➜</span>${lado('Atual', c.atual, c.pctAtual)}</div>
        <p class="small muted">Percentual dos registros com saldo que estão no lugar certo (sem alerta de sequência, de endereço fixo ou de controlado). Os dois relatórios são avaliados com o cadastro de fixos e de controlados atual.</p>
      </section>
      <section class="panel"><h2>Evolução: registros no lugar certo</h2>${evolucao(pts)}
        <p class="small muted">Últimas ${pts.length} importações com cópia guardada. Quanto mais alto, melhor. Os pontos maiores são os relatórios comparados; passe o mouse para ver a data e o arquivo. A escala não começa em zero, para a diferença ficar visível.</p></section>
      <div class="panel-grid">
        <section class="panel"><h2>Divergências por tipo</h2>${barras(c.indicadores.filter((l) => RF.compare.TIPOS.includes(l.nome)), 'Divergências por tipo')}${tabela('Situação', c.indicadores.filter((l) => !l.neutro))}</section>
        <section class="panel"><h2>Divergências por rua</h2>${c.ruas.length ? barras(c.ruas, 'Divergências por rua') + tabela('Rua', c.ruas) : '<p class="muted">Nenhuma divergência nos dois relatórios.</p>'}</section>
        <section class="panel"><h2>Movimento do estoque</h2>${tabela('Informação', c.indicadores.filter((l) => l.neutro))}</section>
      </div>
      <section class="panel"><h2>O que mudou</h2>
        <div class="seg cmp-seg" role="group" aria-label="O que mudou"></div><div id="cmp-list"></div></section>`;
    const LISTAS = [['resolvidos', '✔ Resolvidas'], ['novos', '⚠ Novas'], ['continuam', 'Continuam']];
    const VAZIO = { resolvidos: 'Nenhuma divergência foi resolvida.', novos: 'Nenhuma divergência nova.', continuam: 'Nenhuma divergência continua.' };
    let ver = 'resolvidos';
    const seg = host.querySelector('.cmp-seg');
    const lista = () => {
      seg.innerHTML = LISTAS.map(([k, l]) => `<button type="button" class="btn ${k === ver ? 'primary' : 'secondary'}" data-l="${k}" aria-pressed="${k === ver}">${l} (${U.fmtNum(c[k].length)})</button>`).join('');
      RF.ui.table(host.querySelector('#cmp-list'), {
        id: 'comparacao', title: `Comparação de relatórios — ${LISTAS.find(([k]) => k === ver)[1].replace(/^\W+/, '')}`, rows: c[ver], sort: 'endereco', emptyText: VAZIO[ver],
        columns: [{ key: 'tipo', label: 'Divergência', width: '13rem' }, C.endereco, C.codigo, C.descricao, C.lote, C.sequencia],
      });
    };
    seg.onclick = (e) => { const b = e.target.closest('[data-l]'); if (b) { ver = b.dataset.l; lista(); } };
    lista();
  }

  RF.router.register('comparacao', {
    title: 'Comparação de relatórios',
    render(el) {
      el.innerHTML = `${RF.layout.heading('Comparação de relatórios', 'Como o estoque estava no relatório anterior e como está no atual.')}<div id="cmp-sel"></div><div id="cmp"><p class="muted">Calculando…</p></div>`;
      bindAddrLinks(el);
      const host = el.querySelector('#cmp');
      const aviso = (t) => { host.innerHTML = `<p class="alert info">${t}</p>`; };
      RF.store.listImports().then((all) => {
        if (!host.isConnected) return;
        const list = all.filter((x) => Array.isArray(x.snapshot));
        if (list.length < 2) { aviso('A comparação aparece a partir do segundo relatório importado.'); return; }
        const opts = (sel) => list.map((x, i) => `<option value="${i}"${i === sel ? ' selected' : ''}>${esc(U.fmtDateTime(x.data))}${x.arquivo ? ' — ' + esc(x.arquivo) : ''}${i === 0 ? ' (último)' : ''}</option>`).join('');
        const sel = el.querySelector('#cmp-sel');
        sel.innerHTML = `<div class="filters-bar cmp-filtros"><label class="dt-field"><span>Relatório anterior</span><select data-c="ant">${opts(1)}</select></label><label class="dt-field"><span>Relatório atual</span><select data-c="atu">${opts(0)}</select></label></div>`;
        const run = () => {
          let a = list[+sel.querySelector('[data-c=ant]').value], b = list[+sel.querySelector('[data-c=atu]').value];
          if (a === b) { aviso('Escolha dois relatórios diferentes.'); return; }
          if (a.id > b.id) [a, b] = [b, a]; // o mais antigo é sempre o "anterior"
          const ult = list.slice(0, 10);
          for (const x of [a, b]) if (!ult.includes(x)) ult.push(x);
          const pts = ult.sort((x, y) => x.id - y.id).map((x) => ({ data: x.data, arquivo: x.arquivo, pct: RF.compare.percentual(RF.store.resumoImport(x)), marca: x === a || x === b }));
          paint(host, RF.compare.comparar(RF.store.resumoImport(a), RF.store.resumoImport(b)), pts);
        };
        sel.onchange = run;
        run();
      }).catch((e) => { host.innerHTML = `<p class="warn-text">Não foi possível comparar: ${esc(e.message)}</p>`; });
    },
  });
})(window);
