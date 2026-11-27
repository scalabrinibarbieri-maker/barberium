# Estabilização · Etapa 7h (parte 2) · Escolha do serviço no site do cliente

Data: 26/11/2026. Base: a main com a parte 1 (versão `c1b4127`; a main atual, `49e4791`, tem os mesmos arquivos), 103 migrations.

Parte 2 de 4 da etapa 7h (decisão do dono em 27/10): serviços, com a barra Continuar, o nome em italiano e a duração.

**Decisão do dono para o nome em italiano (27/10):** vira um campo opcional, "Nome ao selecionar", no cadastro do serviço (Ajustes → Serviços). A Scalabrini já vem preenchida; as outras barbearias começam vazias.

## Diagnóstico

A escolha do serviço no site do cliente era desenhada pelo `app.js`. Por cima dela, o remendo `service-cta-v12.38.js` (565 linhas) fazia três coisas sozinho:

- **v12.38 · a barra "Seu atendimento · Continuar":**
  - desenhava a barra fixa no rodapé, o "pulo" no serviço tocado e o aviso "Veja também os adicionais abaixo";
  - injetava o próprio CSS;
  - vigiava a etapa com dois `MutationObserver` e tentava de novo em 250 e 800 ms.
- **v12.41 · o nome em italiano:**
  - por um instante, trocava o nome do serviço tocado por um nome em italiano (Corte → Taglio);
  - a tradução era uma lista fixa no código, aplicada a **todas** as barbearias. Na Aurora, por exemplo, "Corte Clássico" virava "Taglio Classico".
- **v12.46 · a duração na escolha do profissional:**
  - escondia a duração quando a unidade manda (`client_show_professional_service_duration`);
  - para isso, buscava o catálogo uma segunda vez, **sempre no banco de produção**, com endereço e chave escritos no arquivo. No site de teste, ele lia a configuração da produção.

O `service-cta-v12.37.js` (a versão anterior) ainda era publicado, mas nenhuma página o carregava.

## O que mudou

- **`cliente/servicos.js` (novo).** É o que o remendo fazia, chamado pelo `app.js` quando ele desenha a etapa, sem vigia:
  - `mostrarBarra` e `esconderBarra`: a barra com o serviço escolhido e o total. "Continuar →" toca no botão da etapa, como antes;
  - `aoTocarServico`: o "pulo", o aviso dos adicionais (uma vez por visita, só quando há adicionais) e o nome ao selecionar, com os mesmos tempos de antes.
- **`cliente/servicos.css` (novo).** O CSS que o remendo injetava, igual.
- **`app.js`:**
  - a barra aparece quando a etapa 1 tem um serviço escolhido. Ela sai ao trocar de etapa ou de tela, como antes;
  - o nome ao selecionar vem do catálogo (`name_on_select`). Serviço sem nome cadastrado não mostra nada por cima;
  - a duração na escolha do profissional é decidida no próprio desenho, com a configuração do catálogo que o site já tem. O site busca o catálogo **uma vez só** (antes: duas);
  - o "pulo" agora também acontece quando o serviço é escolhido pelo teclado (antes, só com o dedo ou o mouse).
- **`index.html`:**
  - a barra vem pronta no HTML;
  - entra `cliente/servicos.css`;
  - sai o `service-cta-v12.38.js`.
- **`equipe/settings.js` (Ajustes → Serviços):**
  - campo novo "Nome ao selecionar (opcional)", até 60 letras, em serviços e combos. Adicionais não têm o campo;
  - a dica do campo: "Aparece por um instante quando o cliente escolhe. Ex.: Taglio".
- **Migration `20261126100000_nome_ao_selecionar.sql`:**
  - `barberium_get_catalog`: cada serviço devolve `name_on_select` (vazio vira nulo);
  - `barberium_staff_service_settings` (a lista de Ajustes → Serviços): devolve `name_on_select`;
  - `barberium_staff_save_catalog_item` ganha o parâmetro `p_name_on_select`:
    - guarda o nome sem espaços nas pontas, até 60 letras;
    - vazio apaga;
    - num adicional, apaga;
    - **sem o parâmetro (site antigo no cache de um aparelho), o nome guardado fica como está.**

    As permissões continuam as mesmas: só a equipe logada, e só o ADM salva;
  - **dados:** preenche os serviços e combos da Scalabrini com o nome que o remendo mostrava (9 de 11; "Barba Express" e "Barba Tradizionale" o remendo já não mudava). Só preenche quando o serviço ainda não tem o campo, então rodar de novo não muda nada.
- **Apagados:** `service-cta-v12.38.js` e `service-cta-v12.37.js`.
- **`deploy/arquivos-do-site.txt`:** troca os dois remendos pelos dois arquivos novos.

**Nomes ao selecionar da Scalabrini:**

| Serviço | Nome ao selecionar |
| --- | --- |
| Corte | Taglio |
| Barboterapia | Trattamento Barba |
| Cabeça Raspada | Testa Rasata |
| Pezinho Detalhes | Rifinitura Contorni |
| Sobrancelha | Sopracciglia |
| Combo Corte + Barba | Combo Taglio + Barba |
| Combo Corte + Barboterapia | Combo Taglio + Trattamento Barba |
| Corte + Barba + Sobrancelha | Taglio + Barba + Sopracciglia |
| Corte + Barba Express | Taglio + Barba Express |
| Barba Express e Barba Tradizionale | (vazio: o remendo não mudava) |

**O que não muda:**
- a aparência da barra, do "pulo", do aviso e do nome ao selecionar;
- os tempos das animações;
- os nomes que o cliente da Scalabrini vê;
- a duração escondida na escolha do profissional da Scalabrini;
- o resto de Ajustes → Serviços.

**O que muda para o cliente:** só na Aurora (e em outras barbearias): os nomes em italiano da lista fixa não aparecem mais. Cada barbearia cadastra os seus, se quiser.

## Testes adicionados

- **`supabase/testes/14_site_do_cliente.sql` (11 conferências novas, 15 no arquivo):**
  - os nomes da Scalabrini, um a um, e nenhum na Aurora;
  - criar com o nome (espaços nas pontas saem), ver na lista da equipe e no catálogo;
  - salvar sem o parâmetro mantém o nome; vazio apaga; 61 letras são recusadas; adicional não guarda;
  - barbeiro não salva; o público não chama; só existe uma versão da função.
- **`testes/e2e/servicos.spec.js` (2 testes, só olham):**
  - Scalabrini: tocar em "Corte" mostra "Taglio" por um instante e a barra com nome e total; "Continuar →" leva ao profissional e a barra sai; a duração aparece ou não como a unidade manda; voltar mostra a barra; ir ao início a esconde; o remendo não é pedido;
  - Aurora: sem nome cadastrado, nada aparece por cima do serviço.

## Testes executados

Banco local igual ao da produção (103 migrations e os dados fictícios), com a duração escondida na Scalabrini, como na produção. Site de antes = a main. Cada lado começa de um banco novo.

| # | Teste | Resultado |
| --- | --- | --- |
| 1 | Escolha do serviço antes × depois, na Scalabrini (com e sem animação) e na Aurora: tocar num serviço (estado aos 0, 120, 500, 1000, 1400 e 3200 ms), tocar de novo, um adicional, outros três serviços, "Continuar →" da barra, voltar e ir ao início | Iguais: barra (nome, total, quando aparece e quando sai), "pulo", aviso dos adicionais, nome ao selecionar na Scalabrini (mesmos nomes, nos mesmos instantes), botão da etapa escondido e rótulos da escolha do profissional (sem a duração na Scalabrini, com ela na Aurora). Fotos: 7 de 9 idênticas; as outras 2 diferem em até 115 pontos quase invisíveis (no máximo 11 de 255), na lista de profissionais. Única diferença, esperada: na Aurora, os nomes em italiano da lista fixa não aparecem mais. Sem erro de JavaScript dos dois lados |
| 2 | Ajustes → Serviços antes × depois (ADM da Scalabrini e da Aurora) | O campo "Nome ao selecionar" aparece em serviço e combo, já preenchido na Scalabrini ("Taglio" no Corte), e não aparece em adicional. Trocar para "Taglio Nuovo", salvar e reabrir mostra o nome novo; voltar para "Taglio" salva também. O resto do editor é igual |
| 3 | Site antigo (no cache de um aparelho) salvando o Corte com o banco novo | O nome ao selecionar continua "Taglio" |
| 4 | Todos os testes do banco, reconstruído do zero com 104 migrations e os dados fictícios | 411 de 411 (11 novos) |
| 5 | Impressão digital antes × depois; ensaio; aplicação pelo pipeline; rollback de verdade; reaplicação | Só as diferenças esperadas: o catálogo, a lista de Ajustes → Serviços e a função de salvar com o parâmetro novo. O ensaio roda e desfaz; o rollback volta idêntico ao de antes; a reaplicação, ao de depois; o banco novo é igual ao migrado |
| 6 | As três funções na produção (só leitura) | Idênticas às do banco de antes, inclusive as permissões |
| 7 | Todos os testes no navegador com o banco migrado e 400 ms de atraso | 38 de 38 dos que rodam aqui, inclusive os 2 novos. Os outros 3 (convite de barbeiro, alerta de profissional novo e convite do painel do dono) precisam da função de convite, que só existe no Supabase: rodam no GitHub ao publicar no teste e não tocam no que mudou |
| 8 | Publicação de outra barbearia (`personalizar_barbearia.py`) com o `index.html` novo | Funciona: todos os trechos trocados existem e não sobra nada da Scalabrini |
| 9 | Conferência do código (`node --check` e ESLint) | Sem erros. Os 3 avisos que aparecem (variáveis sem uso no `app.js` e em `equipe/settings.js`) já existiam; `cliente/servicos.js` não tem nenhum |
| 10 | Pacote aplicado numa cópia da main de produção, como faz o "Aplicar pacote" | Repositório idêntico ao da etapa. Sites de produção e de teste montam sem referência faltando |

## Defeito encontrado (já existia; não mudou nesta parte)

**Salvar um serviço em Ajustes → Serviços troca o preço dos adicionais dele pelo preço cheio do adicional.**

- No banco real, a Sobrancelha como adicional custa R$ 15 em 7 serviços da Scalabrini (Barba Express, Barba Tradizionale, Barboterapia, Cabeça Raspada, os dois combos e o Corte). Sozinha, ela custa R$ 20. No "Corte + Barba Express", criado depois pelo editor, o adicional já saiu por R$ 20.
- Se o ADM abrir um desses serviços e salvar, mesmo sem mudar nada (por exemplo, para trocar a foto), a Sobrancelha daquele serviço passa a custar R$ 20 para o cliente. Ninguém é avisado.
- Isso acontece igual antes e depois desta parte (teste 1: nos dois lados, salvar o Corte e um adicional da Aurora deixa 9 em vez de 13 adicionais com preço próprio). O editor não tem campo para esse preço.
- Como o campo novo convida a abrir e salvar serviços, ele fica registrado aqui. Na Scalabrini, os nomes já vêm preenchidos, então não é preciso salvar nada por causa desta parte.
- **Corrigido na parte 3** (decisão do dono em 26/11, entregue junto com a parte 3): ao salvar um serviço, os adicionais que ele já tinha mantêm o preço e a duração; só um adicional novo entra com o preço cheio. Ver `docs/ETAPA-7H-parte3-animacoes-e-planos.md`.

## Risco

- **Baixo.** O site da Scalabrini está em manutenção na produção, então hoje o cliente não chega na escolha do serviço. Na Área da Equipe, só entra um campo novo, opcional.
- **Se algo der errado:** na escolha do serviço do site do cliente, ou ao salvar um serviço em Ajustes → Serviços.

## Como reverter

1. **Banco:** rodar `docs/etapa7h2_rollback.sql` no SQL Editor. Os nomes ao selecionar ficam guardados nos serviços, sem efeito (nada mais os lê).
2. **Repositório:**
   - apagar a migration `20261126100000_nome_ao_selecionar.sql`;
   - apagar o teste `servicos.spec.js`;
   - tirar a parte 2 de `14_site_do_cliente.sql`.
3. **Site:**
   - subir de volta, da versão `c1b4127`, `index.html`, `app.js`, `equipe/settings.js`, `service-cta-v12.38.js` e `deploy/arquivos-do-site.txt`;
   - apagar `cliente/servicos.js` e `cliente/servicos.css`.

## Validação (27/11)

A parte 2 subiu junto com a parte 3, no `pacote-etapa7h3.zip` (decisão do dono). A validação é a mesma das duas; ver também `docs/ETAPA-7H-parte3-animacoes-e-planos.md`.

| O quê | Resultado |
| --- | --- |
| Pacote `pacote-etapa7h3.zip` | A main (`6b5d2d8`) ficou idêntica à branch da etapa |
| Publicar no teste e Publicar em produção | Os dois sites estão na versão `6b5d2d8` |
| Banco real e banco de teste (só leitura) | 105 migrations; `20261126100000 nome_ao_selecionar` aplicada pelo pipeline nos dois. As três funções (catálogo, lista de Ajustes → Serviços e salvar serviço) estão idênticas às do banco reconstruído, inclusive nas permissões, e só existe a versão nova da função de salvar. Os 11 serviços da Scalabrini têm os nomes ao selecionar esperados (9 preenchidos) |
| Site real e site de teste | 45 arquivos idênticos aos montados a partir da main. O `versao.json` só muda no formato da hora. `service-cta-v12.38.js` não existe mais |
| Navegador, sem login | O site real mostra a tela de manutenção. No de teste, os 11 serviços aparecem; tocar em "Corte" mostra "Taglio" por um instante e a barra "Corte"; "Continuar →" leva aos profissionais. Área da Equipe e painel abrem. Sem erro de JavaScript |
