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
  base int;
  base_nv int;
  base_rk int;
begin
  -- usuario de teste (rollback desfaz)
  insert into auth.users (id) values (u);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select count(*) into base from vendas;
  select count(*) into base_nv from numeros_vendidos;
  select count(*) into base_rk from ranking;
  insert into vendedores (nome) values ('Teste') returning id into vend;

  -- 321 e 0 recusados
  ok := false;
  begin perform registrar_venda('{321}', vend, 'X', 'dinheiro', null); ok := true; exception when others then null; end;
  assert not ok, 'numero 321 deveria ser recusado';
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

  -- lista vazia, nula ou com repetido recusada
  ok := false;
  begin perform registrar_venda('{}', vend, 'X', 'dinheiro', null); ok := true; exception when others then null; end;
  assert not ok, 'lista vazia deveria ser recusada';
  ok := false;
  begin perform registrar_venda(null, vend, 'X', 'dinheiro', null); ok := true; exception when others then null; end;
  assert not ok, 'lista nula deveria ser recusada';
  ok := false;
  begin perform registrar_venda('{3,3}', vend, 'X', 'dinheiro', null); ok := true; exception when others then null; end;
  assert not ok, 'numero repetido deveria ser recusado';

  -- lote valido grava 4 linhas (300 aceito)
  perform registrar_venda('{2,5,24,300}', vend, 'Ana', 'dinheiro', null);
  select count(*) into n from vendas;
  assert n = base + 4, 'esperava +4 vendas, tem ' || (n - base);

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
  assert n = base_rk + 1, 'anon deveria ler ranking (+1 vendedor)';
  select count(*) into n from numeros_vendidos;
  assert n = base_nv + 4, 'anon deveria ver +4 numeros vendidos';
  ok := false;
  begin delete from numeros_vendidos; ok := true; exception when others then null; end;
  assert not ok, 'anon nao deveria apagar via numeros_vendidos';
  ok := false;
  begin update numeros_vendidos set numero = 99; ok := true; exception when others then null; end;
  assert not ok, 'anon nao deveria alterar via numeros_vendidos';
  ok := false;
  begin insert into numeros_vendidos (numero) values (99); ok := true; exception when others then null; end;
  assert not ok, 'anon nao deveria inserir via numeros_vendidos';
  select count(*) into n from resultado;
  assert n >= 1, 'anon deveria ver o resultado';
  reset role;

  select count(*) into cols from information_schema.columns
    where table_schema = 'public' and table_name in ('ranking', 'numeros_vendidos', 'resultado')
      and column_name in ('comprador', 'comprovante_path');
  assert cols = 0, 'views publicas vazaram comprador/comprovante';

  raise notice 'TODOS OS TESTES PASSARAM';
end
$$;

rollback;
