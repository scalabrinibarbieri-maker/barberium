// 10D1: fronteira local para eventos de um socket Baileys injetado pelo servidor.
// Não importa Baileys, não abre rede, não persiste sessão, não envia mensagens.
import { createHmac, createHash } from 'node:crypto';
const slug = x => typeof x === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(x);
const telefone = x => typeof x === 'string' && /^\+[1-9]\d{7,14}$/.test(x);
const pn = x => typeof x === 'string' && /^([1-9]\d{7,14})@s\.whatsapp\.net$/.test(x) ? '+'+x.split('@')[0] : null;
const idValido = x => typeof x === 'string' && /^[A-Za-z0-9_-]{1,150}$/.test(x);
const obj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const fields = ['instancia','id','remetente','tipo','proprio','emitidoEm'];
export function criarCanalWhatsAppLab({ambiente, instancia, chave, socket, permitidos, mostrarQr, receber, agora=Date.now, limite=1000}={}) {
 if(ambiente!=='teste'||!slug(instancia)||!Buffer.isBuffer(chave)||chave.length<32||!socket||typeof socket.ev?.on!=='function'||typeof socket.ev?.off!=='function'||!Array.isArray(permitidos)||!permitidos.length||!permitidos.every(telefone)||typeof mostrarQr!=='function'||typeof receber!=='function'||typeof agora!=='function'||!Number.isSafeInteger(limite)||limite<1||limite>10000)throw Error('configuração de canal inválida');
 const secret=Buffer.from(chave), allow=new Set(permitidos), vistos=new Map();
 let estado='aguardando', encerrado=false, geracao=0, falhas=0, fila=Promise.resolve(), pendentes=0;
 function falhar(){falhas++;encerrar();}
 function encerrar(){if(encerrado)return;encerrado=true;geracao++;estado='encerrado';secret.fill(0);socket.ev.off('connection.update',conexao);socket.ev.off('messages.upsert',mensagens);vistos.clear();}
 function conexao(u){
  if(encerrado||!obj(u))return;
  if(u.connection==='close'){encerrar();return;}
  if(u.connection==='open'){estado='conectado';return;}
  if(u.connection==='connecting'){estado='aguardando';geracao++;}
  if(estado!=='conectado'&&typeof u.qr==='string'&&u.qr.length>=1&&u.qr.length<=4096){
   estado='pareamento';try{const r=mostrarQr(u.qr);if(r&&typeof r.then==='function')Promise.resolve(r).catch(falhar);}catch{falhar();}
  }
 }
 function normalizar(m){
  const k=m?.key;
  if(!obj(k)||k.fromMe!==false||!idValido(k.id)||k.participant!=null||k.participantAlt!=null)return null;
  // LID sem mapeamento confirmado não equivale ao número. Nunca inferir nem aceitar o número do texto.
  const remetente=pn(k.remoteJid);if(!remetente||!allow.has(remetente)||(k.remoteJidAlt!=null&&pn(k.remoteJidAlt)!==remetente))return null;
  const t=agora(),s=m.messageTimestamp;
  if(!Number.isSafeInteger(t)||!Number.isSafeInteger(s)||s<=0||!Number.isSafeInteger(s*1000)||s*1000>t||t-s*1000>=120000)return null;
  // Somente texto simples, sem mídia, mensagens editadas, protocolos, citações ou conteúdo encapsulado.
  const msg=m.message;if(!obj(msg)||Object.keys(msg).length!==1)return null;
  let texto;if(typeof msg.conversation==='string')texto=msg.conversation;else if(obj(msg.extendedTextMessage)&&typeof msg.extendedTextMessage.text==='string'&&!msg.extendedTextMessage.contextInfo)texto=msg.extendedTextMessage.text;else return null;
  if(!texto.trim()||Buffer.byteLength(texto,'utf8')>4096||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(texto))return null;
  const e=Object.freeze({instancia,id:k.id,remetente,tipo:'individual',proprio:false,emitidoEm:s*1000});
  return {e,texto,t};
 }
 function mensagens(batch){
  if(encerrado||estado!=='conectado'||batch?.type!=='notify'||!Array.isArray(batch.messages)||batch.messages.length>100)return;
  for(const m of batch.messages){
   const n=normalizar(m);if(!n)continue;
   const {e,texto,t}=n;
   for(const [id,exp] of vistos)if(exp<=t)vistos.delete(id);
   const id=createHash('sha256').update(e.id).digest('hex');
   if(vistos.has(id)||vistos.size>=limite||pendentes>=limite)continue;
   vistos.set(id,e.emitidoEm+120000);
   const assinatura=createHmac('sha256',secret).update(JSON.stringify(['barberium-identidade-v1',...fields.map(k=>e[k])])).digest('hex');
   const g=geracao;pendentes++;
   fila=fila.then(async()=>{if(encerrado||estado!=='conectado'||g!==geracao||agora()-e.emitidoEm>=120000||agora()<e.emitidoEm)return;try{await receber(Object.freeze({envelope:e,assinatura,texto}));}catch{falhar();}}).finally(()=>{pendentes--;});
  }
 }
 socket.ev.on('connection.update',conexao);socket.ev.on('messages.upsert',mensagens);
 return Object.freeze({estado:()=>Object.freeze({estado,falhas,pendentes}),drenar:()=>fila,encerrar});
}
