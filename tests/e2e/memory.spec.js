// Handys haben wenig Arbeitsspeicher: Modelle nie gleichzeitig laden, Abstürze erkennen und sichtbar machen.
import { test, expect, signUp, record, state, processed, seed } from './fixtures.js';

const ai = page => page.evaluate(() => ({ stt: window.__t.ai.st.stt, llm: window.__t.ai.st.llm }));

test.describe('Speicherschonung & Absturzschutz', () => {
  test('während der Aufnahme wird keine KI geladen', async ({ page }) => {
    await signUp(page);
    await page.reload();
    await expect(page.locator('.hero2')).toBeVisible();
    await page.click('.mic');
    await expect(page.locator('#rect')).toContainText('Aufnahme läuft');
    await page.waitForTimeout(2500);
    expect(await ai(page)).toEqual({ stt: 'off', llm: 'off' });
    await page.click('.mic');
    await processed(page);
  });

  test('Spracherkennung wird vor dem Sprachmodell entladen', async ({ page }) => {
    await signUp(page);
    await page.reload();
    await record(page);
    await processed(page);
    expect((await ai(page)).stt).toBe('off');
  });

  test('Absturz während der Auswertung: Eintrag zeigt Fehler und „Nochmal versuchen“', async ({ page }) => {
    await signUp(page);
    await seed(page, "S.set.keepAudio = true");
    await page.evaluate(() => localStorage.setItem('bujo.mockSttFail', '1'));
    await record(page);
    await expect(page.locator('.mini-e .note.err')).toBeVisible();
    const id = (await state(page)).entries[0].id;
    await seed(page, "delete S.entries[0].err");
    await page.evaluate(id => { localStorage.removeItem('bujo.mockSttFail'); localStorage.setItem('bujo.procTry', id); }, id);
    await page.waitForTimeout(300);
    await page.reload();
    await expect(page.locator('.mini-e .note.err')).toContainText('unterbrochen');
    await page.click('.mini-e [data-a=stt]');
    await processed(page);
    await expect(page.locator('ul.todo').first().locator('li .t')).toHaveCount(2);
  });

  test('Absturz beim Laden der Spracherkennung: kleineres Modell', async ({ page }) => {
    await signUp(page);
    await page.evaluate(() => localStorage.setItem('bujo.sttTry', 'base'));
    await page.reload();
    await expect(page.locator('.toast')).toContainText('kleinere Spracherkennung');
    await page.waitForTimeout(300);
    expect((await state(page)).set.stt).toBe('tiny');
  });

  test('erfundener Text bei Stille wird verworfen', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('bujo.mockText', 'Untertitel im Auftrag des ZDF, 2020'));
    await signUp(page);
    await record(page);
    await expect(page.locator('.mini-e .note.err')).toContainText('Keine Sprache erkannt');
    await expect(page.locator('ul.todo').first().locator('li .t')).toHaveCount(0);
  });

  test('auf dem Handy ist das kleine Sprachmodell voreingestellt', async ({ page }, info) => {
    await signUp(page);
    expect((await state(page)).set.model).toBe(info.project.name === 'android' ? 'light' : 'std');
  });

  test('nicht ausgewertete Aufnahmen bekommen „Jetzt auswerten“', async ({ page }) => {
    await signUp(page);
    await seed(page, "S.set.keepAudio = true");
    await page.evaluate(() => localStorage.setItem('bujo.mockSttFail', '1'));
    await record(page);
    await expect(page.locator('.mini-e .note.err')).toBeVisible();
    await seed(page, "delete S.entries[0].err");
    await page.evaluate(() => localStorage.removeItem('bujo.mockSttFail'));
    await page.waitForTimeout(300);
    await page.reload();
    await expect(page.locator('.mini-e .note')).toContainText('noch nicht ausgewertet');
    await page.click('.mini-e [data-a=stt]');
    await processed(page);
    await expect(page.locator('ul.todo').first().locator('li .t')).toHaveCount(2);
  });

  test('zu große Spracherkennung wird auf dem Handy zurückgesetzt', async ({ page }, info) => {
    await signUp(page);
    await seed(page, "S.set.stt = 'small'; delete S.set.v3");
    await page.waitForTimeout(300);
    await page.reload();
    await expect(page.locator('.hero2')).toBeVisible();
    expect((await state(page)).set.stt).toBe(info.project.name === 'android' ? 'base' : 'small');
  });
});
