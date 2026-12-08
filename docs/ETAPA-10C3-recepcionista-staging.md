# Etapa 10C3 — Transporte real de consulta em staging

Base: `14bee5700136bd60f56d13678faea4e6313e0854` (10C2, staging 48089886493 aprovado). A publicação de produção 48091330487 estava na fila na conferência inicial. Os hashes dos módulos, índice e configuração staging foram comparados com a árvore publicada no GitHub.

## Escopo

`recepcionista/transporte-staging.mjs` usa a Data API do projeto de teste já configurado no repositório. Aceita exclusivamente as RPCs `barberium_get_catalog` e `barberium_get_available_slots`, em duas unidades de dados fictícios já existentes. O endereço é fixado no projeto de teste; a chave é lida do arquivo versionado de configuração pública, sem aceitar chave administrativa, URL fornecida pelo modelo ou redirecionamentos. Usa somente o cabeçalho `apikey` com chave publicável, conforme [documentação Supabase](https://supabase.com/docs/guides/getting-started/api-keys). Valida parâmetros e limita tempo de requisição; não retorna detalhes de erros HTTP. O transporte é uma restrição do componente, não uma nova permissão no banco.

A composição com `criarGatewayConsulta` reaproveita filtros de catálogo, manutenção, unidade e profissional. O teste de integração consulta os dois catálogos reais de staging, recusa IDs de uma unidade na outra, consulta horários da Aurora e verifica bloqueio de mutações. Horários vazios são resposta legítima. Não é teste de carga nem auditoria completa de isolamento no banco. Não há conexão WhatsApp, modelo, endpoint de servidor, vínculo persistente ou agendamentos reais. O verificador de identidade continua simulado: não autorizar acesso pessoal, criação, cancelamento ou reagendamento a partir de um telefone ou de seu status simulado.

## Consentimento e operações pessoais (pendentes)

Antes de liberar qualquer dado pessoal: o cliente deverá iniciar o vínculo em sessão autenticada no portal, receber desafio de uso único pelo canal verificado, confirmar a associação com instância/tenant/unidade e poder revogá-la no portal. O desafio deve expirar, ter limite de tentativas e ser consumido atomicamente. Não colar tokens de acesso no WhatsApp. O desenho ainda exige validação de permissões, credenciais de escopo mínimo e armazenamento durável; não criar vínculo nem persistir tokens nesta etapa. Mutação futura exige confirmação vinculada à proposta, revalidação de propriedade e regras de planos e idempotência transacional.

## Validação e reversão

`node --test testes/unit/*.test.mjs`: 79 aprovados (16 novos). O wrapper Playwright executa os testes unitários e o novo teste de integração de leitura no fluxo staging. A tentativa local de consulta real retornou indisponibilidade; portanto a integração de rede ainda não está validada. O GitHub deverá confirmar, sem mascarar erros de rede. Não publicar em produção: não há alteração de arquivos do site, migration ou workflow. Para reverter, remover o módulo, os dois arquivos de teste, este documento e sua entrada no índice.
