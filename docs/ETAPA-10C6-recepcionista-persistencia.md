# Etapa 10C6 — Estado local durável e diário de operações (laboratório)

Base: commit `23f7a42821e1f0293db5a547fa8f0e395ff8562a` (10C5). Não há serviço implantado. Nenhuma operação de escrita na agenda real ou no staging foi habilitada nesta entrega.

## Estado local

`recepcionista/estado-local.mjs` utiliza `node:sqlite` (Node 22 com suporte ao módulo; experimental nessa versão), em um diretório absoluto privado do processo Linux, fora do repositório e da pasta publicada. O arquivo é criado com permissões 0600; o diretório deve ter permissões 0700 e pertencer ao usuário do processo. Uma chave aleatória externa de 32 bytes é obrigatória e precisa permanecer estável entre reinícios. Não guardar a chave, banco, arquivos auxiliares SQLite ou dados de clientes no Git; os testes usam diretórios temporários e credenciais fictícias. O conteúdo é cifrado com AES-256-GCM e chaves derivadas separadamente para cifragem e HMAC do desafio. Chave errada e estado ilegível falham de forma fechada. Não há rotação de chave, recuperação de estado, proteção contra restauração de cópia antiga nem armazenamento distribuído nesta etapa. Não usar dados reais.

`criarVinculosTeste` aceita opcionalmente `estado` fornecido por `criarEstadoLocal`. Sem ele, preserva o contrato em memória. As fases de iniciar, confirmar, revogar e consultar executam transações síncronas; nenhum I/O remoto ocorre dentro delas. O desafio, limite de tentativas, cooldown, vínculo e relógio máximo persistem. A confirmação usa consumo transacional. O envio do código permanece simulado. Se o processo cair durante o envio, o desafio não fica pronto e expira normalmente. A consulta de identidade continua revalidando o token no portal como na 10C5. Revogação do token no Supabase não equivale a revogação imediata de todo estado local: revalidação é obrigatória antes de qualquer operação futura.

## Diário de operações

`recepcionista/diario-operacoes.mjs` é uma primitiva interna, não uma interface para IA ou cliente. Recebe uma operação identificada por UUID estável, versão do vínculo e impressão SHA-256 produzida pelo servidor a partir da intenção confirmada. A reserva verifica vínculo corrente e expiração dentro da transação. Uma reserva só recebe uma autorização de execução local; repetição retorna `pendente_conciliacao` ou o estado terminal, nunca uma nova reserva. A finalização exige o identificador de reserva. Resultados `indeterminada` não são automaticamente repetidos. A capacidade é limitada a 10 mil registros, sem descarte automático (falha fechada). A camada não realiza chamadas HTTP, não verifica a assinatura do conteúdo da mensagem e não garante idempotência de ponta a ponta. IDs diferentes ainda representam operações diferentes. A conciliação manual, autenticação de confirmação, revalidação remota imediatamente antes da escrita, transações no banco e proteção contra concorrência entre revogação e escrita remota são pendências. Não expor os métodos internos ou o token ao modelo.

## Verificação e reversão

`node --test testes/unit/*.test.mjs`: 123 testes aprovados, incluindo 13 novos. O teste `testes/e2e/recepcionista-persistencia.spec.js` chama a suíte nova no fluxo Playwright existente. A integração no GitHub ainda deve rodar. Nenhuma migration, workflow ou arquivo publicado foi alterado. Não publicar em produção nesta etapa.

Reversão: restaurar `recepcionista/vinculo.mjs` e `docs/README.md` da base; remover `recepcionista/estado-local.mjs`, `recepcionista/diario-operacoes.mjs`, `testes/unit/recepcionista-10c6.test.mjs`, `testes/e2e/recepcionista-persistencia.spec.js` e este documento. Não apagar bancos locais sem procedimento de recuperação autorizado. Não há banco real criado por este pacote.

Próxima entrega: adaptador de operações de escrita em staging, com clientes fictícios e confirmação autenticada, reusando as regras e RPCs existentes; validar resultados, conflitos e conciliação sem ativar produção. SQLite foi escolhido apenas para o laboratório; a arquitetura definitiva de persistência precisa de revisão antes do piloto.
