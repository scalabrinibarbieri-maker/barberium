# Etapa 10C1 — Gateway restrito de consulta à agenda

Base: `aa28d7b8f6ddeb175124d0da660872489d9957d1` (10B). Primeira parte da 10C; não habilita a recepcionista em produção.

## Implementação

`recepcionista/agenda-consulta.mjs` recebe um transporte RPC injetado e uma lista de instâncias configuradas pelo servidor. Aceita somente ambiente declarado `teste`. Permite exclusivamente `barberium_get_catalog` e `barberium_get_available_slots`, com os parâmetros encontrados em `app.js` e as estruturas das migrations oficiais. O catálogo usa preços e durações por profissional, não valores inventados pelo modelo. Consulta de horários revalida o catálogo; manutenção, configuração desconhecida, combinação inválida ou resposta fora do contrato bloqueiam a consulta. O resultado é reduzido aos campos necessários; configurações, contatos e mensagens de erro internas não são retornados.

Não aceita tenant, token, URL ou nome de RPC na ação. O identificador de instância deverá ser obtido de um adaptador autenticado, nunca do modelo ou de texto do cliente. A configuração de ambiente é uma defesa de desenvolvimento, não uma comprovação do destino do transporte. **Não há transporte HTTP, endpoint, credencial, autenticação de canal nem conexão ao Supabase nesta versão.** A injeção permite testar o contrato com respostas fictícias. Não disponibilizar este módulo diretamente a usuários externos.

Todas as consultas pessoais e mutações continuam bloqueadas. O portal atual retorna dados do cliente no âmbito da barbearia, exigindo token legítimo; não basta conhecer seu telefone. A próxima parte exige vínculo autenticado entre canal, cliente, tenant e unidade, revalidação, idempotência durável e definição das regras de planos. Não usar service_role como atalho.

## Validação

14 testes unitários novos: configuração, operações proibidas, tenant, minimização, parâmetros, opções, manutenção, datas, respostas inesperadas e falhas. Rodar `node --test testes/unit/recepcionista-10c1.test.mjs`. O arquivo `testes/e2e/recepcionista-consulta.spec.js` executa esses testes no CI existente. Os 21 testes do simulador 10B permanecem intactos. Não há ensaio com banco de teste real nesta etapa; a compatibilidade efetiva ainda precisa ser demonstrada. O simulador não foi conectado ao gateway.

Nenhuma migration, arquivo do site ou workflow foi alterado. Para reverter, remover os três arquivos novos e a entrada correspondente em `docs/README.md`.
