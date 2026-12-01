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

  // Drop to the bare plate first: with the cased watch on, the sweeping
  // seconds hand makes ANY two frames differ, which would let this test
  // pass without the pattern actually changing.
  await page.getByRole('button', { name: 'Bare plate' }).click();
  // Let the engrave-in reveal finish so the before-snapshot is stable.
  await page.waitForTimeout(8800);

  const before = await page.evaluate(() => document.querySelector('canvas.field-canvas').toDataURL());

  await page.getByRole('button', { name: 'Flamme' }).click();
  await page.waitForTimeout(8800); // its own reveal completes

  const after = await page.evaluate(() => document.querySelector('canvas.field-canvas').toDataURL());
  expect(after).not.toEqual(before);

  await expect(page.locator('[data-pattern-switcher] button[aria-pressed="true"]')).toHaveText('Flamme');
});

test('the furniture switcher defaults to the cased watch, and hands sweep live Cape Town time', async ({ page }) => {
  await page.goto(PAGE);
  await page.waitForSelector('canvas.field-canvas');

  const furniture = page.locator('[data-furniture-switcher]');
  await expect(furniture).toBeVisible();
  await expect(furniture.locator('button')).toHaveCount(2);
  await expect(furniture.locator('button[aria-pressed="true"]')).toHaveText('Cased watch');

  // The seconds hand sweeps continuously: two frames far enough apart must
  // differ even with the plate fully revealed and the light quantized.
  await page.waitForTimeout(8800);
  const a = await page.evaluate(() => document.querySelector('canvas.field-canvas').toDataURL());
  await page.waitForTimeout(1200);
  const b = await page.evaluate(() => document.querySelector('canvas.field-canvas').toDataURL());
  expect(b).not.toEqual(a);
});

test('toggling to the bare plate removes the furniture and the pressed state follows', async ({ page }) => {
  await page.goto(PAGE);
  await page.waitForSelector('canvas.field-canvas');
  await page.waitForTimeout(8800);

  // Probe the exact canvas centre. With the watch on, that pixel is the
  // polished steel cannon pin: bright and achromatic (tiny RGB spread).
  // On the bare plate it is the dial material: distinctly chromatic.
  const centreChroma = () =>
    page.evaluate(() => {
      const c = document.querySelector('canvas.field-canvas');
      const d = c.getContext('2d').getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1).data;
      return { spread: Math.max(d[0], d[1], d[2]) - Math.min(d[0], d[1], d[2]), rgb: [d[0], d[1], d[2]] };
    });

  const cased = await centreChroma();
  expect(cased.spread, `expected an achromatic steel pin at centre, got rgb(${cased.rgb})`).toBeLessThan(14);

  await page.getByRole('button', { name: 'Bare plate' }).click();
  await expect(page.locator('[data-furniture-switcher] button[aria-pressed="true"]')).toHaveText('Bare plate');
  await page.waitForTimeout(400);

  const bare = await centreChroma();
  expect(bare.spread, `expected chromatic dial material at centre, got rgb(${bare.rgb})`).toBeGreaterThan(14);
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

  // No dead controls: both switchers stay hidden and empty without JS.
  await expect(page.locator('[data-pattern-switcher]')).toBeHidden();
  expect(await page.locator('[data-pattern-switcher] button').count()).toBe(0);
  await expect(page.locator('[data-furniture-switcher]')).toBeHidden();
  expect(await page.locator('[data-furniture-switcher] button').count()).toBe(0);

  await context.close();
});
