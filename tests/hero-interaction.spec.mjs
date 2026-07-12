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

test('pointer moved up-and-toward AI raises --ai-strength and the panel texture opacity, while --maths-strength recedes', async ({
  page,
}) => {
  const stageBox = await page.locator('.field-stage').boundingBox();
  const aiBox = await page.locator('a.field-column--ai').boundingBox();

  await page.mouse.move(aiBox.x + aiBox.width * 0.9, nearTopY(stageBox), { steps: 8 });

  await expect.poll(() => readStrength(page, '--ai-strength'), { timeout: 3000 }).toBeGreaterThan(0.7);
  await expect.poll(() => readStrength(page, '--maths-strength'), { timeout: 3000 }).toBeLessThan(0.1);
  await expect
    .poll(() => readTextureOpacity(page, '.field-column__texture--panel'), { timeout: 3000 })
    .toBeGreaterThan(0.7);
});

test('pointer moved up-and-toward Mathematics raises --maths-strength and the chalk texture opacity, while --ai-strength recedes (mirror of AI)', async ({
  page,
}) => {
  const stageBox = await page.locator('.field-stage').boundingBox();
  const mathsBox = await page.locator('a.field-column--maths').boundingBox();

  await page.mouse.move(mathsBox.x + mathsBox.width * 0.1, nearTopY(stageBox), { steps: 8 });

  await expect.poll(() => readStrength(page, '--maths-strength'), { timeout: 3000 }).toBeGreaterThan(0.7);
  await expect.poll(() => readStrength(page, '--ai-strength'), { timeout: 3000 }).toBeLessThan(0.1);
  await expect
    .poll(() => readTextureOpacity(page, '.field-column__texture--chalk'), { timeout: 3000 })
    .toBeGreaterThan(0.7);
});

test('pointer at or below the vertical midline is a flat calm baseline regardless of x', async ({ page }) => {
  const stageBox = await page.locator('.field-stage').boundingBox();

  // First move somewhere clearly engaged (up-and-toward AI) so the system
  // is away from idle -- then prove that dropping below the midline snaps
  // it back to the flat baseline no matter which side x sits on.
  const aiBox = await page.locator('a.field-column--ai').boundingBox();
  await page.mouse.move(aiBox.x + aiBox.width * 0.9, nearTopY(stageBox), { steps: 8 });
  await expect.poll(() => readStrength(page, '--ai-strength'), { timeout: 3000 }).toBeGreaterThan(0.7);

  const belowY = stageBox.y + stageBox.height * 0.75;

  await page.mouse.move(stageBox.x + stageBox.width * 0.85, belowY, { steps: 8 });
  await expect
    .poll(() => readStrength(page, '--ai-strength'), { timeout: 3000 })
    .toBeLessThan(CALM_BASELINE + TOLERANCE);
  await expect
    .poll(() => readStrength(page, '--maths-strength'), { timeout: 3000 })
    .toBeLessThan(CALM_BASELINE + TOLERANCE);

  await page.mouse.move(stageBox.x + stageBox.width * 0.15, belowY, { steps: 8 });
  await expect
    .poll(() => readStrength(page, '--ai-strength'), { timeout: 3000 })
    .toBeGreaterThan(CALM_BASELINE - TOLERANCE);
  const aiLeft = await readStrength(page, '--ai-strength');
  const mathsLeft = await readStrength(page, '--maths-strength');
  expect(Math.abs(aiLeft - CALM_BASELINE)).toBeLessThan(TOLERANCE);
  expect(Math.abs(mathsLeft - CALM_BASELINE)).toBeLessThan(TOLERANCE);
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
