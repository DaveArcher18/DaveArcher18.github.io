import { expect, test } from '@playwright/test';

test("the site exposes David's identity, guilloché artifact, and contact without browser errors", async ({ page }) => {
  const browserErrors = [];
  page.on('pageerror', (error) => browserErrors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') browserErrors.push(message.text());
  });

  await page.goto('/');

  await expect(page.getByRole('link', { name: 'David Bowman', exact: true })).toBeVisible();
  await expect(page.locator('canvas.field-canvas')).toBeVisible();
  await expect(page.getByRole('link', { name: /guilloché study/i })).toHaveAttribute(
    'href',
    '/instruments/guilloche/'
  );
  await expect(page.locator('a[href^="mailto:"]').first()).toBeVisible();
  expect(browserErrors).toEqual([]);
});
