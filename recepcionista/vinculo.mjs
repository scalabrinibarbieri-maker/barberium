// Consentimento de teste. Estado em memória por padrão ou repositório transacional local 10C6.
// Somente o servidor chama estes métodos. Nunca expor token, código ou buscarVinculo ao modelo.
import { createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
const exact=(v,ks)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const slug=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9-]{0,79}$/.test(v);
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const token=v=>typeof v==='string'&&v.length>=16&&v.length<=512&&!/\s/.test(v);
const tel=v=>typeof v==='string'&&/^\+?[1-9]\d{7,14}$/.test(v)?'+'+v.replace(/^\+/,''):null;
const out=codigo=>({codigo});
const hash=v=>createHash('sha256').update(v).digest('hex');
const iguais=(a,b)=>timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'));
export function criarVinculosTeste({ambiente,instancias,rpc,enviarDesafio,agora=Date.now,capacidade=1000,estado}={}){
 if(ambiente!=='teste'||!Array.isArray(instancias)||!instancias.length||typeof rpc!=='function'||typeof enviarDesafio!=='function'||typeof agora!=='function'||!Number.isSafeInteger(capacidade)||capacidade<1||capacidade>10000)throw Error('configuração de teste inválida');
 const cfg=new Map();for(const c of instancias){if(!exact(c,['instancia','shop','unit'])||![c.instancia,c.shop,c.unit].every(slug)||cfg.has(c.instancia))throw Error('instância inválida');cfg.set(c.instancia,Object.freeze({...c}));}
 let memoria={ultimo:0,slots:{},operacoes:{}};
 const tx=estado?estado.transacionar:fn=>{const copia=structuredClone(memoria);const r=fn(copia);memoria=copia;return r;};
 const secret=estado?estado.segredo():randomBytes(32);if(typeof tx!=='function'||!Buffer.isBuffer(secret)||secret.length!==32)throw Error('estado inválido');
 const TTL=300000, COOLDOWN=60000, BIND_TTL=86400000, MAX=5;
 const digest=(id,codigo)=>createHmac('sha256',secret).update(JSON.stringify([id,codigo])).digest('hex');
 const key=(c,remetente)=>JSON.stringify([c.instancia,c.shop,c.unit,remetente]);
 function usar(fn){return tx(v=>{const t=agora();if(!Number.isSafeInteger(t)||t<0||t>Number.MAX_SAFE_INTEGER-BIND_TTL||t<v.ultimo)throw Error('relógio inválido');v.ultimo=t;for(const [k,s] of Object.entries(v.slots)){if(s.pending?.expiraEm<=t)s.pending=null;if(s.binding?.expiraEm<=t)s.binding=null;if(!s.pending&&!s.binding&&s.next<=t)delete v.slots[k];}return fn(v.slots,t);});}
 async function autenticar(c,t){const p=await rpc('barberium_get_customer_portal',{p_barbershop_slug:c.shop,p_access_token:t});const cliente=p?.customer;const remetente=tel(cliente?.phone_e164);return uuid(cliente?.id)&&remetente?{cliente:cliente.id,remetente}:null;}
 function args(a,extra=[]){return exact(a,['instancia','accessToken',...extra])&&cfg.has(a.instancia)&&token(a.accessToken);}
 async function iniciar(a){
  if(!args(a))return out('vinculo_recusado');const c=cfg.get(a.instancia),cred=a.accessToken;
  try{const ident=await autenticar(c,cred);if(!ident)return out('vinculo_recusado');const k=key(c,ident.remetente),id=randomUUID(),codigo=String(randomInt(0,100000000)).padStart(8,'0');
   const expiraEm=usar((slots,t)=>{let s=slots[k];if(s&&(s.next>t||s.pending||s.binding&&s.binding.cliente!==ident.cliente))return null;
    if(!s){if(Object.keys(slots).length>=capacidade)return null;s=slots[k]={pending:null,binding:null,next:0};}
    s.pending={id,cliente:ident.cliente,tokenHash:hash(cred),codeHash:digest(id,codigo),expiraEm:t+TTL,tentativas:0,pronto:false};s.next=t+COOLDOWN;return t+TTL;});
   if(expiraEm===null)return out('vinculo_recusado');
   try{await enviarDesafio(Object.freeze({...c,remetente:ident.remetente,codigo,expiraEm}));}catch{usar(slots=>{if(slots[k]?.pending?.id===id)slots[k].pending=null;});return out('vinculo_recusado');}
   return usar(slots=>{const p=slots[k]?.pending;if(!p||p.id!==id)return out('vinculo_recusado');p.pronto=true;return {codigo:'desafio_enviado',desafio:id,expiraEm};});
  }catch{return out('vinculo_recusado');}
 }
 async function confirmar(a){
  if(!args(a,['desafio','codigo'])||!uuid(a.desafio)||typeof a.codigo!=='string'||!/^\d{8}$/.test(a.codigo))return out('vinculo_recusado');
  const c=cfg.get(a.instancia),cred=a.accessToken,id=a.desafio,codigo=a.codigo;
  try{const ident=await autenticar(c,cred);if(!ident)return out('vinculo_recusado');return usar((slots,t)=>{const s=slots[key(c,ident.remetente)],p=s?.pending;
   if(!p||!p.pronto||p.id!==id||p.cliente!==ident.cliente||!iguais(p.tokenHash,hash(cred)))return out('vinculo_recusado');
   p.tentativas++;if(!iguais(p.codeHash,digest(id,codigo))){if(p.tentativas>=MAX)s.pending=null;return out('vinculo_recusado');}
   s.pending=null;s.binding={...c,remetente:ident.remetente,cliente:ident.cliente,accessToken:cred,expiraEm:t+BIND_TTL,versao:randomUUID()};return out('vinculo_confirmado');});
  }catch{return out('vinculo_recusado');}
 }
 async function revogar(a){
  if(!args(a))return out('vinculo_recusado');const c=cfg.get(a.instancia),cred=a.accessToken;
  try{const ident=await autenticar(c,cred);if(!ident)return out('vinculo_recusado');return usar(slots=>{const s=slots[key(c,ident.remetente)];if(s?.pending?.cliente===ident.cliente)s.pending=null;if(s?.binding?.cliente===ident.cliente)s.binding=null;return out('vinculo_revogado');});}catch{return out('vinculo_recusado');}
 }
 async function buscarVinculo(a){
  if(!exact(a,['instancia','shop','unit','remetente']))return null;const c=cfg.get(a.instancia);if(!c||c.shop!==a.shop||c.unit!==a.unit||tel(a.remetente)!==a.remetente)return null;
  try{return usar(slots=>{const b=slots[key(c,a.remetente)]?.binding;return b?{...b}:null;});}catch{return null;}
 }
 return Object.freeze({iniciar,confirmar,revogar,buscarVinculo});
}
