// tests/capture-evidence.mjs — QA evidence capture (dev-only, not a test)
//
// Addresses acceptance section F's requirement to "capture both
// normal-colour and forced-greyscale evidence at minimum" across the
// viewport matrix, plus the explicit short-landscape check (844x390).
// This is a one-off capture script, not part of the `npm test` glob
// (tests/*.spec.mjs / tests/*.test.mjs) — run it manually with:
//
//   node tests/capture-evidence.mjs
//
// It starts its own static server (same command as playwright.config.mjs)
// so it can also be run outside a `playwright test` invocation, captures
// one screenshot per viewport in normal colour and one with
// `filter: grayscale(1)` applied to the document root (per acceptance
// criterion B: "the complete page remains understandable and
// hierarchically intact under filter: grayscale(1)"), and writes both to
// tests/evidence/.

import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const EVIDENCE_DIR = path.join(__dirname, 'evidence');
const PORT = 4174; // distinct from playwright.config.mjs's 4173 so this can run standalone
const BASE_URL = `http://127.0.0.1:${PORT}`;

// The full viewport matrix from 03-ACCEPTANCE-AND-QA.md section F, plus the
// explicit short-landscape scenario called out in the same section.
const VIEWPORTS = [
  { name: 'small-mobile-320x568', width: 320, height: 568 },
  { name: 'mobile-390x844', width: 390, height: 844 },
  { name: 'tablet-portrait-768x1024', width: 768, height: 1024 },
  { name: 'laptop-1280x800', width: 1280, height: 800 },
  { name: 'desktop-1440x900', width: 1440, height: 900 },
  { name: 'wide-1920x1080', width: 1920, height: 1080 },
  { name: 'short-landscape-844x390', width: 844, height: 390 },
];

function waitForServer(url, timeoutMs = 15_000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      fetch(url)
        .then(() => resolve())
        .catch((err) => {
          if (Date.now() - start > timeoutMs) reject(err);
          else setTimeout(attempt, 200);
        });
    };
    attempt();
  });
}

async function main() {
  mkdirSync(EVIDENCE_DIR, { recursive: true });

  const server = spawn('/usr/bin/python3', ['-m', 'http.server', String(PORT)], {
    cwd: ROOT,
    stdio: 'ignore',
  });

  try {
    await waitForServer(BASE_URL + '/');

    const browser = await chromium.launch();
    const page = await browser.newPage();
    // Evidence should show the finished composition, not an arbitrary frame
    // during the eight-second engrave-in reveal.
    await page.emulateMedia({ reducedMotion: 'reduce' });

    for (const viewport of VIEWPORTS) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto(BASE_URL + '/');
      await page.waitForSelector('canvas.field-canvas', { timeout: 5000 });

      await page.screenshot({
        path: path.join(EVIDENCE_DIR, `${viewport.name}-normal.png`),
      });

      await page.evaluate(() => {
        document.documentElement.style.filter = 'grayscale(1)';
      });
      await page.waitForTimeout(100);
      await page.screenshot({
        path: path.join(EVIDENCE_DIR, `${viewport.name}-greyscale.png`),
      });
      await page.evaluate(() => {
        document.documentElement.style.filter = '';
      });
    }

    await browser.close();
    console.log(`Captured ${VIEWPORTS.length * 2} screenshots to ${EVIDENCE_DIR}`);
  } finally {
    server.kill();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
