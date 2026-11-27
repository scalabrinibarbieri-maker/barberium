-- Barberium · Etapa 8 (parte 2) · Histórico de alterações · ROLLBACK
-- Tira os 32 gatilhos, as funções e a tabela do histórico (o histórico guardado se perde).
--
-- Ordem:
--   1. Site: volte o painel para a versão anterior (a seção "Histórico de alterações" chama
--      barberium_platform_audit_log; sem a função, ela mostra o erro, e o resto do painel segue).
--   2. Supabase, SQL Editor: rode este arquivo inteiro. Ou entra tudo, ou nada.
--   3. Repositório: apague supabase/migrations/20261127300000_historico_de_alteracoes.sql e
--      supabase/testes/18_historico_de_alteracoes.sql.

begin;

drop trigger trg_auditoria on public.appointment_payments;
drop trigger trg_auditoria on public.product_sale_payments;
drop trigger trg_auditoria on public.membership_payments;
drop trigger trg_auditoria on public.expenses;
drop trigger trg_auditoria on public.recurring_expenses;
drop trigger trg_auditoria on public.commission_settlements;
drop trigger trg_auditoria on public.commission_settlement_payments;
drop trigger trg_auditoria on public.commission_settlement_adjustments;
drop trigger trg_auditoria on public.cash_sessions;
drop trigger trg_auditoria on public.commission_profiles;
drop trigger trg_auditoria on public.commission_service_rules;
drop trigger trg_auditoria on public.product_commission_profiles;
drop trigger trg_auditoria on public.product_commission_rules;
drop trigger trg_auditoria_valor on public.appointments;
drop trigger trg_auditoria on public.finance_refunds;
drop trigger trg_auditoria_cancelamento on public.appointments;
drop trigger trg_auditoria on public.products;
drop trigger trg_auditoria on public.product_stock_movements;
drop trigger trg_auditoria_alteracao on public.product_stock_movements;
drop trigger trg_auditoria on public.barbershop_members;
drop trigger trg_auditoria on public.professional_permissions;
drop trigger trg_auditoria on public.barbershops;
drop trigger trg_auditoria on public.units;
drop trigger trg_auditoria on public.finance_settings;
drop trigger trg_auditoria on public.payment_providers;
drop trigger trg_auditoria on public.payment_fee_rules;
drop trigger trg_auditoria on public.professionals;
drop trigger trg_auditoria on public.services;
drop trigger trg_auditoria on public.service_addons;
drop trigger trg_auditoria on public.professional_services;
drop trigger trg_auditoria on public.membership_plans;
drop trigger trg_auditoria on public.membership_plan_versions;

drop function public.barberium_platform_audit_log(text, text, integer);
drop function barberium.registrar_alteracao();
drop function barberium.so_o_que_mudou(jsonb, jsonb);
drop function barberium.diferenca_de_registro(jsonb, jsonb);
drop table barberium.audit_log;

delete from supabase_migrations.schema_migrations where version = '20261127300000';

commit;
