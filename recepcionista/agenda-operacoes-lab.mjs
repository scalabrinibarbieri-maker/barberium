// 10C7: executor de laboratório. Não possui transporte de escrita HTTP.
// A confirmação assinada é emitida por um adaptador de teste confiável, nunca pelo modelo.
import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
const exact=(x,ks)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const slug=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9-]{0,79}$/.test(x);
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const tel=x=>typeof x==='string'&&/^\+?[1-9]\d{7,14}$/.test(x)?'+'+x.replace(/^\+/,''):null;
const token=x=>typeof x==='string'&&x.length>=16&&x.length<=512&&!/\s/.test(x);
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const time=x=>typeof x==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x);
const out=codigo=>({codigo});
const base=['tipo','profissional','servico','adicionais','data','hora'];
function acaoValida(a){
 if(a?.tipo==='cancelar')return exact(a,['tipo','agendamento'])&&uuid(a.agendamento);
 return ['agendar','reagendar'].includes(a?.tipo)&&exact(a,a.tipo==='agendar'?base:[...base,'agendamento'])&&uuid(a.profissional)&&uuid(a.servico)&&Array.isArray(a.adicionais)&&a.adicionais.length<=20&&a.adicionais.every(uuid)&&new Set(a.adicionais).size===a.adicionais.length&&date(a.data)&&time(a.hora)&&(a.tipo==='agendar'||uuid(a.agendamento));
}
const canon=a=>[a.tipo,a.agendamento??null,a.profissional??null,a.servico??null,a.adicionais??null,a.data??null,a.hora??null];
const campos=['instancia','id','remetente','emitidoEm','acao'];
const payload=e=>JSON.stringify(['barberium-confirmacao-lab-v1',e.instancia,e.id,e.remetente,e.emitidoEm,canon(e.acao)]);
const vincCampos=['instancia','shop','unit','remetente','cliente','accessToken','expiraEm','versao'];
export function criarExecutorAgendaLab({ambiente,instancias,buscarVinculo,consultarPortal,executarSimulado,diario,agora=Date.now}={}){
 if(ambiente!=='teste'||!Array.isArray(instancias)||!instancias.length||![buscarVinculo,consultarPortal,executarSimulado,diario?.reservar,diario?.finalizar,agora].every(f=>typeof f==='function'))throw Error('configuração de laboratório inválida');
 const mapa=new Map();for(const c of instancias){if(!exact(c,['instancia','shop','unit','chave'])||![c.instancia,c.shop,c.unit].every(slug)||!Buffer.isBuffer(c.chave)||c.chave.length<32||mapa.has(c.instancia)||[...mapa.values()].some(v=>v.chave.equals(c.chave)))throw Error('instância inválida');mapa.set(c.instancia,{...c,chave:Buffer.from(c.chave)});}
 const vigente=(e,t)=>Number.isSafeInteger(t)&&t>=e.emitidoEm&&t-e.emitidoEm<120000;
 const valido=(v,c,e,t)=>exact(v,vincCampos)&&v.instancia===c.instancia&&v.shop===c.shop&&v.unit===c.unit&&v.remetente===e.remetente&&uuid(v.cliente)&&uuid(v.versao)&&token(v.accessToken)&&Number.isSafeInteger(v.expiraEm)&&v.expiraEm>t;
 async function confirmar(e,assinatura){
  if(!exact(e,campos)||!uuid(e.id)||!slug(e.instancia)||typeof e.remetente!=='string'||tel(e.remetente)!==e.remetente||!Number.isSafeInteger(e.emitidoEm)||!acaoValida(e.acao)||typeof assinatura!=='string'||!/^[a-f0-9]{64}$/.test(assinatura))return out('operacao_recusada');
  e=structuredClone(e);const c=mapa.get(e.instancia),t=agora();
  if(!c||!vigente(e,t)||!timingSafeEqual(createHmac('sha256',c.chave).update(payload(e)).digest(),Buffer.from(assinatura,'hex')))return out('operacao_recusada');
  const lookup={instancia:c.instancia,shop:c.shop,unit:c.unit,remetente:e.remetente};
  let a,reserva;
  try{
   const v=await buscarVinculo(lookup);if(!valido(v,c,e,agora()))return out('operacao_recusada');const b={...v};
   const portal=await consultarPortal('barberium_get_customer_portal',{p_barbershop_slug:c.shop,p_access_token:b.accessToken});
   const cliente=portal?.customer;if(cliente?.id!==b.cliente||tel(cliente?.phone_e164)!==e.remetente||!Array.isArray(portal.appointments))return out('operacao_recusada');
   const op=e.acao;
   if(op.tipo!=='agendar'&&!portal.appointments.some(x=>x?.id===op.agendamento&&x.status==='confirmed'&&x.unit?.slug===c.unit&&Number.isFinite(Date.parse(x.starts_at))&&Date.parse(x.starts_at)>agora()))return out('operacao_recusada');
   if(op.tipo==='agendar'&&(typeof cliente.full_name!=='string'||cliente.full_name.trim().length<3||cliente.full_name.length>200))return out('operacao_recusada');
   const atual=await buscarVinculo(lookup),fim=agora();if(!vigente(e,fim)||!valido(atual,c,e,fim)||!vincCampos.every(k=>atual[k]===b[k]))return out('operacao_recusada');
   a={...lookup,cliente:b.cliente,versao:b.versao,operacao:op.tipo,id:e.id,impressao:createHash('sha256').update(JSON.stringify(canon(op))).digest('hex')};
   const r=diario.reservar(a);if(r.codigo!=='reservada')return out(r.codigo);reserva=r.reserva;
   const comum={p_barbershop_slug:c.shop};const horario={p_unit_slug:c.unit,p_professional_id:op.profissional,p_service_id:op.servico,p_addon_service_ids:op.adicionais,p_date:op.data,p_time:op.hora};
   let nome,p;
   if(op.tipo==='agendar'){nome='barberium_create_appointment';p={...comum,...horario,p_full_name:cliente.full_name,p_phone:cliente.phone_e164,p_birthday:null,p_existing_token:b.accessToken};}
   else if(op.tipo==='cancelar'){nome='barberium_cancel_appointment';p={...comum,p_access_token:b.accessToken,p_appointment_id:op.agendamento};}
   else{nome='barberium_reschedule_appointment';p={...comum,...horario,p_access_token:b.accessToken,p_appointment_id:op.agendamento};}
   // Somente simulador injetado pelo laboratório. Sem fetch e sem acesso real de escrita.
   let status='indeterminada';try{const resp=await executarSimulado(nome,p);if(op.tipo==='cancelar'){if(resp===true)status='confirmada';else if(resp===false)status='recusada';}else if(uuid(resp?.appointment_id)&&(op.tipo==='agendar'?resp.customer_id===b.cliente&&resp.profile_linked===true&&resp.access_token===b.accessToken:resp.appointment_id===op.agendamento))status='confirmada';}catch{/* nunca repetir automaticamente */}
   const resultado=diario.finalizar(a,reserva,status);return out(resultado.codigo===status?status:'pendente_conciliacao');
  }catch{return out(reserva?'pendente_conciliacao':'operacao_recusada');}
 }
 return Object.freeze({confirmar});
}
