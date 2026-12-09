import {test} from '@playwright/test';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
test('recepcionista 10E1: conversa no terminal',()=>{
 execFileSync(process.execPath,['--test',fileURLToPath(new URL('../unit/recepcionista-10e1.test.mjs',import.meta.url))],{stdio:'inherit'});
});
