-- Migração 2026-11-28: a rifa passa de 270 para 320 números (1 a 320).
-- Idempotente: pode rodar mais de uma vez no SQL Editor do Supabase.
-- registrar_venda não valida a faixa; quem barra é o CHECK abaixo.
alter table public.vendas drop constraint if exists vendas_numero_check;
alter table public.vendas add constraint vendas_numero_check check (numero between 1 and 320);
