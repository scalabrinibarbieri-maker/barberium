// Entrada exclusiva do teste Python: fixture em stdin, resultado mínimo em stdout.
import {readFileSync} from 'node:fs';
import {executarTransacaoLab} from '../../recepcionista/transacao-agenda-lab.mjs';
try{const p=JSON.parse(readFileSync(0,'utf8'));console.log(JSON.stringify(executarTransacaoLab(p,{ambiente:'teste',url:'postgresql://postgres@127.0.0.1:55432/postgres'})));}catch{console.log('{"codigo":"operacao_recusada"}');process.exitCode=1;}
