-- Barberium · Etapa 8 (parte 2) · Histórico de alterações
--
-- Até aqui, uma mudança em dinheiro, permissão ou configuração ficava só no resultado: não
-- havia como saber quem mudou o preço de um serviço, quem apagou um pagamento, quem deu
-- permissão a um barbeiro ou quem mexeu na manutenção do site. Alguns registros já existiam
-- (eventos do atendimento, movimentos de estoque e de caixa), cada um num lugar.
--
-- Decisão do dono (27/11): o histórico fica só no painel do dono do Barberium.
--
--   - barberium.audit_log: quem, quando, em que barbearia, o quê (antes → depois, só os campos
--     que mudaram; nas configurações, campo por campo);
--   - barberium.registrar_alteracao(): gatilho único, ligado nas tabelas abaixo. Numa mesma
--     chamada ao banco, várias mudanças no mesmo registro viram uma linha só, com o resultado
--     final (desligar e religar a mesma coisa não deixa rastro);
--   - barberium_platform_audit_log(barbearia, categoria, dias): a lista do painel.
--
-- Categorias e o que entra:
--   dinheiro      pagamentos (atendimento, produto, plano) alterados ou apagados; despesas
--                 alteradas ou apagadas; despesas recorrentes; acertos de comissão alterados ou
--                 apagados, pagamentos e ajustes de comissão; caixa (fechamento, diferença);
--                 regras de comissão; desconto/acréscimo manual no atendimento; valor de
--                 atendimento já concluído
--   estorno       estornos
--   cancelamento  atendimento concluído que deixa de estar concluído
--   estoque       produtos (preço, custo, mínimo, ativo) e movimentos de estoque que não são venda
--   permissoes    acessos da equipe (papel, ativo) e permissões dos profissionais
--   configuracoes barbearia, unidades, financeiro, formas de pagamento e taxas, profissionais
--   precos        serviços, adicionais, preços por profissional, planos e versões dos planos
-- Quem: o nome do profissional ligado ao login (ou o e-mail do login), "site do cliente",
-- "função do servidor" ou "sistema" (tarefas agendadas, SQL Editor).

create table barberium.audit_log (
  id bigint generated always as identity primary key,
  criado_em timestamptz not null default now(),
  transacao bigint not null default txid_current(),
  barbershop_id uuid references public.barbershops(id) on delete cascade,
  categoria text not null check (categoria in ('dinheiro', 'estorno', 'cancelamento', 'estoque', 'permissoes', 'configuracoes', 'precos')),
  tabela text not null,
  rotulo text not null,
  operacao text not null check (operacao in ('criou', 'alterou', 'apagou')),
  registro_id text,
  quem_user_id uuid,
  quem text not null,
  antes jsonb not null default '{}'::jsonb,
  depois jsonb not null default '{}'::jsonb
);
create index audit_log_criado_em on barberium.audit_log (criado_em desc);
create index audit_log_barbearia on barberium.audit_log (barbershop_id, criado_em desc);
create index audit_log_transacao on barberium.audit_log (transacao, tabela, registro_id);
alter table barberium.audit_log enable row level security;
revoke all on barberium.audit_log from public, anon, authenticated;
comment on table barberium.audit_log is
  'Histórico de alterações de dinheiro, estorno, cancelamento de concluído, estoque, permissões, configurações e preços. Só o dono do Barberium lê (painel). Etapa 8.';

-- Campos que mudaram entre duas versões de um registro. Campos jsonb (configurações,
-- permissões) são comparados campo a campo ("settings.client_maintenance_mode"); dentro deles,
-- um campo que não existia e aparece desligado ou vazio (ou o contrário) não conta.
create function barberium.diferenca_de_registro(p_antes jsonb, p_depois jsonb, out antes jsonb, out depois jsonb)
language plpgsql
immutable
set search_path to 'pg_temp'
as $function$
declare k text; k2 text; va jsonb; vd jsonb;
begin
  antes := '{}'::jsonb; depois := '{}'::jsonb;
  for k in select jsonb_object_keys(coalesce(p_antes, '{}'::jsonb) || coalesce(p_depois, '{}'::jsonb)) loop
    continue when k in ('updated_at', 'created_at');
    va := p_antes -> k; vd := p_depois -> k;
    continue when va is not distinct from vd;
    if jsonb_typeof(va) = 'object' and jsonb_typeof(vd) = 'object' then
      for k2 in select jsonb_object_keys(va || vd) loop
        -- Campo que não existia e passa a existir vazio ou desligado (ou o contrário) não é mudança.
        continue when (va -> k2) is null and (vd -> k2) in ('false', 'null', '""', '[]', '{}');
        continue when (vd -> k2) is null and (va -> k2) in ('false', 'null', '""', '[]', '{}');
        if (va -> k2) is distinct from (vd -> k2) then
          antes := antes || jsonb_build_object(k || '.' || k2, coalesce(va -> k2, 'null'::jsonb));
          depois := depois || jsonb_build_object(k || '.' || k2, coalesce(vd -> k2, 'null'::jsonb));
        end if;
      end loop;
    else
      antes := antes || jsonb_build_object(k, coalesce(va, 'null'::jsonb));
      depois := depois || jsonb_build_object(k, coalesce(vd, 'null'::jsonb));
    end if;
  end loop;
end
$function$;

-- Tira as chaves em que antes e depois ficaram iguais (depois de juntar mudanças).
create function barberium.so_o_que_mudou(p_antes jsonb, p_depois jsonb, out antes jsonb, out depois jsonb)
language sql
immutable
set search_path to 'pg_temp'
as $function$
  select coalesce(jsonb_object_agg(k, p_antes -> k) filter (where k is not null), '{}'::jsonb),
         coalesce(jsonb_object_agg(k, p_depois -> k) filter (where k is not null), '{}'::jsonb)
  from (select k from jsonb_object_keys(coalesce(p_antes, '{}'::jsonb) || coalesce(p_depois, '{}'::jsonb)) k
        where (p_antes -> k) is distinct from (p_depois -> k)) x
$function$;

-- Gatilho único. Argumentos: categoria, rótulo, campo que leva à barbearia
-- (barbershop_id, id, professional_id, settlement_id, membership_id, provider_id ou plan_id).
create function barberium.registrar_alteracao()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'barberium', 'auth', 'pg_temp'
as $function$
declare
  v_categoria text := TG_ARGV[0];
  v_rotulo text := TG_ARGV[1];
  v_campo text := coalesce(TG_ARGV[2], 'barbershop_id');
  v_old jsonb := case when TG_OP <> 'INSERT' then to_jsonb(OLD) end;
  v_new jsonb := case when TG_OP <> 'DELETE' then to_jsonb(NEW) end;
  v_linha jsonb;
  v_op text := case TG_OP when 'INSERT' then 'criou' when 'UPDATE' then 'alterou' else 'apagou' end;
  v_antes jsonb;
  v_depois jsonb;
  v_registro text;
  v_barbearia uuid;
  v_uid uuid;
  v_papel text;
  v_quem text;
  a barberium.audit_log%rowtype;
begin
  v_linha := coalesce(v_new, v_old);
  if TG_OP = 'UPDATE' then
    select d.antes, d.depois into v_antes, v_depois from barberium.diferenca_de_registro(v_old, v_new) d;
    if v_antes = '{}'::jsonb then return null; end if;
  elsif TG_OP = 'INSERT' then
    v_antes := '{}'::jsonb; v_depois := jsonb_strip_nulls(v_new - 'created_at' - 'updated_at');
  else
    v_antes := jsonb_strip_nulls(v_old - 'created_at' - 'updated_at'); v_depois := '{}'::jsonb;
  end if;
  v_registro := coalesce(v_linha ->> 'id', nullif(concat_ws('/', v_linha ->> 'professional_id', v_linha ->> 'service_id', v_linha ->> 'product_id'), ''));

  -- Na mesma chamada ao banco, mais uma mudança no mesmo registro: junta na linha anterior.
  select * into a from barberium.audit_log
  where transacao = txid_current() and tabela = TG_TABLE_NAME and registro_id is not distinct from v_registro and operacao <> 'apagou'
  order by id desc limit 1;
  if found then
    if a.operacao = 'criou' then
      if v_op = 'apagou' then delete from barberium.audit_log where id = a.id; return null; end if;
      update barberium.audit_log set depois = jsonb_strip_nulls(a.depois || v_depois) where id = a.id;
      return null;
    end if;
    if v_op = 'apagou' then
      update barberium.audit_log set operacao = 'apagou', antes = v_antes || a.antes, depois = '{}'::jsonb where id = a.id;
      return null;
    end if;
    select m.antes, m.depois into v_antes, v_depois from barberium.so_o_que_mudou(v_antes || a.antes, a.depois || v_depois) m;
    if v_antes = '{}'::jsonb then delete from barberium.audit_log where id = a.id;
    else update barberium.audit_log set antes = v_antes, depois = v_depois where id = a.id;
    end if;
    return null;
  end if;

  begin
    v_barbearia := case v_campo
      when 'barbershop_id' then (v_linha ->> 'barbershop_id')::uuid
      when 'id' then (v_linha ->> 'id')::uuid
      when 'professional_id' then (select barbershop_id from public.professionals where id = (v_linha ->> 'professional_id')::uuid)
      when 'settlement_id' then (select barbershop_id from public.commission_settlements where id = (v_linha ->> 'settlement_id')::uuid)
      when 'membership_id' then (select barbershop_id from public.customer_memberships where id = (v_linha ->> 'membership_id')::uuid)
      when 'provider_id' then (select barbershop_id from public.payment_providers where id = (v_linha ->> 'provider_id')::uuid)
      when 'plan_id' then (select barbershop_id from public.membership_plans where id = (v_linha ->> 'plan_id')::uuid)
    end;
    if not exists (select 1 from public.barbershops where id = v_barbearia) then v_barbearia := null; end if;
  exception when others then v_barbearia := null;
  end;

  begin
    v_uid := nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid;
    v_papel := nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role';
  exception when others then v_uid := null; v_papel := null;
  end;
  if v_uid is not null then
    select coalesce(p.name, u.email) into v_quem
    from auth.users u
    left join public.barbershop_members m on m.auth_user_id = u.id and m.barbershop_id = v_barbearia
    left join public.professionals p on p.id = m.professional_id
    where u.id = v_uid
    order by p.name nulls last
    limit 1;
    v_quem := coalesce(v_quem, 'login ' || left(v_uid::text, 8));
    if exists (select 1 from barberium.platform_admins where auth_user_id = v_uid) then v_quem := v_quem || ' (dono do Barberium)'; end if;
  else
    v_quem := case v_papel when 'anon' then 'site do cliente' when 'service_role' then 'função do servidor' else 'sistema' end;
  end if;

  insert into barberium.audit_log (barbershop_id, categoria, tabela, rotulo, operacao, registro_id, quem_user_id, quem, antes, depois)
  values (v_barbearia, v_categoria, TG_TABLE_NAME, v_rotulo, v_op, v_registro, v_uid, v_quem, v_antes, v_depois);
  return null;
end
$function$;

-- Dinheiro
create trigger trg_auditoria after update or delete on public.appointment_payments
  for each row execute function barberium.registrar_alteracao('dinheiro', 'pagamento de atendimento');
create trigger trg_auditoria after update or delete on public.product_sale_payments
  for each row execute function barberium.registrar_alteracao('dinheiro', 'pagamento de venda de produto');
create trigger trg_auditoria after update or delete on public.membership_payments
  for each row execute function barberium.registrar_alteracao('dinheiro', 'pagamento de plano', 'membership_id');
create trigger trg_auditoria after update or delete on public.expenses
  for each row execute function barberium.registrar_alteracao('dinheiro', 'despesa');
create trigger trg_auditoria after insert or update or delete on public.recurring_expenses
  for each row execute function barberium.registrar_alteracao('dinheiro', 'despesa recorrente');
create trigger trg_auditoria after update or delete on public.commission_settlements
  for each row execute function barberium.registrar_alteracao('dinheiro', 'acerto de comissão');
create trigger trg_auditoria after insert or update or delete on public.commission_settlement_payments
  for each row execute function barberium.registrar_alteracao('dinheiro', 'pagamento de comissão', 'settlement_id');
create trigger trg_auditoria after insert or update or delete on public.commission_settlement_adjustments
  for each row execute function barberium.registrar_alteracao('dinheiro', 'ajuste de comissão', 'settlement_id');
create trigger trg_auditoria after update or delete on public.cash_sessions
  for each row execute function barberium.registrar_alteracao('dinheiro', 'caixa');
create trigger trg_auditoria after insert or update or delete on public.commission_profiles
  for each row execute function barberium.registrar_alteracao('dinheiro', 'comissão padrão do profissional');
create trigger trg_auditoria after insert or update or delete on public.commission_service_rules
  for each row execute function barberium.registrar_alteracao('dinheiro', 'comissão por serviço', 'professional_id');
create trigger trg_auditoria after insert or update or delete on public.product_commission_profiles
  for each row execute function barberium.registrar_alteracao('dinheiro', 'comissão padrão de produtos');
create trigger trg_auditoria after insert or update or delete on public.product_commission_rules
  for each row execute function barberium.registrar_alteracao('dinheiro', 'comissão por produto', 'professional_id');
create trigger trg_auditoria_valor after update of manual_adjustment_cents, total_price_cents on public.appointments
  for each row
  when (old.manual_adjustment_cents is distinct from new.manual_adjustment_cents
        or (old.status = 'completed' and new.status = 'completed' and old.total_price_cents is distinct from new.total_price_cents))
  execute function barberium.registrar_alteracao('dinheiro', 'valor do atendimento');

-- Estorno e cancelamento de atendimento concluído
create trigger trg_auditoria after insert or update or delete on public.finance_refunds
  for each row execute function barberium.registrar_alteracao('estorno', 'estorno');
create trigger trg_auditoria_cancelamento after update of status on public.appointments
  for each row when (old.status = 'completed' and new.status is distinct from 'completed')
  execute function barberium.registrar_alteracao('cancelamento', 'atendimento concluído');

-- Estoque
create trigger trg_auditoria after insert or delete or update of name, cost_cents, price_cents, min_stock, is_active on public.products
  for each row execute function barberium.registrar_alteracao('estoque', 'produto');
create trigger trg_auditoria after insert on public.product_stock_movements
  for each row when (new.movement_type not in ('sale', 'sale_return'))
  execute function barberium.registrar_alteracao('estoque', 'movimento de estoque');
create trigger trg_auditoria_alteracao after update or delete on public.product_stock_movements
  for each row execute function barberium.registrar_alteracao('estoque', 'movimento de estoque');

-- Permissões
create trigger trg_auditoria after insert or update or delete on public.barbershop_members
  for each row execute function barberium.registrar_alteracao('permissoes', 'acesso da equipe');
create trigger trg_auditoria after insert or update or delete on public.professional_permissions
  for each row execute function barberium.registrar_alteracao('permissoes', 'permissões do profissional');

-- Configurações
create trigger trg_auditoria after update of name, status, timezone, settings on public.barbershops
  for each row execute function barberium.registrar_alteracao('configuracoes', 'barbearia', 'id');
create trigger trg_auditoria after insert or update or delete on public.units
  for each row execute function barberium.registrar_alteracao('configuracoes', 'unidade');
create trigger trg_auditoria after insert or update or delete on public.finance_settings
  for each row execute function barberium.registrar_alteracao('configuracoes', 'configurações do financeiro');
create trigger trg_auditoria after insert or update or delete on public.payment_providers
  for each row execute function barberium.registrar_alteracao('configuracoes', 'forma de pagamento');
create trigger trg_auditoria after insert or update or delete on public.payment_fee_rules
  for each row execute function barberium.registrar_alteracao('configuracoes', 'taxa de pagamento', 'provider_id');
create trigger trg_auditoria after insert or delete or update of name, unit_id, is_active, settings on public.professionals
  for each row execute function barberium.registrar_alteracao('configuracoes', 'profissional');

-- Preços
create trigger trg_auditoria after insert or delete or update of name, price_cents, duration_min, is_active, service_kind, settings on public.services
  for each row execute function barberium.registrar_alteracao('precos', 'serviço');
create trigger trg_auditoria after insert or update or delete on public.service_addons
  for each row execute function barberium.registrar_alteracao('precos', 'adicional do serviço');
create trigger trg_auditoria after insert or update or delete on public.professional_services
  for each row execute function barberium.registrar_alteracao('precos', 'preço do profissional', 'professional_id');
create trigger trg_auditoria after insert or update or delete on public.membership_plans
  for each row execute function barberium.registrar_alteracao('precos', 'plano');
create trigger trg_auditoria after insert on public.membership_plan_versions
  for each row execute function barberium.registrar_alteracao('precos', 'versão do plano', 'plan_id');

create function public.barberium_platform_audit_log(p_barbearia text default null, p_categoria text default null, p_dias integer default 30)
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
      'id', a.id, 'criado_em', a.criado_em, 'barbershop_slug', b.slug, 'barbershop_name', b.name,
      'categoria', a.categoria, 'rotulo', a.rotulo, 'operacao', a.operacao, 'tabela', a.tabela, 'registro_id', a.registro_id,
      'quem', a.quem, 'antes', a.antes, 'depois', a.depois) order by a.criado_em desc, a.id desc)
    from (select * from barberium.audit_log x
          where x.criado_em >= now() - make_interval(days => greatest(1, least(coalesce(p_dias, 30), 366)))
            and (p_categoria is null or x.categoria = p_categoria)
            and (p_barbearia is null or x.barbershop_id = (select id from public.barbershops where slug = p_barbearia))
          order by x.criado_em desc, x.id desc limit 300) a
    left join public.barbershops b on b.id = a.barbershop_id
  ), '[]'::jsonb);
end
$function$;

revoke all on function barberium.diferenca_de_registro(jsonb, jsonb) from public, anon, authenticated;
revoke all on function barberium.so_o_que_mudou(jsonb, jsonb) from public, anon, authenticated;
revoke all on function barberium.registrar_alteracao() from public, anon, authenticated;
revoke all on function public.barberium_platform_audit_log(text, text, integer) from public, anon;
grant execute on function public.barberium_platform_audit_log(text, text, integer) to authenticated, service_role;
