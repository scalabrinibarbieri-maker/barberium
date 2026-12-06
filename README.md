# Barberium

Plataforma de gestão e agendamento para barbearias, com arquitetura multiempresa. O frontend usa HTML, CSS e JavaScript modular; a publicação é feita no Cloudflare Pages e o backend usa Supabase/PostgreSQL.

## Áreas do sistema

- **Cliente** (`/`): catálogo, profissionais, horários, agendamento, cancelamento, reagendamento, planos e acesso ao perfil por link de uso único enviado pela barbearia.
- **Equipe** (`/equipe/`): agenda, atendimentos, clientes, permissões, caixa, comissões, relatórios, produtos, estoque, planos, contratos e ajustes.
- **Dono do Barberium** (`/painel/`): cadastro de barbearias, convites, endereços, registro de erros e histórico de alterações. O histórico é exclusivo do dono da plataforma.

## Estrutura

| Caminho | Responsabilidade |
| --- | --- |
| `index.html`, `app.js`, `cliente/` | Site do cliente |
| `equipe/` | Área da equipe |
| `painel/` | Painel da plataforma |
| `shared/` | API, sessão, resolução da barbearia, atualização e registro de erros |
| `assets/` | Imagens e recursos estáticos |
| `deploy/` | Lista explícita de arquivos, montagem, versão e publicação |
| `supabase/migrations/` | Histórico oficial de migrations, em ordem de aplicação |
| `supabase/functions/` | Funções de servidor |
| `supabase/testes/`, `testes/e2e/` | Testes de caracterização do banco e do navegador |
| `.github/workflows/` | Automação de aplicação, testes, publicação, backup e monitoramento |
| `docs/` | Documentação técnica, decisões e procedimentos |
| `migrations/`, `tests/` | Registros e testes históricos; não são a suíte oficial atual |

## Publicação

Toda alteração passa pelo ambiente de teste antes da produção. Envie `pacote-*.zip` na **raiz da main**, sem descompactar. O workflow Aplicar pacote valida e aplica o ZIP, e dispara Publicar no teste quando necessário. A publicação real é manual e exige a mesma versão aprovada no teste.

- [Procedimento de publicação e reversão](docs/COMO-PUBLICAR.md)
- [Índice da documentação](docs/README.md)
- [Site de teste](https://staging.barberium.pages.dev)
- [GitHub Actions](https://github.com/scalabrinibarbieri-maker/barberium/actions)

Nunca aplique os SQL da pasta histórica `migrations/` como migrations novas. Preserve as migrations oficiais já aplicadas e os testes de caracterização. Credenciais privadas ficam nos segredos de infraestrutura, não nos arquivos publicados.

## Próximos desenvolvimentos

Após a estabilização, o plano inclui recepcionista virtual integrada ao WhatsApp e editor visual do site por barbearia. Esses recursos ainda não estão implementados; a personalização existente nos Ajustes não é um editor visual completo.
