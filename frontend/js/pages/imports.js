/* RIOSFARMA — Importar relatórios e Histórico de importações. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const { esc } = U;

  RF.router.register('importar', {
    title: 'Importar relatórios',
    render(el) {
      const st = RF.store.state;
      el.innerHTML = `
        ${RF.layout.heading('Importar relatórios', 'Cada relatório de estoque confirmado substitui integralmente o estoque atual. O cadastro fixo e o histórico são preservados.')}
        <div class="tabs" role="tablist">
          <button class="tab active" role="tab" aria-selected="true" data-tab="estoque">📦 Relatório de estoque</button>
          <button class="tab" role="tab" aria-selected="false" data-tab="fixo">★ Cadastro fixo</button>
        </div>
        <section data-pane="estoque">
          ${wmsPanel()}
          <div class="panel small">
            <p><strong>Modelos reconhecidos:</strong> Avaliador de Sequência (aba “Base de Dados”: somente setor PULMAO compõe o pulmão; abas de resumo são ignoradas), PDF “WMS: Lote e Validade dos Produtos” (PRODUTO, DESCRIÇÃO, FORNECEDOR, ENDEREÇO, ESTOQUE, LOTE, VALIDADE — “ENDEREÇO DE LINHA” não é usado) e planilhas genéricas com cabeçalhos equivalentes.</p>
            <p><strong>PDF e imagens:</strong> PDFs com camada de texto têm os dados extraídos automaticamente para revisão. PDFs digitalizados e imagens não têm OCR embutido: o sistema abre uma grade de transcrição manual ao lado do documento. Tudo funciona offline; nenhum arquivo é enviado para serviços externos.</p>
            <p>Estoque atual: <strong>${U.fmtNum(st.stock.length)}</strong> registro(s)${st.lastImport ? ` · último relatório em ${esc(U.fmtDateTime(st.lastImport.data))}` : ''}.</p>
          </div>
          <div id="imp-stock"></div>
        </section>
        <section data-pane="fixo" hidden>
          <div class="panel small"><p>O cadastro fixo é persistente e não precisa ser reenviado a cada relatório. Colunas: <strong>COD</strong> (código), <strong>DESCRIÇÃO</strong> (nome) e <strong>END FIXO</strong> (endereço fixo do pulmão). Cadastro atual: ${Object.keys(st.fixed).length} vínculo(s). <a href="#/fixos">Abrir Endereços fixos</a></p></div>
          <div id="imp-fixed"></div>
        </section>`;
      bindWms(el);
      RF.importUI.openStock(el.querySelector('#imp-stock'));
      RF.importUI.openFixed(el.querySelector('#imp-fixed'), () => RF.router.go('fixos'));
      el.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => {
        el.querySelectorAll('[data-tab]').forEach((x) => { x.classList.toggle('active', x === b); x.setAttribute('aria-selected', String(x === b)); });
        el.querySelectorAll('[data-pane]').forEach((p) => (p.hidden = p.dataset.pane !== b.dataset.tab));
      }));
    },
  });

  /* Atualização automática com os dados do WMS: pelo arquivo do Excel ou pela Ponte WMS. */
  function wmsPanel() {
    const c = RF.wms.config();
    const fonte = (k, t, d) => `<label class="wms-fonte"><input type="radio" name="wms-fonte" value="${k}" ${c.fonte === k ? 'checked' : ''}><span><strong>${t}</strong><small>${d}</small></span></label>`;
    return `<section class="panel" id="wms-panel">
      <h2>⟳ Atualização automática com os dados do WMS</h2>
      <div class="wms-fontes" role="radiogroup" aria-label="De onde vêm os dados">
        ${fonte('arquivo', '📗 Arquivo do Excel', 'Não instala nada. O sistema acompanha o relatório que você já atualiza no Excel.')}
        ${fonte('ponte', '🔌 Ponte WMS', 'Lê o WMS sem abrir o Excel, mas precisa baixar uma pasta e instalar neste computador.')}
        ${fonte('portal', '🌐 Serviço do Portal da Logística', 'A mesma integração do portal, para o computador da logística que já tem o serviço ligado.')}
      </div>
      <div data-fonte="arquivo">
        <ol class="small wms-passos">
          <li>Clique em <strong>Escolher arquivo do Excel</strong> e selecione o relatório do pulmão. Se o navegador perguntar, permita a leitura.</li>
          <li>No Excel, faça como sempre: <strong>Dados → Atualizar tudo</strong>. Quando terminar, <strong>salve (Ctrl+S)</strong>.</li>
          <li>Pronto: os dados entram aqui sozinhos. O sistema só lê o arquivo, nunca altera.</li>
        </ol>
        <div class="row-btns"><button class="btn primary sm" id="wms-arq">📂 Escolher arquivo do Excel</button><span id="wms-nome" class="small"></span></div>
      </div>
      <div data-fonte="ponte">
        <ol class="small wms-passos">
          <li>No computador em que o Excel atualiza com o WMS, clique em <strong>Baixar pasta</strong> e salve na <strong>Área de Trabalho</strong>.</li>
          <li>Na Área de Trabalho, clique com o botão direito no arquivo <strong>${esc(RF.ponte.ARQUIVO)}</strong> e escolha <strong>Extrair tudo</strong>.</li>
          <li>Abra a pasta extraída, dê dois cliques em <strong>Instalar ponte</strong> e escolha o relatório do pulmão.</li>
          <li>Volte aqui e deixe esta página aberta: o sistema se vincula sozinho. Se o navegador pedir acesso à rede local, permita.</li>
        </ol>
        <div class="row-btns"><button class="btn primary sm" id="wms-baixar">📁 Baixar pasta para a Área de Trabalho</button><button class="btn secondary sm" id="wms-test">🔗 Vincular ao sistema</button><span id="wms-espera" class="small"></span></div>
      </div>
      <div data-fonte="portal">
        <ol class="small wms-passos">
          <li>Use o computador da logística em que o botão <strong>Atualizar do WMS</strong> do portal funciona.</li>
          <li>Clique em <strong>Conectar</strong>. Se o navegador pedir acesso à rede local, permita.</li>
          <li>Traz o pulmão, o flowrack e a doca. A verificação automática é feita no máximo uma vez por minuto.</li>
        </ol>
        <div class="row-btns"><button class="btn primary sm" id="wms-portal">🔗 Conectar</button></div>
      </div>
      <div class="row-btns wms-ctl">
        <button class="btn secondary sm" id="wms-now">⟳ Atualizar agora</button>
        <label class="wms-auto"><input type="checkbox" id="wms-on" ${c.ativo ? 'checked' : ''}> Verificar automaticamente a cada</label>
        <select id="wms-int" aria-label="Intervalo da atualização automática">${RF.wms.INTERVALOS.map((s) => `<option value="${s}" ${s === c.intervalo ? 'selected' : ''}>${s < 60 ? s + ' segundos' : s / 60 + ' minuto(s)'}</option>`).join('')}</select>
      </div>
      <div id="wms-st" class="small" aria-live="polite"></div>
      <p class="small muted">Só aplica quando os dados mudam. A primeira mudança do dia vira um relatório novo no histórico; as seguintes atualizam o relatório do dia, e as marcas de Feito e Ignorar continuam valendo.</p>
    </section>`;
  }
  function bindWms(el) {
    const box = el.querySelector('#wms-st');
    if (!box) return;
    const $ = (s) => el.querySelector(s);
    const paint = () => {
      if (!document.body.contains(box)) { RF.wms.offStatus(paint); return; }
      const w = RF.wms.status, c = RF.wms.config(), arq = c.fonte === 'arquivo';
      const linha = [
        w.estado === 'lendo' ? (arq ? '⏳ Lendo o arquivo…' : '⏳ Lendo o WMS…') : w.estado === 'erro' || w.estado === 'permissao' ? `<span class="warn-text">✖ ${esc(w.msg)}</span>` : w.estado === 'ok' ? (arq ? '✔ Acompanhando o arquivo' : '✔ Conectado') : c.ativo ? '' : 'Atualização automática desligada.',
        arq && w.salvoEm ? `<strong>arquivo salvo no Excel em ${esc(U.fmtDateTime(w.salvoEm))}</strong>` : '',
        w.ultimaLeitura ? `última verificação ${esc(U.fmtDateTime(w.ultimaLeitura))}` : '',
        w.registros ? `${U.fmtNum(w.registros)} registro(s) do pulmão${w.erros ? `, ${U.fmtNum(w.erros)} linha(s) com erro desconsiderada(s)` : ''}` : '',
        w.ms ? `leitura em ${(w.ms / 1000).toFixed(1).replace('.', ',')} s` : '',
        w.ultimaMudanca ? `dados mudaram pela última vez em ${esc(U.fmtDateTime(w.ultimaMudanca))}` : '',
      ].filter(Boolean);
      box.innerHTML = linha.join(' · ');
      el.querySelectorAll('[data-fonte]').forEach((d) => (d.hidden = d.dataset.fonte !== c.fonte));
    };
    const nome = async () => { const h = await RF.wms.arquivo(); $('#wms-nome').innerHTML = h ? `Arquivo escolhido: <strong>${esc(h.name)}</strong>` : 'Nenhum arquivo escolhido.'; $('#wms-arq').textContent = h ? '📂 Trocar arquivo' : '📂 Escolher arquivo do Excel'; };
    RF.wms.onStatus(paint);
    paint();
    nome();
    const agora = async () => {
      const r = await RF.wms.atualizar({ gesto: true });
      RF.ui.toast(r.mudou ? `Dados aplicados: ${U.fmtNum(r.registros)} registro(s)${r.novo ? ' (relatório novo do dia)' : ''}.` : 'Os dados não mudaram.');
    };
    const botao = (id, fn) => { $(id).onclick = async (e) => { const b = e.currentTarget; b.disabled = true; try { await fn(); } catch (err) { RF.ui.toast(err.message, 'error'); } finally { b.disabled = false; } }; };
    const on = $('#wms-on'), int = $('#wms-int');
    botao('#wms-arq', async () => {
      if (!(await RF.wms.escolherArquivo())) return;
      await nome();
      await agora();
      on.checked = true; // arquivo lido com sucesso: passa a acompanhar
      RF.wms.ativar(true, int.value);
    });
    const vinculado = (s) => {
      on.checked = true;
      $('#wms-espera').textContent = '';
      RF.ui.toast(`WMS vinculado ao sistema (Ponte ${s.versao}). A atualização automática está ligada.${s.ultimoErro ? ' Último erro do WMS: ' + s.ultimoErro : ''}`, s.ultimoErro ? 'warn' : undefined);
    };
    botao('#wms-baixar', async () => {
      const r = await RF.ponte.baixar();
      if (!r) return;
      RF.ui.toast(r === 'escolhido' ? 'Pasta salva. Agora extraia e abra “Instalar ponte”.' : 'A pasta foi para Downloads. Arraste para a Área de Trabalho, extraia e abra “Instalar ponte”.');
      $('#wms-espera').textContent = '⏳ Aguardando a instalação…';
      RF.wms.esperarPonte(vinculado);
    });
    botao('#wms-test', async () => vinculado(await RF.wms.vincular()));
    botao('#wms-portal', async () => { await agora(); on.checked = true; RF.wms.ativar(true, int.value); });
    botao('#wms-now', agora);
    el.querySelectorAll('[name="wms-fonte"]').forEach((r) => (r.onchange = () => { RF.wms.usarFonte(r.value); paint(); }));
    on.onchange = () => { RF.wms.ativar(on.checked, int.value); RF.ui.toast(on.checked ? `Atualização automática ligada: a cada ${int.selectedOptions[0].text}.` : 'Atualização automática desligada.'); };
    int.onchange = () => RF.wms.ativar(on.checked, int.value);
  }

  /** Painel "Última importação" (antes no Dashboard). */
  function lastImportPanel() {
    const li = RF.store.state.lastImport;
    const an = RF.store.analysis();
    return `<section class="panel">
      <h2>Última importação</h2>
      ${li ? `<dl class="facts">
        <dt>Data</dt><dd>${esc(U.fmtDateTime(li.data))}</dd>
        <dt>Arquivo</dt><dd>${esc(li.arquivo || '—')}</dd>
        <dt>Usuário</dt><dd>${esc(li.usuario || '—')}</dd>
        <dt>Registros aplicados</dt><dd>${U.fmtNum(li.quantidade)}</dd>
        <dt>Linhas com erro desconsideradas</dt><dd>${U.fmtNum(li.errosDesconsiderados || 0)}${li.errosDesconsiderados ? ' <span class="pill warn">⚠ podem afetar a identificação de vazios</span>' : ''}</dd>
      </dl>` : '<p class="muted">Nenhum relatório aplicado.</p>'}
      <p class="small muted">Registros da Rua 07 mantidos fora das consultas: ${U.fmtNum(an.rua07.length)}.</p>
    </section>`;
  }

  RF.router.register('historico', {
    title: 'Histórico de importações',
    render(el) {
      el.innerHTML = `${RF.layout.heading('Histórico de importações', `Data, arquivo, usuário, quantidade e linhas desconsideradas. Restaurar recoloca somente o estoque daquela importação; o cadastro fixo é preservado. As ${RF.store.SNAPSHOT_RETENTION} importações mais recentes mantêm cópia restaurável.`)}${lastImportPanel()}<div id="t"><p class="muted">Carregando…</p></div>`;
      el.querySelector('#t').insertAdjacentHTML('beforebegin', '<section class="panel" id="h-diff"><h2>O que mudou desde o relatório anterior</h2><p class="muted">Calculando…</p></section>');
      RF.store.recentAnalyses(2).then((h) => diffPanel(el.querySelector('#h-diff'), h)).catch((e) => { el.querySelector('#h-diff').innerHTML = `<h2>O que mudou desde o relatório anterior</h2><p class="warn-text">Não foi possível comparar: ${esc(e.message)}</p>`; });
      RF.store.listImports().then((list) => {
        const rows = list.map((x) => ({ ...x, restauravel: Array.isArray(x.snapshot) }));
        RF.ui.table(el.querySelector('#t'), {
          id: 'historico', title: 'Histórico de importações', rows, sort: 'data', dir: 'desc', ruaKey: null, seqKey: null,
          searchKeys: ['arquivo', 'usuario', 'modelo'],
          emptyText: 'Nenhuma importação registrada.',
          columns: [
            { key: 'id', label: 'Nº', type: 'num', width: '4rem' },
            { key: 'data', label: 'Data', width: '9rem', get: (r) => r.data || '', render: (r) => esc(U.fmtDateTime(r.data)), csv: (r) => U.fmtDateTime(r.data) },
            { key: 'arquivo', label: 'Arquivo' },
            { key: 'usuario', label: 'Usuário', width: '7rem' },
            { key: 'quantidade', label: 'Registros', type: 'num', width: '6rem' },
            { key: 'errosDesconsiderados', label: 'Erros desconsiderados', type: 'num', width: '7rem', get: (r) => r.errosDesconsiderados || 0 },
            { key: 'modelo', label: 'Modelo/origem', width: '10rem', hidden: true, get: (r) => r.modelo || r.origem || '' },
            { key: 'restauravel', label: 'Cópia', width: '5rem', get: (r) => (r.restauravel ? 'Sim' : 'Não') },
            { key: 'acoes', label: 'Ações', type: 'actions', width: '12rem' },
          ],
          actions: [
            { label: 'Ver erros', show: (r) => (r.linhasDesconsideradas || []).length > 0, onClick: (r) => showErrors(r) },
            { label: 'Restaurar', cls: 'primary', show: (r) => r.restauravel, onClick: async (r) => {
              const ok = await RF.ui.confirm('Restaurar estoque anterior', RF.ui.raw(`<p>Restaurar o estoque da importação nº ${r.id} (${esc(r.arquivo)}, ${esc(U.fmtDateTime(r.data))}, ${U.fmtNum(r.quantidade)} registros)?</p><p>O estoque atual será substituído. O cadastro fixo é preservado. A restauração fica registrada no histórico.</p>`), 'Restaurar');
              if (!ok) return;
              try {
                await RF.store.restoreImport(r.id, RF.auth.current());
                RF.ui.toast('Estoque restaurado.');
                RF.router.refresh();
              } catch (e) { RF.ui.toast(e.message, 'error'); }
            } },
          ],
        });
      });
    },
  });

  /** Comparação do relatório atual com o anterior (endereços, alertas e fixos). */
  function diffPanel(host, h) {
    const title = '<h2>O que mudou desde o relatório anterior</h2>';
    if (h.length < 2) { host.innerHTML = `${title}<p class="muted">É preciso ter pelo menos duas importações com cópia guardada para comparar.</p>`; return; }
    const [cur, prev] = h;
    const A = cur.an, B = prev.an;
    const stOf = (an) => new Map(an.addresses.map((a) => [a.endereco, a]));
    const sa = stOf(A), sb = stOf(B);
    const nowOcc = [], nowEmpty = [];
    for (const [k, a] of sa) { const b = sb.get(k); if (!b) continue; if (b.status === 'vazio' && a.status === 'ocupado') nowOcc.push(a); else if (b.status === 'ocupado' && a.status === 'vazio') nowEmpty.push(a); }
    const kAl = (s) => [s.tipo, s.codigo, s.lote || '', s.origem].join('|');
    const ka = new Map(A.suggestions.map((s) => [kAl(s), s])), kb = new Map(B.suggestions.map((s) => [kAl(s), s]));
    const newAl = [...ka].filter(([k]) => !kb.has(k)).map(([, s]) => s);
    const solved = [...kb].filter(([k]) => !ka.has(k)).map(([, s]) => s);
    const fa = new Map(A.fixedStatus.map((f) => [f.endereco, f])), fb = new Map(B.fixedStatus.map((f) => [f.endereco, f]));
    const fixOk = [], fixBad = [];
    for (const [k, f] of fa) { const o = fb.get(k); if (!o) continue; if (o.status !== 'correto' && f.status === 'correto') fixOk.push(f); else if (o.status === 'correto' && f.status !== 'correto') fixBad.push(f); }
    const addrList = (l) => (l.length ? `<p class="addr-chips">${l.map((a) => `<button class="link addr" data-open-addr="${esc(a.endereco)}">${esc(a.endereco)}</button>`).join(' ')}</p>` : '<p class="muted">Nenhum.</p>');
    const sugList = (l) => (l.length ? `<table class="mini"><thead><tr><th>Tipo</th><th>Código</th><th>Produto</th><th>Lote</th><th>Endereço</th></tr></thead><tbody>${l.map((s) => `<tr><td>${esc(s.tipo)}</td><td>${esc(s.codigo)}</td><td>${RF.ui.prodName(s)}</td><td>${esc(s.lote || '')}</td><td><button class="link addr" data-open-addr="${esc(s.origem)}">${esc(s.origem)}</button></td></tr>`).join('')}</tbody></table>` : '<p class="muted">Nenhum.</p>');
    const fixList = (l, lab) => (l.length ? `<table class="mini"><thead><tr><th>Fixo</th><th>Produto do fixo</th><th>Situação agora</th></tr></thead><tbody>${l.map((f) => `<tr><td><button class="link addr" data-open-addr="${esc(f.endereco)}">${esc(f.endereco)}</button></td><td>${esc(f.codigo)} — ${esc(f.descricao || '')}</td><td>${esc(lab(f))}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Nenhum.</p>');
    const stLab = (f) => ({ correto: 'Produto correto', vazio: 'Fixo vazio', incorreto: 'Outro produto no fixo' }[f.status] || f.status);
    const box = (n, l, kind, ic) => `<div class="kpi ${kind}"><span class="kpi-ico" aria-hidden="true">${ic}</span><span class="kpi-label">${l}</span><strong class="kpi-value">${U.fmtNum(n)}</strong></div>`;
    host.innerHTML = `${title}
      <p class="small muted">Relatório atual (${esc(U.fmtDateTime(cur.data))}) comparado com o anterior (${esc(U.fmtDateTime(prev.data))} · ${esc(prev.arquivo || '')}). Usa o cadastro fixo atual nos dois.</p>
      <section class="kpis">${box(solved.length, 'Alertas resolvidos', 'green', '✔')}${box(newAl.length, 'Alertas novos', 'red', '⚠')}${box(fixOk.length, 'Fixos que ficaram corretos', 'green', '★')}${box(fixBad.length, 'Fixos que deixaram de estar corretos', 'red', '★')}${box(nowEmpty.length, 'Endereços que esvaziaram', 'green', '□')}${box(nowOcc.length, 'Endereços que foram ocupados', 'blue', '■')}</section>
      <details class="collapsible"><summary>✔ Alertas resolvidos (${solved.length})</summary>${sugList(solved)}</details>
      <details class="collapsible"><summary>⚠ Alertas novos (${newAl.length})</summary>${sugList(newAl)}</details>
      <details class="collapsible"><summary>★ Fixos que ficaram corretos (${fixOk.length})</summary>${fixList(fixOk, stLab)}</details>
      <details class="collapsible"><summary>★ Fixos que deixaram de estar corretos (${fixBad.length})</summary>${fixList(fixBad, stLab)}</details>
      <details class="collapsible"><summary>□ Endereços que esvaziaram (${nowEmpty.length})</summary>${addrList(nowEmpty)}</details>
      <details class="collapsible"><summary>■ Endereços que foram ocupados (${nowOcc.length})</summary>${addrList(nowOcc)}</details>`;
    host.onclick = (e) => { const b = e.target.closest('[data-open-addr]'); if (b) { e.preventDefault(); RF.ui.map.showAddress(b.dataset.openAddr); } };
  }

  function showErrors(r) {
    const list = r.linhasDesconsideradas || [];
    const body = document.createElement('div');
    RF.ui.modal({ title: `Linhas desconsideradas — importação nº ${r.id}`, body, wide: true });
    RF.ui.table(body, {
      id: 'hist-erros', title: `Linhas desconsideradas — importação ${r.id}`, rows: list, reset: true, ruaKey: null, seqKey: null,
      columns: [{ key: 'linha', label: 'Linha', type: 'num', width: '4.5rem' }, { key: 'motivo', label: 'Motivo' }, { key: 'dados', label: 'Dados', get: (x) => Object.entries(x.dados || {}).map(([k, v]) => `${k}: ${v}`).join(' · ') }],
    });
  }
})(window);
