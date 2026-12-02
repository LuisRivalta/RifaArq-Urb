# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Organizadores:** qualquer pessoa que crie conta para fazer a própria rifa, seja qual for o grupo ou o motivo (sala de aula, faculdade, trabalho, beneficente, amigos). Cadastram vendedores, registram vendas, convidam colaboradores e sorteiam.
- **Colaboradores:** pessoas convidadas pelo dono para ajudar a vender e registrar vendas.
- **Compradores e público:** recebem o link da rifa (em geral pelo WhatsApp, no celular) e acompanham números vendidos, ranking de vendedores e ganhadores. Não têm conta.

## Product Purpose

Software de rifas: qualquer usuário cria e administra rifas, registra as vendas com comprovante e faz o sorteio, e cada rifa tem uma página pública para divulgar. Sucesso: o organizador controla vendas e vendedores sem planilha, e o público confia no resultado.

## Positioning

Rifa do começo ao fim num só lugar, aberta a qualquer grupo: vendas por vendedor com ranking e premiação de vendedores, equipe com convite e aprovação, e sorteio feito no próprio site, prêmio a prêmio, com o resultado visível para todos.

## Operating Context

- O link público circula pelo WhatsApp e é aberto quase sempre no celular.
- Os organizadores registram as vendas pelo celular, muitas vezes em sequência e na hora da venda.
- Login por celular e senha (sem SMS); o celular vira um e-mail interno.
- A primeira rifa em uso é a Rifa de Natal (`#/r/natal-arq-urb`).

## Capabilities and Constraints

- Várias rifas por usuário; papéis de dono, colaborador e superadmin.
- Convite por celular ou por link com aprovação; colaborador pode receber permissão de aprovar.
- Vendas com vários números, comprador, Pix (comprovante obrigatório) ou dinheiro; desfazer venda; trocar vendedor; editar nome do vendedor.
- O primeiro sorteio encerra as vendas daquela rifa.
- Stack existente: React + Vite + TypeScript, Supabase (Auth, banco com RLS, Storage), deploy na Vercel.
- **Nome:** Rifa Aí (endereço sem acento: `rifaai`). O domínio interno `@tel.lotedasorte.app` dos logins por celular continua o mesmo, porque trocá-lo quebraria as contas existentes.

## Brand Commitments

- Nome: Rifa Aí.
- Tom em português do Brasil, direto e acolhedor; mensagens neutras quanto a gênero.

## Evidence on Hand

- Rifa real em uso com vendas, vendedores e ranking (Rifa de Natal).
- Não há depoimentos, números de uso, clientes ou imprensa; não inventar.

## Product Principles

1. **Privacidade do comprador:** a página pública mostra números vendidos, ranking e ganhadores, nunca nome de comprador nem comprovante.
2. **Sorteio transparente:** prêmios sorteados um por vez, na ordem, com o ganhador visível na página pública.
3. **Celular primeiro:** toda tela tem de funcionar bem no celular, que é onde o produto é usado.
4. **Serve a qualquer grupo:** nada no produto presume curso, empresa ou causa específica.
