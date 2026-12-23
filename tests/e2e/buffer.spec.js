// Zwischenspeicher: Der erkannte Text wird verschlüsselt zwischengespeichert, bis alle Aufgaben
// (und die Zusammenfassung) fertig sind, und danach gelöscht. Stürzt die App dazwischen ab,
// macht sie beim nächsten Öffnen dort weiter, ohne neu aufzunehmen.
import { test, expect, signUp, record, state, processed, seed } from './fixtures.js';

const todos = page => page.locator('ul.todo').first().locator('li .t');
const rawHas = (page, needle) => page.evaluate(async n => {
  const db = await new Promise(r => { const q = indexedDB.open('bujo'); q.onsuccess = () => r(q.result); });
  const v = await new Promise(r => { const q = db.transaction('kv').objectStore('kv').get('state'); q.onsuccess = () => r(q.result); });
  return new TextDecoder().decode(v.ct).includes(n);
}, needle);

test.describe('Zwischenspeicher für den erkannten Text', () => {
  test('liegt während der Auswertung verschlüsselt vor und ist danach gelöscht', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('bujo.mockLlmDelay', '2500'));
    await signUp(page);
    await record(page);
    await expect(page.locator('.pipe')).toContainText('Überarbeitung läuft');
    expect((await state(page)).entries[0].tmp).toContain('viel los');
    expect(await rawHas(page, 'viel los')).toBe(false);
    await processed(page);
    await page.waitForTimeout(300);
    expect((await state(page)).entries[0].tmp).toBeUndefined();
  });

  test('Absturz während der Zusammenfassung: beim nächsten Öffnen geht es weiter', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('bujo.mockLlmDelay', '4000'));
    await signUp(page);
    await record(page);
    await expect(page.locator('.pipe')).toContainText('Überarbeitung läuft');
    await expect(todos(page)).toHaveCount(2);
    await page.waitForTimeout(300);
    await page.reload(); // simuliert den Absturz
    await expect(page.locator('.pipe')).toContainText('Wird fortgesetzt');
    await processed(page);
    await expect(todos(page)).toHaveCount(2);
    await page.waitForTimeout(300);
    const S = await state(page);
    expect(S.entries[0].tmp).toBeUndefined();
    expect(S.entries[0].points?.length).toBeGreaterThan(0);
  });

  test('Absturz vor den Aufgaben: Aufgaben entstehen beim nächsten Öffnen aus dem Zwischenspeicher', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('bujo.mockNoGpu', '1'));
    await signUp(page, { waitAI: false });
    await seed(page, "S.entries.push({ id: 'x1', date: '2026-12-20', ts: Date.now(), audio: false, tmp: 'Ich muss morgen um 10 Uhr den Elektriker anrufen.' })");
    await page.waitForTimeout(300);
    await page.reload();
    await expect(todos(page)).toHaveCount(1);
    await expect(todos(page).first()).toContainText('Elektriker anrufen');
    await page.waitForTimeout(300);
    expect((await state(page)).entries[0].tmp).toBeUndefined();
  });

  test('stürzt es immer wieder ab, wird ohne Zusammenfassung abgeschlossen', async ({ page }) => {
    await signUp(page);
    await seed(page, "S.entries.push({ id: 'x2', date: new Date().toLocaleDateString('sv'), ts: Date.now(), audio: false, ruled: true, resumeTries: 2, tmp: 'Ich muss Milch kaufen.' })");
    await page.waitForTimeout(300);
    await page.reload();
    await expect(page.locator('.mini-e .note.err')).toContainText('ohne Zusammenfassung');
    await page.waitForTimeout(300);
    expect((await state(page)).entries[0].tmp).toBeUndefined();
  });

  test('mit offenem Dialog bleibt der Zwischenspeicher, bis der Dialog geschlossen ist', async ({ page }) => {
    await signUp(page);
    await record(page, { dialog: true });
    await expect(page.locator('.msgs .assistant')).toHaveCount(1);
    await expect(page.locator('#stream')).toHaveCount(0);
    expect((await state(page)).entries[0].tmp).toBeTruthy();
    await page.click('[data-a=talk]');
    await expect(page.locator('.pipe li').last()).toContainText('Zwischenspeicher gelöscht');
    await page.waitForTimeout(300);
    expect((await state(page)).entries[0].tmp).toBeUndefined();
  });
});
