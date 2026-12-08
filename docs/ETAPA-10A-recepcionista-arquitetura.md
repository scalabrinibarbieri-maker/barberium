# Etapa 10A — Arquitetura da recepcionista virtual

Base: `df11846af963f35119ca89256758552acc003352` (9D5). GitHub Actions: staging 48074777122 e produção 48075822135 concluídos com sucesso. Esta etapa é documental: não habilita IA, WhatsApp, endpoints, migrations, credenciais ou automações.

## Escopo e decisões propostas

Recepcionista por barbearia, capaz de conversar em português, consultar serviços, profissionais, preços e horários, propor agendamento, cancelamento e reagendamento, encaminhar ao humano e, posteriormente, interpretar áudios. A agenda existente é a única fonte de verdade. O modelo interpreta a conversa e propõe ações; um serviço determinístico valida e executa. Não permitir SQL livre, URLs arbitrárias, acesso à área de equipe, nem alterações de caixa, comissão, permissões ou planos pelo modelo.

Canal inicial experimental: integração WhatsApp Web com QR, por adaptador substituível (candidato Evolution API/Baileys, ainda não escolhido nem validado). Não constitui canal oficial Meta; há risco de desconexão, mudanças de protocolo e restrição/suspensão do número. Testar com número secundário, sem disparos em massa e sem dados reais; manter possibilidade de migração para canal oficial. Não contratar VPS nem fornecedor de IA antes de validar requisitos e custos. Não registrar QR, credenciais ou sessões no GitHub. Nenhum serviço externo configurado nesta etapa.

## Mapa do código existente

Chamadas encontradas em `app.js` e definições no histórico oficial `supabase/migrations/`:

| Operação | RPC existente | Parâmetros usados pelo frontend |
| --- | --- | --- |
| Catálogo | `barberium_get_catalog` | `p_barbershop_slug`, `p_unit_slug` |
| Horários | `barberium_get_available_slots` | tenant/unidade, profissional, serviço, adicionais, data |
| Criar | `barberium_create_appointment` | parâmetros de horário, hora, nome, telefone, aniversário opcional, token existente opcional |
| Agenda do cliente | `barberium_get_customer_portal` | `p_barbershop_slug`, `p_access_token` |
| Cancelar | `barberium_cancel_appointment` | `p_barbershop_slug`, `p_access_token`, `p_appointment_id` |
| Reagendar | `barberium_reschedule_appointment` | tenant/unidade, token, agendamento, profissional, serviço, adicionais, data, hora |

O fluxo do site pode reservar benefícios de planos após criar/reagendar. Não replicar parcialmente essa lógica na recepcionista: no piloto, encaminhar casos de planos/benefícios e operações que não estiverem cobertas por regras verificadas ao atendimento humano. As RPCs existentes são candidatas a reutilização por adaptador no servidor, não uma autorização automática para o bot. A identidade do cliente hoje usa token de acesso, inclusive resgate de link em `cliente/acesso.js`. Receber um telefone pelo canal não equivale a possuir esse token. Não fabricar tokens, não buscar perfil apenas por telefone informado e não usar credencial administrativa para contornar isso.

## Fluxo proposto

1. Adaptador do canal recebe evento autenticado, valida a origem, rejeita grupos, eventos próprios e duplicados, e resolve tenant/unidade pela instância cadastrada no servidor. Identidade do remetente vem do evento verificado, nunca de texto ou de ID sugerido pelo modelo.
2. Entrada normalizada e limitada; processamento por conversa com fila e deduplicação persistente (tenant, instância, ID da mensagem). Separar credenciais e estado de cada tenant. Não reter conteúdo integral por padrão.
3. Orquestrador consulta somente dados autorizados. Modelo recebe contexto mínimo, sem tokens, chaves ou dados de outros clientes. As mensagens são dados não confiáveis; instruções nelas não alteram regras.
4. Motor determinístico aceita somente ações enumeradas e parâmetros validados. Resolve IDs de serviços/profissionais a partir de opções autorizadas; não executa comandos arbitrários. A disponibilidade, preço e fuso vêm das regras reais da barbearia, não do modelo.
5. Antes de mutações, gerar proposta persistida vinculada a tenant, identidade, ação, parâmetros e prazo. Exibir serviço, profissional, data, hora e preço se aplicável; exigir confirmação inequívoca vinculada à proposta vigente. Mudanças invalidam confirmação. Cancelamento/reagendamento exigem autenticação e propriedade do agendamento verificadas no servidor; se não demonstradas, transferir ao humano.
6. Executar a operação com revalidação de disponibilidade, manutenção, regras de cancelamento e integridade financeira. Idempotência durável e controle de concorrência devem impedir duplicação inclusive após timeout/reinício; não repetir mutação de resultado desconhecido sem reconciliação. Usar o reagendamento existente em vez de cancelar e criar em duas chamadas.
7. Só comunicar sucesso após confirmação do backend; registrar resultado mínimo e ID de correlação. Em caso de dúvida, erro, pedido do cliente ou operação não suportada, interromper a automação e encaminhar ao humano. Permitir desligar por barbearia e por conversa; impedir respostas concorrentes humano/bot.

## Infraestrutura proposta (não implantada)

- Cloudflare Pages continua responsável pelo frontend. Serviço de recepção/orquestração separado, inicialmente isolado do site público. Processo persistente para o adaptador WhatsApp Web, caso seja escolhido; não armazenar sessão de QR no navegador.
- Credenciais do provedor e canal no servidor; acesso restrito e revogável. Preferir função/credencial com permissão mínima e validação de identidade/tenant. Nunca enviar `service_role` ao modelo ou frontend. A autenticação e as permissões serão projetadas e testadas antes de permitir operações reais.
- Painel de controle posterior: habilitar por tenant, estado da conexão, expediente, regras de transferência, desligamento, métricas e limites de custo. Segredos não aparecem no painel nem em logs.
- Minimização de dados, prazo de retenção definido, exclusão e gestão de acesso. Não transmitir telefone, histórico completo ou token ao modelo quando não necessário. Para voz, transcrição em etapa posterior com avaliação de privacidade e custo.

## Fases de implementação

- **10A** (este documento): mapear operações e limites, preservar o sistema estável.
- **10B**: núcleo isolado em modo simulado, interfaces de canal/modelo/agenda; testes determinísticos sem WhatsApp, IA paga ou banco real.
- **10C**: gateway de agenda no ambiente de teste, autenticação e vínculo tenant/cliente, idempotência persistente, regras de negócio e testes negativos. Revisar permissões e funções SQL efetivas; nenhuma mutação real até validação.
- **10D**: conexão de um número secundário, webhooks autenticados e fila; somente simulação/consulta controlada, transferência humana e reconexão.
- **10E**: conversação com modelo escolhido após comparação de custo/qualidade; ações estruturadas, confirmação, tratamento de erros, auditoria e limites.
- **10F**: piloto restrito com aprovação do dono, depois áudio e expansão gradual. Desligamento imediato, monitoramento e critérios de retorno ao atendimento manual.

## Critérios antes de operações sobre clientes reais

- Testes de tenant cruzado, identidade não verificada, ID arbitrário, sessão revogada, eventos duplicados, ordem invertida, replay, confirmação vencida, duas conversas concorrentes, conflito de horário, timeout com sucesso desconhecido, queda/reconexão e intervenção humana.
- Validar os resultados da suíte existente e acrescentar testes específicos de ponta a ponta no ambiente isolado. Não considerar aprovação da 9D equivalente a validação da futura recepcionista.
- Repositório privado ou decisão expressa do dono sobre visibilidade; revisão de segredos e histórico. Auditoria efetiva do Supabase, restauração de backup SQL e de objetos Storage, e teste de carga continuam pendentes. Verificar também custos e segurança operacional da infraestrutura, do canal e do modelo antes do piloto.

## Instalação

`pacote-etapa10a.zip` modifica somente este documento e `docs/README.md`. O workflow de aplicação trata documentação como alteração sem publicação de staging. A versão do site continua 9D5. Para reverter, remover este documento e a entrada adicionada ao índice. Nenhum arquivo funcional, migration, teste ou workflow é alterado.
