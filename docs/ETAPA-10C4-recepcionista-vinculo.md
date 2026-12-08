# Etapa 10C4 — Consentimento para vínculo do cliente (protótipo)

Base: `28641fdaa8a2d073176a12624136e431fb193b62`. O GitHub confirmou os workflows de staging e produção da 10C3. Os hashes dos quatro módulos anteriores, cinco arquivos de testes unitários e índice da documentação coincidem com a árvore desse commit; a cópia local foi reconstruída do ZIP da 9D5 e dos pacotes 10A–10C3.

## Fluxo proposto

1. O cliente entra no portal com seu token de acesso existente. Um futuro endpoint de servidor, protegido contra CSRF, receberá a solicitação de vínculo e selecionará a instância autorizada. Não solicitar tokens no WhatsApp.
2. O módulo `recepcionista/vinculo.mjs` consulta o contrato `barberium_get_customer_portal`, usando o slug da configuração confiável. Obtém o ID e o telefone cadastrado do cliente; não aceita telefone fornecido pelo modelo ou pela solicitação.
3. Gera desafio aleatório de oito dígitos, com validade de cinco minutos e cinco tentativas. O código só vai ao adaptador de envio; no registro pendente fica um HMAC, não o código em claro. O portal recebe somente o ID do desafio e o prazo. Bloqueia reenvio imediato e múltiplos desafios ativos do mesmo escopo.
4. O cliente digita o código no portal. O módulo revalida o token e exige mesma conta, token, instância, unidade e telefone. Consome o desafio uma única vez, de forma síncrona no processo de teste. O vínculo dura 24 horas nesta simulação (prazo escolhido para o protótipo, não política comercial definitiva).
5. O cliente poderá revogar o vínculo; o módulo fornece `buscarVinculo` compatível com o verificador de identidade 10C2. A busca é exclusivamente interna ao servidor: contém o token e nunca deve ser exposta a um modelo, log ou endpoint público. O verificador ainda consulta o portal e revalida o vínculo antes de retornar seu status.

## Limites de segurança e próximos passos

Não há endpoint, interface do portal, adaptador WhatsApp, banco de vínculos nem consulta pessoal efetiva. O RPC e o envio são injetados e simulados nos testes. O transporte real 10C3 continua restrito às duas RPCs de catálogo/horários; não foi ampliado. O código do protótipo recusa ambiente de produção. O token do portal ainda é amplo e fica em memória após consentimento; não usar este módulo com clientes reais. A revogação demonstrada usa sessão válida e cancela o vínculo e desafio no escopo do cliente. Para uso real, implementar revogação também por suporte/alteração de telefone e conta, credenciais de escopo mínimo, criptografia em repouso, armazenamento persistente e operações atômicas entre processos, limites distribuídos por conta, IP e número, proteção contra abuso de envio, verificação de posse atual do número, consentimento explícito para finalidade e prazo, e auditoria sem segredos. A confirmação de vínculo não autoriza mutações na agenda: cada operação sensível terá confirmação específica e revalidação de propriedade/idempotência. Não registrar tokens, códigos, telefones ou conteúdo de mensagens nos logs. Uma nova inicialização perde todos os vínculos e limites deste protótipo. O Supabase de produção não foi acessado nem alterado.

## Validação e reversão

`node --test testes/unit/*.test.mjs`: 98 aprovados, incluindo 19 novos testes de consentimento, expiração, concorrência, revogação, isolamento e compatibilidade com 10C2. O wrapper Playwright inclui a suíte no CI existente. As montagens localmente comparadas com o mesmo commit não alteraram os arquivos do site. Nenhuma migration ou workflow foi modificado. Para reverter, remover os três arquivos novos de código/testes, este documento e sua entrada no índice. Não é necessário publicar em produção.
