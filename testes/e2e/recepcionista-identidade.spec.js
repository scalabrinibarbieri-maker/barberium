import { test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
test('recepcionista 10C2: contrato de identidade e vínculo simulado', () => {
  execFileSync(process.execPath, ['--test', fileURLToPath(new URL('../unit/recepcionista-10c2.test.mjs', import.meta.url))], { stdio: 'inherit' });
});
