import {test} from '@playwright/test';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
test('recepcionista 10D2: supervisor local sem rede',()=>{
 execFileSync(process.execPath,['--test',fileURLToPath(new URL('../unit/recepcionista-10d2.test.mjs',import.meta.url))],{stdio:'inherit'});
});
