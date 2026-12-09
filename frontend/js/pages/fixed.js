/* RIOSFARMA — Endereços fixos: mapa somente dos fixos válidos, irregularidades e manutenção do cadastro.
 * Cadastro persistente: muda só por edição/importação explícita ou restauração de backup. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const P = RF.physical;
  const { esc } = U;
  const { addrLink, bindAddrLinks } = RF.pagesCommon;

  const STATUS = { correto: ['✔ Correto', 'green'], vazio: ['□ Vazio', 'orange'], incorreto: ['⚠ Produto incorreto', 'red'], 'sem-info': ['? Sem informação', 'gray'] };

  function fixedMap(an) {
    const byStreet = U.groupBy(an.fixedStatus.slice().sort((a, b) => (a.endereco < b.endereco ? -1 : 1)), (f) => f.endereco.slice(0, 2));
    if (!an.fixedStatus.length) return '<p class="muted">Nenhum endereço fixo cadastrado. Importe o cadastro abaixo.</p>';
    return [...byStreet.entries()].map(([rua, list]) => `
      <section class="fx-street"><h3>Rua ${rua}</h3><div class="fx-grid">
        ${list.map((f) => `<button class="fx-card st-${f.status}" data-addr="${f.endereco}" title="Abrir ${f.endereco}">
          <span class="fx-addr">★ ${f.endereco} ${RF.ui.pill(STATUS[f.status][0], STATUS[f.status][1])}</span>
          <span class="fx-exp"><b>${esc(f.codigo)}</b> ${esc(f.descricao || '')}</span>
          <span class="fx-found">${f.encontrados.length ? f.encontrados.map((x) => `${x.codigo === f.codigo ? '✔' : '✖'} ${esc(x.codigo)} · ${U.fmtNum(x.quantidade)} un.`).join('<br>') : an.hasImport ? 'Nenhum produto com saldo' : 'Ocupação desconhecida'}</span>
        </button>`).join('')}
      </div></section>`).join('');
  }

  RF.router.register('fixos', {
    title: 'Endereços fixos',
    render(el) {
      const an = RF.store.analysis();
      const st = RF.store.state;
      const counts = { correto: 0, vazio: 0, incorreto: 0, 'sem-info': 0 };
      for (const f of an.fixedStatus) counts[f.status]++;
      el.innerHTML = `
        ${RF.layout.heading('Endereços fixos', 'Mapa somente dos endereços fixos fisicamente válidos, com os produtos presentes no último relatório. O cadastro é preservado entre importações de estoque.')}
        ${RF.layout.noImportNotice()}
        <div class="chip-bar">${Object.entries(counts).filter(([, n]) => n).map(([k, n]) => `${RF.ui.pill(`${STATUS[k][0]}: ${n}`, STATUS[k][1])}`).join(' ')} <span class="muted small">${an.fixedStatus.length} fixo(s) válido(s)${an.fixedInvalid.length ? ` · ${an.fixedInvalid.length} em local inexistente` : ''}</span></div>
        <div id="fx-map">${fixedMap(an)}</div>
        ${an.fixedInvalid.length ? `<div class="alert warn">⚠ Fixos cadastrados em endereço fisicamente inexistente (fora do mapa): ${an.fixedInvalid.map((f) => `${esc(f.endereco)} (${esc(f.codigo)})`).join(', ')}.</div>` : ''}
        <section class="panel"><h2>⚠ Produto incorreto no fixo</h2>${RF.pagesCommon.fixedWrongDetail(an.fixedWrong)}</section>
        <details class="panel collapsible" id="fx-maint">
          <summary><h2>Cadastro fixo — importar e manter</h2><span class="muted small">${Object.keys(st.fixed).length} vínculo(s) · COD, DESCRIÇÃO, END (flowrack) e END FIXO (pulmão)</span></summary>
          <div class="maint-actions">
            <button class="btn primary" id="fx-import">⬆ Importar cadastro fixo</button>
            <button class="btn secondary" id="fx-add">＋ Adicionar vínculo</button>
          </div>
          <div id="fx-import-area"></div>
          <div id="fx-table"></div>
        </details>`;
      bindAddrLinks(el);
      el.querySelector('#fx-map').onclick = (e) => { const b = e.target.closest('[data-addr]'); if (b) RF.ui.map.showAddress(b.dataset.addr); };
      const rows = Object.entries(st.fixed).map(([endereco, f]) => ({ endereco, ...f, fisico: P.classify(endereco) }));
      RF.ui.table(el.querySelector('#fx-table'), {
        id: 'fixos-cadastro', title: 'Cadastro de endereços fixos', rows, sort: 'endereco', seqKey: null,
        columns: [
          { key: 'codigo', label: 'COD', width: '6rem' },
          { key: 'descricao', label: 'DESCRIÇÃO' },
          { key: 'flowrack', label: 'END (flowrack)', width: '8rem' },
          { key: 'endereco', label: 'END FIXO (pulmão)', width: '9rem', render: (r) => addrLink(r.endereco) + (r.fisico !== 'operacional' ? ' ' + RF.ui.pill('inexistente', 'red') : '') },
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
        if (!P.isOperational(addr) && !(await RF.ui.confirm('Endereço inexistente', `${addr} não existe fisicamente (Rua 07 ou altura inexistente). Salvar assim mesmo? Ele não aparecerá no mapa.`, 'Salvar mesmo assim'))) return false;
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
