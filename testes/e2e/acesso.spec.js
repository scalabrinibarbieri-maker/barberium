// Etapa 7h (parte 4), no site de teste: o ADM gera, na ficha do cliente, o link de acesso ao
// site; o cliente abre o link num aparelho sem login e vê os horários dele; o mesmo link não
// abre de novo. Grava um link e um acesso de um cliente fictício (Cliente Teste 05).
import { test, expect } from '@playwright/test';

const SENHA = process.env.STAGING_SENHA_TESTE || '';
const siteAberto = (page) => page.waitForFunction(() => !document.documentElement.classList.contains('barberium-splash-pending'), null, { timeout: 15000 });

test('link de acesso: o ADM envia, o cliente abre uma vez e vê os horários', async ({ page, browser }) => {
  test.skip(SENHA.length < 12 && !process.env.CI, 'sem a senha de teste (segredo STAGING_SENHA_TESTE)');
  const erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  await page.goto('/equipe/');
  await expect(page.getByText('AMBIENTE DE TESTE')).toBeVisible();
  await page.fill('#email', 'adm.scalabrini@example.com');
  await page.fill('#password', SENHA);
  await page.click('#loginButton');
  await expect(page.locator('#roleLabel')).toHaveText(/Administrador|Proprietário/);
  await page.locator('#clientsNav').click();
  await page.fill('#clientSearch', 'Cliente Teste 05');
  const cartao = page.locator('[data-client-id]', { hasText: 'Cliente Teste 05' });
  await cartao.first().click();
  await page.locator('#clientAccessButton').click();
  await page.locator('#acessoClienteGerar').click();
  const texto = await page.locator('#acessoClienteTexto').inputValue();
  const link = /https?:\/\/\S+acesso=[A-Za-z0-9_-]{32}/.exec(texto)?.[0];
  expect(link, 'a mensagem traz o link de acesso').toBeTruthy();
  expect(texto).toContain('24 horas');
  await expect(page.locator('#acessoClienteResultado a')).toHaveAttribute('href', /^https:\/\/wa\.me\/5511900000005\?text=/);
  expect(erros).toEqual([]);

  // Outro aparelho, sem login: abre o link.
  const outro = await browser.newContext({ serviceWorkers: 'block', locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', viewport: { width: 390, height: 844 } });
  const cliente = await outro.newPage();
  const errosCliente = [];
  cliente.on('pageerror', (e) => errosCliente.push(e.message));
  await cliente.goto(link);
  await siteAberto(cliente);
  await expect(cliente.locator('#modalBox')).toContainText('Seus horários estão neste aparelho');
  await expect(cliente.locator('[data-view="appointments"]')).toHaveClass(/active/);
  expect(new URL(cliente.url()).searchParams.get('acesso'), 'o código sai do endereço').toBeNull();
  await cliente.locator('#modalBox [data-modal-close]').click();
  await cliente.evaluate(() => document.querySelector('[data-nav="profile"]').click());
  await expect(cliente.locator('#profileContent')).toContainText('Cliente Teste 05');
  expect(errosCliente).toEqual([]);
  await outro.close();

  // Terceiro aparelho: o mesmo link não abre de novo.
  const terceiro = await browser.newContext({ serviceWorkers: 'block', locale: 'pt-BR', viewport: { width: 390, height: 844 } });
  const denovo = await terceiro.newPage();
  await denovo.goto(link);
  await siteAberto(denovo);
  await expect(denovo.locator('#modalBox')).toContainText('já foi usado ou venceu');
  await terceiro.close();
});
