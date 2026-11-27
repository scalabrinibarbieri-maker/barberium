-- 17 · Registro de erros (etapa 8, parte 1).
-- As páginas mandam os erros inesperados para barberium_report_error; o banco guarda um registro
-- por dia/área/barbearia/código/página, sem dado de cliente, e o dono do Barberium vê no painel.

do $$
declare
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  r jsonb;
  e record;
begin
  perform pg_temp.anonimo();
  perform public.barberium_report_error('cliente', 'scalabrini-barbieri', 'js', '', 0, 'ABC123',
    'TypeError: x is undefined (cliente ana.souza@gmail.com, tel +55 (11) 98888-7777, id 3f2b8c1e-1d2a-4b5c-9d8e-7f6a5b4c3d2e, token AbCdEfGhIjKlMnOpQrStUvWxYz012345)',
    '/?acesso=AbCdEfGhIjKlMnOpQrStUvWx&barbearia=x#topo', '3255ae4', 'Chrome 131 Android');
  perform pg_temp.sistema();
  select * into e from barberium.error_log where codigo = 'ABC123';
  perform pg_temp.igual(e.mensagem, 'TypeError: x is undefined (cliente [e-mail], tel [número], id [id], token [código])',
                        'a mensagem fica sem e-mail, telefone, id e código');
  perform pg_temp.igual(e.pagina, '/', 'a página fica só com o caminho (sem o que vem depois do "?" ou do "#")');
  perform pg_temp.igual(format('%s %s %s %s %s', e.area, e.tipo, e.dia = v_hoje, e.vezes, e.barbershop_id = pg_temp.barbearia('scalabrini-barbieri')),
                        'cliente js t 1 t', 'registro do dia com a área, o tipo e a barbearia do endereço');

  -- O mesmo erro de novo soma; em outra página, outro registro.
  perform pg_temp.anonimo();
  perform public.barberium_report_error('cliente', 'scalabrini-barbieri', 'js', '', 0, 'ABC123', 'TypeError: x is undefined', '/', '3255ae4', 'Safari 18 iOS');
  perform public.barberium_report_error('cliente', 'scalabrini-barbieri', 'js', '', 0, 'ABC123', 'TypeError: x is undefined', '/outra', '3255ae4', 'Safari 18 iOS');
  perform pg_temp.sistema();
  perform pg_temp.igual((select string_agg(pagina || ' ' || vezes || ' ' || navegador, '; ' order by pagina) from barberium.error_log where codigo = 'ABC123'),
                        '/ 2 Safari 18 iOS; /outra 1 Safari 18 iOS', 'o mesmo erro na mesma página soma "vezes"; em outra página é outro registro');

  -- Fora do formato: não guarda e não dá erro.
  perform pg_temp.anonimo();
  perform public.barberium_report_error('outra-area', null, 'js', null, null, 'ZZZ999', 'x', null, null, null);
  perform public.barberium_report_error('equipe', null, 'qualquer', null, null, 'ZZZ998', 'x', null, null, null);
  perform public.barberium_report_error('equipe', null, 'js', null, null, 'ZZZ997', '', null, null, null);
  perform public.barberium_report_error(null, null, null, null, null, null, null, null, null, null);
  perform pg_temp.sistema();
  perform pg_temp.igual((select count(*)::text from barberium.error_log where codigo in ('ZZZ999', 'ZZZ998', 'ZZZ997')), '0',
                        'área, tipo ou mensagem fora do formato: nada é guardado e nada dá erro');

  -- Código fora do formato: o banco faz um; mensagem longa é cortada; barbearia desconhecida fica vazia.
  perform pg_temp.anonimo();
  perform public.barberium_report_error('equipe', 'nao-existe', 'chamada', 'barberium_staff_dashboard', 500, 'e-12', repeat('falhou ', 100), '/equipe/', 'x', 'y');
  perform pg_temp.sistema();
  select * into e from barberium.error_log where chamada = 'barberium_staff_dashboard';
  perform pg_temp.ok(e.codigo ~ '^[A-Z0-9]{6}$' and length(e.mensagem) <= 300 and e.barbershop_id is null and e.status = 500,
                     'código feito pelo banco, mensagem até 300 letras, barbearia desconhecida fica vazia', e.codigo);

  -- Teto de 5.000 registros novos por dia; repetições continuam somando.
  insert into barberium.error_log (dia, area, tipo, codigo, mensagem, pagina)
  select v_hoje, 'cliente', 'js', 'T' || lpad(i::text, 5, '0'), 'enchendo', '/' from generate_series(1, 5000) i;
  perform pg_temp.anonimo();
  perform public.barberium_report_error('cliente', null, 'js', '', 0, 'NOVO01', 'erro novo depois do teto', '/', '', '');
  perform public.barberium_report_error('cliente', 'scalabrini-barbieri', 'js', '', 0, 'ABC123', 'TypeError: x is undefined', '/', '', '');
  perform pg_temp.sistema();
  perform pg_temp.ok(not exists (select 1 from barberium.error_log where codigo = 'NOVO01')
                     and (select vezes from barberium.error_log where codigo = 'ABC123' and pagina = '/') = 3,
                     'com 5.000 registros no dia, erro novo é ignorado e o que já existe continua somando');
  delete from barberium.error_log where codigo like 'T%' and mensagem = 'enchendo';

  -- Registros de mais de 90 dias saem quando entra um novo.
  insert into barberium.error_log (dia, area, tipo, codigo, mensagem) values (v_hoje - 91, 'cliente', 'js', 'VELHO1', 'antigo');
  perform pg_temp.anonimo();
  perform public.barberium_report_error('painel', null, 'rede', '', 0, 'NOVO02', 'Failed to fetch', '/painel/', '', '');
  perform pg_temp.sistema();
  perform pg_temp.ok(not exists (select 1 from barberium.error_log where codigo = 'VELHO1') and exists (select 1 from barberium.error_log where codigo = 'NOVO02'),
                     'registro de mais de 90 dias sai quando entra um novo');

  -- Quem vê: o dono do Barberium, pelo painel. Ninguém lê a tabela direto.
  perform pg_temp.como(pg_temp.dono_barberium());
  r := public.barberium_platform_error_log(7);
  perform pg_temp.ok(jsonb_array_length(r) >= 3 and exists (select 1 from jsonb_array_elements(r) x where x->>'codigo' = 'ABC123' and x->>'barbershop_slug' = 'scalabrini-barbieri'),
                     'o dono do Barberium vê os erros no painel, com a barbearia');
  perform pg_temp.site_da_barbearia('scalabrini-barbieri');
  perform pg_temp.como(pg_temp.adm_scalabrini());
  perform pg_temp.erro('select public.barberium_platform_error_log(7)', 'Acesso somente para o dono do Barberium', 'ADM de barbearia não vê o registro de erros');
  perform pg_temp.anonimo();
  perform pg_temp.erro('select public.barberium_platform_error_log(7)', 'permission denied', 'visitante não vê o registro de erros');
  perform pg_temp.sistema();
  perform pg_temp.ok(not has_schema_privilege('anon', 'barberium', 'USAGE') and not has_table_privilege('authenticated', 'barberium.error_log', 'SELECT'),
                     'ninguém lê a tabela de erros direto');
end $$;
