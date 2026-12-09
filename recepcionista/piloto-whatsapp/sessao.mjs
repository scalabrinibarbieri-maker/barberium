import {randomBytes} from 'node:crypto';
import {criarCanalWhatsAppLab} from '../whatsapp-canal-lab.mjs';
// Injeção de dependências para testes offline. Nunca inicia rede, agenda ou IA aqui.
export function observar({socket,numero,renderizarQr,limparQr,informar,salvar,fechar}){
 if(typeof numero!=='string'||!/^\+[1-9]\d{7,14}$/.test(numero)||![renderizarQr,limparQr,informar,salvar,fechar].every(f=>typeof f==='function'))throw Error('configuração inválida');
 let finalizado=false,gravacoes=Promise.resolve(),falhou=false,canal,termino;
 const fim=motivo=>{
  if(finalizado)return termino;finalizado=true;
  canal.encerrar();socket.ev.off('connection.update',estado);socket.ev.off('creds.update',credenciais);
  termino=(async()=>{try{limparQr();await gravacoes;await fechar();informar(falhou?'falha ao salvar credenciais':motivo);}catch{informar('falha ao encerrar piloto');}})();
  return termino;
 };
 const credenciais=()=>{if(finalizado)return;gravacoes=gravacoes.then(()=>salvar()).catch(()=>{falhou=true;void fim('falha ao salvar credenciais');});};
 const estado=u=>{if(finalizado)return;if(u?.connection==='open'){limparQr();informar('conectado');}else if(u?.connection==='close'){const codigo=u.lastDisconnect?.error?.output?.statusCode;void fim(codigo===515?'pareamento recebido; reinicie o piloto':codigo===401?'sessão encerrada pelo WhatsApp; desvincule antes de novo teste':'desconectado; piloto encerrado');}};
 canal=criarCanalWhatsAppLab({ambiente:'teste',instancia:'piloto-local',chave:randomBytes(32),socket,permitidos:[numero],mostrarQr:qr=>{try{limparQr();renderizarQr(qr);}catch{void fim('falha ao mostrar QR');}},receber:()=>{informar('mensagem de teste recebida');}});
 socket.ev.on('creds.update',credenciais);socket.ev.on('connection.update',estado);
 return Object.freeze({encerrar:()=>fim('piloto encerrado'),drenar:()=>canal.drenar()});
}
