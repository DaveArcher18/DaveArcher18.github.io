// tests/link-semantics.spec.mjs — Slice E, updated for the cursor-reactive
// hero rework (disc + Mathematics + AI Engineering as three full-height
// hero siblings, replacing the old single field-entrance + below-fold
// .wings tiles).
//
// Every interactive element must be a real link/button with a genuine
// destination and a text alternative -- never href="#" or a canvas click
// target with no accessible name. Covers the hero's three real regions
// (disc, Mathematics, AI Engineering), the instrument shell's return link,
// the maths/ai shells, and the contact row.

import { test, expect } from '@playwright/test';

test('no dead controls anywhere on the vestibule', async ({ page }) => {
  await page.goto('/');
  const hrefs = await page.locator('a[href]').evaluateAll((els) => els.map((el) => el.getAttribute('href')));
  expect(hrefs.length).toBeGreaterThan(0);
  for (const href of hrefs) {
    expect(href).not.toBe('#');
    expect(href.trim().length).toBeGreaterThan(0);
  }
});

test('the hero canvas is decorative; its three real controls are the disc, Mathematics, and AI Engineering regions', async ({
  page,
}) => {
  await page.goto('/');

  const canvas = page.locator('canvas.field-canvas');
  await expect(canvas).toHaveAttribute('aria-hidden', 'true');
  await expect(canvas).toHaveCSS('pointer-events', 'none');

  const disc = page.locator('a.field-disc');
  await expect(disc).toHaveAttribute('href', '/instruments/guilloche/');
  await expect(disc).toHaveAccessibleName(/guilloché study/i);

  const maths = page.locator('a.field-column--maths');
  await expect(maths).toHaveAttribute('href', '/maths/');
  await expect(maths).toHaveAccessibleName('Mathematics');

  const ai = page.locator('a.field-column--ai');
  await expect(ai).toHaveAttribute('href', '/ai/');
  await expect(ai).toHaveAccessibleName('AI Engineering');

  // The hero is exactly these three real, always-present links -- no
  // invisible overlay hit-areas layered on top of what's visually hovered.
  const linksInStage = page.locator('.field-stage a');
  await expect(linksInStage).toHaveCount(3);
});

test('the three hero regions are reachable by keyboard, in document order', async ({ page }) => {
  await page.goto('/');

  await page.keyboard.press('Tab');
  await expect(page.locator('.wordmark')).toBeFocused();

  await page.keyboard.press('Tab');
  await expect(page.locator('a.field-column--maths')).toBeFocused();

  await page.keyboard.press('Tab');
  await expect(page.locator('a.field-disc')).toBeFocused();

  await page.keyboard.press('Tab');
  await expect(page.locator('a.field-column--ai')).toBeFocused();
});

test('contact row links to the real email, LinkedIn, and GitHub destinations', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('.contact-row a', { hasText: 'Davidmb2018@gmail.com' })).toHaveAttribute(
    'href',
    'mailto:Davidmb2018@gmail.com'
  );
  await expect(page.locator('.contact-row a', { hasText: 'LinkedIn' })).toHaveAttribute(
    'href',
    'https://www.linkedin.com/in/david-bowman-251b14176/'
  );
  await expect(page.locator('.contact-row a', { hasText: 'GitHub' })).toHaveAttribute(
    'href',
    'https://github.com/DaveArcher18'
  );
});

test('instrument shell has a real return link and is itself the destination (no nested hero columns)', async ({
  page,
}) => {
  await page.goto('/instruments/guilloche/');

  await expect(page.locator('h1')).toHaveText('The guilloché study.');
  await expect(page.locator('.field-column')).toHaveCount(0);
  await expect(page.locator('.field-disc')).toHaveCount(0);
  await expect(page.locator('.wing-page__back a')).toHaveAttribute('href', '/');
});

test('maths and ai shells link onward to the existing archive/essays and back to the vestibule', async ({ page }) => {
  await page.goto('/maths/');
  await expect(page.locator('.wing-page__links a')).toHaveAttribute('href', '/past.html');
  await expect(page.locator('.wing-page__back a')).toHaveAttribute('href', '/');

  await page.goto('/ai/');
  await expect(page.locator('.wing-page__links a')).toHaveAttribute('href', '/thoughts.html');
  await expect(page.locator('.wing-page__back a')).toHaveAttribute('href', '/');
});
