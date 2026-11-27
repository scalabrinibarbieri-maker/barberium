// Etapa 8 (parte 1), no site de teste: um erro de JavaScript na página vira registro no banco,
// com código de 6 letras; aviso de propósito do banco (P0001) não vira registro; o dono do
// Barberium vê o erro no painel. Grava um registro de erro de teste no banco de teste.
import { test, expect } from '@playwright/test';

const SENHA = process.env.STAGING_SENHA_TESTE || '';
const siteAberto = (page) => page.waitForFunction(() => !document.documentElement.classList.contains('barberium-splash-pending'), null, { timeout: 15000 });

test('registro de erros: erro da página vai para o banco e aparece no painel do dono', async ({ page, browser }) => {
  const registros = [];
  page.on('request', (r) => { if (r.url().includes('/rpc/barberium_report_error')) registros.push(r.postDataJSON()); });
  await page.goto('/');
  await siteAberto(page);
  const marca = `Teste do registro de erros ${Date.now()}`;
  const resposta = page.waitForResponse((r) => r.url().includes('/rpc/barberium_report_error'));
  await page.evaluate((m) => setTimeout(() => { throw new Error(m); }, 0), marca);
  expect((await resposta).ok(), 'o banco aceita o registro').toBe(true);
  const r = registros.find((x) => x.p_mensagem.includes(marca.slice(0, 20)));
  expect(r, 'o registro foi enviado').toBeTruthy();
  expect(r.p_area).toBe('cliente');
  expect(r.p_tipo).toBe('js');
  expect(r.p_codigo).toMatch(/^[A-Z0-9]{6}$/);
  expect(r.p_mensagem, 'o número da marca sai da mensagem').toContain('[número]');
  expect(r.p_pagina).toBe('/');

  // Aviso de propósito do banco (P0001) não é registrado; erro 500 é.
  const versao = await page.getAttribute('meta[name="barberium-versao"]', 'content');
  const antes = registros.length;
  const codigos = await page.evaluate(async (v) => {
    const { anotarFalha } = await import(`/shared/erros.js?v=${v}`);
    const aviso = anotarFalha(Object.assign(new Error('SLOT_UNAVAILABLE'), { status: 400, data: { code: 'P0001' } }), { caminho: '/rest/v1/rpc/barberium_create_appointment' });
    const defeito = anotarFalha(Object.assign(new Error('Erro 500 de teste'), { status: 500 }), { caminho: '/rest/v1/rpc/barberium_teste_do_registro' });
    return { aviso: aviso.codigoRegistro || null, defeito: defeito.codigoRegistro || null };
  }, versao);
  expect(codigos.aviso).toBeNull();
  expect(codigos.defeito).toMatch(/^E-[A-Z0-9]{6}$/);
  await expect.poll(() => registros.length).toBe(antes + 1);
  expect(registros.at(-1)).toMatchObject({ p_tipo: 'chamada', p_chamada: 'barberium_teste_do_registro', p_status: 500 });

  // O dono do Barberium vê o erro no painel.
  test.skip(SENHA.length < 12 && !process.env.CI, 'sem a senha de teste (segredo STAGING_SENHA_TESTE)');
  const ctx = await browser.newContext({ serviceWorkers: 'block', locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  const painel = await ctx.newPage();
  await painel.goto('/painel/');
  await painel.fill('#painelEmail', 'dono.barberium@example.com');
  await painel.fill('#painelSenha', SENHA);
  await painel.click('#painelEntrar');
  await expect(painel.locator('#painelErros')).toContainText(`E-${r.p_codigo}`, { timeout: 20000 });
  await expect(painel.locator('#painelErros')).toContainText('Teste do registro de erros');
  await ctx.close();
});
