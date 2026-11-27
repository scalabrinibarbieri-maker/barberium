-- Barberium · Etapa 7h (parte 2) · Nome ao selecionar, como dado do serviço · 26/11/2026
--
-- No site do cliente, ao escolher um serviço, o nome aparece por um instante em italiano
-- (Corte → Taglio). Até aqui isso vinha de uma lista fixa no código do site (remendo v12.41),
-- que valia para qualquer barbearia. Decisão do dono (27/10): vira um campo opcional do serviço,
-- "Nome ao selecionar", em Ajustes → Serviços; a Scalabrini já vem preenchida e as outras
-- barbearias começam sem.
--   1. O catálogo do site traz name_on_select em cada serviço e combo (services.settings).
--   2. Ajustes → Serviços (barberium_staff_service_settings) mostra o campo.
--   3. barberium_staff_save_catalog_item ganha p_name_on_select: nulo não mexe (o site antigo,
--      que não manda o campo, não apaga o nome); vazio tira; até 60 letras. Adicional não tem.
--      A função muda de assinatura: a antiga sai e a nova recebe as mesmas permissões.
--   4. Os serviços e combos da Scalabrini recebem o nome que a lista antiga dava a eles.
--
-- Rollback: docs/etapa7h2_rollback.sql

CREATE OR REPLACE FUNCTION public.barberium_get_catalog(p_barbershop_slug text, p_unit_slug text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'barberium'
AS $function$
with b as(select * from public.barbershops where slug=p_barbershop_slug and status='active' limit 1),
u as(select u.* from public.units u join b on b.id=u.barbershop_id where u.slug=p_unit_slug and u.is_active limit 1)
select jsonb_build_object(
 'barbershop',jsonb_build_object('id',b.id,'name',b.name,'slug',b.slug,'timezone',b.timezone,'settings',b.settings),
 'unit',jsonb_build_object('id',u.id,'name',u.name,'slug',u.slug,'city',u.city,'state',u.state,'whatsapp',u.whatsapp,'maps_url',u.maps_url,'settings',u.settings,'maintenance',barberium.unidade_em_manutencao(u.settings)),
 'professionals',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'slug',p.slug,'image_path',p.image_path) order by p.sort_order,p.name) from public.professionals p where p.unit_id=u.id and p.is_active),'[]'::jsonb),
 'services',coalesce((select jsonb_agg(jsonb_build_object(
   'id',s.id,'name',s.name,'name_on_select',nullif(btrim(s.settings->>'name_on_select'),''),'slug',s.slug,'kind',s.service_kind,'description',s.description,'price_cents',s.price_cents,'duration_min',s.duration_min,'duration_label',s.duration_label,'image_path',s.image_path,
   'professional_links',coalesce((select jsonb_agg(jsonb_build_object('professional_id',p.id,'price_cents',barberium.effective_service_price(p.id,s.id),'duration_min',barberium.effective_service_duration(p.id,s.id)) order by p.sort_order,p.name) from public.professionals p where p.unit_id=u.id and p.is_active and barberium.professional_service_allowed(p.id,s.id)),'[]'::jsonb),
   'professional_ids',coalesce((select jsonb_agg(p.id order by p.sort_order,p.name) from public.professionals p where p.unit_id=u.id and p.is_active and barberium.professional_service_allowed(p.id,s.id)),'[]'::jsonb),
   'addons',coalesce((select jsonb_agg(jsonb_build_object(
      'service_id',ad.id,'name',ad.name,'slug',ad.slug,'description',ad.description,'price_cents',a.addon_price_cents,'duration_min',a.addon_duration_min,'image_path',ad.image_path,
      'professional_links',coalesce((select jsonb_agg(jsonb_build_object('professional_id',p2.id,'price_cents',barberium.effective_addon_price(p2.id,s.id,ad.id),'duration_min',barberium.effective_addon_duration(p2.id,s.id,ad.id)) order by p2.sort_order,p2.name) from public.professionals p2 where p2.unit_id=u.id and p2.is_active and barberium.professional_service_allowed(p2.id,ad.id)),'[]'::jsonb),
      'professional_ids',coalesce((select jsonb_agg(p2.id order by p2.sort_order,p2.name) from public.professionals p2 where p2.unit_id=u.id and p2.is_active and barberium.professional_service_allowed(p2.id,ad.id)),'[]'::jsonb)
   ) order by a.sort_order,ad.name) from public.service_addons a join public.services ad on ad.id=a.addon_service_id where a.base_service_id=s.id and a.is_active and ad.is_active and coalesce((ad.settings->>'draft')::boolean,false)=false),'[]'::jsonb),
   'components',coalesce((select jsonb_agg(jsonb_build_object('service_id',cs.id,'name',cs.name,'quantity',sc.quantity) order by sc.sort_order,cs.name) from public.service_components sc join public.services cs on cs.id=sc.component_service_id where sc.parent_service_id=s.id),'[]'::jsonb)
 ) order by s.sort_order,s.name) from public.services s where s.unit_id=u.id and s.is_active and s.service_kind in ('service','combo') and coalesce((s.settings->>'draft')::boolean,false)=false
   and (s.service_kind<>'combo' or not exists(select 1 from public.service_components sc join public.services cs on cs.id=sc.component_service_id where sc.parent_service_id=s.id and not cs.is_active))
 ),'[]'::jsonb)
) from b,u;
$function$;

CREATE OR REPLACE FUNCTION public.barberium_staff_service_settings(p_unit_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'barberium', 'auth', 'pg_temp'
AS $function$
declare m record;
begin
  if auth.uid() is null then raise exception 'Não autenticado'; end if; select * into m from barberium.staff_membership();
  if m.member_id is null or m.role not in ('owner','admin') then raise exception 'Acesso somente para ADM'; end if;
  if not exists(select 1 from public.units u where u.id=p_unit_id and u.barbershop_id=m.barbershop_id) then raise exception 'Unidade inválida'; end if;
  return jsonb_build_object(
    'unit',(select jsonb_build_object('id',u.id,'name',u.name,'settings',u.settings) from public.units u where u.id=p_unit_id),
    'professionals',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'image_path',p.image_path,'is_active',p.is_active) order by p.sort_order,p.name) from public.professionals p where p.unit_id=p_unit_id and p.is_active),'[]'::jsonb),
    'services',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'name_on_select',s.settings->>'name_on_select','slug',s.slug,'kind',s.service_kind,'description',s.description,'price_cents',s.price_cents,'duration_min',s.duration_min,'duration_label',s.duration_label,'image_path',s.image_path,'is_active',s.is_active,'draft',coalesce((s.settings->>'draft')::boolean,false),'sort_order',s.sort_order,'addon_ids',coalesce((select jsonb_agg(sa.addon_service_id order by sa.sort_order) from public.service_addons sa where sa.base_service_id=s.id and sa.is_active),'[]'::jsonb),'component_ids',coalesce((select jsonb_agg(sc.component_service_id order by sc.sort_order) from public.service_components sc where sc.parent_service_id=s.id),'[]'::jsonb),'professional_links',coalesce((select jsonb_agg(jsonb_build_object('professional_id',p.id,'professional',p.name,'linked',coalesce(ps.is_active,false),'custom_price_cents',ps.custom_price_cents,'custom_duration_min',ps.custom_duration_min,'combo_eligible',case when s.service_kind<>'combo' or not exists(select 1 from public.service_components z where z.parent_service_id=s.id) then true else not exists(select 1 from public.service_components z where z.parent_service_id=s.id and not exists(select 1 from public.professional_services cps where cps.professional_id=p.id and cps.service_id=z.component_service_id and cps.is_active)) end) order by p.sort_order,p.name) from public.professionals p left join public.professional_services ps on ps.professional_id=p.id and ps.service_id=s.id where p.unit_id=p_unit_id and p.is_active),'[]'::jsonb)) order by s.is_active desc,s.sort_order,s.name) from public.services s where s.unit_id=p_unit_id),'[]'::jsonb)
  );
end $function$;

drop function public.barberium_staff_save_catalog_item(uuid, uuid, text, text, text, integer, integer, text, integer, jsonb, uuid[], uuid[]);

CREATE FUNCTION public.barberium_staff_save_catalog_item(p_service_id uuid, p_unit_id uuid, p_kind text, p_name text, p_description text, p_price_cents integer, p_duration_min integer, p_image_path text, p_sort_order integer, p_professional_links jsonb, p_addon_service_ids uuid[] DEFAULT '{}'::uuid[], p_component_service_ids uuid[] DEFAULT '{}'::uuid[], p_name_on_select text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'barberium', 'auth', 'pg_temp'
AS $function$
declare m record; sid uuid; link jsonb; pid uuid; linked boolean; cp int; cd int; x uuid; ordern int:=0; created boolean:=false;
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
    select id into sid from public.services where id=p_service_id and barbershop_id=m.barbershop_id and unit_id=p_unit_id; if sid is null then raise exception 'Serviço inválido'; end if;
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
  update public.service_addons set is_active=false where base_service_id=sid; ordern:=0;
  foreach x in array coalesce(p_addon_service_ids,'{}'::uuid[]) loop
    ordern:=ordern+1;
    insert into public.service_addons(barbershop_id,unit_id,base_service_id,addon_service_id,addon_price_cents,addon_duration_min,sort_order,is_active) select m.barbershop_id,p_unit_id,sid,a.id,a.price_cents,a.duration_min,ordern,true from public.services a where a.id=x on conflict(base_service_id,addon_service_id) do update set addon_price_cents=excluded.addon_price_cents,addon_duration_min=excluded.addon_duration_min,sort_order=excluded.sort_order,is_active=true;
  end loop;
  if p_kind='addon' then update public.service_addons sa set addon_price_cents=p_price_cents,addon_duration_min=p_duration_min where sa.addon_service_id=sid and sa.is_active; end if;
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

with nomes as (
  select s.id, btrim(s.name) as original,
         regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(btrim(s.name), '(?<![A-Za-z0-9_])Cabeça Raspada(?![A-Za-z0-9_])', 'Testa Rasata', 'gi'), '(?<![A-Za-z0-9_])Pezinho Detalhes(?![A-Za-z0-9_])', 'Rifinitura Contorni', 'gi'), '(?<![A-Za-z0-9_])Barboterapia(?![A-Za-z0-9_])', 'Trattamento Barba', 'gi'), '(?<![A-Za-z0-9_])Sobrancelha(?![A-Za-z0-9_])', 'Sopracciglia', 'gi'), '(?<![A-Za-z0-9_])Corte Clássico(?![A-Za-z0-9_])', 'Taglio Classico', 'gi'), '(?<![A-Za-z0-9_])Corte(?![A-Za-z0-9_])', 'Taglio', 'gi'), '(?<![A-Za-z0-9_])Pezinho(?![A-Za-z0-9_])', 'Rifinitura', 'gi') as italiano
  from public.services s join public.barbershops b on b.id = s.barbershop_id
  where b.slug = 'scalabrini-barbieri' and s.service_kind in ('service', 'combo')
)
update public.services s
set settings = coalesce(s.settings, '{}'::jsonb) || jsonb_build_object('name_on_select', n.italiano)
from nomes n
where n.id = s.id and lower(n.italiano) <> lower(n.original) and not (coalesce(s.settings, '{}'::jsonb) ? 'name_on_select');
