# Estabilização · Etapa 8 (parte 2) · Histórico de alterações

Data: 27/11/2026. Base: a main com a parte 1 (versão `00a54c9`, 107 migrations).

**Decisão do dono (27/11):** o histórico de alterações fica **só no painel do dono do Barberium**. O ADM da barbearia não vê.

Com esta parte, a etapa 8 fica completa.

## Diagnóstico

- **Uma mudança em dinheiro, permissão ou configuração ficava só no resultado.** Não havia como saber, por exemplo:
  - quem mudou o preço de um serviço;
  - quem apagou um pagamento;
  - quem deu uma permissão a um barbeiro;
  - quem ligou a manutenção do site.
- **Alguns registros já existiam, cada um num lugar:** eventos do atendimento, movimentos de estoque e de caixa, e eventos dos planos. Nenhum cobria preços, permissões ou configurações.

## O que mudou

- **Banco, migration `20261127300000_historico_de_alteracoes.sql`:**
  - **`barberium.audit_log`:**
    - guarda quem, quando, em que barbearia e o que mudou;
    - só os campos que mudaram (antes → depois); nas configurações e nas permissões, campo por campo;
    - fechada para leitura direta;
  - **`barberium.registrar_alteracao()`:** um gatilho único, ligado em 32 lugares. Numa mesma chamada ao banco, várias mudanças no mesmo registro viram uma linha só, com o resultado final. Exemplos: desligar e religar os adicionais de um serviço ao salvar (o editor faz isso) não deixa rastro; gravar sem mudar nada também não;
  - **quem:** o nome do profissional ligado ao login, ou o e-mail do login. Fora de um login: "site do cliente", "função do servidor" ou "sistema" (tarefas agendadas, SQL Editor). Quando é você, aparece "(dono do Barberium)";
  - **`barberium_platform_audit_log(barbearia, assunto, dias)`:** a lista para o painel, até 300 por vez.
- **O que entra, por assunto:**
  - **dinheiro:**
    - pagamentos de atendimento, de venda de produto e de plano alterados ou apagados;
    - despesas alteradas ou apagadas, e despesas recorrentes;
    - acertos de comissão alterados ou apagados, pagamentos e ajustes de comissão, e regras de comissão;
    - caixa (fechamento e diferença);
    - desconto ou acréscimo manual no atendimento e valor de atendimento já concluído;
  - **estornos:** todos;
  - **concluídos cancelados:** atendimento concluído que deixa de estar concluído;
  - **estoque:** produtos (preço, custo, mínimo, ativo) e movimentos de estoque que não são venda (entradas, ajustes);
  - **permissões:** acessos da equipe (papel, ativo) e permissões dos profissionais;
  - **configurações:** barbearia, unidades (inclusive a manutenção do site e os textos da Área do cliente), financeiro, formas de pagamento e taxas, profissionais;
  - **preços:** serviços, adicionais, preços por profissional, planos e versões dos planos.
- **O que não entra (é o dia a dia):** agendar, concluir e pagar um atendimento, vender um produto e lançar uma despesa nova.
- **Painel do dono:** seção nova **"Histórico de alterações"**:
  - filtros por barbearia, assunto e período (7, 30 ou 90 dias, ou 1 ano);
  - cada linha diz quem fez o quê, quando e em que barbearia, e lista o que mudou com nomes em português e valores em reais. Por exemplo: "Preço: R$ 75,00 → R$ 80,00", "Permissão: view_birthday: não → sim".
- **`shared/erros.js`:** uma chamada cortada porque a página está fechando ou trocando não é mais registrada como "sem internet" (acontecia no site de teste).

**O que não muda:** nenhuma tela da barbearia nem do cliente. O histórico é gravado pelo banco, por baixo.

**Achado (já era assim, não mudou):** salvar um serviço em Ajustes → Serviços troca o texto da duração que o cliente vê (por exemplo "35–45 min") pela duração em minutos ("45 min"). O editor não tem campo para esse texto. O histórico mostra quando acontece.

## Testes adicionados

- **`supabase/testes/18_historico_de_alteracoes.sql` (18 conferências):**
  - **preço de um serviço pelo cadastro:**
    - quem, antes e depois, e a barbearia;
    - só os campos que mudaram;
    - nenhuma linha para os adicionais desligados e religados na mesma gravação;
  - **permissão trocada no profissional:** só ela aparece, campo por campo;
  - **manutenção do site:** fica nas configurações;
  - **atendimento novo, concluído e pago:** nada entra;
  - **concluído cancelado com estorno:** o cancelamento e o estorno entram, com o valor;
  - **estoque:** produto novo e entrada de estoque entram;
  - **fora de um login:** mudança aparece como "sistema";
  - **gravar sem mudar nada:** não entra;
  - **quem vê:** o dono do Barberium, com filtros por barbearia e assunto; ADM, visitante e leitura direta não.
- **`testes/e2e/historico.spec.js` (1 teste):**
  - o ADM da Scalabrini de teste troca uma permissão do barbeiro e põe de volta, como a tela de Equipe faz;
  - o ADM não consegue ler o histórico;
  - no painel do dono, com o filtro "Permissões", aparece "adm.scalabrini@example.com alterou permissões do profissional" com "Permissão: view_birthday".

## Testes executados

| # | Teste | Resultado |
| --- | --- | --- |
| 1 | Todos os testes do banco que já existiam (agendamento, atendimento, caixa, comissões, status e dinheiro, datas, relatório, ajustes, convites, site do cliente…) com o histórico ligado | Todos passam, sem mudar nada. Linhas gravadas por eles, todas esperadas: concluídos cancelados, estornos, pagamentos apagados no cancelamento, acerto e pagamento de comissão, fechamento de caixa, produto e entradas de estoque, planos, unidades, serviços e profissionais criados, e o acesso do barbeiro criado pelo convite ("função do servidor") |
| 2 | Teste novo do banco no banco sem a migration | Para no começo (a tabela não existe) |
| 3 | Todos os testes do banco, reconstruído do zero com 108 migrations e os dados fictícios | 468 de 468 (18 novas) |
| 4 | Impressão digital antes × depois; ensaio; aplicação pelo pipeline; rollback de verdade; reaplicação | Só as diferenças esperadas (a tabela, as quatro funções e os 32 gatilhos). O ensaio roda e desfaz; o rollback volta idêntico ao de antes; a reaplicação, ao de depois; o banco novo é igual ao migrado |
| 5 | Todos os testes no navegador com o banco migrado e 400 ms de atraso | 42 de 42 dos que rodam aqui, inclusive o novo; 1 pulado de propósito, e os 3 de convite rodam só no GitHub. No fim, o histórico tinha só o esperado: a troca de permissão do teste novo (2 linhas) e o "Área do cliente" salvo pelo teste de Ajustes (os textos padrão, que não estavam gravados, passaram a estar). O registro de erros tinha só os 2 de propósito |
| 6 | Painel do dono no celular (390 px) | Seção com os filtros e as linhas legíveis, valores em reais e nomes em português, sem erro de JavaScript |
| 7 | Conferência do código (`node --check`, ESLint, `actionlint`) | Sem erros e sem avisos nos arquivos mudados |
| 8 | Pacote aplicado numa cópia da main de produção, como faz o "Aplicar pacote" | Repositório idêntico ao da etapa. Sites de produção e de teste montam sem referência faltando |

## Risco

- **Baixo para quem usa:** as telas não mudam. Os gatilhos rodam por baixo e só gravam quando algo do que está acima muda.
- **Desempenho:** um gatilho a mais nas tabelas listadas, nenhum em agendar, concluir e pagar. Quando dispara, faz uma leitura e uma gravação pequenas.
- **Primeira publicação no teste:** os dados fictícios já existem, então quase nada entra. Num banco novo (reconstruído), os dados fictícios gravam umas 40 linhas como "sistema".
- **Se algo der errado:** uma gravação em uma das tabelas acima falharia junto com o gatilho. Os testes do banco e do navegador passam todos, mas o caminho de volta é o rollback.

## Como reverter

1. **Painel:** subir de volta, da versão `00a54c9`, `painel/index.html`, `painel/painel.js`, `painel/painel.css` e `shared/erros.js`.
2. **Banco:** rodar `docs/etapa8b_rollback.sql` no SQL Editor. Tira os 32 gatilhos, as funções e a tabela; o histórico guardado se perde.
3. **Repositório:** apagar a migration `20261127300000_historico_de_alteracoes.sql` e os testes `18_historico_de_alteracoes.sql` e `historico.spec.js`.
