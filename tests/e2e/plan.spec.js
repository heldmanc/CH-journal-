import { test, expect, signUp, gotoTab, state } from './fixtures.js';

test.describe('Planen', () => {
  test.beforeEach(async ({ page }) => { await signUp(page); await gotoTab(page, 'plan'); });

  test.describe('Ziele', () => {
    test('Wochenziel anlegen, abhaken, streichen, löschen', async ({ page }) => {
      await page.fill('#g-w', 'Wochenreview machen'); await page.press('#g-w', 'Enter');
      await expect(page.locator('.bl li')).toHaveCount(1);
      await page.click('[data-a=gtog]');
      await expect(page.locator('.sig').first()).toHaveText('×');
      await expect(page.locator('.score')).toContainText('1/1');
      await page.click('[data-a=gtog]');
      await page.click('[data-a=gdrop]');
      await expect(page.locator('.bl li.drop')).toHaveCount(1);
      await page.click('[data-a=gdel]');
      await expect(page.locator('.bl li .t')).toHaveCount(0);
    });

    test('Ziel in die nächste Woche verschieben', async ({ page }) => {
      await page.fill('#g-w', 'Steuer'); await page.press('#g-w', 'Enter');
      await page.click('[data-a=gmig]');
      await expect(page.locator('.bl li.mig')).toHaveCount(1);
      await page.click('[data-a=go][data-v="1"]');
      await expect(page.locator('.bl li .t')).toContainText('Steuer');
    });

    test('offene Ziele der Vorwoche übernehmen', async ({ page }) => {
      await page.click('[data-a=go][data-v="-1"]');
      await page.fill('#g-w', 'Altes Ziel'); await page.press('#g-w', 'Enter');
      await page.click('[data-a=go][data-v="0"]');
      await expect(page.locator('.note').first()).toContainText('offen');
      await page.click('[data-a=gmigall] >> nth=0');
      await expect(page.locator('.bl li .t')).toContainText('Altes Ziel');
    });

    test('Monats- und Jahresziele', async ({ page }) => {
      await page.click('[data-a=gs][data-v=m]');
      await page.fill('#g-m', 'Monatsziel'); await page.press('#g-m', 'Enter');
      await page.click('[data-a=gs][data-v=y]');
      await page.fill('#g-y', 'Jahresziel'); await page.press('#g-y', 'Enter');
      const S = await state(page);
      expect(S.goals.map(g => g.scope).sort()).toEqual(['m', 'y']);
    });

    test('Ziel als Kalendertermin', async ({ page }) => {
      await page.fill('#g-w', 'Ziel prüfen'); await page.press('#g-w', 'Enter');
      await page.click('[data-a=gcal]');
      const [dl] = await Promise.all([page.waitForEvent('download'), page.click('form[data-f=gcal] .btn')]);
      expect(dl.suggestedFilename()).toMatch(/\.ics$/);
    });
  });

  test.describe('Routinen', () => {
    test.beforeEach(async ({ page }) => { await page.click('[data-a=ps][data-v=tracker]'); });

    test('Routine per Vorschlag und eigene anlegen, heute abhaken', async ({ page }) => {
      await page.click('[data-a=rtq] >> nth=0');
      await page.fill('#rt-n', 'Gitarre üben'); await page.selectOption('#rt-t', '5'); await page.click('form[data-f=rt] .btn');
      await expect(page.locator('.grid tbody tr')).toHaveCount(2);
      await page.locator('.grid tbody tr').nth(1).locator('.chk:not([disabled])').last().click();
      await expect(page.locator('.grid tbody tr').nth(1)).toContainText('1 von 5');
    });

    test('Monats- und Jahresansicht', async ({ page }) => {
      await page.fill('#rt-n', 'Lesen'); await page.click('form[data-f=rt] .btn');
      await page.click('[data-a=ts][data-v=m]');
      await expect(page.locator('.grid.m tbody tr')).toHaveCount(1);
      await page.click('[data-a=ts][data-v=y]');
      await expect(page.locator('.yr')).toHaveCount(12);
      await page.click('.yr >> nth=0');
      await expect(page.locator('.grid.m')).toBeVisible();
    });

    test('Routine bearbeiten und löschen', async ({ page }) => {
      await page.fill('#rt-n', 'Lesen'); await page.click('form[data-f=rt] .btn');
      await page.click('[data-a=rted]');
      await page.fill('#rte-n', 'Lesen (20 Min)'); await page.click('form[data-f=rte] .btn');
      await expect(page.locator('.grid')).toContainText('Lesen (20 Min)');
      await page.click('[data-a=rted]'); await page.click('[data-a=rdel]');
      await expect(page.locator('.grid')).toHaveCount(0);
    });
  });

  test.describe('Challenges', () => {
    test('anlegen, Tag abhaken, löschen', async ({ page }) => {
      await page.click('[data-a=ps][data-v=chall]');
      await page.fill('#ch-n', '30 Tage meditieren'); await page.click('form[data-f=ch] .btn');
      await expect(page.locator('.ch')).toHaveCount(1);
      await expect(page.locator('.days button')).toHaveCount(30);
      await page.click('.days button.td');
      await expect(page.locator('.ch')).toContainText('1');
      await expect(page.locator('.days button.on')).toHaveCount(1);
      await page.click('[data-a=cdel]');
      await expect(page.locator('.ch')).toHaveCount(0);
    });
  });
});
