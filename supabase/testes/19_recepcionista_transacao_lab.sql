-- 10C8: protótipo exclusivamente para o PostgreSQL descartável da reconstrução.
-- O runner abre BEGIN e termina com ROLLBACK. Nenhuma migration/API é criada.
do $$ begin
 if inet_server_addr() is distinct from '127.0.0.1'::inet or inet_server_port() is distinct from 55432
    or current_user <> 'postgres' then
   raise exception 'REC_LAB_APENAS_BANCO_LOCAL';
 end if;
end $$;

create temp table rec_lab_vinculos (
 id uuid primary key, versao uuid not null, shop uuid not null, unidade uuid not null,
 cliente uuid not null, telefone text not null, token_hash bytea not null,
 expira timestamptz not null, revogado boolean not null default false
) on commit drop;
create temp table rec_lab_confirmacoes (
 id uuid primary key, vinculo uuid not null references rec_lab_vinculos(id),
 versao uuid not null, acao jsonb not null, expira timestamptz not null,
 resultado jsonb
) on commit drop;
revoke all on pg_temp.rec_lab_vinculos, pg_temp.rec_lab_confirmacoes from public, anon, authenticated;

-- A confirmação é pré-cadastrada pelo fixture confiável, nunca pelo modelo.
-- SECURITY INVOKER: não é um endpoint e não eleva privilégios.
create function pg_temp.rec_lab_executar(p_vinculo uuid, p_id uuid, p_token text, p_acao jsonb)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, pg_temp as $$
declare
 v pg_temp.rec_lab_vinculos%rowtype;
 q pg_temp.rec_lab_confirmacoes%rowtype;
 c public.customers%rowtype;
 a public.appointments%rowtype;
 b public.barbershops%rowtype;
 u public.units%rowtype;
 v_tipo text; v_appt uuid; v_prof uuid; v_serv uuid; v_add uuid[];
 v_data date; v_hora time; r jsonb;
begin
 if p_token is null or length(p_token) not between 16 and 512 or p_token ~ '\s' then
   raise exception 'REC_NAO_AUTORIZADO'; end if;
 select * into v from pg_temp.rec_lab_vinculos where id=p_vinculo for update;
 if not found or v.revogado or v.expira<=clock_timestamp() or v.token_hash<>extensions.digest(p_token,'sha256') then
   raise exception 'REC_NAO_AUTORIZADO'; end if;
 select * into q from pg_temp.rec_lab_confirmacoes where id=p_id and vinculo=v.id for update;
 if not found or q.versao<>v.versao or q.expira<=clock_timestamp() or q.acao is distinct from p_acao then
   raise exception 'REC_CONFIRMACAO_INVALIDA'; end if;
 select * into b from public.barbershops where id=v.shop and status='active' for share;
 if not found then raise exception 'REC_NAO_AUTORIZADO'; end if;
 select * into u from public.units where id=v.unidade and barbershop_id=b.id and is_active for share;
 if not found then raise exception 'REC_NAO_AUTORIZADO'; end if;
 if barberium.unidade_em_manutencao(u.settings) then raise exception 'UNIT_IN_MAINTENANCE'; end if;
 select * into c from public.customers where id=v.cliente and barbershop_id=b.id and phone_e164=v.telefone for update;
 if not found then raise exception 'REC_NAO_AUTORIZADO'; end if;
 perform 1 from public.customer_access_tokens where customer_id=c.id and token_hash=v.token_hash and revoked_at is null for update;
 if not found then raise exception 'REC_NAO_AUTORIZADO'; end if;
 -- Repetição exata dentro da autorização vigente devolve o resultado já registrado.
 if q.resultado is not null then return q.resultado; end if;
 v_tipo:=p_acao->>'tipo';
 if jsonb_typeof(p_acao) is distinct from 'object' or v_tipo is null or v_tipo not in ('agendar','cancelar','reagendar') then
   raise exception 'REC_ACAO_INVALIDA'; end if;
 if v_tipo='cancelar' then
   if not (p_acao ?& array['tipo','agendamento']) or (select count(*) from jsonb_object_keys(p_acao))<>2 then raise exception 'REC_ACAO_INVALIDA'; end if;
 else
   if not (p_acao ?& array['tipo','profissional','servico','adicionais','data','hora']) or
      (select count(*) from jsonb_object_keys(p_acao))<>(case when v_tipo='agendar' then 6 else 7 end) or
      (v_tipo='reagendar' and not (p_acao ? 'agendamento')) or
      jsonb_typeof(p_acao->'adicionais') is distinct from 'array' then raise exception 'REC_ACAO_INVALIDA'; end if;
   v_prof:=(p_acao->>'profissional')::uuid; v_serv:=(p_acao->>'servico')::uuid;
   v_data:=(p_acao->>'data')::date; v_hora:=(p_acao->>'hora')::time;
   v_add:=array(select x::uuid from jsonb_array_elements_text(p_acao->'adicionais') x);
   if v_prof is null or v_serv is null or v_data is null or v_hora is null or cardinality(v_add)>20 or
      (select count(distinct x) from unnest(v_add) x)<>cardinality(v_add) then raise exception 'REC_ACAO_INVALIDA'; end if;
 end if;
 if v_tipo<>'agendar' then
   v_appt:=(p_acao->>'agendamento')::uuid;
   select * into a from public.appointments where id=v_appt and customer_id=c.id and barbershop_id=b.id
     and unit_id=u.id and status='confirmed' and starts_at>clock_timestamp() for update;
   if not found then raise exception 'REC_AGENDAMENTO_NAO_AUTORIZADO'; end if;
 end if;
 -- Verificação final imediatamente antes da mutação, sob os mesmos bloqueios.
 if v.expira<=clock_timestamp() or q.expira<=clock_timestamp() then raise exception 'REC_NAO_AUTORIZADO'; end if;
 if v_tipo='agendar' then
   r:=public.barberium_create_appointment(b.slug,u.slug,v_prof,v_serv,v_add,v_data,v_hora,c.full_name,c.phone_e164,null,p_token);
   if r->>'customer_id' is distinct from c.id::text or r->>'profile_linked' is distinct from 'true' or r->>'access_token' is distinct from p_token then
     raise exception 'REC_RESULTADO_INVALIDO'; end if;
   v_appt:=(r->>'appointment_id')::uuid;
 elsif v_tipo='cancelar' then
   if public.barberium_cancel_appointment(b.slug,p_token,v_appt) is distinct from true then raise exception 'REC_RESULTADO_INVALIDO'; end if;
 else
   r:=public.barberium_reschedule_appointment(b.slug,u.slug,p_token,v_appt,v_prof,v_serv,v_add,v_data,v_hora);
   if r->>'appointment_id' is distinct from v_appt::text then raise exception 'REC_RESULTADO_INVALIDO'; end if;
 end if;
 -- A gravação do diário faz parte da mesma transação da agenda.
 if not exists(select 1 from public.appointments where id=v_appt and customer_id=c.id and barbershop_id=b.id and unit_id=u.id
    and status=(case when v_tipo='cancelar' then 'cancelled' else 'confirmed' end)) then raise exception 'REC_RESULTADO_INVALIDO'; end if;
 r:=jsonb_build_object('codigo','confirmada','agendamento',v_appt);
 update pg_temp.rec_lab_confirmacoes set resultado=r where id=q.id;
 return r;
end $$;
revoke all on function pg_temp.rec_lab_executar(uuid,uuid,text,jsonb) from public, anon, authenticated;

-- Helper de fixture: somente o dono da sessão de laboratório registra confirmações.
create function pg_temp.rec_lab_confirmar(p_vinculo uuid,p_acao jsonb)
returns uuid language sql security invoker set search_path = pg_catalog, pg_temp as $$
 insert into pg_temp.rec_lab_confirmacoes(id,vinculo,versao,acao,expira)
 select gen_random_uuid(),v.id,v.versao,p_acao,clock_timestamp()+interval '2 minutes' from pg_temp.rec_lab_vinculos v where id=p_vinculo returning id
$$;
revoke all on function pg_temp.rec_lab_confirmar(uuid,jsonb) from public, anon, authenticated;

-- Cenários de integração com as funções reais, dados fictícios e rollback do runner.
do $$
declare
 v_shop uuid:=pg_temp.barbearia('scalabrini-barbieri');
 v_unidade uuid:=pg_temp.unidade('scalabrini-barbieri');
 cliente uuid:=pg_temp.cliente('scalabrini-barbieri',3);
 outro uuid:=pg_temp.cliente('scalabrini-barbieri',4);
 prof uuid:=pg_temp.profissional('scalabrini-barbieri','vinicius-nunes');
 serv uuid:=pg_temp.servico('scalabrini-barbieri','corte');
 dia date:=pg_temp.dia_util(5); dia2 date:=pg_temp.dia_util(8);
 hora time; hora2 time; v_telefone text; outro_nome text; outro_tel text;
 token text:=encode(extensions.gen_random_bytes(32),'hex');
 vinc uuid:=gen_random_uuid(); ver uuid:=gen_random_uuid(); req uuid; req2 uuid; req3 uuid; req4 uuid;
 acao jsonb; mudar jsonb; cancelar jsonb; r jsonb; r2 jsonb; ap uuid; ap_outro uuid; total_antes bigint; inicio timestamptz;
begin
 perform pg_temp.sistema();
 select phone_e164 into strict v_telefone from public.customers where id=cliente;
 select full_name,phone_e164 into strict outro_nome,outro_tel from public.customers where id=outro;
 insert into public.customer_access_tokens(customer_id,token_hash) values(cliente,extensions.digest(token,'sha256'));
 insert into pg_temp.rec_lab_vinculos(id,versao,shop,unidade,cliente,telefone,token_hash,expira)
 values(vinc,ver,v_shop,v_unidade,cliente,v_telefone,extensions.digest(token,'sha256'),clock_timestamp()+interval '1 hour');
 hora:=pg_temp.primeiro_horario('scalabrini-barbieri','braganca-paulista',prof,serv,dia);
 hora2:=pg_temp.primeiro_horario('scalabrini-barbieri','braganca-paulista',prof,serv,dia2);
 acao:=jsonb_build_object('tipo','agendar','profissional',prof,'servico',serv,'adicionais','[]'::jsonb,'data',dia,'hora',hora);
 req:=pg_temp.rec_lab_confirmar(vinc,acao);
 select count(*) into total_antes from public.appointments;
 perform pg_temp.erro(format('select pg_temp.rec_lab_executar(%L,%L,%L,%L)',vinc,req,'token-invalido-de-laboratorio',acao),'REC_NAO_AUTORIZADO','10C8: token incorreto bloqueado');
 perform pg_temp.erro(format('select pg_temp.rec_lab_executar(%L,%L,%L,%L)',vinc,gen_random_uuid(),token,acao),'REC_CONFIRMACAO_INVALIDA','10C8: confirmação inexistente bloqueada');
 perform pg_temp.erro(format('select pg_temp.rec_lab_executar(%L,%L,%L,%L)',vinc,req,token,acao||jsonb_build_object('hora','03:00')),'REC_CONFIRMACAO_INVALIDA','10C8: confirmação não permite alterar parâmetros');
 update pg_temp.rec_lab_vinculos set unidade=pg_temp.unidade('barbearia-aurora') where id=vinc;
 perform pg_temp.erro(format('select pg_temp.rec_lab_executar(%L,%L,%L,%L)',vinc,req,token,acao),'REC_NAO_AUTORIZADO','10C8: unidade de outra barbearia recusada');
 update pg_temp.rec_lab_vinculos set shop=pg_temp.barbearia('barbearia-aurora') where id=vinc;
 perform pg_temp.erro(format('select pg_temp.rec_lab_executar(%L,%L,%L,%L)',vinc,req,token,acao),'REC_NAO_AUTORIZADO','10C8: cliente não pertence à outra barbearia');
 update pg_temp.rec_lab_vinculos set shop=v_shop, unidade=v_unidade where id=vinc;
 update pg_temp.rec_lab_vinculos set telefone=outro_tel where id=vinc;
 perform pg_temp.erro(format('select pg_temp.rec_lab_executar(%L,%L,%L,%L)',vinc,req,token,acao),'REC_NAO_AUTORIZADO','10C8: telefone divergente recusado');
 update pg_temp.rec_lab_vinculos set telefone=v_telefone, expira=clock_timestamp()-interval '1 second' where id=vinc;
 perform pg_temp.erro(format('select pg_temp.rec_lab_executar(%L,%L,%L,%L)',vinc,req,token,acao),'REC_NAO_AUTORIZADO','10C8: vínculo vencido recusado');
 update pg_temp.rec_lab_vinculos set expira=clock_timestamp()+interval '1 hour' where id=vinc;
 perform pg_temp.igual((select count(*) from public.appointments)::text,total_antes::text,'10C8: nenhuma escrita sem autorização');
 r:=pg_temp.rec_lab_executar(vinc,req,token,acao); ap:=(r->>'agendamento')::uuid;
 perform pg_temp.ok(r->>'codigo'='confirmada' and not(r ? 'access_token'),'10C8: agenda criada sem expor token');
 perform pg_temp.ok(exists(select 1 from public.appointments a where a.id=ap and a.customer_id=cliente and a.unit_id=v_unidade and a.status='confirmed'),'10C8: gravação real no cliente e unidade corretos');
 r2:=pg_temp.rec_lab_executar(vinc,req,token,acao);
 perform pg_temp.ok(r2=r,'10C8: replay exato retorna mesmo resultado');
 perform pg_temp.igual((select count(*) from public.appointments)::text,(total_antes+1)::text,'10C8: replay não duplica agendamento');
 req2:=pg_temp.rec_lab_confirmar(vinc,acao);
 perform pg_temp.erro(format('select pg_temp.rec_lab_executar(%L,%L,%L,%L)',vinc,req2,token,acao),'SLOT_UNAVAILABLE','10C8: conflito de horário rejeitado pela agenda');
 perform pg_temp.ok((select resultado is null from pg_temp.rec_lab_confirmacoes where id=req2),'10C8: falha não marca diário como confirmado');
 -- Cria um horário de outro cliente pelo fluxo público, apenas para provar isolamento.
 r2:=public.barberium_create_appointment('scalabrini-barbieri','braganca-paulista',prof,serv,'{}',dia2,hora2,outro_nome,outro_tel,null,null);
 ap_outro:=(r2->>'appointment_id')::uuid;
 cancelar:=jsonb_build_object('tipo','cancelar','agendamento',ap_outro);
 req2:=pg_temp.rec_lab_confirmar(vinc,cancelar);
 perform pg_temp.erro(format('select pg_temp.rec_lab_executar(%L,%L,%L,%L)',vinc,req2,token,cancelar),'REC_AGENDAMENTO_NAO_AUTORIZADO','10C8: não cancela horário de outro cliente');
 mudar:=acao||jsonb_build_object('tipo','reagendar','agendamento',ap,'data',dia2,'hora',hora2);
 req2:=pg_temp.rec_lab_confirmar(vinc,mudar);
 select starts_at into inicio from public.appointments where id=ap;
 perform pg_temp.erro(format('select pg_temp.rec_lab_executar(%L,%L,%L,%L)',vinc,req2,token,mudar),'SLOT_UNAVAILABLE','10C8: reagendamento em horário ocupado recusado');
 perform pg_temp.ok(exists(select 1 from public.appointments where id=ap and starts_at=inicio and status='confirmed'),'10C8: reagendamento falho preserva horário original');
 hora2:=pg_temp.primeiro_horario('scalabrini-barbieri','braganca-paulista',prof,serv,dia2);
 mudar:=mudar||jsonb_build_object('hora',hora2); req3:=pg_temp.rec_lab_confirmar(vinc,mudar);
 r:=pg_temp.rec_lab_executar(vinc,req3,token,mudar);
 perform pg_temp.ok(r->>'agendamento'=ap::text and exists(select 1 from public.appointments where id=ap and starts_at=((dia2+hora2) at time zone 'America/Sao_Paulo') and status='confirmed'),'10C8: reagendamento real preserva identificador');
 cancelar:=jsonb_build_object('tipo','cancelar','agendamento',ap); req4:=pg_temp.rec_lab_confirmar(vinc,cancelar);
 update pg_temp.rec_lab_vinculos set revogado=true where id=vinc;
 perform pg_temp.erro(format('select pg_temp.rec_lab_executar(%L,%L,%L,%L)',vinc,req4,token,cancelar),'REC_NAO_AUTORIZADO','10C8: vínculo revogado não executa');
 update pg_temp.rec_lab_vinculos set revogado=false where id=vinc;
 update public.customer_access_tokens set revoked_at=now() where token_hash=extensions.digest(token,'sha256');
 perform pg_temp.erro(format('select pg_temp.rec_lab_executar(%L,%L,%L,%L)',vinc,req4,token,cancelar),'REC_NAO_AUTORIZADO','10C8: token revogado no banco não executa');
 update public.customer_access_tokens set revoked_at=null where token_hash=extensions.digest(token,'sha256');
 update pg_temp.rec_lab_vinculos set versao=gen_random_uuid() where id=vinc;
 perform pg_temp.erro(format('select pg_temp.rec_lab_executar(%L,%L,%L,%L)',vinc,req4,token,cancelar),'REC_CONFIRMACAO_INVALIDA','10C8: nova versão do vínculo invalida confirmação antiga');
 update pg_temp.rec_lab_vinculos set versao=ver where id=vinc;
 update pg_temp.rec_lab_confirmacoes set expira=clock_timestamp()-interval '1 second' where id=req4;
 perform pg_temp.erro(format('select pg_temp.rec_lab_executar(%L,%L,%L,%L)',vinc,req4,token,cancelar),'REC_CONFIRMACAO_INVALIDA','10C8: confirmação vencida não executa');
 req4:=pg_temp.rec_lab_confirmar(vinc,cancelar);
 r:=pg_temp.rec_lab_executar(vinc,req4,token,cancelar);
 perform pg_temp.ok(r->>'codigo'='confirmada' and exists(select 1 from public.appointments where id=ap and status='cancelled'),'10C8: cancelamento real autorizado');
 perform pg_temp.ok(exists(select 1 from public.appointments where id=ap_outro and status='confirmed'),'10C8: outro cliente permanece intacto');
 perform pg_temp.ok(not has_function_privilege('anon','pg_temp.rec_lab_executar(uuid,uuid,text,jsonb)','EXECUTE') and not has_function_privilege('authenticated','pg_temp.rec_lab_executar(uuid,uuid,text,jsonb)','EXECUTE'),'10C8: função não concedida aos papéis públicos');
 perform pg_temp.ok(not has_table_privilege('anon','pg_temp.rec_lab_vinculos','SELECT') and not has_table_privilege('authenticated','pg_temp.rec_lab_confirmacoes','INSERT'),'10C8: tabelas temporárias fechadas aos papéis públicos');
end $$;
