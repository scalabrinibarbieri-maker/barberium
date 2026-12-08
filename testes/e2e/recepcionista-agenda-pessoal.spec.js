import { test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
test('recepcionista 10C5: projeção da agenda pessoal e proteção do transporte',()=>{
 execFileSync(process.execPath,['--test',fileURLToPath(new URL('../unit/recepcionista-10c5.test.mjs',import.meta.url))],{stdio:'inherit'});
});
