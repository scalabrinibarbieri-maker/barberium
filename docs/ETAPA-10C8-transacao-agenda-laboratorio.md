# Etapa 10C8 — Ensaio transacional da agenda (laboratório)

Base verificada: `2919df1831848ef0265d732316ef5cbc8eb861b7`. A 10C7 possui executor e diário SQLite, mas não possui fronteira transacional no banco da agenda. Esta entrega exercita uma fronteira SQL **temporária**, reaproveitando `barberium_create_appointment`, `barberium_cancel_appointment` e `barberium_reschedule_appointment` no banco descartável reconstruído pelo CI. Nenhum transporte HTTP, credencial administrativa, migration ou endpoint novo. Não publicar este protótipo como API.

## Contrato do ensaio

- O fixture confiável pré-registra vínculo, versão e confirmação exata, com prazo; a criação do vínculo e o consentimento real ainda não estão integrados.
- A função temporária é SECURITY INVOKER, acessível apenas pelo dono da sessão de laboratório. Verifica o token pelo hash, cliente, telefone, barbearia, unidade, manutenção, validade e revogação; usa bloqueios de linha no vínculo, confirmação, cliente, token e horário existente. Confere o resultado da função de negócio antes de marcar a confirmação como consumida. A confirmação e mutação são realizadas na mesma transação. O retorno não inclui token.
- Uma repetição exata dentro de uma autorização vigente recupera o resultado registrado sem nova escrita. Identificador reutilizado com parâmetros diferentes é recusado. Erros propagam-se para desfazer as mudanças; uma falha comprovadamente desfeita não consome a confirmação. A política definitiva de reconciliação e repetição ainda precisa ser definida.
- O arquivo `supabase/testes/19_recepcionista_transacao_lab.sql` entra automaticamente no runner existente (`supabase/testes/rodar_testes.sh`). Ele exige loopback IPv4, porta 55432 e usuário postgres, conforme o job de reconstrução. O runner abre uma transação por arquivo e faz rollback. As tabelas e funções são temporárias. Não executar no Supabase remoto ou em banco de produção.

## Validação

Os 137 testes unitários JavaScript anteriores passaram localmente. O novo SQL não foi executado localmente: não há PostgreSQL/psql/Supabase CLI no ambiente; o conector também não tem acesso aos projetos do Barberium. O GitHub deverá executar o arquivo SQL e confirmar os cenários, inclusive agendamento, reagendamento, cancelamento, replay, revogações, isolamento e ausência de concessões públicas. Não considerar a integração validada antes de os testes passarem.

## Limites e próximo passo

O laboratório usa tabelas temporárias de uma sessão e um fixture com privilégios de postgres. Isso NÃO comprova isolamento entre conexões concorrentes, persistência compartilhada, acesso seguro por um papel de serviço dedicado, consentimento do WhatsApp ou correção de uma migration definitiva. Antes de ativar escrita no Supabase de staging, criar esquema privado persistente com privilégios mínimos, vinculação/revogação duráveis, confirmação confiável e idempotência atômica, testar concorrência e conflitos reais em sessões independentes, consultar os advisors e validar o transporte restrito. Nenhuma alteração no código público de agendamento.

Reversão: remover apenas este documento e o arquivo SQL de teste; não há schema permanente, migration ou dado remoto para reverter.
