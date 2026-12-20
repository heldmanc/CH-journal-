// Spuren für die Fehlersuche (Issue #1): jeder Verarbeitungsschritt hinterlässt eine Spur,
// die einen Absturz überlebt. Schließen der App ist kein Absturz.
import { test, expect, signUp, record, state, processed, gotoTab, seed } from './fixtures.js';

test.describe('Spuren, Absturz oder geschlossen, Diktat als Ausweg', () => {
  test('Diagnose zeigt die Schritte der letzten Auswertung', async ({ page }) => {
    await signUp(page);
    await record(page);
    await processed(page);
    await gotoTab(page, 'set');
    const d = page.locator('#diag');
    await expect(d).toContainText('Letzte Schritte');
    await expect(d).toContainText('Spracherkennung: lädt');
    await expect(d).toContainText('Spracherkennung: Erkennung gestartet');
    await expect(d).toContainText('Sprachmodell: Anfrage gestartet');
  });

  test('Fehler-Objekte der KI werden lesbar protokolliert (Fixes #1)', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('bujo.mockLlmFailObj', '1'));
    await signUp(page);
    await record(page);
    await processed(page);
    await gotoTab(page, 'set');
    await expect(page.locator('#diag')).toContainText('GPU-Gerät verloren');
    await expect(page.locator('#diag')).not.toContainText('[object Object]');
  });

  test('App mitten in der Erkennung geschlossen: kein Absturz, kein kleineres Modell', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('bujo.mockSttDelay', '4000'));
    await signUp(page);
    await seed(page, "S.set.keepAudio = true");
    const before = (await state(page)).set.stt;
    await page.click('.mic');
    await expect(page.locator('#rect')).toContainText('Aufnahme läuft');
    await page.waitForTimeout(1500);
    await page.click('.mic');
    await expect(page.locator('.pipe')).toContainText('Transkription läuft');
    await page.reload(); // = App geschlossen (pagehide)
    await expect(page.locator('.mini-e .note')).toContainText('weil die App geschlossen wurde');
    expect((await state(page)).set.stt).toBe(before);
    await expect(page.locator('.toast', { hasText: 'kleinere' })).toHaveCount(0);
  });

  test('Ausweg: per Tastatur diktieren, wenn die Spracherkennung nicht klappt', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('bujo.mockSttFail', '1'));
    await signUp(page);
    await record(page);
    await expect(page.locator('.mini-e .note.err')).toBeVisible();
    await page.click('.mini-e [data-a=dict]');
    await page.fill('#dict-txt', 'Ich muss morgen um 9 Uhr den Elektriker anrufen.');
    await page.click('form[data-f=dict] .btn');
    await expect(page.locator('ul.todo').first().locator('li .t')).toContainText(['Elektriker anrufen']);
    await processed(page);
    await page.waitForTimeout(300);
    const S = await state(page);
    expect(S.entries[0].tmp).toBeUndefined();
    expect(S.entries[0].err).toBeUndefined();
  });
});
