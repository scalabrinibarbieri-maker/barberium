// Etapa 7h (parte 3), no site de teste: movimento na escolha do profissional e "Meus planos" no
// perfil. Os remendos professional-motion-v12.35.js e membership.js não carregam mais; o app.js
// chama cliente/profissionais.js e cliente/planos.js. Só olha: não grava nada.
import { test, expect } from '@playwright/test';

const siteAberto = (page) => page.waitForFunction(() => !document.documentElement.classList.contains('barberium-splash-pending'), null, { timeout: 15000 });
const clicar = (page, seletor) => page.evaluate((s) => document.querySelector(s)?.click(), seletor);
const REMENDOS = /professional-motion-v12\.35\.js|\/membership\.js/;

test('escolha do profissional: os cartões entram, o tocado dá o pulo, e voltam a entrar ao voltar', async ({ page }) => {
  const erros = [];
  const antigos = [];
  page.on('pageerror', (e) => erros.push(e.message));
  page.on('request', (r) => { if (REMENDOS.test(r.url())) antigos.push(r.url()); });
  await page.goto('/');
  await siteAberto(page);
  await clicar(page, '[data-nav="booking"]');
  await page.locator('[data-service]').first().click();
  await clicar(page, '#serviceNext');
  const cartoes = page.locator('#bookingStage .pro-choice');
  await expect(cartoes.first()).toHaveClass(/v1235-enter/);
  expect(await cartoes.first().evaluate((c) => c.style.getPropertyValue('--delay'))).toBe('0ms');
  // O "pulo" dura 0,4 s: um vigia só do teste anota se a classe apareceu no cartão tocado.
  await page.evaluate(() => {
    window.__pulo = false;
    new MutationObserver(() => {
      if (document.querySelector('#bookingStage .pro-choice.selected.v1235-pop')) window.__pulo = true;
    }).observe(document.querySelector('#bookingStage'), { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  });
  await cartoes.last().click();
  await expect(cartoes.last()).toHaveClass(/selected/);
  await expect.poll(() => page.evaluate(() => window.__pulo)).toBe(true);
  await expect(cartoes.last()).not.toHaveClass(/v1235-pop/, { timeout: 2000 });
  // Tocar não faz a lista entrar de novo.
  await expect(cartoes.last()).not.toHaveClass(/v1235-enter/);
  // Ir ao dia e voltar: a lista entra de novo.
  await clicar(page, '#proNext');
  await expect(page.locator('[data-date]').first()).toBeVisible();
  await clicar(page, '#bookingBack');
  await expect(cartoes.first()).toHaveClass(/v1235-enter/);
  expect(antigos).toEqual([]);
  expect(erros).toEqual([]);
});

test('perfil sem login: "Meus planos" aparece uma vez, também ao voltar para o perfil', async ({ page }) => {
  const erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  await page.goto('/');
  await siteAberto(page);
  await clicar(page, '[data-nav="profile"]');
  const secao = page.locator('#bmMembershipSection');
  await expect(secao).toBeVisible();
  await expect(secao).toContainText('Meus planos');
  await expect(secao).toContainText('Seus planos aparecerão aqui.');
  await clicar(page, '[data-nav="home"]');
  await clicar(page, '[data-nav="profile"]');
  await expect(secao).toBeVisible();
  await page.waitForTimeout(800);
  await expect(secao).toHaveCount(1);
  expect(erros).toEqual([]);
});
