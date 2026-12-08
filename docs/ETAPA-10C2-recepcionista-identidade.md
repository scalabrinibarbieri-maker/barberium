# Etapa 10C2 — Contrato simulado de identidade

Base: `272d2106155176502e76c7f649991de6d1c7e64d`. Staging 48085121404 e produção 48087226495 concluídos com sucesso. Os hashes dos módulos da recepcionista, testes e índice de documentação anteriores foram conferidos com a árvore desse commit.

## Escopo

`recepcionista/identidade.mjs` verifica um envelope interno assinado por HMAC-SHA256, com chave distinta por instância, timestamp, identificador de evento e remetente individual em formato internacional. Esse envelope é um contrato experimental entre componentes de servidor; não é o formato de webhook do WhatsApp nem prova que o provedor foi autenticado. O adaptador futuro deverá validar a origem do evento e resolver com segurança o remetente (incluindo os identificadores opacos do canal) antes de assinar. Nenhuma chave real é fornecida.

O tenant/unidade vem da configuração do servidor. O número sozinho não autoriza o acesso. O repositório confiável injetado deve devolver um vínculo previamente consentido, específico de instância, tenant, unidade, telefone e conta, com token de acesso e prazo de validade. O verificador usa exclusivamente o contrato existente `barberium_get_customer_portal(p_barbershop_slug, p_access_token)` (definição em `supabase/migrations/20260916171422_v12_history_readers_plan_versions.sql`), que retorna o cliente associado ao token não revogado daquela barbearia. Compara o ID e o telefone do cadastro, verifica novamente o vínculo depois da consulta e retorna somente o status. Não repassa o portal, credenciais ou informações pessoais ao modelo. Nenhuma mutação ou consulta de agenda pessoal é liberada.

O link atual de acesso do cliente (`20261127100000_link_de_acesso_do_cliente.sql`) é gerado pela equipe e enviado ao número cadastrado. Não será pedido ao cliente que cole tokens ou links no chat. A criação de um vínculo específico para a recepcionista ainda exige desenho e implementação do fluxo de consentimento/autorização, armazenamento de credenciais e revogação. Preferir credencial específica de escopo mínimo antes de produção; o token existente dá acesso ao portal inteiro e sua reutilização aqui é apenas prova do contrato com RPC fictícia. O status positivo não é credencial para operações futuras: qualquer operação deverá revalidar autorização no servidor.

## Limitações e próximos passos

- Apenas `ambiente: 'teste'`; dependências são injetadas e usadas exclusivamente com fixtures nos testes. Não há HTTP, integração de banco, webhook, persistência de vínculo, endpoint ou conexão WhatsApp. A flag de ambiente sozinha não constitui isolamento de rede; o serviço real precisa de credenciais e rede separadas da produção.
- Deduplicação em memória, por instância e ID, com janela temporal e limite que recusa novos eventos se cheio. Não sobrevive ao reinício nem coordena múltiplos processos. Não há garantia de idempotência durável ou ordenação de eventos.
- A segunda leitura do vínculo protege os cenários simulados de troca/revogação durante a RPC, mas não oferece atomicidade distribuída com o banco nem impede mudanças posteriores. Não autorizar mutações a partir do status retornado.
- Próxima etapa: desenhar vínculo consentido, credenciais de escopo restrito, armazenamento e revogação, adaptador de teste real e isolamento verificável. Validar as regras e permissões no Supabase de teste antes de qualquer operação real. Cancelamentos, reagendamentos, planos e idempotência transacional seguem pendentes.

## Testes e instalação

`node --test testes/unit/*.test.mjs`: 63 testes aprovados, dos quais 19 novos para identidade. O wrapper `testes/e2e/recepcionista-identidade.spec.js` integra os testes unitários ao fluxo existente do GitHub; não é um teste de ponta a ponta do WhatsApp.

O pacote adiciona o módulo, os dois arquivos de teste, este documento e atualiza `docs/README.md`. Não altera migrations, workflows, módulos anteriores ou arquivos publicados. Para reverter, remover os quatro arquivos novos e a entrada deste documento no índice. Validar staging; não requer publicação em produção.
