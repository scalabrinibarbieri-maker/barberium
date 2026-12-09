# Etapa 10C9B — Ponte de escrita Node/PostgreSQL no laboratório

Base: `bf670ed0a9a334d97a53e7b80e97d4440e019389`. O workflow 10C9A foi aprovado em staging; a publicação de produção estava na fila quando consultada. O conector Supabase não disponibiliza os projetos do Barberium. Não houve acesso ao banco remoto nem criação de migration. Esta entrega é uma etapa intermediária, NÃO integração definitiva com o Supabase de teste.

## Contrato

- `recepcionista/transacao-agenda-lab.mjs` aceita somente quatro campos: ID do vínculo, ID da confirmação previamente registrada, token fictício de 64 caracteres hexadecimais e ação exata (agendar, reagendar, cancelar). Não aceita SQL livre nem nome de RPC ou unidade fornecidos pelo modelo. A fronteira SQL da 10C8/9A determina a unidade e o cliente a partir do vínculo.
- Usa psql sem shell, endereço fixo `127.0.0.1:55432`, usuário postgres, checagem do diretório do cluster e marca de dados fictícios **na mesma transação** que a operação. O token fictício é enviado via stdin, codificado em hexadecimal (não é criptografia); não aparece nos argumentos ou na resposta. O resultado é estritamente limitado ao código e ID do agendamento. Erros do psql não são propagados ao usuário. Não repetir automaticamente resultados indeterminados.
- `supabase/testes/recepcionista_transporte_lab.mjs` é um ponto de entrada para testes locais via stdin. Não é endpoint HTTP. Não há servidor novo, integração com o WhatsApp ou acesso da IA a credenciais.
- O ensaio multissessão da 10C9A continua intacto em seus cenários anteriores. No mesmo cluster descartável e com a mesma fronteira transacional, acrescenta chamadas Node para recusa de vínculo revogado, rejeição de token incorreto, reagendamento, cancelamento, agendamento, repetição e conflito de horário. A verificação consulta as tabelas reais do banco reconstruído. As autorizações são registradas por fixture confiável, não por consentimento real. O banco é descartado no término do job; não executar em outro ambiente.
- O módulo não está integrado ao executor simulado 10C7 nem ao diário SQLite. O diário de confirmação utilizado pelo ensaio é o próprio diário SQL da 10C8, em transação com a agenda. A união com autenticação, consentimento e uma persistência definitiva precisa ser projetada e validada antes de qualquer uso remoto.

## Validação

145 testes unitários Node aprovados localmente (8 novos), sintaxe do Python e dos novos módulos JavaScript conferida. O script CI deverá executar os cenários reais da ponte e os testes de concorrência anteriores. Não há psql/PostgreSQL/Supabase CLI disponível no ambiente de preparação. A suíte real ainda não foi executada nesta versão.

## Próximo passo obrigatório

Conectar explicitamente o projeto Supabase de TESTE do Barberium e confirmar suas permissões; não usar o projeto de outra aplicação. Preparar esquema persistente privado, papel de serviço limitado, autorização vinculada à identidade autenticada, revogação, trilha de confirmação e reconciliação de falhas. Revisar segurança e advisors; executar testes de concorrência entre confirmações distintas, validação transacional e testes de privilégios antes de abrir qualquer transporte remoto. Manter produção e clientes reais desativados. Nenhum segredo deve ser enviado por chat ou gravado no repositório. Não tornar este módulo de laboratório um serviço remoto.

Reversão: restaurar `supabase/testes/recepcionista_concorrencia_lab.py` da base e remover os quatro novos arquivos de código/testes e este documento. Não há schema remoto a reverter.
