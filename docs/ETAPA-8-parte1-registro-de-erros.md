# Estabilização · Etapa 8 (parte 1) · Registro de erros e vigia diário

Data: 27/11/2026. Base: a main com a etapa 7h completa (versão `3255ae4`, 106 migrations).

**O plano para a etapa 8:**
- código de erro, mensagem amigável e registro técnico de cada falha;
- histórico de alterações de dinheiro, cancelamento de atendimento concluído, estorno, estoque, permissões e configurações.

**Decisões do dono (27/11):**
- duas partes: esta (erros) e a parte 2 (histórico de alterações);
- aviso por **e-mail diário do GitHub**, com os erros também no painel do dono;
- o histórico de alterações (parte 2) fica **só no painel do dono do Barberium**.

## Diagnóstico

- **Nenhuma página registrava erros.** Um erro no celular de um cliente ou na Área da Equipe só aparecia na tela de quem estava usando. Isso vale para uma tela que quebra, uma chamada ao banco que falha ou a internet que cai no meio. Para a barbearia e para o Barberium, era invisível.
- **Mensagens:**
  - na Área da Equipe, um defeito mostrava o texto técnico em inglês (por exemplo "Internal Server Error" ou "Failed to fetch");
  - no site do cliente, um aviso genérico sem nada que permitisse achar o que aconteceu.
- **O banco já guarda parte do histórico:** eventos de atendimento, movimentos de estoque, caixa e eventos de planos. Fica para a parte 2.
- **Tarefas agendadas do banco** (renovação de assinaturas, lembretes): ninguém conferia se falhavam. Na produção, os 7 últimos dias deram certo.

## O que mudou

- **Banco, migration `20261127200000_registro_de_erros.sql`:**
  - `barberium.error_log`:
    - um registro por dia, área (site do cliente, Área da Equipe ou painel), barbearia, código e página;
    - guarda quantas vezes aconteceu, a primeira e a última vez, a versão do site e o tipo de navegador (por exemplo "Chrome 131 Android");
    - fechada para leitura direta;
  - `barberium_report_error(...)`, chamada pelas páginas, inclusive sem login:
    - nunca dá erro;
    - ignora o que vem fora do formato;
    - guarda no máximo 5.000 registros novos por dia (repetições só somam) e apaga os de mais de 90 dias;
  - `barberium_platform_error_log(dias)`: a lista para o painel do dono.
- **Sem dado de cliente no registro:**
  - a mensagem chega sem e-mails, telefones e outros números, ids e códigos (a página limpa, e o banco limpa de novo);
  - a página vai só com o caminho, sem o que vem depois do "?";
  - não se guarda endereço de internet.
- **`shared/erros.js` (novo), ligado no site do cliente, na Área da Equipe e no painel:**
  - **registra:**
    - erro de JavaScript da própria página;
    - chamada ao banco que falha por defeito (erro 500, função que não existe, permissão negada);
    - sem internet ("rede");
    - demorou demais ("prazo");
  - **não registra:**
    - os avisos que o banco manda de propósito (horário ocupado, só para ADM, campo inválido, link vencido);
    - o login vencido;
    - erros de extensões do navegador;
  - no máximo 20 registros por página aberta;
  - cada erro ganha um código de 6 letras (E-XXXXXX), o mesmo na tela e no registro.
- **`shared/api.js`** (Área da Equipe e painel) e o **`app.js`** do cliente passam cada falha por `shared/erros.js`. O erro segue igual para quem chamou, com o código junto.
- **Avisos com código:**
  - **Área da Equipe:** um defeito registrado mostra "Não foi possível concluir agora. Tente de novo em instantes. (código E-XXXXXX)". Sem internet, mostra "Sem conexão com a internet…", e quando demora, a mesma mensagem de antes. Os avisos de propósito do banco não mudam;
  - **site do cliente:** o aviso genérico ganha "(código E-XXXXXX)" quando o erro foi registrado.
- **Painel do dono:** seção nova **"Erros dos últimos 7 dias"**:
  - cada erro com o código, a mensagem, onde aconteceu (área, barbearia, página, chamada), quantas vezes, a última vez, a versão e o navegador;
  - no topo, o total.
- **Vigia diário** (`.github/workflows/vigia.yml` + `supabase/vigia/`):
  - todo dia às 7:23 de Brasília, lê a produção só para ler;
  - **falha de propósito, e o GitHub manda e-mail com o resumo,** quando aparece um erro novo nas últimas 24 horas (fora "sem internet") ou quando uma tarefa agendada do banco falhou;
  - erro que já vinha acontecendo entra no resumo, sem novo e-mail;
  - dá para rodar à mão em Actions → Vigia diário → Run workflow.
- **`deploy/arquivos-do-site.txt`:** entra `shared/erros.js`.

**O que não muda:** as telas e os fluxos, e as mensagens de aviso de propósito do banco.

**Para receber o e-mail do vigia:** o GitHub avisa quem enviou o arquivo do workflow, se o aviso de falhas em Actions estiver ligado. Ele vem ligado de fábrica: Settings → Notifications → Actions → "Send notifications for failed workflows only".

## Testes adicionados

- **`supabase/testes/17_registro_de_erros.sql` (12 conferências):**
  - a mensagem sai sem e-mail, telefone, id e código, e a página só com o caminho;
  - registro do dia com área, tipo e barbearia;
  - repetição soma, e outra página é outro registro;
  - fora do formato, nada é guardado e nada dá erro;
  - código feito pelo banco quando o da página vem errado;
  - mensagem cortada em 300 letras;
  - teto de 5.000 por dia e limpeza de 90 dias;
  - o dono do Barberium vê; ADM, visitante e leitura direta não.
- **`supabase/testes/05_acesso_e_permissoes.sql`:** a lista fechada do visitante passa de 20 para 21 funções (entra a do registro), de propósito.
- **`testes/e2e/erros.spec.js` (1 teste, grava 2 registros de teste):**
  - um erro de JavaScript na página do cliente vai para o banco, com código e sem o número da mensagem;
  - um aviso de propósito do banco não vai, e um erro 500 vai;
  - o dono do Barberium vê o erro no painel.

## Testes executados

Banco local igual ao da produção (106 migrations e os dados fictícios). Site de antes = a main (`3255ae4`, com a validação local `35fb787`). Cada lado começa de um banco novo.

| # | Teste | Resultado |
| --- | --- | --- |
| 1 | Uso normal, antes × depois: site do cliente (início, agendamento até o profissional, perfil), Área da Equipe (agenda, clientes, financeiro, equipe, ajustes) e um aviso de propósito do banco (link de acesso inventado) | Nenhum registro. Mesmas chamadas ao banco. Fotos idênticas |
| 2 | Falhas simuladas, antes × depois: sem internet para o catálogo do site do cliente, erro 500 na lista de clientes da Área da Equipe e erro de JavaScript no site do cliente | Antes: nada registrado. Na Área da Equipe aparecia "Internal Server Error". Depois: 3 registros, cada um com código (rede, banco 500, página), o número da mensagem trocado por "[número]". A Área da Equipe mostra "Não foi possível concluir agora. Tente de novo em instantes. (código E-…)". O site do cliente sem catálogo mostra a mesma tela de antes |
| 3 | Painel do dono depois das falhas | Seção "Erros dos últimos 7 dias" com os 3 erros, códigos iguais aos da tela, área, barbearia, página, chamada, vezes, versão e navegador |
| 4 | Vigia num banco local: sem erros; com erro novo, erro antigo e "sem internet"; com uma tarefa agendada que falhou | Sem nada: passa. Com erro novo ou tarefa com falha: falha (o e-mail sairia) e o resumo lista tudo, com "novo?". O erro antigo e o "sem internet" não disparam sozinhos |
| 5 | Teste novo do banco no banco sem a migration | Para no começo (as funções não existem) |
| 6 | Todos os testes do banco, reconstruído do zero com 107 migrations e os dados fictícios | 450 de 450 (12 novas) |
| 7 | Impressão digital antes × depois; ensaio; aplicação pelo pipeline; rollback de verdade; reaplicação | Só as diferenças esperadas (a tabela e as três funções). O ensaio roda e desfaz; o rollback volta idêntico ao de antes; a reaplicação, ao de depois; o banco novo é igual ao migrado |
| 8 | Todos os testes no navegador com o banco migrado e 400 ms de atraso | 41 de 41 dos que rodam aqui, inclusive o novo. 1 pulado de propósito, e os 3 de convite rodam só no GitHub. Ao fim, o banco tinha só os 2 registros que o teste novo faz de propósito: nenhum erro falso em todos os outros testes |
| 9 | Conferência do código (`node --check`, ESLint, `actionlint` com `shellcheck` no workflow) | Sem erros. Os avisos que aparecem (variáveis sem uso no `app.js` e no `team.js`) já existiam; o módulo novo não tem nenhum |
| 10 | Pacote aplicado numa cópia da main de produção, como faz o "Aplicar pacote", mais o workflow subido à mão | Repositório idêntico ao da etapa (com o workflow copiado como no upload à mão). Sites de produção e de teste montam sem referência faltando |

## Risco

- **Baixo.** As páginas só ganham o envio do registro, em segundo plano e sem esperar a resposta. Se o registro falhar, nada muda na tela.
- **Volume:** no máximo 20 envios por página aberta e 5.000 registros novos por dia. Não guarda dado de cliente.
- **E-mails demais:** só erro novo dispara. Se um erro novo aparecer todo dia, o vigia avisa todo dia, até ser corrigido.
- **Se algo der errado:** nos avisos de erro da Área da Equipe (o texto mudou para defeitos) ou no painel do dono.

## Como reverter

1. **Vigia:** apagar `.github/workflows/vigia.yml` no GitHub, senão ele falha todo dia sem a tabela.
2. **Site:**
   - subir de volta, da versão `3255ae4`, `app.js`, `shared/api.js`, `equipe/team.js`, `painel/painel.js`, `painel/index.html` e `deploy/arquivos-do-site.txt`;
   - apagar `shared/erros.js`.
3. **Banco:** rodar `docs/etapa8a_rollback.sql` no SQL Editor.
4. **Repositório:**
   - apagar a migration `20261127200000_registro_de_erros.sql`, o teste `17_registro_de_erros.sql`, `erros.spec.js` e a pasta `supabase/vigia/`;
   - voltar a lista de `05_acesso_e_permissoes.sql`.

## Validação (27/11)

| O quê | Resultado |
| --- | --- |
| Pacote `pacote-etapa8a.zip` e o vigia subido à mão | A main (`00a54c9`) ficou idêntica à branch da etapa, com `.github/workflows/vigia.yml` |
| Publicar no teste e Publicar em produção | Os dois sites estão na versão `00a54c9` |
| Banco real e banco de teste (só leitura) | 107 migrations; `20261127200000 registro_de_erros` aplicada pelo pipeline nos dois, com as três funções iguais nos dois. Na produção, nenhum erro registrado. No teste, os 2 registros que o teste no navegador faz de propósito, mais 2 do próprio teste automático: um "sem internet" de uma chamada cortada quando o teste fecha a página (corrigido na parte 2: a página que está fechando não registra mais) e o erro do script inexistente que o teste de versão carrega de propósito |
| Site real e site de teste | 48 arquivos idênticos aos montados a partir da main |
| Navegador, sem login | Site do cliente (real e teste), Área da Equipe e painel abrem sem erro de JavaScript, carregam o `shared/erros.js` da versão nova e não mandam nenhum registro. O painel tem a seção "Erros dos últimos 7 dias" |
