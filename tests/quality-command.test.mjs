import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const CHECKOUT_ROOT = fileURLToPath(new URL('..', import.meta.url));

test('the public e2e command keeps the full Chromium suite and limits Firefox/WebKit to smoke', () => {
  const listed = execFileSync('npm', ['run', 'test:e2e', '--', '--list'], {
    cwd: CHECKOUT_ROOT,
    encoding: 'utf8',
  });

  assert.match(listed, /\[chromium\].*study-page\.spec\.mjs/s);
  assert.match(listed, /\[firefox-smoke\].*cross-browser-smoke\.spec\.mjs/s);
  assert.match(listed, /\[webkit-smoke\].*cross-browser-smoke\.spec\.mjs/s);
  assert.doesNotMatch(listed, /\[firefox-smoke\].*study-page\.spec\.mjs/);
  assert.doesNotMatch(listed, /\[webkit-smoke\].*study-page\.spec\.mjs/);
});
