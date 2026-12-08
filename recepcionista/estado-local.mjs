// Estado durável exclusivo do laboratório. Não publicar nem guardar o banco/chave no Git.
import { DatabaseSync } from 'node:sqlite';
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import { openSync, closeSync, lstatSync, realpathSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
const inicial=()=>({ultimo:0,slots:{},operacoes:{}});
const aad=Buffer.from('barberium-recepcionista-estado-v1');
export function criarEstadoLocal({ambiente,diretorio,chave}={}){
 if(ambiente!=='teste'||typeof diretorio!=='string'||!isAbsolute(diretorio)||!Buffer.isBuffer(chave)||chave.length!==32)throw Error('configuração de estado inválida');
 const d=lstatSync(diretorio);
 if(!d.isDirectory()||d.isSymbolicLink()||(d.mode&0o077)!==0||realpathSync(diretorio)!==diretorio||d.uid!==process.getuid())throw Error('diretório deve ser privado');
 const arquivo=join(diretorio,'recepcionista.sqlite');let novo=false;
 try{const fd=openSync(arquivo,'wx',0o600);closeSync(fd);novo=true;}catch(e){if(e.code!=='EEXIST')throw e;}
 const f=lstatSync(arquivo);if(!f.isFile()||f.isSymbolicLink()||f.uid!==process.getuid()||(f.mode&0o077)!==0||f.nlink!==1)throw Error('arquivo deve ser privado');
 const enc=createHmac('sha256',chave).update('estado-aes-v1').digest(), segredo=createHmac('sha256',chave).update('desafio-hmac-v1').digest();
 function cifrar(v){const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',enc,iv);c.setAAD(aad);const body=Buffer.concat([c.update(JSON.stringify(v),'utf8'),c.final()]);return Buffer.concat([iv,c.getAuthTag(),body]);}
 function decifrar(b){b=Buffer.from(b);const c=createDecipheriv('aes-256-gcm',enc,b.subarray(0,12));c.setAAD(aad);c.setAuthTag(b.subarray(12,28));const v=JSON.parse(Buffer.concat([c.update(b.subarray(28)),c.final()]).toString('utf8'));if(!v||!Number.isSafeInteger(v.ultimo)||!v.slots||!v.operacoes)throw Error('estado inválido');return v;}
 const db=new DatabaseSync(arquivo);let fechado=false;
 try{db.exec('PRAGMA busy_timeout=5000; PRAGMA synchronous=FULL;');if(novo){db.exec('BEGIN IMMEDIATE');db.exec('CREATE TABLE estado (id INTEGER PRIMARY KEY CHECK(id=1), conteudo BLOB NOT NULL)');db.prepare('INSERT INTO estado VALUES (1,?)').run(cifrar(inicial()));db.exec('COMMIT');}const row=db.prepare('SELECT conteudo FROM estado WHERE id=1').get();if(!row)throw Error('estado ausente');decifrar(row.conteudo);}catch{db.close();throw Error('estado local indisponível ou chave inválida');}
 function transacionar(fn){if(fechado)throw Error('estado fechado');db.exec('BEGIN IMMEDIATE');try{const v=decifrar(db.prepare('SELECT conteudo FROM estado WHERE id=1').get().conteudo);const r=fn(v);if(r&&typeof r.then==='function')throw Error('transação assíncrona proibida');db.prepare('UPDATE estado SET conteudo=? WHERE id=1').run(cifrar(v));db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}
 return Object.freeze({transacionar,segredo:()=>Buffer.from(segredo),fechar:()=>{if(!fechado){db.close();fechado=true;}}});
}
