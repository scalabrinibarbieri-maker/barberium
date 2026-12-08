import { test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
test('recepcionista 10C6: persistência e diário local de teste',()=>{
 execFileSync(process.execPath,['--test',fileURLToPath(new URL('../unit/recepcionista-10c6.test.mjs',import.meta.url))],{stdio:'inherit'});
});
