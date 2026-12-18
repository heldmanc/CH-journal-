import { test, expect, signUp, record, gotoTab, state } from './fixtures.js';

test.describe('Tagebuch', () => {
  test.beforeEach(async ({ page }) => {
    await signUp(page);
    await page.click('.wr summary');
    await page.fill('#draft', 'Heute habe ich Gitarre geübt.'); await page.click('form[data-f=entry] .btn');
    await expect(page.locator('.pts li').first()).toBeVisible();
    await record(page);
    await expect.poll(async () => (await state(page)).entries.filter(e => e.points?.length).length).toBe(2);
    await gotoTab(page, 'buch');
  });

  test('listet alle Einträge, neueste zuerst', async ({ page }) => {
    await expect(page.locator('.mini-e')).toHaveCount(2);
  });

  test('Suche filtert', async ({ page }) => {
    await page.fill('#q', 'Gitarre');
    await expect(page.locator('#elist .mini-e')).toHaveCount(1);
    await page.fill('#q', 'gibtsnicht');
    await expect(page.locator('#elist')).toContainText('Nichts gefunden');
  });

  test('Text bearbeiten', async ({ page }) => {
    const first = page.locator('.mini-e').last();
    await first.locator('.more summary').click();
    await first.locator('[data-a=edit]').click();
    await page.fill('#edtxt', 'Geänderter Text');
    await page.click('form[data-f=edit] .btn');
    await page.locator('.mini-e').last().locator('.acts summary', { hasText: 'Volltext' }).click();
    await expect(page.locator('.mini-e').last()).toContainText('Geänderter Text');
  });

  test('Eintrag löschen und rückgängig', async ({ page }) => {
    const first = page.locator('.mini-e').first();
    await first.locator('.more summary').click();
    await first.locator('[data-a=edel]').click();
    await expect(page.locator('.mini-e')).toHaveCount(1);
    await page.click('[data-a=undo]');
    await expect(page.locator('.mini-e')).toHaveCount(2);
  });
});
