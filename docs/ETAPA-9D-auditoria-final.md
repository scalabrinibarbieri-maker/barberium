# Etapa 9D — Auditoria de estabilização

Data: 07/12/2026. Base: `b29e3e3df17df3689224e53d1b0db8776c39ad18` (ZIP GitHub recebido, comentário e integridade conferidos). Publicação de produção 47731871825, concluída com sucesso. Esta etapa não altera o banco nem a produção diretamente.

## Achados confirmados e correções

- `shared/api.js`: um 401 de uma conta antiga podia ser repetido com o token de outra conta; refresh em andamento podia sobrescrever uma sessão nova ou ressuscitar a antiga após logout. Confere identidade (`user.id`, ou mesmo token quando não há id), sessão corrente antes de salvar e antes de repetir a requisição; mantém renovação única concorrente. Sessões sem identidade não comprovada não reaproveitam um token diferente recebido de outra aba. Não muda a chave de armazenamento.
- `sw.js`: navegação com `?acesso=` ou `?convite=` era cacheável. Agora usa rede sem Cache Storage e sem fallback offline para esses links, pois já dependem de rede para validar o código. A próxima ativação elimina os caches antigos do Barberium. Isso não apaga histórico, logs do servidor nem caches de navegadores ainda não atualizados.
- `sw.js`: ativação apagava caches alheios no mesmo domínio. Agora limita a exclusão ao prefixo `barberium-` e aos nomes históricos numerados `scalabrini-client-vN-N` (correção 9D2).

## Validação executada

- `node --test testes/unit/seguranca-9d.test.mjs`: base 3/9 aprovados (6 falhas); corrigida 9/9. Testes simulam rede, armazenamento e service worker; não são testes contra o Supabase real.
- `testes/e2e/sessao.spec.js`: sessão simulada com `user.id` e inclusão dos testes de regressão no Playwright existente para execução futura pelo GitHub. O Playwright não foi executado nesta sessão.
- Montagem de teste e produção bem-sucedida com mesmo commit de referência, 63 arquivos em cada. Somente `shared/api.js` e `sw.js` diferem nas duas comparações. Sintaxe de 30 scripts publicados aprovada com Node 22.
- Diretório `supabase/` idêntico à base, incluindo 108 migrations. Sem mudanças em workflows, layout, regras financeiras ou permissões SQL.
- Triagem por padrões de PEM privado, chave secreta Supabase, token GitHub, JWT literal e URL Postgres com senha literal nos arquivos de texto do ZIP: nenhuma ocorrência desses padrões. Isso não é uma garantia de ausência de segredos nem uma auditoria do histórico Git.

## Cobertura e pendências

- Banco, isolamento, perfis, caixa, comissão e agendamento: suíte existente (18 arquivos SQL) e comparação estrutural passaram no workflow de produção 9C. A varredura de isolamento usa IDs de outro tenant e não possui exceções conhecidas na lista atual; não cobre todas as combinações de parâmetros, concorrência ou todos os endpoints. Não reexecutada localmente, sem Postgres/Supabase de produção acessível nesta sessão.
- Desempenho: montagem, referências e sintaxe aprovadas; sem benchmark independente de latência, Lighthouse, carga ou consultas. Medir em staging antes de escalar.
- Repositório GitHub público confirmado. A documentação da etapa 0 prevê torná-lo privado no fim da estabilização; dono deve decidir/realizar e conferir consumo de Actions e acessos. A privacidade não substitui RLS nem autenticação.
- Backup SQL diário criptografado, workflow existente; verificar restauração em ambiente isolado e implementar cópia de objetos do Storage. Backup do schema e dados não equivale a backup dos arquivos de imagens. Não foi feita restauração nesta auditoria.
- Revisar funções SQL legadas, logs de acesso, rate limiting, RLS e permissões efetivas no Supabase. Sem acesso direto, sem certificação de segurança abrangente. Não apagar funções antigas sem verificação de dependências e uso.
- Antes de IA com acesso real: identidade do cliente pelo canal verificado, vínculo de tenant no servidor, credenciais restritas, operações explícitas de agendar/cancelar/reagendar, idempotência e confirmação, limites de chamadas, auditoria sem dados sensíveis, transferência para humano, teste isolado. Nunca expor service_role ao navegador ou modelo; não confiar em IDs sugeridos pelo modelo. Sem integração WhatsApp nesta etapa.

## Instalação e reversão

Enviar `pacote-etapa9d.zip` na raiz da main. Aguardar Aplicar pacote e Publicar no teste; verificar login, logout, dois usuários/abas, convite e acesso de cliente. Publicar em produção apenas depois de validar a mesma versão no teste. Se precisar reverter, restaurar `shared/api.js`, `sw.js`, `testes/e2e/sessao.spec.js` e `docs/README.md` do commit base e remover `testes/unit/seguranca-9d.test.mjs` e este documento. Não reverter migrations: nenhuma foi alterada. A reversão reintroduz as falhas descritas; preferir corrigir eventual regressão.

## Correção 9D2 (07/12/2026)

O staging da 9D registrou 468 conferências SQL aprovadas e 45/47 testes Playwright aprovados; a migração do service worker antigo falhou duas vezes porque `scalabrini-client-v12-48` permaneceu no cache. O último teste não executou. A correção inclui a família histórica numerada, preserva caches alheios e mantém as correções de sessão e links. O teste unitário e o cenário Playwright foram reforçados para conferir exclusão histórica e preservação de cache alheio. Publicar somente após a suíte completa passar.

Validação local da 9D2: 9/9 testes unitários aprovados; sintaxe do service worker e teste Playwright aprovada; montagem de teste e produção aprovada. A execução local no Chromium foi bloqueada por política do ambiente (ERR_BLOCKED_BY_ADMINISTRATOR em localhost); a suíte Playwright completa deve rodar no GitHub.

## Correção 9D3 (08/12/2026)

Logs do commit `01b8764e97f8d2cf4911c1bf4650d51b76b2067d`: 468/468 conferências SQL; 45/47 testes Playwright aprovados, 1 falha e 1 não executado. A migração agora remove o cache histórico, mas `outro-app` não aparece no resultado. A fixture histórica apaga todos os caches alheios durante a ativação; o teste esperava somente a presença de `reg.active` (que pode estar em `activating`) e abria a página que registra automaticamente outro worker. Isso permite interferência da fixture antes da migração. A hipótese precisa ser confirmada pelo novo teste.

O cenário agora instala o worker histórico numa página neutra servida exclusivamente pelo servidor de teste, aguarda o estado `activated`, o controlador correto e a ausência de workers pendentes, cria o cache alheio e comprova a presença dos dois caches ANTES da publicação simulada. Mantém intacta a asserção final de que somente o cache novo e o alheio sobrevivem; não pula testes nem altera a fixture histórica. Nenhum arquivo do site ou banco é modificado pela 9D3.

Validação local: 9/9 testes unitários, sintaxe do teste corrigido e montagem das duas versões simuladas do site de teste aprovadas. A tentativa de reprodução no Chromium local foi bloqueada por `ERR_BLOCKED_BY_ADMINISTRATOR` ao acessar localhost, antes da instalação do worker. A hipótese e os 47 testes continuam sujeitos ao resultado do GitHub. Não publicar em produção antes de validar a mesma versão em staging.

## Diagnóstico 9D4 (08/12/2026)

O staging do commit `549ab932f4df85c72ff3ab7704cc39dea0eb0a28`, execução 48050088633, voltou a registrar 468/468 verificações SQL e 45/47 testes Playwright aprovados, com uma falha e um teste não executado. As duas tentativas passaram pela asserção inicial dos caches e falharam na asserção final: apenas `barberium-bbbbbbb` existia. A hipótese 9D3 não foi suficiente. O `sw.js` desse commit foi conferido via GitHub e a regra de exclusão não seleciona `outro-app`. A causa exata ainda não está demonstrada.

9D4 acrescenta diagnóstico ao servidor local do teste, sem mudar o código publicado, a fixture original ou a asserção de segurança. Registra cada script de worker servido e cada chamada de `caches.delete`, com origem histórica/atual, URL local, nome do cache e resultado. O registro é aguardado após a exclusão, o que pode alterar marginalmente a temporização do teste; não se trata de prova independente de ausência de condição de corrida. O cache de terceiros agora contém um marcador sintético; exige-se que tanto o cache quanto seu conteúdo sobrevivam à migração. A leitura não recria cache ausente. O log final inclui os caches, registros e marcador. Se falhar, procurar `[9D4 SW]`, `[9D4 DELETE]`, `[9D4 ANTES]` e `[9D4 DEPOIS]` no log.

Validação local: sintaxe, nove testes unitários e montagem das duas versões simuladas. Chromium local bloqueado por política; cenário real não reproduzido localmente. Não considerar este pacote uma correção comprovada nem publicar antes da aprovação integral no GitHub.

## Correção de cobertura 9D5 (08/12/2026)

O log `logs_129954586804.zip` confirma 468 conferências SQL sem falhas, 45/47 testes Playwright aprovados, um reprovado e um não executado. Em ambas as tentativas, `[9D4 ANTES]` comprovou a existência dos caches `outro-app` e `scalabrini-client-v12-48`. `[9D4 DELETE]` atribuiu a exclusão de `outro-app` ao worker histórico (`/sw.js?v=12.4`) e a exclusão de `scalabrini-client-v12-48` ao worker atual (`/sw.js`). Portanto o teste combinado sofre interferência comprovada da fixture antiga. Os logs não demonstram por que o worker histórico voltou a excluir o cache após a espera por `activated`, nem garantem que ele jamais apague caches de terceiros durante uma migração real.

A suíte passa a verificar dois comportamentos independentemente. O cenário histórico continua instalando a fixture original, sem alterar seu comportamento, e exige a remoção do cache antigo, a instalação do novo e um único registro mesmo após abrir a equipe. O novo cenário parte de um contexto sem worker instalado, cria caches reais de duas versões antigas e dois caches alheios (`outro-app` e `scalabrini-client-v12-48-outro`), grava marcadores e comprova os quatro caches antes de instalar o worker atual real, sem instrumentação. Exige a exclusão dos dois antigos, a presença exclusiva do cache atual e dos dois alheios e a preservação exata dos marcadores. Assim a verificação de proteção de terceiros continua obrigatória; a expectativa de proteção contra a fixture histórica não é atribuída ao worker novo. O worker antigo continua tendo seu comportamento destrutivo histórico; a versão atual não recupera conteúdos já excluídos. Total esperado: 48 testes Playwright em vez de 47.

Nenhum arquivo funcional do site, fixture histórica, migration ou workflow foi modificado pela 9D5. Sintaxe do teste, nove testes unitários e montagem das duas versões de staging aprovadas localmente. Nova tentativa de acesso ao servidor local no Chromium retornou `ERR_BLOCKED_BY_ADMINISTRATOR`, antes de instalar qualquer worker; o novo teste de navegador ainda não foi executado localmente. A aprovação dos 48 testes no GitHub é necessária antes de publicar.
