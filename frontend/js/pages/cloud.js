/* RIOSFARMA — Nuvem (Supabase): conexão deste aparelho, envio (computador) e leitura (coletor). */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const { esc } = U;

  const SQL = `-- RIOSFARMA: tabela da nuvem (rode uma vez no SQL Editor do Supabase)
create table if not exists public.riosfarma_dados (
  id text primary key,
  dados jsonb not null,
  atualizado_em timestamptz not null default now(),
  atualizado_por text
);
alter table public.riosfarma_dados enable row level security;

-- Ler: qualquer usuário logado (computador e coletor)
create policy "riosfarma ler" on public.riosfarma_dados
  for select to authenticated using (true);

-- Gravar: somente o usuário do computador (troque o e-mail abaixo)
create policy "riosfarma inserir" on public.riosfarma_dados
  for insert to authenticated
  with check ((auth.jwt() ->> 'email') = 'EMAIL-DO-COMPUTADOR@exemplo.com');
create policy "riosfarma atualizar" on public.riosfarma_dados
  for update to authenticated
  using ((auth.jwt() ->> 'email') = 'EMAIL-DO-COMPUTADOR@exemplo.com')
  with check ((auth.jwt() ->> 'email') = 'EMAIL-DO-COMPUTADOR@exemplo.com');`;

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
              <label>Endereço do projeto (Project URL)<input name="url" type="url" inputmode="url" placeholder="https://xxxx.supabase.co" required autocomplete="off" spellcheck="false"></label>
              <label>Chave pública (anon / publishable key)<input name="key" type="password" required autocomplete="off" spellcheck="false"></label>
              <label>E-mail do usuário da nuvem ${mob ? '(o do coletor)' : '(o do computador)'}<input name="email" type="email" required autocomplete="off"></label>
              <label>Senha do usuário da nuvem<input name="password" type="password" required autocomplete="new-password"></label>
              <div><button class="btn primary" type="submit">Conectar</button></div>
              <div class="cl-msg" role="alert"></div>
            </form>
            <p class="small muted">A senha da nuvem não fica guardada: o aparelho guarda só a sessão. A chave pública não aparece depois de salva.</p>`}
          </section>
          ${mob ? '' : `<details class="panel collapsible"><summary><h2>Como configurar o Supabase (uma vez)</h2></summary>
            <ol class="steps">
              <li>Crie uma conta e um projeto em <strong>supabase.com</strong> (plano gratuito). Você mesmo cria a conta e a senha.</li>
              <li>Em <strong>SQL Editor</strong>, cole e rode o comando abaixo, trocando <code>EMAIL-DO-COMPUTADOR@exemplo.com</code> pelo e-mail que será usado no computador.</li>
              <li>Em <strong>Authentication → Users → Add user</strong>, crie dois usuários com “Auto Confirm”: um para o <strong>computador</strong> (o e-mail do passo 2) e outro para o <strong>coletor</strong>.</li>
              <li>Em <strong>Authentication → Sign In / Providers</strong>, desligue <strong>“Allow new users to sign up”</strong>, para ninguém mais criar acesso.</li>
              <li>Em <strong>Project Settings → API</strong> (ou “Data API” / “API Keys”), copie o <strong>Project URL</strong> e a chave <strong>anon / publishable</strong>. Nunca use a chave <em>service_role / secret</em>.</li>
              <li>Aqui no computador: preencha o formulário acima com o usuário do computador e clique em <strong>Conectar</strong>. Depois, <strong>Enviar agora</strong>.</li>
              <li>No coletor: entre com o usuário <strong>riosfarma</strong> e a senha da versão mobile, abra <strong>Nuvem</strong> e conecte com o usuário do coletor.</li>
            </ol>
            <p class="small warn-text">⚠ Os dados de estoque ficam guardados na sua conta do Supabase. No plano gratuito, o projeto é pausado após 7 dias sem uso; para reativar, entre no painel do Supabase e clique em “Restore”.</p>
            <pre class="sql" id="cl-sql">${esc(SQL)}</pre>
            <button class="btn secondary sm" id="cl-copy">📋 Copiar comando SQL</button>
          </details>`}`;
        const $ = (s) => el.querySelector(s);
        if ($('#cl-copy')) $('#cl-copy').onclick = async () => { try { await navigator.clipboard.writeText(SQL); RF.ui.toast('Comando copiado.'); } catch (_) { RF.ui.toast('Selecione o texto e copie manualmente.', 'error'); } };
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
