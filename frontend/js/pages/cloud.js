/* RIOSFARMA — Nuvem (Supabase): conexão deste aparelho, envio (computador) e leitura (coletor). */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const { esc } = U;


  RF.router.register('nuvem', {
    title: 'Nuvem',
    render(el) {
      const mob = RF.layout.isMobile();
      const paint = () => {
        const ci = RF.cloud.info();
        const estado = { desligado: 'Não conectado', conectado: 'Conectado', ok: 'Conectado', enviando: 'Enviando…', lendo: 'Lendo…', erro: 'Erro' }[ci.estado] || ci.estado;
        el.innerHTML = `
          ${RF.layout.heading('Nuvem', mob
            ? 'Este coletor lê da nuvem os dados enviados pelo computador e guarda uma cópia para funcionar sem internet. Aqui nada é alterado.'
            : 'Envia uma cópia dos dados para a nuvem (Supabase) a cada alteração, para o coletor ver o mesmo que o computador. Vai: estoque atual, cadastro fixo, controlados, última importação e sugestões ignoradas. Não vai: contas, senhas do sistema e histórico.')}
          <section class="panel">
            <h2>Situação neste aparelho</h2>
            ${ci.configurado ? `<dl class="facts">
              <dt>Situação</dt><dd>${ci.estado === 'erro' ? `<span class="warn-text">⚠ ${esc(ci.msg)}</span>` : esc(estado)}${ci.msg && ci.estado !== 'erro' ? ` · ${esc(ci.msg)}` : ''}</dd>
              <dt>Usuário da nuvem</dt><dd>${esc(ci.email || '—')}</dd>
              ${mob ? `<dt>Dados da nuvem de</dt><dd>${ci.dadosDe ? esc(U.fmtDateTime(ci.dadosDe)) : '—'}</dd>` : `<dt>Último envio</dt><dd>${ci.ultimoEnvio ? esc(U.fmtDateTime(ci.ultimoEnvio)) : 'ainda não enviado'}</dd>`}
            </dl>
            <div class="row-btns">${mob ? '<button class="btn primary" id="cl-pull">🔄 Atualizar agora</button>' : '<button class="btn primary" id="cl-push">☁ Enviar agora</button>'}
              <button class="btn secondary" id="cl-off">Desconectar este aparelho</button></div>`
            : `<p>Este aparelho ainda não está conectado à nuvem.</p>
            <form id="cl-form" class="form-grid" autocomplete="off">
              <label>Endereço do projeto<input name="url" type="url" inputmode="url" placeholder="https://xxxx.supabase.co" required autocomplete="off" spellcheck="false"></label>
              <label>Chave pública<input name="key" type="password" required autocomplete="off" spellcheck="false"></label>
              <label>E-mail (${mob ? 'coletor' : 'computador'})<input name="email" type="email" required autocomplete="off"></label>
              <label>Senha (${mob ? 'coletor' : 'computador'})<input name="password" type="password" required autocomplete="new-password"></label>
              <div><button class="btn primary" type="submit">Conectar</button></div>
              <div class="cl-msg" role="alert"></div>
            </form>`}
          </section>`;
        const $ = (s) => el.querySelector(s);
        if ($('#cl-off')) $('#cl-off').onclick = async () => { if (await RF.ui.confirm('Desconectar da nuvem', 'Desconectar este aparelho da nuvem? Os dados já salvos neste aparelho continuam aqui.', 'Desconectar')) { RF.cloud.disconnect(); paint(); RF.layout.paintTopInfo(); } };
        if ($('#cl-push')) $('#cl-push').onclick = async (e) => { e.target.disabled = true; try { await RF.cloud.push(); RF.ui.toast('Dados enviados para a nuvem.'); } catch (err) { RF.ui.toast('Falha ao enviar: ' + err.message, 'error'); } paint(); };
        if ($('#cl-pull')) $('#cl-pull').onclick = async () => { await RF.layout.syncNow(true); paint(); };
        const f = $('#cl-form');
        if (f) f.onsubmit = async (e) => {
          e.preventDefault();
          const fd = Object.fromEntries(new FormData(f));
          const btn = f.querySelector('[type=submit]');
          btn.disabled = true; btn.textContent = 'Conectando…';
          try {
            await RF.cloud.connect(fd);
            f.reset();
            if (mob) await RF.layout.syncNow(true);
            else { try { await RF.cloud.push(); RF.ui.toast('Conectado e dados enviados para a nuvem.'); } catch (err) { RF.ui.toast('Conectado, mas o envio falhou: ' + err.message, 'error'); } }
            paint();
            RF.layout.paintTopInfo();
          } catch (err) {
            f.querySelector('[name=password]').value = '';
            f.querySelector('.cl-msg').textContent = err.message;
            btn.disabled = false; btn.textContent = 'Conectar';
          }
        };
      };
      paint();
    },
  });
})(window);
