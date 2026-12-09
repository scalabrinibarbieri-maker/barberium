# Recepcionista 10E1 • Conversa no terminal

Na raiz do repositório, com Node 24, execute `node recepcionista/terminal-lab.mjs`. Tudo roda localmente, sem instalação de pacotes, credenciais ou custo por mensagem. A sessão inicia como Ana na barbearia fictícia A. Os dados são descartados ao sair.

Experimente uma mensagem por linha:

    Oi
    Quanto custa o corte?
    Quais horários?
    Às 10h
    Pode
    Meus agendamentos
    Quero remarcar
    1
    Às 11h
    Pode confirmar
    Cancelar
    1
    Sim
    Sair

O interpretador local reconhece expressões em português. Exibe as opções da fixture com data, serviço, preço e profissional. Ainda não interpreta livremente datas relativas nem combinações de serviços. A pausa por “atendente” suspende o bot até o fim do processo. Ainda falta a fila de atendimento humano.

## Integrações avaliadas

| Peça existente | Uso atual |
|---|---|
| 10B | O terminal utiliza diretamente o simulador para catálogo, opções e mutações em memória. |
| 10C1–C3 | Gateway de leitura, verificação de identidade e transportes de staging existentes. A identidade do terminal é fictícia. |
| 10C4–C6 | Vínculo, projeção da agenda pessoal e estado SQLite de laboratório. Ainda falta o vínculo pelo portal real. |
| 10C7–C9B | Executor, diário e ponte SQL testáveis em banco descartável. A escrita remota segue pendente. |
| 10D1–D2 | Adaptador e inicializador de recepção locais. Falta validar uma sessão WhatsApp persistente e o recebimento real. |

O provedor injetável recebe instrução, texto e AbortSignal. Deve retornar apenas uma intenção enumerada. Os IDs nunca são escolhidos pelo interpretador. O código resolve seleções sobre a última lista apresentada e aceita uma afirmação integral somente para a proposta já presente quando a mensagem chegou. O simulador revalida expiração, disponibilidade e propriedade. A resposta de sucesso depende do resultado da operação. A fila serializa as mensagens por instância e remetente. O processo limita tamanho, chamadas por conversa e mensagens, e falha sem mutação quando o interpretador excede o prazo.

Próxima integração: consultas do gateway com contexto resolvido no servidor, datas no fuso da unidade e filtros de serviço/profissional. Validar separadamente a entrega da proposta e o vínculo real antes de integrar o executor. Para um provedor externo, acrescentar minimização de dados pessoais, orçamento por estabelecimento, contagem de tokens e política de falhas. A interface atual só usa o interpretador local.

Validação local: `node --test testes/unit/*.test.mjs`. O wrapper Playwright inclui a nova suíte no staging. Não requer publicação em produção.
