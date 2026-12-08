# Etapa 10B — Núcleo isolado de atendimento

Base: 10A (`faf68d1250beedcf379d9106fc42152b649605ad`). Implementação independente em `recepcionista/simulador.mjs`, sem integração com o frontend ou Supabase. Não usa rede, dependências externas, IA, WhatsApp, credenciais ou dados reais. Não adicionar esta pasta à lista de publicação.

## Contrato experimental

`criarSimulador()` devolve `receber(evento, acao)`. O envelope fictício traz `id`, `instancia`, `remetente`, `tipo: 'individual'` e `proprio: false`. Os nomes e instâncias da fixture não são autenticação real. Em 10C/10D, o servidor deverá verificar a origem, identidade e vínculo do tenant antes de aceitar entradas; não expor este método como endpoint.

A ação estruturada simula a saída de um interpretador: `catalogo`, `horarios`, `meus_agendamentos`, `agendar` (slot), `cancelar` (agendamento), `reagendar` (agendamento e slot), `confirmar` (proposta), `desistir` ou `humano`. O tipo e os campos são validados. O simulador resolve os dados a partir da instância conhecida, não de um tenant informado na ação. O catálogo, preço e disponibilidade são fictícios.

Agendar/cancelar/reagendar criam proposta de validade padrão de dois minutos. Para executá-la, é preciso uma ação `confirmar` com o identificador da proposta e texto literal `CONFIRMAR <id>` no envelope fictício do remetente. Essa convenção é deliberadamente rígida para o teste, não o futuro diálogo do WhatsApp. A proposta está vinculada à conversa, tem uso único e não pode ser transferida. Preço, serviço, profissional, data e hora vêm da fixture. No momento da confirmação, a propriedade e disponibilidade são revalidadas. O reagendamento altera a reserva existente em uma operação síncrona, preservando a antiga em caso de conflito. O pedido de atendimento humano descarta a proposta e bloqueia o bot naquela conversa. Não existe ainda uma interface para o operador assumir ou devolver uma conversa.

## Testes e limites

Na raiz, execute `node --test testes/unit/recepcionista-10b.test.mjs` (Node 22). Os 21 testes incluem entradas inválidas, isolamento entre clientes/tenants, confirmação explícita, expiração, replay, duplicação, disputa por horário, cancelamento, reagendamento, transferência humana e integridade das respostas. `testes/e2e/recepcionista.spec.js` executa essa suíte no CI já existente, sem navegador ou conexão com o banco. O fluxo completo do GitHub ainda deve ser validado.

Este código é apenas um protótipo síncrono em memória. Não implementa identidade real, ordenação de eventos, filas, idempotência durável, concorrência distribuída, reconciliação após falha, regras de negócio reais (inclusive planos e benefícios), autenticação, armazenamento ou expiração de deduplicação. Reiniciar perde todo o estado. Não oferece nenhuma garantia de segurança para uso real. A confirmação literal deverá ser substituída por um mecanismo confiável associado ao canal e à proposta, sem confiar no modelo. Não usar com clientes reais. As pendências da 10A continuam válidas.

## Instalação e reversão

Enviar `pacote-etapa10b.zip` à raiz e aguardar o workflow de staging. O simulador não consta de `deploy/arquivos-do-site.txt`; nenhuma migration, workflow ou arquivo publicado foi modificado. Não é necessário publicar em produção para testar o núcleo. Para reverter, remover `recepcionista/simulador.mjs`, os dois arquivos de teste desta etapa, este documento e a entrada do índice. Próxima etapa: 10C (gateway seguro, ambiente de teste), condicionada à revisão das regras e acesso adequado ao Supabase.
