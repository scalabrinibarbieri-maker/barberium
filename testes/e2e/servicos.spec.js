// Etapa 7h (parte 2), no site de teste: escolha do serviço no site do cliente. O remendo
// service-cta-v12.38.js não carrega mais; a barra "Seu atendimento · Continuar", o nome ao
// selecionar (do cadastro do serviço) e a duração na escolha do profissional vêm do app.js.
// Só olha: não grava nada.
import { test, expect } from '@playwright/test';

const siteAberto = (page) => page.waitForFunction(() => !document.documentElement.classList.contains('barberium-splash-pending'), null, { timeout: 15000 });
const cartao = (page, nome) => page.locator('#bookingStage .choice-service', { has: page.locator('h3', { hasText: new RegExp(`^${nome.replace(/[+]/g, '\\+')}$`) }) });

test('Scalabrini: barra Continuar, nome ao selecionar e duração como a unidade manda', async ({ page }) => {
  const erros = [];
  const antigos = [];
  page.on('pageerror', (e) => erros.push(e.message));
  page.on('request', (r) => { if (/service-cta-v12\.3\d\.js/.test(r.url())) antigos.push(r.url()); });
  const catalogo = page.waitForResponse((r) => r.url().includes('/rpc/barberium_get_catalog'));
  await page.goto('/');
  await siteAberto(page);
  const unidade = (await (await catalogo).json()).unit || {};
  const comDuracao = !['false', false].includes(unidade.settings?.client_show_professional_service_duration);
  await page.evaluate(() => document.querySelector('[data-nav="booking"]').click());
  await expect(page.locator('#stepCounter')).toHaveText('1/6');
  const barra = page.locator('.v1237-service-cta');
  await expect(barra).not.toHaveClass(/show/);

  // Toca em "Corte": o nome ao selecionar aparece por um instante e a barra mostra nome e total.
  await cartao(page, 'Corte').click();
  await expect(page.locator('.v1241-italian-name')).toHaveText('Taglio', { timeout: 1000 });
  await expect(barra).toHaveClass(/show/);
  await expect(barra.locator('[data-v1237-name]')).toHaveText('Corte');
  await expect(barra.locator('[data-v1237-total]')).toHaveText(await page.locator('.booking-total-mini strong').textContent());
  await expect(page.locator('.v1241-italian-name')).toHaveCount(0, { timeout: 3000 });

  // "Continuar →" da barra leva à escolha do profissional, e a barra sai.
  await barra.locator('.v1237-service-go').click();
  await expect(page.locator('#stepCounter')).toHaveText('2/6');
  await expect(barra).not.toHaveClass(/show/);
  const rotulos = await page.locator('.pro-choice .pro-choice-copy').allInnerTexts();
  expect(rotulos.length).toBeGreaterThan(0);
  for (const r of rotulos) expect(/\d+ min/.test(r), `duração no profissional: ${r}`).toBe(comDuracao);

  // Voltar mostra a barra de novo; ir para o início a esconde.
  await page.locator('#bookingBack').click();
  await expect(page.locator('#stepCounter')).toHaveText('1/6');
  await expect(barra).toHaveClass(/show/);
  await page.evaluate(() => document.querySelector('[data-nav="home"]').click());
  await expect(barra).not.toHaveClass(/show/);
  expect(antigos).toEqual([]);
  expect(erros).toEqual([]);
});

test('Aurora: sem nome ao selecionar cadastrado, nada aparece por cima do serviço', async ({ page }) => {
  const erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  await page.goto('/?barbearia=barbearia-aurora&unidade=centro');
  await siteAberto(page);
  await page.evaluate(() => document.querySelector('[data-nav="booking"]').click());
  await cartao(page, 'Corte Clássico').click();
  await expect(page.locator('.v1237-service-cta')).toHaveClass(/show/);
  await expect(page.locator('.v1237-service-cta [data-v1237-name]')).toHaveText('Corte Clássico');
  await page.waitForTimeout(400);
  await expect(page.locator('.v1241-italian-name')).toHaveCount(0);
  expect(erros).toEqual([]);
});
