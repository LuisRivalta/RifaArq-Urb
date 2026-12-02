-- Lote da Sorte: resetar o sorteio de uma rifa (só o dono ou superadmin).
-- Rodar no SQL Editor. Pode rodar de novo sem problema.

begin;

create or replace function public.resetar_sorteio(p_rifa uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_dono(p_rifa);
  perform 1 from public.rifas where id = p_rifa for update;
  delete from public.sorteios where rifa_id = p_rifa;
  update public.rifas set encerrada_em = null where id = p_rifa;
end;
$$;

revoke all on function public.resetar_sorteio(uuid) from public, anon, authenticated;
grant execute on function public.resetar_sorteio(uuid) to authenticated;

commit;
