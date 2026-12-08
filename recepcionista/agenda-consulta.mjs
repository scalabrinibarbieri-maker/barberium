// 10C1: contrato de consulta, sem rede embutida, credenciais ou mutações.
const slug = v => typeof v === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(v);
const uuid = v => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const dataValida = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v+'T00:00:00Z')) && new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const inteiro = v => Number.isSafeInteger(v) && v>=0;
const nome = v => typeof v==='string' && v.length>0 && v.length<=250;
const objeto = v => v!==null && typeof v==='object' && !Array.isArray(v);
const campos = (v,ks) => objeto(v) && Object.keys(v).length===ks.length && ks.every(k=>Object.hasOwn(v,k));
const erro = codigo => ({codigo});
const link = l => objeto(l)&&uuid(l.professional_id)&&inteiro(l.price_cents)&&inteiro(l.duration_min)&&l.duration_min>0;
const item = (s,id) => objeto(s)&&uuid(s[id])&&nome(s.name)&&Array.isArray(s.professional_links)&&s.professional_links.every(link);
function catalogoSeguro(raw,ctx){
  if(!objeto(raw)||raw.barbershop?.slug!==ctx.shop||raw.unit?.slug!==ctx.unit||!uuid(raw.barbershop.id)||!uuid(raw.unit.id)||typeof raw.unit.maintenance!=='boolean'||!nome(raw.barbershop.timezone)||!Array.isArray(raw.professionals)||!Array.isArray(raw.services)) throw Error('contrato');
  if(!raw.professionals.every(p=>objeto(p)&&uuid(p.id)&&nome(p.name))||!raw.services.every(s=>item(s,'id')&&Array.isArray(s.addons)&&s.addons.every(a=>item(a,'service_id'))))throw Error('contrato');
  const ids=new Set(raw.professionals.map(p=>p.id));
  const links=ls=>ls.filter(l=>ids.has(l.professional_id)).map(l=>({profissional:l.professional_id,centavos:l.price_cents,minutos:l.duration_min}));
  return {manutencao:raw.unit.maintenance,fuso:raw.barbershop.timezone,profissionais:raw.professionals.map(p=>({id:p.id,nome:p.name})),servicos:raw.services.map(s=>({id:s.id,nome:s.name,opcoes:links(s.professional_links),adicionais:s.addons.map(a=>({id:a.service_id,nome:a.name,opcoes:links(a.professional_links)}))}))};
}
export function criarGatewayConsulta({ambiente, rpc, instancias}={}){
  if(ambiente!=='teste'||typeof rpc!=='function'||!Array.isArray(instancias)||!instancias.every(c=>campos(c,['instancia','shop','unit'])&&slug(c.instancia)&&slug(c.shop)&&slug(c.unit)))throw Error('configuração de teste inválida');
  const mapa=new Map(instancias.map(c=>[c.instancia,Object.freeze({...c})]));
  if(mapa.size!==instancias.length)throw Error('instância duplicada');
  // O identificador recebido por consultar deve vir de um adaptador autenticado (ainda não implementado).
  async function consultar(instancia,acao){
    const ctx=mapa.get(instancia);
    if(!ctx)return erro('instancia_desconhecida');
    if(!objeto(acao)||!Object.hasOwn(acao,'tipo'))return erro('acao_recusada');
    const tipo=acao.tipo;
    if(tipo!=='catalogo'&&tipo!=='horarios')return erro('operacao_bloqueada');
    if(tipo==='catalogo'&&!campos(acao,['tipo']))return erro('acao_recusada');
    if(tipo==='horarios'&&(!campos(acao,['tipo','profissional','servico','adicionais','data'])||!uuid(acao.profissional)||!uuid(acao.servico)||!Array.isArray(acao.adicionais)||acao.adicionais.length>20||!acao.adicionais.every(uuid)||new Set(acao.adicionais).size!==acao.adicionais.length||!dataValida(acao.data)))return erro('acao_recusada');
    const a=structuredClone(acao), base={p_barbershop_slug:ctx.shop,p_unit_slug:ctx.unit};
    try{
      const cat=catalogoSeguro(await rpc('barberium_get_catalog',{...base}),ctx);
      if(cat.manutencao)return erro('manutencao');
      if(tipo==='catalogo')return {codigo:'catalogo',...cat};
      const s=cat.servicos.find(s=>s.id===a.servico), p=s?.opcoes.find(p=>p.profissional===a.profissional);
      if(!p||!a.adicionais.every(id=>s.adicionais.some(ad=>ad.id===id&&ad.opcoes.some(o=>o.profissional===a.profissional))))return erro('opcao_indisponivel');
      const horas=await rpc('barberium_get_available_slots',{...base,p_professional_id:a.profissional,p_service_id:a.servico,p_addon_service_ids:a.adicionais,p_date:a.data});
      if(!Array.isArray(horas)||!horas.every(h=>typeof h==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(h)))return erro('consulta_indisponivel');
      return {codigo:'horarios',data:a.data,fuso:cat.fuso,horarios:[...new Set(horas)]};
    }catch{return erro('consulta_indisponivel');}
  }
  return Object.freeze({consultar});
}
