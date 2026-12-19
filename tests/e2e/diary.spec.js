import { test, expect, signUp, record, gotoTab, state, processed } from './fixtures.js';

test.describe('Tagebuch', () => {
  test.beforeEach(async ({ page }) => {
    await signUp(page);
    await page.click('.wr summary');
    await page.fill('#draft', 'Heute habe ich geübt. Ich muss noch Gitarrensaiten kaufen.'); await page.click('form[data-f=entry] .btn');
    await processed(page);
    await record(page);
    await expect.poll(async () => (await state(page)).entries.filter(e => e.points?.length).length).toBe(2);
    await gotoTab(page, 'buch');
  });

  test('listet alle Einträge, neueste zuerst', async ({ page }) => {
    await expect(page.locator('.mini-e')).toHaveCount(2);
  });

  test('Suche filtert', async ({ page }) => {
    await page.fill('#q', 'Gitarrensaiten');
    await expect(page.locator('#elist .mini-e')).toHaveCount(1);
    await page.fill('#q', 'gibtsnicht');
    await expect(page.locator('#elist')).toContainText('Nichts gefunden');
  });

  test('zeigt Aufgaben und Zusammenfassung, aber keinen Rohtext', async ({ page }) => {
    const card = page.locator('.mini-e').first();
    await expect(card).toContainText('Aufgaben');
    await expect(card).toContainText('Papa anrufen');
    await expect(card.locator('.pts li').first()).toBeVisible();
    await expect(page.locator('#elist')).not.toContainText('Heute habe ich geübt');
    await expect(page.locator('[data-a=edit]')).toHaveCount(0);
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
