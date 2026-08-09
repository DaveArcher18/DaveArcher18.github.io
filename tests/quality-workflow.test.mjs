import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

test('the quality workflow installs a pinned toolchain and runs the public quality command', async () => {
  const workflow = await readFile(new URL('../.github/workflows/quality.yml', import.meta.url), 'utf8');

  assert.match(workflow, /^name: Quality$/m);
  assert.match(workflow, /^  (push|pull_request):$/m);
  assert.match(workflow, /^  contents: read$/m);
  assert.match(workflow, /^    runs-on: ubuntu-24\.04$/m);
  assert.match(workflow, /actions\/checkout@[0-9a-f]{40}/);
  assert.match(workflow, /actions\/setup-node@[0-9a-f]{40}/);
  assert.match(workflow, /^          node-version: 22\.18\.0$/m);
  assert.match(workflow, /^      - run: npm ci$/m);
  assert.match(workflow, /^      - run: npx playwright install --with-deps chromium firefox webkit$/m);
  assert.match(workflow, /^      - run: npm test$/m);
});
