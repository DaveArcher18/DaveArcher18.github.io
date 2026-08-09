// playwright.config.mjs — Slice E: dev-only e2e test configuration.
//
// This config only drives local test execution against the static site as
// it will actually be served (plain files, no build step). The "webServer"
// below is a plain static file server (Python's stdlib http.server), not a
// bundler — production deployment (GitHub Pages) needs none of this.

import { defineConfig, devices } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const PORT = Number.parseInt(process.env.PLAYWRIGHT_PORT ?? '4173', 10);
const CHECKOUT_ROOT = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  testDir: './tests',
  testMatch: /.*\.spec\.mjs/,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
  },
  webServer: {
    // Homebrew Python 3.14 can bind but stall while serving on macOS. Use the
    // stable system interpreter so Playwright's health check stays reliable.
    command: `/usr/bin/python3 -m http.server ${PORT} --bind 127.0.0.1`,
    cwd: CHECKOUT_ROOT,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'firefox-smoke',
      testMatch: /cross-browser-smoke\.spec\.mjs/,
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'webkit-smoke',
      testMatch: /cross-browser-smoke\.spec\.mjs/,
      use: { ...devices['Desktop Safari'] },
    },
  ],
});
