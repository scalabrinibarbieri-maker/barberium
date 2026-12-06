# Estabilização · Etapa 9B · Funções JavaScript sem uso

Data: 06/12/2026. Base: `674e3970ff39acb31d3e3ecdee0d9e37d425f6d4` (etapa 9A publicada). A publicação de produção 47587309675 e a de teste 47568201610 foram confirmadas no GitHub.

## Escopo

Remover quatro declarações locais não exportadas, sem referências no próprio módulo, confirmadas pela análise estática TypeScript (`allowJs`, `checkJs`, `noUnusedLocals`). São apenas declarações de funções; nenhuma chamada, efeito de inicialização, regra de negócio, layout ou API foi alterada.

| Arquivo | Declaração retirada |
| --- | --- |
| `app.js` | `moneyCents` (a função homônima usada em `equipe/team.js` permanece) |
| `equipe/team.js` | `phoneLabel` |
| `equipe/finance-reports.js` | `$$` e `refundStatusLabel` |

O restante das declarações, inclusive `currentClientTab` (estado escrito mas não lido) e `st` em `unitForm`, permanece por escolha conservadora. Não houve tentativa de refatorar cálculos ou fluxo de tela.

## Banco de dados

Nenhuma migration foi criada, alterada ou removida. As 108 migrations oficiais permanecem idênticas. A documentação da etapa 7C indica RPCs antigas como candidatas à limpeza, mas a função `public.barberium_staff_update_appointment`, por exemplo, ainda é chamada no teste `supabase/testes/11_status_e_dinheiro.sql` (linha 229). Ausência de chamada direta no frontend não demonstra ausência de dependências SQL, clientes antigos ou outras integrações. A auditoria do banco permanece pendente: a conexão Supabase disponível não inclui os projetos Barberium e não há Postgres 17 local nesta sessão. Não executar DROP nem remover migrations históricas com base somente nesta análise.

## Validação executada localmente

- ZIP de origem identificado pelo comentário do commit 674e397; hashes Git dos dois arquivos previamente consultados no GitHub conferidos.
- Análise de declarações sem leitura em todos os 30 JavaScripts da lista de publicação com o compilador TypeScript (não é uma checagem integral de tipos). Antes: 6 avisos de declaração sem leitura; depois: 2 preservados, nenhuma nova ocorrência dessa categoria.
- `node --input-type=module --check`: 30 de 30 scripts publicados aprovados.
- `deploy/montar_site.sh` para produção e teste, antes e depois, em diretórios temporários locais com a mesma versão de referência: quatro montagens aprovadas, inclusive verificação de referências e separação entre ambientes. Não houve deploy real.
- Comparação SHA-256 das 63 saídas de cada montagem: mesmos caminhos e apenas três arquivos com conteúdo diferente em ambos os ambientes. HTML, CSS, service worker, imagens e demais módulos idênticos.
- Diff dos fontes: exatamente quatro linhas retiradas, sem adições nos três JS; restante do repositório original intacto.
- Testes de banco e Playwright autenticados com esta alteração ainda não foram executados. O GitHub deve executá-los em Publicar no teste antes da publicação real.

## Publicação e reversão

Enviar `pacote-etapa9b.zip` à raiz da main pelo workflow Aplicar pacote. Conferir Publicar no teste, inclusive os testes de caracterização e navegador. Conferir manualmente cliente, equipe (Clientes e Financeiro) e painel antes de autorizar Publicar em produção. Se necessário, restaurar os três JS do commit base. Se publicado, usar rollback do Cloudflare conforme `docs/COMO-PUBLICAR.md`. Nenhum rollback de banco necessário.
