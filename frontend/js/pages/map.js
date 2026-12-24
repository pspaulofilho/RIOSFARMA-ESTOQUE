/* RIOSFARMA — Mapa do pulmão com filtros (rua, situação, sequência e produto). */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const { esc } = U;
  const mem = { rua: '01', filtro: 'todos', seq: '1', q: '' };

  const FILTERS = [
    ['todos', 'Todos os endereços'], ['ocupados', 'Ocupados'], ['vazios', 'Vazios'], ['vazios-controlados', 'Vazios de controlados'],
    ['outros-vazios', 'Outros vazios'], ['vazios-fixos', 'Vazios em endereço fixo'], ['irregulares', 'Com irregularidade'], ['palete', 'Somente palete fechado'],
    ['palete-irregular', 'Palete fechado em altura irregular'], ['validade90', 'Vencido ou vencendo em até 90 dias'], ['sequencia', 'Sequência…'],
  ];

  RF.router.register('mapa', {
    title: 'Mapa do pulmão',
    render(el, params) {
      const an = RF.store.analysis();
      if (params.rua) mem.rua = params.rua;
      if (params.filtro) { mem.filtro = params.filtro; if (!params.rua) mem.rua = ''; }
      if (!an.streets.includes(mem.rua) && mem.rua !== '') mem.rua = an.streets[0] || '';
      el.innerHTML = `
        ${RF.layout.heading('Mapa do pulmão', 'Rua central, posições ímpares à esquerda e pares à direita. Clique em um endereço para ver exatamente o que há nele.')}
        ${RF.layout.noImportNotice()}
        <div class="filters-bar" role="search">
          <label class="dt-field"><span>Rua</span><select id="m-rua"><option value="">Todas</option>${an.streets.map((s) => `<option value="${s}">Rua ${s}</option>`).join('')}</select></label>
          <label class="dt-field"><span>Mostrar</span><select id="m-filtro">${FILTERS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
          <label class="dt-field" id="m-seq-wrap"><span>Sequência</span><select id="m-seq"><option value="1">1</option><option value="2">2</option><option value="3">3</option><option value="4">4</option><option value="4+">4 ou maior</option><option value="5">5</option><option value="6+">6 ou maior</option><option value="irr">Sequência irregular (5+ baixa)</option></select></label>
          <label class="dt-search"><span class="sr">Destacar produto</span><input id="m-q" type="search" placeholder="Destacar produto (código, produto ou lote)…"></label>
          <button class="btn secondary sm" id="m-all">Mostrar tudo</button>
          ${RF.layout.isMobile() ? '' : '<button class="btn primary sm" id="m-print" title="Uma rua por folha, A4 deitado, com a legenda">🖨 Imprimir mapa por rua</button>'}
        </div>
        <div class="map-count" aria-live="polite"></div>
        ${RF.ui.map.legend()}
        <div id="map"></div>`;
      const $ = (s) => el.querySelector(s);
      $('#m-rua').value = mem.rua;
      $('#m-filtro').value = mem.filtro;
      $('#m-seq').value = mem.seq;
      $('#m-q').value = mem.q;
      let curMatch = null;
      const draw = () => {
        $('#m-seq-wrap').hidden = mem.filtro !== 'sequencia';
        const q = U.fold(mem.q.trim());
        const palIrr = new Set(an.closedIrregular.map((r) => r.endereco));
        const val90 = new Set(an.validity.filter((r) => r.dias <= 90).map((r) => r.endereco));
        const seqMatch = (a) => a.registros.some((r) => {
          if (!(Number(r.estoque) > 0) || !Number.isInteger(r.sequencia)) return false;
          if (mem.seq === '6+') return r.sequencia >= 6;
          if (mem.seq === '4+') return r.sequencia >= 4;
          if (mem.seq === 'irr') return an.isSeqIrregular(r);
          return r.sequencia === Number(mem.seq);
        });
        const f = {
          todos: () => true, ocupados: (a) => a.status === 'ocupado', vazios: (a) => a.status === 'vazio',
          'vazios-controlados': (a) => a.status === 'vazio' && a.categoria === 'controlados', 'outros-vazios': (a) => a.status === 'vazio' && a.categoria === 'outros',
          'vazios-fixos': (a) => a.status === 'vazio' && a.categoria === 'fixos', irregulares: (a) => a.irregular, sequencia: seqMatch,
          palete: (a) => a.status === 'ocupado' && a.paleteFechado,
          'palete-irregular': (a) => palIrr.has(a.endereco),
          validade90: (a) => val90.has(a.endereco),
        }[mem.filtro] || (() => true);
        const match = (a) => f(a) && (!q || a.registros.some((r) => Number(r.estoque) > 0 && U.fold(`${r.codigo} ${r.descricao} ${r.lote}`).includes(q)));
        curMatch = mem.filtro === 'todos' && !q ? null : match;
        const res = RF.ui.map.render($('#map'), an, { streets: mem.rua ? [mem.rua] : an.streets, match: curMatch });
        $('.map-count').innerHTML = `${U.fmtNum(res.shown)} endereço(s) físico(s) exibido(s)${mem.filtro !== 'todos' || q ? ` · <strong>${U.fmtNum(res.matched)}</strong> atendem ao filtro (os demais ficam esmaecidos)` : ''}`;
      };
      $('#m-rua').onchange = (e) => { mem.rua = e.target.value; draw(); };
      $('#m-filtro').onchange = (e) => { mem.filtro = e.target.value; draw(); };
      $('#m-seq').onchange = (e) => { mem.seq = e.target.value; draw(); };
      $('#m-q').oninput = U.debounce((e) => { mem.q = e.target.value; draw(); }, 200);
      $('#m-all').onclick = () => { mem.filtro = 'todos'; mem.q = ''; $('#m-filtro').value = 'todos'; $('#m-q').value = ''; draw(); };
      if ($('#m-print')) $('#m-print').onclick = () => {
        const streets = mem.rua ? [mem.rua] : an.streets;
        const filtroTxt = FILTERS.find((f) => f[0] === mem.filtro)[1] + (mem.filtro === 'sequencia' ? ` ${mem.seq}` : '') + (mem.q ? ` · produto “${mem.q}”` : '');
        const pages = [];
        for (const rua of streets) {
          const tmp = document.createElement('div');
          const res = RF.ui.map.render(tmp, an, { streets: [rua], match: curMatch, plano: true });
          if (!tmp.querySelector('.map-street')) continue;
          pages.push(`<section class="map-print-page${pages.length ? ' pb' : ''}"><h2 class="print-sub">Rua ${esc(rua)} · ${esc(filtroTxt)}${curMatch ? ` · ${U.fmtNum(res.matched)} destacado(s)` : ''}</h2>${RF.ui.map.legend()}${tmp.innerHTML}</section>`);
        }
        if (!pages.length) { alert('Nenhuma rua para imprimir com este filtro.'); return; }
        RF.ui.printHtml(mem.rua ? `Mapa do pulmão — Rua ${mem.rua}` : 'Mapa do pulmão — por rua', `<div class="print-page">${pages.join('')}</div>`, { landscape: true });
      };
      draw();
    },
  });
})(window);
