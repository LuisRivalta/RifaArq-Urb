-- Lote da Sorte: schema. Rodar uma vez, em projeto novo, no SQL Editor do Supabase (Postgres 15+).

create table public.vendedores (
  id bigint generated always as identity primary key,
  nome text not null unique check (btrim(nome) <> ''),
  criado_em timestamptz default now()
);

create table public.vendas (
  id bigint generated always as identity primary key,
  numero int not null unique check (numero between 1 and 320),
  vendedor_id bigint not null references public.vendedores on delete restrict,
  comprador text not null check (btrim(comprador) <> ''),
  pagamento text not null check (pagamento in ('pix', 'dinheiro')),
  comprovante_path text,
  registrado_por uuid not null default auth.uid() references auth.users,
  registrado_em timestamptz not null default now(),
  check ((pagamento = 'pix') = (comprovante_path is not null))
);

-- "unico" unique + check(unico): no maximo uma linha (um premio so).
create table public.sorteios (
  id bigint generated always as identity primary key,
  venda_id bigint not null references public.vendas on delete restrict,
  sorteado_por uuid not null default auth.uid(),
  sorteado_em timestamptz default now(),
  unico boolean not null default true unique check (unico)
);

-- Grants: o Supabase concede tudo a anon por padrao; remover.
revoke all on public.vendedores, public.vendas, public.sorteios from anon;
grant select, insert, update, delete on public.vendedores, public.vendas, public.sorteios to authenticated;
grant usage on all sequences in schema public to authenticated;

alter table public.vendedores enable row level security;
alter table public.vendas enable row level security;
alter table public.sorteios enable row level security;

create policy vendedores_auth on public.vendedores for all to authenticated using (true) with check (true);
create policy vendas_auth on public.vendas for all to authenticated using (true) with check (true);
create policy sorteios_auth on public.sorteios for all to authenticated using (true) with check (true);

-- Venda em lote, tudo ou nada.
create or replace function public.registrar_venda(
  p_numeros int[],
  p_vendedor_id bigint,
  p_comprador text,
  p_pagamento text,
  p_comprovante_path text
) returns void
language plpgsql
security invoker
as $$
declare
  v_ja int[];
begin
  if p_numeros is null or cardinality(p_numeros) = 0 then
    raise exception 'Informe ao menos um número.';
  end if;
  if (select count(distinct n) from unnest(p_numeros) as n) <> cardinality(p_numeros) then
    raise exception 'Há números repetidos na lista.';
  end if;

  select array_agg(numero order by numero) into v_ja
    from public.vendas where numero = any(p_numeros);
  if v_ja is not null then
    raise exception 'Número(s) já vendido(s): %', array_to_string(v_ja, ', ');
  end if;

  begin
    insert into public.vendas (numero, vendedor_id, comprador, pagamento, comprovante_path)
      select n, p_vendedor_id, p_comprador, p_pagamento, p_comprovante_path
      from unnest(p_numeros) as n;
  exception when unique_violation then
    raise exception 'Número(s) já vendido(s) agora há pouco por outra pessoa; atualize e tente de novo.';
  end;
end;
$$;

revoke all on function public.registrar_venda(int[], bigint, text, text, text) from public, anon;
grant execute on function public.registrar_venda(int[], bigint, text, text, text) to authenticated;

-- Views publicas (dono postgres, sem comprador nem comprovante).
create or replace view public.numeros_vendidos with (security_invoker = false) as
  select numero from public.vendas;

create or replace view public.ranking with (security_invoker = false) as
  select ve.nome as vendedor, count(v.id)::int as quantidade
  from public.vendedores ve
  left join public.vendas v on v.vendedor_id = ve.id
  group by ve.id, ve.nome
  order by quantidade desc, ve.nome;

create or replace view public.resultado with (security_invoker = false) as
  select v.numero, ve.nome as vendedor, s.sorteado_em
  from public.sorteios s
  join public.vendas v on v.id = s.venda_id
  join public.vendedores ve on ve.id = v.vendedor_id;

revoke all on public.numeros_vendidos, public.ranking, public.resultado from anon, authenticated, public;
grant select on public.numeros_vendidos, public.ranking, public.resultado to anon, authenticated;

-- Storage: bucket privado para comprovantes.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('comprovantes', 'comprovantes', false, 5242880,
          array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'])
  on conflict (id) do update
    set allowed_mime_types = excluded.allowed_mime_types, file_size_limit = excluded.file_size_limit;

-- Upload só com nome <uuid>.<ext conhecida>; sem política de UPDATE (arquivos imutáveis).
create policy comprovantes_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'comprovantes' and name ~ '^[0-9a-f-]{36}\.(jpg|png|webp|heic|pdf)$');
create policy comprovantes_select on storage.objects for select to authenticated
  using (bucket_id = 'comprovantes');
create policy comprovantes_delete on storage.objects for delete to authenticated
  using (bucket_id = 'comprovantes');
