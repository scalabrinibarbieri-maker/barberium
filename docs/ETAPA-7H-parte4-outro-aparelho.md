# Estabilização · Etapa 7h (parte 4) · Acesso do cliente em outro aparelho

Data: 27/11/2026. Base: a main com as partes 2 e 3 (versão `6b5d2d8`, 105 migrations).

Última parte da etapa 7h. Com ela, o site do cliente não carrega mais nenhum remendo `vNN`.

**Decisão do dono (27/10):** o acesso em outro aparelho volta por um link de uso único, que vale 24 horas. A barbearia envia o link pelo WhatsApp, a partir da ficha do cliente. Não usa API paga do WhatsApp.

## Diagnóstico

- **Desde a etapa 0, o acesso ao perfil só por nome + WhatsApp está suspenso no banco** (`barberium_customer_open_profile` responde `PROFILE_VERIFICATION_REQUIRED`). Antes, qualquer um que soubesse o telefone abria o perfil de outra pessoa.
- **O remendo `client-profile-v12.32.js` (220 linhas):**
  - trocava o perfil sem login por um formulário de nome e WhatsApp e tomava o botão "Acessar em outro aparelho", abrindo o mesmo formulário;
  - como o banco recusa esse acesso, o formulário só mostrava um aviso de erro;
  - vigiava o perfil com um `MutationObserver` e tinha endereço e chave do banco escritos no arquivo.
- **Quem já tem cadastro e agenda num aparelho novo recebe o horário, mas não o perfil.** É o caso dos clientes antigos da Scalabrini. A tela de confirmação manda falar com a barbearia, mas a barbearia não tinha como liberar o acesso.
- **Textos do site** ainda prometiam "recuperação por código no WhatsApp", que não existe.

## O que mudou

- **Banco, migration `20261127100000_link_de_acesso_do_cliente.sql`:**
  - tabela `customer_access_links`:
    - guarda só o hash do código (como os acessos dos clientes);
    - registra quem gerou, quando vence, quando foi usado e quando foi trocado por outro;
    - fechada para leitura direta, presa à barbearia do cliente;
  - `barberium_staff_customer_access_link(cliente)` (só ADM):
    - gera o link;
    - o anterior que ainda não foi usado deixa de valer;
    - devolve o código, o vencimento, o WhatsApp do cliente e o nome da barbearia;
  - `barberium_customer_redeem_access_link(barbearia, código)` (público):
    - troca o código por um acesso ao perfil neste aparelho;
    - vale uma vez, só na barbearia do cliente e dentro das 24 horas;
    - senão, `ACCESS_LINK_INVALID`, sem dizer o motivo;
    - os acessos dos outros aparelhos continuam.
- **Área da Equipe:**
  - na ficha do cliente, botão novo **"Enviar acesso ao site"** (`equipe/acesso-do-cliente.js`);
  - ele gera o link e prepara a mensagem para o WhatsApp do cadastro, com "Copiar mensagem" de reserva. É o mesmo jeito do convite de barbeiros.
- **Site do cliente:**
  - `cliente/acesso.js` (novo): quando o endereço traz `?acesso=código`, o site guarda o acesso neste aparelho, tira o código do endereço e abre "Meus horários" com o recado "Pronto, (nome)! Seus horários estão neste aparelho.";
  - link já usado, vencido ou trocado: recado "Este link já foi usado ou venceu. Peça um novo à barbearia pelo WhatsApp", com o botão para pedir;
  - sem internet: o código fica no endereço, para abrir de novo;
  - em manutenção, o link não é usado (continua valendo para quando o site abrir);
  - **perfil sem login:** "Já é cliente? Peça à barbearia, pelo WhatsApp, o link de acesso…", com "Pedir o link pelo WhatsApp" (conversa com a unidade já com o pedido escrito);
  - **"Acessar em outro aparelho"** (com login): explica o link e tem o mesmo botão;
  - textos atualizados:
    - confirmação de agendamento de número já cadastrado;
    - aviso de acesso perdido (`INVALID_TOKEN`).
- **Saem:** `client-profile-v12.32.js` (apagado) e a linha dele no `index.html`.
- **`deploy/arquivos-do-site.txt`:**
  - sai o remendo;
  - entram `cliente/acesso.js` e `equipe/acesso-do-cliente.js`.

**O que não muda:** o resto do perfil ("Meus planos", editar dados, exclusão, lembretes), o agendamento e o acesso por nome + WhatsApp, que continua suspenso.

**Para a barbearia:** quando um cliente pedir para ver os horários em outro aparelho, abra a ficha dele em Clientes, toque em "Enviar acesso ao site", em "Gerar link de acesso" e em "Enviar pelo WhatsApp". Mande só para o número do próprio cliente.

## Testes adicionados

- **`supabase/testes/16_link_de_acesso.sql` (18 conferências):**
  - código de 32 letras, vencimento em 24 horas, só o hash guardado;
  - barbeiro, ADM de outra barbearia e visitante não geram link;
  - o link abre o perfil certo e "Meus horários", uma vez só, e só na barbearia do cliente;
  - código inventado, link trocado por outro e link vencido não abrem;
  - os acessos dos outros aparelhos continuam;
  - a tabela é fechada.
- **`supabase/testes/05_acesso_e_permissoes.sql`:** a lista fechada do que um visitante pode chamar passa de 19 para 20 funções (entra a do link), de propósito.
- **`testes/e2e/acesso.spec.js` (1 teste, grava um link e um acesso do Cliente Teste 05):**
  - o ADM gera o link na ficha;
  - a mensagem traz o link e o WhatsApp do cliente;
  - num aparelho sem login, o link abre "Meus horários" e o perfil do cliente, e o código sai do endereço;
  - num terceiro aparelho, o mesmo link não abre.

## Testes executados

Banco local igual ao da produção (105 migrations e os dados fictícios), com o WhatsApp da unidade da Scalabrini. Site de antes = a main (`6b5d2d8`). Cada lado começa de um banco novo.

| # | Teste | Resultado |
| --- | --- | --- |
| 1 | Perfil sem login, antes × depois | Igual, menos o recado de "outro aparelho": antes, "Quando ativarmos a recuperação via WhatsApp…"; agora, "Já é cliente?…" com "Pedir o link pelo WhatsApp" (conversa com a unidade com o pedido escrito) |
| 2 | "Acessar em outro aparelho" com login, antes × depois | Antes: formulário de nome e WhatsApp (o banco recusa). Agora: a explicação do link e o botão para pedir. O resto do perfil é igual |
| 3 | Endereço com um código inventado | Antes: ignorado. Agora: recado "já foi usado ou venceu", o código sai do endereço, sem erro de JavaScript |
| 4 | Link de ponta a ponta: o ADM gera na ficha, o cliente abre num aparelho sem login, e abre de novo noutro | Ficha com "Enviar acesso ao site". A mensagem traz o link e o WhatsApp do cadastro, e o banco guarda 1 link valendo, com prazo de 1 dia. O link abre "Meus horários" do cliente com o recado "Pronto"; o código sai do endereço. Na segunda vez: "já foi usado ou venceu" |
| 5 | Teste novo do banco no banco sem a migration | Para no começo (as funções não existem) |
| 6 | Todos os testes do banco, reconstruído do zero com 106 migrations e os dados fictícios | 438 de 438 (19 novas: 18 do link e a lista de funções do visitante) |
| 7 | Impressão digital antes × depois; ensaio; aplicação pelo pipeline; rollback de verdade; reaplicação | Só as diferenças esperadas (a tabela e as duas funções). O ensaio roda e desfaz; o rollback volta idêntico ao de antes; a reaplicação, ao de depois; o banco novo é igual ao migrado |
| 8 | Todos os testes no navegador com o banco migrado e 400 ms de atraso | 40 de 40 dos que rodam aqui, inclusive o novo. 1 pulado de propósito (precisa da barbearia que o teste do convite do painel cria). Os 3 de convite precisam da função de convite, que só existe no Supabase: rodam no GitHub ao publicar no teste |
| 9 | Publicação de outra barbearia (`personalizar_barbearia.py`) com o `index.html` novo | Funciona: todos os trechos trocados existem e não sobra nada da Scalabrini |
| 10 | Conferência do código (`node --check` e ESLint) | Sem erros. Os avisos que aparecem (variáveis sem uso no `app.js` e no `team.js`) já existiam; os módulos novos não têm nenhum |
| 11 | Pacote aplicado numa cópia da main de produção, como faz o "Aplicar pacote" | Repositório idêntico ao da etapa. Sites de produção e de teste montam sem referência faltando |

## Risco

- **Médio pelo assunto:** é uma porta nova para o perfil do cliente.
  - O código é aleatório (24 bytes), guardado só como hash, vale uma vez e por 24 horas.
  - Só o ADM gera, e só para clientes da própria barbearia.
  - Quem garante que é o cliente é a barbearia, mandando para o número do cadastro.
- **Baixo pelo efeito agora:** o site da Scalabrini está em manutenção na produção. Em manutenção, o link não é usado.
- **Se algo der errado:** ao abrir um link de acesso, no perfil sem login ou no botão da ficha do cliente.

## Como reverter

1. **Site:**
   - subir de volta, da versão `6b5d2d8`, `index.html`, `app.js`, `equipe/team.js`, `client-profile-v12.32.js` e `deploy/arquivos-do-site.txt`;
   - apagar `cliente/acesso.js` e `equipe/acesso-do-cliente.js`.
2. **Banco:** rodar `docs/etapa7h4_rollback.sql` no SQL Editor. Os acessos já abertos pelo link continuam valendo.
3. **Repositório:**
   - apagar a migration `20261127100000_link_de_acesso_do_cliente.sql` e os testes `16_link_de_acesso.sql` e `acesso.spec.js`;
   - voltar a lista de `05_acesso_e_permissoes.sql`.

## Validação (27/11)

| O quê | Resultado |
| --- | --- |
| Pacote `pacote-etapa7h4.zip` | A main (`3255ae4`) ficou idêntica à branch da etapa |
| Publicar no teste e Publicar em produção | Os dois sites estão na versão `3255ae4` |
| Banco real e banco de teste (só leitura) | 106 migrations; `20261127100000 link_de_acesso_do_cliente` aplicada pelo pipeline nos dois. As duas funções estão idênticas às do banco reconstruído, inclusive nas permissões. A tabela de links está com RLS e sem privilégio direto para visitante ou usuário logado. Na produção, nenhum link ainda. No teste, o link que o teste no navegador gerou para o Cliente Teste 05 foi usado uma vez, como esperado |
| Site real e site de teste | 46 arquivos idênticos aos montados a partir da main. O `versao.json` só muda no formato da hora. `client-profile-v12.32.js` não existe mais (o endereço devolve a página inicial) |
| Navegador, sem login | No site de teste: o perfil sem login mostra "Já é cliente?" com "Pedir o link pelo WhatsApp" (conversa com a unidade, com o pedido escrito), e um código inventado mostra "já foi usado ou venceu" e sai do endereço. No site real, com um código no endereço, aparece só a tela de manutenção e o link não é usado. Área da Equipe e painel abrem. Nenhum remendo antigo é pedido. Sem erro de JavaScript |
