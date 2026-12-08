// Primitiva interna de idempotência. NÃO autentica confirmação nem executa RPCs.
// O servidor futuro deverá validar a mensagem assinada e construir a impressão da operação.
import {randomUUID} from 'node:crypto';
const exact=(v,ks)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const slug=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9-]{0,79}$/.test(v);
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const campos=['instancia','shop','unit','remetente','cliente','versao','operacao','id','impressao'];
const valid=a=>exact(a,campos)&&[a.instancia,a.shop,a.unit].every(slug)&&typeof a.remetente==='string'&&/^\+[1-9]\d{7,14}$/.test(a.remetente)&&[a.cliente,a.versao,a.id].every(uuid)&&['agendar','cancelar','reagendar'].includes(a.operacao)&&typeof a.impressao==='string'&&/^[a-f0-9]{64}$/.test(a.impressao);
const out=codigo=>({codigo});
export function criarDiarioOperacoesTeste({ambiente,estado,agora=Date.now,capacidade=10000}={}){
 if(ambiente!=='teste'||typeof estado?.transacionar!=='function'||typeof agora!=='function'||!Number.isSafeInteger(capacidade)||capacidade<1||capacidade>10000)throw Error('configuração inválida');
 const chave=a=>JSON.stringify([a.instancia,a.id]);
 const mesmo=(a,r)=>campos.every(k=>a[k]===r[k]);
 const tx=fn=>estado.transacionar(v=>{const t=agora();if(!Number.isSafeInteger(t)||t<0||t<v.ultimo)throw Error('relógio inválido');v.ultimo=t;return fn(v,t);});
 function reservar(a){if(!valid(a))return out('operacao_recusada');try{return tx((v,t)=>{
  const b=v.slots[JSON.stringify([a.instancia,a.shop,a.unit,a.remetente])]?.binding;
  if(!b||b.expiraEm<=t||b.cliente!==a.cliente||b.versao!==a.versao)return out('operacao_recusada');
  const k=chave(a),r=v.operacoes[k];if(r)return out(mesmo(a,r)?(r.status==='reservada'?'pendente_conciliacao':r.status):'operacao_recusada');
  if(Object.keys(v.operacoes).length>=capacidade)return out('capacidade_indisponivel');
  const reserva=randomUUID();v.operacoes[k]={...a,reserva,status:'reservada'};return {codigo:'reservada',reserva};
 });}catch{return out('operacao_recusada');}}
 // Após uma tentativa externa, registrar apenas resultado comprovado ou indeterminado.
 // Uma reserva nunca é reaberta automaticamente, mesmo após reinício ou expiração do vínculo.
 function finalizar(a,reserva,status){if(!valid(a)||!uuid(reserva)||!['confirmada','recusada','indeterminada'].includes(status))return out('operacao_recusada');try{return tx(v=>{const r=v.operacoes[chave(a)];if(!r||!mesmo(a,r)||r.reserva!==reserva||r.status!=='reservada')return out('operacao_recusada');r.status=status;return out(status);});}catch{return out('operacao_recusada');}}
 return Object.freeze({reservar,finalizar});
}
