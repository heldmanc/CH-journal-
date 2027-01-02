import { test, expect } from './fixtures.js';
test('Die App zeigt „Retreat“ als Titel und Überschrift', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Retreat');
  await expect(page.getByRole('heading', { name: 'Retreat', exact: true })).toBeVisible();
  await expect(page.locator('body')).not.toContainText('Bullet Journal');
});
