// tests/fold-geometry.spec.mjs — Slice E
//
// Locks the desktop/laptop fold composition described in the build spec:
// the field-stage occupies roughly 88-92% of the initial viewport, the h1
// is fully visible without scrolling, and the lede is visibly present but
// deliberately clipped (a natural scroll invitation, not a broken layout).
//
// These are structural/geometric assertions on real bounding boxes, not
// pixel screenshots — they stay stable across font hinting/antialiasing
// differences while still catching the class of regression that matters
// (spacing/scale changes that push content above or below the fold).

import { test, expect } from '@playwright/test';

const NAMED_DESKTOP_VIEWPORTS = [
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
];

for (const viewport of NAMED_DESKTOP_VIEWPORTS) {
  test(`fold geometry at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');

    // exactly one h1 on the page, per the accessibility spec
    await expect(page.locator('h1')).toHaveCount(1);

    const stageBox = await page.locator('.field-stage').boundingBox();
    const h1Box = await page.locator('h1').boundingBox();
    const ledeBox = await page.locator('.lede').boundingBox();

    expect(stageBox).not.toBeNull();
    expect(h1Box).not.toBeNull();
    expect(ledeBox).not.toBeNull();

    // field-stage occupies roughly the spec's locked 88-92% share of the
    // viewport (some slack either side for browser chrome/font metrics).
    const stageRatio = stageBox.height / viewport.height;
    expect(stageRatio).toBeGreaterThan(0.8);
    expect(stageRatio).toBeLessThan(0.95);

    // "Hi, I'm David." must be fully readable at the fold: entirely within
    // the initial viewport, no scrolling required.
    expect(h1Box.y).toBeGreaterThanOrEqual(0);
    expect(h1Box.y + h1Box.height).toBeLessThanOrEqual(viewport.height + 1);

    // The lede must be visibly present (starts within the viewport) but not
    // fully visible (its bottom extends past the fold) -- this is what
    // creates the natural, ungimmicked scroll invitation.
    expect(ledeBox.y).toBeLessThan(viewport.height);
    expect(ledeBox.y + ledeBox.height).toBeGreaterThan(viewport.height);
  });
}

test('mobile v1 uses the shorter field-stage clamp and still shows the full intro on scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  const stageBox = await page.locator('.field-stage').boundingBox();
  const stageRatio = stageBox.height / 844;
  // spec: a shorter clamp (~55-65svh) below the 641px desktop breakpoint
  expect(stageRatio).toBeGreaterThan(0.5);
  expect(stageRatio).toBeLessThan(0.7);

  // scrolling reveals the full introduction, including the wing entrances
  await page.locator('.wings').scrollIntoViewIfNeeded();
  await expect(page.locator('a.wing--maths')).toBeVisible();
  await expect(page.locator('a.wing--ai')).toBeVisible();
});

// 03-ACCEPTANCE-AND-QA.md section F explicitly calls out this short
// landscape viewport: "the introduction must remain reachable even if the
// ideal fold composition cannot be preserved." At 844x390 the >640px
// field-stage rule applies (88svh), leaving very little height before the
// fold — this test doesn't require the ideal composition, only that the
// h1 and both wing entrances are reachable by ordinary scrolling.
test('short landscape 844x390: introduction remains reachable via scroll', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/');

  await expect(page.locator('h1')).toHaveCount(1);

  const { scrollHeight, clientHeight } = await page.evaluate(() => ({
    scrollHeight: document.documentElement.scrollHeight,
    clientHeight: document.documentElement.clientHeight,
  }));
  // the page must actually be scrollable here -- otherwise "reachable via
  // scroll" would be vacuously true because everything is already visible
  expect(scrollHeight).toBeGreaterThan(clientHeight);

  await page.locator('h1').scrollIntoViewIfNeeded();
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.locator('h1')).toHaveText("Hi, I'm David.");

  await page.locator('.wings').scrollIntoViewIfNeeded();
  await expect(page.locator('a.wing--maths')).toBeVisible();
  await expect(page.locator('a.wing--ai')).toBeVisible();

  // no horizontal overflow introduced by the short, wide viewport either
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
});
