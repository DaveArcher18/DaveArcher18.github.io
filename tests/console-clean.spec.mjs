// tests/console-clean.spec.mjs — Slice E
//
// Browser console must stay clean across the ordinary lifecycle: initial
// load, a resize (which re-tiers/rebuilds the guilloché model), and a
// scroll to the bottom of the page -- across one desktop and one mobile
// viewport, per the acceptance QA matrix.

import { test, expect } from '@playwright/test';

const VIEWPORTS = [
  { name: 'desktop-1440x900', width: 1440, height: 900 },
  { name: 'mobile-390x844', width: 390, height: 844 },
];

for (const viewport of VIEWPORTS) {
  test(`console is clean through load, resize, and scroll (${viewport.name})`, async ({ page }) => {
    const consoleErrors = [];
    page.on('pageerror', (err) => consoleErrors.push(String(err)));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto('/');
    await page.waitForTimeout(300);

    // resize: narrower and shorter, exercising the debounce + re-tier path
    await page.setViewportSize({ width: Math.max(320, viewport.width - 60), height: viewport.height - 40 });
    await page.waitForTimeout(300);

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(300);

    expect(consoleErrors).toEqual([]);
  });
}
