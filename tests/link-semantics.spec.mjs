// tests/link-semantics.spec.mjs — Slice E
//
// Every interactive element must be a real link/button with a genuine
// destination and a text alternative -- never href="#" or a canvas click
// target with no accessible name. Covers the field entrance, the two wing
// entrances, the instrument shell's return link, and the contact row.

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

test('the field is decorative and its only real control is the field-entrance link', async ({ page }) => {
  await page.goto('/');

  const canvas = page.locator('canvas.field-canvas');
  await expect(canvas).toHaveAttribute('aria-hidden', 'true');
  await expect(canvas).toHaveCSS('pointer-events', 'none');

  const entrance = page.locator('a.field-entrance');
  await expect(entrance).toHaveAttribute('href', '/instruments/guilloche/');
  await expect(entrance).toContainText('open the study');

  // the field-stage itself is aria-hidden/decorative except for the one
  // real link -- there is exactly one <a> inside it.
  const linksInStage = page.locator('.field-stage a');
  await expect(linksInStage).toHaveCount(1);
});

test('Mathematics and AI Engineering wing links have real destinations and exact approved labels', async ({ page }) => {
  await page.goto('/');

  const maths = page.locator('a.wing--maths');
  await expect(maths).toHaveAttribute('href', '/maths/');
  await expect(maths.locator('.wing__label')).toHaveText('Mathematics');

  const ai = page.locator('a.wing--ai');
  await expect(ai).toHaveAttribute('href', '/ai/');
  await expect(ai.locator('.wing__label')).toHaveText('AI Engineering');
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

test('instrument shell has a real return link and is itself the destination (no nested entrance link)', async ({
  page,
}) => {
  await page.goto('/instruments/guilloche/');

  await expect(page.locator('h1')).toHaveText('The guilloché study.');
  await expect(page.locator('.field-entrance')).toHaveCount(0);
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
