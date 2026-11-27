-- 16 · Acesso do cliente em outro aparelho por link da barbearia (etapa 7h, parte 4).
-- O ADM gera, na ficha do cliente, um link de uso único que vale 24 horas; o site do cliente troca
-- o código por um acesso ao perfil. Só o hash do código fica guardado.

do $$
declare
  v_cliente uuid := pg_temp.cliente('scalabrini-barbieri', 1);
  v_cliente_aurora uuid := pg_temp.cliente('barbearia-aurora', 1);
  r jsonb;
  r2 jsonb;
  v_codigo text;
  v_antigo text;
  v_portal jsonb;
begin
  -- O ADM gera o link.
  perform pg_temp.site_da_barbearia('scalabrini-barbieri');
  perform pg_temp.como(pg_temp.adm_scalabrini());
  r := public.barberium_staff_customer_access_link(v_cliente);
  v_codigo := r ->> 'code';
  perform pg_temp.ok(v_codigo ~ '^[A-Za-z0-9_-]{32}$', 'o ADM gera um código de 32 letras, que cabe num endereço', v_codigo);
  perform pg_temp.ok((r ->> 'expires_at')::timestamptz between now() + interval '23 hours 59 minutes' and now() + interval '24 hours 1 minute',
                     'o link vence em 24 horas');
  perform pg_temp.ok(r ->> 'customer_name' is not null and r ->> 'barbershop_name' is not null, 'a resposta traz o nome do cliente e o da barbearia (para a mensagem)');
  perform pg_temp.sistema();
  perform pg_temp.igual((select count(*)::text from public.customer_access_links where token_hash = extensions.digest(v_codigo, 'sha256')), '1',
                        'o banco guarda só o hash do código');
  perform pg_temp.igual((select count(*)::text from information_schema.columns
                          where table_schema = 'public' and table_name = 'customer_access_links' and data_type in ('text', 'character varying')), '0',
                        'a tabela não tem onde guardar o código em texto');

  -- Quem pode gerar.
  perform pg_temp.como(pg_temp.barbeiro_scalabrini());
  perform pg_temp.erro(format('select public.barberium_staff_customer_access_link(%L)', v_cliente), 'Acesso exclusivo do ADM', 'barbeiro não gera link de acesso');
  perform pg_temp.site_da_barbearia('barbearia-aurora');
  perform pg_temp.como(pg_temp.adm_aurora());
  perform pg_temp.erro(format('select public.barberium_staff_customer_access_link(%L)', v_cliente), 'Cliente não encontrado', 'ADM de outra barbearia não gera link para cliente da Scalabrini');
  perform pg_temp.anonimo();
  perform pg_temp.erro(format('select public.barberium_staff_customer_access_link(%L)', v_cliente), 'permission denied', 'visitante não gera link de acesso');

  -- O cliente abre o link: vale uma vez e só na barbearia dele.
  perform pg_temp.erro(format('select public.barberium_customer_redeem_access_link(%L, %L)', 'barbearia-aurora', v_codigo), 'ACCESS_LINK_INVALID',
                       'o link da Scalabrini não abre perfil pela Aurora');
  r2 := public.barberium_customer_redeem_access_link('scalabrini-barbieri', v_codigo);
  perform pg_temp.igual(r2 -> 'customer' ->> 'id', v_cliente::text, 'o link abre o perfil do cliente certo');
  v_portal := public.barberium_get_customer_portal('scalabrini-barbieri', r2 ->> 'access_token');
  perform pg_temp.igual(v_portal -> 'customer' ->> 'id', v_cliente::text, 'o acesso entregue abre "Meus horários" do cliente');
  perform pg_temp.erro(format('select public.barberium_customer_redeem_access_link(%L, %L)', 'scalabrini-barbieri', v_codigo), 'ACCESS_LINK_INVALID',
                       'o mesmo link não abre de novo (uso único)');
  perform pg_temp.erro(format('select public.barberium_customer_redeem_access_link(%L, %L)', 'scalabrini-barbieri', 'codigo-que-nao-existe-0000000000'), 'ACCESS_LINK_INVALID',
                       'código inventado não abre nada');

  -- Link novo tira o valor do anterior; link vencido não abre.
  perform pg_temp.site_da_barbearia('scalabrini-barbieri');
  perform pg_temp.como(pg_temp.adm_scalabrini());
  v_antigo := public.barberium_staff_customer_access_link(v_cliente) ->> 'code';
  v_codigo := public.barberium_staff_customer_access_link(v_cliente) ->> 'code';
  perform pg_temp.anonimo();
  perform pg_temp.erro(format('select public.barberium_customer_redeem_access_link(%L, %L)', 'scalabrini-barbieri', v_antigo), 'ACCESS_LINK_INVALID',
                       'gerar um link novo tira o valor do anterior ainda não usado');
  perform pg_temp.sistema();
  update public.customer_access_links set expires_at = now() - interval '1 minute' where token_hash = extensions.digest(v_codigo, 'sha256');
  perform pg_temp.anonimo();
  perform pg_temp.erro(format('select public.barberium_customer_redeem_access_link(%L, %L)', 'scalabrini-barbieri', v_codigo), 'ACCESS_LINK_INVALID',
                       'link vencido (mais de 24 horas) não abre');

  -- O acesso dos outros aparelhos continua; a tabela é fechada.
  perform pg_temp.sistema();
  perform pg_temp.ok((select count(*) from public.customer_access_tokens where customer_id = v_cliente and revoked_at is null) >= 1,
                     'abrir pelo link não tira o acesso dos outros aparelhos');
  perform pg_temp.ok(not has_table_privilege('anon', 'public.customer_access_links', 'SELECT') and not has_table_privilege('authenticated', 'public.customer_access_links', 'SELECT'),
                     'ninguém lê a tabela de links direto (só pelas funções)');
  perform pg_temp.ok(v_cliente_aurora is not null, 'dados fictícios com cliente na Aurora');
end $$;
