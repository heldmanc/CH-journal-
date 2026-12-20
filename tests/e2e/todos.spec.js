// Aufnahme beenden → Aufgaben stehen sofort in der Liste, mit Datum, auch ohne KI-Zusammenfassung.
import { test, expect, signUp, record, state, processed, gotoTab } from './fixtures.js';

const todos = page => page.locator('ul.todo').first().locator('li .t');

test.describe('Aufgaben direkt aus der Aufnahme', () => {
  test('ohne Sprachmodell (kein WebGPU): Aufgaben kommen trotzdem, mit Termin', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('bujo.mockNoGpu', '1'));
    await signUp(page, { waitAI: false });
    await record(page);
    await expect(todos(page)).toHaveCount(2);
    await expect(todos(page).first()).toContainText('Samstag um 15 Uhr Papa anrufen');
    await expect(todos(page).nth(1)).toContainText('Mit Philipp das QA2-Thema klären');
    await expect(page.locator('.todo .when').first()).toContainText('15:00 Uhr');
    await expect(page.locator('.toast')).toContainText('2 Aufgaben übernommen');
    await expect(page.locator('.ask')).toContainText('In den Kalender');
    await expect(page.locator('.mini-e .pts li')).toHaveCount(0);
    await expect(page.locator('.pipe')).toContainText('Überarbeitung braucht WebGPU');
  });

  test('mit Sprachmodell: keine doppelten Aufgaben, KI-Formulierung gewinnt', async ({ page }) => {
    await signUp(page);
    await record(page);
    await processed(page);
    await expect(todos(page)).toHaveCount(2);
    const S = await state(page);
    expect(S.todos.map(t => t.origin)).toEqual(['ai', 'ai']);
  });

  test('geschriebener Eintrag erzeugt sofort Aufgaben', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('bujo.mockNoGpu', '1'));
    await signUp(page, { waitAI: false });
    await page.click('.wr summary');
    await page.fill('#draft', 'Heute war schön. Ich muss noch Milch kaufen und morgen um 9 Uhr den Zahnarzt anrufen.');
    await page.click('form[data-f=entry] .btn');
    await expect(todos(page)).toHaveCount(2);
    await expect(todos(page).first()).toHaveText(/Milch kaufen/);
    await expect(page.locator('.todo .when')).toContainText('09:00 Uhr');
  });

  test('nichts zu tun: keine Aufgaben und keine Meldung', async ({ page }) => {
    await page.addInitScript(() => { localStorage.setItem('bujo.mockNoGpu', '1'); localStorage.setItem('bujo.mockText', 'Heute war ein schöner Tag am See.'); });
    await signUp(page, { waitAI: false });
    await record(page);
    await expect(page.locator('.pipe')).toContainText('Keine Aufgaben erkannt');
    await expect(todos(page)).toHaveCount(0);
    await expect(page.locator('.toast', { hasText: 'Aufgabe' })).toHaveCount(0);
  });

  test('erneutes Zusammenfassen holt gelöschte Aufgaben nicht zurück', async ({ page }) => {
    await signUp(page);
    await record(page, { dialog: true });
    await processed(page);
    await expect(page.locator('.talk')).toBeVisible();
    await page.click('[data-a=tdel] >> nth=0');
    await expect(todos(page)).toHaveCount(1);
    await page.click('.mini-e .more summary');
    await page.click('.mini-e [data-a=sum]');
    await expect(page.locator('.mini-e .busy')).toHaveCount(0);
    await page.waitForTimeout(500);
    await expect(todos(page)).toHaveCount(1);
  });

  test('Spracherkennung schlägt fehl: Fehler sichtbar, Aufnahme bleibt, Diagnose protokolliert', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('bujo.mockSttFail', '1'));
    await signUp(page);
    await record(page);
    await expect(page.locator('.mini-e .note.err')).toContainText('Text konnte nicht erkannt werden');
    await expect(page.locator('.mini-e [data-a=stt]')).toContainText('Nochmal versuchen');
    expect((await state(page)).entries[0].audio).toBe(true);
    await gotoTab(page, 'set');
    await expect(page.locator('#diag')).toContainText('Spracherkennung: Test');
  });

  test('Sprachmodell stürzt ab: Aufgaben sind trotzdem da, Fehler sichtbar', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('bujo.mockLlmFail', '1'));
    await signUp(page, { waitAI: false });
    await record(page);
    await processed(page);
    await expect(page.locator('.pipe')).toContainText('Überarbeitung fehlgeschlagen');
    await expect(todos(page)).toHaveCount(2);
  });
});
