-- Barberium · Etapa 7h (parte 3) · Preço dos adicionais não muda ao salvar o serviço
--
-- Defeito (já existia, achado na parte 2): salvar um serviço em Ajustes → Serviços regravava o preço
-- e a duração de todos os adicionais dele com os valores cheios do adicional, mesmo sem mudar nada.
-- Na produção, a Sobrancelha como adicional custa R$ 15 em 7 serviços da Scalabrini (sozinha, R$ 20):
-- salvar um deles, por exemplo para trocar a foto, passava a cobrar R$ 20 do cliente, sem aviso.
-- Do mesmo jeito, salvar um item do tipo "adicional" sem mudar nada regravava o preço dele em todos
-- os serviços onde aparece.
--
-- Agora (decisão do dono, 26/11):
--   - salvar um serviço ou combo mantém o preço e a duração dos adicionais que ele já tinha;
--     adicional novo (ou tirado e posto de volta) entra com o preço e a duração do adicional;
--   - salvar um adicional leva o preço aos serviços onde ele aparece só quando o preço muda
--     (o mesmo para a duração).
-- O resto da função é igual ao da migration 20261126100000. Assinatura e permissões não mudam.

CREATE OR REPLACE FUNCTION public.barberium_staff_save_catalog_item(p_service_id uuid, p_unit_id uuid, p_kind text, p_name text, p_description text, p_price_cents integer, p_duration_min integer, p_image_path text, p_sort_order integer, p_professional_links jsonb, p_addon_service_ids uuid[] DEFAULT '{}'::uuid[], p_component_service_ids uuid[] DEFAULT '{}'::uuid[], p_name_on_select text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'barberium', 'auth', 'pg_temp'
AS $function$
declare m record; sid uuid; link jsonb; pid uuid; linked boolean; cp int; cd int; x uuid; ordern int:=0; created boolean:=false; v_preco_antes int; v_duracao_antes int; v_adicionais_antes uuid[];
begin
  if auth.uid() is null then raise exception 'Não autenticado'; end if; select * into m from barberium.staff_membership();
  if m.member_id is null or m.role not in ('owner','admin') then raise exception 'Acesso somente para ADM'; end if;
  if not exists(select 1 from public.units u where u.id=p_unit_id and u.barbershop_id=m.barbershop_id) then raise exception 'Unidade inválida'; end if;
  if p_kind not in ('service','addon','combo') then raise exception 'Tipo inválido'; end if;
  if length(trim(coalesce(p_name,'')))<2 then raise exception 'Informe o nome'; end if;
  if coalesce(p_price_cents,-1)<0 then raise exception 'Valor inválido'; end if;
  if coalesce(p_duration_min,0)<5 or p_duration_min>480 then raise exception 'Duração inválida'; end if;
  if length(btrim(coalesce(p_name_on_select,'')))>60 then raise exception 'Nome ao selecionar: use até 60 letras'; end if;
  if p_kind='combo' then
    if cardinality(coalesce(p_component_service_ids,'{}'::uuid[]))<2 then raise exception 'Combo precisa de pelo menos dois serviços'; end if;
    if exists(select 1 from unnest(p_component_service_ids) q where not exists(select 1 from public.services s where s.id=q and s.unit_id=p_unit_id and s.is_active and s.service_kind='service')) then raise exception 'Componente inválido'; end if;
  else p_component_service_ids:='{}'::uuid[]; end if;
  if p_kind in ('service','combo') then
    if exists(select 1 from unnest(coalesce(p_addon_service_ids,'{}'::uuid[])) q where not exists(select 1 from public.services s where s.id=q and s.unit_id=p_unit_id and s.is_active and s.service_kind<>'combo')) then raise exception 'Adicional inválido'; end if;
  else p_addon_service_ids:='{}'::uuid[]; end if;
  if p_service_id is null then
    insert into public.services(barbershop_id,unit_id,name,slug,price_cents,duration_min,duration_label,image_path,sort_order,is_active,settings,service_kind,description) values(m.barbershop_id,p_unit_id,trim(p_name),barberium.unique_service_slug(p_unit_id,p_name,null),p_price_cents,p_duration_min,p_duration_min||' min',nullif(trim(coalesce(p_image_path,'')),''),coalesce(p_sort_order,0),true,'{}'::jsonb,p_kind,nullif(trim(coalesce(p_description,'')),'')) returning id into sid; created:=true;
  else
    select id,price_cents,duration_min into sid,v_preco_antes,v_duracao_antes from public.services where id=p_service_id and barbershop_id=m.barbershop_id and unit_id=p_unit_id; if sid is null then raise exception 'Serviço inválido'; end if;
    update public.services set name=trim(p_name),slug=barberium.unique_service_slug(p_unit_id,p_name,sid),price_cents=p_price_cents,duration_min=p_duration_min,duration_label=p_duration_min||' min',image_path=nullif(trim(coalesce(p_image_path,'')),''),sort_order=coalesce(p_sort_order,0),is_active=true,service_kind=p_kind,description=nullif(trim(coalesce(p_description,'')),''),settings=coalesce(settings,'{}'::jsonb)-'draft',updated_at=now() where id=sid;
  end if;
  -- Nome ao selecionar (só serviço e combo; aparece no site do cliente ao escolher o serviço):
  -- nulo = não mexe (quem chama sem o campo não apaga o que existe); vazio = tira.
  if p_kind='addon' or (p_name_on_select is not null and btrim(p_name_on_select)='') then
    update public.services set settings=coalesce(settings,'{}'::jsonb)-'name_on_select' where id=sid;
  elsif p_name_on_select is not null then
    update public.services set settings=coalesce(settings,'{}'::jsonb)||jsonb_build_object('name_on_select',btrim(p_name_on_select)) where id=sid;
  end if;
  delete from public.service_components where parent_service_id=sid; ordern:=0;
  foreach x in array coalesce(p_component_service_ids,'{}'::uuid[]) loop ordern:=ordern+1; insert into public.service_components(parent_service_id,component_service_id,quantity,sort_order) values(sid,x,1,ordern); end loop;
  -- Adicionais que o serviço já tinha guardam o preço e a duração combinados (o editor não tem
  -- campo para eles); só um adicional novo, ou tirado e posto de volta, entra com os do adicional.
  select coalesce(array_agg(addon_service_id),'{}'::uuid[]) into v_adicionais_antes from public.service_addons where base_service_id=sid and is_active;
  update public.service_addons set is_active=false where base_service_id=sid; ordern:=0;
  foreach x in array coalesce(p_addon_service_ids,'{}'::uuid[]) loop
    ordern:=ordern+1;
    insert into public.service_addons(barbershop_id,unit_id,base_service_id,addon_service_id,addon_price_cents,addon_duration_min,sort_order,is_active) select m.barbershop_id,p_unit_id,sid,a.id,a.price_cents,a.duration_min,ordern,true from public.services a where a.id=x on conflict(base_service_id,addon_service_id) do update set addon_price_cents=case when service_addons.addon_service_id=any(v_adicionais_antes) then service_addons.addon_price_cents else excluded.addon_price_cents end,addon_duration_min=case when service_addons.addon_service_id=any(v_adicionais_antes) then service_addons.addon_duration_min else excluded.addon_duration_min end,sort_order=excluded.sort_order,is_active=true;
  end loop;
  -- Adicional salvo: o preço (ou a duração) vai para os serviços onde ele aparece só quando muda.
  if p_kind='addon' and v_preco_antes is distinct from p_price_cents then update public.service_addons sa set addon_price_cents=p_price_cents where sa.addon_service_id=sid and sa.is_active; end if;
  if p_kind='addon' and v_duracao_antes is distinct from p_duration_min then update public.service_addons sa set addon_duration_min=p_duration_min where sa.addon_service_id=sid and sa.is_active; end if;
  for link in select * from jsonb_array_elements(coalesce(p_professional_links,'[]'::jsonb)) loop
    pid:=(link->>'professional_id')::uuid; linked:=coalesce((link->>'linked')::boolean,false); cp:=nullif(link->>'custom_price_cents','')::int; cd:=nullif(link->>'custom_duration_min','')::int;
    if not exists(select 1 from public.professionals p where p.id=pid and p.unit_id=p_unit_id and p.barbershop_id=m.barbershop_id and p.is_active) then raise exception 'Profissional inválido'; end if;
    if cp is not null and cp<0 then raise exception 'Preço personalizado inválido'; end if; if cd is not null and (cd<5 or cd>480) then raise exception 'Duração personalizada inválida'; end if;
    if p_kind='combo' and linked and exists(select 1 from public.service_components sc where sc.parent_service_id=sid and not exists(select 1 from public.professional_services cps where cps.professional_id=pid and cps.service_id=sc.component_service_id and cps.is_active)) then raise exception 'O profissional precisa executar todos os serviços do combo'; end if;
    insert into public.professional_services(professional_id,service_id,is_active,custom_price_cents,custom_duration_min) values(pid,sid,linked,case when linked then cp else null end,case when linked then cd else null end) on conflict(professional_id,service_id) do update set is_active=excluded.is_active,custom_price_cents=excluded.custom_price_cents,custom_duration_min=excluded.custom_duration_min;
  end loop;
  update public.professional_services ps set is_active=false,custom_price_cents=null,custom_duration_min=null where ps.service_id=sid and exists(select 1 from public.professionals p where p.id=ps.professional_id and p.unit_id=p_unit_id) and not exists(select 1 from jsonb_array_elements(coalesce(p_professional_links,'[]'::jsonb)) j where (j->>'professional_id')::uuid=ps.professional_id);
  return jsonb_build_object('ok',true,'service_id',sid,'created',created);
end $function$;

revoke all on function public.barberium_staff_save_catalog_item(uuid, uuid, text, text, text, integer, integer, text, integer, jsonb, uuid[], uuid[], text) from public, anon;
grant execute on function public.barberium_staff_save_catalog_item(uuid, uuid, text, text, text, integer, integer, text, integer, jsonb, uuid[], uuid[], text) to authenticated, service_role;
