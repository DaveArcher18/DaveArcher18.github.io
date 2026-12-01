// tests/no-js.spec.mjs — Slice E, updated for the cursor-reactive hero
// rework (disc + Mathematics + AI Engineering as three full-height hero
// siblings, replacing the old single field-entrance + below-fold .wings
// tiles).
//
// Essential identity, introduction, and orientation must work with
// JavaScript disabled: the static achromatic placeholder is the page's
// real no-JS content, not a degraded stand-in.

import { test, expect } from '@playwright/test';

test('essential content is present and correct with JavaScript disabled', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();

  await page.goto('/');

  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('h1')).toHaveText("Hi, I'm David.");
  await expect(page.locator('.lede')).toContainText(
    "I'm a mathematician and AI engineer in Cape Town."
  );

  await expect(page.locator('a.field-column--maths')).toHaveAttribute('href', '/maths/');
  await expect(page.locator('a.field-column--ai')).toHaveAttribute('href', '/ai/');

  await expect(page.locator('.contact-row a')).toHaveCount(3);

  // the deliberate static achromatic fallback is present; no canvas is
  // ever inserted without JavaScript to mount it.
  await expect(page.locator('.field-placeholder svg')).toHaveCount(1);
  await expect(page.locator('canvas.field-canvas')).toHaveCount(0);

  // the disc region itself has a real destination without JS
  await expect(page.locator('a.field-disc')).toHaveAttribute('href', '/instruments/guilloche/');

  // the mobile-only stacked list is present in markup too (CSS alone hides
  // it above 640px; no-JS rendering never disables CSS) -- Mathematics/AI
  // Engineering stay reachable there regardless of viewport or JS support.
  await expect(page.locator('.intro-links a', { hasText: 'Mathematics' })).toHaveAttribute('href', '/maths/');
  await expect(page.locator('.intro-links a', { hasText: 'AI Engineering' })).toHaveAttribute('href', '/ai/');

  await context.close();
});

test('maths and ai shells are fully static and need no JavaScript at all', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();

  await page.goto('/maths/');
  await expect(page.locator('h1')).toHaveText('Mathematics.');
  await expect(page.locator('.wing-page__links a')).toHaveAttribute('href', '/past.html');

  await page.goto('/ai/');
  await expect(page.locator('h1')).toHaveText('AI Engineering.');
  await expect(page.locator('.wing-page__links a')).toHaveAttribute('href', '/thoughts.html');

  await context.close();
});
