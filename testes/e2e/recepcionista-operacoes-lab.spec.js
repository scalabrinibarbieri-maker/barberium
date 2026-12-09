import {test} from '@playwright/test';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
test('recepcionista 10C7: executor simulado e diário persistente',()=>{
 execFileSync(process.execPath,['--test',fileURLToPath(new URL('../unit/recepcionista-10c7.test.mjs',import.meta.url))],{stdio:'inherit'});
});
