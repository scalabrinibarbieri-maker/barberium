# Etapa 10E2 — GPT-6 Luna no terminal

Base analisada no GitHub: `1f4af379c8179944d4ac49fd237cf631f0ffec75`. Acrescenta cinco arquivos, sem alterar a 10E1, a agenda, as migrations ou o site. Usa a API Responses por fetch nativo (Node 22+), modelo `gpt-6-luna`, saída estruturada estrita e `store:false`. Documentação: https://developers.openai.com/api/docs/models/gpt-6-luna e https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=responses .

## Teste privado

Crie um projeto de desenvolvimento separado na plataforma OpenAI e uma chave restrita à API Responses, se a opção estiver disponível. Configure o orçamento e a cobrança pré-paga; desative a recarga automática se não a desejar. Não use chave de produção. Não envie chave a terceiros, ao GitHub ou a mensagens. Para o piloto privado somente, em Bash no Termux, na raiz do repositório:

```bash
cd ~/barberium && git pull
read -rsp 'Chave OpenAI: ' OPENAI_API_KEY; echo
OPENAI_API_KEY="$OPENAI_API_KEY" node recepcionista/terminal-openai-lab.mjs
unset OPENAI_API_KEY
```

A chave é digitada sem eco e não faz parte do histórico de comandos. Revogue-a após o piloto. Este procedimento não é arquitetura de produção móvel: em produção a chave deve ficar exclusivamente no servidor. Não digite dados pessoais no terminal. O texto fictício enviado para interpretação é transmitido à OpenAI; `store:false` não equivale a garantia de ausência de toda retenção do provedor.

Experimente `tem como me encaixar?`, selecione uma opção apresentada e confirme explicitamente. `sair` encerra. Diagnósticos exibem somente códigos controlados (401: autenticação; 429: limite/cobrança ou rate limit; 400: configuração/requisição), sem corpo bruto ou segredo.

## Limites

O modelo apenas classifica uma mensagem em uma das sete intenções já aceitas pelo motor 10E1. Não recebe IDs, tokens de clientes, credenciais da agenda ou ferramentas; não pode confirmar por conta própria. O motor mantém seleção, confirmação, estado e respostas determinísticas, e reutiliza a agenda fictícia 10B. Ainda não há geração livre de respostas, histórico enviado ao modelo, filtros livres por data/serviço/profissional, WhatsApp ativo, nem escrita remota. Não anuncia suporte a áudio. Não modifica o terminal offline anterior.

Até 30 chamadas tentadas por processo, texto de até 600 caracteres, 128 tokens máximos de saída, timeout de 12 s no adaptador e 14 s no orquestrador, sem retries. O limite reinicia com o processo e não é limite monetário durável. Preço e disponibilidade sujeitos à conta e ao provedor. Não usar para clientes reais.

## Validação e reversão

Oito testes de contrato passaram localmente em Node v22.16.0, com fetch injetado fictício. Sintaxe do terminal e wrapper verificada. Não foi possível baixar o repositório atual neste ambiente (DNS indisponível), portanto o teste integrado com a 10E1 e a suíte completa ficam a cargo do GitHub. Nenhuma requisição real paga foi realizada. O wrapper Playwright testa o contrato e um atendimento fictício com o adaptador simulado. Reversão: remover os cinco arquivos acrescentados. Nenhuma migration nem alteração de dados remotos.
