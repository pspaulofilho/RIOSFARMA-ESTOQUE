# Nuvem (Supabase) e versão mobile do coletor — v9.0.0

## Como funciona
- **Computador** (conta normal do sistema): depois de conectado em *☁ Nuvem (coletor)*, envia automaticamente uma cópia dos dados para a nuvem a cada alteração (≈2,5 s depois). Há também o botão **Enviar agora**.
- **Coletor** (usuário `riosfarma`, senha da versão mobile): mostra **somente** Mapa do pulmão, Endereços vazios, Fora do endereço, Sequência irregular, Lotes em vários endereços, Endereços fixos e Controlados, **só para leitura**. Busca os dados ao abrir, a cada 2 minutos e no botão **🔄 Atualizar**. Guarda a última cópia no próprio aparelho, para funcionar sem internet.
- Vai para a nuvem: estoque atual, cadastro fixo, posições, bloqueios, controlados, última importação e sugestões ignoradas.
- **Não vai**: contas, senhas do sistema, histórico de importações e backups.
- A senha da nuvem não é guardada no aparelho (só a sessão). Nenhuma URL ou chave fica no código ou no repositório.

## Configuração (uma vez, feita por você)
1. Crie uma conta e um projeto em supabase.com (plano gratuito).
2. Em **SQL Editor**, rode o comando SQL do fim deste documento, trocando `EMAIL-DO-COMPUTADOR@exemplo.com` pelo e-mail do usuário do computador. Ele cria a tabela `riosfarma_dados` com RLS: todos os usuários logados leem; só o e-mail do computador grava.
3. Em **Authentication → Users → Add user** crie dois usuários (Auto Confirm): um para o computador e um para o coletor.
4. Em **Authentication → Sign In / Providers** desligue *Allow new users to sign up*.
5. Copie o **Project URL** e a chave **anon / publishable** (nunca a *service_role / secret*).
6. No computador: tela *Nuvem* → conectar com o usuário do computador.
7. No coletor: entrar com `riosfarma`, abrir *Nuvem* → conectar com o usuário do coletor.

## Observações
- No plano gratuito o projeto pausa após 7 dias sem uso; reative em “Restore” no painel do Supabase.
- Se o coletor ficar sem internet, ele mostra os últimos dados baixados e indica “offline” no topo.

## Comando SQL (rodar uma vez no SQL Editor do Supabase)
```sql
create table if not exists public.riosfarma_dados (
  id text primary key,
  dados jsonb not null,
  atualizado_em timestamptz not null default now(),
  atualizado_por text
);
alter table public.riosfarma_dados enable row level security;
grant select, insert, update on public.riosfarma_dados to authenticated;

create policy "riosfarma ler" on public.riosfarma_dados
  for select to authenticated using (true);
create policy "riosfarma inserir" on public.riosfarma_dados
  for insert to authenticated
  with check ((auth.jwt() ->> 'email') = 'EMAIL-DO-COMPUTADOR@exemplo.com');
create policy "riosfarma atualizar" on public.riosfarma_dados
  for update to authenticated
  using ((auth.jwt() ->> 'email') = 'EMAIL-DO-COMPUTADOR@exemplo.com')
  with check ((auth.jwt() ->> 'email') = 'EMAIL-DO-COMPUTADOR@exemplo.com');
```

## Comando SQL das movimentações feitas (v9.2.0, rodar uma vez)
Tabela separada em que o coletor grava o "Feito". O coletor continua sem permissão para gravar em `riosfarma_dados`.
Troque os dois e-mails de exemplo pelos dos usuários do computador e do coletor.
```sql
create table if not exists public.riosfarma_feitos (
  ref text not null,
  chave text not null,
  feito boolean not null default true,
  em timestamptz not null default now(),
  por text,
  primary key (ref, chave)
);
alter table public.riosfarma_feitos enable row level security;
grant select, insert, update on public.riosfarma_feitos to authenticated;

create policy "riosfarma feitos ler" on public.riosfarma_feitos
  for select to authenticated using (true);
create policy "riosfarma feitos inserir" on public.riosfarma_feitos
  for insert to authenticated
  with check ((auth.jwt() ->> 'email') in ('EMAIL-DO-COMPUTADOR@exemplo.com', 'EMAIL-DO-COLETOR@exemplo.com'));
create policy "riosfarma feitos atualizar" on public.riosfarma_feitos
  for update to authenticated
  using ((auth.jwt() ->> 'email') in ('EMAIL-DO-COMPUTADOR@exemplo.com', 'EMAIL-DO-COLETOR@exemplo.com'))
  with check ((auth.jwt() ->> 'email') in ('EMAIL-DO-COMPUTADOR@exemplo.com', 'EMAIL-DO-COLETOR@exemplo.com'));
```
Sem essa tabela, o botão "Feito" funciona, mas a marca fica só no coletor, com aviso na tela.
