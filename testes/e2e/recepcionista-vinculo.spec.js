import { test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
test('recepcionista 10C4: consentimento e vínculo de teste',()=>{
 execFileSync(process.execPath,['--test',fileURLToPath(new URL('../unit/recepcionista-10c4.test.mjs',import.meta.url))],{stdio:'inherit'});
});
