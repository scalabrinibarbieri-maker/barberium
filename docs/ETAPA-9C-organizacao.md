# Estabilização · Etapa 9C · Organização e documentação

Base: `9546939d7245807489dc764057916b77dfd6ddfe` (9B publicada). GitHub Actions: teste 47713820181 e produção 47715233371 concluídos com sucesso.

## Mudanças

- 65 documentos históricos da raiz foram movidos para `docs/arquivo/versoes-antigas/`, preservados byte por byte. O README antigo também foi guardado nesse diretório como `README-cliente-v5.md`.
- Novo README principal e índice em `docs/README.md`; correção do procedimento de envio de pacotes à raiz e inclusão do Vigia diário na documentação de operação.
- Removida somente a cópia redundante `equipe/pacote-etapa9b.zip`, enviada antes à pasta incorreta. Os arquivos de código aplicados na 9B permanecem.
- Preservados os checkpoints, rollbacks, SQL históricos, testes antigos e todos os workflows. O texto histórico `.github/workflows/LEIA-ME-v12.35b.txt` permanece onde está, pois o aplicador de pacotes não permite alterações em `.github/`.

## Validação local

A cópia de trabalho foi reconstruída com o ZIP da 9A, o conteúdo do pacote 9B e o ZIP duplicado. A contagem de 401 arquivos e os hashes Git dos seis arquivos consultados na árvore remota coincidiram com a versão publicada. Não foi feito checkout integral remoto.

Busca pelos nomes dos 65 arquivos no código ativo e pipeline não encontrou referências. O pacote não modifica arquivos de execução, lista de publicação, workflows, migrations ou testes. A montagem local de teste e produção, com a mesma versão fixa antes e depois, foi comparada byte por byte; os 63 arquivos de saída de cada ambiente são idênticos. As 108 migrations oficiais mantêm os mesmos hashes. A suíte autenticada de banco e navegador deve ser executada pelo GitHub após aplicar o pacote.

## Reversão

Os arquivos movidos e o README antigo estão no arquivo histórico e no commit base. Para restaurar, repor os arquivos originais da base e retirar os documentos novos; nenhuma reversão de banco é necessária. A cópia redundante do ZIP não é necessária ao funcionamento.

## Limites

Esta reorganização não encerra a auditoria das funções SQL antigas. Elas foram preservadas até que suas dependências possam ser verificadas em ambiente apropriado. Não há alteração funcional nem publicação real executada localmente.
