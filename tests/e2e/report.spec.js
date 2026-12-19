// Fehlerberichte: ein Tipp öffnet ein vorausgefülltes GitHub-Issue, damit Claude die Diagnose lesen und beheben kann.
import { test, expect, signUp, gotoTab, record } from './fixtures.js';

test.describe('Fehlerbericht an Claude', () => {
  test('Einstellungen: Bericht-Link enthält die Diagnose, aber keine Inhalte', async ({ page }) => {
    await signUp(page);
    await page.fill('#todo-n', 'GEHEIME-AUFGABE'); await page.press('#todo-n', 'Enter');
    await gotoTab(page, 'set');
    const href = await page.locator('#diagsend').getAttribute('href');
    const u = new URL(href);
    expect(u.origin + u.pathname).toBe('https://github.com/heldmanc/CH-journal-/issues/new');
    expect(u.searchParams.get('body')).toContain('Version: v');
    expect(u.searchParams.get('body')).toContain('WebGPU');
    expect(href).not.toContain('GEHEIME');
    await expect(page.locator('#diagsend')).toHaveAttribute('target', '_blank');
  });

  test('nach einem Fehler fragt die Startseite einmal nach einem Bericht', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('bujo.mockSttFail', '1'));
    await signUp(page);
    await record(page);
    await expect(page.locator('.mini-e .note.err')).toBeVisible();
    await page.reload();
    await expect(page.locator('#reportask')).toContainText('Fehlerbericht');
    await expect(page.locator('#reportask a')).toHaveAttribute('href', /issues\/new/);
    await page.click('#reportask [data-a=reportno]');
    await expect(page.locator('#reportask')).toHaveCount(0);
    await page.reload();
    await expect(page.locator('.hero2')).toBeVisible();
    await expect(page.locator('#reportask')).toHaveCount(0);
  });

  test('ohne Fehler keine Nachfrage', async ({ page }) => {
    await signUp(page);
    await page.reload();
    await expect(page.locator('.hero2')).toBeVisible();
    await expect(page.locator('#reportask')).toHaveCount(0);
  });
});
