/* RIOSFARMA — Sugestões (coletor): endereços que precisam de atenção, por rua, com botão "Feito". Endereço fixo mostra de onde pegar e para onde levar. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const { esc } = U;
  const { bindAddrLinks } = RF.pagesCommon;
  const mem = { rua: '', ver: 'pendentes', sit: new Set() };
  const PRIO = { 1: ['Máxima', 'red'], 2: ['Alta', 'orange'], 3: ['Alta', 'orange'], 4: ['Média', 'blue'], 5: ['Média', 'blue'], 6: ['Sem irregularidade', 'gray'] };
  const PAGE = 30;

  RF.router.register('movimentar', {
    title: 'Sugestões',
    render(el) {
      const an = RF.store.analysis();
      const K = RF.suggestions.keyOf;
      let limit = PAGE;
      el.innerHTML = `${RF.layout.heading('Sugestões')}${RF.layout.noImportNotice()}<div id="mv-aviso"></div>
        <div class="seg big" role="group" aria-label="Situação"><button type="button" data-ver="pendentes"></button><button type="button" data-ver="feitas"></button></div>
        <div class="chips" id="mv-ruas" role="group" aria-label="Rua"></div>
        <div class="mv-filtros" id="mv-sit" role="group" aria-label="Filtrar por situação"></div><div class="mvs" id="mv-list"></div>`;
      bindAddrLinks(el);
      const $ = (s) => el.querySelector(s);
      const listEl = $('#mv-list');
      const alive = () => document.body.contains(listEl);

      const paletes = RF.suggestions.paletes(an); // sem irregularidade: só aparecem com o filtro Palete fechado
      // vários filtros ligados: mostra o que tiver qualquer um deles
      const noFiltro = (s) => !mem.sit.size || s.situacoes.some((k) => mem.sit.has(k));
      const naRua = (s) => !mem.rua || s.origem.slice(0, 2) === mem.rua;
      const rows = () => {
        const m = RF.store.allMarks();
        return { pendentes: [...an.suggestions.filter((s) => !m[K(s)]), ...(mem.sit.has('palete') ? paletes : [])], feitas: an.suggestions.filter((s) => m[K(s)] && m[K(s)].estado === 'feita') };
      };
      const card = (s, feita) => {
        const [p, cor] = PRIO[s.prioridade] || ['', 'gray'];
        const link = (a) => `<button type="button" class="mv-addr" data-open-addr="${esc(a)}">${esc(a)}</button>`;
        const obs = s.observacao === RF.suggestions.LEVAR_CONTROLADO ? '' : s.observacao;
        const vazio = s.tipo === 'Endereço fixo vazio';
        return `<article class="mv${feita ? ' done' : ''}" data-k="${esc(K(s))}">
          <div class="mv-route">${s.levar ? `<span><small>Pegar em</small>${link(s.pegar)}</span><b aria-hidden="true">➜</b><span><small>Levar para</small>${link(s.levar)}</span>` : `${link(s.origem)}${s.observacao.includes(RF.suggestions.LEVAR_CONTROLADO) ? '<strong class="mv-rua">➜ Levar para a Rua 03</strong>' : ''}`}</div>
          ${s.levarInfo ? `<p class="mv-info">★ ${esc(s.levarInfo)}</p>` : ''}
          <h4>${RF.ui.prodName(s, s.codigo)}</h4>
          <p>${vazio ? `${esc(s.codigo)} · <strong>produto deste fixo</strong>` : `${esc(s.codigo)} · lote ${esc(s.lote || '—')} · seq. ${s.sequencia ?? '—'} · <strong>${U.fmtNum(s.estoque)} un.</strong>`}</p>
          <p class="small">${feita ? RF.ui.pill('Feito', 'green', '✔') + ' ' : ''}${RF.ui.pill(p, cor)}${s.paleteFechado ? ' ' + RF.ui.pill('Palete fechado', 'blue', '▣') : ''} ${s.info ? '' : esc(s.tipo)}${obs && !s.info ? ` — <span class="muted">${esc(obs)}</span>` : ''}</p>
          ${RF.suggestions.locais(s).map(([t, l]) => `<div class="mv-seg"><b>${t}</b>${l.map((x) => `<span><button type="button" class="link addr" data-open-addr="${esc(x.endereco)}">${esc(x.endereco)}</button> <strong>${U.fmtNum(x.quantidade)} un.</strong></span>`).join('')}</div>`).join('')}
          ${s.info ? '' : `<button type="button" class="btn ${feita ? 'secondary' : 'primary'} block" data-feito="${feita ? 0 : 1}">${feita ? '↺ Desfazer' : '✔ Feito'}</button>`}</article>`;
      };
      function paintTabs(r) {
        el.querySelectorAll('[data-ver]').forEach((b) => {
          const on = b.dataset.ver === mem.ver;
          b.className = 'btn ' + (on ? 'primary' : 'secondary');
          b.setAttribute('aria-pressed', String(on));
          b.textContent = b.dataset.ver === 'feitas' ? `✔ Feitas (${r.feitas.length})` : `Pendentes (${r.pendentes.length})`;
        });
        const n = {};
        const filtradas = r[mem.ver].filter(noFiltro);
        for (const s of filtradas) n[s.origem.slice(0, 2)] = (n[s.origem.slice(0, 2)] || 0) + 1;
        const left = $('#mv-ruas').scrollLeft;
        $('#mv-ruas').innerHTML = [['', 'Todas', filtradas.length], ...an.streets.map((x) => [x, 'Rua ' + x, n[x] || 0])]
          .map(([k, l, c]) => `<button type="button" class="chip-b${mem.rua === k ? ' on' : ''}" data-rua="${k}" aria-pressed="${mem.rua === k}">${l} <small>${c}</small></button>`).join('');
        $('#mv-ruas').scrollLeft = left;
        const daRua = r[mem.ver].filter((s) => !s.info && naRua(s));
        const soPal = mem.ver === 'pendentes' ? paletes.filter(naRua).length : 0;
        $('#mv-sit').innerHTML = RF.suggestions.SITUACOES.map(([k, l]) => {
          const on = mem.sit.has(k);
          return `<button type="button" class="chip-b${on ? ' on' : ''}" data-sit="${k}" aria-pressed="${on}">${on ? '✓ ' : ''}${l} <small>${daRua.filter((s) => s.situacoes.includes(k)).length + (k === 'palete' ? soPal : 0)}</small></button>`;
        }).join('');
      }
      function paint() {
        const r = rows();
        paintTabs(r);
        const list = r[mem.ver].filter((s) => naRua(s) && noFiltro(s))
          .sort((a, b) => !!a.info - !!b.info || (a.origem < b.origem ? -1 : a.origem > b.origem ? 1 : a.prioridade - b.prioridade));
        listEl.innerHTML = list.length
          ? list.slice(0, limit).map((s) => card(s, mem.ver === 'feitas')).join('') + (list.length > limit ? `<button type="button" class="btn secondary block" data-mais>Mostrar mais (${list.length - limit})</button>` : '')
          : `<p class="muted">${mem.sit.size ? 'Nada encontrado com os filtros escolhidos.' : mem.ver === 'feitas' ? 'Nenhuma sugestão marcada como feita.' : 'Nenhuma sugestão pendente aqui.'}</p>`;
        aviso();
      }
      function aviso() {
        const pend = Object.values(RF.store.feitos()).filter((x) => x.pend).length;
        $('#mv-aviso').innerHTML = !pend ? '' : `<div class="alert warn">${pend} marcação(ões) guardada(s) só neste coletor. ${RF.cloud.feitosInfo.semTabela ? 'Falta criar a tabela de movimentações no Supabase.' : 'O envio é feito quando houver conexão com a nuvem.'}</div>`;
      }
      const send = () => RF.cloud.syncFeitos().then((r) => { if (r.mudou && alive()) paint(); }).catch(() => {}).then(() => { if (alive()) aviso(); });

      el.querySelectorAll('[data-ver]').forEach((b) => (b.onclick = () => { mem.ver = b.dataset.ver; limit = PAGE; paint(); }));
      $('#mv-ruas').onclick = (e) => { const b = e.target.closest('[data-rua]'); if (b) { mem.rua = b.dataset.rua; limit = PAGE; paint(); } };
      $('#mv-sit').onclick = (e) => { const b = e.target.closest('[data-sit]'); if (!b) return; if (!mem.sit.delete(b.dataset.sit)) mem.sit.add(b.dataset.sit); limit = PAGE; paint(); };
      listEl.onclick = async (e) => {
        if (e.target.closest('[data-mais]')) { limit += PAGE; paint(); return; }
        const b = e.target.closest('[data-feito]');
        if (!b) return;
        const art = b.closest('[data-k]');
        const feito = b.dataset.feito === '1';
        b.disabled = true;
        try { await RF.store.setFeito(art.dataset.k, feito); } catch (err) { b.disabled = false; RF.ui.toast('Não foi possível salvar: ' + err.message, 'error'); return; }
        if (g.navigator.vibrate) g.navigator.vibrate(40);
        // o cartão fica no lugar, já trocado, para desfazer um toque errado sem procurar
        const s = an.suggestions.find((x) => K(x) === art.dataset.k);
        if (s) art.outerHTML = card(s, feito);
        paintTabs(rows());
        send();
      };
      paint();
      send();
    },
  });
})(window);
