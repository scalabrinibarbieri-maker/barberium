-- 15 · Preço dos adicionais ao salvar o serviço (etapa 7h, parte 3).
-- Salvar um serviço em Ajustes → Serviços mantém o preço e a duração dos adicionais que ele já
-- tinha (antes: voltavam ao preço cheio do adicional). Adicional novo, ou tirado e posto de volta,
-- entra com o preço do adicional. Salvar um adicional leva o preço aos serviços só quando ele muda.

do $$
declare
  v_u uuid := pg_temp.unidade('scalabrini-barbieri');
  v_aurora uuid := 'd086f4b3-ae4e-4e3d-b9d5-0c0568120bb0';
  v_sobrancelha_aurora uuid := 'fe78ed03-c5c2-4774-b86c-aa8cb2956acf';
  v_barba uuid;
  v_sobrancelha uuid;
  v_pezinho uuid;
  v_express uuid;
  v_links jsonb;
  r jsonb;
  s jsonb;
  -- Os adicionais de um serviço, como "nome preço/duração", na ordem em que aparecem.
  adicionais text;
begin
  perform pg_temp.sistema();
  select id into v_barba from public.services where unit_id = v_u and name = 'Barba Tradizionale';
  select id into v_sobrancelha from public.services where unit_id = v_u and name = 'Sobrancelha' and service_kind = 'service';
  select id into v_pezinho from public.services where unit_id = v_u and name = 'Pezinho Detalhes';
  select id into v_express from public.services where unit_id = v_u and name = 'Barba Express';
  perform pg_temp.igual((select string_agg(format('%s %s/%s', a.name, sa.addon_price_cents, sa.addon_duration_min), '; ' order by sa.sort_order)
                         from public.service_addons sa join public.services a on a.id = sa.addon_service_id where sa.base_service_id = v_barba and sa.is_active),
    'Sobrancelha 1500/10; Pezinho Detalhes 2500/10', 'ponto de partida: na Barba Tradizionale, a Sobrancelha custa R$ 15 (sozinha, R$ 20)');

  -- Como o site manda: os mesmos vínculos de profissional e os adicionais marcados.
  perform pg_temp.site_da_barbearia('scalabrini-barbieri');
  perform pg_temp.como(pg_temp.adm_scalabrini());
  select x into s from jsonb_array_elements(public.barberium_staff_service_settings(v_u) -> 'services') x where (x->>'id')::uuid = v_barba;
  select jsonb_agg(jsonb_build_object('professional_id', l->>'professional_id', 'linked', (l->>'linked')::boolean,
                                      'custom_price_cents', l->'custom_price_cents', 'custom_duration_min', l->'custom_duration_min'))
    into v_links from jsonb_array_elements(s -> 'professional_links') l;

  -- 1. Salvar sem mudar nada (por exemplo, para trocar a foto).
  perform public.barberium_staff_save_catalog_item(v_barba, v_u, 'service', 'Barba Tradizionale', s->>'description', 7500, 45, s->>'image_path', 2, v_links,
                                                   array[v_sobrancelha, v_pezinho], '{}', null);
  perform pg_temp.sistema();
  adicionais := (select string_agg(format('%s %s/%s', a.name, sa.addon_price_cents, sa.addon_duration_min), '; ' order by sa.sort_order)
                 from public.service_addons sa join public.services a on a.id = sa.addon_service_id where sa.base_service_id = v_barba and sa.is_active);
  perform pg_temp.igual(adicionais, 'Sobrancelha 1500/10; Pezinho Detalhes 2500/10', 'salvar o serviço sem mudar nada mantém o preço dos adicionais (R$ 15 continua R$ 15)');
  perform pg_temp.anonimo();
  r := public.barberium_get_catalog('scalabrini-barbieri', 'braganca-paulista');
  perform pg_temp.igual((select a->>'price_cents' from jsonb_array_elements(r -> 'services') x, jsonb_array_elements(x -> 'addons') a
                         where (x->>'id')::uuid = v_barba and (a->>'service_id')::uuid = v_sobrancelha), '1500', 'o cliente continua vendo a Sobrancelha por R$ 15 na Barba Tradizionale');

  -- 2. Trocar a ordem e acrescentar um adicional novo.
  perform pg_temp.como(pg_temp.adm_scalabrini());
  perform public.barberium_staff_save_catalog_item(v_barba, v_u, 'service', 'Barba Tradizionale', s->>'description', 7500, 45, s->>'image_path', 2, v_links,
                                                   array[v_pezinho, v_sobrancelha, v_express], '{}', null);
  perform pg_temp.sistema();
  adicionais := (select string_agg(format('%s %s/%s', a.name, sa.addon_price_cents, sa.addon_duration_min), '; ' order by sa.sort_order)
                 from public.service_addons sa join public.services a on a.id = sa.addon_service_id where sa.base_service_id = v_barba and sa.is_active);
  perform pg_temp.igual(adicionais, 'Pezinho Detalhes 2500/10; Sobrancelha 1500/10; Barba Express 6000/20',
    'a ordem segue a tela, os que já existiam mantêm o preço e o novo entra com o preço e a duração dele');

  -- 3. Tirar a Sobrancelha e pôr de volta: volta como adicional novo (preço cheio).
  perform pg_temp.como(pg_temp.adm_scalabrini());
  perform public.barberium_staff_save_catalog_item(v_barba, v_u, 'service', 'Barba Tradizionale', s->>'description', 7500, 45, s->>'image_path', 2, v_links,
                                                   array[v_pezinho, v_express], '{}', null);
  perform public.barberium_staff_save_catalog_item(v_barba, v_u, 'service', 'Barba Tradizionale', s->>'description', 7500, 45, s->>'image_path', 2, v_links,
                                                   array[v_pezinho, v_express, v_sobrancelha], '{}', null);
  perform pg_temp.sistema();
  adicionais := (select string_agg(format('%s %s/%s', a.name, sa.addon_price_cents, sa.addon_duration_min), '; ' order by sa.sort_order)
                 from public.service_addons sa join public.services a on a.id = sa.addon_service_id where sa.base_service_id = v_barba and sa.is_active);
  perform pg_temp.igual(adicionais, 'Pezinho Detalhes 2500/10; Barba Express 6000/20; Sobrancelha 2000/10',
    'adicional tirado e posto de volta entra com o preço do adicional');

  -- 4. Aurora: salvar o adicional "Sobrancelha" (R$ 20; R$ 18 em 3 serviços) sem mudar nada.
  perform pg_temp.site_da_barbearia('barbearia-aurora');
  perform pg_temp.como(pg_temp.adm_aurora());
  select x into s from jsonb_array_elements(public.barberium_staff_service_settings(v_aurora) -> 'services') x where (x->>'id')::uuid = v_sobrancelha_aurora;
  select jsonb_agg(jsonb_build_object('professional_id', l->>'professional_id', 'linked', (l->>'linked')::boolean,
                                      'custom_price_cents', l->'custom_price_cents', 'custom_duration_min', l->'custom_duration_min'))
    into v_links from jsonb_array_elements(s -> 'professional_links') l;
  perform public.barberium_staff_save_catalog_item(v_sobrancelha_aurora, v_aurora, 'addon', 'Sobrancelha', s->>'description', 2000, 15, s->>'image_path', 30, v_links, '{}', '{}', null);
  perform pg_temp.sistema();
  perform pg_temp.igual((select string_agg(format('%s/%s', addon_price_cents, addon_duration_min), ' ' order by addon_price_cents) from public.service_addons
                         where addon_service_id = v_sobrancelha_aurora and is_active), '1800/15 1800/15 1800/15',
    'salvar um adicional sem mudar nada mantém o preço dele em cada serviço');

  -- 5. Mudar o preço do adicional leva o preço novo a todos; a duração fica.
  perform pg_temp.como(pg_temp.adm_aurora());
  perform public.barberium_staff_save_catalog_item(v_sobrancelha_aurora, v_aurora, 'addon', 'Sobrancelha', s->>'description', 2200, 15, s->>'image_path', 30, v_links, '{}', '{}', null);
  perform pg_temp.sistema();
  perform pg_temp.igual((select string_agg(format('%s/%s', addon_price_cents, addon_duration_min), ' ') from public.service_addons
                         where addon_service_id = v_sobrancelha_aurora and is_active), '2200/15 2200/15 2200/15',
    'mudar o preço do adicional leva o preço novo a todos os serviços onde ele aparece');

  -- 6. Mudar só a duração leva só a duração.
  perform pg_temp.como(pg_temp.adm_aurora());
  perform public.barberium_staff_save_catalog_item(v_sobrancelha_aurora, v_aurora, 'addon', 'Sobrancelha', s->>'description', 2200, 20, s->>'image_path', 30, v_links, '{}', '{}', null);
  perform pg_temp.sistema();
  perform pg_temp.igual((select string_agg(format('%s/%s', addon_price_cents, addon_duration_min), ' ') from public.service_addons
                         where addon_service_id = v_sobrancelha_aurora and is_active), '2200/20 2200/20 2200/20',
    'mudar a duração do adicional leva a duração nova, sem mexer no preço');
end $$;
