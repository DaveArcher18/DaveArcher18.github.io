// tests/no-overflow.spec.mjs — Slice E
//
// Mobile v1 must have zero horizontal overflow at the small-mobile and
// mobile viewports called out in the acceptance QA matrix, on every page
// this slice adds (not only the vestibule).

import { test, expect } from '@playwright/test';

const NARROW_VIEWPORTS = [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
];

const PAGES = ['/', '/maths/', '/ai/', '/instruments/guilloche/'];

for (const viewport of NARROW_VIEWPORTS) {
  for (const path of PAGES) {
    test(`no horizontal overflow at ${viewport.width}x${viewport.height} on ${path}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto(path);

      const { scrollWidth, clientWidth } = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));

      expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    });
  }
}
