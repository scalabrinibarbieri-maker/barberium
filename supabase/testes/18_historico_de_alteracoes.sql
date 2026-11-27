-- 18 · Histórico de alterações (etapa 8, parte 2).
-- Mudanças em dinheiro, estorno, cancelamento de concluído, estoque, permissões, configurações e
-- preços ficam em barberium.audit_log (quem, quando, antes → depois); só o dono do Barberium vê.
-- Este arquivo roda numa transação só: cada parte usa um registro diferente, porque mudanças
-- no mesmo registro dentro da mesma chamada ao banco viram uma linha só (de propósito).

do $$
declare
  v_u uuid := pg_temp.unidade('scalabrini-barbieri');
  v_b uuid := pg_temp.barbearia('scalabrini-barbieri');
  v_vini uuid := pg_temp.profissional('scalabrini-barbieri', 'vinicius-nunes');
  v_corte uuid := pg_temp.servico('scalabrini-barbieri', 'corte');
  v_dia date := pg_temp.dia_util(25);
  v_barba uuid;
  v_sobrancelha uuid;
  v_pezinho uuid;
  v_links jsonb;
  v_prod uuid;
  v_settings jsonb;
  a1 uuid;
  -- Os dados fictícios, gravados depois das migrations, já deixam linhas no histórico: o teste
  -- olha só as que ele mesmo fizer.
  v_inicio bigint;
  r jsonb;
  s jsonb;
  linha record;
begin
  perform pg_temp.sistema();
  select coalesce(max(id), 0) into v_inicio from barberium.audit_log;
  select id into v_barba from public.services where unit_id = v_u and name = 'Barba Tradizionale';
  select id into v_sobrancelha from public.services where unit_id = v_u and name = 'Sobrancelha' and service_kind = 'service';
  select id into v_pezinho from public.services where unit_id = v_u and name = 'Pezinho Detalhes';

  -- 1. Preço de um serviço pelo cadastro (Ajustes → Serviços).
  perform pg_temp.site_da_barbearia('scalabrini-barbieri');
  perform pg_temp.como(pg_temp.adm_scalabrini());
  select x into s from jsonb_array_elements(public.barberium_staff_service_settings(v_u) -> 'services') x where (x->>'id')::uuid = v_barba;
  select jsonb_agg(jsonb_build_object('professional_id', l->>'professional_id', 'linked', (l->>'linked')::boolean,
                                      'custom_price_cents', l->'custom_price_cents', 'custom_duration_min', l->'custom_duration_min'))
    into v_links from jsonb_array_elements(s -> 'professional_links') l;
  perform public.barberium_staff_save_catalog_item(v_barba, v_u, 'service', 'Barba Tradizionale', s->>'description', 8000, 45, s->>'image_path', 2, v_links,
                                                   array[v_sobrancelha, v_pezinho], '{}', null);
  perform pg_temp.sistema();
  select * into linha from barberium.audit_log where id > v_inicio and tabela = 'services' and registro_id = v_barba::text;
  perform pg_temp.igual(format('%s %s %s %s → %s', linha.categoria, linha.operacao, linha.quem, linha.antes ->> 'price_cents', linha.depois ->> 'price_cents'),
                        'precos alterou adm.scalabrini@example.com 7500 → 8000', 'preço do serviço: quem mudou, o valor antes e depois');
  perform pg_temp.igual(linha.barbershop_id::text, v_b::text, 'a linha diz a barbearia');
  -- O editor também troca o texto da duração ("35–45 min" → "45 min"): é o que ele já fazia, e o histórico mostra.
  perform pg_temp.igual((select string_agg(k, ',' order by k) from jsonb_object_keys(linha.antes) k), 'duration_label,price_cents',
                        'só o que mudou entra (data de atualização e o resto ficam de fora)');
  perform pg_temp.igual((select count(*)::text from barberium.audit_log where id > v_inicio and tabela in ('service_addons', 'professional_services')), '0',
                        'adicionais desligados e religados na mesma gravação, sem mudar nada: nenhuma linha');

  -- 2. Permissões de um profissional.
  -- Como a tela manda: todas as permissões, com uma trocada.
  select coalesce(permissions, '{}'::jsonb) into v_settings from public.professional_permissions where professional_id = v_vini;
  v_settings := coalesce(v_settings, '{}'::jsonb) || jsonb_build_object('sell_products', not coalesce((v_settings ->> 'sell_products')::boolean, false));
  perform pg_temp.como(pg_temp.adm_scalabrini());
  perform public.barberium_staff_set_permissions(v_vini, v_settings);
  perform pg_temp.sistema();
  select * into linha from barberium.audit_log where id > v_inicio and tabela = 'professional_permissions';
  perform pg_temp.ok(linha.categoria = 'permissoes' and linha.depois -> 'permissions.sell_products' = v_settings -> 'sell_products'
                     and (select count(*) from jsonb_object_keys(linha.depois)) = 1,
                     'permissão trocada no profissional: só ela aparece, campo por campo', linha.depois::text);

  -- 3. Configuração da unidade (manutenção do site do cliente).
  select to_jsonb(u) into v_settings from public.units u where id = v_u;
  perform pg_temp.como(pg_temp.adm_scalabrini());
  perform public.barberium_staff_save_unit(v_u, v_settings ->> 'name', v_settings ->> 'city', v_settings ->> 'state', v_settings ->> 'whatsapp',
    v_settings ->> 'maps_url', true,
    jsonb_build_object('client_maintenance_mode', not coalesce((v_settings -> 'settings' ->> 'client_maintenance_mode')::boolean, true)));
  perform pg_temp.sistema();
  select * into linha from barberium.audit_log where id > v_inicio and tabela = 'units';
  perform pg_temp.ok(linha.categoria = 'configuracoes' and linha.depois ? 'settings.client_maintenance_mode' and linha.antes ? 'settings.client_maintenance_mode',
                     'manutenção do site ligada/desligada fica no histórico de configurações', coalesce(linha.antes::text, '-') || ' → ' || coalesce(linha.depois::text, '-'));

  -- 4. Concluir (pagamento novo não entra) e cancelar o concluído com estorno.
  perform pg_temp.como(pg_temp.adm_scalabrini());
  a1 := (public.barberium_staff_create_appointment_v12_21(pg_temp.cliente('scalabrini-barbieri', 3), null, null, v_vini, v_corte, '{}', '{}', v_dia, '09:00', false, null, null) ->> 'appointment_id')::uuid;
  perform public.barberium_staff_complete_appointment(a1, '[{"method":"pix","amount_cents":9000}]', 0, null, null);
  perform pg_temp.sistema();
  perform pg_temp.igual((select count(*)::text from barberium.audit_log where id > v_inicio and tabela in ('appointments', 'appointment_payments', 'finance_refunds')), '0',
                        'atendimento novo, concluído e pago: nada no histórico (é o dia a dia)');
  perform pg_temp.como(pg_temp.adm_scalabrini());
  perform public.barberium_staff_cancel_completed_appointment_v12_23(a1, 'cliente desistiu', 'regular', true, 'pix');
  perform pg_temp.sistema();
  perform pg_temp.igual((select string_agg(categoria || ' ' || operacao || ' ' || rotulo, '; ' order by categoria) from barberium.audit_log
                          where id > v_inicio and tabela in ('appointments', 'finance_refunds')),
                        'cancelamento alterou atendimento concluído; estorno criou estorno', 'cancelar um concluído com estorno: o cancelamento e o estorno ficam no histórico');
  perform pg_temp.igual((select depois ->> 'amount_cents' from barberium.audit_log where id > v_inicio and tabela = 'finance_refunds'), '9000', 'o estorno mostra o valor');

  -- 5. Estoque: produto novo e entrada de estoque entram; venda não.
  perform pg_temp.como(pg_temp.adm_scalabrini());
  v_prod := (public.barberium_staff_save_product(null, 'Pomada Histórico', 'Finalizadores', 'teste', null, null, null, 1000, 3000, 0, true, 0) ->> 'product_id')::uuid;
  perform public.barberium_staff_adjust_product_stock(v_prod, v_u, 5, 'purchase', 'compra teste', 1000);
  perform pg_temp.sistema();
  perform pg_temp.igual((select string_agg(rotulo || ' ' || operacao, '; ' order by rotulo) from barberium.audit_log where id > v_inicio and categoria = 'estoque'),
                        'movimento de estoque criou; produto criou', 'produto novo e entrada de estoque ficam no histórico');

  -- 6. Mudança feita pelo sistema (SQL Editor, tarefa agendada) e mudança que não muda nada.
  update public.professionals set settings = coalesce(settings, '{}'::jsonb) || '{"teste_do_historico": 1}' where id = v_vini;
  update public.services set updated_at = now() where id = v_corte;
  perform pg_temp.igual((select quem || ' ' || categoria from barberium.audit_log where id > v_inicio and tabela = 'professionals'), 'sistema configuracoes',
                        'mudança fora de um login aparece como "sistema"');
  perform pg_temp.igual((select count(*)::text from barberium.audit_log where id > v_inicio and tabela = 'services' and registro_id = v_corte::text), '0',
                        'gravar sem mudar nada (só a data de atualização) não entra');

  -- 7. Quem vê: só o dono do Barberium, com filtros.
  perform pg_temp.como(pg_temp.dono_barberium());
  r := public.barberium_platform_audit_log(null, null, 30);
  perform pg_temp.ok(jsonb_array_length(r) >= 7 and (r -> 0 ->> 'barbershop_slug') = 'scalabrini-barbieri', 'o dono do Barberium vê o histórico, com a barbearia', jsonb_array_length(r)::text);
  r := public.barberium_platform_audit_log('scalabrini-barbieri', 'estorno', 30);
  perform pg_temp.igual(jsonb_array_length(r)::text, '1', 'filtro por barbearia e categoria');
  r := public.barberium_platform_audit_log('barbearia-aurora', null, 30);
  perform pg_temp.ok(not exists (select 1 from jsonb_array_elements(r) x where x->>'barbershop_slug' is distinct from 'barbearia-aurora'),
                     'filtro de outra barbearia: só linhas dela');
  perform pg_temp.como(pg_temp.adm_scalabrini());
  perform pg_temp.erro('select public.barberium_platform_audit_log(null, null, 30)', 'Acesso somente para o dono do Barberium', 'ADM da barbearia não vê o histórico (decisão do dono)');
  perform pg_temp.anonimo();
  perform pg_temp.erro('select public.barberium_platform_audit_log(null, null, 30)', 'permission denied', 'visitante não vê o histórico');
  perform pg_temp.sistema();
  perform pg_temp.ok(not has_table_privilege('authenticated', 'barberium.audit_log', 'SELECT') and not has_table_privilege('anon', 'barberium.audit_log', 'SELECT'),
                     'ninguém lê a tabela do histórico direto');
end $$;
