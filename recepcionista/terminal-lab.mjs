import { createInterface } from 'node:readline';
import { randomUUID } from 'node:crypto';
import { criarConversaLab } from './conversa-lab.mjs';

const lab = criarConversaLab();
const linhas = createInterface({input:process.stdin,output:process.stdout});
console.log('Barberium • laboratório local com agenda fictícia. Digite “horários” para começar ou “sair” para encerrar.');
for await (const texto of linhas) {
  if (texto.trim().toLowerCase() === 'sair') break;
  const resposta = await lab.responder({instancia:'sim-a',remetente:'ana',id:randomUUID(),texto});
  if (resposta) console.log(resposta);
}
linhas.close();
