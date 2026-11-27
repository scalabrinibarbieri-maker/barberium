// Etapa 8 (parte 2), no site de teste: uma mudança de permissão feita pelo ADM aparece no
// histórico de alterações do painel do dono do Barberium; o ADM não vê o histórico.
// Grava: troca uma permissão do barbeiro de teste e põe de volta (duas linhas no histórico).
import { test, expect } from '@playwright/test';

const SENHA = process.env.STAGING_SENHA_TESTE || '';

test('histórico de alterações: permissão trocada pelo ADM aparece no painel do dono', async ({ page, browser }) => {
  test.skip(SENHA.length < 12 && !process.env.CI, 'sem a senha de teste (segredo STAGING_SENHA_TESTE)');
  await page.goto('/equipe/');
  await page.fill('#email', 'adm.scalabrini@example.com');
  await page.fill('#password', SENHA);
  await page.click('#loginButton');
  await expect(page.locator('#roleLabel')).toHaveText(/Administrador|Proprietário/);
  const versao = await page.getAttribute('meta[name="barberium-versao"]', 'content');
  // Como a tela de Equipe faz: lê as permissões do barbeiro, troca uma e salva; depois volta.
  const r = await page.evaluate(async (v) => {
    const { criarCliente } = await import(`/shared/api.js?v=${v}`);
    const { rpc } = criarCliente();
    const p = (await rpc('barberium_staff_team')).find((x) => x.name === 'Vinicius Nunes');
    const antes = { ...p.permissions };
    await rpc('barberium_staff_set_permissions', { p_professional_id: p.professional_id, p_permissions: { ...antes, view_birthday: !antes.view_birthday } });
    await rpc('barberium_staff_set_permissions', { p_professional_id: p.professional_id, p_permissions: antes });
    let adm = null;
    try { await rpc('barberium_platform_audit_log', { p_dias: 1 }); } catch (e) { adm = e.message; }
    return { adm };
  }, versao);
  expect(r.adm, 'o ADM da barbearia não vê o histórico').toContain('dono do Barberium');

  const ctx = await browser.newContext({ serviceWorkers: 'block', locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  const painel = await ctx.newPage();
  const erros = [];
  painel.on('pageerror', (e) => erros.push(e.message));
  await painel.goto('/painel/');
  await painel.fill('#painelEmail', 'dono.barberium@example.com');
  await painel.fill('#painelSenha', SENHA);
  await painel.click('#painelEntrar');
  await expect(painel.locator('#painelHistorico .painel-card').first()).toBeVisible({ timeout: 20000 });
  await painel.selectOption('#historicoCategoria', 'permissoes');
  const cartao = painel.locator('#painelHistorico .painel-card', { hasText: 'adm.scalabrini@example.com alterou permissões do profissional' }).first();
  await expect(cartao).toBeVisible();
  await expect(cartao).toContainText('Permissão: view_birthday');
  expect(erros).toEqual([]);
  await ctx.close();
});
