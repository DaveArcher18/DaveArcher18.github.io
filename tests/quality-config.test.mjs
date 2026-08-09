import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

test('Playwright serves files from this checkout regardless of the caller working directory', async () => {
  const { default: config } = await import('../playwright.config.mjs');
  const checkoutRoot = fileURLToPath(new URL('..', import.meta.url));

  assert.equal(config.webServer.cwd, checkoutRoot);
});

test('Playwright never reuses a process that happens to answer on the test port', async () => {
  const previousCI = process.env.CI;

  try {
    delete process.env.CI;
    const localUrl = new URL(`../playwright.config.mjs?local=${Date.now()}`, import.meta.url);
    const { default: localConfig } = await import(localUrl);

    process.env.CI = 'true';
    const ciUrl = new URL(`../playwright.config.mjs?ci=${Date.now()}`, import.meta.url);
    const { default: ciConfig } = await import(ciUrl);

    assert.deepEqual(
      [localConfig.webServer.reuseExistingServer, ciConfig.webServer.reuseExistingServer],
      [false, false]
    );
  } finally {
    if (previousCI === undefined) delete process.env.CI;
    else process.env.CI = previousCI;
  }
});

test('a caller can isolate a Playwright run on its own local test port', async () => {
  const previousPort = process.env.PLAYWRIGHT_PORT;
  process.env.PLAYWRIGHT_PORT = '43123';

  try {
    const configUrl = new URL(`../playwright.config.mjs?port=${Date.now()}`, import.meta.url);
    const { default: config } = await import(configUrl);
    assert.deepEqual(
      {
        baseURL: config.use.baseURL,
        serverURL: config.webServer.url,
        commandUsesPort: config.webServer.command.includes('43123'),
        commandBindsLoopback: config.webServer.command.includes('--bind 127.0.0.1'),
      },
      {
        baseURL: 'http://127.0.0.1:43123',
        serverURL: 'http://127.0.0.1:43123/',
        commandUsesPort: true,
        commandBindsLoopback: true,
      }
    );
  } finally {
    if (previousPort === undefined) delete process.env.PLAYWRIGHT_PORT;
    else process.env.PLAYWRIGHT_PORT = previousPort;
  }
});
