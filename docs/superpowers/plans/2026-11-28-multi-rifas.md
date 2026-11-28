# Várias rifas — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transformar o site de uma rifa em várias rifas isoladas, com contas de organizadores, donos/colaboradores, link público por rifa, prêmios múltiplos e premiação de ranking configurável.

**Architecture:** Tudo ligado a `rifas.id`; RLS por membro (`rifa_membros`); escritas sensíveis por funções `security definer` que checam o papel; leitura pública só por `rifa_publica(codigo)`. Frontend Vite+React com rotas por hash; componentes atuais recebem `rifaId`/`total` em vez de constantes.

**Tech Stack:** Vite, React 19, TypeScript, @supabase/supabase-js v2, Vitest + Testing Library. Supabase (Postgres, Auth, Storage).

**Spec:** `docs/superpowers/specs/2026-11-28-multi-rifas-design.md`

## Global Constraints

- Cada rifa isolada: nenhum dado de uma rifa legível/alterável por quem não é membro dela (RLS no banco).
- Papéis: `dono` (tudo, inclusive Configurações, Colaboradores, excluir) e `colaborador` (vendas, vendedores, comprovantes, compartilhar, sortear).
- Cadastro pelo site com e-mail+senha, **sem confirmação de e-mail**.
- Rotas: `/#/r/<codigo>` pública; `/#/r/<codigo>/admin` administração; `/#/painel` minhas rifas; `/#/entrar` entrar/criar conta; `/#/` e `/#/comissao` redirecionam para a Rifa de Natal (pública e admin).
- Código da rifa: slug do nome + `-` + 3 caracteres aleatórios [a-z0-9]; fixo.
- Quantidade de números ≥ 1; diminuir só até o maior número vendido.
- Sorteio: prêmios em ordem; um por vez; número não ganha duas vezes; definitivo; após o 1º sorteio a rifa fica encerrada para vendas e desfazer.
- Empate no ranking: posição compartilhada (como hoje), sem decidir prêmio.
- Página pública nunca mostra comprador nem comprovante.
- Comprovantes: caminho `<rifa_id>/<uuid>.<ext>`, validação atual (assinatura, tipos, 5 MB) mantida.
- Rifa de Natal: nome "Rifa de Natal Arq & Urb", 320 números, zerada, dona = e-mail da namorada, Luis colaborador (e-mails como variáveis no topo do script), premiação do ranking inicial "1º: R$ 50".
- Visual atual mantido (tema azul, layouts aprovados). Textos em português.
- Sem novas dependências. Commits em português, autor Luis Rivalta (configurado), **sem Co-Authored-By**.
- npm só pelo PowerShell em `C:\lote-sorte` (junção; o `&` do caminho real quebra o npm).

## Review Focus

1. Usuário logado tentando ler/gravar dados de rifa da qual não é membro (via API direta) → bloqueado pelo RLS. Teste SQL na Task 1.
2. Colaborador tentando editar configurações/colaboradores ou excluir a rifa → recusado no banco. Teste SQL na Task 1.
3. Diminuir quantidade abaixo de número vendido / venda com número > total → recusado com mensagem clara. Teste SQL na Task 1.
4. Sortear com mais prêmios que números vendidos, ou duas abas sorteando ao mesmo tempo → nunca repete número nem prêmio; mensagem "Não há mais números para sortear". Teste SQL na Task 1.
5. Link de rifa inexistente → página "Rifa não encontrada", sem erro técnico. Teste na Task 3.

---

### Task 1: Banco multi-rifas (migração + schema + testes SQL)

**Files:**
- Create: `supabase/migracao-2026-11-28-multi-rifas.sql`
- Modify: `supabase/schema.sql` (estado final para instalação nova), `supabase/teste.sql`

**Interfaces (Produces):**
- Tabelas: `rifas(id uuid pk default gen_random_uuid(), codigo text unique not null, nome text not null, total_numeros int not null check (total_numeros >= 1), criada_por uuid not null references auth.users, criada_em timestamptz default now(), encerrada_em timestamptz)`; `rifa_membros(rifa_id uuid references rifas on delete cascade, user_id uuid references auth.users on delete cascade, papel text check (papel in ('dono','colaborador')), primary key (rifa_id,user_id))`; `rifa_convites(rifa_id uuid references rifas on delete cascade, email text not null, criado_por uuid, criado_em timestamptz default now(), unique (rifa_id, lower(email)))` (índice único por expressão); `premios(id bigint identity pk, rifa_id uuid references rifas on delete cascade, ordem int not null, descricao text not null, unique (rifa_id, ordem))`; `premios_ranking(id bigint identity pk, rifa_id uuid references rifas on delete cascade, posicao int not null check (posicao>=1), descricao text not null, unique (rifa_id,posicao))`; `vendedores` + `rifa_id uuid not null references rifas on delete cascade`, unique `(rifa_id, nome)`; `vendas` + `rifa_id`, unique `(rifa_id, numero)`, check `numero >= 1` (limite superior validado em função/trigger contra `rifas.total_numeros`); `sorteios(id, rifa_id, premio_id unique references premios, venda_id unique references vendas on delete restrict, sorteado_por, sorteado_em)`.
- Funções (todas `security definer set search_path = public`, checando `auth.uid()`):
  - `eh_membro(p_rifa uuid) returns boolean`, `eh_dono(p_rifa uuid) returns boolean` (usadas nas policies).
  - `criar_rifa(p_nome text, p_total int) returns text` (codigo) — cria rifa + membro dono.
  - `atualizar_rifa(p_rifa uuid, p_nome text, p_total int) returns void` — só dono; recusa total < max(numero vendido) com `'Já existem números vendidos acima de %'`.
  - `registrar_venda(p_rifa uuid, p_numeros int[], p_vendedor_id bigint, p_comprador text, p_pagamento text, p_comprovante_path text) returns void` — membro; rifa não encerrada; números dentro de 1..total; mensagens atuais mantidas.
  - `desfazer_venda(p_venda bigint) returns text` (comprovante_path a apagar se ninguém mais usa, senão null) — membro; rifa não encerrada.
  - `sortear_proximo(p_rifa uuid) returns json {premio, ordem, numero, vendedor, comprador}` — membro; trava a rifa (`select ... for update` em `rifas`); próximo prêmio sem sorteio; escolhe venda aleatória (`order by random() limit 1`) entre vendas sem sorteio; grava; seta `encerrada_em` se nulo; erros `'Todos os prêmios já foram sorteados'`, `'Não há mais números para sortear'`.
  - `convidar_colaborador(p_rifa uuid, p_email text) returns text` ('adicionado'|'convidado') — só dono; se existe auth.users com o e-mail → membro colaborador; senão insere convite.
  - `remover_colaborador(p_rifa uuid, p_user uuid)`, `cancelar_convite(p_rifa uuid, p_email text)` — só dono; dono não pode se remover.
  - `aceitar_convites() returns int` — converte convites do e-mail do usuário logado em membros e apaga os convites.
  - `excluir_rifa(p_rifa uuid, p_confirmacao text) returns setof text` (paths de comprovantes para o cliente apagar) — só dono; `p_confirmacao` deve ser igual ao nome.
  - `rifa_publica(p_codigo text) returns json` — `grant execute to anon, authenticated`; devolve `{id, codigo, nome, total, encerrada, vendidos:int[], ranking:[{vendedor,quantidade}], premios:[{ordem,descricao,numero?,vendedor?}], premios_ranking:[{posicao,descricao}]}` ou `null`. Ranking só com quantidade > 0.
  - `minhas_rifas() returns table(id uuid, codigo text, nome text, total int, papel text, vendidos int, encerrada boolean)`.
  - `membros_rifa(p_rifa uuid) returns table(user_id uuid, email text, papel text)` — membro; lê `auth.users.email`.
- RLS: todas as tabelas com RLS; select/insert/update/delete diretos só para `eh_membro(rifa_id)` (vendedores, vendas leitura, premios/premios_ranking escrita só `eh_dono`); `rifas` select para membro, update/delete só via funções; anon sem acesso direto a nada. Remover as views públicas antigas (`numeros_vendidos`, `ranking`, `resultado`).
- Storage `comprovantes`: insert/select/delete para authenticated quando `eh_membro((storage.foldername(name))[1]::uuid)` e nome casa `^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|heic|pdf)$`; mantém bucket privado, tipos e 5 MB.
- Migração: `\set`-less — no topo `do $$ declare email_dona text := 'COLOQUE_EMAIL_DA_NAMORADA'; email_luis text := 'COLOQUE_SEU_EMAIL'; ...` falha com mensagem clara se e-mails não encontrados em auth.users; zera vendas/vendedores/sorteios, apaga objetos do bucket via `delete from storage.objects where bucket_id='comprovantes'`; cria Natal (codigo `natal-arq-urb`), membros, `premios_ranking (1,'R$ 50')`. Idempotente onde possível.

- [ ] **Step 1:** Escrever `supabase/teste.sql` (bloco `begin … rollback`, cria 3 usuários fictícios em auth.users, simula com `set local role authenticated` + `request.jwt.claims`) provando: Review Focus 1–4; dono cria rifa e vira dono; convite para e-mail inexistente vira membro após `aceitar_convites()` do novo usuário; `rifa_publica` não tem `comprador`; venda com número > total recusada; registrar em rifa encerrada recusado; `sortear_proximo` 3× com 2 prêmios → 3ª dá `'Todos os prêmios já foram sorteados'`; com 2 prêmios e 1 venda → 2ª dá `'Não há mais números para sortear'`.
- [ ] **Step 2:** Escrever `schema.sql` (instalação nova) e a migração.
- [ ] **Step 3:** Verificação: revisão de SQL por leitura (o usuário roda no Supabase depois). Nenhum `npm` necessário.
- [ ] **Step 4:** Commit `feat: banco com várias rifas, membros e prêmios`.

### Task 2: Rotas, login/cadastro e painel "Minhas rifas"

**Files:** Create `src/lib/rotas.ts` (+ test), `src/pages/Entrar.tsx`, `src/pages/Painel.tsx`, `src/components/NovaRifa.tsx`; Modify `src/App.tsx`, `src/components/Login.tsx` (reaproveitar ou substituir por Entrar).

**Interfaces:**
- Produces: `type Rota = {tipo:'publica';codigo:string} | {tipo:'admin';codigo:string} | {tipo:'painel'} | {tipo:'entrar'} | {tipo:'redirecionar';para:string}`; `lerRota(hash: string): Rota` (`''`/`'#/'` → redirecionar `#/r/natal-arq-urb`; `'#/comissao'` → redirecionar `#/r/natal-arq-urb/admin`; desconhecido → painel). `codigoRifa` não é gerado no front (vem de `criar_rifa`).
- `Entrar`: abas Entrar | Criar conta (`signUp` com e-mail+senha; sem confirmação → já logado); após login chama `rpc('aceitar_convites')` e vai para `#/painel` (ou para `?voltar` se veio de admin).
- `Painel`: lista `rpc('minhas_rifas')` em cartões (nome, papel, vendidos/total, link público copiar, botão "Administrar"); "Nova rifa" abre `NovaRifa` (nome, quantidade) → `rpc('criar_rifa')` → navega para admin. Sair. Sem sessão → `#/entrar`.

- [ ] **Step 1:** Testes: `lerRota` (todos os casos acima); Painel lista rifas (mock); NovaRifa chama `criar_rifa` e navega; Entrar chama `aceitar_convites` após login.
- [ ] **Step 2:** Rodar → FAIL. **Step 3:** Implementar. **Step 4:** `npm test` + `npm run build` PASS.
- [ ] **Step 5:** Commit `feat: rotas, cadastro e painel de rifas`.

### Task 3: Página pública por rifa

**Files:** Modify `src/pages/Publica.tsx` (recebe `codigo`), `src/components/Grade.tsx` (prop `total`), `src/components/Ranking.tsx` (prop `premios?: {posicao,descricao}[]` mostra o prêmio no degrau/linha), `src/components/CompartilharRifa.tsx` + `src/lib/imagemRifa.ts` (recebem `nome`, `total`), `src/lib/numeros.ts` (remover `TOTAL_NUMEROS`; manter `mesmoConjunto`).

**Interfaces:** Consumes `rpc('rifa_publica',{p_codigo})`. `layoutGrade(total, largura)` ganha colunas adaptativas (ex.: `ceil(sqrt(total*0.8))` limitado a 10–20).
- Página: título = nome da rifa; seção "Prêmios" (lista em ordem; ganhador sorteado mostra "Nº N · vendido por X"); grade; contador; Compartilhar; Ver ranking (com prêmios por posição, se houver); link discreto "Área do organizador" → `#/r/<codigo>/admin`. `null` → "Rifa não encontrada" (Review Focus 5). Polling 30 s mantido.

- [ ] Steps TDD: testes de rifa não encontrada, prêmios e ganhadores sem comprador, grade com total 50 e 320, ranking com prêmio por posição, imagem com nome da rifa (layoutGrade para 50/100/320). Commit `feat: página pública por rifa`.

### Task 4: Administração por rifa (abas atuais com rifa_id + sorteio múltiplo)

**Files:** Modify `src/pages/Comissao.tsx` → recebe `codigo`, carrega rifa (`minhas_rifas` filtrando o código ou `rifas` select) e papel; sem acesso → mensagem "Você não tem acesso a esta rifa" + link Painel. Modify `RegistroVenda`, `EscolhaNumeros` (total + vendidos da rifa), `Vendedores`, `Vendas` (desfazer via `rpc('desfazer_venda')` e apaga arquivo retornado), `RankingComissao` (filtra rifa; mostra prêmio por posição), `NumerosComissao`, `Sorteio` (lista de prêmios com status; botão "Sortear próximo prêmio" → `rpc('sortear_proximo')` + animação atual; avisos de rifa encerrada).
- Upload em `${rifaId}/${uuid}.${ext}`. Registrar via `rpc('registrar_venda', {p_rifa: rifaId, ...})`. Rifa encerrada: Registrar e Desfazer desabilitados com aviso.
- Cabeçalho: nome da rifa, "← Minhas rifas", "Ver página pública" (`#/r/<codigo>`), Sair.

- [ ] Steps TDD: testes atualizados com `rifaId`; sem acesso; sorteio sequencial (mock rpc retorna resultados, lista atualiza; erro 'Todos os prêmios…' mostrado); rifa encerrada desabilita registrar. Commit `feat: administração por rifa e sorteio de vários prêmios`.

### Task 5: Configurações e Colaboradores (dono)

**Files:** Create `src/components/ConfiguracoesRifa.tsx`, `src/components/ColaboradoresRifa.tsx`; Modify `Comissao.tsx` (abas visíveis só para dono).
- Configurações: nome, quantidade (`atualizar_rifa`; mostra erro do banco), prêmios do sorteio (lista editável ordenada; adicionar/remover/reordenar; já sorteados travados), premiação do ranking (nenhuma ou lista de posições 1..N com descrição), link público com copiar, "Excluir rifa" (digitar nome → `excluir_rifa` → apaga arquivos retornados no Storage → painel).
- Colaboradores: lista `membros_rifa` + convites pendentes (select `rifa_convites`); adicionar por e-mail (`convidar_colaborador`, mostra "adicionado" ou "convite guardado — peça para a pessoa criar a conta com este e-mail"); remover; cancelar convite.

- [ ] Steps TDD: testes de cada ação com supabase mockado; colaborador não vê as abas. Commit `feat: configurações e colaboradores da rifa`.

### Task 6: Documentação e verificação final

- [ ] `LEIA-ME.md`: rodar a migração (preencher os 2 e-mails no topo), desligar "Confirm email" (Authentication → Sign In / Providers → Email), links novos, como criar rifa e convidar. `npm test` + `npm run build` PASS. Commit `docs: guia de várias rifas`.
