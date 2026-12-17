/* RIOSFARMA — Coletor: busca única, produto, posição inteira, navegação entre endereços e gestos de toque. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const { esc } = U;
  const PAD_KEY = 'rf_teclado';

  /** Fecha as janelas abertas (pelo botão da própria janela, para liberar os atalhos dela). */
  function closeModals() {
    for (const b of [...document.querySelectorAll('.modal-back')].reverse()) {
      const x = b.querySelector('header .close');
      if (x) x.click(); else b.remove();
    }
  }

  /* ---------------- Gestos ---------------- */
  /** Deslizar na horizontal. Ignora o gesto iniciado em área que rola para os lados e o movimento vertical. */
  function swipe(el, onLeft, onRight) {
    let x = 0, y = 0, ok = false;
    el.addEventListener('touchstart', (e) => {
      ok = e.touches.length === 1;
      if (!ok) return;
      x = e.touches[0].clientX; y = e.touches[0].clientY;
      for (let n = e.target; n && n !== el; n = n.parentElement) {
        if (n.scrollWidth > n.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(n).overflowX)) { ok = false; break; }
      }
    }, { passive: true });
    el.addEventListener('touchend', (e) => {
      if (!ok || !e.changedTouches.length) return;
      ok = false;
      const dx = e.changedTouches[0].clientX - x, dy = e.changedTouches[0].clientY - y;
      if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.8) return;
      (dx < 0 ? onLeft : onRight)();
    }, { passive: true });
  }

  /* ---------------- Botão Voltar do aparelho: fecha a janela aberta ---------------- */
  let guard = null; // tela (hash) em que a janela foi aberta
  function guardBack() {
    if (guard === location.hash && history.state && history.state.rfJanela) return;
    history.pushState({ rfJanela: true }, '');
    guard = location.hash;
  }
  function onPop(e) {
    if (!RF.layout.isMobile() || (e.state && e.state.rfJanela)) return;
    const same = guard !== null && guard === location.hash;
    guard = null;
    if (document.querySelector('.modal-back')) closeModals();
    else if (same) history.back(); // a janela já tinha sido fechada no botão: volta de verdade
  }

  function openWindow(title, html) {
    closeModals();
    guardBack();
    RF.ui.modal({ title, wide: true, body: RF.ui.raw(html), actions: [{ label: 'Fechar', cls: 'primary', value: null }] });
    return [...document.querySelectorAll('.modal-back')].pop().querySelector('.modal');
  }

  /** Botão de vizinho: `attr` é o dado que o clique usa; sem destino, fica desativado. */
  const navBtn = (attr, to, icon, label, text) => `<button type="button" class="btn secondary nav-b" ${to ? `${attr}="${to}"` : 'disabled'} aria-label="${label}${to ? ' ' + to : ''}">${icon}<small>${to ? text : '—'}</small></button>`;

  /* ---------------- Endereço: anterior, próximo, acima, abaixo e posição inteira ---------------- */
  function addrNav(addr) {
    const n = RF.lookup.neighbors(addr);
    if (!n.anterior && !n.proximo && !n.acima && !n.abaixo) return '';
    const b = (to, icon, label) => navBtn('data-go-addr', to, icon, label, to && to.slice(3));
    return `<nav class="addr-nav" aria-label="Endereços vizinhos">${b(n.anterior, '◀', 'Posição anterior')}${b(n.abaixo, '▼', 'Altura de baixo')}${b(n.acima, '▲', 'Altura de cima')}${b(n.proximo, '▶', 'Próxima posição')}</nav>
      <button type="button" class="btn secondary block" data-go-pos="${addr.slice(0, 5)}">🗄 Ver posição inteira ${addr.slice(0, 5)}</button>`;
  }

  function follow(b) {
    if (b.dataset.goAddr) openAddress(b.dataset.goAddr);
    else if (b.dataset.goPos) openPosition(b.dataset.goPos);
    else openProduct(b.dataset.goProd);
  }

  /** Liga os botões e o deslizar de uma janela recém-aberta. */
  function bindWindow(dlg, prev, next) {
    dlg.addEventListener('click', (e) => { const b = e.target.closest('[data-go-addr],[data-go-pos],[data-go-prod]'); if (b) follow(b); });
    swipe(dlg.querySelector('.modal-body'), () => next && next(), () => prev && prev());
  }

  function openAddress(addr) {
    closeModals();
    RF.ui.map.showAddress(addr);
  }

  /** Chamado por showAddress quando a janela abre no coletor. */
  function enhanceAddress(dlg, addr) {
    guardBack();
    const n = RF.lookup.neighbors(addr);
    bindWindow(dlg, n.anterior && (() => openAddress(n.anterior)), n.proximo && (() => openAddress(n.proximo)));
    setInput(addr);
  }

  /* ---------------- Posição inteira: todas as alturas, de cima para baixo ---------------- */
  function openPosition(pos) {
    const an = RF.store.analysis();
    const n = RF.lookup.positionNeighbors(pos);
    const rows = RF.lookup.shelf(pos).map((addr) => {
      const a = an.addrIndex.get(addr);
      if (!a) return '';
      const recs = a.registros.filter((r) => Number(r.estoque) > 0);
      const cls = ['cell', 'shelf-row', 'st-' + a.status, a.fixo ? 'fixo' : '', a.irregular ? 'irregular' : '', a.areaControlados || a.temControlado ? 'ctrl' : '', a.status === 'ocupado' && a.paleteFechado ? 'palete' : ''].join(' ');
      const body = a.status === 'sem-info' ? '<span>sem dados</span>' : a.status === 'vazio' ? `<span>${a.fixo ? 'Fixo vazio' : 'vazio'}</span>`
        : recs.slice(0, 3).map((r) => `<span class="sr-prod"><b>${RF.ui.prodName(r, r.codigo)}</b><small>${esc(r.codigo)} · seq. ${r.sequencia ?? '—'} · lote ${esc(r.lote || '—')} · ${U.fmtNum(r.estoque)} un.</small></span>`).join('')
          + (recs.length > 3 ? `<small>+ ${recs.length - 3} registro(s)</small>` : '');
      return `<button type="button" class="${cls}" data-go-addr="${addr}"><span class="sr-alt">${addr.slice(6)}<i aria-hidden="true">${a.fixo ? '★' : ''}${a.irregular ? '<b class="al">⚠</b>' : ''}</i></span><span class="sr-body">${body}</span></button>`;
    }).join('');
    const dlg = openWindow(`Posição ${pos}`, `<nav class="addr-nav two" aria-label="Posições vizinhas">${navBtn('data-go-pos', n.anterior, '◀', 'Posição anterior', n.anterior)}${navBtn('data-go-pos', n.proximo, '▶', 'Próxima posição', n.proximo)}</nav>
      <p class="small muted">Da altura mais alta para a mais baixa. Toque para abrir o endereço.</p><div class="shelf">${rows}</div>`);
    bindWindow(dlg, n.anterior && (() => openPosition(n.anterior)), n.proximo && (() => openPosition(n.proximo)));
    setInput(pos);
  }

  /* ---------------- Produto: todos os endereços onde ele está ---------------- */
  function openProduct(codigo) {
    const an = RF.store.analysis();
    const recs = an.recordsPositive.filter((r) => String(r.codigo) === String(codigo)).sort((a, b) => (a.endereco < b.endereco ? -1 : a.endereco > b.endereco ? 1 : 0));
    if (!recs.length) { RF.ui.toast('Produto sem saldo no último relatório.', 'warn'); return; }
    const dlg = openWindow(`Produto ${codigo}`, `<h3 class="prod-name">${RF.ui.prodName(recs[0], codigo)}</h3>
      <p><strong>${new Set(recs.map((r) => r.endereco)).size}</strong> endereço(s) · <strong>${U.fmtNum(recs.reduce((s, r) => s + Number(r.estoque), 0))}</strong> unidade(s)</p>
      <div class="pcards">${recs.map((r) => `<button type="button" class="pcard tap" data-go-addr="${esc(r.endereco)}"><span class="pc-addr">📍 ${esc(r.endereco)}</span>
        <dl><dt>Estoque</dt><dd><strong>${U.fmtNum(r.estoque)}</strong></dd><dt>Seq.</dt><dd>${r.sequencia ?? '—'}</dd><dt>Lote</dt><dd>${esc(r.lote || '—')}</dd><dt>Validade</dt><dd>${r.validade ? esc(U.fmtDate(r.validade)) : '—'}</dd></dl></button>`).join('')}</div>`);
    bindWindow(dlg);
  }

  /* ---------------- Busca única ---------------- */
  function setInput(v) { const i = document.getElementById('addr-in'); if (i) i.value = v; }

  function initSearch() {
    const form = document.getElementById('addr-go');
    const inp = document.getElementById('addr-in');
    const list = document.getElementById('addr-list');
    const kb = document.getElementById('addr-kb');
    let abc = false;
    try { abc = localStorage.getItem(PAD_KEY) === 'abc'; } catch (_) {}
    const paintKb = () => {
      inp.inputMode = abc ? 'text' : 'decimal';
      kb.textContent = abc ? '123' : 'ABC';
      kb.setAttribute('aria-label', abc ? 'Usar teclado de números' : 'Usar teclado de letras');
    };
    paintKb();
    const hide = () => { list.hidden = true; };
    kb.onclick = () => {
      abc = !abc;
      try { localStorage.setItem(PAD_KEY, abc ? 'abc' : '123'); } catch (_) {}
      inp.blur(); paintKb(); inp.focus(); // reabre o teclado já no outro tipo
    };
    const suggest = () => {
      const raw = inp.value.trim();
      if (raw.length < 2) return hide();
      const an = RF.store.analysis();
      const out = [];
      const hit = RF.lookup.interpret(raw, an);
      if (hit.tipo === 'posicao') out.push(`<button type="button" data-go-pos="${hit.posicao}">🗄 <span>Posição inteira <b>${hit.posicao}</b></span></button>`);
      const digits = raw.replace(/\D/g, '');
      if (/^[\d.,\s-]+$/.test(raw) && digits.length >= 4) {
        for (const a of an.addresses.filter((x) => x.endereco.replace(/\./g, '').startsWith(digits)).slice(0, 7)) {
          out.push(`<button type="button" data-go-addr="${a.endereco}">📍 <span><b>${a.endereco}</b> <small>${a.status === 'vazio' ? (a.fixo ? 'Fixo vazio' : 'vazio') : `${a.produtos.length} produto(s)`}</small></span></button>`);
        }
      }
      for (const p of RF.lookup.products(raw, an, 8)) out.push(`<button type="button" data-go-prod="${esc(p.codigo)}">📦 <span><b>${esc(p.codigo)}</b> ${RF.ui.prodName(p)}</span></button>`);
      list.innerHTML = out.length ? out.join('') : '<p class="muted">Nada encontrado.</p>';
      list.hidden = false;
    };
    inp.addEventListener('input', U.debounce(() => { if (document.activeElement === inp) suggest(); }, 200));
    inp.addEventListener('focus', () => inp.select());
    list.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { hide(); inp.blur(); follow(b); } });
    document.getElementById('app').addEventListener("click", (e) => { if (!e.target.closest('#addr-go')) { const l = document.getElementById('addr-list'); if (l) l.hidden = true; } });
    form.onsubmit = (e) => {
      e.preventDefault();
      const raw = inp.value.trim();
      const hit = RF.lookup.interpret(raw, RF.store.analysis());
      if (hit.tipo === 'nada') { RF.ui.toast(raw ? `Nada encontrado para “${raw}”.` : 'Digite um endereço, código, produto ou lote.', 'warn'); inp.focus(); return; }
      hide(); inp.blur();
      document.body.classList.remove('menu-open');
      if (hit.tipo === 'endereco') openAddress(hit.endereco);
      else if (hit.tipo === 'posicao') openPosition(hit.posicao);
      else if (hit.tipo === 'produto') openProduct(hit.codigo);
      else RF.router.go('produtos', { q: hit.q });
    };
  }

  /* ---------------- Início da tela do coletor ---------------- */
  let bound = false;
  function init(setMenu) {
    initSearch();
    swipe(document.getElementById('sidebar'), () => setMenu(false), () => {});
    // toque fora do menu fecha o menu, sem acionar o que está embaixo
    document.getElementById('content').addEventListener('click', (e) => {
      if (!document.body.classList.contains('menu-open')) return;
      e.preventDefault(); e.stopPropagation(); setMenu(false);
    }, true);
    if (bound) return;
    bound = true;
    g.addEventListener('popstate', onPop);
    // com o teclado aberto, a barra de baixo sai da frente
    const typing = (e) => e.target.matches && e.target.matches('input:not([type=checkbox]):not([type=radio]), textarea');
    document.addEventListener('focusin', (e) => { if (typing(e)) document.body.classList.add('kb-open'); });
    document.addEventListener('focusout', () => document.body.classList.remove('kb-open'));
    g.addEventListener('online', () => { if (RF.layout.isMobile()) RF.layout.syncNow(false); });
  }

  RF.mobile = { init, addrNav, enhanceAddress, openAddress, openPosition, openProduct, closeModals, swipe };
})(window);
