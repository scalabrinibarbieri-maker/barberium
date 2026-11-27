# Estabilização · Etapa 7h (parte 3) · Animações e planos do site do cliente

Data: 26/11/2026. Base: a parte 2 (branch `etapa7h2`, commit `172bf3b`, 104 migrations), que ainda não tinha subido.

**Decisão do dono (26/11):** a correção do preço dos adicionais, achada na parte 2, vai junto com esta parte. As partes 2 e 3 sobem no mesmo pacote (`pacote-etapa7h3.zip`).

Parte 3 de 4 da etapa 7h. Falta a parte 4 (acesso em outro aparelho, que tira o `client-profile-v12.32.js`).

## Diagnóstico

Dois remendos ainda mexiam no site do cliente por fora do `app.js`:

- **`professional-motion-v12.35.js` (279 linhas), na escolha do profissional:**
  - os cartões entram um a um quando a lista aparece, o tocado dá um "pulo" e a foto acompanha o dedo ou o mouse;
  - injetava o próprio CSS;
  - vigiava a etapa com um `MutationObserver` e tentava de novo em 300 e 900 ms;
  - descobria o profissional tocado ouvindo os toques da página inteira.
- **`membership.js` (59 linhas), nos planos (assinaturas e pacotes):**
  - **"Meus planos" no perfil:** vigiava o perfil com um `MutationObserver`, os toques em "Perfil" e o carregamento da página, para pôr a seção de novo cada vez que o perfil era redesenhado;
  - **"Usar benefício neste atendimento" na revisão do agendamento:**
    - copiava o agendamento ouvindo **todos** os toques da página (serviço, adicional, profissional, dia, horário) e vigiava a etapa com outro `MutationObserver`;
    - depois de confirmar, esperava 0,65 s e procurava o horário novo até 12 vezes (uns 6 s), comparando serviço, profissional, dia e hora, para só então reservar o benefício;
  - endereço e chave do banco escritos no arquivo.

**Defeitos do jeito antigo (achados lendo o código):**
- A cópia do agendamento podia ficar errada. Em "Repetir" e "Reagendar", o serviço e o profissional já vêm escolhidos, sem toque. Aí a cópia ficava vazia, ou com os dados de um agendamento anterior da mesma visita, e:
  - a caixa do benefício não aparecia;
  - ou o benefício escolhido não era reservado, porque a procura não achava o horário.
- Se a confirmação falhasse (horário que acabou de ser ocupado) e o cliente confirmasse de novo, o benefício não era reservado.

**Defeito antigo do banco (achado na parte 2, corrigido aqui):** salvar um serviço em Ajustes → Serviços regravava o preço dos adicionais dele com o preço cheio do adicional, mesmo sem mudar nada. Na produção, a Sobrancelha como adicional custa R$ 15 em 7 serviços da Scalabrini. Salvar um deles, por exemplo para trocar a foto, passava a cobrar R$ 20 do cliente, sem aviso. Salvar um item do tipo "adicional" sem mudar nada também regravava o preço dele em todos os serviços.

## O que mudou

- **`cliente/profissionais.js` (novo).** O movimento da escolha do profissional, chamado pelo `app.js` quando ele desenha a lista, sem vigia:
  - `aoDesenharProfissionais`:
    - a entrada um a um, só quando a lista muda (como antes);
    - o "pulo" no profissional tocado;
    - a foto que acompanha o dedo;
  - `esquecerProfissionais`: ao sair da etapa, para a lista entrar de novo quando voltar.
- **`cliente/profissionais.css` (novo).** O CSS que o remendo injetava, igual.
- **`cliente/planos.js` (novo).** Os planos, chamados pelo `app.js` com o agendamento que ele mesmo guarda:
  - `mostrarPlanos`: "Meus planos" e as ofertas no topo do perfil. É chamado cada vez que o perfil é desenhado;
  - `mostrarBeneficio`: a caixa "Usar benefício neste atendimento" na revisão;
  - `reservarBeneficio`: reserva o benefício escolhido no horário que o banco acabou de devolver ao confirmar, sem procurar.

  Os textos, as regras, os botões (pedir plano, pausa e cancelamento) e as chamadas ao banco são os mesmos. Endereço e chave vêm de `shared/config.js`, pelo `app.js`.
- **`app.js`:**
  - liga os dois módulos;
  - ao confirmar, guarda os benefícios escolhidos e os reserva logo depois que o horário é criado ou remarcado. A reserva acontece antes da tela "Horário confirmado", então "Meus horários" já mostra o benefício.
- **`index.html`:**
  - entra `cliente/profissionais.css`;
  - saem `membership.js` e `professional-motion-v12.35.js`.
- **Migration `20261126200000_adicional_mantem_o_preco.sql`** (`barberium_staff_save_catalog_item`):
  - salvar um serviço ou combo mantém o preço e a duração dos adicionais que ele já tinha;
  - adicional novo (ou tirado e posto de volta) entra com o preço e a duração do adicional, como antes;
  - salvar um adicional leva o preço aos serviços onde ele aparece só quando o preço muda (o mesmo para a duração).

  Assinatura e permissões não mudam.
- **Apagados:** `membership.js` e `professional-motion-v12.35.js`.
- **`deploy/arquivos-do-site.txt`:** troca os dois remendos pelos três arquivos novos.

**O que não muda:**
- a animação dos profissionais, quadro a quadro, com e sem "reduzir movimento";
- "Meus planos": textos, cartões, ofertas, botões e as mesmas chamadas ao banco a cada visita ao perfil;
- a caixa do benefício: texto, opções e a escolha já marcada quando só há uma.

**O que muda para o cliente:**
- a caixa do benefício aparece assim que a revisão abre (antes, uns 0,2 s depois);
- o benefício é reservado na hora, sem a procura (uma busca a menos ao banco);
- em "Repetir" e "Reagendar", a caixa e a reserva usam o agendamento certo;
- correção de texto: "3 créditos disponívelis" passa a "3 créditos disponíveis".

## Testes adicionados

- **`supabase/testes/15_preco_dos_adicionais.sql` (8 conferências):**
  - salvar um serviço sem mudar nada mantém o preço dos adicionais (a Sobrancelha continua R$ 15 na Barba Tradizionale, também no catálogo do cliente);
  - trocar a ordem mantém os preços, e o adicional novo entra com o preço dele;
  - tirar e pôr de volta entra com o preço do adicional;
  - salvar um adicional sem mudar nada mantém os preços dele (Aurora: R$ 18 em 3 serviços);
  - mudar o preço do adicional leva o preço novo a todos; mudar a duração leva só a duração.

  No banco sem a correção, 4 das 8 falham (o defeito aparece).
- **`testes/e2e/profissionais-e-planos.spec.js` (2 testes, só olham):**
  - os cartões dos profissionais entram, o tocado dá o pulo, e a lista entra de novo ao voltar do dia;
  - no perfil sem login, "Meus planos" aparece uma vez, também ao voltar para o perfil.

  Os dois remendos não são pedidos.

## Testes executados

Banco local igual ao da produção (104 migrations e os dados fictícios), com a duração escondida na Scalabrini. No cenário, três planos públicos: pacote de 3 cortes, assinatura de barba e pacote de 5 barbas. Dois clientes com perfil: um com o pacote e a assinatura, outro sem plano. Site de antes = a parte 2. Cada lado começa de um banco novo.

| # | Teste | Resultado |
| --- | --- | --- |
| 1 | Escolha do profissional antes × depois, com e sem animação: classes, atrasos e transparência dos cartões aos 0, 60, 200, 500 e 900 ms; a foto com o mouse por cima e depois de sair; o toque no segundo profissional aos 0, 100, 300 e 450 ms; ir ao dia e voltar | Iguais. Única diferença: a transparência de um cartão no meio da entrada, aos 60 ms (0,61 × 0,50), do instante da medida. Fotos: 3 de 4 idênticas; a outra difere só nos retratos, que se mexem sem parar |
| 2 | Perfil antes × depois: sem login, cliente sem plano e cliente com plano, duas visitas cada | Iguais: seção uma vez, no topo, mesmo texto e botões, mesmas chamadas ao banco a cada visita. "Quero este plano" envia o pedido. Pausa (7 dias) e cancelamento passam pelas mesmas perguntas e gravam os mesmos pedidos. Única diferença: "disponívelis" → "disponíveis" |
| 3 | Agendamento com benefício antes × depois, usando o pacote e escolhendo "Não usar benefício" | Mesma caixa, mesmas opções e o mesmo resultado no banco (1 crédito reservado; nenhum com "Não usar"). Diferenças esperadas: a caixa aparece na hora (antes, 0,2 s depois); a reserva acontece antes da tela de confirmação (antes, depois dela, procurando o horário); uma busca a menos ao banco |
| 4 | Teste novo do banco no banco sem a correção | 4 de 8 falham: o defeito aparece |
| 5 | Todos os testes do banco, reconstruído do zero com 105 migrations e os dados fictícios | 419 de 419 (8 novos) |
| 6 | Impressão digital antes × depois; ensaio; aplicação pelo pipeline; rollback de verdade; reaplicação | Só a diferença esperada (a função de salvar serviço). O ensaio roda e desfaz; o rollback volta idêntico ao de antes; a reaplicação, ao de depois; o banco novo é igual ao migrado. Nenhum preço de adicional muda ao aplicar. Num banco igual à produção (103 migrations), as duas migrations novas (partes 2 e 3) passam juntas pelo ensaio e pela aplicação, como no "Publicar em produção", e o resultado é idêntico ao banco novo |
| 7 | Todos os testes no navegador com o banco migrado e 400 ms de atraso | 39 de 39 dos que rodam aqui, inclusive os 4 novos das partes 2 e 3. 1 pulado de propósito (precisa da barbearia que o teste do convite do painel cria). Os 3 de convite precisam da função de convite, que só existe no Supabase: rodam no GitHub ao publicar no teste |
| 8 | Publicação de outra barbearia (`personalizar_barbearia.py`) com o `index.html` novo | Funciona: todos os trechos trocados existem e não sobra nada da Scalabrini |
| 9 | Conferência do código (`node --check` e ESLint) | Sem erros. O aviso que aparece no `app.js` (variável sem uso) já existia; os módulos novos não têm nenhum. Some o aviso do remendo apagado |
| 10 | Pacote aplicado numa cópia da main de produção, como faz o "Aplicar pacote" | Repositório idêntico ao da etapa (partes 2 e 3 juntas). Sites de produção e de teste montam sem referência faltando |

## Risco

- **Baixo no site:** o site da Scalabrini está em manutenção na produção, então hoje o cliente não chega no perfil nem no agendamento.
- **Médio no banco, pelo assunto:** muda o que acontece com o preço dos adicionais ao salvar um serviço. Nada muda nos preços guardados ao aplicar. Daqui em diante, eles só mudam quando o ADM muda o preço do adicional ou põe um adicional novo.
- **Se algo der errado:**
  - no site: na escolha do profissional, no perfil ("Meus planos") ou na revisão do agendamento (benefício);
  - no banco: ao salvar um serviço em Ajustes → Serviços.

## Como reverter

1. **Banco:** rodar `docs/etapa7h3_rollback.sql` no SQL Editor. Volta o salvar do serviço ao de antes (os preços guardados não mudam).
2. **Repositório:**
   - apagar a migration `20261126200000_adicional_mantem_o_preco.sql`;
   - apagar os testes `15_preco_dos_adicionais.sql` e `profissionais-e-planos.spec.js`.
3. **Site:**
   - subir de volta, da versão `172bf3b`, `index.html`, `app.js`, `membership.js`, `professional-motion-v12.35.js` e `deploy/arquivos-do-site.txt`;
   - apagar `cliente/profissionais.js`, `cliente/profissionais.css` e `cliente/planos.js`.

## Validação (27/11)

| O quê | Resultado |
| --- | --- |
| Pacote `pacote-etapa7h3.zip` (partes 2 e 3) | A main (`6b5d2d8`) ficou idêntica à branch da etapa |
| Publicar no teste e Publicar em produção | Os dois sites estão na versão `6b5d2d8` |
| Banco real e banco de teste (só leitura) | 105 migrations; `20261126200000 adicional_mantem_o_preco` aplicada pelo pipeline nos dois, junto com a da parte 2. A função de salvar serviço está idêntica à do banco reconstruído, inclusive nas permissões. Na produção, os preços dos adicionais não mudaram: a Sobrancelha continua R$ 15 nos 7 serviços da Scalabrini |
| Site real e site de teste | 45 arquivos idênticos aos montados a partir da main. O `versao.json` só muda no formato da hora. `membership.js` e `professional-motion-v12.35.js` não existem mais (o endereço devolve a página inicial) |
| Navegador, sem login | No site de teste, os cartões dos profissionais entram com a animação e o perfil mostra "Meus planos" uma vez. Os remendos antigos não são pedidos. O site real mostra a tela de manutenção. Área da Equipe e painel abrem. Sem erro de JavaScript |
