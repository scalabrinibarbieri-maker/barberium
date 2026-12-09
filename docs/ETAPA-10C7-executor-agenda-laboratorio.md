# Etapa 10C7 — Executor de operações da agenda em laboratório

Base: 755da6f27db5e833ef81cba4b087e054bf84e700. O executor usa a assinatura de uma confirmação emitida pelo adaptador fictício confiável, não por um modelo. Vincula instância, remetente, identificador estável, data de emissão e todos os parâmetros da ação. Prazo de confirmação de laboratório: 120 segundos. O diário 10C6 reserva o identificador antes da tentativa; falhas de transporte ou respostas ambíguas ficam indeterminadas, sem repetição automática. O executor consulta novamente o portal e o vínculo, verifica cliente e unidade e fornece ao simulador apenas os argumentos das RPCs existentes. Não retorna tokens, identificadores nem dados pessoais.

## Limite de segurança

Nenhum transporte de escrita real foi incluído. A função `barberium_create_appointment` (migration 20261022200000) aceita agendar para telefone cadastrado mesmo sem token válido, para suportar o site público. Portanto, uma verificação prévia no executor não garante que a autorização ainda seja válida durante a transação. Cancelamento e reagendamento também precisam de uma fronteira atômica para o vínculo da recepcionista. O estado local não é transacional junto ao PostgreSQL remoto. Uma assinatura interna não demonstra por si só o consentimento de um remetente real; o adaptador WhatsApp ainda não existe. O diário evita a repetição do mesmo identificador, não dois pedidos distintos de conteúdo igual. A confirmação simulada não é prova de gravação real. O modelo jamais deve possuir a chave HMAC nem acesso direto ao executor.

Próxima entrega: definir e validar operações estritas no banco de teste, com autenticação, vínculo, unidade, idempotência e mutação na mesma transação; verificar concorrência, revogação, conflitos e ausência de alterações entre clientes. Só então ativar transporte de escrita restrito e teste de ponta a ponta com dados fictícios. Não alterar a semântica de agendamento público do site. Não publicar em produção antes da validação independente de segurança.

## Validação local

`node --test testes/unit/*.test.mjs` — 137 testes. O novo spec do Playwright invoca os 14 testes novos no workflow já existente. Montagens de produção e teste com mesma versão de referência, sem mudanças em arquivos publicados. Nenhuma migration, workflow ou arquivo do site modificado. Não há teste de rede ou mutação real neste pacote.

## Reversão

Remover `recepcionista/agenda-operacoes-lab.mjs`, `testes/unit/recepcionista-10c7.test.mjs`, `testes/e2e/recepcionista-operacoes-lab.spec.js` e este documento; remover a entrada correspondente do índice, se adicionada. Não há dados remotos ou schema para reverter.
