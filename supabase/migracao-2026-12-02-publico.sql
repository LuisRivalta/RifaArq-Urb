-- Lote da Sorte: ajustes para uso público (sorteio só pelo dono com histórico de reset,
-- convites só para contas confirmadas, limites contra abuso).
-- Rodar no SQL Editor. Pode rodar de novo sem problema.

begin;

-- ============================================================ sorteio: só o dono; reset guarda histórico

-- Só acréscimo: sem FK (a rifa pode ser excluída e o histórico fica), sem UPDATE/DELETE.
create table if not exists public.sorteios_historico (
  id bigint generated always as identity primary key,
  rifa_id uuid not null,
  premio_ordem int not null,
  premio_descricao text not null,
  numero int not null,
  comprador text, -- só o primeiro nome
  sorteado_em timestamptz not null,
  resetado_em timestamptz not null default now()
);
create index if not exists sorteios_historico_rifa on public.sorteios_historico (rifa_id);
alter table public.sorteios_historico enable row level security; -- sem policy: só funções
revoke all on public.sorteios_historico from public, anon, authenticated;

create or replace function public.proteger_historico() returns trigger
language plpgsql as $$
begin
  raise exception 'O histórico de sorteios não pode ser alterado nem apagado.';
end;
$$;
drop trigger if exists sorteios_historico_proteger on public.sorteios_historico;
create trigger sorteios_historico_proteger before update or delete on public.sorteios_historico
  for each row execute function public.proteger_historico();
revoke all on function public.proteger_historico() from public, anon, authenticated;

create or replace function public.sortear_proximo(p_rifa uuid) returns json
language plpgsql security definer set search_path = public as $$
declare
  v_premio public.premios;
  v_venda public.vendas;
  v_vendedor text;
begin
  perform public.exigir_dono(p_rifa);
  perform 1 from public.rifas where id = p_rifa for update; -- uma aba por vez

  if not exists (select 1 from public.premios where rifa_id = p_rifa) then
    raise exception 'Cadastre os prêmios antes de sortear.';
  end if;

  select p.* into v_premio from public.premios p
   where p.rifa_id = p_rifa
     and not exists (select 1 from public.sorteios s where s.premio_id = p.id)
   order by p.ordem limit 1;
  if v_premio.id is null then
    raise exception 'Todos os prêmios já foram sorteados';
  end if;

  select v.* into v_venda from public.vendas v
   where v.rifa_id = p_rifa
     and not exists (select 1 from public.sorteios s where s.venda_id = v.id)
   order by random() limit 1;
  if v_venda.id is null then
    raise exception 'Não há mais números para sortear';
  end if;

  insert into public.sorteios (rifa_id, premio_id, venda_id) values (p_rifa, v_premio.id, v_venda.id);
  update public.rifas set encerrada_em = now() where id = p_rifa and encerrada_em is null;

  select nome into v_vendedor from public.vendedores where id = v_venda.vendedor_id;
  return json_build_object('premio', v_premio.descricao, 'ordem', v_premio.ordem,
                           'numero', v_venda.numero, 'vendedor', v_vendedor,
                           'comprador', v_venda.comprador);
end;
$$;

create or replace function public.resetar_sorteio(p_rifa uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_dono(p_rifa);
  perform 1 from public.rifas where id = p_rifa for update;
  insert into public.sorteios_historico (rifa_id, premio_ordem, premio_descricao, numero, comprador, sorteado_em)
    select s.rifa_id, p.ordem, p.descricao, v.numero, split_part(btrim(v.comprador), ' ', 1), s.sorteado_em
      from public.sorteios s
      join public.premios p on p.id = s.premio_id
      join public.vendas v on v.id = s.venda_id
     where s.rifa_id = p_rifa;
  delete from public.sorteios where rifa_id = p_rifa;
  update public.rifas set encerrada_em = null where id = p_rifa;
end;
$$;

-- Leitura pública: nada de comprador nem comprovante; inclui resultados anteriores a um reset.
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
                                   from public.premios_ranking pr where pr.rifa_id = r.id), '[]'::json),
    'sorteios_anteriores', coalesce((select json_agg(json_build_object('resetado_em', h.resetado_em, 'ordem', h.premio_ordem,
                                                                       'descricao', h.premio_descricao, 'numero', h.numero)
                                                     order by h.resetado_em desc, h.premio_ordem)
                                       from public.sorteios_historico h where h.rifa_id = r.id), '[]'::json)
  )
  from public.rifas r
  where r.codigo = p_codigo;
$$;

revoke all on function public.sortear_proximo(uuid), public.resetar_sorteio(uuid), public.rifa_publica(text)
  from public, anon, authenticated;
grant execute on function public.sortear_proximo(uuid), public.resetar_sorteio(uuid), public.rifa_publica(text)
  to authenticated;
grant execute on function public.rifa_publica(text) to anon;

-- ============================================================ convites: só conta confirmada

-- Chamada após login/cadastro: convites do e-mail do usuário viram participação.
-- Convite por e-mail só vale para conta com e-mail confirmado (senão quem criasse a conta com o
-- e-mail de outra pessoa tomaria o convite). Login por celular usa e-mail interno
-- (@tel.lotedasorte.app) que nunca é confirmado: esse continua aceito, mesmo risco de antes
-- (sem SMS, quem cria a conta com o celular convidado leva o convite).
create or replace function public.aceitar_convites() returns int
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_n int;
begin
  if v_uid is null then raise exception 'Faça login para continuar.'; end if;
  select lower(email) into v_email from auth.users
   where id = v_uid
     and (email_confirmed_at is not null or lower(email) like '%@tel.lotedasorte.app');
  if v_email is null then return 0; end if;

  insert into public.rifa_membros (rifa_id, user_id, papel)
    select distinct c.rifa_id, v_uid, 'colaborador'
      from public.rifa_convites c where lower(c.email) = v_email
    on conflict (rifa_id, user_id) do nothing;
  get diagnostics v_n = row_count;
  delete from public.rifa_pedidos p
   where p.user_id = v_uid
     and exists (select 1 from public.rifa_convites c where c.rifa_id = p.rifa_id and lower(c.email) = v_email);
  delete from public.rifa_convites where lower(email) = v_email;
  return v_n;
end;
$$;

revoke all on function public.aceitar_convites() from public, anon, authenticated;
grant execute on function public.aceitar_convites() to authenticated;

commit;
