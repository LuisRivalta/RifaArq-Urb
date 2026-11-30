-- Lote da Sorte: nome completo (display_name) na lista de colaboradores e pedidos.
-- Rodar no SQL Editor depois da migração convite-link. Pode rodar de novo sem problema.

begin;

drop function if exists public.membros_rifa(uuid);
create or replace function public.membros_rifa(p_rifa uuid)
returns table (user_id uuid, email text, papel text, pode_aprovar boolean, nome text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.exigir_membro(p_rifa);
  return query
    select m.user_id, u.email::text, m.papel, m.pode_aprovar, u.raw_user_meta_data->>'display_name'
      from public.rifa_membros m join auth.users u on u.id = m.user_id
     where m.rifa_id = p_rifa
     order by (m.papel = 'dono') desc, u.email;
end;
$$;

drop function if exists public.pedidos_rifa(uuid);
create or replace function public.pedidos_rifa(p_rifa uuid)
returns table (user_id uuid, email text, criado_em timestamptz, nome text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.exigir_aprovador(p_rifa);
  return query
    select p.user_id, u.email::text, p.criado_em, u.raw_user_meta_data->>'display_name'
      from public.rifa_pedidos p join auth.users u on u.id = p.user_id
     where p.rifa_id = p_rifa
     order by p.criado_em;
end;
$$;

revoke all on function public.membros_rifa(uuid), public.pedidos_rifa(uuid) from public, anon, authenticated;
grant execute on function public.membros_rifa(uuid), public.pedidos_rifa(uuid) to authenticated;

commit;
