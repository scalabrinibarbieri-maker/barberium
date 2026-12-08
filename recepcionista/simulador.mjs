// 10B: somente memória, dados fictícios, sem rede ou credenciais.
import { randomUUID } from 'node:crypto';

const fixtures = [
  { instancia:'sim-a', tenant:'a', unidade:'centro', clientes:['ana','bia'], slots:[
    { id:'corte-10', servico:'Corte', profissional:'Léo', data:'2030-01-02', hora:'10:00', centavos:4000 },
    { id:'corte-11', servico:'Corte', profissional:'Léo', data:'2030-01-02', hora:'11:00', centavos:4000 }] },
  { instancia:'sim-b', tenant:'b', unidade:'centro', clientes:['ana'], slots:[
    { id:'corte-10', servico:'Corte', profissional:'Rui', data:'2030-01-02', hora:'10:00', centavos:6000 }] }
];
const campos = {
  catalogo:[], horarios:[], meus_agendamentos:[], agendar:['slot'], cancelar:['agendamento'],
  reagendar:['agendamento','slot'], confirmar:['proposta'], desistir:[], humano:[]
};
const idValido = v => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(v);
const resposta = (codigo, extra={}) => ({ codigo, ...extra });
const chave = (...partes) => JSON.stringify(partes);

export function criarSimulador({ agora=Date.now, validadeMs=120000 }={}) {
  if (!Number.isSafeInteger(validadeMs) || validadeMs < 1) throw new Error('validade inválida');
  const instancias = new Map(fixtures.map(f=>[f.instancia,structuredClone(f)]));
  const conversas=new Map(), eventos=new Set(), agenda=new Map();
  const disponivel=(f,slot,exceto)=>!Array.from(agenda.values()).some(a=>a.tenant===f.tenant && a.unidade===f.unidade && a.slot===slot && a.status==='ativo' && a.id!==exceto);
  const proprio=(f,cliente,id)=>{const a=agenda.get(id); return a && a.tenant===f.tenant && a.unidade===f.unidade && a.cliente===cliente && a.status==='ativo' ? a : null;};
  const localizar=(f,id)=>f.slots.find(s=>s.id===id);
  const resumo=(f,a)=>({...structuredClone(localizar(f,a.slot)),slot:a.slot,id:a.id,status:a.status});
  // O envelope é uma fixture do adaptador, não uma prova de identidade real.
  function receber(evento, acao) {
    if (!evento || !idValido(evento.id) || !idValido(evento.instancia) || !idValido(evento.remetente) || evento.tipo!=='individual' || evento.proprio!==false) return resposta('evento_recusado');
    const f=instancias.get(evento.instancia);
    if (!f || !f.clientes.includes(evento.remetente)) return resposta('identidade_nao_verificada');
    const cliente=evento.remetente;
    const eid=chave(f.instancia,evento.id);
    if(eventos.has(eid)) return resposta('duplicado');
    eventos.add(eid);
    const cid=chave(f.instancia,cliente);
    if(!conversas.has(cid)) conversas.set(cid,{humano:false,proposta:null});
    const c=conversas.get(cid);
    if(c.humano) return resposta('atendimento_humano');
    if(!acao || typeof acao!=='object' || Array.isArray(acao) || !Object.hasOwn(campos,acao.tipo) || Object.keys(acao).length!==campos[acao.tipo].length+1 || !campos[acao.tipo].every(k=>Object.hasOwn(acao,k)&&idValido(acao[k]))) return resposta('acao_recusada');
    const tipo=acao.tipo;
    if(tipo==='humano'){c.humano=true;c.proposta=null;return resposta('atendimento_humano');}
    if(tipo==='desistir'){c.proposta=null;return resposta('proposta_descartada');}
    if(tipo==='catalogo') return resposta('catalogo',{servicos:f.slots.filter((s,i,l)=>l.findIndex(x=>x.servico===s.servico&&x.centavos===s.centavos)===i).map(s=>({servico:s.servico,centavos:s.centavos}))});
    if(tipo==='horarios') return resposta('horarios',{slots:f.slots.filter(s=>disponivel(f,s.id)).map(s=>structuredClone(s))});
    if(tipo==='meus_agendamentos') return resposta('agendamentos',{agendamentos:[...agenda.values()].filter(a=>proprio(f,cliente,a.id)).map(a=>resumo(f,a))});
    if(tipo==='confirmar'){
      // A proposta do interpretador não substitui uma confirmação explícita do remetente.
      if(evento.texto!==`CONFIRMAR ${acao.proposta}`) return resposta('confirmacao_nao_explicita');
      const p=c.proposta;
      if(!p || p.id!==acao.proposta) return resposta('proposta_invalida');
      c.proposta=null;
      if(agora()>=p.expira) return resposta('proposta_expirada');
      const a=p.agendamento?proprio(f,cliente,p.agendamento):null;
      if(p.tipo!=='agendar'&&!a) return resposta('agendamento_indisponivel');
      if(p.tipo!=='cancelar'&&!disponivel(f,p.slot,a?.id)) return resposta('horario_indisponivel');
      if(p.tipo==='cancelar'){a.status='cancelado';return resposta('cancelado',{agendamento:resumo(f,a)});}
      if(p.tipo==='reagendar'){a.slot=p.slot;return resposta('reagendado',{agendamento:resumo(f,a)});}
      const novo={id:randomUUID(),tenant:f.tenant,unidade:f.unidade,cliente,slot:p.slot,status:'ativo'};
      agenda.set(novo.id,novo);return resposta('agendado',{agendamento:resumo(f,novo)});
    }
    // Nova intenção de mutação invalida qualquer proposta anterior, mesmo se inválida.
    c.proposta=null;
    const a=tipo==='agendar'?null:proprio(f,cliente,acao.agendamento);
    if(tipo!=='agendar'&&!a) return resposta('agendamento_indisponivel');
    const slot=tipo==='cancelar'?localizar(f,a.slot):localizar(f,acao.slot);
    if(!slot || (tipo!=='cancelar'&&!disponivel(f,slot.id,a?.id))) return resposta('horario_indisponivel');
    const p={id:randomUUID(),tipo,slot:slot.id,agendamento:a?.id,expira:agora()+validadeMs};
    c.proposta=p;
    return resposta('confirmacao_necessaria',{proposta:p.id,operacao:tipo,expira:p.expira,detalhes:structuredClone(slot),...(a?{anterior:resumo(f,a)}:{})});
  }
  return Object.freeze({receber});
}
