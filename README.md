# Rifa Aí

Plataforma de rifas: qualquer pessoa cria e administra as próprias rifas, registra as vendas com comprovante e faz o sorteio no próprio site, com o resultado visível para todos.

**Site:** https://rifa-arq-urb.vercel.app

## O que faz

- Várias rifas por usuário, cada uma com link público para divulgar (pensado para o celular e o WhatsApp)
- Equipe: o dono convida colaboradores por celular ou por link, com aprovação
- Vendas com vários números por comprador, Pix com comprovante obrigatório ou dinheiro
- Ranking e premiação de vendedores
- Sorteio prêmio a prêmio, feito no site e acompanhado pelo público
- Papéis de dono, colaborador e superadmin, com as regras de acesso no banco (RLS do Supabase)

## Stack

- React 19 + TypeScript + Vite
- Supabase: PostgreSQL, autenticação, Storage (comprovantes) e políticas RLS
- Vitest + Testing Library, oxlint

## Estrutura

```
src/pages        telas (painel, página pública, administração da rifa)
src/components   componentes de interface
src/lib          acesso ao Supabase e regras de negócio
supabase/        schema.sql e migrações em ordem de data
```

## Rodar localmente

Copie `.env.example` para `.env` e preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.

```bash
npm install
npm run dev    # servidor de desenvolvimento
npm test       # testes
```

O guia de uso para organizadores e a migração do banco estão no [LEIA-ME.md](LEIA-ME.md).
