-- Barberium · Etapa 7h (parte 4) · Acesso do cliente em outro aparelho por link da barbearia
--
-- Desde a etapa 0, o acesso ao perfil só por nome + WhatsApp está suspenso
-- (barberium_customer_open_profile responde PROFILE_VERIFICATION_REQUIRED), porque qualquer um
-- que soubesse o telefone abria o perfil de outra pessoa. E quem já tem cadastro e agenda num
-- aparelho novo recebe o horário, mas não o perfil (create_appointment não entrega o acesso).
--
-- Decisão do dono (27/10): o acesso volta por um link de uso único, válido por 24 horas, que a
-- barbearia envia pelo WhatsApp a partir da ficha do cliente (sem API paga). Quem confere que é
-- o cliente é a barbearia, mandando para o número do cadastro.
--
--   - public.customer_access_links: o link guarda só o hash do código (como os acessos dos
--     clientes), quem gerou, quando vence, quando foi usado ou trocado por outro;
--   - barberium_staff_customer_access_link(cliente): o ADM gera o link (o anterior que ainda
--     não foi usado deixa de valer); devolve o código, o vencimento e o WhatsApp do cliente;
--   - barberium_customer_redeem_access_link(barbearia, código): o site do cliente troca o código
--     por um acesso ao perfil neste aparelho. Vale uma vez, só na barbearia do cliente e dentro
--     das 24 horas; senão, ACCESS_LINK_INVALID. Os acessos dos outros aparelhos continuam.

create table public.customer_access_links (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  customer_id uuid not null,
  token_hash bytea not null unique,
  created_by uuid,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  revoked_at timestamptz,
  constraint customer_access_links_customer_id_barbearia_fkey
    foreign key (customer_id, barbershop_id) references public.customers(id, barbershop_id) on delete cascade
);
create index customer_access_links_customer_id_idx on public.customer_access_links(customer_id);
alter table public.customer_access_links enable row level security;
comment on table public.customer_access_links is
  'Links de uso único (24 h) que a barbearia envia ao cliente para abrir o perfil em outro aparelho. Só o hash do código fica guardado.';

create function public.barberium_staff_customer_access_link(p_customer_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'barberium', 'auth', 'extensions', 'pg_temp'
as $function$
declare
  m record;
  c public.customers%rowtype;
  v_codigo text;
  v_vence timestamptz := now() + interval '24 hours';
begin
  if auth.uid() is null then raise exception 'Não autenticado'; end if;
  select * into m from barberium.staff_membership();
  if m.member_id is null or m.role not in ('owner', 'admin') then raise exception 'Acesso exclusivo do ADM'; end if;
  select * into c from public.customers where id = p_customer_id and barbershop_id = m.barbershop_id;
  if c.id is null then raise exception 'Cliente não encontrado'; end if;
  -- Um link valendo por cliente: o anterior ainda não usado deixa de valer.
  update public.customer_access_links set revoked_at = now()
  where customer_id = c.id and used_at is null and revoked_at is null;
  -- 24 bytes aleatórios em base64 para endereço (32 letras, sem "+", "/" ou "=").
  v_codigo := translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/', '-_');
  insert into public.customer_access_links (barbershop_id, customer_id, token_hash, created_by, expires_at)
  values (m.barbershop_id, c.id, extensions.digest(v_codigo, 'sha256'), auth.uid(), v_vence);
  return jsonb_build_object(
    'code', v_codigo,
    'expires_at', v_vence,
    'customer_name', c.full_name,
    'whatsapp', nullif(regexp_replace(coalesce(c.phone_e164, ''), '\D', '', 'g'), ''),
    'barbershop_name', (select name from public.barbershops where id = m.barbershop_id)
  );
end
$function$;

create function public.barberium_customer_redeem_access_link(p_barbershop_slug text, p_token text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'barberium', 'extensions', 'pg_temp'
as $function$
declare
  v_b uuid;
  l public.customer_access_links%rowtype;
  c public.customers%rowtype;
  v_acesso text;
begin
  select id into v_b from public.barbershops where slug = p_barbershop_slug and status = 'active';
  if v_b is null then raise exception 'BARBERSHOP_NOT_FOUND'; end if;
  select * into l from public.customer_access_links
  where token_hash = extensions.digest(coalesce(p_token, ''), 'sha256') and barbershop_id = v_b
  for update;
  -- Não diz o motivo (usado, vencido, trocado ou inexistente): é o mesmo recado para o cliente.
  if l.id is null or l.used_at is not null or l.revoked_at is not null or l.expires_at <= now() then
    raise exception 'ACCESS_LINK_INVALID';
  end if;
  update public.customer_access_links set used_at = now() where id = l.id;
  select * into c from public.customers where id = l.customer_id;
  v_acesso := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.customer_access_tokens (customer_id, token_hash, last_used_at)
  values (c.id, extensions.digest(v_acesso, 'sha256'), now());
  return jsonb_build_object(
    'access_token', v_acesso,
    'customer', jsonb_build_object('id', c.id, 'full_name', c.full_name, 'phone_e164', c.phone_e164, 'birthday', c.birthday)
  );
end
$function$;

revoke all on function public.barberium_staff_customer_access_link(uuid) from public, anon;
grant execute on function public.barberium_staff_customer_access_link(uuid) to authenticated, service_role;
revoke all on function public.barberium_customer_redeem_access_link(text, text) from public;
grant execute on function public.barberium_customer_redeem_access_link(text, text) to anon, authenticated, service_role;
