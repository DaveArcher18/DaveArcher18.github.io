import { expect, test } from '@playwright/test';

test('the vestibule mounts and exposes its three destinations without browser errors', async ({ page }) => {
  const browserErrors = [];
  page.on('pageerror', (error) => browserErrors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') browserErrors.push(message.text());
  });

  await page.goto('/');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText("Hi, I'm David.");
  await expect(page.locator('canvas.field-canvas')).toBeVisible();
  await expect(page.locator('a.field-column--maths')).toHaveAttribute('href', '/maths/');
  await expect(page.locator('a.field-disc')).toHaveAttribute('href', '/instruments/guilloche/');
  await expect(page.locator('a.field-column--ai')).toHaveAttribute('href', '/ai/');
  expect(browserErrors).toEqual([]);
});
