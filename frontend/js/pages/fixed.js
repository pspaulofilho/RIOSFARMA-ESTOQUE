/* RIOSFARMA — Endereços fixos: mapa somente dos fixos válidos, irregularidades e manutenção do cadastro.
 * Cadastro persistente: muda só por edição/importação explícita ou restauração de backup. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const P = RF.physical;
  const { esc } = U;
  const { C, addrLink, bindAddrLinks, locList } = RF.pagesCommon;

  const STATUS = { correto: ['✔ Correto', 'green'], vazio: ['□ Vazio', 'orange'], incorreto: ['⚠ Produto incorreto', 'red'], 'sem-info': ['Aguardando relatório', 'gray'] };
  const MAPA_KEY = 'rf_fixos_mapa'; // preferência deste aparelho: mapa oculto ou à mostra
  const lerMapa = () => { try { return g.localStorage.getItem(MAPA_KEY) !== 'oculto'; } catch (_) { return true; } };
  const mem = { galpao: '', rua: '', st: '' }; // st: '' (todos) | alerta | vazio | palete | incorreto | correto
  /** Fixo vazio em que o produto a pegar está num palete fechado. */
  const pegarPalete = (f, an) => f.status === 'vazio' && !!f.origemSugerida && an.isClosedAddr(f.origemSugerida.endereco);

  /** Outros locais agrupados por lote: o lote aparece uma vez, com os endereços separados. */
  function lotGroups(list) {
    const groups = new Map();
    for (const l of list) {
      const k = `${l.lote || '—'}|${l.sequencia ?? '—'}`;
      if (!groups.has(k)) groups.set(k, { lote: l.lote || '—', seq: l.sequencia ?? '—', locs: [] });
      groups.get(k).locs.push(l);
    }
    return [...groups.values()].map((g2) => `<div class="lot-group"><div class="lot-tag">Lote <b>${esc(g2.lote)}</b> · seq. ${esc(String(g2.seq))}</div><div class="loc-chips">${g2.locs.map((l) => `<span class="loc-chip">${addrLink(l.endereco)} <b>${U.fmtNum(l.quantidade)}</b> un.</span>`).join('')}</div></div>`).join('');
  }

  /** Origem sugerida em texto curto (endereço, sequência e lote). */
  const origemTxt = (o) => (o ? `${o.endereco} · seq. ${o.sequencia ?? '—'}${o.lote ? ' · lote ' + o.lote : ''}` : '');

  /** Mapa do pulmão completo (todas as alturas), com destaque somente nos endereços fixos. */
  function drawFixedMap(host, an) {
    const byAddr = new Map(an.fixedStatus.map((f) => [f.endereco, f]));
    return RF.ui.map.render(host, an, {
      streets: mem.rua ? [mem.rua] : an.streets, galpao: mem.galpao,
      match: (a) => {
        const f = byAddr.get(a.endereco);
        if (!f) return false;
        if (!mem.st) return true;
        if (mem.st === 'palete') return pegarPalete(f, an);
        return mem.st === 'alerta' ? f.status === 'vazio' || f.status === 'incorreto' : f.status === mem.st;
      },
      emptyText: 'Nenhum endereço para exibir.',
      cellContent: (a) => {
        const f = byAddr.get(a.endereco);
        if (!f) return { main: a.status === 'ocupado' ? `${a.produtos.length} prod.` : a.status === 'vazio' ? 'vazio' : '', qty: '' };
        const o = f.origemSugerida;
        const qty = f.status === 'correto' ? `${U.fmtNum(f.quantidadeEsperado)} un.` : f.status === 'vazio' ? (o ? `Fixo vazio ← ${o.endereco}${o.tipo === 'temporario' ? ' (temp.)' : ''}` : 'Fixo vazio') : f.status === 'incorreto' ? '⚠ Outro prod.' : '';
        const tip = `Fixo de ${f.codigo}${f.descricao ? ' — ' + f.descricao : ''} · ${STATUS[f.status][0]}${o ? ` · pegar em ${origemTxt(o)}${o.tipo === 'temporario' ? ` (produto ${o.codigo}, temporário)` : ''}` : ''}`;
        return { main: `★ ${f.codigo}`, qty, tip };
      },
    });
  }

  RF.router.register('fixos', {
    title: 'Endereços fixos',
    render(el) {
      const an = RF.store.analysis();
      const st = RF.store.state;
      const counts = { correto: 0, vazio: 0, incorreto: 0, 'sem-info': 0 };
      for (const f of an.fixedStatus) counts[f.status]++;
      el.innerHTML = `
        ${RF.layout.heading('Endereços fixos', 'Mapa do pulmão com todas as alturas e destaque nos endereços fixos, com a situação do produto esperado em cada um. Endereço fixo vazio mostra onde pegar o produto: o correto em sequência 1 ou, se não houver, na menor sequência disponível, sempre no endereço com a maior quantidade; sem o produto em nenhum local, sugere temporariamente outro produto em sequência 1 das alturas 05/06. O cadastro é preservado entre importações de estoque.')}
        ${RF.layout.noImportNotice()}
        <section class="kpis four fx-kpis" aria-label="Situação dos endereços fixos">
          ${[['', 'Todos os fixos', an.fixedStatus.length, 'blue', '★'], ['incorreto', 'Outro produto no fixo', counts.incorreto, 'red', '⚠'], ['vazio', 'Fixo vazio', counts.vazio, 'green', '□'], ['palete', 'Pegar palete fechado', an.fixedEmpty.filter((f) => pegarPalete(f, an)).length, 'blue', '▣'], ['correto', 'Produto correto', counts.correto, 'green', '✔']].map(([k, l, n, kind, ico]) => `<button class="kpi ${kind} ${mem.st === k ? 'selected' : ''}" data-fxst="${k}" aria-pressed="${mem.st === k}"><span class="kpi-ico" aria-hidden="true">${ico}</span><span class="kpi-label">${l}</span><strong class="kpi-value">${an.hasImport || !k ? U.fmtNum(n) : '—'}</strong></button>`).join('')}
        </section>
        <section class="panel">
          <div class="panel-head-row"><h2>Mapa dos endereços fixos</h2>
            <button type="button" class="btn secondary" id="fx-mapa" aria-controls="fx-mapa-area"></button></div>
          <div id="fx-mapa-area">
            <div class="filters-bar"><label class="dt-field"><span>Mostrar</span><select id="fx-st"><option value="">Todos os fixos</option><option value="alerta">Somente com alerta (outro produto ou vazio)</option><option value="incorreto">Somente outro produto no fixo</option><option value="vazio">Somente fixo vazio</option><option value="palete">Somente fixo para pegar palete fechado</option><option value="correto">Somente produto correto</option></select></label>
            ${RF.ui.map.localHtml}</div>
          ${RF.ui.map.legend('<span class="lg dimkey">Esmaecidos: não são endereços fixos</span>')}
          <div id="fx-map"></div></div>
        </section>
        ${an.fixedInvalid.length ? `<div class="alert warn">⚠ Fixos cadastrados fora do mapa do pulmão: ${an.fixedInvalid.map((f) => `${esc(f.endereco)} (${esc(f.codigo)})`).join(', ')}.</div>` : ''}
        <section class="panel"><h2>★ Endereços fixos vazios — onde pegar o produto</h2><div id="fx-empty"></div></section>
        <section class="panel"><h2>⚠ Produto incorreto no fixo</h2>${RF.pagesCommon.fixedWrongDetail(an.fixedWrong)}</section>
        <details class="panel collapsible" id="fx-maint" data-nomobile>
          <summary><h2>Cadastro fixo — importar e manter</h2><span class="muted small">${Object.keys(st.fixed).length} vínculo(s) · CODIGO, DESCRIÇÃO e ENDEREÇO.FIXO (pulmão)</span></summary>
          <div class="maint-actions">
            <button class="btn primary" id="fx-import">⬆ Importar cadastro fixo</button>
            <button class="btn secondary" id="fx-add">＋ Adicionar vínculo</button>
          </div>
          <div id="fx-import-area"></div>
          <div id="fx-table"></div>
        </details>`;
      bindAddrLinks(el);
      let aberto = lerMapa();
      const desenhar = () => { if (aberto) drawFixedMap(el.querySelector('#fx-map'), an); };
      RF.ui.map.ligarLocal(el, mem, () => desenhar());
      const mostrarMapa = (v) => {
        aberto = v;
        try { g.localStorage.setItem(MAPA_KEY, v ? 'visivel' : 'oculto'); } catch (_) {}
        pintarMapa();
      };
      const pintarMapa = () => {
        const b = el.querySelector('#fx-mapa');
        b.textContent = aberto ? '🙈 Ocultar mapa' : '🗺 Mostrar mapa';
        b.setAttribute('aria-expanded', String(aberto));
        el.querySelector('#fx-mapa-area').hidden = !aberto;
        desenhar();
      };
      el.querySelector('#fx-mapa').onclick = () => mostrarMapa(!aberto);
      const setSt = (v) => {
        mem.st = v;
        el.querySelector('#fx-st').value = v;
        el.querySelectorAll('[data-fxst]').forEach((b) => { const on = b.dataset.fxst === v; b.classList.toggle('selected', on); b.setAttribute('aria-pressed', String(on)); });
        desenhar();
        const c = el.querySelector('[data-pal]'); if (c) c.checked = v === 'palete';
        if (tv) { tv.state.page = 1; tv.refresh(); }
      };
      let tv = null;
      el.querySelector('#fx-st').value = mem.st;
      el.querySelector('#fx-st').onchange = (e) => setSt(e.target.value);
      el.querySelectorAll('[data-fxst]').forEach((b) => (b.onclick = () => { setSt(b.dataset.fxst); if (!aberto) mostrarMapa(true); })); // os cartões filtram o mapa
      pintarMapa();
      // Coletor: marca a movimentação do fixo vazio como feita (mesma marca da página Sugestões)
      const mob = RF.layout.isMobile();
      const chave = new Map(an.suggestions.filter((s) => s.tipo === 'Endereço fixo vazio').map((s) => [s.origem, RF.suggestions.keyOf(s)]));
      const feito = (r) => { const m = RF.store.allMarks()[chave.get(r.endereco)]; return !!m && m.estado === 'feita'; };
      const marcar = async (r, v) => {
        try { await RF.store.setFeito(chave.get(r.endereco), v); } catch (e) { RF.ui.toast('Não foi possível salvar: ' + e.message, 'error'); return; }
        tv.refresh();
        RF.cloud.syncFeitos().catch(() => {}); // sem conexão, fica guardado e é enviado depois
      };
      tv = RF.ui.table(el.querySelector('#fx-empty'), {
        id: 'fixos-vazios', title: 'Endereços fixos vazios — onde pegar o produto', rows: an.fixedEmpty, sort: 'endereco', seqKey: null,
        extraFilter: (r) => mem.st !== 'palete' || pegarPalete(r, an),
        extraDescribe: () => (mem.st === 'palete' ? 'somente palete fechado' : ''),
        onShowAll: () => setSt(''),
        extraFilters: (box) => {
          box.innerHTML = `<label class="check"><input type="checkbox" data-pal ${mem.st === 'palete' ? 'checked' : ''}> ▣ Somente para pegar palete fechado</label>`;
          box.querySelector('[data-pal]').onchange = (e) => setSt(e.target.checked ? 'palete' : '');
        },
        emptyText: an.hasImport ? 'Nenhum endereço fixo vazio.' : 'Disponível após a primeira importação.',
        columns: [
          { key: 'endereco', label: 'Fixo vazio', type: 'addr', width: '7rem', render: (r) => (feito(r) ? `<span>${addrLink(r.endereco)} ${RF.ui.pill('Feito', 'green', '✔')}</span>` : addrLink(r.endereco)) },
          { key: 'codigo', label: 'Código', width: '6rem' },
          C.descricao,
          { key: 'tipo', label: 'Sugestão', width: '9rem', get: (r) => (!r.origemSugerida ? 'Sem sugestão' : r.origemSugerida.tipo === 'temporario' ? `Outro produto (temporário)${r.origemSugerida.paleteFechado ? ' — palete fechado' : ''}` : `Produto correto, seq. ${r.origemSugerida.sequencia ?? '—'}`), render: (r) => (!r.origemSugerida ? '<span class="muted">Sem sugestão</span>' : r.origemSugerida.tipo === 'temporario' ? RF.ui.pill('Outro produto (temporário)', 'orange') : RF.ui.pill(`Produto correto · seq. ${r.origemSugerida.sequencia ?? '—'}`, r.origemSugerida.sequencia === 1 ? 'green' : 'blue')) },
          { key: 'origem', label: 'Pegar em', width: '15rem', get: (r) => { const o = r.origemSugerida; return o ? `${o.endereco} · ${o.tipo === 'temporario' ? o.descricao + ' · ' : ''}seq. ${o.sequencia ?? '—'} · lote ${o.lote || '—'} · ${o.quantidade} un.` : ''; }, render: (r) => { const o = r.origemSugerida; return o ? `<div class="pick"><span class="pick-addr">${addrLink(o.endereco)}</span> <b>${U.fmtNum(o.quantidade)}</b> un.${an.isClosedAddr(o.endereco) ? ' ' + RF.ui.pill('Palete fechado', 'blue', '▣') : ''}${o.tipo === 'temporario' ? `<br><span class="small"><b>Outro produto:</b> ${RF.ui.prodName(o)}</span>` : ''}<br>${RF.ui.pill(`seq. ${o.sequencia ?? '—'}`, o.sequencia === 1 ? 'green' : 'blue')} <span class="small">Lote <b>${esc(o.lote || '—')}</b></span></div>` : '—'; } },
          { key: 'segunda', label: '2ª opção: mesmo lote, validade e sequência', width: '12rem', get: (r) => (r.segundaOpcao || []).map((l) => `${l.endereco}: ${l.quantidade}`).join(' | '), render: (r) => ((r.segundaOpcao || []).length ? `<div class="loc-chips">${r.segundaOpcao.map((l) => `<span class="loc-chip">${addrLink(l.endereco)} <b>${U.fmtNum(l.quantidade)}</b> un.</span>`).join('')}</div>` : '<span class="muted">Nenhum</span>') },
          { key: 'outros', label: 'Todos os outros locais em sequência 1 e 2', width: '15rem', get: (r) => { const gs = new Map(); for (const l of r.outrosLocais || []) { const k = `lote ${l.lote || '—'} (seq. ${l.sequencia ?? '—'})`; gs.set(k, [...(gs.get(k) || []), `${l.endereco}: ${l.quantidade}`]); } return [...gs].map(([k, v]) => `${k}: ${v.join(', ')}`).join(' | '); }, render: (r) => ((r.outrosLocais || []).length ? lotGroups(r.outrosLocais) : '<span class="muted">Nenhum</span>') },
          ...(mob ? [{ key: 'feito', label: 'Marcar', type: 'actions', width: '7rem' }] : []),
        ],
        actions: [
          { label: '✔ Feito', cls: 'primary', show: (r) => !!r.origemSugerida && !feito(r), onClick: (r) => marcar(r, true) },
          { label: '↺ Desfazer', show: feito, onClick: (r) => marcar(r, false) },
        ],
      });
      if (!mob) RF.layout.aoReceberFeitos(el.querySelector('#fx-empty'), () => tv.refresh());
      const rows = Object.entries(st.fixed).map(([endereco, f]) => ({ endereco, ...f, fisico: P.classify(endereco) }));
      RF.ui.table(el.querySelector('#fx-table'), {
        id: 'fixos-cadastro', title: 'Cadastro de endereços fixos', rows, sort: 'endereco', seqKey: null,
        columns: [
          { key: 'codigo', label: 'COD', width: '6rem' },
          C.descricao,
          { key: 'endereco', label: 'ENDEREÇO.FIXO (pulmão)', width: '9rem', render: (r) => addrLink(r.endereco) + (r.fisico !== 'operacional' ? ' ' + RF.ui.pill('fora do mapa', 'red') : '') },
          { key: 'obs', label: 'Obs.', width: '8rem' },
          { key: 'acoes', label: 'Ações', type: 'actions', width: '10rem' },
        ],
        actions: [
          { label: 'Editar', onClick: (r) => edit(r) },
          { label: 'Remover', cls: 'danger', onClick: async (r) => {
            if (!(await RF.ui.confirm('Remover vínculo fixo', `Remover o vínculo do endereço ${r.endereco} (${r.codigo})?`, 'Remover', true))) return;
            const f = { ...RF.store.state.fixed };
            delete f[r.endereco];
            await RF.store.saveFixed(f);
            RF.ui.toast('Vínculo removido.');
            keepOpen();
          } },
        ],
      });
      el.querySelector('#fx-add').onclick = () => edit(null);
      el.querySelector('#fx-import').onclick = () => RF.importUI.openFixed(el.querySelector('#fx-import-area'), keepOpen);
      if (sessionStorage.getItem('rf_fx_open') === '1') el.querySelector('#fx-maint').open = true;
      el.querySelector('#fx-maint').addEventListener('toggle', (e) => sessionStorage.setItem('rf_fx_open', e.target.open ? '1' : '0'));
    },
  });

  function keepOpen() {
    sessionStorage.setItem('rf_fx_open', '1');
    RF.router.refresh();
  }

  function edit(r) {
    const body = `<form class="form-grid" id="fx-form">
      <label>COD (código do produto)<input name="codigo" required value="${esc(r ? r.codigo : '')}" autofocus></label>
      <label>Produto (nome)<input name="descricao" value="${esc(r ? r.descricao : '')}"></label>
      <input type="hidden" name="flowrack" value="${esc(r ? r.flowrack || '' : '')}">
      <label>END FIXO (endereço do pulmão, RR.PP.AA)<input name="endereco" required value="${esc(r ? r.endereco : '')}" placeholder="03.21.05"></label>
      <label>Observação<input name="obs" value="${esc(r ? r.obs || '' : '')}"></label>
    </form>`;
    RF.ui.modal({
      title: r ? `Editar vínculo ${r.endereco}` : 'Adicionar vínculo fixo', body: RF.ui.raw(body),
      actions: [{ label: 'Cancelar', cls: 'secondary', value: null }, { label: 'Salvar', cls: 'primary', onClick: async (dlg) => {
        const fd = Object.fromEntries(new FormData(dlg.querySelector('#fx-form')));
        const addr = P.normalizeAddr(fd.endereco);
        if (!String(fd.codigo).trim()) throw new Error('Informe o COD.');
        if (!addr || !P.isWellFormed(addr)) throw new Error('END FIXO deve estar no formato RR.PP.AA (alturas 00–06).');
        if (!P.isOperational(addr) && !(await RF.ui.confirm('Endereço fora do mapa', `${addr} não faz parte do mapa do pulmão. Salvar assim mesmo? Ele não aparecerá no mapa.`, 'Salvar mesmo assim'))) return false;
        const f = { ...RF.store.state.fixed };
        const other = f[addr];
        if (other && (!r || r.endereco !== addr) && !(await RF.ui.confirm('Endereço já vinculado', `${addr} já é fixo de ${other.codigo}. Substituir?`, 'Substituir'))) return false;
        if (r && r.endereco !== addr) delete f[r.endereco];
        f[addr] = { codigo: String(fd.codigo).trim(), descricao: String(fd.descricao || '').trim(), flowrack: String(fd.flowrack || '').trim(), obs: String(fd.obs || '').trim() };
        await RF.store.saveFixed(f);
        RF.ui.toast('Cadastro fixo salvo.');
        setTimeout(keepOpen, 0);
      } }],
    });
  }
})(window);
