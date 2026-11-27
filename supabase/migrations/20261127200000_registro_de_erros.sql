-- Barberium · Etapa 8 (parte 1) · Registro de erros
--
-- Até aqui, um erro no celular de um cliente ou na Área da Equipe (uma tela que quebra, uma
-- chamada ao banco que falha, a internet que cai no meio) só aparecia na tela de quem estava
-- usando. Ninguém mais ficava sabendo.
--
-- Agora as páginas (shared/erros.js) mandam um registro curto de cada erro inesperado:
--   - barberium.error_log: um registro por dia, área, barbearia, código e página, com quantas
--     vezes aconteceu, a primeira e a última vez, a versão do site e o tipo de navegador;
--     sem dado de cliente: a mensagem chega sem e-mails, números, ids e códigos (as páginas
--     limpam e o banco limpa de novo), a página é só o caminho (sem o que vem depois do "?") e
--     não se guarda endereço de internet;
--   - barberium_report_error(...): chamada pelas páginas, inclusive por visitante sem login.
--     Nunca dá erro (para não virar outro erro), ignora o que vier fora do formato, guarda no
--     máximo 5.000 registros novos por dia e apaga os de mais de 90 dias;
--   - barberium_platform_error_log(dias): a lista para o painel do dono do Barberium.
-- O código de 6 letras (E-XXXXXX) é o mesmo que a pessoa vê no aviso de erro, para achar o
-- registro. Os erros que o próprio banco manda de propósito (horário ocupado, sem permissão,
-- campo inválido...) não são registrados: são avisos, não defeitos.
-- O vigia diário (.github/workflows/vigia.yml) lê esta tabela na produção, só para ler.

create table barberium.error_log (
  id bigint generated always as identity primary key,
  dia date not null default (now() at time zone 'America/Sao_Paulo')::date,
  area text not null check (area in ('cliente', 'equipe', 'painel')),
  barbershop_id uuid references public.barbershops(id) on delete cascade,
  tipo text not null check (tipo in ('js', 'chamada', 'rede', 'prazo')),
  chamada text not null default '',
  status int not null default 0,
  codigo text not null check (codigo ~ '^[A-Z0-9]{6}$'),
  mensagem text not null,
  pagina text not null default '',
  versao text not null default '',
  navegador text not null default '',
  vezes int not null default 1,
  primeira timestamptz not null default now(),
  ultima timestamptz not null default now()
);
create unique index error_log_um_por_dia on barberium.error_log
  (dia, area, coalesce(barbershop_id, '00000000-0000-0000-0000-000000000000'::uuid), codigo, pagina);
create index error_log_ultima on barberium.error_log (ultima desc);
alter table barberium.error_log enable row level security;
revoke all on barberium.error_log from public, anon, authenticated;
comment on table barberium.error_log is
  'Erros inesperados das páginas (site do cliente, Área da Equipe e painel), um por dia/área/barbearia/código/página, sem dado de cliente. Etapa 8.';

-- Tira da mensagem o que pode ser dado de alguém (a página já manda limpo; aqui é a segunda vez).
create function barberium.limpar_mensagem_de_erro(p text)
returns text
language sql
immutable
set search_path to 'pg_temp'
as $function$
  select left(btrim(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(left(coalesce(p, ''), 600),
      '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[e-mail]', 'g'),
      '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}', '[id]', 'g'),
      '[A-Za-z0-9_-]{24,}', '[código]', 'g'),
      '\+?[0-9][0-9 ().-]{6,}[0-9]', '[número]', 'g')), 300)
$function$;

create function public.barberium_report_error(
  p_area text, p_barbearia text, p_tipo text, p_chamada text, p_status integer,
  p_codigo text, p_mensagem text, p_pagina text, p_versao text, p_navegador text)
returns void
language plpgsql
security definer
set search_path to 'public', 'barberium', 'pg_temp'
as $function$
declare
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_mensagem text := barberium.limpar_mensagem_de_erro(p_mensagem);
  v_codigo text := upper(coalesce(p_codigo, ''));
  v_pagina text := left(split_part(split_part(coalesce(p_pagina, ''), '?', 1), '#', 1), 80);
  v_barbearia uuid;
  v_novo boolean;
begin
  if p_area not in ('cliente', 'equipe', 'painel') or p_tipo not in ('js', 'chamada', 'rede', 'prazo') or v_mensagem = '' then
    return;
  end if;
  if v_codigo !~ '^[A-Z0-9]{6}$' then
    v_codigo := upper(left(md5(p_tipo || '|' || coalesce(p_chamada, '') || '|' || coalesce(p_status, 0) || '|' || v_mensagem), 6));
  end if;
  select id into v_barbearia from public.barbershops where slug = left(coalesce(p_barbearia, ''), 60);
  -- Teto de registros novos por dia (repetições só somam em "vezes").
  if (select count(*) from barberium.error_log where dia = v_hoje) >= 5000 and not exists (
       select 1 from barberium.error_log e
       where e.dia = v_hoje and e.area = p_area and e.codigo = v_codigo and e.pagina = v_pagina
         and e.barbershop_id is not distinct from v_barbearia) then
    return;
  end if;
  insert into barberium.error_log as e (dia, area, barbershop_id, tipo, chamada, status, codigo, mensagem, pagina, versao, navegador)
  values (v_hoje, p_area, v_barbearia, p_tipo, left(regexp_replace(coalesce(p_chamada, ''), '[^a-z0-9_./-]', '', 'g'), 80),
          greatest(0, least(coalesce(p_status, 0), 999)), v_codigo, v_mensagem, v_pagina,
          left(regexp_replace(coalesce(p_versao, ''), '[^0-9a-zA-Z._-]', '', 'g'), 20),
          left(regexp_replace(coalesce(p_navegador, ''), '[^0-9A-Za-z ._/-]', '', 'g'), 60))
  on conflict (dia, area, coalesce(barbershop_id, '00000000-0000-0000-0000-000000000000'::uuid), codigo, pagina)
  do update set vezes = least(e.vezes + 1, 1000000), ultima = now(), versao = excluded.versao, navegador = excluded.navegador
  returning (xmax = 0) into v_novo;
  if v_novo then
    delete from barberium.error_log where dia < v_hoje - 90;
  end if;
exception when others then
  -- Registrar um erro nunca pode virar outro erro na tela de quem está usando.
  return;
end
$function$;

create function public.barberium_platform_error_log(p_dias integer default 7)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'barberium', 'auth', 'pg_temp'
as $function$
begin
  perform barberium.exigir_dono_do_saas();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'dia', e.dia, 'area', e.area, 'barbershop_slug', b.slug, 'barbershop_name', b.name,
      'tipo', e.tipo, 'chamada', e.chamada, 'status', e.status, 'codigo', e.codigo, 'mensagem', e.mensagem,
      'pagina', e.pagina, 'versao', e.versao, 'navegador', e.navegador, 'vezes', e.vezes,
      'primeira', e.primeira, 'ultima', e.ultima) order by e.ultima desc)
    from (select * from barberium.error_log
          where dia >= (now() at time zone 'America/Sao_Paulo')::date - greatest(0, least(coalesce(p_dias, 7), 90))
          order by ultima desc limit 300) e
    left join public.barbershops b on b.id = e.barbershop_id
  ), '[]'::jsonb);
end
$function$;

revoke all on function barberium.limpar_mensagem_de_erro(text) from public, anon, authenticated;
revoke all on function public.barberium_report_error(text, text, text, text, integer, text, text, text, text, text) from public;
grant execute on function public.barberium_report_error(text, text, text, text, integer, text, text, text, text, text) to anon, authenticated, service_role;
revoke all on function public.barberium_platform_error_log(integer) from public, anon;
grant execute on function public.barberium_platform_error_log(integer) to authenticated, service_role;
