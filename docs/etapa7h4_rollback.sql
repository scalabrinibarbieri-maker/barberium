-- Barberium · Etapa 7h (parte 4) · Link de acesso do cliente · ROLLBACK
-- Tira as duas funções e a tabela de links. Os acessos que os clientes já abriram pelo link
-- continuam valendo (ficam em customer_access_tokens, como os outros).
--
-- Ordem:
--   1. Site: volte o site da Área da Equipe e do cliente para a versão anterior (o botão
--      "Enviar acesso" e a abertura do link chamam estas funções).
--   2. Supabase, SQL Editor: rode este arquivo inteiro. Ou entra tudo, ou nada.
--   3. Repositório: apague supabase/migrations/20261127100000_link_de_acesso_do_cliente.sql e
--      supabase/testes/16_link_de_acesso.sql, e volte a lista de 05_acesso_e_permissoes.sql.

begin;

drop function public.barberium_customer_redeem_access_link(text, text);
drop function public.barberium_staff_customer_access_link(uuid);
drop table public.customer_access_links;

delete from supabase_migrations.schema_migrations where version = '20261127100000';

commit;
