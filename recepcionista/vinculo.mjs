// 10C4: contrato de consentimento, exclusivamente em memória e ambiente de teste.
// Somente o servidor chama estes métodos. Nunca expor o token, o código ou buscarVinculo ao modelo.
import { createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
const exact=(v,ks)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const slug=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9-]{0,79}$/.test(v);
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const token=v=>typeof v==='string'&&v.length>=16&&v.length<=512&&!/\s/.test(v);
const tel=v=>typeof v==='string'&&/^\+?[1-9]\d{7,14}$/.test(v)?'+'+v.replace(/^\+/,''):null;
const out=codigo=>({codigo});
const hash=v=>createHash('sha256').update(v).digest();
export function criarVinculosTeste({ambiente,instancias,rpc,enviarDesafio,agora=Date.now,capacidade=1000}={}){
 if(ambiente!=='teste'||!Array.isArray(instancias)||!instancias.length||typeof rpc!=='function'||typeof enviarDesafio!=='function'||typeof agora!=='function'||!Number.isSafeInteger(capacidade)||capacidade<1||capacidade>10000)throw Error('configuração de teste inválida');
 const cfg=new Map();for(const c of instancias){if(!exact(c,['instancia','shop','unit'])||![c.instancia,c.shop,c.unit].every(slug)||cfg.has(c.instancia))throw Error('instância inválida');cfg.set(c.instancia,Object.freeze({...c}));}
 const secret=randomBytes(32), slots=new Map(), TTL=300000, COOLDOWN=60000, BIND_TTL=86400000, MAX=5;
 const digest=(id,codigo)=>createHmac('sha256',secret).update(JSON.stringify([id,codigo])).digest();
 const key=(c,remetente)=>JSON.stringify([c.instancia,c.shop,c.unit,remetente]);
 const clock=()=>{const t=agora();if(!Number.isSafeInteger(t)||t<0||t>Number.MAX_SAFE_INTEGER-BIND_TTL)throw Error('relógio inválido');return t;};
 let ultimo=0;const time=()=>{const t=clock();if(t<ultimo)throw Error('relógio retrocedeu');ultimo=t;return t;};
 function limpar(t){for(const [k,s] of slots){if(s.pending?.expiraEm<=t)s.pending=null;if(s.binding?.expiraEm<=t)s.binding=null;if(!s.pending&&!s.binding&&s.next<=t)slots.delete(k);}}
 async function autenticar(c,t){const p=await rpc('barberium_get_customer_portal',{p_barbershop_slug:c.shop,p_access_token:t});const cliente=p?.customer;const remetente=tel(cliente?.phone_e164);return uuid(cliente?.id)&&remetente?{cliente:cliente.id,remetente}:null;}
 function args(a,extra=[]){return exact(a,['instancia','accessToken',...extra])&&cfg.has(a.instancia)&&token(a.accessToken);}
 async function iniciar(a){
  if(!args(a))return out('vinculo_recusado');const c=cfg.get(a.instancia), cred=a.accessToken;
  try{const ident=await autenticar(c,cred);if(!ident)return out('vinculo_recusado');const t=time();limpar(t);const k=key(c,ident.remetente);let s=slots.get(k);
   if(s&&(s.next>t||s.pending||s.binding&&s.binding.cliente!==ident.cliente))return out('vinculo_recusado');
   if(!s){if(slots.size>=capacidade)return out('vinculo_recusado');s={pending:null,binding:null,next:0};slots.set(k,s);}
   const id=randomUUID(), codigo=String(randomInt(0,100000000)).padStart(8,'0');
   const p={id,cliente:ident.cliente,tokenHash:hash(cred),codeHash:digest(id,codigo),expiraEm:t+TTL,tentativas:0,pronto:false};s.pending=p;s.next=t+COOLDOWN;
   try{await enviarDesafio(Object.freeze({...c,remetente:ident.remetente,codigo,expiraEm:p.expiraEm}));}catch{if(s.pending===p)s.pending=null;return out('vinculo_recusado');}
   const fim=time();if(slots.get(k)!==s||s.pending!==p||p.expiraEm<=fim){if(s.pending===p)s.pending=null;return out('vinculo_recusado');}p.pronto=true;
   return {codigo:'desafio_enviado',desafio:id,expiraEm:p.expiraEm};
  }catch{return out('vinculo_recusado');}
 }
 async function confirmar(a){
  if(!args(a,['desafio','codigo'])||!uuid(a.desafio)||typeof a.codigo!=='string'||!/^\d{8}$/.test(a.codigo))return out('vinculo_recusado');
  const c=cfg.get(a.instancia), cred=a.accessToken, id=a.desafio, codigo=a.codigo;
  try{const ident=await autenticar(c,cred);if(!ident)return out('vinculo_recusado');const t=time();limpar(t);const s=slots.get(key(c,ident.remetente)),p=s?.pending;
   if(!p||!p.pronto||p.id!==id||p.cliente!==ident.cliente||!timingSafeEqual(p.tokenHash,hash(cred)))return out('vinculo_recusado');
   // Não há await entre consumo, verificação e gravação: atômico somente neste processo.
   p.tentativas++;
   if(!timingSafeEqual(p.codeHash,digest(id,codigo))){if(p.tentativas>=MAX)s.pending=null;return out('vinculo_recusado');}
   s.pending=null;s.binding=Object.freeze({...c,remetente:ident.remetente,cliente:ident.cliente,accessToken:cred,expiraEm:t+BIND_TTL,versao:randomUUID()});return out('vinculo_confirmado');
  }catch{return out('vinculo_recusado');}
 }
 async function revogar(a){
  if(!args(a))return out('vinculo_recusado');const c=cfg.get(a.instancia),cred=a.accessToken;
  try{const ident=await autenticar(c,cred);if(!ident)return out('vinculo_recusado');const t=time();limpar(t);const s=slots.get(key(c,ident.remetente));if(s?.pending?.cliente===ident.cliente)s.pending=null;if(s?.binding?.cliente===ident.cliente)s.binding=null;return out('vinculo_revogado');}catch{return out('vinculo_recusado');}
 }
 async function buscarVinculo(a){
  if(!exact(a,['instancia','shop','unit','remetente']))return null;const c=cfg.get(a.instancia);if(!c||c.shop!==a.shop||c.unit!==a.unit||tel(a.remetente)!==a.remetente)return null;
  try{limpar(time());const b=slots.get(key(c,a.remetente))?.binding;return b?{...b}:null;}catch{return null;}
 }
 return Object.freeze({iniciar,confirmar,revogar,buscarVinculo});
}
