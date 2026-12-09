import {createInterface} from 'node:readline';
import {randomUUID} from 'node:crypto';
import {criarConversaLab} from './conversa-lab.mjs';
import {criarInterpretadorOpenAI} from './openai-lab.mjs';

async function main(){
  if(!process.stdin.isTTY||!process.stdout.isTTY||process.env.CI) throw Error('terminal privado necessário');
  const chave=process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  const ia=criarInterpretadorOpenAI({ambiente:'teste',chave,avisar:codigo=>console.log('[Diagnóstico API: '+codigo+']')});
  const lab=criarConversaLab({interpretar:ia.interpretar,limiteChamadas:30,timeoutMs:14000});
  const linhas=createInterface({input:process.stdin,output:process.stdout});
  console.log('Barberium • GPT-6 Luna • agenda fictícia. Use apenas mensagens de teste, sem dados pessoais. Até 30 chamadas pagas por execução. Digite sair para encerrar.');
  try {
    for await(const texto of linhas){
      if(texto.trim().toLowerCase()==='sair') break;
      const resposta=await lab.responder({instancia:'sim-a',remetente:'ana',id:randomUUID(),texto});
      if(resposta)console.log(resposta);
    }
  } finally {linhas.close(); console.log('Chamadas tentadas: '+ia.chamadas());}
}
main().catch(()=>{console.error('Piloto não iniciado ou interrompido. Confira a configuração e a chave local. Não compartilhe a chave.');process.exitCode=1;});
