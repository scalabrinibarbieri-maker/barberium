# Etapa 10D1 — Fronteira do canal WhatsApp (laboratório)

Base remota: `6b4bd2d08c9ee894c738e10eca3271343c488fc3`, staging 48312459524 e produção 48313670002 aprovados. O arquivo `recepcionista/identidade.mjs` reconstruído localmente corresponde ao blob remoto `cb3e92ea5135ae4f12f0bcb24c860ad14c99aef1`. O restante do repositório local foi reconstruído de pacotes anteriores; não se afirma identidade integral com o commit atual.

## Entrega

Adaptador em `recepcionista/whatsapp-canal-lab.mjs`, independente de biblioteca, com contrato de eventos de socket Baileys injetado por código confiável no servidor (`connection.update`, `messages.upsert`). Sem instalação de Baileys, conexão externa, envio, autenticação real, armazenamento de sessão ou renderização de QR. Não expor esse adaptador como endpoint HTTP nem aceitar sockets/eventos de usuários. Seu HMAC é apenas assinatura do envelope interno compatível com 10C2/10C5; o texto também é dado não confiável e não faz parte do HMAC. Não permite execução de ação ou confirmação de agendamento.

- Só ambiente `teste`, lista explícita de números fictícios/participantes consentidos, uma instância por socket e chave interna privada de pelo menos 32 bytes. QR encaminhado apenas ao callback privado, não incluído no estado retornado. O callback deve descartar QR após expiração/conexão e jamais registrá-lo em logs.
- Eventos novos de texto simples, descartando grupos, mensagens próprias, histórico, mídia, edições, identificadores LID sem mapeamento e números fora da lista. Apenas JID de telefone simples e timestamp numérico inteiro em segundos são aceitos; variantes de timestamp Long, LID e JID alternativo precisam de normalização confiável e testes com o provedor antes de uso real. Sem inferir telefone pelo conteúdo.
- Janela de 120 segundos, deduplicação e fila limitadas em memória por instância. Sem repetição automática nem deduplicação persistente. Desconexão encerra o adaptador (não o socket subjacente); remove listeners e descarta novos eventos e pendentes ainda não iniciados. Callback em curso pode terminar. O supervisor futuro deverá fechar o socket, lidar com restartRequired e credenciais, reconstruir a conexão e evitar sobreposição; não há reconexão automática.

## Validação

Executar `node --test testes/unit/recepcionista-10d1.test.mjs` (19 testes); o arquivo `testes/e2e/recepcionista-whatsapp-lab.spec.js` insere os mesmos testes no fluxo Playwright existente. Foram aprovados localmente 164 testes unitários da reconstrução, incluindo os 19 novos. Nenhuma migration, regra de agenda, workflow ou arquivo público modificado.

## Próximo passo real

A documentação do projeto Baileys descreve os eventos de QR/credenciais e reconexão (https://github.com/WhiskeySockets/baileys.wiki-site/blob/main/docs/socket/connecting.md e https://github.com/WhiskeySockets/docs/blob/main/faq.mdx). O npm local falhou com EAI_AGAIN; não foi possível instalar a dependência, gerar lockfile ou testar o protocolo real. Em ambiente com acesso npm, verificar versão e segurança, fixar dependências e lockfile, implementar persistência privada de credenciais e chaves, supervisor de conexão e política de mapeamento LID. Parear manualmente um número secundário consentido, sem envio automatizado até validar recebimento/reconexão. Não salvar QR ou credenciais no GitHub. Canal não oficial: risco de desconexão e suspensão; manter alternativa oficial. Usar computador local (pode ser Linux Mint) no primeiro ensaio, sem VPS paga. A integração remota de escrita no Supabase continua bloqueada até acesso autorizado ao staging, privilégios mínimos e validação ponta a ponta. Não liberar para clientes reais.

Reversão: remover os quatro arquivos novos; nenhuma migração ou dado remoto a reverter.
