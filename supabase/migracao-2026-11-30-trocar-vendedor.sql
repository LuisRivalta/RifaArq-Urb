-- Lote da Sorte: trocar o vendedor de uma venda já registrada.
-- Rodar no SQL Editor. Pode rodar de novo sem problema.

begin;

create or replace function public.trocar_vendedor_venda(p_venda bigint, p_vendedor_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_rifa uuid;
begin
  select rifa_id into v_rifa from public.vendas where id = p_venda;
  if v_rifa is null then raise exception 'Venda não encontrada.'; end if;
  perform public.exigir_membro(v_rifa);
  if not exists (select 1 from public.vendedores where id = p_vendedor_id and rifa_id = v_rifa) then
    raise exception 'Vendedor não encontrado nesta rifa';
  end if;
  update public.vendas set vendedor_id = p_vendedor_id where id = p_venda;
end;
$$;

revoke all on function public.trocar_vendedor_venda(bigint, bigint) from public, anon, authenticated;
grant execute on function public.trocar_vendedor_venda(bigint, bigint) to authenticated;

commit;
