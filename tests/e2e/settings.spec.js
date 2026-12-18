import { test, expect, signUp, gotoTab, state } from './fixtures.js';

test.describe('Einstellungen', () => {
  test.beforeEach(async ({ page }) => { await signUp(page); await gotoTab(page, 'set'); });

  test('KI-Status ist klar sichtbar', async ({ page }) => {
    await expect(page.locator('#ai-status')).toContainText('Spracherkennung: bereit');
    await expect(page.locator('#ai-status')).toContainText('Sprachmodell: bereit');
    await expect(page.locator('section', { hasText: 'Lokale KI' }).first()).toContainText('eingeschaltet');
  });

  test('KI aus- und wieder einschalten', async ({ page }) => {
    await page.click('[data-a=aitoggle]');
    await expect(page.locator('.toast')).toContainText('ausgeschaltet');
    expect((await state(page)).set.ai).toBe(false);
    await page.click('[data-a=aitoggle]');
    expect((await state(page)).set.ai).toBe(true);
  });

  test('Modellwahl bleibt nach Neuladen erhalten', async ({ page }) => {
    await page.check('input[name=model][value=light]');
    await expect(page.locator('#st')).toBeAttached();
    await page.waitForTimeout(300);
    await page.reload();
    await gotoTab(page, 'set');
    await expect(page.locator('input[name=model][value=light]')).toBeChecked();
  });

  test('Eingaben gehen beim Neuzeichnen nicht verloren', async ({ page }) => {
    await page.fill('#pw-old', 'abc');
    await page.evaluate(() => window.__t.render());
    await expect(page.locator('#pw-old')).toHaveValue('abc');
  });
});
