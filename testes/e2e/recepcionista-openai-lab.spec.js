import {test,expect} from '@playwright/test';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {criarConversaLab} from '../../recepcionista/conversa-lab.mjs';
import {criarInterpretadorOpenAI} from '../../recepcionista/openai-lab.mjs';
test('10E2: contrato da API com transporte fictício',()=>{
 execFileSync(process.execPath,['--test',fileURLToPath(new URL('../unit/recepcionista-10e2.test.mjs',import.meta.url))],{stdio:'inherit'});
});
test('10E2: o modelo interpreta mas nunca confirma sozinho',async()=>{
 const ia=criarInterpretadorOpenAI({ambiente:'teste',chave:'sk-ficticia123456789',transporte:async()=>({ok:true,json:async()=>({status:'completed',output:[{type:'message',role:'assistant',status:'completed',content:[{type:'output_text',text:'{"intencao":"horarios"}'}]}]})})});
 const lab=criarConversaLab({interpretar:ia.interpretar});const falar=texto=>lab.responder({instancia:'sim-a',remetente:'ana',id:randomUUID(),texto});
 expect(await falar('tem como me encaixar?')).toContain('10:00');expect(await falar('1')).toContain('Posso confirmar?');expect(ia.chamadas()).toBe(1);expect(await falar('sim')).toContain('Agendamento confirmado');expect(ia.chamadas()).toBe(1);
});
