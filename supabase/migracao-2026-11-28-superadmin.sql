-- Lote da Sorte: superadmin (vê e edita todas as rifas como dono).
-- Rodar no SQL Editor DEPOIS da migração 2026-11-28-multi-rifas. Pode rodar de novo sem problema.
-- ANTES: troque COLOQUE_SEU_EMAIL (logo abaixo do begin) pelo e-mail da sua conta mantendo as aspas.
--
-- Para TIRAR o superadmin depois:
--   delete from public.superadmins
--    where user_id = (select id from auth.users where lower(email) = lower('seu@email'));

begin;

select set_config('lote.superadmin_email', 'COLOQUE_SEU_EMAIL', true); -- <<< SEU E-MAIL AQUI

create table if not exists public.superadmins (
  user_id uuid primary key references auth.users on delete cascade,
  criado_em timestamptz not null default now()
);
alter table public.superadmins enable row level security; -- sem policy: só funções
revoke all on public.superadmins from public, anon, authenticated;

create or replace function public.eh_superadmin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.superadmins where user_id = auth.uid());
$$;

-- Superadmin conta como membro e dono de toda rifa: RLS, storage e exigir_* herdam isso.
create or replace function public.eh_membro(p_rifa uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.eh_superadmin()
      or exists (select 1 from public.rifa_membros
                  where rifa_id = p_rifa and user_id = auth.uid());
$$;

create or replace function public.eh_dono(p_rifa uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.eh_superadmin()
      or exists (select 1 from public.rifa_membros
                  where rifa_id = p_rifa and user_id = auth.uid() and papel = 'dono');
$$;

create or replace function public.minhas_rifas()
returns table (id uuid, codigo text, nome text, total int, papel text, vendidos int, encerrada boolean)
language sql stable security definer set search_path = public as $$
  -- superadmin vê todas; papel: 'dono' real > 'superadmin' > papel real
  select r.id, r.codigo, r.nome, r.total_numeros,
         case when m.papel = 'dono' then 'dono'
              when public.eh_superadmin() then 'superadmin'
              else m.papel end,
         (select count(*)::int from public.vendas v where v.rifa_id = r.id),
         r.encerrada_em is not null
    from public.rifas r
    left join public.rifa_membros m on m.rifa_id = r.id and m.user_id = auth.uid()
   where m.user_id is not null or public.eh_superadmin()
   order by r.criada_em desc;
$$;

revoke all on function public.eh_superadmin() from public, anon, authenticated;

do $$
declare
  v_email text := current_setting('lote.superadmin_email');
  v_user uuid;
begin
  if v_email = 'COLOQUE_' || 'SEU_EMAIL' then
    raise exception 'Troque COLOQUE_SEU_EMAIL pelo seu e-mail no começo do arquivo.';
  end if;
  select id into v_user from auth.users where lower(email) = lower(btrim(v_email));
  if v_user is null then
    raise exception 'Nenhuma conta com o e-mail %. Confira em Authentication > Users.', v_email;
  end if;
  insert into public.superadmins (user_id) values (v_user) on conflict (user_id) do nothing;
end
$$;

commit;
