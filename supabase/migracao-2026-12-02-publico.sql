-- Lote da Sorte: ajustes para uso público (sorteio só pelo dono com histórico de reset,
-- convites só para contas confirmadas, limites contra abuso).
-- Rodar no SQL Editor. Pode rodar de novo sem problema.

begin;

-- ============================================================ limites contra abuso
-- Antes dos CHECKs: encurta o que já passou do limite para a migração não abortar.
update public.rifas set nome = left(btrim(nome), 80) where char_length(nome) > 80;
update public.rifas r set total_numeros = greatest(5000, coalesce((select max(numero) from public.vendas v where v.rifa_id = r.id), 0))
 where total_numeros > 5000;
update public.vendas set comprador = left(btrim(comprador), 120) where char_length(comprador) > 120;
update public.vendedores set nome = left(btrim(nome), 120) where char_length(nome) > 120;
update public.premios set descricao = left(btrim(descricao), 120) where char_length(descricao) > 120;
update public.premios_ranking set descricao = left(btrim(descricao), 120) where char_length(descricao) > 120;

-- NOT VALID: vale para toda linha nova ou alterada; não reprova a rifa antiga que já tenha
-- número vendido acima de 5000 (caso raro; essa fica como está).
alter table public.rifas drop constraint if exists rifas_total_limite;
alter table public.rifas add constraint rifas_total_limite check (total_numeros between 1 and 5000) not valid;
alter table public.rifas drop constraint if exists rifas_nome_limite;
alter table public.rifas add constraint rifas_nome_limite check (char_length(nome) <= 80) not valid;
alter table public.vendas drop constraint if exists vendas_comprador_limite;
alter table public.vendas add constraint vendas_comprador_limite check (char_length(comprador) <= 120) not valid;
alter table public.vendedores drop constraint if exists vendedores_nome_limite;
alter table public.vendedores add constraint vendedores_nome_limite check (char_length(nome) <= 120) not valid;
alter table public.premios drop constraint if exists premios_descricao_limite;
alter table public.premios add constraint premios_descricao_limite check (char_length(descricao) <= 120) not valid;
alter table public.premios_ranking drop constraint if exists premios_ranking_descricao_limite;
alter table public.premios_ranking add constraint premios_ranking_descricao_limite check (char_length(descricao) <= 120) not valid;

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

-- ============================================================ limites nas funções

create or replace function public.criar_rifa(p_nome text, p_total int) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_slug text;
  v_codigo text;
  v_id uuid;
  v_chars constant text := 'abcdefghijklmnopqrstuvwxyz0123456789';
begin
  if v_uid is null then raise exception 'Faça login para continuar.'; end if;
  if p_nome is null or btrim(p_nome) = '' then raise exception 'Informe o nome da rifa.'; end if;
  if char_length(btrim(p_nome)) > 80 then raise exception 'O nome da rifa deve ter até 80 caracteres.'; end if;
  if p_total is null or p_total < 1 or p_total > 5000 then raise exception 'A quantidade de números deve ser de 1 a 5000.'; end if;
  if not public.eh_superadmin() and (select count(*) from public.rifas where criada_por = v_uid) >= 50 then
    raise exception 'Limite de 50 rifas por conta atingido. Exclua uma rifa antiga para criar outra.';
  end if;

  v_slug := translate(lower(btrim(p_nome)),
                      'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn');
  v_slug := btrim(regexp_replace(v_slug, '[^a-z0-9]+', '-', 'g'), '-');
  v_slug := btrim(left(v_slug, 40), '-');
  if v_slug = '' then v_slug := 'rifa'; end if;

  loop
    v_codigo := v_slug || '-'
      || substr(v_chars, 1 + floor(random() * 36)::int, 1)
      || substr(v_chars, 1 + floor(random() * 36)::int, 1)
      || substr(v_chars, 1 + floor(random() * 36)::int, 1);
    begin
      insert into public.rifas (codigo, nome, total_numeros, criada_por)
        values (v_codigo, btrim(p_nome), p_total, v_uid) returning id into v_id;
      exit;
    exception when unique_violation then
      null; -- código já existe: tenta outro sufixo
    end;
  end loop;

  insert into public.rifa_membros (rifa_id, user_id, papel) values (v_id, v_uid, 'dono');
  return v_codigo;
end;
$$;

create or replace function public.atualizar_rifa(p_rifa uuid, p_nome text, p_total int) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_max int;
begin
  perform public.exigir_dono(p_rifa);
  if p_nome is null or btrim(p_nome) = '' then raise exception 'Informe o nome da rifa.'; end if;
  if char_length(btrim(p_nome)) > 80 then raise exception 'O nome da rifa deve ter até 80 caracteres.'; end if;
  if p_total is null or p_total < 1 or p_total > 5000 then raise exception 'A quantidade de números deve ser de 1 a 5000.'; end if;

  perform 1 from public.rifas where id = p_rifa for update;
  select max(numero) into v_max from public.vendas where rifa_id = p_rifa;
  if v_max is not null and p_total < v_max then
    raise exception 'Já existem números vendidos acima de %', p_total;
  end if;

  update public.rifas set nome = btrim(p_nome), total_numeros = p_total where id = p_rifa;
end;
$$;

create or replace function public.registrar_venda(
  p_rifa uuid,
  p_numeros int[],
  p_vendedor_id bigint,
  p_comprador text,
  p_pagamento text,
  p_comprovante_path text
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_total int;
  v_encerrada timestamptz;
  v_ja int[];
begin
  perform public.exigir_membro(p_rifa);
  -- FOR SHARE: espera atualizar_rifa/sortear_proximo em andamento e os bloqueia até o fim.
  select total_numeros, encerrada_em into v_total, v_encerrada
    from public.rifas where id = p_rifa for share;
  if v_encerrada is not null then
    raise exception 'Rifa encerrada: o sorteio já começou e não aceita novas vendas.';
  end if;

  if p_comprador is null or btrim(p_comprador) = '' then raise exception 'Informe o comprador.'; end if;
  if char_length(btrim(p_comprador)) > 120 then raise exception 'O nome do comprador deve ter até 120 caracteres.'; end if;
  if p_numeros is null or cardinality(p_numeros) = 0 then
    raise exception 'Informe ao menos um número.';
  end if;
  if exists (select 1 from unnest(p_numeros) as n where n is null or n < 1 or n > v_total) then
    raise exception 'Os números devem estar entre 1 e %.', v_total;
  end if;
  if (select count(distinct n) from unnest(p_numeros) as n) <> cardinality(p_numeros) then
    raise exception 'Há números repetidos na lista.';
  end if;
  if not exists (select 1 from public.vendedores where id = p_vendedor_id and rifa_id = p_rifa) then
    raise exception 'Vendedor não encontrado nesta rifa';
  end if;
  if p_pagamento = 'pix' and p_comprovante_path is null then
    raise exception 'Anexe o comprovante do Pix.';
  end if;
  if p_pagamento = 'dinheiro' and p_comprovante_path is not null then
    raise exception 'Pagamento em dinheiro não leva comprovante.';
  end if;
  if p_comprovante_path is not null
     and p_comprovante_path !~ ('^' || p_rifa::text || '/[0-9a-f-]{36}\.(jpg|png|webp|heic|pdf)$') then
    raise exception 'Comprovante inválido para esta rifa.';
  end if;

  select array_agg(numero order by numero) into v_ja
    from public.vendas where rifa_id = p_rifa and numero = any(p_numeros);
  if v_ja is not null then
    raise exception 'Número(s) já vendido(s): %', array_to_string(v_ja, ', ');
  end if;

  begin
    insert into public.vendas (rifa_id, numero, vendedor_id, comprador, pagamento, comprovante_path)
      select p_rifa, n, p_vendedor_id, p_comprador, p_pagamento, p_comprovante_path
      from unnest(p_numeros) as n;
  exception when unique_violation then
    raise exception 'Número(s) já vendido(s) agora há pouco por outra pessoa; atualize e tente de novo.';
  end;
end;
$$;

create or replace function public.salvar_premios(p_rifa uuid, p_premios jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_base int;
  v_item jsonb;
  v_i int := 0;
begin
  perform public.exigir_dono(p_rifa);
  if p_premios is null or jsonb_typeof(p_premios) <> 'array' then raise exception 'Lista de prêmios inválida.'; end if;
  if exists (select 1 from jsonb_array_elements(p_premios) e where btrim(coalesce(e->>'descricao', '')) = '') then
    raise exception 'Preencha a descrição de todos os prêmios.';
  end if;
  if exists (select 1 from jsonb_array_elements(p_premios) e where char_length(btrim(e->>'descricao')) > 120) then
    raise exception 'A descrição do prêmio deve ter até 120 caracteres.';
  end if;
  perform 1 from public.rifas where id = p_rifa for update;
  if exists (select 1 from public.premios p join public.sorteios s on s.premio_id = p.id
              where p.rifa_id = p_rifa
                and not exists (select 1 from jsonb_array_elements(p_premios) e where (e->>'id')::bigint = p.id)) then
    raise exception 'Prêmio já sorteado não pode ser removido.';
  end if;

  delete from public.premios p
   where p.rifa_id = p_rifa
     and not exists (select 1 from jsonb_array_elements(p_premios) e where (e->>'id')::bigint = p.id);

  select coalesce(max(p.ordem), 0) into v_base
    from public.premios p join public.sorteios s on s.premio_id = p.id where p.rifa_id = p_rifa;

  update public.premios p set ordem = 100000 + p.ordem
   where p.rifa_id = p_rifa and not exists (select 1 from public.sorteios s where s.premio_id = p.id);

  for v_item in select value from jsonb_array_elements(p_premios) with ordinality order by ordinality loop
    if v_item->>'id' is not null
       and exists (select 1 from public.sorteios s where s.premio_id = (v_item->>'id')::bigint) then
      update public.premios set descricao = btrim(v_item->>'descricao')
       where id = (v_item->>'id')::bigint and rifa_id = p_rifa;
      if not found then raise exception 'Prêmio não encontrado nesta rifa.'; end if;
    else
      v_i := v_i + 1;
      if v_item->>'id' is not null then
        update public.premios set ordem = v_base + v_i, descricao = btrim(v_item->>'descricao')
         where id = (v_item->>'id')::bigint and rifa_id = p_rifa;
        if not found then raise exception 'Prêmio não encontrado nesta rifa.'; end if;
      else
        insert into public.premios (rifa_id, ordem, descricao) values (p_rifa, v_base + v_i, btrim(v_item->>'descricao'));
      end if;
    end if;
  end loop;
end;
$$;

create or replace function public.salvar_premiacao(p_rifa uuid, p_itens jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_dono(p_rifa);
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' then raise exception 'Lista de premiação inválida.'; end if;
  if exists (select 1 from jsonb_array_elements_text(p_itens) d where btrim(d) = '') then
    raise exception 'Preencha a descrição de todas as posições.';
  end if;
  if exists (select 1 from jsonb_array_elements_text(p_itens) d where char_length(btrim(d)) > 120) then
    raise exception 'A descrição do prêmio deve ter até 120 caracteres.';
  end if;
  insert into public.premios_ranking (rifa_id, posicao, descricao)
    select p_rifa, ordinality, btrim(value) from jsonb_array_elements_text(p_itens) with ordinality
  on conflict (rifa_id, posicao) do update set descricao = excluded.descricao;
  delete from public.premios_ranking where rifa_id = p_rifa and posicao > jsonb_array_length(p_itens);
end;
$$;

revoke all on function public.criar_rifa(text, int), public.atualizar_rifa(uuid, text, int),
  public.registrar_venda(uuid, int[], bigint, text, text, text), public.salvar_premios(uuid, jsonb),
  public.salvar_premiacao(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.criar_rifa(text, int), public.atualizar_rifa(uuid, text, int),
  public.registrar_venda(uuid, int[], bigint, text, text, text), public.salvar_premios(uuid, jsonb),
  public.salvar_premiacao(uuid, jsonb) to authenticated;

-- ============================================================ storage: cota de comprovantes

-- Cota de envio: até 200 comprovantes por rifa por hora (contra abuso do armazenamento).
-- ponytail: contagem sem trava; envios simultâneos podem passar um pouco de 200.
create or replace function public.comprovante_na_cota(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select count(*) < 200 from storage.objects
   where bucket_id = 'comprovantes'
     and name like substr(p_name, 1, 36) || '/%'
     and created_at > now() - interval '1 hour';
$$;
revoke all on function public.comprovante_na_cota(text) from public, anon, authenticated;
grant execute on function public.comprovante_na_cota(text) to authenticated;

drop policy if exists comprovantes_insert on storage.objects;
create policy comprovantes_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'comprovantes' and public.comprovante_permitido(name)
              and public.comprovante_na_cota(name));

-- ============================================================ configurações: membros leem preço, data e como comprar
-- (já públicos em rifa_publica; a tela de Configurações lia direto e falhava sem esta permissão)
grant select (preco_centavos, data_sorteio, como_comprar) on public.rifas to authenticated;

-- ============================================================ convidar não revela quem tem conta

-- Sempre guarda convite pendente, tenha ou não conta com esse e-mail: a resposta é a mesma e
-- não revela quem tem conta. A pessoa entra ao chamar aceitar_convites (login ou painel).
create or replace function public.convidar_colaborador(p_rifa uuid, p_email text) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(btrim(p_email));
begin
  perform public.exigir_dono(p_rifa);
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Informe um e-mail válido.';
  end if;
  insert into public.rifa_convites (rifa_id, email, criado_por)
    values (p_rifa, v_email, auth.uid()) on conflict (rifa_id, lower(email)) do nothing;
  return 'convidado';
end;
$$;

revoke all on function public.convidar_colaborador(uuid, text) from public, anon, authenticated;
grant execute on function public.convidar_colaborador(uuid, text) to authenticated;

commit;
