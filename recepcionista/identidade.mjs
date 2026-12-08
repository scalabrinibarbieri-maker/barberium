// 10C2: protótipo local. Assinatura de envelope interno, NÃO autenticação do WhatsApp.
import { createHmac, timingSafeEqual } from 'node:crypto';
const obj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const exact = (x,ks) => obj(x) && Object.keys(x).length===ks.length && ks.every(k=>Object.hasOwn(x,k));
const slug = x => typeof x==='string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(x);
const uuid = x => typeof x==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const phone = x => typeof x==='string' && /^\+?[1-9]\d{7,14}$/.test(x) ? x.replace(/^\+/,'') : null;
const token = x => typeof x==='string' && x.length>=16 && x.length<=512 && !/\s/.test(x);
const fields=['instancia','id','remetente','tipo','proprio','emitidoEm'];
const validEvent = e => exact(e,fields) && slug(e.instancia) && typeof e.id==='string' && /^[A-Za-z0-9_-]{1,150}$/.test(e.id) && typeof e.remetente==='string' && e.remetente.startsWith('+') && !!phone(e.remetente) && e.tipo==='individual' && e.proprio===false && Number.isSafeInteger(e.emitidoEm);
const payload = e => JSON.stringify(['barberium-identidade-v1',...fields.map(k=>e[k])]);
const mac = (key,e) => createHmac('sha256',key).update(payload(e)).digest();
const deny = codigo => ({codigo});
const fieldsBinding=['instancia','shop','unit','remetente','cliente','accessToken','expiraEm','versao'];
// buscarVinculo é exclusivamente um repositório confiável do servidor, não uma ação do modelo.
// A criação/consentimento, armazenamento criptografado e revogação durável do vínculo ainda não existem.
export function criarVerificadorIdentidade({ambiente,instancias,buscarVinculo,rpc,agora=Date.now,janelaMs=120000,limiteEventos=10000}={}){
  if(ambiente!=='teste'||!Array.isArray(instancias)||!instancias.length||typeof buscarVinculo!=='function'||typeof rpc!=='function'||typeof agora!=='function'||!Number.isSafeInteger(janelaMs)||janelaMs<1||janelaMs>300000||!Number.isSafeInteger(limiteEventos)||limiteEventos<1)throw Error('configuração de teste inválida');
  const mapa=new Map();
  for(const c of instancias){
    if(!exact(c,['instancia','shop','unit','chave'])||!slug(c.instancia)||!slug(c.shop)||!slug(c.unit)||!Buffer.isBuffer(c.chave)||c.chave.length<32||mapa.has(c.instancia))throw Error('instância inválida');
    if([...mapa.values()].some(v=>v.chave.equals(c.chave)))throw Error('chave repetida');
    mapa.set(c.instancia,{...c,chave:Buffer.from(c.chave)});
  }
  const vistos=new Map();
  const bindingOk=(v,ctx,e,t)=>exact(v,fieldsBinding)&&v.instancia===ctx.instancia&&v.shop===ctx.shop&&v.unit===ctx.unit&&v.remetente===e.remetente&&uuid(v.cliente)&&token(v.accessToken)&&Number.isSafeInteger(v.expiraEm)&&v.expiraEm>t&&typeof v.versao==='string'&&v.versao.length>0&&v.versao.length<=100;
  async function processar(envelope,assinatura,consultar){
    if(!validEvent(envelope)||typeof assinatura!=='string'||!/^[0-9a-f]{64}$/.test(assinatura))return deny('evento_recusado');
    const e=Object.freeze({...envelope}),ctx=mapa.get(e.instancia), t=agora();
    if(!ctx||!Number.isSafeInteger(t)||e.emitidoEm>t||t-e.emitidoEm>=janelaMs||!timingSafeEqual(mac(ctx.chave,e),Buffer.from(assinatura,'hex')))return deny('evento_recusado');
    const eventKey=JSON.stringify([e.instancia,e.id]);
    for(const [k,exp] of vistos)if(exp<=t)vistos.delete(k);
    if(vistos.has(eventKey))return deny('evento_duplicado');
    if(vistos.size>=limiteEventos)return deny('capacidade_indisponivel');
    vistos.set(eventKey,e.emitidoEm+janelaMs);
    const consulta=Object.freeze({instancia:ctx.instancia,shop:ctx.shop,unit:ctx.unit,remetente:e.remetente});
    try{
      const v=await buscarVinculo(consulta);
      if(!bindingOk(v,ctx,e,agora()))return deny('identidade_nao_verificada');
      const b={...v};
      // RPC existente, sem credencial administrativa. Nunca recebe parâmetros do modelo.
      const portal=await rpc('barberium_get_customer_portal',{p_barbershop_slug:ctx.shop,p_access_token:b.accessToken});
      if(!obj(portal)||!obj(portal.customer)||portal.customer.id!==b.cliente||phone(portal.customer.phone_e164)!==phone(e.remetente))return deny('identidade_nao_verificada');
      // Revalida o vínculo após I/O, inclusive troca de token ou revogação concorrente.
      const atual=await buscarVinculo(consulta), fim=agora();
      if(!Number.isSafeInteger(fim)||fim<t||fim-e.emitidoEm>=janelaMs||!bindingOk(atual,ctx,e,fim)||!fieldsBinding.every(k=>atual[k]===b[k]))return deny('identidade_nao_verificada');
      // Somente status; o portal, token, telefone e IDs não são enviados ao modelo.
      if(consultar)return projetarAgenda(portal,ctx.unit,fim);
      return deny('identidade_verificada');
    }catch{return deny('identidade_nao_verificada');}
  }
  return Object.freeze({verificar:(e,a)=>processar(e,a,false),consultarAgenda:(e,a)=>processar(e,a,true)});
}

// Projeção mínima para leitura: somente próximos horários confirmados da unidade.
// Nunca entrega IDs, cadastro, token, histórico ou dados financeiros ao modelo.
function projetarAgenda(portal,unit,agora){
  if(!Array.isArray(portal.appointments))return deny('agenda_indisponivel');
  const lista=[];
  const texto=x=>typeof x==='string'&&x.trim().length>0&&x.length<=200&&!/[\x00-\x1f\x7f]/.test(x);
  const instante=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(x)?Date.parse(x):NaN;
  for(const a of portal.appointments){
    if(!obj(a)||a.status!=='confirmed'||a.unit?.slug!==unit)continue;
    const inicio=instante(a.starts_at),fim=instante(a.ends_at);
    if(!Number.isFinite(inicio)||!Number.isFinite(fim)||fim<=inicio)return deny('agenda_indisponivel');
    if(inicio<agora)continue;
    if(!texto(a.service?.name)||!texto(a.professional?.name))return deny('agenda_indisponivel');
    lista.push({inicio:new Date(inicio).toISOString(),fim:new Date(fim).toISOString(),servico:a.service.name,profissional:a.professional.name});
  }
  lista.sort((a,b)=>a.inicio.localeCompare(b.inicio));
  return {codigo:'agenda_pessoal',horarios:lista.slice(0,10),mais:lista.length>10};
}
