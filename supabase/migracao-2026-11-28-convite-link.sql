-- Lote da Sorte: convite por link com aprovação.
-- Rodar no SQL Editor DEPOIS das migrações multi-rifas e superadmin. Pode rodar de novo sem problema.

begin;

alter table public.rifas add column if not exists convite_token text unique;
alter table public.rifa_membros add column if not exists pode_aprovar boolean not null default false;

create table if not exists public.rifa_pedidos (
  rifa_id uuid not null references public.rifas on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (rifa_id, user_id)
);
alter table public.rifa_pedidos enable row level security; -- sem policy: só funções
revoke all on public.rifa_pedidos from public, anon, authenticated;

-- membros_rifa muda o tipo de retorno: precisa recriar.
drop function if exists public.membros_rifa(uuid);

-- >>> CONVITE-LINK (mesmo bloco em schema.sql)
create or replace function public.pode_aprovar(p_rifa uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.eh_dono(p_rifa)
      or exists (select 1 from public.rifa_membros
                  where rifa_id = p_rifa and user_id = auth.uid() and pode_aprovar);
$$;

create or replace function public.exigir_aprovador(p_rifa uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.exigir_membro(p_rifa);
  if not public.pode_aprovar(p_rifa) then
    raise exception 'Você não pode aprovar pedidos nesta rifa.';
  end if;
end;
$$;

create or replace function public.membros_rifa(p_rifa uuid)
returns table (user_id uuid, email text, papel text, pode_aprovar boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.exigir_membro(p_rifa);
  return query
    select m.user_id, u.email::text, m.papel, m.pode_aprovar
      from public.rifa_membros m join auth.users u on u.id = m.user_id
     where m.rifa_id = p_rifa
     order by (m.papel = 'dono') desc, u.email;
end;
$$;

-- gen_random_uuid (pg_catalog, aleatório criptográfico): 32 hex sem depender de pgcrypto.
create or replace function public.gerar_link_convite(p_rifa uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_token text := replace(gen_random_uuid()::text, '-', '');
begin
  perform public.exigir_dono(p_rifa);
  update public.rifas set convite_token = v_token where id = p_rifa;
  return v_token;
end;
$$;

create or replace function public.desativar_link_convite(p_rifa uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_dono(p_rifa);
  update public.rifas set convite_token = null where id = p_rifa;
end;
$$;

-- Público (anon também): nome e código (o código já é público), para mostrar antes do login.
create or replace function public.info_convite(p_token text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('rifa_nome', nome, 'codigo', codigo) from public.rifas
   where convite_token = nullif(btrim(p_token), '');
$$;

create or replace function public.pedir_entrada(p_token text) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_rifa uuid;
begin
  if v_uid is null then raise exception 'Faça login para continuar.'; end if;
  select id into v_rifa from public.rifas where convite_token = nullif(btrim(p_token), '');
  if v_rifa is null then raise exception 'Link de convite inválido ou desativado.'; end if;
  if exists (select 1 from public.rifa_membros where rifa_id = v_rifa and user_id = v_uid) then
    return 'ja_membro';
  end if;
  insert into public.rifa_pedidos (rifa_id, user_id) values (v_rifa, v_uid)
    on conflict (rifa_id, user_id) do nothing;
  return 'pedido';
end;
$$;

create or replace function public.pedidos_rifa(p_rifa uuid)
returns table (user_id uuid, email text, criado_em timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.exigir_aprovador(p_rifa);
  return query
    select p.user_id, u.email::text, p.criado_em
      from public.rifa_pedidos p join auth.users u on u.id = p.user_id
     where p.rifa_id = p_rifa
     order by p.criado_em;
end;
$$;

create or replace function public.aprovar_pedido(p_rifa uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_aprovador(p_rifa);
  delete from public.rifa_pedidos where rifa_id = p_rifa and user_id = p_user;
  if not found then raise exception 'Pedido não encontrado.'; end if;
  insert into public.rifa_membros (rifa_id, user_id, papel)
    values (p_rifa, p_user, 'colaborador') on conflict (rifa_id, user_id) do nothing;
end;
$$;

create or replace function public.recusar_pedido(p_rifa uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_aprovador(p_rifa);
  delete from public.rifa_pedidos where rifa_id = p_rifa and user_id = p_user;
end;
$$;

create or replace function public.definir_pode_aprovar(p_rifa uuid, p_user uuid, p_valor boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_dono(p_rifa);
  update public.rifa_membros set pode_aprovar = coalesce(p_valor, false)
   where rifa_id = p_rifa and user_id = p_user and papel = 'colaborador';
  if not found then raise exception 'Só colaboradores recebem essa permissão.'; end if;
end;
$$;

revoke all on function
  public.pode_aprovar(uuid), public.exigir_aprovador(uuid), public.membros_rifa(uuid),
  public.gerar_link_convite(uuid), public.desativar_link_convite(uuid), public.info_convite(text),
  public.pedir_entrada(text), public.pedidos_rifa(uuid), public.aprovar_pedido(uuid, uuid),
  public.recusar_pedido(uuid, uuid), public.definir_pode_aprovar(uuid, uuid, boolean)
  from public, anon, authenticated;
grant execute on function
  public.pode_aprovar(uuid), public.membros_rifa(uuid),
  public.gerar_link_convite(uuid), public.desativar_link_convite(uuid), public.info_convite(text),
  public.pedir_entrada(text), public.pedidos_rifa(uuid), public.aprovar_pedido(uuid, uuid),
  public.recusar_pedido(uuid, uuid), public.definir_pode_aprovar(uuid, uuid, boolean)
  to authenticated;
grant execute on function public.info_convite(text) to anon;
-- <<< CONVITE-LINK

commit;
