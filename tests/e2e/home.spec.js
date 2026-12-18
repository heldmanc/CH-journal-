import { test, expect, signUp, record, state } from './fixtures.js';

test.describe('Startseite: Sprechen → Stichpunkte → Aufgaben', () => {
  test.beforeEach(async ({ page }) => { await signUp(page); });

  test('Aufnahme wird automatisch zusammengefasst', async ({ page }) => {
    await record(page);
    await expect(page.locator('.pts li')).toHaveCount(3);
    await expect(page.locator('.next li')).toHaveCount(2);
    await expect(page.locator('[data-a=play]')).toBeVisible();
    const S = await state(page);
    expect(S.entries).toHaveLength(1);
    expect(S.entries[0].text).toContain('Papa');
  });

  test('versehentlicher Doppeltipp beim Start beendet die Aufnahme nicht', async ({ page }) => {
    await page.click('.mic');
    await page.click('.mic').catch(() => {});
    await page.waitForTimeout(1800);
    await expect(page.locator('#rect')).toContainText('Aufnahme läuft');
    await page.click('.mic');
    await expect(page.locator('.pts li').first()).toBeVisible();
  });

  test('Vorhaben werden zu Aufgaben, mit erkanntem Termin', async ({ page }) => {
    await record(page);
    const todos = page.locator('ul.todo').first().locator('li .t');
    await expect(todos).toHaveCount(2);
    await expect(todos.first()).toContainText('Papa anrufen');
    await expect(page.locator('.todo .when').first()).toContainText('15:00 Uhr');
  });

  test('Kalenderfrage: Ja lädt eine Termindatei', async ({ page }) => {
    await record(page);
    await expect(page.locator('.ask')).toContainText('In den Kalender');
    await page.click('.ask [data-a=tcal2]');
    await page.fill('#tc2-n', 'Papa anrufen');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('form[data-f=tcal2] .btn')]);
    expect(dl.suggestedFilename()).toBe('Papa anrufen.ics');
    const ics = (await import('node:fs')).readFileSync(await dl.path(), 'utf8');
    expect(ics).toMatch(/SUMMARY:Papa anrufen/);
    expect(ics).toMatch(/DTSTART:\d{8}T150000/);
    expect(ics).toMatch(/TRIGGER:-PT15M/);
    await expect(page.locator('.ask')).toHaveCount(0);
    await expect(page.locator('.todo .when').first()).toContainText('im Kalender');
  });

  test('Kalenderfrage: Nein fragt nicht wieder', async ({ page }) => {
    await record(page);
    await expect(page.locator('.ask')).toBeVisible();
    await page.click('.ask [data-a=tcalno]');
    await expect(page.locator('.ask')).toHaveCount(0);
    await page.waitForTimeout(300);
    await page.reload();
    await expect(page.locator('.ask')).toHaveCount(0);
  });

  test('Vorschlag als Aufgabe übernehmen', async ({ page }) => {
    await record(page);
    await page.click('[data-a=n2t] >> nth=0');
    await expect(page.locator('ul.todo').first().locator('li .t')).toHaveCount(3);
  });

  test('Aufgaben verschieben, abhaken, streichen und rückgängig', async ({ page }) => {
    for (const t of ['Eins', 'Zwei', 'Drei']) { await page.fill('#todo-n', t); await page.press('#todo-n', 'Enter'); }
    const list = () => page.locator('ul.todo').first().locator('li .t').allInnerTexts();
    expect(await list()).toEqual(['Eins', 'Zwei', 'Drei']);
    await expect(page.locator('[data-a=tup]').first()).toBeDisabled();
    await page.click('[data-a=tdn] >> nth=0');
    expect(await list()).toEqual(['Zwei', 'Eins', 'Drei']);
    await page.click('[data-a=tup] >> nth=2');
    expect(await list()).toEqual(['Zwei', 'Drei', 'Eins']);
    await page.click('[data-a=tdone] >> nth=0');
    await expect(page.locator('.donebox summary')).toContainText('Erledigt (1)');
    await page.click('[data-a=tdel] >> nth=0');
    expect(await list()).toEqual(['Eins']);
    await page.click('[data-a=undo]');
    expect(await list()).toEqual(['Drei', 'Eins']);
  });

  test('Text schreiben statt sprechen wird zusammengefasst', async ({ page }) => {
    await page.click('.wr summary');
    await page.fill('#draft', 'Morgen um 9 Uhr Zahnarzt und dann einkaufen.');
    await page.click('form[data-f=entry] .btn');
    await expect(page.locator('.pts li').first()).toBeVisible();
    await expect(page.locator('#draft')).toHaveValue('');
  });

  test('Aufnahme anhören', async ({ page }) => {
    await record(page);
    await page.click('[data-a=play]');
    await expect(page.locator('[data-a=play]')).toContainText('Stopp');
  });
});
