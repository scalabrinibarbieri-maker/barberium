// 10C9B: ponte Node -> transação PostgreSQL. EXCLUSIVA do cluster descartável do CI.
// Não é um servidor, API, transporte remoto ou substituto de consentimento.
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
const URL='postgresql://postgres@127.0.0.1:55432/postgres';
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const exact=(x,ks)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const data=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
function acaoValida(a){
 if(a?.tipo==='cancelar')return exact(a,['tipo','agendamento'])&&uuid(a.agendamento);
 const campos=['tipo','profissional','servico','adicionais','data','hora'];
 return ['agendar','reagendar'].includes(a?.tipo)&&exact(a,a.tipo==='agendar'?campos:[...campos,'agendamento'])&&uuid(a.profissional)&&uuid(a.servico)&&Array.isArray(a.adicionais)&&a.adicionais.length<=20&&a.adicionais.every(uuid)&&new Set(a.adicionais).size===a.adicionais.length&&data(a.data)&&typeof a.hora==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(a.hora)&&(a.tipo==='agendar'||uuid(a.agendamento));
}
const out=codigo=>({codigo});
const sqlText=x=>`pg_catalog.convert_from(pg_catalog.decode('${Buffer.from(x,'utf8').toString('hex')}','hex'),'UTF8')`;
export function montarTransacaoLab(p,marca){
 if(typeof marca!=='string'||!/^\/tmp\/barberium-pg\.[A-Za-z0-9]+$/.test(marca)||!exact(p,['vinculo','confirmacao','token','acao'])||!uuid(p.vinculo)||!uuid(p.confirmacao)||typeof p.token!=='string'||!/^[a-f0-9]{64}$/.test(p.token)||!acaoValida(p.acao))throw Error('entrada de laboratório recusada');
 return `BEGIN;
DO $$ BEGIN
 IF current_setting('data_directory') IS DISTINCT FROM '${marca}' OR inet_server_addr() IS DISTINCT FROM '127.0.0.1'::inet OR inet_server_port() IS DISTINCT FROM 55432 OR current_user <> 'postgres' THEN RAISE EXCEPTION 'REC_LAB_APENAS_BANCO_LOCAL'; END IF;
 IF NOT EXISTS (SELECT 1 FROM staging_meta.ambiente WHERE chave='ambiente' AND valor='teste') THEN RAISE EXCEPTION 'REC_LAB_APENAS_FIXTURE'; END IF;
END $$;
SELECT rec_lab_10c9.rec_lab_executar('${p.vinculo}'::uuid,'${p.confirmacao}'::uuid,${sqlText(p.token)},${sqlText(JSON.stringify(p.acao))}::jsonb);
COMMIT;`;
}
// Mesmo uma falha comprovada pelo psql é tratada conservadoramente como indeterminada.
// A recuperação requer consulta do diário transacional; nunca repetir automaticamente.
export function interpretarResultadoLab(r){
 if(!r||r.error||r.status!==0||typeof r.stdout!=='string')return out('indeterminada');
 try{const v=JSON.parse(r.stdout.trim());if(exact(v,['codigo','agendamento'])&&v.codigo==='confirmada'&&uuid(v.agendamento))return {codigo:v.codigo,agendamento:v.agendamento};}catch{}
 return out('indeterminada');
}
export function executarTransacaoLab(p,{ambiente,url}={}){
 if(ambiente!=='teste'||url!==URL)return out('operacao_recusada');
 let sql;try{sql=montarTransacaoLab(p,readFileSync('/tmp/barberium-pg-datadir','utf8').trim());}catch{return out('operacao_recusada');}
 // Não herdar configuração de conexão PostgreSQL do ambiente. Token só em stdin,
 // nunca nos argumentos do processo, retorno ou mensagens de erro.
 const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('PG')));
 Object.assign(env,{PGCONNECT_TIMEOUT:'5',PGOPTIONS:'-c statement_timeout=25000 -c lock_timeout=20000 -c idle_in_transaction_session_timeout=30000',PGAPPNAME:'barberium_rec10c9b'});
 try{return interpretarResultadoLab(spawnSync(process.env.PSQL||'psql',[URL,'-X','-qAt','-v','ON_ERROR_STOP=1','-f','-'],{input:sql+'\n',encoding:'utf8',env,timeout:35000,maxBuffer:65536,stdio:['pipe','pipe','pipe']}));}catch{return out('indeterminada');}
}
