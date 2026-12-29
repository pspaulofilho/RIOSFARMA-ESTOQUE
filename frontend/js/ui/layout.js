/* RIOSFARMA — Tela de login, estrutura (cabeçalho + menu lateral) e navegação.
 * O menu lateral é criado uma única vez: navegar troca apenas o conteúdo, preservando a rolagem do menu. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const { esc } = RF.util;
  const SCROLL_KEY = 'rf_menu_scroll';

  const MENU = [
    { key: 'dashboard', label: 'Dashboard', icon: '📊' },
    { key: 'alertas', label: 'Alertas e sugestões', icon: '🔔' },
    { key: 'produtos', label: 'Produtos', icon: '📦' },
    { key: 'mapa', label: 'Mapa do pulmão', icon: '🗺' },
    { key: 'doca', label: 'Doca', icon: '📥' },
    { key: 'vazios', label: 'Endereços vazios', icon: '⬜' },
    { key: 'fora', label: 'Fora do endereço', icon: '↪' },
    { key: 'sequencia', label: 'Sequência irregular', icon: '⚠' },
    { key: 'lotes', label: 'Lotes em vários endereços', icon: '🧩' },
    { key: 'fixos', label: 'Endereços fixos', icon: '★' },
    { key: 'controlados', label: 'Controlados', icon: '🔒' },
    { key: 'nuvem', label: 'Nuvem (coletor)', icon: '☁' },
    { key: 'conta', label: 'Minha conta', icon: '👤' },
    // Ordem fixa daqui até o fim (pedido do usuário): páginas novas entram acima destas. O Dashboard é sempre o primeiro.
    { key: 'relatorios', label: 'Relatórios', icon: '🖨' },
    { key: 'validades', label: 'Validades', icon: '⏳' },
    { key: 'comparacao', label: 'Comparação de relatórios', icon: '📈' },
    { key: 'importar', label: 'Importar relatórios', icon: '⬆' },
    { key: 'historico', label: 'Histórico de importações', icon: '🕘' },
    { key: 'configuracoes', label: 'Backup, dados e configurações', icon: '⚙' },
  ];

  /* Versão mobile (coletor): somente estas telas, só leitura. */
  const MOBILE_KEYS = ['produtos', 'mapa', 'doca', 'vazios', 'fora', 'sequencia', 'lotes', 'fixos', 'controlados', 'nuvem'];
  /* Barra de baixo, ao alcance do polegar. */
  const MOBILE_TABS = [['mapa', '🗺', 'Mapa'], ['vazios', '⬜', 'Vazios'], ['fixos', '★', 'Fixos']];
  const isMobile = () => !!(RF.auth.isMobile && RF.auth.isMobile());
  const menuItems = () => (isMobile() ? MENU.filter((m) => MOBILE_KEYS.includes(m.key)).map((m) => (m.key === 'nuvem' ? { ...m, label: 'Nuvem' } : m)) : MENU);

  const pages = {};
  let current = null;

  function logoSrc() {
    return RF.LOGO_DATA_URL || 'assets/images/logo.png';
  }

  /* ---------------- Login ---------------- */
  function showLogin(message) {
    document.body.className = 'is-login';
    const app = document.getElementById('app');
    app.innerHTML = `
      <main class="login">
        <section class="login-card" aria-labelledby="login-title">
          <div class="login-brand">
            <img src="${logoSrc()}" alt="Logotipo RIOSFARMA" width="96" height="96">
            <div><h1 id="login-title">RIOSFARMA</h1><p>Gestão de Estoque e Pulmão</p></div>
          </div>
          <form id="login-form" autocomplete="off" novalidate>
            <label for="lg-user">Usuário</label>
            <input id="lg-user" name="rf-user-${Date.now()}" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" value="" required>
            <label for="lg-pass">Senha</label>
            <div class="pass-wrap">
              <input id="lg-pass" name="rf-pass-${Date.now()}" type="password" autocomplete="new-password" value="" required>
              <button type="button" class="btn secondary sm" id="lg-toggle" aria-pressed="false" aria-controls="lg-pass">👁 Mostrar</button>
            </div>
            <div class="login-msg" role="alert">${message ? esc(message) : ''}</div>
            <button type="submit" class="btn primary block">Entrar</button>
          </form>
          <p class="login-note">Acesso local deste navegador. Os dados ficam armazenados somente neste computador e navegador.</p>
        </section>
      </main>`;
    const u = document.getElementById('lg-user');
    const p = document.getElementById('lg-pass');
    // garante campos vazios mesmo se o navegador tentar preencher automaticamente
    u.value = ''; p.value = '';
    u.focus();
    setTimeout(() => { if (document.activeElement !== p) u.focus(); }, 0);
    document.getElementById('lg-toggle').onclick = (e) => {
      const show = p.type === 'password';
      p.type = show ? 'text' : 'password';
      e.currentTarget.textContent = show ? '🙈 Ocultar' : '👁 Mostrar';
      e.currentTarget.setAttribute('aria-pressed', String(show));
      p.focus();
    };
    document.getElementById('login-form').onsubmit = async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector('[type=submit]');
      btn.disabled = true;
      btn.textContent = 'Verificando…';
      try {
        await RF.auth.login(u.value, p.value);
        startShell();
      } catch (err) {
        document.querySelector('.login-msg').textContent = err.message;
        p.value = '';
        btn.disabled = false;
        btn.textContent = 'Entrar';
        u.focus();
      }
    };
  }

  /* ---------------- Estrutura ---------------- */
  function startShell() {
    const mob = isMobile();
    document.body.className = mob ? 'is-app is-mobile' : 'is-app';
    const app = document.getElementById('app');
    const user = RF.auth.current();
    app.innerHTML = `
      <a class="skip" href="#content">Pular para o conteúdo</a>
      <header class="topbar">
        ${mob ? '<button class="btn ghost sm menu-btn" id="btn-menu" aria-controls="sidebar" aria-expanded="false" title="Menu">☰</button>' : ''}
        <div class="brand"><img src="${logoSrc()}" alt="" width="36" height="36"><div><strong>RIOSFARMA</strong><span>${mob ? 'Coletor' : 'Gestão de Estoque e Pulmão'}</span></div></div>
        <div class="top-info" id="top-info"></div>
        ${mob ? '<button class="btn ghost sm" id="btn-sync" title="Buscar dados atualizados da nuvem" aria-label="Atualizar dados">🔄</button>' : ''}
        <div class="qs" role="search"${mob ? ' hidden' : ''}><input id="qs" type="search" autocomplete="off" placeholder="🔎 Buscar código, produto, lote ou endereço (Ctrl+K)" aria-label="Busca rápida: código, produto, lote ou endereço" aria-controls="qs-list"><div class="qs-list" id="qs-list" role="listbox" hidden></div></div>
        <div class="top-actions">
          <button class="btn ghost sm" id="btn-theme" title="Alternar tema"></button>
          ${mob ? '' : `<span class="user-chip" title="Usuário conectado">👤 ${esc(user)}</span>`}
          <button class="btn ghost sm" id="btn-logout">Sair</button>
        </div>
      </header>
      ${mob ? `<form class="addr-go" id="addr-go" role="search" autocomplete="off">
        <label class="sr" for="addr-in">Endereço, código, produto ou lote</label>
        <button class="btn secondary" type="button" id="addr-kb">ABC</button>
        <input id="addr-in" type="text" inputmode="decimal" enterkeyhint="search" maxlength="60" autocapitalize="off" placeholder="📍 Endereço ou produto" spellcheck="false">
        <button class="btn primary" type="submit">Ver</button>
        <div class="addr-list" id="addr-list" hidden></div>
      </form>` : ''}
      <nav class="sidebar" id="sidebar" aria-label="Menu principal">
        <ul>${menuItems().map((m) => `<li><a href="#/${m.key}" data-route="${m.key}"><span class="mi" aria-hidden="true">${m.icon}</span><span>${esc(m.label)}</span><span class="badge" data-badge="${m.key}"></span></a></li>`).join('')}</ul>
      </nav>
      <main id="content" tabindex="-1"></main>
      ${mob ? `<nav class="tabbar" aria-label="Atalhos">${MOBILE_TABS.map(([k, i, l]) => `<a href="#/${k}" data-route="${k}"><span aria-hidden="true">${i}</span>${l}<b class="badge" data-badge="${k}" hidden></b></a>`).join('')}</nav>` : ''}`;
    const sb = document.getElementById('sidebar');
    try { sb.scrollTop = Number(sessionStorage.getItem(SCROLL_KEY)) || 0; } catch (_) {}
    sb.addEventListener('scroll', RF.util.debounce(() => { try { sessionStorage.setItem(SCROLL_KEY, String(sb.scrollTop)); } catch (_) {} }, 100));
    sb.addEventListener('mousedown', (e) => { if (e.target.closest('a')) e.preventDefault(); }); // evita foco que rola o menu
    sb.addEventListener('click', (e) => {
      const a = e.target.closest('a[data-route]');
      if (!a) return;
      e.preventDefault();
      const top = sb.scrollTop;
      go(a.dataset.route);
      sb.scrollTop = top;
    });
    const themeBtn = document.getElementById('btn-theme');
    const paintTheme = () => {
      const t = RF.theme.get();
      themeBtn.textContent = t === 'escuro' ? '☀ Claro vivo' : '🌙 Escuro';
      themeBtn.setAttribute('aria-label', `Tema atual: ${RF.theme.THEMES[t]}. Alternar tema.`);
    };
    themeBtn.onclick = () => { RF.theme.apply(RF.theme.get() === 'escuro' ? 'vivo' : 'escuro'); paintTheme(); const s = document.getElementById('set-theme'); if (s) s.value = RF.theme.get(); };
    paintTheme();
    document.getElementById('btn-logout').onclick = () => { clearInterval(g.__rfPoll); RF.wms.stop(); RF.auth.logout(); location.hash = ''; showLogin(); };
    if (!mob) quickSearch();
    clearInterval(g.__rfPoll);
    if (mob) { syncNow(false); g.__rfPoll = setInterval(() => { if (!document.hidden) syncNow(false); }, 120000); }
    else { receberFeitos(true); g.__rfPoll = setInterval(() => { if (!document.hidden) receberFeitos(false); }, 10000); RF.wms.start(); }
    if (mob) {
      const mb = document.getElementById('btn-menu');
      const setOpen = (o) => { document.body.classList.toggle('menu-open', o); mb.setAttribute('aria-expanded', String(o)); };
      mb.onclick = () => setOpen(!document.body.classList.contains('menu-open'));
      sb.addEventListener('click', (e) => { if (e.target.closest('a[data-route]')) setOpen(false); });
      document.getElementById('btn-sync').onclick = () => syncNow(true);
      RF.mobile.init(setOpen);
    }
    window.onhashchange = () => renderRoute();
    paintTopInfo();
    renderRoute();
  }

  /** Busca rápida no topo: endereço exato abre a janela do endereço; o resto abre Produtos já filtrado. */
  function quickSearch() {
    const inp = document.getElementById('qs');
    const list = document.getElementById('qs-list');
    const U = RF.util;
    let items = [], sel = -1;
    const close = () => { list.hidden = true; sel = -1; };
    const openItem = (it) => {
      close(); inp.blur();
      if (it.addr) RF.ui.map.showAddress(it.addr);
      else go('produtos', { q: it.q });
    };
    const paint = () => {
      list.innerHTML = items.map((it, i) => `<button type="button" role="option" class="qs-item ${i === sel ? 'on' : ''}" data-i="${i}" aria-selected="${i === sel}">${it.html}</button>`).join('');
      list.hidden = !items.length;
    };
    const search = () => {
      const raw = inp.value.trim();
      if (raw.length < 2) { items = []; paint(); return; }
      const an = RF.store.analysis();
      const q = U.fold(raw);
      const out = [];
      const addrQ = raw.replace(/[^0-9]/g, '');
      if (/^[0-9.\s-]+$/.test(raw) && addrQ.length >= 4) {
        for (const a of an.addresses) if (a.endereco.replace(/\./g, '').startsWith(addrQ)) { out.push({ addr: a.endereco, html: `📍 <b>${esc(a.endereco)}</b> <span class="muted">${a.status === 'vazio' ? (a.fixo ? 'Fixo vazio' : 'vazio') : `${a.produtos.length} produto(s)`}</span>` }); if (out.length >= 5) break; }
      }
      const seen = new Set();
      for (const r of an.recordsPositive) {
        const k = String(r.codigo);
        if (seen.has(k)) continue;
        if (U.fold(`${r.codigo} ${r.descricao} ${r.lote}`).includes(q)) { seen.add(k); out.push({ q: String(r.lote || '') && U.fold(String(r.lote)).includes(q) && !U.fold(`${r.codigo} ${r.descricao}`).includes(q) ? String(r.lote) : k, html: `📦 <b>${esc(k)}</b> ${RF.ui.prodName(r)}` }); }
        if (out.length >= 9) break;
      }
      out.push({ q: raw, html: `🔎 Ver todos os resultados para “<b>${esc(raw)}</b>” em Produtos` });
      items = out; sel = -1; paint();
    };
    inp.addEventListener('input', RF.util.debounce(search, 120));
    inp.addEventListener('focus', () => { if (inp.value.trim().length >= 2) search(); });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); paint(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(-1, sel - 1); paint(); }
      else if (e.key === 'Escape') { close(); inp.blur(); }
      else if (e.key === 'Enter') {
        e.preventDefault();
        const raw = inp.value.trim();
        if (!raw) return;
        if (sel >= 0) return openItem(items[sel]);
        const an = RF.store.analysis();
        const m = raw.match(/^(\d{2})[.\s-]?(\d{2})[.\s-]?(\d{2})$/);
        if (m && an.addrIndex.has(`${m[1]}.${m[2]}.${m[3]}`)) return openItem({ addr: `${m[1]}.${m[2]}.${m[3]}` });
        openItem({ q: raw });
      }
    });
    list.addEventListener('mousedown', (e) => { const b = e.target.closest('[data-i]'); if (b) { e.preventDefault(); openItem(items[Number(b.dataset.i)]); } });
    inp.addEventListener('blur', () => setTimeout(close, 150));
    document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); inp.focus(); inp.select(); } });
  }

  /** Coletor: busca dados da nuvem e redesenha a tela se houver novidade. */
  async function syncNow(manual) {
    const b = document.getElementById('btn-sync');
    if (!RF.cloud || !RF.cloud.configured()) { if (manual) go('nuvem'); return; }
    if (b) { b.disabled = true; b.textContent = '⏳'; }
    try {
      await RF.cloud.syncFeitos().catch(() => {}); // antes de trocar os dados, envia o que foi marcado aqui
      const r = await RF.cloud.pull(!!manual);
      if (r.atualizado) await RF.cloud.syncFeitos().catch(() => {});
      if (r.atualizado && !document.querySelector('.modal-back')) renderRoute();
      if (manual) RF.ui.toast(r.atualizado ? 'Dados atualizados.' : r.vazio ? 'Ainda não há dados na nuvem.' : 'Os dados já estão atualizados.');
    } catch (e) {
      if (manual) RF.ui.toast('Sem conexão com a nuvem: ' + e.message + '. Mostrando os últimos dados salvos neste aparelho.', 'error');
    } finally {
      if (b) { b.disabled = false; b.textContent = '🔄'; }
    }
  }

  /** Computador: recebe o que o coletor marcou como feito. A cada 10 s lê as marcas recentes; a cada 2 min, todas
   *  (inclui o que foi marcado sem internet e enviado depois). As telas abertas escutam 'rf-feitos' e se atualizam. */
  let ultimaCompleta = 0, recebendo = false;
  async function receberFeitos(inicio) {
    if (recebendo || isMobile() || !RF.auth.current() || !RF.cloud || !RF.cloud.configured()) return;
    const completa = inicio || Date.now() - ultimaCompleta > 120000;
    if (!completa && RF.cloud.feitosInfo.erro) return; // com falha, tenta só a cada 2 min
    if (completa) ultimaCompleta = Date.now();
    recebendo = true;
    try {
      const antes = RF.store.feitos();
      const r = await RF.cloud.syncFeitos(!completa);
      if (r.mudou) {
        const novas = Object.entries(RF.store.feitos()).filter(([k, v]) => v.feito && !(antes[k] && antes[k].feito)).map(([k]) => k.split('|').pop());
        if (novas.length && !inicio) RF.ui.toast(`Feito no coletor: ${novas.slice(0, 3).join(', ')}${novas.length > 3 ? ` e mais ${novas.length - 3}` : ''}`);
      }
    } catch (_) { /* o aviso fica em Alertas e sugestões */ } finally { recebendo = false; }
    document.dispatchEvent(new CustomEvent('rf-feitos'));
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) receberFeitos(false); });

  /** Dados novos do WMS: redesenha a tela aberta mantendo a posição, mas só quando você não está digitando,
   *  com uma janela aberta, imprimindo ou na página de importação. Senão, espera e tenta de novo. */
  let redesenhoPendente = false;
  function redesenharSeLivre() {
    if (isMobile() || !RF.auth.current()) return;
    const content = document.getElementById('content');
    const ae = document.activeElement;
    const ocupado = !content || document.querySelector('.modal-back') || document.body.classList.contains('printing')
      || (ae && content.contains(ae) && /^(INPUT|SELECT|TEXTAREA)$/.test(ae.tagName))
      || (current && current.key === 'importar') || String(window.getSelection ? window.getSelection() : '').length > 0;
    if (ocupado) { redesenhoPendente = true; return; }
    redesenhoPendente = false;
    const topo = content.scrollTop;
    RF.router.auto = true;
    try { renderRoute(); } finally { RF.router.auto = false; }
    content.scrollTop = topo;
  }
  document.addEventListener('rf-dados', redesenharSeLivre);
  setInterval(() => { if (redesenhoPendente) redesenharSeLivre(); }, 3000);

  /** Chama `fn` quando chegam marcas do coletor, enquanto `node` estiver na tela. */
  function aoReceberFeitos(node, fn) {
    const h = () => { if (document.body.contains(node)) fn(); else document.removeEventListener('rf-feitos', h); };
    document.addEventListener('rf-feitos', h);
  }

  function paintTopInfo() {
    const el = document.getElementById('top-info');
    if (!el) return;
    const li = RF.store.state.lastImport;
    if (isMobile()) {
      const ci = RF.cloud ? RF.cloud.info() : {};
      el.innerHTML = li ? `<span title="Relatório dos dados exibidos">📄 <strong>${esc(RF.util.fmtDateTime(li.data))}</strong>${ci.estado === 'erro' ? ' · <span class="warn-text">offline</span>' : ''}</span>` : '<span class="warn-text">Sem dados — toque em Atualizar</span>';
    } else el.innerHTML = li
      ? `<span title="Último relatório aplicado">📄 Último relatório: <strong>${esc(RF.util.fmtDateTime(li.data))}</strong> · ${esc(li.arquivo || '')}</span>`
      : '<span class="warn-text">⚠ Nenhum relatório de estoque aplicado</span>';
    if (!isMobile() && RF.cloud && RF.cloud.configured()) {
      const ci = RF.cloud.info();
      el.insertAdjacentHTML('beforeend', ` <a class="cloud-chip ${ci.estado === 'erro' ? 'err' : ''}" href="#/nuvem" title="${esc(ci.estado === 'erro' ? 'Falha ao enviar para a nuvem: ' + ci.msg : 'Dados enviados para a nuvem (coletor)')}">☁ ${ci.estado === 'enviando' ? 'enviando…' : ci.estado === 'erro' ? 'falha no envio' : ci.ultimoEnvio ? 'enviado ' + esc(RF.util.fmtDateTime(ci.ultimoEnvio).split(/[ ,]+/).pop()) : 'conectado'}</a>`);
    }
    if (!isMobile() && RF.wms && RF.wms.config().ativo) {
      const w = RF.wms.status;
      const hora = (x) => (x ? RF.util.fmtDateTime(x).split(/[ ,]+/).pop() : '');
      const falha = w.estado === 'erro' || w.estado === 'permissao', arq = RF.wms.config().fonte === 'arquivo';
      el.insertAdjacentHTML('beforeend', ` <a class="cloud-chip ${falha ? 'err' : ''}" href="#/importar" ${w.estado === 'permissao' ? 'data-wms-permitir' : ''} title="${esc(falha ? 'Atualização do WMS: ' + w.msg : 'Atualização automática do WMS' + (w.ultimaMudanca ? '. Última mudança nos dados: ' + RF.util.fmtDateTime(w.ultimaMudanca) : ''))}">⟳ WMS ${w.estado === 'permissao' ? 'clique para permitir' : w.estado === 'erro' ? (arq ? 'verificar arquivo' : 'sem conexão') : arq && w.salvoEm ? 'arquivo de ' + hora(w.salvoEm) : w.ultimaLeitura ? hora(w.ultimaLeitura) : 'conectando…'}</a>`);
      const perm = el.querySelector('[data-wms-permitir]');
      if (perm) perm.onclick = (e) => { e.preventDefault(); RF.wms.atualizar({ gesto: true }).catch((err) => RF.ui.toast(err.message, 'error')); };
    }
    const an = RF.store.analysis();
    const nPend = an.hasImport ? RF.store.pendingSuggestions(an).length : 0;
    const badges = {
      doca: new Set(((RF.store.state.doca || {}).stock || []).map((r) => r.endereco)).size,
      alertas: nPend + an.flowTrocados.length, fora: an.outOfPlace.length + an.flowTrocados.length, sequencia: an.seqIrregular.length,
      lotes: an.multiLots.length, validades: an.validity.length, controlados: an.controlledOutside.length,
      fixos: an.fixedWrong.length + an.fixedEmpty.length,
    };
    for (const b of document.querySelectorAll('[data-badge]')) {
      const n = badges[b.dataset.badge];
      b.textContent = n ? (n > 999 ? '999+' : String(n)) : '';
      b.hidden = !n;
    }
  }

  /* ---------------- Rotas ---------------- */
  function parseHash() {
    const h = location.hash.replace(/^#\/?/, '');
    const [path, qs] = h.split('?');
    const params = {};
    if (qs) for (const part of qs.split('&')) { const [k, v] = part.split('='); if (k) params[decodeURIComponent(k)] = decodeURIComponent(v || ''); }
    if (isMobile()) return { key: pages[path] && MOBILE_KEYS.includes(path) ? path : 'mapa', params };
    return { key: pages[path] ? path : 'dashboard', params };
  }

  function go(key, params) {
    const qs = params ? Object.entries(params).filter(([, v]) => v != null && v !== '').map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&') : '';
    const target = `#/${key}${qs ? '?' + qs : ''}`;
    // fecha janelas abertas antes de navegar
    document.querySelectorAll('.modal-back').forEach((m) => m.remove());
    if (location.hash === target) renderRoute();
    else location.hash = target;
  }

  function renderRoute() {
    if (!RF.auth.current()) return showLogin();
    const { key, params } = parseHash();
    current = { key, params };
    const sb = document.getElementById('sidebar');
    const top = sb ? sb.scrollTop : 0;
    for (const a of document.querySelectorAll('#sidebar a, .tabbar a')) {
      const on = a.dataset.route === key;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    }
    if (sb) sb.scrollTop = top;
    const content = document.getElementById('content');
    const page = pages[key];
    document.title = `${page.title} — RIOSFARMA`;
    content.innerHTML = '';
    if (!content.__printBound) {
      content.__printBound = true;
      content.addEventListener('click', (e) => {
        if (e.target.closest('[data-print-page]')) {
          const h = content.querySelector('.page-head h1');
          RF.ui.printPage(content, h ? h.textContent : document.title);
        }
      });
    }
    try {
      page.render(content, params);
    } catch (e) {
      console.error(e);
      content.innerHTML = `<div class="alert error">Erro ao abrir a página: ${esc(e.message)}</div>`;
    }
    paintTopInfo();
    window.scrollTo(0, 0);
    content.scrollTop = 0;
  }

  function register(key, def) { pages[key] = def; }

  /** Cabeçalho padrão de página. */
  function heading(title, desc, actionsHtml) {
    const printBtn = isMobile() ? '' : `<button class="btn secondary sm" data-print-page title="Imprimir ou salvar em PDF os dados desta página">🖨 Imprimir página</button>`;
    return `<div class="page-head"><div><h1>${esc(title)}</h1>${desc ? `<p class="lead">${desc}</p>` : ''}</div><div class="page-actions">${actionsHtml || ''}${printBtn}</div></div>`;
  }

  function noImportNotice() {
    if (isMobile()) return RF.store.state.lastImport ? '' : '<div class="alert info">ℹ Ainda não há dados neste coletor. Toque em <strong>🔄 Atualizar</strong> (com internet) para buscar os dados da nuvem. Se ainda não conectou, abra <a href="#/nuvem">Nuvem</a>.</div>';
    return RF.store.state.lastImport ? '' : `<div class="alert info">ℹ Nenhum relatório de estoque foi aplicado ainda. As ocupações e os vazios só são conhecidos depois da primeira importação. <a href="#/importar">Importar relatório</a></div>`;
  }

  RF.router = { register, go, refresh: renderRoute, get current() { return current; }, MENU };
  RF.layout = { aoReceberFeitos, showLogin, startShell, heading, paintTopInfo, noImportNotice, logoSrc, isMobile, syncNow, MOBILE_KEYS };
})(window);
