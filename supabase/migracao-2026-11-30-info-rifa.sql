-- Lote da Sorte: preço, data do sorteio e como comprar na rifa (todos opcionais), mostrados na página pública.
-- Rodar no SQL Editor. Pode rodar de novo sem problema.

begin;

alter table public.rifas add column if not exists preco_centavos int check (preco_centavos >= 0);
alter table public.rifas add column if not exists data_sorteio date;
alter table public.rifas add column if not exists como_comprar text check (char_length(como_comprar) <= 300);

create or replace function public.rifa_publica(p_codigo text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'id', r.id,
    'codigo', r.codigo,
    'nome', r.nome,
    'total', r.total_numeros,
    'encerrada', r.encerrada_em is not null,
    'preco_centavos', r.preco_centavos,
    'data_sorteio', r.data_sorteio,
    'como_comprar', r.como_comprar,
    'vendidos', coalesce((select json_agg(v.numero order by v.numero)
                            from public.vendas v where v.rifa_id = r.id), '[]'::json),
    'ranking', coalesce((select json_agg(json_build_object('vendedor', x.nome, 'quantidade', x.qtd)
                                         order by x.qtd desc, x.nome)
                           from (select ve.nome, count(*)::int as qtd
                                   from public.vendedores ve
                                   join public.vendas v on v.vendedor_id = ve.id
                                  where ve.rifa_id = r.id
                                  group by ve.id, ve.nome) x), '[]'::json),
    'premios', coalesce((select json_agg(json_build_object('ordem', p.ordem, 'descricao', p.descricao,
                                                           'numero', v.numero, 'vendedor', ve.nome)
                                         order by p.ordem)
                           from public.premios p
                           left join public.sorteios s on s.premio_id = p.id
                           left join public.vendas v on v.id = s.venda_id
                           left join public.vendedores ve on ve.id = v.vendedor_id
                          where p.rifa_id = r.id), '[]'::json),
    'premios_ranking', coalesce((select json_agg(json_build_object('posicao', pr.posicao, 'descricao', pr.descricao)
                                                 order by pr.posicao)
                                   from public.premios_ranking pr where pr.rifa_id = r.id), '[]'::json)
  )
  from public.rifas r
  where r.codigo = p_codigo;
$$;

create or replace function public.salvar_info_rifa(
  p_rifa uuid, p_preco_centavos int, p_data_sorteio date, p_como_comprar text
) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_dono(p_rifa);
  if p_preco_centavos is not null and p_preco_centavos < 0 then raise exception 'O preço não pode ser negativo.'; end if;
  if char_length(p_como_comprar) > 300 then raise exception 'O texto de como comprar deve ter até 300 caracteres.'; end if;
  update public.rifas
     set preco_centavos = p_preco_centavos,
         data_sorteio = p_data_sorteio,
         como_comprar = nullif(btrim(p_como_comprar), '')
   where id = p_rifa;
end;
$$;

revoke all on function public.salvar_info_rifa(uuid, int, date, text) from public, anon, authenticated;
grant execute on function public.salvar_info_rifa(uuid, int, date, text) to authenticated;

commit;
