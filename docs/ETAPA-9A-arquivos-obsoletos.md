# Estabilização · Etapa 9A · Arquivos obsoletos do site

Data: 05/12/2026. Base: `f2b794ff1fb4e58c27623161dc4b8708ba6a2f0e` (etapa 8B).

## Escopo

Primeira parte da etapa 9. Apenas remoções de arquivos obsoletos com evidência documental e busca por referências. Nenhuma alteração de regra de negócio, interface, banco, RLS, RPC ou workflow.

| Arquivo | Evidência |
| --- | --- |
| `barber-commissions-v12.30.js` | Cópia na raiz marcada sem uso na lista de deploy. A etapa 7B integrou o comportamento de comissões ao `equipe/team.js`. |
| `equipe/barberium-v12.12.js` | Marcado sem uso na lista de deploy e na documentação da etapa 5. Nenhuma página atual carrega o script. |
| `desktop-v12.14.css` | Substituído por `desktop-v12.15.css`, conforme `LEIA-ME-v12.15.txt`. Já não está na lista de publicação. |

As buscas pelos três nomes no GitHub não encontraram consumidores ativos, apenas a lista de deploy e registros históricos. As três páginas HTML, o service worker e o fixture antigo também foram inspecionados. Referências históricas permanecem intencionalmente.

## Alterações

- `deploy/arquivos-do-site.txt`: de 63 para 61 entradas; somente os dois scripts sem uso saem da lista. Todos os outros caminhos permanecem na mesma ordem.
- `_remover.txt`: instrui o workflow Aplicar pacote a apagar os três arquivos acima.
- Este documento.

O histórico do Git conserva as versões antigas. As migrations oficiais em `supabase/migrations/`, as migrations históricas em `migrations/`, os rollbacks, os testes e os dados permanecem intactos. A revisão de funções SQL e a limpeza documental não fazem parte deste pacote.

## Validação

- Base 8B: execuções de teste `46054818966` e produção `46139236810` concluídas com sucesso, inclusive a caracterização do banco e o teste de navegador no ambiente de teste.
- Antes do envio: busca por referências, inspeção dos HTML e service worker, comparação das listas e integridade do ZIP. Não foi executada uma reconstrução local completa nem a suíte de banco/navegador com a etapa 9A.
- Após o envio: aguardar Aplicar pacote e Publicar no teste. O workflow monta o site, confere referências, reconstrói o banco e testa os fluxos existentes no navegador. Não publicar em produção até todos os jobs passarem e a conferência manual terminar.
- Conferir que os três arquivos saíram do repositório, que os dois scripts saíram da lista, e abrir cliente, equipe e painel do dono no teste. Conferir Minhas comissões e o agendamento da equipe.

## Reversão

Repor os três arquivos e a lista de publicação exatamente como estão no commit base acima. Não há rollback de banco. Se já publicado, pode-se voltar ao deploy anterior no Cloudflare, conforme `docs/COMO-PUBLICAR.md`.
