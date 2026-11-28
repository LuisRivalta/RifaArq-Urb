# Sistema de controle da rifa — design

Data: 2026-11-27

## Intenção

A turma está vendendo rifas para ajudar na faculdade. A comissão técnica precisa de um
lugar único para registrar as vendas, guardar os comprovantes, acompanhar o ranking de
vendedores (quem vender mais ganha R$50) e sortear o vencedor. A negociação e o pagamento
acontecem fora do app (WhatsApp, Pix, dinheiro); o app só controla.

## Quem usa

- **Comissão técnica** (poucas pessoas, ex.: Laura): única que registra vendas, anexa
  comprovantes, cadastra vendedores e faz o sorteio. Entra com login.
- **Vendedores** (alunos, ex.: Felipe): não registram nada. Vendem, recebem o
  comprovante e mandam os dados para alguém da comissão. Consultam a página pública.
- **Qualquer pessoa com o link**: vê a página pública.

## Fluxo principal

1. Felipe negocia com a Rebeca os números 2, 5 e 24 pelo WhatsApp; ela paga.
2. Felipe manda para a Laura: números, nome da compradora e o comprovante.
3. Laura entra no app, escolhe o vendedor (Felipe) numa lista, digita a compradora,
   digita os números (vários de uma vez), anexa o comprovante e salva.
4. Se foi dinheiro, Laura marca "pagamento em dinheiro": o campo de anexo fica escuro e
   travado (desabilitado) e o comprovante não é exigido.
5. Os números passam a aparecer como vendidos na página pública e o Felipe sobe no ranking.

## Objetivos

- Grade de números mostrando livre / vendido.
- Registro de venda: vendedor (da lista), comprador, um ou mais números, forma de pagamento,
  comprovante (obrigatório no Pix, bloqueado no dinheiro).
- Ranking de vendedores por quantidade de números vendidos, atualizado conforme as vendas
  entram.
- Sorteio simples entre os números vendidos, com o resultado mostrando número, comprador e
  vendedor.
- Página pública sem login: grade (só livre/vendido) e ranking.

## Fora do escopo (não-objetivos)

- Negociação, cobrança ou pagamento dentro do app.
- Login de vendedores.
- Estado "reservado". Se dois vendedores negociarem o mesmo número, a comissão percebe na
  hora de registrar (o sistema recusa número já vendido) e combina outro número com eles.
- Várias rifas ao mesmo tempo, relatórios, exportações, notificações.

## Anti-objetivos (seria fracasso mesmo funcionando)

- Página pública expondo nome de comprador ou comprovante.
- O mesmo número registrado duas vezes.
- Ranking errado por nomes de vendedor digitados de jeitos diferentes.

## Abordagens consideradas

1. **Site de uma página + Supabase** — escolhida pelo usuário. Supabase dá banco, login da
   comissão e armazenamento dos comprovantes; site hospedado de graça. Faz tudo o que foi
   pedido, sem custo e sem manutenção depois da rifa.
2. Google Planilhas + Formulário + Drive — sem código, mas não trava o anexo no dinheiro, não
   impede número repetido e a "página pública" vazaria compradores. Descartada.
3. App completo (Next.js com servidor) — peso demais para algo de poucas semanas. Descartada.

## Decisões do usuário

- Supabase como banco, login e armazenamento.
- Só a comissão mexe no sistema; vendedor é um campo, não um usuário.
- Checkbox "pagamento em dinheiro" que escurece e bloqueia o anexo.
- Ranking de vendedores (prêmio de R$50 para quem vender mais).
- Página pública só de consulta.
- Sem reserva; conflito resolvido entre as pessoas.
- Sorteio simples, "sem muito segredo".

## Decisões do Claude (propostas, podem ser corrigidas)

- **Stack:** Vite + React + TypeScript, cliente `@supabase/supabase-js`, hospedagem estática
  gratuita (Vercel ou Cloudflare Pages). Duas telas: `/` (pública) e `/comissao` (login).
- **Login da comissão:** Supabase Auth com e-mail e senha; contas criadas à mão no painel do
  Supabase; cadastro aberto desligado.
- **Vendedores em lista cadastrada** pela comissão dentro do app (nome único), para o
  ranking não se dividir.
- **Uma linha por número vendido.** A venda da Rebeca vira três linhas (2, 5, 24) com o
  mesmo vendedor, comprador e comprovante. Restrição `UNIQUE` no número garante que não
  se vende duas vezes; o registro em lote é atômico (ou entram todos os números, ou nenhum,
  e a mensagem diz qual número já estava vendido).
- **Registro automático de quem registrou e quando** (usuário logado + data), para
  conferência.
- **Correção de erro:** a comissão pode desfazer uma venda (o número volta a ficar livre) e
  registrar de novo. Não há tela de edição campo a campo.
- **Comprovante:** imagem ou PDF, guardado num bucket privado do Supabase Storage; só a
  comissão vê (link temporário).
- **Segurança:** RLS em todas as tabelas. Público (anon) só lê, por view ou função, os
  números vendidos e o ranking (nome do vendedor + quantidade). Tabela de vendas, compradores
  e comprovantes só para usuários logados.
- **Sorteio:** botão na área da comissão que escolhe um número vendido ao acaso
  (`crypto.getRandomValues`) e mostra número, comprador e vendedor. O resultado fica gravado
  (número, quem sorteou, quando) e não pode ser refeito.
- **Empate no ranking:** o ranking mostra o empate; a comissão decide fora do app.
- **Atualização:** a página pública recarrega os dados ao abrir e a cada 30 segundos; não é
  preciso tempo real.

## Nome e visual (decisão do Claude; usuário pediu ideias e não escolheu)

- Nome: **Lote da Sorte** — rifa de Arquitetura e Urbanismo.
- Visual **elegante em azul** (escolhido pelo usuário em prévias; substitui o tema "prancha
  de projeto", que ele achou feio). Sem papel quadriculado, sem hachura.
  - Modo escuro: fundo `linear-gradient(150deg,#061230,#071f44 50%,#073848)`; números vendidos
    e destaques com degradê azul → ciano esverdeado (`#1e4fd8 → #38d4c4`); detalhes `#7fe6d6`.
  - Modo claro: fundo `linear-gradient(150deg,#f3f7fd,#e6f5f6)`; vendidos `#0f2f8a → #14b3ad`.
  - Títulos em Playfair Display ("Lote da *Sorte*", com a palavra Sorte em degradê), texto em
    Inter; números livres em quadrado arredondado discreto.
  - Claro/escuro segue o aparelho (`prefers-color-scheme`), sem botão.
  - Referência visual aprovada: `docs/superpowers/specs/2026-11-27-visual-aprovado.html`.
  - Sorteio continua marcando o número sorteado com um círculo. Só CSS, sem bibliotecas.

## Modelo de dados (rascunho)

- `vendedores` (id, nome único, criado_em)
- `vendas` (id, numero único e dentro da faixa da rifa, vendedor_id → vendedores,
  comprador texto, pagamento `pix` | `dinheiro`, comprovante_path nulo no dinheiro e
  obrigatório no pix (CHECK), registrado_por → auth.users, registrado_em)
- `sorteios` (id, venda_id → vendas, sorteado_por, sorteado_em)
- view pública `numeros_vendidos` (numero), `ranking` (vendedor, quantidade) e
  `resultado` (numero sorteado, vendedor; sem comprador)

## Rifa e prêmio (respondido pelo usuário)

- **320 números**, de **1 a 320** (o início em 1 é decisão do Claude; o usuário disse
  "270 rifas"; em 28/11/2026 passou para 320 números). `CHECK (numero BETWEEN 1 AND 320)`; exibidos sem zero à esquerda.
- **Um prêmio só.** Um único sorteio: `sorteios` aceita no máximo uma linha (índice único
  constante). Depois do sorteio o botão trava, e a venda sorteada não pode ser desfeita
  (FK sem cascade; o app avisa).
- O número sorteado e o vendedor aparecem na página pública; o comprador não.
- Supabase: projeto novo, plano gratuito, na conta da comissão.

## Deixado para quem construir

- Layout e visual das telas (grade legível no celular, que é onde a comissão vai usar).
- Mensagens de erro, tamanho máximo do comprovante, formato do campo de números.
- Passo a passo de publicação e de criação das contas da comissão.
