// Transporte de teste somente para as duas RPCs públicas de consulta.
import { readFileSync } from 'node:fs';
const ORIGEM = 'https://neiountvnbhxmbenovmm.supabase.co';
const CAMPOS = Object.freeze({barberium_get_catalog:['p_barbershop_slug','p_unit_slug'],barberium_get_available_slots:['p_barbershop_slug','p_unit_slug','p_professional_id','p_service_id','p_addon_service_ids','p_date']});
const slug = x => typeof x==='string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(x);
const uuid = x => typeof x==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const data = x => typeof x==='string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && Number.isFinite(Date.parse(x+'T00:00:00Z')) && new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const fixtures = new Set(['barbearia-aurora/centro','scalabrini-barbieri/braganca-paulista']);
function config(){
 const linhas=readFileSync(new URL('../supabase/staging/projeto.env',import.meta.url),'utf8').split(/\r?\n/);
 const valor=k=>{const ls=linhas.filter(l=>l.startsWith(k+'='));if(ls.length!==1)throw Error('configuração staging inválida');return ls[0].slice(k.length+1);};
 const chave=valor('STAGING_CHAVE_PUBLICA');
 if(valor('STAGING_URL')!==ORIGEM||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(chave))throw Error('configuração staging inválida');
 return chave;
}
function parametros(nome,p){
 if(!Object.hasOwn(CAMPOS,nome)||!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).length!==CAMPOS[nome].length||!CAMPOS[nome].every(k=>Object.hasOwn(p,k)))return false;
 if(!slug(p.p_barbershop_slug)||!slug(p.p_unit_slug)||!fixtures.has(p.p_barbershop_slug+'/'+p.p_unit_slug))return false;
 return nome==='barberium_get_catalog'||(uuid(p.p_professional_id)&&uuid(p.p_service_id)&&Array.isArray(p.p_addon_service_ids)&&p.p_addon_service_ids.length<=20&&p.p_addon_service_ids.every(uuid)&&new Set(p.p_addon_service_ids).size===p.p_addon_service_ids.length&&data(p.p_date));
}
export function criarTransporteStaging({ambiente,fetchImpl=globalThis.fetch,timeoutMs=10000}={}){
 if(ambiente!=='teste'||typeof fetchImpl!=='function'||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>15000)throw Error('configuração staging inválida');
 const chave=config();
 return async function rpc(nome,p){
  if(typeof nome!=='string'||!parametros(nome,p))throw Error('RPC de teste recusada');
  const payload=JSON.stringify(p);
  try{
   const r=await fetchImpl(`${ORIGEM}/rest/v1/rpc/${nome}`,{method:'POST',headers:{apikey:chave,'Content-Type':'application/json',Accept:'application/json'},body:payload,redirect:'error',signal:AbortSignal.timeout(timeoutMs)});
   if(!r.ok)throw Error('HTTP');
   return await r.json();
  }catch{throw Error('consulta staging indisponível');}
 };
}

// Leitura pessoal isolada. Só o servidor de teste pode fornecer o token do vínculo.
// Não passar este transporte ao modelo nem ampliar a lista de RPCs públicas.
export function criarTransportePortalStaging({ambiente,fetchImpl=globalThis.fetch,timeoutMs=10000}={}){
 if(ambiente!=='teste'||typeof fetchImpl!=='function'||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>15000)throw Error('configuração staging inválida');
 const chave=config();
 return async function rpc(nome,p){
  if(nome!=='barberium_get_customer_portal'||!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).length!==2||!Object.hasOwn(p,'p_barbershop_slug')||!Object.hasOwn(p,'p_access_token')||!['barbearia-aurora','scalabrini-barbieri'].includes(p.p_barbershop_slug)||typeof p.p_access_token!=='string'||p.p_access_token.length<16||p.p_access_token.length>512||/\s/.test(p.p_access_token))throw Error('RPC pessoal de teste recusada');
  try{
   const r=await fetchImpl(`${ORIGEM}/rest/v1/rpc/barberium_get_customer_portal`,{method:'POST',headers:{apikey:chave,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(p),redirect:'error',signal:AbortSignal.timeout(timeoutMs)});
   if(!r.ok)throw Error('HTTP');return await r.json();
  }catch{throw Error('consulta pessoal staging indisponível');}
 };
}
