/* RIOSFARMA — Endereços fixos: mapa somente dos fixos válidos, irregularidades e manutenção do cadastro.
 * Cadastro persistente: muda só por edição/importação explícita ou restauração de backup. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const P = RF.physical;
  const { esc } = U;
  const { addrLink, bindAddrLinks, locList } = RF.pagesCommon;

  const STATUS = { correto: ['✔ Correto', 'green'], vazio: ['□ Vazio', 'orange'], incorreto: ['⚠ Produto incorreto', 'red'], 'sem-info': ['Aguardando relatório', 'gray'] };
  const mem = { rua: '' };

  function drawFixedMap(host, an) {
    const byAddr = new Map(an.fixedStatus.map((f) => [f.endereco, f]));
    return RF.ui.map.render(host, an, {
      streets: mem.rua ? [mem.rua] : an.streets,
      onlyAddrs: new Set(byAddr.keys()),
      hideEmptyPositions: true,
      compactHeights: true,
      emptyText: an.fixedStatus.length ? 'Nenhum endereço fixo nesta rua.' : 'Nenhum endereço fixo cadastrado. Importe o cadastro abaixo.',
      cellClass: (a) => 'fx-' + byAddr.get(a.endereco).status,
      cellContent: (a) => {
        const f = byAddr.get(a.endereco);
        const qty = f.status === 'correto' ? U.fmtNum(f.quantidadeEsperado) : f.status === 'vazio' ? (f.origemSugerida ? '← ' + f.origemSugerida.endereco : 'vazio') : f.status === 'incorreto' ? '⚠ outro produto' : '';
        const tip = `Fixo de ${f.codigo}${f.descricao ? ' — ' + f.descricao : ''} · ${STATUS[f.status][0]}${f.origemSugerida ? ` · pegar em ${f.origemSugerida.endereco} (seq. 1)` : ''}`;
        return { main: f.codigo, qty, tip };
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
        ${RF.layout.heading('Endereços fixos', 'Mapa do pulmão somente com os endereços fixos e a situação do produto esperado em cada um. Endereço fixo vazio mostra onde pegar o produto correto em sequência 1. O cadastro é preservado entre importações de estoque.')}
        ${RF.layout.noImportNotice()}
        <div class="chip-bar">${Object.entries(counts).filter(([, n]) => n).map(([k, n]) => `${RF.ui.pill(`${STATUS[k][0]}: ${n}`, STATUS[k][1])}`).join(' ')} <span class="muted small">${an.fixedStatus.length} endereço(s) fixo(s) no mapa</span></div>
        <section class="panel">
          <div class="panel-head-row"><h2>Mapa dos endereços fixos</h2>
            <label class="dt-field"><span>Rua</span><select id="fx-rua"><option value="">Todas</option>${an.streets.map((r) => `<option value="${r}">Rua ${r}</option>`).join('')}</select></label></div>
          <div class="legend"><span class="lg fx-correto">✔ Produto correto</span><span class="lg fx-vazio">□ Vazio (← onde pegar em seq. 1)</span><span class="lg fx-incorreto">⚠ Outro produto no fixo</span><span class="lg ctrl">▌Área de controlados</span></div>
          <div id="fx-map"></div>
        </section>
        ${an.fixedInvalid.length ? `<div class="alert warn">⚠ Fixos cadastrados fora do mapa do pulmão: ${an.fixedInvalid.map((f) => `${esc(f.endereco)} (${esc(f.codigo)})`).join(', ')}.</div>` : ''}
        <section class="panel"><h2>★ Endereços fixos vazios — onde pegar o produto correto (sequência 1)</h2><div id="fx-empty"></div></section>
        <section class="panel"><h2>⚠ Produto incorreto no fixo</h2>${RF.pagesCommon.fixedWrongDetail(an.fixedWrong)}</section>
        <details class="panel collapsible" id="fx-maint">
          <summary><h2>Cadastro fixo — importar e manter</h2><span class="muted small">${Object.keys(st.fixed).length} vínculo(s) · CODIGO, DESCRIÇÃO, END.FLOWRACK (flowrack) e ENDEREÇO.FIXO (pulmão)</span></summary>
          <div class="maint-actions">
            <button class="btn primary" id="fx-import">⬆ Importar cadastro fixo</button>
            <button class="btn secondary" id="fx-add">＋ Adicionar vínculo</button>
          </div>
          <div id="fx-import-area"></div>
          <div id="fx-table"></div>
        </details>`;
      bindAddrLinks(el);
      el.querySelector('#fx-rua').value = mem.rua;
      el.querySelector('#fx-rua').onchange = (e) => { mem.rua = e.target.value; drawFixedMap(el.querySelector('#fx-map'), an); };
      drawFixedMap(el.querySelector('#fx-map'), an);
      RF.ui.table(el.querySelector('#fx-empty'), {
        id: 'fixos-vazios', title: 'Endereços fixos vazios — onde pegar o produto', rows: an.fixedEmpty, sort: 'endereco', seqKey: null,
        emptyText: an.hasImport ? 'Nenhum endereço fixo vazio.' : 'Disponível após a primeira importação.',
        columns: [
          { key: 'endereco', label: 'Fixo vazio', type: 'addr', width: '7.5rem', render: (r) => addrLink(r.endereco) },
          { key: 'codigo', label: 'Produto', width: '6rem' },
          { key: 'descricao', label: 'Descrição' },
          { key: 'origem', label: 'Pegar em (seq. 1)', width: '10rem', get: (r) => (r.origemSugerida ? `${r.origemSugerida.endereco} (${r.origemSugerida.quantidade} un.)` : 'Não encontrado em seq. 1'), render: (r) => (r.origemSugerida ? `${addrLink(r.origemSugerida.endereco)} <b>${U.fmtNum(r.origemSugerida.quantidade)}</b> un.` : '<span class="muted">Não encontrado em seq. 1</span>') },
          { key: 'outros', label: 'Outros locais em seq. 1', width: '22%', get: (r) => r.localizacoesSeq1.filter((l) => !r.origemSugerida || l.endereco !== r.origemSugerida.endereco).map((l) => `${l.endereco}: ${l.quantidade}`).join(' | '), render: (r) => locList(r.localizacoesSeq1.filter((l) => !r.origemSugerida || l.endereco !== r.origemSugerida.endereco)) },
        ],
      });
      const rows = Object.entries(st.fixed).map(([endereco, f]) => ({ endereco, ...f, fisico: P.classify(endereco) }));
      RF.ui.table(el.querySelector('#fx-table'), {
        id: 'fixos-cadastro', title: 'Cadastro de endereços fixos', rows, sort: 'endereco', seqKey: null,
        columns: [
          { key: 'codigo', label: 'COD', width: '6rem' },
          { key: 'descricao', label: 'DESCRIÇÃO' },
          { key: 'flowrack', label: 'END.FLOWRACK', width: '8rem' },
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
      <label>DESCRIÇÃO<input name="descricao" value="${esc(r ? r.descricao : '')}"></label>
      <label>END (endereço do flowrack)<input name="flowrack" value="${esc(r ? r.flowrack : '')}"></label>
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
