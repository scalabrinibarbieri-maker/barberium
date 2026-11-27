-- 14 · Site do cliente (etapa 7h).
-- Parte 1: o catálogo diz se a unidade está em manutenção (unit.maintenance), com a mesma regra
-- que faz o banco recusar agendar (barberium.unidade_em_manutencao). O site só obedece.
-- Parte 2: "Nome ao selecionar" (o nome em italiano ao escolher o serviço) é um dado do serviço.

do $$
declare
  v_unidade uuid := pg_temp.unidade('scalabrini-barbieri');
  v_antes jsonb;
  r jsonb;
  v_casos text := '';
  c record;
begin
  perform pg_temp.sistema();
  select settings into v_antes from public.units where id = v_unidade;
  for c in select * from (values (1, 'sem a chave', null::jsonb), (2, 'nula', 'null'::jsonb), (3, 'true', 'true'::jsonb), (4, 'false', 'false'::jsonb), (5, 'texto "false"', '"false"'::jsonb)) x(n, nome, valor) order by n loop
    perform pg_temp.sistema();
    update public.units set settings = case when c.valor is null then settings - 'client_maintenance_mode'
                                            else jsonb_set(settings, '{client_maintenance_mode}', c.valor) end
    where id = v_unidade;
    perform pg_temp.anonimo();
    r := public.barberium_get_catalog('scalabrini-barbieri', 'braganca-paulista');
    perform pg_temp.sistema();
    v_casos := v_casos || format('%s=%s%s ', c.nome, r -> 'unit' ->> 'maintenance',
      case when (r -> 'unit' ->> 'maintenance')::boolean = barberium.unidade_em_manutencao((select settings from public.units where id = v_unidade)) then '' else '(DIFERENTE do banco)' end);
  end loop;
  perform pg_temp.igual(btrim(v_casos), 'sem a chave=true nula=true true=true false=false texto "false"=false',
                        'catálogo: unit.maintenance segue a regra do banco (sem a chave ou nula = ligada; só false abre)');

  -- O resto do catálogo não muda: as mesmas partes, e as configurações da unidade inteiras.
  perform pg_temp.sistema();
  update public.units set settings = v_antes where id = v_unidade;
  perform pg_temp.anonimo();
  r := public.barberium_get_catalog('scalabrini-barbieri', 'braganca-paulista');
  perform pg_temp.igual((select string_agg(k, ',' order by k) from jsonb_object_keys(r) k), 'barbershop,professionals,services,unit', 'catálogo: as mesmas 4 partes');
  perform pg_temp.igual((select string_agg(k, ',' order by k) from jsonb_object_keys(r -> 'unit') k),
                        'city,id,maintenance,maps_url,name,settings,slug,state,whatsapp', 'catálogo: a unidade ganha só "maintenance"');
  perform pg_temp.sistema();
  perform pg_temp.igual((r -> 'unit' -> 'settings')::text, v_antes::text, 'catálogo: as configurações da unidade vêm inteiras, como antes');
end $$;

-- Parte 2: nome ao selecionar. A Scalabrini vem com os nomes que a lista fixa do site dava; a
-- Aurora, sem nenhum. O ADM muda pelo cadastro do serviço.
do $$
declare
  r jsonb;
  v_u uuid := pg_temp.unidade('scalabrini-barbieri');
  v_vini uuid := pg_temp.profissional('scalabrini-barbieri', 'vinicius-nunes');
  v_sid uuid; v_addon uuid;
  v_links jsonb;
  v_nome text;
begin
  perform pg_temp.anonimo();
  r := public.barberium_get_catalog('scalabrini-barbieri', 'braganca-paulista');
  perform pg_temp.igual((select string_agg(format('%s → %s', x->>'name', coalesce(x->>'name_on_select', '-')), '; ' order by x->>'name') from jsonb_array_elements(r -> 'services') x),
    'Barba Express → -; Barba Tradizionale → -; Barboterapia → Trattamento Barba; Cabeça Raspada → Testa Rasata; Combo Corte + Barba → Combo Taglio + Barba; '
    || 'Combo Corte + Barboterapia → Combo Taglio + Trattamento Barba; Corte → Taglio; Corte + Barba + Sobrancelha → Taglio + Barba + Sopracciglia; '
    || 'Corte + Barba Express → Taglio + Barba Express; Pezinho Detalhes → Rifinitura Contorni; Sobrancelha → Sopracciglia',
    'Scalabrini: cada serviço e combo com o nome em italiano da lista antiga do site (os que não mudam ficam sem)');
  perform pg_temp.site_da_barbearia('barbearia-aurora');
  r := public.barberium_get_catalog('barbearia-aurora', 'centro');
  perform pg_temp.igual((select count(*)::text from jsonb_array_elements(r -> 'services') x where x->>'name_on_select' is not null), '0',
    'Aurora: nenhum serviço com nome ao selecionar (outras barbearias começam sem)');

  -- O ADM cria, muda, mantém e tira o nome pelo cadastro do serviço.
  perform pg_temp.site_da_barbearia('scalabrini-barbieri');
  perform pg_temp.como(pg_temp.adm_scalabrini());
  v_links := jsonb_build_array(jsonb_build_object('professional_id', v_vini, 'linked', true));
  v_sid := (public.barberium_staff_save_catalog_item(null, v_u, 'service', 'Corte Especial', null, 10000, 40, null, 90, v_links, '{}', '{}', '  Taglio Speciale  ') ->> 'service_id')::uuid;
  r := public.barberium_staff_service_settings(v_u);
  perform pg_temp.igual((select x->>'name_on_select' from jsonb_array_elements(r -> 'services') x where (x->>'id')::uuid = v_sid), 'Taglio Speciale',
    'serviço novo com nome ao selecionar (sem os espaços das pontas), visto em Ajustes → Serviços');
  perform pg_temp.anonimo();
  r := public.barberium_get_catalog('scalabrini-barbieri', 'braganca-paulista');
  perform pg_temp.igual((select x->>'name_on_select' from jsonb_array_elements(r -> 'services') x where (x->>'id')::uuid = v_sid), 'Taglio Speciale', 'o site recebe o nome no catálogo');

  perform pg_temp.como(pg_temp.adm_scalabrini());
  -- Como o site antigo chama (sem o campo): o nome continua.
  perform public.barberium_staff_save_catalog_item(p_service_id => v_sid, p_unit_id => v_u, p_kind => 'service', p_name => 'Corte Especial', p_description => null,
    p_price_cents => 11000, p_duration_min => 40, p_image_path => null, p_sort_order => 90, p_professional_links => v_links, p_addon_service_ids => '{}', p_component_service_ids => '{}');
  perform pg_temp.sistema();
  perform pg_temp.igual((select coalesce(settings ->> 'name_on_select', '-') || ' / ' || price_cents from public.services where id = v_sid), 'Taglio Speciale / 11000',
    'salvar sem o campo (como o site de antes) muda o resto e não apaga o nome');
  perform pg_temp.como(pg_temp.adm_scalabrini());
  perform public.barberium_staff_save_catalog_item(v_sid, v_u, 'service', 'Corte Especial', null, 11000, 40, null, 90, v_links, '{}', '{}', '');
  perform pg_temp.sistema();
  perform pg_temp.ok(not (select settings ? 'name_on_select' from public.services where id = v_sid), 'campo vazio tira o nome ao selecionar');
  perform pg_temp.como(pg_temp.adm_scalabrini());
  perform pg_temp.erro(format($q$select public.barberium_staff_save_catalog_item(%L, %L, 'service', 'Corte Especial', null, 11000, 40, null, 90, %L, '{}', '{}', %L)$q$,
      v_sid, v_u, v_links, repeat('a', 61)), 'até 60 letras', 'nome ao selecionar com mais de 60 letras é recusado');

  -- Adicional não tem nome ao selecionar (o site não mostra).
  v_addon := (public.barberium_staff_save_catalog_item(null, v_u, 'addon', 'Toalha Quente', null, 1000, 10, null, 91, v_links, '{}', '{}', 'Asciugamano') ->> 'service_id')::uuid;
  perform pg_temp.sistema();
  perform pg_temp.ok(not (select settings ? 'name_on_select' from public.services where id = v_addon), 'adicional não guarda nome ao selecionar');

  -- Quem pode: ADM sim; barbeiro e visitante não.
  perform pg_temp.como(pg_temp.barbeiro_scalabrini());
  perform pg_temp.erro(format($q$select public.barberium_staff_save_catalog_item(%L, %L, 'service', 'Corte Especial', null, 11000, 40, null, 90, %L, '{}', '{}', 'X')$q$, v_sid, v_u, v_links),
                       'Acesso somente para ADM', 'barbeiro não muda o nome ao selecionar');
  perform pg_temp.anonimo();
  perform pg_temp.erro(format($q$select public.barberium_staff_save_catalog_item(%L, %L, 'service', 'Corte Especial', null, 11000, 40, null, 90, %L, '{}', '{}', 'X')$q$, v_sid, v_u, v_links),
                       'permission denied', 'visitante não chama a função de salvar serviço');
  perform pg_temp.sistema();
  perform pg_temp.igual((select string_agg(pg_get_function_identity_arguments(p.oid), ' | ') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                         where n.nspname = 'public' and p.proname = 'barberium_staff_save_catalog_item'),
    'p_service_id uuid, p_unit_id uuid, p_kind text, p_name text, p_description text, p_price_cents integer, p_duration_min integer, p_image_path text, p_sort_order integer, p_professional_links jsonb, p_addon_service_ids uuid[], p_component_service_ids uuid[], p_name_on_select text',
    'uma só função de salvar serviço (a antiga saiu), com o campo novo no fim');
end $$;
