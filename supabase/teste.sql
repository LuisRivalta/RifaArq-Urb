-- Lote da Sorte: testes do banco com várias rifas. Rodar no SQL Editor DEPOIS de schema.sql
-- (ou da migração 2026-11-28-multi-rifas). Termina em ROLLBACK: nada fica gravado.
begin;

do $$
declare
  ua uuid := gen_random_uuid(); -- dono
  ub uuid := gen_random_uuid(); -- colaborador
  uc uuid := gen_random_uuid(); -- estranho
  ud uuid := gen_random_uuid(); -- conta criada depois do convite
  ue uuid := gen_random_uuid(); -- superadmin (não membro)
  uf uuid := gen_random_uuid(); -- entra pelo link de convite
  ug uuid := gen_random_uuid(); -- segundo pedido pelo link
  tok text;
  cod text;
  cod2 text;
  r uuid;
  r2 uuid;
  vend bigint;
  vend2 bigint;
  venda1 bigint;
  ok boolean;
  msg text;
  n int;
  j json;
  res json;
begin
  insert into auth.users (id, email, email_confirmed_at) values
    (ua, 'dono@teste.local', now()), (ub, 'colab@teste.local', now()), (uc, 'estranho@teste.local', now());
  set local role authenticated;

  -- ---------------------------------------------------------------- dono cria rifa
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  cod := criar_rifa('Rifa Teste Ação', 10);
  assert cod ~ '^rifa-teste-acao-[a-z0-9]{3}$', 'código inesperado: ' || cod;
  select id into r from rifas where codigo = cod;
  assert r is not null, 'dono deveria ver a rifa';
  assert (select papel from minhas_rifas() where id = r) = 'dono', 'criador deveria ser dono';

  -- limites contra abuso
  msg := null;
  begin perform criar_rifa('Grande', 5001); exception when others then msg := sqlerrm; end;
  assert msg = 'A quantidade de números deve ser de 1 a 5000.', 'criar 5001: ' || coalesce(msg, 'sem erro');
  msg := null;
  begin perform criar_rifa(repeat('x', 81), 10); exception when others then msg := sqlerrm; end;
  assert msg = 'O nome da rifa deve ter até 80 caracteres.', 'nome longo: ' || coalesce(msg, 'sem erro');
  msg := null;
  begin perform atualizar_rifa(r, 'Rifa Teste Ação', 5001); exception when others then msg := sqlerrm; end;
  assert msg = 'A quantidade de números deve ser de 1 a 5000.', 'atualizar 5001: ' || coalesce(msg, 'sem erro');
  msg := null;
  begin perform salvar_premios(r, jsonb_build_array(jsonb_build_object('descricao', repeat('x', 121)))); exception when others then msg := sqlerrm; end;
  assert msg = 'A descrição do prêmio deve ter até 120 caracteres.', 'prêmio longo: ' || coalesce(msg, 'sem erro');
  ok := false;
  begin insert into vendedores (rifa_id, nome) values (r, repeat('x', 121)); ok := true; exception when others then null; end;
  assert not ok, 'vendedor com nome longo';
  reset role;
  insert into rifas (codigo, nome, total_numeros, criada_por)
    select 'limite-' || g, 'L', 1, uc from generate_series(1, 50) g;
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', uc, 'role', 'authenticated')::text, true);
  msg := null;
  begin perform criar_rifa('Mais uma', 10); exception when others then msg := sqlerrm; end;
  assert msg like 'Limite de 50 rifas por conta%', '51ª rifa: ' || coalesce(msg, 'sem erro');
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);

  -- mesma resposta com ou sem conta (não revela quem tem conta); entra ao aceitar
  assert convidar_colaborador(r, 'COLAB@teste.local') = 'convidado', 'conta existente: convite pendente';
  assert convidar_colaborador(r, 'novo@teste.local') = 'convidado', 'e-mail sem conta vira convite';
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  assert aceitar_convites() = 1, 'colaborador confirmado aceita o convite';
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);

  insert into vendedores (rifa_id, nome) values (r, 'V1') returning id into vend;
  perform registrar_venda(r, '{1,2,3}', vend, 'Ana', 'dinheiro', null);
  msg := null;
  begin perform registrar_venda(r, '{9}', vend, repeat('x', 121), 'dinheiro', null); exception when others then msg := sqlerrm; end;
  assert msg = 'O nome do comprador deve ter até 120 caracteres.', 'comprador longo: ' || coalesce(msg, 'sem erro');

  -- Review Focus 3: número > total e redução abaixo do vendido
  msg := null;
  begin perform registrar_venda(r, '{11}', vend, 'X', 'dinheiro', null); exception when others then msg := sqlerrm; end;
  assert msg like 'Os números devem estar entre 1 e 10%', 'número > total: ' || coalesce(msg, 'sem erro');
  msg := null;
  begin perform registrar_venda(r, '{0}', vend, 'X', 'dinheiro', null); exception when others then msg := sqlerrm; end;
  assert msg is not null, 'número 0 deveria ser recusado';
  msg := null;
  begin perform registrar_venda(r, '{3,5}', vend, 'X', 'dinheiro', null); exception when others then msg := sqlerrm; end;
  assert msg like 'Número(s) já vendido(s): 3%', 'já vendido: ' || coalesce(msg, 'sem erro');
  msg := null;
  begin perform atualizar_rifa(r, 'Rifa Teste Ação', 2); exception when others then msg := sqlerrm; end;
  assert msg = 'Já existem números vendidos acima de 2', 'redução: ' || coalesce(msg, 'sem erro');
  perform atualizar_rifa(r, 'Rifa Teste Ação', 5);
  assert (select total_numeros from rifas where id = r) = 5, 'total deveria ser 5';

  -- ---------------------------------------------------------------- Review Focus 2: colaborador
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  assert (select papel from minhas_rifas() where id = r) = 'colaborador', 'B deveria ser colaborador';
  msg := null;
  begin perform atualizar_rifa(r, 'Hack', 99); exception when others then msg := sqlerrm; end;
  assert msg = 'Só o dono da rifa pode fazer isso.', 'colaborador editou config: ' || coalesce(msg, 'sem erro');
  msg := null;
  begin perform excluir_rifa(r, 'Rifa Teste Ação'); exception when others then msg := sqlerrm; end;
  assert msg = 'Só o dono da rifa pode fazer isso.', 'colaborador excluiu: ' || coalesce(msg, 'sem erro');
  msg := null;
  begin perform convidar_colaborador(r, 'x@teste.local'); exception when others then msg := sqlerrm; end;
  assert msg = 'Só o dono da rifa pode fazer isso.', 'colaborador convidou: ' || coalesce(msg, 'sem erro');
  msg := null;
  begin perform remover_colaborador(r, ua); exception when others then msg := sqlerrm; end;
  assert msg is not null, 'colaborador removeu o dono';
  ok := false;
  begin insert into premios (rifa_id, ordem, descricao) values (r, 1, 'P'); ok := true; exception when others then null; end;
  assert not ok, 'colaborador não deveria cadastrar prêmio';
  msg := null;
  begin perform salvar_premios(r, '[{"descricao":"P"}]'); exception when others then msg := sqlerrm; end;
  assert msg = 'Só o dono da rifa pode fazer isso.', 'colaborador salvou prêmios: ' || coalesce(msg, 'sem erro');
  msg := null;
  begin perform salvar_premiacao(r, '["R$ 1"]'); exception when others then msg := sqlerrm; end;
  assert msg = 'Só o dono da rifa pode fazer isso.', 'colaborador salvou premiação: ' || coalesce(msg, 'sem erro');
  ok := false;
  begin update rifas set nome = 'Hack' where id = r; ok := true; exception when others then null; end;
  assert not ok, 'update direto em rifas deveria falhar';
  ok := false;
  begin insert into rifa_membros values (r, uc, 'dono'); ok := true; exception when others then null; end;
  assert not ok, 'insert direto em rifa_membros deveria falhar';
  perform registrar_venda(r, '{4}', vend, 'Bia', 'dinheiro', null); -- colaborador vende

  -- item 4: vendedor de outra rifa e par pix/comprovante com mensagem clara
  msg := null;
  begin perform registrar_venda(r, '{5}', -1, 'X', 'dinheiro', null); exception when others then msg := sqlerrm; end;
  assert msg = 'Vendedor não encontrado nesta rifa', 'vendedor inexistente: ' || coalesce(msg, 'sem erro');
  msg := null;
  begin perform registrar_venda(r, '{5}', vend, 'X', 'pix', null); exception when others then msg := sqlerrm; end;
  assert msg = 'Anexe o comprovante do Pix.', 'pix sem comprovante: ' || coalesce(msg, 'sem erro');
  msg := null;
  begin perform registrar_venda(r, '{5}', vend, 'X', 'dinheiro', r || '/' || gen_random_uuid() || '.jpg');
  exception when others then msg := sqlerrm; end;
  assert msg = 'Pagamento em dinheiro não leva comprovante.', 'dinheiro com comprovante: ' || coalesce(msg, 'sem erro');
  select min(id) into venda1 from vendas where rifa_id = r; -- lido como membro, usado pelo estranho

  -- ---------------------------------------------------------------- Review Focus 1: estranho
  perform set_config('request.jwt.claims', json_build_object('sub', uc, 'role', 'authenticated')::text, true);
  assert (select count(*) from rifas where id = r) = 0, 'estranho viu a rifa';
  assert (select count(*) from vendas where rifa_id = r) = 0, 'estranho viu vendas';
  assert (select count(*) from vendedores where rifa_id = r) = 0, 'estranho viu vendedores';
  assert (select count(*) from rifa_membros where rifa_id = r) = 0, 'estranho viu membros';
  assert (select count(*) from rifa_convites where rifa_id = r) = 0, 'estranho viu convites';
  ok := false;
  begin insert into vendedores (rifa_id, nome) values (r, 'Intruso'); ok := true; exception when others then null; end;
  assert not ok, 'estranho cadastrou vendedor';
  update vendedores set nome = 'Hack' where id = vend;
  delete from vendedores where id = vend;
  msg := null;
  begin perform registrar_venda(r, '{5}', vend, 'X', 'dinheiro', null); exception when others then msg := sqlerrm; end;
  assert msg = 'Você não tem acesso a esta rifa.', 'estranho vendeu: ' || coalesce(msg, 'sem erro');
  msg := null;
  begin perform sortear_proximo(r); exception when others then msg := sqlerrm; end;
  assert msg = 'Você não tem acesso a esta rifa.', 'estranho sorteou: ' || coalesce(msg, 'sem erro');
  msg := null;
  begin perform membros_rifa(r); exception when others then msg := sqlerrm; end;
  assert msg is not null, 'estranho listou membros';
  msg := null;
  begin perform desfazer_venda(venda1); exception when others then msg := sqlerrm; end;
  assert msg = 'Você não tem acesso a esta rifa.', 'estranho desfez venda: ' || coalesce(msg, 'sem erro');
  assert not comprovante_permitido(r || '/' || gen_random_uuid() || '.jpg'), 'estranho acessaria comprovante';
  assert not comprovante_permitido('../x.jpg'), 'nome fora do padrão aceito';

  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  assert (select nome from vendedores where id = vend) = 'V1', 'estranho alterou/apagou vendedor';
  assert comprovante_permitido(r || '/' || gen_random_uuid() || '.jpg'), 'membro deveria acessar comprovante';
  -- cota: 200 comprovantes por rifa por hora
  assert comprovante_na_cota(r || '/' || gen_random_uuid() || '.jpg'), 'rifa sem envios deveria ter cota';
  reset role;
  insert into storage.objects (bucket_id, name)
    select 'comprovantes', r || '/' || gen_random_uuid() || '.jpg' from generate_series(1, 200);
  set local role authenticated;
  assert not comprovante_na_cota(r || '/' || gen_random_uuid() || '.jpg'), '201º comprovante na hora deveria ser recusado';
  assert (select count(*) from membros_rifa(r)) = 2, 'deveria ter 2 membros';

  -- ---------------------------------------------------------------- anon
  reset role;
  perform set_config('request.jwt.claims', '', true);
  set local role anon;
  ok := false;
  begin perform count(*) from vendas; ok := true; exception when others then null; end;
  assert not ok, 'anon não deveria ler vendas';
  ok := false;
  begin perform count(*) from rifas; ok := true; exception when others then null; end;
  assert not ok, 'anon não deveria ler rifas';
  ok := false;
  begin perform minhas_rifas(); ok := true; exception when others then null; end;
  assert not ok, 'anon não deveria chamar minhas_rifas';
  j := rifa_publica(cod);
  assert j is not null and (j->>'total')::int = 5, 'rifa_publica deveria funcionar para anon';
  assert json_array_length(j->'vendidos') = 4, 'deveria ter 4 vendidos';
  assert (j->'ranking'->0->>'quantidade')::int = 4, 'ranking: V1 com 4';
  assert j::text not like '%comprador%' and j::text not like '%Ana%' and j::text not like '%Bia%',
    'rifa_publica vazou comprador';
  assert rifa_publica('nao-existe') is null, 'rifa inexistente deveria dar null';
  reset role;

  -- ---------------------------------------------------------------- convite vira membro
  insert into auth.users (id, email) values (ud, 'Novo@Teste.local');
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', ud, 'role', 'authenticated')::text, true);
  assert not eh_membro(r), 'D ainda não é membro';
  assert aceitar_convites() = 0, 'e-mail não confirmado não aceita convite';
  reset role;
  update auth.users set email_confirmed_at = now() where id = ud;
  set local role authenticated;
  assert aceitar_convites() = 1, 'deveria aceitar 1 convite';
  assert eh_membro(r) and not eh_dono(r), 'D deveria ser colaborador';
  assert aceitar_convites() = 0, 'convite já consumido';

  -- ---------------------------------------------------------------- Review Focus 4: sorteio
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  insert into premios (rifa_id, ordem, descricao) values (r, 1, 'Cesta'), (r, 2, 'Vinho');
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  msg := null;
  begin perform sortear_proximo(r); exception when others then msg := sqlerrm; end;
  assert msg = 'Só o dono da rifa pode fazer isso.', 'colaborador sorteou: ' || coalesce(msg, 'sem erro');
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  res := sortear_proximo(r);
  assert (res->>'ordem')::int = 1 and res->>'premio' = 'Cesta' and res->>'comprador' is not null, 'sorteio 1: ' || res;
  assert (select encerrada_em is not null from rifas where id = r), 'rifa deveria estar encerrada';
  msg := null;
  begin perform registrar_venda(r, '{5}', vend, 'X', 'dinheiro', null); exception when others then msg := sqlerrm; end;
  assert msg like 'Rifa encerrada%', 'venda em rifa encerrada: ' || coalesce(msg, 'sem erro');
  msg := null;
  begin perform desfazer_venda((select min(id) from vendas where rifa_id = r)); exception when others then msg := sqlerrm; end;
  assert msg like 'Rifa encerrada%', 'desfazer em rifa encerrada: ' || coalesce(msg, 'sem erro');
  res := sortear_proximo(r);
  assert (res->>'ordem')::int = 2, 'sorteio 2: ' || res;
  msg := null;
  begin perform sortear_proximo(r); exception when others then msg := sqlerrm; end;
  assert msg = 'Todos os prêmios já foram sorteados', '3º sorteio: ' || coalesce(msg, 'sem erro');
  select count(distinct venda_id) into n from sorteios where rifa_id = r;
  assert n = 2, 'número repetido no sorteio';

  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  msg := null;
  begin delete from premios where rifa_id = r and ordem = 1; exception when others then msg := sqlerrm; end;
  assert msg like 'Prêmio já sorteado%', 'apagou prêmio sorteado: ' || coalesce(msg, 'sem erro');
  update premios set descricao = 'Cesta grande' where rifa_id = r and ordem = 1; -- texto pode mudar
  assert (select descricao from premios where rifa_id = r and ordem = 1) = 'Cesta grande', 'texto do prêmio sorteado';
  msg := null;
  begin update premios set ordem = 3 where rifa_id = r and ordem = 1; exception when others then msg := sqlerrm; end;
  assert msg like 'Prêmio já sorteado%', 'reordenou prêmio sorteado: ' || coalesce(msg, 'sem erro');
  msg := null;
  begin insert into premios (rifa_id, ordem, descricao) values (r, 1, 'Antes'); exception when others then msg := sqlerrm; end;
  assert msg is not null, 'prêmio novo antes dos sorteados';
  insert into premios (rifa_id, ordem, descricao) values (r, 3, 'Extra'); -- depois dos sorteados: ok
  -- salvar_premios: sorteados ficam, novo entra antes do Extra, tudo numa chamada
  perform salvar_premios(r, (select jsonb_agg(x order by o) from (
      select jsonb_build_object('id', id, 'descricao', descricao) x, ordem o from premios where rifa_id = r and ordem <= 2
      union all select jsonb_build_object('descricao', 'Novo'), 3
      union all select jsonb_build_object('id', id, 'descricao', 'Extra 2'), 4 from premios where rifa_id = r and ordem = 3) t));
  assert (select string_agg(descricao, ',' order by ordem) from premios where rifa_id = r) = 'Cesta grande,Vinho,Novo,Extra 2',
    'salvar_premios: ' || (select string_agg(ordem || descricao, ',' order by ordem) from premios where rifa_id = r);
  msg := null;
  begin perform salvar_premios(r, '[{"descricao":"Só novo"}]'); exception when others then msg := sqlerrm; end;
  assert msg = 'Prêmio já sorteado não pode ser removido.', 'sorteado faltando: ' || coalesce(msg, 'sem erro');
  assert (select count(*) from premios where rifa_id = r) = 4, 'erro deveria desfazer tudo';

  -- salvar_premiacao: upsert por posição e apaga as de cima
  perform salvar_premiacao(r, '["R$ 50","R$ 20","R$ 10"]');
  perform salvar_premiacao(r, '["R$ 60","R$ 20"]');
  assert (select string_agg(posicao || ':' || descricao, ',' order by posicao) from premios_ranking where rifa_id = r) = '1:R$ 60,2:R$ 20', 'premiação';
  perform salvar_premiacao(r, '[]');
  assert (select count(*) from premios_ranking where rifa_id = r) = 0, 'sem premiação';
  j := rifa_publica(cod);
  assert (j->'premios'->0->>'numero') is not null and j::text not like '%comprador%', 'ganhadores na pública';

  -- 2 prêmios e 1 venda: 2º sorteio sem números
  cod2 := criar_rifa('Outra', 5);
  select id into r2 from rifas where codigo = cod2;
  insert into vendedores (rifa_id, nome) values (r2, 'V2') returning id into vend2;
  msg := null;
  begin perform registrar_venda(r2, '{1}', vend, 'X', 'dinheiro', null); exception when others then msg := sqlerrm; end;
  assert msg = 'Vendedor não encontrado nesta rifa', 'vendedor de outra rifa: ' || coalesce(msg, 'sem erro');
  perform registrar_venda(r2, '{1}', vend2, 'Caio', 'dinheiro', null);
  insert into premios (rifa_id, ordem, descricao) values (r2, 1, 'A'), (r2, 2, 'B');
  perform sortear_proximo(r2);
  msg := null;
  begin perform sortear_proximo(r2); exception when others then msg := sqlerrm; end;
  assert msg = 'Não há mais números para sortear', '2º sorteio sem números: ' || coalesce(msg, 'sem erro');

  -- prêmio sorteado de outra rifa é rejeitado
  msg := null;
  begin
    perform salvar_premios(r2, (select jsonb_agg(jsonb_build_object('id', id, 'descricao', 'X'))
      from (select p.id from premios p join sorteios s on s.premio_id = p.id where p.rifa_id in (r, r2)) t));
  exception when others then msg := sqlerrm; end;
  assert msg = 'Prêmio não encontrado nesta rifa.', 'prêmio de outra rifa: ' || coalesce(msg, 'sem erro');

  -- resetar sorteio: só dono/superadmin; limpa sorteios e reabre vendas
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  msg := null;
  begin perform resetar_sorteio(r); exception when others then msg := sqlerrm; end;
  assert msg = 'Só o dono da rifa pode fazer isso.', 'colaborador resetou sorteio: ' || coalesce(msg, 'sem erro');
  perform set_config('request.jwt.claims', json_build_object('sub', uc, 'role', 'authenticated')::text, true);
  msg := null;
  begin perform resetar_sorteio(r2); exception when others then msg := sqlerrm; end;
  assert msg = 'Você não tem acesso a esta rifa.', 'estranho resetou sorteio: ' || coalesce(msg, 'sem erro');
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  perform resetar_sorteio(r2);
  assert (select count(*) from sorteios where rifa_id = r2) = 0, 'sorteios deveriam ter sido limpos';
  j := rifa_publica(cod2);
  assert json_array_length(j->'sorteios_anteriores') = 1 and (j->'sorteios_anteriores'->0->>'numero')::int = 1,
    'reset deveria guardar o resultado anterior: ' || (j->'sorteios_anteriores')::text;
  assert j::text not like '%Caio%', 'histórico público vazou comprador';
  ok := false;
  begin perform count(*) from sorteios_historico; ok := true; exception when others then null; end;
  assert not ok, 'sorteios_historico não deve ser legível direto';
  reset role;
  msg := null;
  begin delete from sorteios_historico; exception when others then msg := sqlerrm; end;
  assert msg like 'O histórico de sorteios não pode%', 'histórico apagado: ' || coalesce(msg, 'sem erro');
  msg := null;
  begin update sorteios_historico set numero = 0; exception when others then msg := sqlerrm; end;
  assert msg like 'O histórico de sorteios não pode%', 'histórico alterado: ' || coalesce(msg, 'sem erro');
  set local role authenticated;
  assert (select encerrada_em is null from rifas where id = r2), 'rifa deveria estar reaberta';
  perform registrar_venda(r2, '{2}', vend2, 'Duda', 'dinheiro', null);
  res := sortear_proximo(r2);
  assert (res->>'ordem')::int = 1, 'sorteio após reset deveria voltar ao 1º prêmio: ' || res;

  -- excluir rifa
  msg := null;
  begin perform excluir_rifa(r2, 'errado'); exception when others then msg := sqlerrm; end;
  assert msg is not null, 'exclusão sem confirmação correta';
  perform excluir_rifa(r2, 'Outra');
  assert (select count(*) from rifas where id = r2) = 0, 'rifa deveria ter sido excluída';
  reset role;
  assert (select count(*) from vendas where rifa_id = r2) = 0, 'vendas da rifa excluída ficaram';

  -- ---------------------------------------------------------------- superadmin
  insert into auth.users (id, email) values (ue, 'super@teste.local');
  insert into superadmins (user_id) values (ue);
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', ue, 'role', 'authenticated')::text, true);
  assert (select count(*) from rifas where id = r) = 1, 'superadmin deveria ler a rifa';
  perform atualizar_rifa(r, 'Rifa Super', (select total_numeros from rifas where id = r));
  assert (select nome from rifas where id = r) = 'Rifa Super', 'superadmin deveria editar';
  assert (select papel from minhas_rifas() where id = r) = 'superadmin', 'papel superadmin';
  -- superadmin que também é colaborador recebe 'superadmin'
  reset role;
  insert into rifa_membros (rifa_id, user_id, papel) values (r, ue, 'colaborador');
  set local role authenticated;
  assert (select papel from minhas_rifas() where id = r) = 'superadmin', 'superadmin colaborador';
  assert (select count(*) from membros_rifa(r)) >= 1, 'superadmin vê membros';
  perform salvar_premiacao(r, '["1º"]'::jsonb);
  assert convidar_colaborador(r, 'estranho@teste.local') = 'convidado', 'superadmin convida';
  perform cancelar_convite(r, 'estranho@teste.local');
  perform remover_colaborador(r, uc);
  -- estranho (não membro, não superadmin) continua sem acesso
  perform set_config('request.jwt.claims', json_build_object('sub', uc, 'role', 'authenticated')::text, true);
  assert (select count(*) from rifas where id = r) = 0, 'estranho não lê';
  assert (select count(*) from minhas_rifas()) = 0, 'estranho sem rifas';
  msg := null;
  begin perform atualizar_rifa(r, 'X', 1); exception when others then msg := sqlerrm; end;
  assert msg = 'Você não tem acesso a esta rifa.', 'estranho edita: ' || coalesce(msg, 'sem erro');
  msg := null;
  begin perform eh_superadmin(); exception when others then msg := sqlerrm; end;
  assert msg is not null, 'eh_superadmin não deve ser chamável direto';
  msg := null;
  begin perform count(*) from superadmins; exception when others then msg := sqlerrm; end;
  assert msg is not null, 'tabela superadmins não deve ser legível';
  reset role;

  -- ---------------------------------------------------------------- convite por link
  insert into auth.users (id, email) values (uf, 'link@teste.local'), (ug, 'link2@teste.local');
  -- anon vê o nome da rifa antes do login; token inválido = null
  set local role anon;
  assert info_convite('nao-existe') is null, 'info_convite sem link deveria ser null';
  reset role;
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  msg := null;
  begin perform gerar_link_convite(r); exception when others then msg := sqlerrm; end;
  assert msg is not null, 'colaborador não gera link';
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  tok := gerar_link_convite(r);
  assert length(tok) = 32, 'token deveria ter 32 hex';
  assert link_convite(r) = tok, 'dono lê o link';
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  msg := null;
  begin perform convite_token from rifas where id = r; exception when others then msg := sqlerrm; end;
  assert msg is not null, 'colaborador não deve ler convite_token direto';
  msg := null;
  begin perform link_convite(r); exception when others then msg := sqlerrm; end;
  assert msg is not null, 'colaborador não usa link_convite';
  assert (select nome from rifas where id = r) is not null, 'colaborador ainda lê as outras colunas';
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  reset role;
  set local role anon;
  assert info_convite(tok)->>'rifa_nome' = (select nome from rifas where id = r), 'anon info_convite';
  msg := null;
  begin perform pedir_entrada(tok); exception when others then msg := sqlerrm; end;
  assert msg is not null, 'anon não pede entrada';
  reset role;
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', uf, 'role', 'authenticated')::text, true);
  msg := null;
  begin perform pedir_entrada('errado'); exception when others then msg := sqlerrm; end;
  assert msg = 'Link de convite inválido ou desativado.', 'token inválido: ' || coalesce(msg, 'sem erro');
  assert pedir_entrada(tok) = 'pedido', 'F pede entrada';
  assert pedir_entrada(tok) = 'pedido', 'pedido repetido não duplica';
  assert not eh_membro(r), 'pedido não vira membro sozinho';
  perform set_config('request.jwt.claims', json_build_object('sub', ug, 'role', 'authenticated')::text, true);
  assert pedir_entrada(tok) = 'pedido', 'G pede entrada';
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  assert pedir_entrada(tok) = 'ja_membro', 'membro recebe ja_membro';
  -- colaborador sem permissão não lista nem aprova
  msg := null;
  begin perform count(*) from pedidos_rifa(r); exception when others then msg := sqlerrm; end;
  assert msg = 'Você não pode aprovar pedidos nesta rifa.', 'não aprovador lista: ' || coalesce(msg, 'sem erro');
  msg := null;
  begin perform aprovar_pedido(r, uf); exception when others then msg := sqlerrm; end;
  assert msg is not null, 'não aprovador aprova';
  msg := null;
  begin perform definir_pode_aprovar(r, ub, true); exception when others then msg := sqlerrm; end;
  assert msg is not null, 'colaborador não se dá permissão';
  msg := null;
  begin perform count(*) from rifa_pedidos; exception when others then msg := sqlerrm; end;
  assert msg is not null, 'rifa_pedidos não deve ser legível direto';
  -- dono liga a permissão; dono não pode receber a chave
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  assert (select count(*) from pedidos_rifa(r)) = 2, 'dono vê 2 pedidos';
  perform definir_pode_aprovar(r, ub, true);
  assert (select m.pode_aprovar from membros_rifa(r) m where m.user_id = ub), 'membros_rifa mostra pode_aprovar';
  msg := null;
  begin perform definir_pode_aprovar(r, ua, true); exception when others then msg := sqlerrm; end;
  assert msg = 'Só colaboradores recebem essa permissão.', 'dono na chave: ' || coalesce(msg, 'sem erro');
  -- aprovador aprova F e recusa G
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  perform aprovar_pedido(r, uf);
  perform recusar_pedido(r, ug);
  assert (select count(*) from pedidos_rifa(r)) = 0, 'pedidos resolvidos';
  assert (select papel = 'colaborador' and not pode_aprovar from rifa_membros where rifa_id = r and user_id = uf),
    'F aprovado como colaborador sem permissão';
  assert not exists (select 1 from rifa_membros where rifa_id = r and user_id = ug), 'G recusado';
  -- trocar invalida o anterior e descarta pedidos; desativar desliga e descarta pedidos
  perform set_config('request.jwt.claims', json_build_object('sub', ug, 'role', 'authenticated')::text, true);
  assert pedir_entrada(tok) = 'pedido', 'G pede de novo';
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  msg := tok;
  tok := gerar_link_convite(r);
  assert tok <> msg and info_convite(msg) is null, 'trocar invalida o token antigo';
  assert info_convite(tok) is not null, 'token novo vale';
  assert (select count(*) from pedidos_rifa(r)) = 0, 'trocar apaga pedidos';
  perform set_config('request.jwt.claims', json_build_object('sub', ug, 'role', 'authenticated')::text, true);
  assert pedir_entrada(tok) = 'pedido', 'G pede pelo link novo';
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  perform desativar_link_convite(r);
  assert link_convite(r) is null, 'link desativado';
  assert (select count(*) from pedidos_rifa(r)) = 0, 'desativar apaga pedidos';
  -- convidar direto apaga o pedido da pessoa
  tok := gerar_link_convite(r);
  perform set_config('request.jwt.claims', json_build_object('sub', ug, 'role', 'authenticated')::text, true);
  assert pedir_entrada(tok) = 'pedido', 'G pede mais uma vez';
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  assert convidar_colaborador(r, 'link2@teste.local') = 'convidado', 'G convidado direto';
  reset role;
  update auth.users set email_confirmed_at = now() where id = ug;
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', ug, 'role', 'authenticated')::text, true);
  assert aceitar_convites() = 1, 'G aceita o convite';
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  assert (select count(*) from pedidos_rifa(r)) = 0, 'aceitar o convite apaga o pedido';
  reset role;

  raise notice 'TODOS OS TESTES PASSARAM';
end
$$;

rollback;
