# Etapa 10C9A — Concorrência da agenda (laboratório)

Base: `a5ab5f2ad921db5a84c7fa8922501991edbb1350`. O ensaio 10C8 passou pelo workflow do GitHub, mas seus objetos temporários não são compartilháveis entre conexões. Esta etapa testa a mesma fronteira em duas sessões PostgreSQL independentes. Não é uma integração definitiva com Supabase de staging.

## Execução

`supabase/testes/recepcionista_concorrencia_lab.py` é chamado pelo runner de caracterização após a suíte SQL completa. Não roda quando o runner recebe uma lista explícita de arquivos. Usa a biblioteca padrão Python e psql; nenhuma dependência externa nova. Recusa qualquer URL diferente da conexão literal do cluster reconstruído (loopback IPv4, porta 55432, postgres); também verifica o marcador do diretório do cluster e a marca de dados fictícios antes de escrever.

Cria o schema de ensaio `rec_lab_10c9` (fora da API), reutiliza o DDL da 10C8, substitui as tabelas temporárias por tabelas compartilhadas, habilita RLS e revoga acesso aos papéis anon, authenticated e service_role. O executor continua SECURITY INVOKER; as sessões de ensaio usam postgres. Isso não comprova privilégios mínimos de um papel de serviço definitivo. As confirmações são pré-cadastradas por fixture confiável.

O teste observa a primeira transação aberta em pg_stat_activity e o bloqueio real da segunda por pg_blocking_pids antes de liberar a primeira. Confere:

- Uma repetição concorrente da mesma confirmação deve devolver o mesmo resultado, sem token e sem duplicar agendamento; o diário deve corresponder ao agendamento gravado.
- Uma revogação que adquire o bloqueio antes da tentativa de cancelar deve impedir a escrita após o commit, preservar o horário e não consumir a confirmação.
- Os papéis de API não recebem acesso ao schema ou à função de laboratório.

As sessões têm timeouts. O schema de ensaio é removido ao final; como o teste exige commits em conexões independentes, os dados fictícios criados na agenda e o token de teste ficam no banco local descartável, que termina com o job. Não usar em um banco persistente ou remoto. A integração só é aprovada se o novo ensaio passar; sua execução é registrada separadamente da contagem das conferências SQL tradicionais.

## Validação e limites

137 testes unitários JavaScript anteriores aprovados localmente; sintaxe Python e Bash, geração do DDL adaptado, recusa de URL externa e montagem dos dois ambientes verificadas. Não há psql/PostgreSQL instalado no ambiente de preparação; os novos cenários multissessão ainda não foram executados. O CI deverá confirmá-los. A consulta ao conector Supabase em etapa anterior não encontrou os projetos do Barberium.

Esta entrega não adiciona migration, endpoint, papel de serviço, credencial real ou integração HTTP. Continua pendente a validação de conflitos simultâneos entre confirmações distintas, a persistência definitiva e o transporte de escrita para staging com privilégios mínimos. Não ativar escrita real ou publicar em produção por causa deste pacote.

Reversão: restaurar `supabase/testes/rodar_testes.sh` da base e remover o script Python e este documento.
