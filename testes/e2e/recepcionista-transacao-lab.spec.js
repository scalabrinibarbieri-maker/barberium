import {test} from '@playwright/test';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
test('recepcionista 10C9B: contrato da ponte de transação local',()=>{
 execFileSync(process.execPath,['--test',fileURLToPath(new URL('../unit/recepcionista-10c9b.test.mjs',import.meta.url))],{stdio:'inherit'});
});
