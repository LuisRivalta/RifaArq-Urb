-- Lote da Sorte: testes do schema. Rodar DEPOIS de schema.sql. Termina em ROLLBACK (nada fica).
begin;

do $$
declare
  u uuid := gen_random_uuid();
  vend bigint;
  ok boolean;
  msg text;
  n int;
  cols int;
begin
  -- usuario de teste (rollback desfaz)
  insert into auth.users (id) values (u);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  set local role authenticated;

  insert into vendedores (nome) values ('Teste') returning id into vend;

  -- 271 e 0 recusados
  ok := false;
  begin perform registrar_venda('{271}', vend, 'X', 'dinheiro', null); ok := true; exception when others then null; end;
  assert not ok, 'numero 271 deveria ser recusado';
  ok := false;
  begin perform registrar_venda('{0}', vend, 'X', 'dinheiro', null); ok := true; exception when others then null; end;
  assert not ok, 'numero 0 deveria ser recusado';

  -- pix sem comprovante / dinheiro com comprovante recusados
  ok := false;
  begin perform registrar_venda('{1}', vend, 'X', 'pix', null); ok := true; exception when others then null; end;
  assert not ok, 'pix sem comprovante deveria ser recusado';
  ok := false;
  begin perform registrar_venda('{1}', vend, 'X', 'dinheiro', 'a.pdf'); ok := true; exception when others then null; end;
  assert not ok, 'dinheiro com comprovante deveria ser recusado';

  -- lote valido grava 3 linhas
  perform registrar_venda('{2,5,24}', vend, 'Ana', 'dinheiro', null);
  select count(*) into n from vendas;
  assert n = 3, 'esperava 3 vendas, tem ' || n;

  -- lote com numero ja vendido: falha, mensagem cita 5, o 7 nao fica
  msg := null;
  begin perform registrar_venda('{7,5}', vend, 'Beto', 'dinheiro', null); exception when others then msg := sqlerrm; end;
  assert msg is not null and msg like '%5%', 'mensagem deveria citar 5: ' || coalesce(msg, 'sem erro');
  assert not exists (select 1 from vendas where numero = 7), 'numero 7 nao deveria ter sido gravado';

  -- segundo sorteio recusado; venda sorteada nao pode ser apagada
  insert into sorteios (venda_id) select id from vendas where numero = 2;
  ok := false;
  begin insert into sorteios (venda_id) select id from vendas where numero = 5; ok := true; exception when others then null; end;
  assert not ok, 'segundo sorteio deveria ser recusado';
  ok := false;
  begin delete from vendas where numero = 2; ok := true; exception when others then null; end;
  assert not ok, 'venda sorteada nao deveria ser apagada';

  -- anon: sem acesso as tabelas, com acesso as views
  reset role;
  set local role anon;
  ok := false;
  begin perform count(*) from vendas; ok := true; exception when others then null; end;
  assert not ok, 'anon nao deveria ler vendas';
  ok := false;
  begin perform count(*) from sorteios; ok := true; exception when others then null; end;
  assert not ok, 'anon nao deveria ler sorteios';
  select count(*) into n from ranking;
  assert n >= 1, 'anon deveria ler ranking';
  select count(*) into n from numeros_vendidos;
  assert n = 3, 'anon deveria ver 3 numeros vendidos';
  select count(*) into n from resultado;
  assert n = 1, 'anon deveria ver o resultado';
  reset role;

  select count(*) into cols from information_schema.columns
    where table_schema = 'public' and table_name in ('ranking', 'numeros_vendidos', 'resultado')
      and column_name in ('comprador', 'comprovante_path');
  assert cols = 0, 'views publicas vazaram comprador/comprovante';

  raise notice 'TODOS OS TESTES PASSARAM';
end
$$;

rollback;
