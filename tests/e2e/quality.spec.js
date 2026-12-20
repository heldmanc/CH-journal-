// Querschnitt: Stabilität, Datenschutz, Darstellung.
import { test, expect, signUp, record, gotoTab } from './fixtures.js';

test.describe('Stabilität', () => {
  test('lädt nie von selbst neu (mit Service Worker)', async ({ page }) => {
    await signUp(page);
    await page.reload();
    await expect(page.locator('.hero2')).toBeVisible();
    expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    let navs = 0; page.on('framenavigated', f => { if (f === page.mainFrame()) navs++; });
    await page.waitForTimeout(6000);
    expect(navs).toBe(0);
  });

  test('Absturzschutz: großes Modell → kleineres Modell', async ({ page }) => {
    await signUp(page);
    await page.evaluate(() => { window.__t.mut(() => { window.__t.S.set.model = 'std'; }); localStorage.setItem('bujo.llmTry', 'std'); });
    await page.waitForTimeout(300);
    await page.reload();
    await expect(page.locator('.toast')).toContainText('zu groß');
    expect(await page.evaluate(() => window.__t.S.set.model)).toBe('light');
  });

  test('Absturzschutz: auch das kleinste Modell zu groß → nur Aufgaben ohne Zusammenfassung', async ({ page }) => {
    await signUp(page);
    await page.evaluate(() => { window.__t.mut(() => { window.__t.S.set.model = 'light'; }); localStorage.setItem('bujo.llmTry', 'light'); });
    await page.waitForTimeout(300);
    await page.reload();
    await expect(page.locator('.toast')).toContainText('schafft das Sprachmodell nicht');
    expect(await page.evaluate(() => window.__t.S.set.autoSum)).toBe(false);
  });
});

test.describe('Datenschutz', () => {
  test('gespeicherte Daten sind verschlüsselt', async ({ page }) => {
    await signUp(page);
    await page.fill('#todo-n', 'GEHEIMER-TEXT-123'); await page.press('#todo-n', 'Enter');
    await page.waitForTimeout(600);
    const leak = await page.evaluate(async () => {
      const db = await new Promise(r => { const q = indexedDB.open('bujo'); q.onsuccess = () => r(q.result); });
      const all = await new Promise(r => { const q = db.transaction('kv').objectStore('kv').getAll(); q.onsuccess = () => r(q.result); });
      const dec = new TextDecoder();
      return all.some(v => v?.ct && dec.decode(v.ct).includes('GEHEIMER')) || JSON.stringify(localStorage).includes('GEHEIMER');
    });
    expect(leak).toBe(false);
  });

  test('keine Verbindungen zu fremden Servern', async ({ page }) => {
    const hosts = new Set();
    page.on('request', r => hosts.add(new URL(r.url()).host));
    await signUp(page);
    await record(page);
    await expect(page.locator('.pipe li', { hasText: 'Zwischenspeicher gelöscht' })).toBeVisible();
    for (const t of ['buch', 'plan', 'set']) await gotoTab(page, t);
    expect([...hosts].filter(h => h && !h.startsWith('localhost'))).toEqual([]);
  });

  test('Sicherheitsregel (CSP) erlaubt nur Modell-Downloads', async ({ page }) => {
    await page.goto('/');
    const csp = await page.locator('meta[http-equiv=Content-Security-Policy]').getAttribute('content');
    expect(csp).toContain("default-src 'self'");
    expect(csp).toMatch(/connect-src 'self' blob: data: https:\/\/huggingface\.co/);
    expect(csp).not.toMatch(/connect-src[^;]*\*(?!\.)/);
  });
});

test.describe('Darstellung', () => {
  for (const tab of ['heute', 'buch', 'plan', 'set']) {
    test(`kein seitliches Scrollen: ${tab}`, async ({ page }) => {
      await signUp(page);
      await page.fill('#todo-n', 'Eine sehr lange Aufgabe mit vielen Wörtern, die nicht über den Rand laufen darf'); await page.press('#todo-n', 'Enter');
      await gotoTab(page, tab);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over).toBeLessThanOrEqual(0);
    });
  }

  test('dunkles Design: Text hat Kontrast', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await signUp(page);
    const [bg, fg] = await page.evaluate(() => { const s = getComputedStyle(document.body); return [s.backgroundColor, s.color]; });
    expect(bg).not.toBe(fg);
    expect(bg).toMatch(/rgb\((1\d|2\d|[0-9]),/);
  });

  test('Bedienelemente sind groß genug zum Tippen', async ({ page }) => {
    await signUp(page);
    const small = await page.evaluate(() => [...document.querySelectorAll('.mic, .btn, nav.bottom button, .icon')]
      .filter(e => e.offsetParent).map(e => e.getBoundingClientRect()).filter(r => r.height < 40).length);
    expect(small).toBe(0);
  });
});
