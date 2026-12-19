import { test, expect, signUp, USER, PW, gotoTab } from './fixtures.js';

test.describe('Konto & Anmeldung', () => {
  test('Konto anlegen prüft Passwortlänge und Wiederholung', async ({ page }) => {
    await page.goto('/');
    await page.fill('#un', USER); await page.fill('#p1', 'kurz'); await page.fill('#p2', 'kurz');
    await page.click('form[data-f=create] .btn');
    await expect(page.locator('[role=alert]')).toContainText('Mindestens 8');
    await page.fill('#p1', 'geheim1234'); await page.fill('#p2', 'anders1234');
    await page.click('form[data-f=create] .btn');
    await expect(page.locator('[role=alert]')).toContainText('stimmen nicht');
  });

  test('Einrichtung erscheint genau einmal', async ({ page }) => {
    await signUp(page);
    await page.reload();
    await expect(page.locator('.hero2')).toBeVisible();
    await expect(page.locator('[data-a=setupgo]')).toHaveCount(0);
  });

  test('bleibt nach Neuladen angemeldet', async ({ page }) => {
    await signUp(page);
    await page.reload();
    await expect(page.locator('.hero2')).toBeVisible();
    await expect(page.locator('#pu')).toHaveCount(0);
  });

  test('Abmelden, falsches Passwort, Anmelden', async ({ page }) => {
    await signUp(page);
    await gotoTab(page, 'set');
    await page.click('button[data-a=lock]');
    await page.fill('#pu', 'falsch12345'); await page.click('form[data-f=unlock] .btn');
    await expect(page.locator('[role=alert]')).toContainText('stimmt nicht');
    await page.fill('#pu', PW); await page.click('form[data-f=unlock] .btn');
    await expect(page.locator('.hero2')).toBeVisible();
  });

  test('falscher Benutzername wird abgelehnt', async ({ page }) => {
    await signUp(page);
    let navs = 0; page.on('framenavigated', f => { if (f === page.mainFrame()) navs++; });
    await gotoTab(page, 'set'); await page.click('button[data-a=lock]');
    await page.locator('#pu').waitFor(); await page.waitForTimeout(400); // Passwort-Autofill des Browsers abwarten
    await page.fill('#un', 'jemand'); await page.fill('#pu', PW);
    await expect(page.locator('#un')).toHaveValue('jemand');
    await page.click('form[data-f=unlock] .btn');
    await expect(page.locator('[role=alert]')).toBeVisible();
    await expect(page.locator('.hero2')).toHaveCount(0);
    expect(navs, 'App darf nicht neu laden').toBe(0);
  });

  test('Eingaben im Anmeldefenster überstehen ein Neuzeichnen (Regression)', async ({ page }) => {
    await signUp(page);
    await gotoTab(page, 'set'); await page.click('button[data-a=lock]');
    await page.locator('#pu').waitFor(); await page.waitForTimeout(400); // Passwort-Autofill des Browsers abwarten
    await page.fill('#un', 'jemand'); await page.fill('#pu', 'abc');
    await page.evaluate(() => window.__t.render());
    await expect(page.locator('#un')).toHaveValue('jemand');
    await expect(page.locator('#pu')).toHaveValue('abc');
  });

  test('Passwort ändern', async ({ page }) => {
    await signUp(page);
    await gotoTab(page, 'set');
    await page.fill('#pw-old', PW); await page.fill('#pw-new', 'neuesgeheim99');
    await page.click('form[data-f=pw] .btn');
    await expect(page.locator('.toast')).toContainText('Passwort geändert');
    await page.click('button[data-a=lock]');
    await page.fill('#pu', 'neuesgeheim99'); await page.click('form[data-f=unlock] .btn');
    await expect(page.locator('.hero2')).toBeVisible();
  });

  test('Backup exportieren und auf neuem Gerät einspielen', async ({ page, browser }) => {
    await signUp(page);
    await page.fill('#todo-n', 'Backup-Test-Aufgabe'); await page.press('#todo-n', 'Enter');
    await gotoTab(page, 'set');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-a=bak][data-v="0"]')]);
    const file = await dl.path();
    const raw = (await import('node:fs')).readFileSync(file, 'utf8');
    expect(raw).not.toContain('Backup-Test-Aufgabe');
    const ctx = await browser.newContext(); const p2 = await ctx.newPage();
    await p2.addInitScript(() => localStorage.setItem('bujo.mockAI', '1'));
    await p2.goto('/');
    await p2.setInputFiles('#impfile', file);
    await p2.fill('#pi', PW); await p2.click('form[data-f=import] .btn');
    await expect(p2.locator('.todo')).toContainText('Backup-Test-Aufgabe');
    await ctx.close();
  });

  test('Alles löschen braucht zwei Tipps', async ({ page }) => {
    await signUp(page);
    await gotoTab(page, 'set');
    await page.click('[data-a=wipe]');
    await expect(page.locator('[data-a=wipe]')).toContainText('Wirklich');
    await page.click('[data-a=wipe]');
    await expect(page.locator('form[data-f=create]')).toBeVisible();
  });
});
