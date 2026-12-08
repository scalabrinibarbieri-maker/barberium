import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const sessao = (id, versao) => ({user:{id},access_token:`${id}-${versao}`,refresh_token:`r-${id}-${versao}`});
const json = (status, data) => new Response(JSON.stringify(data), {status});
function adiar() { let resolve; const promise = new Promise(r => {resolve=r}); return {promise,resolve}; }
const mem = new Map();
globalThis.window = {fetch:globalThis.fetch};
globalThis.localStorage = {getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v),removeItem:k=>mem.delete(k)};
const {criarCliente, salvarSessao, limparSessao, lerSessao} = await import('../../shared/api.js');
const A = sessao('a',1), A2 = sessao('a',2), B = sessao('b',1);
function erro401(){ return json(401,{message:'JWT expired'}); }

test('401 antigo não repete operação na conta nova', async()=>{
  salvarSessao(A); const iniciou=adiar(), resposta=adiar(); const chamadas=[];
  const api=criarCliente({transporte:async(u,i)=>{chamadas.push(i.headers.Authorization); iniciou.resolve(); await resposta.promise; return erro401();}});
  const p=assert.rejects(api.rpc('alterar'),{status:401}); await iniciou.promise;
  salvarSessao(B); resposta.resolve(); await p;
  assert.deepEqual(chamadas,['Bearer a-1']); assert.deepEqual(lerSessao(),B);
});
for(const modo of ['logout','troca']) test(`refresh atrasado não sobrescreve ${modo}`, async()=>{
  salvarSessao(A); const iniciou=adiar(), resposta=adiar(); let rpcs=0;
  const api=criarCliente({transporte:async(u)=>{if(u.includes('/auth/v1/token')){iniciou.resolve();await resposta.promise;return json(200,A2);} rpcs++;return erro401();}});
  const p=assert.rejects(api.rpc('alterar'),{status:401}); await iniciou.promise;
  if(modo==='logout')limparSessao();else salvarSessao(B);
  resposta.resolve();await p;
  assert.equal(rpcs,1); assert.deepEqual(lerSessao(),modo==='logout'?null:B);
});
test('renovação normal concorrente continua única',async()=>{
  salvarSessao(A);let refresh=0;
  const api=criarCliente({transporte:async(u,i)=>{
    if(u.includes('/auth/v1/token')){refresh++;await new Promise(r=>setTimeout(r,10));return json(200,A2);}
    return i.headers.Authorization==='Bearer a-2'?json(200,{ok:true}):erro401();
  }});
  const rs=await Promise.all(Array.from({length:5},()=>api.rpc('ler')));
  assert.equal(refresh,1);assert.ok(rs.every(r=>r.ok));assert.deepEqual(lerSessao(),A2);
});
test('outra aba renovou a mesma conta: usa o token novo',async()=>{
  salvarSessao(A);const iniciou=adiar(),resposta=adiar();let refresh=0;
  const api=criarCliente({transporte:async(u,i)=>{if(u.includes('/auth/v1/token')){refresh++;return json(200,A2);} if(i.headers.Authorization==='Bearer a-2')return json(200,{ok:true});iniciou.resolve();await resposta.promise;return erro401();}});
  const p=api.rpc('ler');await iniciou.promise;salvarSessao(A2);resposta.resolve();assert.deepEqual(await p,{ok:true});assert.equal(refresh,0);
});

const sw=readFileSync(new URL('../../sw.js',import.meta.url),'utf8');
function worker(){
  const handlers={}, gravados=[], apagados=[], rede=[];
  const cache={put:async(p)=>gravados.push(p.url)};
  const ctx={URL,Request,Response,fetch:async(p,i)=>{rede.push({url:p.url,cache:i?.cache});return {ok:true,type:'basic',headers:new Headers({'content-type':'text/html'}),clone(){return this;}};},
    caches:{open:async()=>cache,match:async()=>undefined,keys:async()=>['barberium-antigo','barberium-__VERSAO__','scalabrini-client-v12-48','scalabrini-client-v12-2','outro-app','scalabrini-client-v12-48-outro'],delete:async(n)=>apagados.push(n)},
    self:{location:{origin:'https://site.test'},registration:{scope:'https://site.test/'},clients:{claim:async()=>{}},addEventListener:(n,f)=>handlers[n]=f,skipWaiting(){}}};
  vm.runInNewContext(sw,ctx);return {handlers,gravados,apagados,rede};
}
for(const path of ['/?acesso=exemplo','/equipe/?convite=exemplo&tipo=recovery']) test(`link ${path.split('=')[0]} não entra no cache`,async()=>{
  const w=worker();let p;w.handlers.fetch({request:{url:'https://site.test'+path,method:'GET',mode:'navigate'},respondWith:v=>p=v});await p;await Promise.resolve();
  assert.equal(w.rede[0].cache,'no-store');assert.deepEqual(w.gravados,[]);
});
test('página normal continua sendo guardada',async()=>{
  const w=worker();let p;w.handlers.fetch({request:{url:'https://site.test/',method:'GET',mode:'navigate'},respondWith:v=>p=v});await p;await Promise.resolve();assert.deepEqual(w.gravados,['https://site.test/']);
});
test('ativação remove cache antigo do Barberium, não os de outros apps',async()=>{
  const w=worker();let p;w.handlers.activate({waitUntil:v=>p=v});await p;assert.deepEqual(w.apagados,['barberium-antigo','scalabrini-client-v12-48','scalabrini-client-v12-2']);
});
