# Várias rifas — design

Data: 2026-11-28 · Evolui `2026-11-27-rifa-design.md` (site de uma rifa só, já publicado na Vercel).

## Intenção

O site foi feito para a rifa de Natal da turma de Arq & Urb. A namorada do usuário (presidente
do comitê da sala dela) quer usar o mesmo site em outras rifas da faculdade, e a ideia é que
outros organizadores também possam usar. O site deixa de ser "uma rifa" e vira um lugar onde
cada organizador cria e administra as suas rifas, isoladas umas das outras.

## Quem usa

- **Organizador (tem conta):** cria a conta pelo site, cria rifas, administra as dele. Só o
  comitê/organização tem conta.
- **Dono da rifa:** quem criou. Configura a rifa e adiciona colaboradores.
- **Colaborador:** organizador adicionado pelo dono a uma rifa específica; trabalha só nela.
- **Vendedor (sem conta):** aluno que vende; é só um nome na lista de vendedores daquela rifa
  (como hoje). Recebe e repassa o link público.
- **Comprador / qualquer um com o link:** vê a página pública da rifa.

## Objetivos

1. Cadastro e login de organizadores pelo próprio site (e-mail + senha, **sem confirmação por e-mail** — decisão do usuário: o site não vai escalar por enquanto; desligar "Confirm email" no Supabase).
2. Painel "Minhas rifas": lista as rifas em que a pessoa é dona ou colaboradora; botão "Nova rifa".
3. Criar/editar rifa com:
   - nome (ex.: "Rifa de Natal Arq & Urb");
   - quantidade de números (editável depois — ver regras);
   - **prêmios do sorteio**: lista ordenada (1º sorteado, 2º sorteado, …), texto livre, 1 ou mais;
   - **premiação do ranking de vendedores**: nenhuma, ou uma lista de posições premiadas
     (1º, 2º, 3º… quantas o dono quiser), cada uma com texto livre (ex.: "R$ 50").
4. Cada rifa tem **link público próprio** (para compradores, vendedores, organizadores), com a
   grade, contador, prêmios, ranking em modal, botão Compartilhar e resultados do sorteio.
5. Área de administração por rifa com as abas de hoje (Registrar, Números, Vendas, Ranking,
   Vendedores, Sorteio) + **Configurações** (dono) e **Colaboradores** (dono).
6. Sorteio com **vários prêmios**, sorteados um por vez, em ordem; o mesmo número não ganha
   duas vezes; cada sorteio é definitivo.
7. Isolamento total entre rifas: vendedores, vendas, comprovantes, ranking e sorteios são da rifa.
8. A rifa atual vira "Rifa de Natal Arq & Urb", **zerada** (sem vendas, vendedores nem sorteio),
   320 números, **dona/criadora = conta da namorada**; a conta do Luis entra como colaborador
   (hoje só existem essas 2 contas).
9. O link antigo (`/#/`, a página pública de hoje) redireciona para a página pública da Rifa de
   Natal, para não quebrar links já compartilhados; `/#/comissao` redireciona para a administração
   dela. A entrada de organizadores passa a ser `/#/entrar`.

## Fora do escopo

- Login de vendedores/alunos; venda ou pagamento dentro do app (continua só controle).
- Diretório público de rifas (só acessa quem tem o link).
- Preço do número, financeiro, relatórios.
- Notificações por e-mail além das do próprio login do Supabase.

## Anti-objetivos

- Uma rifa enxergar ou alterar dados de outra (inclusive comprovantes).
- Colaborador de uma rifa conseguir mexer em rifa em que não foi adicionado.
- Página pública expor comprador ou comprovante.
- Perder o visual/telas já aprovados.

## Restrições

- Mesmo stack: Vite + React + TS, Supabase (Postgres, Auth, Storage), Vercel, sem servidor próprio.
- Sem confirmação de e-mail no cadastro (decisão do usuário). Se um dia escalar, ligar a
  confirmação e configurar SMTP próprio (o e-mail padrão do Supabase gratuito tem limite baixo).
- Segurança no banco (RLS por membro da rifa), não só na tela.
- Visual atual (tema azul, layouts aprovados) mantido.

## Abordagens consideradas

1. **Evoluir o site atual para várias rifas** — escolhida pelo usuário. Tabela de rifas, tabela
   de membros, tudo ligado à rifa; RLS por membro; link público por rifa; cadastro pelo site.
2. Uma cópia do site por rifa — descartada: ninguém cria rifa sozinho; cada rifa exigiria novo
   Supabase/Vercel.
3. Refazer com servidor próprio (Next.js) — descartada: joga fora o que está pronto; o Supabase já
   cobre login, permissões e arquivos.

## Decisões do usuário

- Cada rifa é isolada; dono adiciona colaboradores; vendedores separados por rifa.
- Só organizadores têm conta; alunos são vendedores sem conta.
- Qualquer pessoa pode criar conta de organizador (não só a namorada).
- Cada rifa gera link público próprio.
- Configuráveis por rifa: prêmios, quantidade de números (editável), premiação do ranking (nenhuma
  ou top N com prêmio por posição, editável).
- Vários prêmios sorteados por rifa.
- Rifa de Natal mantém o nome "Rifa de Natal Arq & Urb" e começa do zero; dona = namorada,
  Luis colaborador; links antigos redirecionam para ela.
- Sem confirmação de e-mail no cadastro, por enquanto.
- **Empate no ranking com prêmio: fica em aberto.** Por ora o site só mostra o empate (posição
  compartilhada, como hoje) e não decide quem leva o prêmio; o organizador resolve fora do app.

## Decisões do Claude (propostas; podem ser corrigidas)

- **Papéis:** dono = tudo, inclusive configurar, colaboradores e excluir a rifa. Colaborador =
  registrar/desfazer vendas, vendedores, ver comprovantes, compartilhar, sortear. Só o dono edita
  configurações e colaboradores.
- **Convidar colaborador:** o dono digita o e-mail. Se já existe conta, a pessoa vira colaboradora
  na hora. Se não existe, fica um **convite pendente** para esse e-mail, aplicado automaticamente
  quando a pessoa criar a conta com ele. O dono pode remover colaboradores e cancelar convites.
  (O app não envia e-mail de convite; o dono avisa a pessoa e manda o link do site.)
- **Quantidade de números:** aumentar sempre; diminuir só até o maior número já vendido (o banco
  barra).
- **Prêmios e premiação do ranking:** editáveis a qualquer momento, exceto que um prêmio do
  sorteio já sorteado não pode ser apagado nem reordenado.
- **Sorteio:** botão "Sortear próximo prêmio" sorteia o próximo prêmio da ordem entre os números
  vendidos que ainda não ganharam; cada resultado é gravado e definitivo. Depois de sortear o
  primeiro prêmio, a rifa fica **encerrada para vendas** (não aceita novas vendas nem desfazer),
  para ninguém mudar o conjunto sorteável entre prêmios.
- **Link público:** `/#/r/<código>`, onde o código é gerado do nome + sufixo curto aleatório
  (ex.: `natal-arq-urb-7k2`), fixo depois de criado. Entrada de organizadores em `/#/entrar`
  (entrar / criar conta), sem listar rifas; `/#/` redireciona para a Rifa de Natal (ver objetivo 9).
- **Área do organizador:** `/#/painel` (minhas rifas) e `/#/r/<código>/admin` (administração).
- **Comprovantes:** caminho no bucket prefixado pelo id da rifa; políticas do Storage por membro.
- **Validação dos comprovantes** atual (assinatura do arquivo, tipos, 5 MB) mantida.
- **Página pública** mostra: nome, prêmios do sorteio (e ganhadores já sorteados: número e
  vendedor, sem comprador), grade, contador, Compartilhar, "Ver ranking" (pódio com os prêmios
  de cada posição, se houver).
- **Excluir rifa:** só o dono, com confirmação digitando o nome; apaga tudo da rifa, inclusive
  comprovantes.
- **Migração:** script que cria as tabelas novas, zera os dados atuais (inclusive comprovantes no
  bucket) e cria a "Rifa de Natal Arq & Urb" (320 números) com dona = e-mail da namorada e
  colaborador = e-mail do Luis, ambos informados no topo do script. Prêmio do sorteio e
  premiação do ranking da Natal ficam para o dono preencher nas Configurações (o "R$ 50 para o
  1º" de hoje entra como sugestão inicial da premiação do ranking).

## Modelo de dados (rascunho)

- `rifas` (id, codigo único, nome, total_numeros ≥ 1, criada_por, criada_em, encerrada_em null)
- `rifa_membros` (rifa_id, user_id, papel 'dono'|'colaborador', PK (rifa_id,user_id))
- `rifa_convites` (rifa_id, email, criado_por, criado_em, único (rifa_id, lower(email)))
- `premios` (id, rifa_id, ordem, descricao) — prêmios do sorteio
- `premios_ranking` (id, rifa_id, posicao, descricao)
- `vendedores` (id, rifa_id, nome; único (rifa_id, nome))
- `vendas` (id, rifa_id, numero, vendedor_id, comprador, pagamento, comprovante_path,
  registrado_por, registrado_em; único (rifa_id, numero); numero entre 1 e total da rifa)
- `sorteios` (id, rifa_id, premio_id único, venda_id único, sorteado_por, sorteado_em)
- Funções (security definer, com checagem de membro): registrar venda em lote, sortear próximo
  prêmio (escolha aleatória feita no banco), convidar/remover colaborador, criar rifa (cria o
  dono junto), aceitar convites pendentes do usuário logado.
- Leitura pública por função que recebe o código da rifa e devolve só: nome, total, números
  vendidos, ranking (vendedor, quantidade), prêmios, premiação do ranking, ganhadores (número,
  vendedor, prêmio).

## Deixado para quem construir

- Layout das telas novas (painel, criar/editar rifa, colaboradores) seguindo o visual atual.
- Mensagens de erro, validações de formulário, textos de ajuda.
- Ordem das abas na administração.
- Passo a passo no LEIA-ME (migração, SMTP opcional).
