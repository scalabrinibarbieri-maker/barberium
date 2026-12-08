import { test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
test('recepcionista 10C1: contrato restrito de consulta à agenda', () => {
  execFileSync(process.execPath, ['--test', fileURLToPath(new URL('../unit/recepcionista-10c1.test.mjs', import.meta.url))], { stdio: 'inherit' });
});
