import { test, expect, signUp, record, state } from './fixtures.js';

test.describe('Rückfragen-Dialog', () => {
  test.beforeEach(async ({ page }) => { await signUp(page); });

  test('Doppeltipp beim Beenden öffnet Rückfragen', async ({ page }) => {
    await record(page, { dialog: true });
    await expect(page.locator('.talk')).toBeVisible();
    await expect(page.locator('.msgs .assistant').first()).toContainText('?');
  });

  test('Antwort schreiben, Antwort bekommen, Erkenntnisse festhalten', async ({ page }) => {
    await record(page, { dialog: true });
    await expect(page.locator('.msgs .assistant')).toHaveCount(1);
    await expect(page.locator('#stream')).toHaveCount(0);
    await page.fill('#talkin', 'Meistens wenn wir beide unter Zeitdruck sind.');
    await page.click('form[data-f=talk] button:not([type=button])');
    await expect(page.locator('.msgs .user')).toHaveCount(1);
    await expect(page.locator('.msgs .assistant')).toHaveCount(2);
    await page.click('.talk [data-a=ins]');
    await expect(page.locator('.mini-e .lbl', { hasText: 'Erkenntnisse' })).toBeVisible();
    const S = await state(page);
    expect(S.entries[0].insight).toBeTruthy();
    expect(S.entries[0].chat, 'Dialog wird nicht gespeichert').toBeUndefined();
    expect(JSON.stringify(S)).not.toContain('Zeitdruck');
  });

  test('Dialog über „Weiter darüber sprechen“ öffnen und schließen', async ({ page }) => {
    await record(page);
    await page.click('[data-a=talk]');
    await expect(page.locator('.talk')).toBeVisible();
    await expect(page.locator('#stream')).toHaveCount(0);
    await page.click('[data-a=talk]');
    await expect(page.locator('.talk')).toHaveCount(0);
  });
});
