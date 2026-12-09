import {mkdir,lstat,rmdir,chmod} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {createInterface} from 'node:readline/promises';
import {observar} from './sessao.mjs';

async function main(){
 if(!process.stdin.isTTY||!process.stdout.isTTY||process.env.CI)throw Error('use um terminal privado local');
 if(Number(process.versions.node.split('.')[0])<22)throw Error('Node 22 necessário');
 process.umask(0o077);
 const rl=createInterface({input:process.stdin,output:process.stdout});
 let numero;try{console.log('Use apenas uma conta secundária sem conversas de clientes. Nenhum envio ou agenda será ativado.');
 numero=(await rl.question('Número do OUTRO telefone de teste, com +55 e DDD: ')).trim();
 if(!/^\+[1-9]\d{7,14}$/.test(numero))throw Error('número inválido');
 if((await rl.question('Digite TESTE para confirmar o consentimento dos participantes: ')).trim()!=='TESTE')throw Error('teste cancelado');
 }finally{rl.close();}
 // Sessão fora do repositório, com permissões restritas. Não usar em produção.
 const pasta=join(homedir(),'.barberium-whatsapp-piloto');
 await mkdir(pasta,{mode:0o700,recursive:true});
 const st=await lstat(pasta);if(!st.isDirectory()||st.isSymbolicLink()||st.uid!==process.getuid())throw Error('pasta de sessão inválida');
 await chmod(pasta,0o700);
 const lock=join(pasta,'em-uso');await mkdir(lock,{mode:0o700});
 let socket,obs;let liberado=false;
 const liberar=async()=>{if(liberado)return;liberado=true;await rmdir(lock).catch(()=>{});};
 const limparQr=()=>{process.stdout.write('\x1b[2J\x1b[3J\x1b[H');};
 try{
  const [{default:makeWASocket,useMultiFileAuthState},{default:qr},{default:pino}]=await Promise.all([import('baileys'),import('qrcode-terminal'),import('pino')]);
  const auth=join(pasta,'auth');await mkdir(auth,{mode:0o700,recursive:true});const ast=await lstat(auth);if(!ast.isDirectory()||ast.isSymbolicLink()||ast.uid!==process.getuid())throw Error('pasta auth inválida');await chmod(auth,0o700);
  const {state,saveCreds}=await useMultiFileAuthState(auth);
  socket=makeWASocket({auth:state,logger:pino({level:'silent'}),syncFullHistory:false,markOnlineOnConnect:false,shouldSyncHistoryMessage:()=>false,getMessage:async()=>undefined});
  const fechar=async()=>{try{if(typeof socket.destroy==='function')await socket.destroy();else if(typeof socket.end==='function')await socket.end(undefined);else throw Error('socket sem encerramento');}finally{await liberar();}};
  obs=observar({socket,numero,renderizarQr:q=>qr.generate(q,{small:true}),limparQr,informar:m=>{console.log(m);if(m.startsWith('falha'))process.exitCode=1;},salvar:saveCreds,fechar});
  for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>{void obs.encerrar().catch(()=>{process.exitCode=1;});});
 }catch(e){try{if(socket?.end)socket.end(undefined);}finally{await liberar();}throw e;}
}
// Não imprimir exceções brutas: podem conter dados de sessão ou QR.
main().catch(()=>{console.error('Piloto não iniciado ou interrompido. Confira dependências, terminal e pasta privada. Não envie credenciais ou QR.');process.exitCode=1;});
