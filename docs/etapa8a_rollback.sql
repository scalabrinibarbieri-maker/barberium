-- Barberium · Etapa 8 (parte 1) · Registro de erros · ROLLBACK
-- Tira as funções e a tabela do registro de erros (os registros guardados se perdem).
--
-- Ordem:
--   1. Site: volte o site para a versão anterior (as páginas chamam barberium_report_error;
--      sem a função, a chamada falha em silêncio, sem aviso na tela). Apague o vigia
--      (.github/workflows/vigia.yml), senão ele falha todo dia por não achar a tabela.
--   2. Supabase, SQL Editor: rode este arquivo inteiro. Ou entra tudo, ou nada.
--   3. Repositório: apague supabase/migrations/20261127200000_registro_de_erros.sql e
--      supabase/testes/17_registro_de_erros.sql, e volte a lista de 05_acesso_e_permissoes.sql.

begin;

drop function public.barberium_platform_error_log(integer);
drop function public.barberium_report_error(text, text, text, text, integer, text, text, text, text, text);
drop function barberium.limpar_mensagem_de_erro(text);
drop table barberium.error_log;

delete from supabase_migrations.schema_migrations where version = '20261127200000';

commit;
