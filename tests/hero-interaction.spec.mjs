// tests/hero-interaction.spec.mjs — pointer/keyboard-driven hero intensity,
// exercised end-to-end against the live DOM in a real browser.
//
// assets/js/hero-intensity.js's pure computeHeroIntensities() function is
// already covered exhaustively by tests/hero-intensity.test.mjs (node:test,
// no browser). This file instead checks the wiring in assets/js/landing.js
// actually reaches the page: that real page.mouse.move/focus interactions
// end up changing the --ai-strength/--maths-strength custom properties
// landing.js writes to :root (read via getComputedStyle), and that
// landing.css's opacity: var(--ai-strength|--maths-strength) rules make
// that change visible as a real computed style change on the texture
// elements themselves. No screenshot diffing anywhere here.

import { test, expect } from '@playwright/test';

const CALM_BASELINE = 0.18;
const TOLERANCE = 0.03;

async function readStrength(page, name) {
  return page.evaluate(
    (n) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(n)),
    name
  );
}

async function readTextureOpacity(page, selector) {
  return page.evaluate((sel) => parseFloat(getComputedStyle(document.querySelector(sel)).opacity), selector);
}

// The .quiet-header is position: fixed with a higher z-index than the hero
// (see landing.css) so it visually floats over the top of .field-stage and
// is hit-tested first there -- a mousemove within its band never reaches
// .field-stage at all, regardless of what computeHeroIntensities() would
// say about that y. "Well above the hero's midline" for these tests always
// means well above the midline *and* clear of the header, never inside it.
const HEADER_CLEARANCE_PX = 60;

function nearTopY(stageBox) {
  return stageBox.y + Math.max(stageBox.height * 0.05, HEADER_CLEARANCE_PX);
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.waitForSelector('canvas.field-canvas', { timeout: 5000 });
});

test('idle default: both wing textures sit at the calm baseline before any interaction', async ({ page }) => {
  const ai = await readStrength(page, '--ai-strength');
  const maths = await readStrength(page, '--maths-strength');
  expect(Math.abs(ai - CALM_BASELINE)).toBeLessThan(TOLERANCE);
  expect(Math.abs(maths - CALM_BASELINE)).toBeLessThan(TOLERANCE);

  // The custom property is only useful if landing.css's opacity: var(...)
  // rule is actually consuming it -- confirm the rendered opacity matches.
  const aiOpacity = await readTextureOpacity(page, '.field-column__texture--panel');
  const mathsOpacity = await readTextureOpacity(page, '.field-column__texture--chalk');
  expect(Math.abs(aiOpacity - CALM_BASELINE)).toBeLessThan(TOLERANCE);
  expect(Math.abs(mathsOpacity - CALM_BASELINE)).toBeLessThan(TOLERANCE);
});

test('pointer over the AI wing at LABEL height (mid-hero) raises --ai-strength and the panel texture opacity, while --maths-strength recedes', async ({
  page,
}) => {
  // Mid-height is exactly where the wing labels sit — this height used to
  // be a dead zone under the old midline model, which read as "nothing
  // happens" in live QA. It must cross-fade like anywhere else now.
  const aiBox = await page.locator('a.field-column--ai').boundingBox();

  await page.mouse.move(aiBox.x + aiBox.width * 0.9, aiBox.y + aiBox.height * 0.5, { steps: 8 });

  await expect.poll(() => readStrength(page, '--ai-strength'), { timeout: 3000 }).toBeGreaterThan(0.7);
  await expect.poll(() => readStrength(page, '--maths-strength'), { timeout: 3000 }).toBeLessThan(0.1);
  await expect
    .poll(() => readTextureOpacity(page, '.field-column__texture--panel'), { timeout: 3000 })
    .toBeGreaterThan(0.7);
});

test('pointer over the Mathematics wing at label height mirrors the AI case', async ({ page }) => {
  const mathsBox = await page.locator('a.field-column--maths').boundingBox();

  await page.mouse.move(mathsBox.x + mathsBox.width * 0.1, mathsBox.y + mathsBox.height * 0.5, { steps: 8 });

  await expect.poll(() => readStrength(page, '--maths-strength'), { timeout: 3000 }).toBeGreaterThan(0.7);
  await expect.poll(() => readStrength(page, '--ai-strength'), { timeout: 3000 }).toBeLessThan(0.1);
  await expect
    .poll(() => readTextureOpacity(page, '.field-column__texture--chalk'), { timeout: 3000 })
    .toBeGreaterThan(0.7);
});

test('horizontal cross-fade works at every height: the AI wing engages near the bottom of the hero too', async ({
  page,
}) => {
  const stageBox = await page.locator('.field-stage').boundingBox();
  const aiBox = await page.locator('a.field-column--ai').boundingBox();

  await page.mouse.move(aiBox.x + aiBox.width * 0.9, stageBox.y + stageBox.height * 0.9, { steps: 8 });

  await expect.poll(() => readStrength(page, '--ai-strength'), { timeout: 3000 }).toBeGreaterThan(0.7);
  await expect.poll(() => readStrength(page, '--maths-strength'), { timeout: 3000 }).toBeLessThan(0.1);
});

test('returning the pointer to the disc centre after engaging a wing settles back to the calm baseline', async ({
  page,
}) => {
  const stageBox = await page.locator('.field-stage').boundingBox();
  const aiBox = await page.locator('a.field-column--ai').boundingBox();
  const discBox = await page.locator('a.field-disc').boundingBox();

  // Engage AI first so the system is away from idle...
  await page.mouse.move(aiBox.x + aiBox.width * 0.9, nearTopY(stageBox), { steps: 8 });
  await expect.poll(() => readStrength(page, '--ai-strength'), { timeout: 3000 }).toBeGreaterThan(0.7);

  // ...then prove that parking over the disc centre redistributes the
  // energy back: both wings settle to their calm baseline.
  await page.mouse.move(discBox.x + discBox.width * 0.5, discBox.y + discBox.height * 0.55, { steps: 8 });
  await expect
    .poll(() => readStrength(page, '--ai-strength'), { timeout: 3000 })
    .toBeLessThan(CALM_BASELINE + TOLERANCE);
  const ai = await readStrength(page, '--ai-strength');
  const maths = await readStrength(page, '--maths-strength');
  expect(Math.abs(ai - CALM_BASELINE)).toBeLessThan(TOLERANCE);
  expect(Math.abs(maths - CALM_BASELINE)).toBeLessThan(TOLERANCE);
});

test('keyboard focus snap: focusing AI Engineering reaches the same end-state a pointer resting on that side would', async ({
  page,
}) => {
  await page.locator('a.field-column--ai').focus();
  await expect.poll(() => readStrength(page, '--ai-strength'), { timeout: 3000 }).toBeGreaterThan(0.9);
  await expect.poll(() => readStrength(page, '--maths-strength'), { timeout: 3000 }).toBeLessThan(0.1);
});

test('keyboard focus snap: focusing Mathematics mirrors the AI case', async ({ page }) => {
  await page.locator('a.field-column--maths').focus();
  await expect.poll(() => readStrength(page, '--maths-strength'), { timeout: 3000 }).toBeGreaterThan(0.9);
  await expect.poll(() => readStrength(page, '--ai-strength'), { timeout: 3000 }).toBeLessThan(0.1);
});

test('keyboard focus snap: focusing the disc after AI was engaged returns both wings to idle', async ({ page }) => {
  await page.locator('a.field-column--ai').focus();
  await expect.poll(() => readStrength(page, '--ai-strength'), { timeout: 3000 }).toBeGreaterThan(0.9);

  await page.locator('a.field-disc').focus();
  await expect
    .poll(() => readStrength(page, '--ai-strength'), { timeout: 3000 })
    .toBeLessThan(CALM_BASELINE + TOLERANCE);
  const ai = await readStrength(page, '--ai-strength');
  const maths = await readStrength(page, '--maths-strength');
  expect(Math.abs(ai - CALM_BASELINE)).toBeLessThan(TOLERANCE);
  expect(Math.abs(maths - CALM_BASELINE)).toBeLessThan(TOLERANCE);
});

test('mobile viewport (<=640px): the AI/Maths hero texture columns are not rendered, and the stacked list is present instead', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  await expect(page.locator('a.field-column--ai')).not.toBeVisible();
  await expect(page.locator('a.field-column--maths')).not.toBeVisible();
  await expect(page.locator('.field-column__texture--panel')).not.toBeVisible();
  await expect(page.locator('.field-column__texture--chalk')).not.toBeVisible();

  await expect(page.locator('.intro-links')).toBeVisible();
  await expect(page.locator('.intro-links a', { hasText: 'Mathematics' })).toBeVisible();
  await expect(page.locator('.intro-links a', { hasText: 'AI Engineering' })).toBeVisible();
});
