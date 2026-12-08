# Documentação do Barberium

## Operação atual

- [Como publicar e reverter](COMO-PUBLICAR.md)
- [README principal e estrutura](../README.md)
- [Arquivo de versões antigas](arquivo/versoes-antigas/README.md)
- [Aviso sobre migrations históricas](../migrations/LEIA-ME.md)

## Estabilização — decisões e validações

- [Estabilização · Etapa 0 · Segurança](ETAPA-0-seguranca.md)
- [Estabilização · Etapa 1 · Banco reproduzível](ETAPA-1-banco-reproduzivel.md)
- [Estabilização · Etapa 2 · Ambiente de teste e publicação em duas fases](ETAPA-2-teste-e-publicacao.md)
- [Estabilização · Etapa 3 · Testes de caracterização](ETAPA-3-testes-de-caracterizacao.md)
- [Estabilização · Etapa 4 · Cache e versão](ETAPA-4-cache-e-versao.md)
- [Estabilização · Etapa 5 · Núcleo compartilhado](ETAPA-5-nucleo-compartilhado.md)
- [Estabilização · Etapa 6 · Barbearia pelo endereço](ETAPA-6-barbearia-pelo-endereco.md)
- [Estabilização · Etapa 6B · Painel do dono do SaaS](ETAPA-6B-painel-do-dono.md)
- [Estabilização · Etapa 6C · Convite de barbeiros e alertas de profissional novo](ETAPA-6C-convite-de-barbeiros.md)
- [Estabilização · Etapa 7a · Ajustes, marca e manutenção](ETAPA-7A-ajustes-e-manutencao.md)
- [Estabilização · Etapa 7b · Comissões do barbeiro](ETAPA-7B-comissoes-do-barbeiro.md)
- [Estabilização · Etapa 7c · Agendamento da equipe](ETAPA-7C-agendamento-da-equipe.md)
- [Estabilização · Etapa 7d (parte 1) · Cancelar atendimentos](ETAPA-7D-cancelamentos.md)
- [Estabilização · Etapa 7d (parte 2) · Regras de status num lugar só](ETAPA-7D-parte2-regras-de-status.md)
- [Estabilização · Etapa 7e · Checkout e planos](ETAPA-7E-checkout-e-planos.md)
- [Estabilização · Etapa 7f · Resumo e desempenho](ETAPA-7F-resumo-e-desempenho.md)
- [Estabilização · Etapa 7g (parte 1) · Datas no fuso da barbearia](ETAPA-7G-parte1-datas-no-fuso.md)
- [Estabilização · Etapa 7g (parte 2) · Saldos dentro do Financeiro](ETAPA-7G-parte2-saldos.md)
- [Estabilização · Etapa 7g (parte 3) · Relatório numa função só](ETAPA-7G-parte3-relatorio.md)
- [Estabilização · Etapa 7h (parte 1) · Abertura do site do cliente](ETAPA-7H-parte1-abertura.md)
- [Estabilização · Etapa 7h (parte 2) · Escolha do serviço no site do cliente](ETAPA-7H-parte2-servicos.md)
- [Estabilização · Etapa 7h (parte 3) · Animações e planos do site do cliente](ETAPA-7H-parte3-animacoes-e-planos.md)
- [Estabilização · Etapa 7h (parte 4) · Acesso do cliente em outro aparelho](ETAPA-7H-parte4-outro-aparelho.md)
- [Estabilização · Etapa 8 (parte 1) · Registro de erros e vigia diário](ETAPA-8-parte1-registro-de-erros.md)
- [Estabilização · Etapa 8 (parte 2) · Histórico de alterações](ETAPA-8-parte2-historico-de-alteracoes.md)
- [Estabilização · Etapa 9A · Arquivos obsoletos do site](ETAPA-9A-arquivos-obsoletos.md)
- [Estabilização · Etapa 9B · Funções JavaScript sem uso](ETAPA-9B-funcoes-javascript.md)
- [Etapa 9C — Organização e documentação](ETAPA-9C-organizacao.md)
- [Etapa 9D — Auditoria de estabilização](ETAPA-9D-auditoria-final.md)

## Recepcionista virtual

- [Etapa 10A — Arquitetura e requisitos de segurança](ETAPA-10A-recepcionista-arquitetura.md)
- [Etapa 10B — Núcleo isolado de atendimento](ETAPA-10B-recepcionista-simulador.md)
- [Etapa 10C1 — Gateway restrito de consulta](ETAPA-10C1-recepcionista-consulta.md)
- [Etapa 10C2 — Contrato simulado de identidade](ETAPA-10C2-recepcionista-identidade.md)
- [Etapa 10C3 — Transporte real de consulta em staging](ETAPA-10C3-recepcionista-staging.md)
- [Etapa 10C4 — Consentimento e vínculo de teste](ETAPA-10C4-recepcionista-vinculo.md)
- [Etapa 10C5 — Consulta pessoal restrita em staging](ETAPA-10C5-recepcionista-agenda-pessoal.md)
- [Etapa 10C6 — Estado durável e diário de operações](ETAPA-10C6-recepcionista-persistencia.md)

## Histórico e reversões

Os checkpoints, estados de produto e SQL de rollback permanecem em seus caminhos originais. São registros de versões específicas, não instruções para aplicar diretamente em produção. Consulte o documento da etapa e siga o fluxo de teste antes de qualquer mudança.
