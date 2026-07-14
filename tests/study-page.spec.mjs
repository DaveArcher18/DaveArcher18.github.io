// tests/study-page.spec.mjs — the guilloché study page
// (instruments/guilloche/): pattern switcher behaviour, dial-study figures,
// and the no-JS contract (no dead controls, content still complete).

import { test, expect } from '@playwright/test';

const PAGE = '/instruments/guilloche/';

test('the pattern switcher appears with four real buttons and fan-scale pressed by default', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (err) => errors.push(String(err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto(PAGE);
  await page.waitForSelector('canvas.field-canvas');

  const switcher = page.locator('[data-pattern-switcher]');
  await expect(switcher).toBeVisible();
  const buttons = switcher.locator('button.pattern-switch');
  await expect(buttons).toHaveCount(4);
  await expect(switcher.locator('button[aria-pressed="true"]')).toHaveCount(1);
  await expect(switcher.locator('button[aria-pressed="true"]')).toHaveText('Fan scale');

  expect(errors).toEqual([]);
});

test('choosing a different pattern re-cuts the plate and moves the pressed state', async ({ page }) => {
  await page.goto(PAGE);
  await page.waitForSelector('canvas.field-canvas');
  // Let the engrave-in reveal finish so the before-snapshot is stable.
  await page.waitForTimeout(5200);

  const before = await page.evaluate(() => document.querySelector('canvas.field-canvas').toDataURL());

  await page.getByRole('button', { name: 'Flamme' }).click();
  await page.waitForTimeout(5200); // its own reveal completes

  const after = await page.evaluate(() => document.querySelector('canvas.field-canvas').toDataURL());
  expect(after).not.toEqual(before);

  await expect(page.locator('[data-pattern-switcher] button[aria-pressed="true"]')).toHaveText('Flamme');
});

test('keyboard: the switcher buttons are reachable and operable with Enter', async ({ page }) => {
  await page.goto(PAGE);
  await page.waitForSelector('canvas.field-canvas');

  await page.getByRole('button', { name: "Grain d'orge" }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-pattern-switcher] button[aria-pressed="true"]')).toHaveText("Grain d'orge");
});

test('the dial-study figures actually load their images, each with a technique caption', async ({ page }) => {
  await page.goto(PAGE);

  const figures = page.locator('.study-figure');
  await expect(figures).toHaveCount(3);

  const loaded = await page.$$eval('.study-figure img', (imgs) =>
    imgs.map((img) => ({ src: img.currentSrc || img.src, ok: img.complete && img.naturalWidth > 0 }))
  );
  for (const img of loaded) {
    expect(img.ok, `image failed to load: ${img.src}`).toBe(true);
  }

  await expect(figures.locator('figcaption strong').nth(0)).toContainText("Grain d'orge");
  await expect(figures.locator('figcaption strong').nth(1)).toContainText('Flamme');
  await expect(figures.locator('figcaption strong').nth(2)).toContainText('Rayonnant');
});

test('with JavaScript disabled the study page is complete and shows no dead controls', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(PAGE);

  // Content is complete: heading, explainer sections, figures, source link.
  await expect(page.locator('h1')).toHaveText('The guilloché study.');
  await expect(page.locator('.study-section h2')).toHaveCount(3);
  await expect(page.locator('.study-figure img')).toHaveCount(3);
  await expect(page.locator('.study-source a')).toHaveAttribute('href', /github\.com/);
  await expect(page.locator('.field-placeholder')).toBeVisible();

  // No dead controls: the switcher stays hidden and empty without JS.
  await expect(page.locator('[data-pattern-switcher]')).toBeHidden();
  expect(await page.locator('[data-pattern-switcher] button').count()).toBe(0);

  await context.close();
});
