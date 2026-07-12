// tests/reduced-motion.spec.mjs — Slice E
//
// prefers-reduced-motion must produce a finished, fully-painted static
// field -- never an empty or half-drawn canvas -- with no animation loop
// running and no console errors.

import { test, expect } from '@playwright/test';

test('reduced motion renders a finished static field with no console errors', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();

  const consoleErrors = [];
  page.on('pageerror', (err) => consoleErrors.push(String(err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  await page.goto('/');
  // give the module script a moment to mount the field
  await page.waitForSelector('canvas.field-canvas', { timeout: 5000 });

  const canvas = page.locator('canvas.field-canvas');
  await expect(canvas).toHaveCount(1);

  const hasPaintedContent = await canvas.evaluate((el) => {
    const ctx = el.getContext('2d');
    const { width, height } = el;
    const data = ctx.getImageData(0, 0, width, height).data;
    // sample every ~97th pixel's alpha channel rather than every byte
    for (let i = 3; i < data.length; i += 4 * 97) {
      if (data[i] > 0) return true;
    }
    return false;
  });
  expect(hasPaintedContent).toBe(true);

  // the field must be static, not merely slow: two samples a beat apart
  // should be pixel-identical when reduced motion is honoured.
  const frame1 = await canvas.evaluate((el) => el.toDataURL());
  await page.waitForTimeout(500);
  const frame2 = await canvas.evaluate((el) => el.toDataURL());
  expect(frame2).toBe(frame1);

  expect(consoleErrors).toEqual([]);
  await context.close();
});
