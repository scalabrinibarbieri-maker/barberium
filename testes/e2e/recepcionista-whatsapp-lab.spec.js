import {test} from '@playwright/test';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
test('recepcionista 10D1: contrato local do canal WhatsApp',()=>{
 execFileSync(process.execPath,['--test',fileURLToPath(new URL('../unit/recepcionista-10d1.test.mjs',import.meta.url))],{stdio:'inherit'});
});
