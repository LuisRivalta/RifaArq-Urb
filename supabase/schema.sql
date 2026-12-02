-- Lote da Sorte: schema com várias rifas. Rodar uma vez, em projeto novo, no SQL Editor do
-- Supabase (Postgres 15+). A migração 2026-11-28-multi-rifas reaproveita este mesmo conteúdo.
-- Regras: cada rifa isolada por RLS (membro), escrita sensível só por funções security definer.

-- ============================================================ tabelas

create table public.rifas (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,
  nome text not null check (btrim(nome) <> ''),
  total_numeros int not null,
  constraint rifas_total_limite check (total_numeros between 1 and 5000),
  constraint rifas_nome_limite check (char_length(nome) <= 80),
  criada_por uuid not null references auth.users,
  criada_em timestamptz not null default now(),
  encerrada_em timestamptz,
  convite_token text unique, -- null = sem link de convite
  preco_centavos int check (preco_centavos >= 0),         -- opcional, mostrado na página pública
  data_sorteio date,                                      -- opcional
  como_comprar text check (char_length(como_comprar) <= 300) -- opcional
);

create table public.rifa_membros (
  rifa_id uuid not null references public.rifas on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  papel text not null check (papel in ('dono', 'colaborador')),
  pode_aprovar boolean not null default false, -- aprova pedidos do link de convite
  primary key (rifa_id, user_id)
);
create index rifa_membros_user on public.rifa_membros (user_id);

create table public.rifa_convites (
  rifa_id uuid not null references public.rifas on delete cascade,
  email text not null check (btrim(email) <> ''),
  criado_por uuid references auth.users on delete set null,
  criado_em timestamptz not null default now()
);
create unique index rifa_convites_unico on public.rifa_convites (rifa_id, lower(email));
create index rifa_convites_email on public.rifa_convites (lower(email));

create table public.premios (
  id bigint generated always as identity primary key,
  rifa_id uuid not null references public.rifas on delete cascade,
  ordem int not null check (ordem >= 1),
  descricao text not null check (btrim(descricao) <> ''),
  constraint premios_descricao_limite check (char_length(descricao) <= 120),
  unique (rifa_id, ordem)
);

create table public.premios_ranking (
  id bigint generated always as identity primary key,
  rifa_id uuid not null references public.rifas on delete cascade,
  posicao int not null check (posicao >= 1),
  descricao text not null check (btrim(descricao) <> ''),
  constraint premios_ranking_descricao_limite check (char_length(descricao) <= 120),
  unique (rifa_id, posicao)
);

create table public.vendedores (
  id bigint generated always as identity primary key,
  rifa_id uuid not null references public.rifas on delete cascade,
  nome text not null check (btrim(nome) <> ''),
  constraint vendedores_nome_limite check (char_length(nome) <= 120),
  criado_em timestamptz default now(),
  unique (rifa_id, nome),
  unique (rifa_id, id) -- alvo da FK composta de vendas (vendedor da mesma rifa)
);

-- Limite superior de numero (total da rifa) é validado em registrar_venda/atualizar_rifa.
create table public.vendas (
  id bigint generated always as identity primary key,
  rifa_id uuid not null references public.rifas on delete cascade,
  numero int not null check (numero >= 1),
  vendedor_id bigint not null,
  comprador text not null check (btrim(comprador) <> ''),
  constraint vendas_comprador_limite check (char_length(comprador) <= 120),
  pagamento text not null check (pagamento in ('pix', 'dinheiro')),
  comprovante_path text,
  registrado_por uuid not null default auth.uid() references auth.users,
  registrado_em timestamptz not null default now(),
  unique (rifa_id, numero),
  foreign key (rifa_id, vendedor_id) references public.vendedores (rifa_id, id),
  check ((pagamento = 'pix') = (comprovante_path is not null))
);

create table public.sorteios (
  id bigint generated always as identity primary key,
  rifa_id uuid not null references public.rifas on delete cascade,
  premio_id bigint not null unique references public.premios,
  venda_id bigint not null unique references public.vendas,
  sorteado_por uuid not null default auth.uid(),
  sorteado_em timestamptz not null default now()
);

-- Resultados apagados por resetar_sorteio. Só acréscimo: sem FK (sobrevive à exclusão da
-- rifa) e sem UPDATE/DELETE (gatilho). Lido só por funções (rifa_publica).
create table public.sorteios_historico (
  id bigint generated always as identity primary key,
  rifa_id uuid not null,
  premio_ordem int not null,
  premio_descricao text not null,
  numero int not null,
  comprador text, -- só o primeiro nome
  sorteado_em timestamptz not null,
  resetado_em timestamptz not null default now()
);
create index sorteios_historico_rifa on public.sorteios_historico (rifa_id);

-- Rifas excluídas: só quem excluiu pode apagar os comprovantes que sobraram no bucket.
-- Superadmin: vê e edita todas as rifas como dono. Só funções definer leem esta tabela.
create table public.superadmins (
  user_id uuid primary key references auth.users on delete cascade,
  criado_em timestamptz not null default now()
);

create table public.rifa_pedidos (
  rifa_id uuid not null references public.rifas on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (rifa_id, user_id)
);

create table public.rifas_excluidas (
  id uuid primary key,
  excluida_por uuid not null,
  excluida_em timestamptz not null default now()
);

-- ============================================================ funções de acesso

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

-- Nome do objeto no bucket: <rifa_id>/<uuid>.<ext>. Valida antes de converter (sem erro de cast).
create or replace function public.comprovante_permitido(p_name text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  v_rifa uuid;
begin
  if p_name is null or p_name !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f-]{36}\.(jpg|png|webp|heic|pdf)$' then
    return false;
  end if;
  v_rifa := substr(p_name, 1, 36)::uuid;
  return public.eh_membro(v_rifa)
      or exists (select 1 from public.rifas_excluidas
                  where id = v_rifa and excluida_por = auth.uid());
end;
$$;

create or replace function public.exigir_membro(p_rifa uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Faça login para continuar.';
  end if;
  if not public.eh_membro(p_rifa) then
    raise exception 'Você não tem acesso a esta rifa.';
  end if;
end;
$$;

create or replace function public.exigir_dono(p_rifa uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.exigir_membro(p_rifa);
  if not public.eh_dono(p_rifa) then
    raise exception 'Só o dono da rifa pode fazer isso.';
  end if;
end;
$$;

-- ============================================================ prêmio sorteado é imutável

create or replace function public.proteger_premio() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op <> 'INSERT' then
    if exists (select 1 from public.sorteios where premio_id = old.id) then
      if tg_op = 'DELETE' then
        raise exception 'Prêmio já sorteado não pode ser apagado nem reordenado.';
      elsif new.ordem <> old.ordem or new.rifa_id <> old.rifa_id then
        raise exception 'Prêmio já sorteado não pode ser apagado nem reordenado.';
      end if;
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if tg_op = 'INSERT' or new.ordem <> old.ordem or new.rifa_id <> old.rifa_id then
    if exists (select 1 from public.sorteios s join public.premios p on p.id = s.premio_id
                where p.rifa_id = new.rifa_id and p.id <> new.id and p.ordem >= new.ordem) then
      raise exception 'A ordem precisa vir depois dos prêmios já sorteados.';
    end if;
  end if;
  return new;
end;
$$;

create trigger premios_proteger before insert or update or delete on public.premios
  for each row execute function public.proteger_premio();

create or replace function public.proteger_historico() returns trigger
language plpgsql as $$
begin
  raise exception 'O histórico de sorteios não pode ser alterado nem apagado.';
end;
$$;

create trigger sorteios_historico_proteger before update or delete on public.sorteios_historico
  for each row execute function public.proteger_historico();

-- ============================================================ rifas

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

-- Devolve os caminhos de comprovantes para o cliente apagar do bucket.
create or replace function public.excluir_rifa(p_rifa uuid, p_confirmacao text) returns setof text
language plpgsql security definer set search_path = public as $$
declare
  v_nome text;
  v_paths text[];
begin
  perform public.exigir_dono(p_rifa);
  select nome into v_nome from public.rifas where id = p_rifa for update;
  if p_confirmacao is null or btrim(p_confirmacao) <> v_nome then
    raise exception 'Digite o nome da rifa exatamente como está para confirmar.';
  end if;

  select array_agg(distinct comprovante_path) into v_paths
    from public.vendas where rifa_id = p_rifa and comprovante_path is not null;

  insert into public.rifas_excluidas (id, excluida_por) values (p_rifa, auth.uid())
    on conflict (id) do update set excluida_por = excluded.excluida_por, excluida_em = now();
  delete from public.sorteios where rifa_id = p_rifa;
  delete from public.rifas where id = p_rifa;          -- cascata no resto

  return query select unnest(coalesce(v_paths, '{}'::text[]));
end;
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

-- Leitura pública: nada de comprador nem comprovante.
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

-- ============================================================ vendas

-- Venda em lote, tudo ou nada.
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

-- Devolve o comprovante a apagar do bucket (se nenhuma outra venda o usa), senão null.
create or replace function public.desfazer_venda(p_venda bigint) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_rifa uuid;
  v_path text;
begin
  select rifa_id, comprovante_path into v_rifa, v_path from public.vendas where id = p_venda;
  if v_rifa is null then raise exception 'Venda não encontrada.'; end if;
  perform public.exigir_membro(v_rifa);
  if (select encerrada_em from public.rifas where id = v_rifa for share) is not null then
    raise exception 'Rifa encerrada: o sorteio já começou e as vendas não podem ser desfeitas.';
  end if;

  delete from public.vendas where id = p_venda;
  if v_path is not null and exists (select 1 from public.vendas where comprovante_path = v_path) then
    return null;
  end if;
  return v_path;
end;
$$;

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

-- ============================================================ sorteio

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

-- ============================================================ colaboradores

create or replace function public.convidar_colaborador(p_rifa uuid, p_email text) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(btrim(p_email));
  v_user uuid;
begin
  perform public.exigir_dono(p_rifa);
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Informe um e-mail válido.';
  end if;

  select id into v_user from auth.users where lower(email) = v_email limit 1;
  if v_user is not null then
    insert into public.rifa_membros (rifa_id, user_id, papel)
      values (p_rifa, v_user, 'colaborador') on conflict (rifa_id, user_id) do nothing;
    delete from public.rifa_pedidos where rifa_id = p_rifa and user_id = v_user;
    return 'adicionado';
  end if;

  insert into public.rifa_convites (rifa_id, email, criado_por)
    values (p_rifa, v_email, auth.uid()) on conflict (rifa_id, lower(email)) do nothing;
  return 'convidado';
end;
$$;

create or replace function public.remover_colaborador(p_rifa uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_dono(p_rifa);
  if p_user = auth.uid()
     or exists (select 1 from public.rifa_membros
                 where rifa_id = p_rifa and user_id = p_user and papel = 'dono') then
    raise exception 'O dono não pode ser removido da rifa.';
  end if;
  delete from public.rifa_membros where rifa_id = p_rifa and user_id = p_user;
end;
$$;

create or replace function public.cancelar_convite(p_rifa uuid, p_email text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_dono(p_rifa);
  delete from public.rifa_convites where rifa_id = p_rifa and lower(email) = lower(btrim(p_email));
end;
$$;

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


-- Grava a lista de prêmios (em ordem) numa transação, respeitando proteger_premio:
-- sorteados ficam no topo e não mudam de ordem; os demais vão para depois do maior sorteado.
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

-- Premiação do ranking: posição = índice + 1; lista vazia = sem premiação.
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
-- ============================================================ convite por link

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

-- gen_random_uuid (pg_catalog, aleatório criptográfico): 32 hex sem depender de pgcrypto.
create or replace function public.gerar_link_convite(p_rifa uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_token text := replace(gen_random_uuid()::text, '-', '');
begin
  perform public.exigir_dono(p_rifa);
  -- trocar o link descarta os pedidos feitos pelo link antigo
  delete from public.rifa_pedidos where rifa_id = p_rifa;
  update public.rifas set convite_token = v_token where id = p_rifa;
  return v_token;
end;
$$;

create or replace function public.desativar_link_convite(p_rifa uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_dono(p_rifa);
  delete from public.rifa_pedidos where rifa_id = p_rifa;
  update public.rifas set convite_token = null where id = p_rifa;
end;
$$;

create or replace function public.link_convite(p_rifa uuid) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.exigir_dono(p_rifa);
  return (select convite_token from public.rifas where id = p_rifa);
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
  -- Rifa encerrada continua aceitando pedidos (decisão: organizador pode entrar depois).
  if exists (select 1 from public.rifa_membros where rifa_id = v_rifa and user_id = v_uid) then
    return 'ja_membro';
  end if;
  insert into public.rifa_pedidos (rifa_id, user_id) values (v_rifa, v_uid)
    on conflict (rifa_id, user_id) do nothing;
  return 'pedido';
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
  public.gerar_link_convite(uuid), public.desativar_link_convite(uuid), public.link_convite(uuid), public.info_convite(text),
  public.pedir_entrada(text), public.pedidos_rifa(uuid), public.aprovar_pedido(uuid, uuid),
  public.recusar_pedido(uuid, uuid), public.definir_pode_aprovar(uuid, uuid, boolean)
  from public, anon, authenticated;
grant execute on function
  public.pode_aprovar(uuid), public.membros_rifa(uuid),
  public.gerar_link_convite(uuid), public.desativar_link_convite(uuid), public.link_convite(uuid), public.info_convite(text),
  public.pedir_entrada(text), public.pedidos_rifa(uuid), public.aprovar_pedido(uuid, uuid),
  public.recusar_pedido(uuid, uuid), public.definir_pode_aprovar(uuid, uuid, boolean)
  to authenticated;
grant execute on function public.info_convite(text) to anon;
-- <<< CONVITE-LINK

-- ============================================================ grants

-- O Supabase concede tudo a anon/authenticated por padrão: fechar e abrir só o necessário.
revoke all on public.rifas, public.rifa_membros, public.rifa_convites, public.premios,
  public.premios_ranking, public.vendedores, public.vendas, public.sorteios, public.rifas_excluidas,
  public.superadmins, public.rifa_pedidos, public.sorteios_historico
  from anon, authenticated, public;
grant select on public.rifa_membros, public.rifa_convites, public.vendas, public.sorteios
  to authenticated;
-- rifas por coluna: convite_token fica de fora (só o dono lê, via link_convite).
grant select (id, codigo, nome, total_numeros, criada_por, criada_em, encerrada_em,
              preco_centavos, data_sorteio, como_comprar) on public.rifas
  to authenticated;
grant select, insert, update, delete on public.premios, public.premios_ranking, public.vendedores
  to authenticated;
grant usage on all sequences in schema public to authenticated;

revoke all on function
  public.exigir_membro(uuid), public.exigir_dono(uuid), public.proteger_premio(), public.proteger_historico(),
  public.eh_superadmin(),
  public.eh_membro(uuid), public.eh_dono(uuid), public.comprovante_permitido(text),
  public.criar_rifa(text, int), public.atualizar_rifa(uuid, text, int),
  public.excluir_rifa(uuid, text), public.minhas_rifas(), public.rifa_publica(text),
  public.registrar_venda(uuid, int[], bigint, text, text, text), public.desfazer_venda(bigint),
  public.sortear_proximo(uuid), public.resetar_sorteio(uuid), public.convidar_colaborador(uuid, text),
  public.remover_colaborador(uuid, uuid), public.cancelar_convite(uuid, text),
  public.aceitar_convites(), public.membros_rifa(uuid),
  public.salvar_premios(uuid, jsonb), public.salvar_premiacao(uuid, jsonb)
  from public, anon, authenticated;
grant execute on function
  public.eh_membro(uuid), public.eh_dono(uuid), public.comprovante_permitido(text),
  public.criar_rifa(text, int), public.atualizar_rifa(uuid, text, int),
  public.excluir_rifa(uuid, text), public.minhas_rifas(), public.rifa_publica(text),
  public.registrar_venda(uuid, int[], bigint, text, text, text), public.desfazer_venda(bigint),
  public.sortear_proximo(uuid), public.resetar_sorteio(uuid), public.convidar_colaborador(uuid, text),
  public.remover_colaborador(uuid, uuid), public.cancelar_convite(uuid, text),
  public.aceitar_convites(), public.membros_rifa(uuid),
  public.salvar_premios(uuid, jsonb), public.salvar_premiacao(uuid, jsonb)
  to authenticated;
grant execute on function public.rifa_publica(text) to anon;

-- ============================================================ RLS

alter table public.rifas enable row level security;
alter table public.rifa_membros enable row level security;
alter table public.rifa_convites enable row level security;
alter table public.rifa_pedidos enable row level security; -- sem policy: só funções
alter table public.premios enable row level security;
alter table public.premios_ranking enable row level security;
alter table public.vendedores enable row level security;
alter table public.vendas enable row level security;
alter table public.sorteios enable row level security;
alter table public.rifas_excluidas enable row level security; -- sem policy: só funções
alter table public.superadmins enable row level security;     -- sem policy: só funções
alter table public.sorteios_historico enable row level security; -- sem policy: só funções

create policy rifas_select on public.rifas for select to authenticated using (public.eh_membro(id));
create policy rifa_membros_select on public.rifa_membros for select to authenticated
  using (public.eh_membro(rifa_id));
create policy rifa_convites_select on public.rifa_convites for select to authenticated
  using (public.eh_dono(rifa_id));
create policy vendas_select on public.vendas for select to authenticated using (public.eh_membro(rifa_id));
create policy sorteios_select on public.sorteios for select to authenticated using (public.eh_membro(rifa_id));
create policy vendedores_membro on public.vendedores for all to authenticated
  using (public.eh_membro(rifa_id)) with check (public.eh_membro(rifa_id));
create policy premios_select on public.premios for select to authenticated using (public.eh_membro(rifa_id));
create policy premios_dono on public.premios for all to authenticated
  using (public.eh_dono(rifa_id)) with check (public.eh_dono(rifa_id));
create policy premios_ranking_select on public.premios_ranking for select to authenticated
  using (public.eh_membro(rifa_id));
create policy premios_ranking_dono on public.premios_ranking for all to authenticated
  using (public.eh_dono(rifa_id)) with check (public.eh_dono(rifa_id));

-- ============================================================ storage

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('comprovantes', 'comprovantes', false, 5242880,
          array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'])
  on conflict (id) do update
    set public = false, allowed_mime_types = excluded.allowed_mime_types,
        file_size_limit = excluded.file_size_limit;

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

-- Caminho <rifa_id>/<uuid>.<ext>, só membros da rifa; sem UPDATE (arquivos imutáveis).
-- Cada policy filtra bucket_id primeiro; os outros buckets não são afetados.
drop policy if exists comprovantes_insert on storage.objects;
drop policy if exists comprovantes_select on storage.objects;
drop policy if exists comprovantes_delete on storage.objects;
drop policy if exists comprovantes_update on storage.objects;
create policy comprovantes_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'comprovantes' and public.comprovante_permitido(name)
              and public.comprovante_na_cota(name));
create policy comprovantes_select on storage.objects for select to authenticated
  using (bucket_id = 'comprovantes' and public.comprovante_permitido(name));
create policy comprovantes_delete on storage.objects for delete to authenticated
  using (bucket_id = 'comprovantes' and public.comprovante_permitido(name));
