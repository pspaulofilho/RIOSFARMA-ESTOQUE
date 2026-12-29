/* RIOSFARMA — Comparação de relatórios: como estava no relatório anterior e como está no atual.
 * Cada lado é escolhido pelo dia e pelo horário da importação.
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

  const partes = (iso) => U.fmtDateTime(iso).split(/[ ,]+/);
  const hora = (iso) => partes(iso).pop();

  /** Linha: percentual no lugar certo nas últimas importações (pontos: [data, arquivo, percentual, marca]). */
  function evolucao(pts) {
    const W = 900, H = 246, L = 52, R = 34, T = 26, B = 50;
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
        <text class="cl-t" x="${x(i)}" y="${H - 26}" text-anchor="middle">${esc(dia(p.data))}</text><text class="cl-t" x="${x(i)}" y="${H - 10}" text-anchor="middle">${esc(hora(p.data))}</text>
        <circle class="cl-hit" cx="${x(i)}" cy="${y(p.pct)}" r="20"><title>${esc(`${U.fmtDateTime(p.data)}${p.arquivo ? ' — ' + p.arquivo : ''}: ${pct(p.pct)} no lugar certo`)}</title></circle></g>`).join('')}</svg>`;
  }

  let ver = 'resolvidos', mov = 'Mudou de endereço'; // listas abertas, mantidas quando a página se atualiza

  function paint(host, c, pts, movs) {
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
        <section class="panel"><h2>Divergências por galpão</h2>${barras(c.galpoes, 'Divergências por galpão')}${tabela('Galpão', c.galpoes)}</section>
        <section class="panel"><h2>Divergências por rua</h2>${c.ruas.length ? barras(c.ruas, 'Divergências por rua') + tabela('Rua', c.ruas) : '<p class="muted">Nenhuma divergência nos dois relatórios.</p>'}</section>
        <section class="panel"><h2>Totais do estoque</h2>${tabela('Informação', c.indicadores.filter((l) => l.neutro))}</section>
      </div>
      <section class="panel"><h2>Divergências que mudaram</h2>
        <div class="seg cmp-seg" role="group" aria-label="Divergências que mudaram"></div><div id="cmp-list"></div></section>
      <section class="panel"><h2>Mudanças no estoque</h2>
        <p class="small muted">Produtos que mudaram de endereço, entraram, saíram ou tiveram a quantidade alterada entre os dois horários. Cada produto é conferido por código e lote.</p>
        <div class="seg cmp-seg cmp-mov" role="group" aria-label="Mudanças no estoque"></div><div id="cmp-movs"></div></section>`;
    const LISTAS = [['resolvidos', '✔ Resolvidas'], ['novos', '⚠ Novas'], ['continuam', 'Continuam']];
    const VAZIO = { resolvidos: 'Nenhuma divergência foi resolvida.', novos: 'Nenhuma divergência nova.', continuam: 'Nenhuma divergência continua.' };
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

    const segM = host.querySelector('.cmp-mov');
    const end = (k, label) => ({ key: k, label, width: '6.5rem', render: (r) => (r[k] ? `<button class="link addr" data-open-addr="${esc(r[k])}">${esc(r[k])}</button>` : '—') });
    const listaMov = () => {
      const conta = (t) => movs.filter((m) => m.tipo === t).length;
      if (!conta(mov)) mov = RF.compare.MOVIMENTOS.find(conta) || mov;
      segM.innerHTML = RF.compare.MOVIMENTOS.map((t) => `<button type="button" class="btn ${t === mov ? 'primary' : 'secondary'}" data-m="${t}" aria-pressed="${t === mov}">${t} (${U.fmtNum(conta(t))})</button>`).join('');
      RF.ui.table(host.querySelector('#cmp-movs'), {
        id: 'comparacao-mov', title: `Mudanças no estoque — ${mov}`, rows: movs.filter((m) => m.tipo === mov), sort: 'endereco', seqKey: null, emptyText: 'Nenhuma mudança deste tipo.',
        columns: [
          ...(mov === 'Mudou de endereço' ? [end('de', 'De'), end('para', 'Para')] : [end('endereco', 'Endereço')]), C.codigo, C.descricao, C.lote,
          { key: 'antes', label: 'Antes', type: 'num', width: '6rem' }, { key: 'depois', label: 'Depois', type: 'num', width: '6rem' }, { key: 'dif', label: 'Diferença', type: 'num', width: '6rem' },
        ],
      });
    };
    segM.onclick = (e) => { const b = e.target.closest('[data-m]'); if (b) { mov = b.dataset.m; listaMov(); } };
    listaMov();
  }

  /** Importações escolhidas (nº); null = a mais nova e a anterior a ela, acompanhando as atualizações. */
  const escolha = { ant: null, atu: null };

  RF.router.register('comparacao', {
    title: 'Comparação de relatórios',
    render(el) {
      el.innerHTML = `${RF.layout.heading('Comparação de relatórios', 'Escolha o dia e o horário das duas importações para ver se melhorou ou piorou e o que mudou.')}<div id="cmp-sel"></div><div id="cmp"><p class="muted">Calculando…</p></div>`;
      bindAddrLinks(el);
      const host = el.querySelector('#cmp');
      const aviso = (t) => { host.innerHTML = `<p class="alert info">${t}</p>`; };
      RF.store.listImports().then((all) => {
        if (!host.isConnected) return;
        const list = all.filter((x) => Array.isArray(x.snapshot));
        if (list.length < 2) { aviso('A comparação aparece a partir da segunda importação.'); return; }
        const quando = (x) => x.atualizadoEm || x.data, dia = (x) => partes(quando(x))[0];
        const dias = [...new Set(list.map(dia))];
        // duas importações no mesmo minuto: mostra os segundos
        const rotulo = (x) => (list.some((y) => y !== x && U.fmtDateTime(quando(y)) === U.fmtDateTime(quando(x))) ? new Date(quando(x)).toLocaleTimeString('pt-BR') : hora(quando(x)));
        const sel = el.querySelector('#cmp-sel');
        const lado = (k, nome) => `<fieldset class="cmp-lado"><legend>${nome}</legend><label class="dt-field"><span>Dia</span><select data-d="${k}"></select></label><label class="dt-field"><span>Horário da importação</span><select data-h="${k}"></select></label></fieldset>`;
        sel.innerHTML = `<div class="filters-bar cmp-filtros">${lado('ant', 'Relatório anterior')}${lado('atu', 'Relatório atual')}<button type="button" class="btn secondary" data-ult>Comparar os dois últimos</button></div>`;
        const atual = (k) => list.find((x) => x.id === escolha[k]) || (k === 'atu' ? list[0] : list[1]);
        const pintar = () => {
          for (const k of ['ant', 'atu']) {
            const x = atual(k), D = sel.querySelector(`[data-d=${k}]`), H = sel.querySelector(`[data-h=${k}]`);
            D.innerHTML = dias.map((d) => `<option${d === dia(x) ? ' selected' : ''}>${esc(d)}</option>`).join('');
            H.innerHTML = list.filter((y) => dia(y) === dia(x)).map((y) => `<option value="${y.id}"${y === x ? ' selected' : ''}>${esc(rotulo(y))}${y.arquivo ? ' — ' + esc(y.arquivo) : ''}${y === list[0] ? ' (último)' : ''}</option>`).join('');
          }
        };
        const run = () => {
          pintar();
          let a = atual('ant'), b = atual('atu');
          if (a === b) { aviso('Os dois lados estão no mesmo horário. Escolha horários diferentes para comparar.'); return; }
          if (list.indexOf(a) < list.indexOf(b)) [a, b] = [b, a]; // o mais antigo é sempre o "anterior"
          const ult = list.slice(0, 10);
          for (const x of [a, b]) if (!ult.includes(x)) ult.push(x);
          const pts = ult.sort((x, y) => list.indexOf(y) - list.indexOf(x)).map((x) => ({ data: quando(x), arquivo: x.arquivo, pct: RF.compare.percentual(RF.store.resumoImport(x)), marca: x === a || x === b }));
          paint(host, RF.compare.comparar(RF.store.resumoImport(a), RF.store.resumoImport(b)), pts, RF.compare.movimentos(a.snapshot, b.snapshot));
        };
        sel.onchange = (e) => {
          const { d, h } = e.target.dataset;
          if (d) escolha[d] = list.find((x) => dia(x) === e.target.value).id; // o horário mais novo do dia
          else if (h) escolha[h] = +e.target.value;
          run();
        };
        sel.querySelector('[data-ult]').onclick = () => { escolha.ant = escolha.atu = null; run(); };
        run();
      }).catch((e) => { host.innerHTML = `<p class="warn-text">Não foi possível comparar: ${esc(e.message)}</p>`; });
    },
  });
})(window);
