import { test, expect } from './fixtures.js';

test('App startet ohne Fehler und ohne seitliches Scrollen', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('body')).toBeVisible();
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(0);
});
