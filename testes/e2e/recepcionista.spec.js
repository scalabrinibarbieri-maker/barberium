// Executa o núcleo isolado no CI existente, sem navegador, rede ou banco.
import { test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('recepcionista 10B: operações simuladas e limites de segurança', () => {
  execFileSync(process.execPath, ['--test', fileURLToPath(new URL('../unit/recepcionista-10b.test.mjs', import.meta.url))], { stdio: 'inherit' });
});
