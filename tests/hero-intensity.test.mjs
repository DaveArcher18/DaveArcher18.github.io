// tests/hero-intensity.test.mjs — pointer-driven hero intensity engine
//
// Dev-only unit tests for assets/js/hero-intensity.js, using Node's built-in
// node:test + node:assert. No new test-framework dependency, no browser, no
// bundler — run with `node --test tests/`.
//
// Seam under test: the single exported pure function
// computeHeroIntensities({ pointerX, pointerY, heroWidth, heroHeight,
// discCenterX, discCenterY, focusedRegion }) -> { discStrength, aiStrength,
// mathsStrength }. No DOM, no canvas, no requestAnimationFrame — just numbers
// in, numbers out.

import test from 'node:test';
import assert from 'node:assert/strict';

import { computeHeroIntensities } from '../assets/js/hero-intensity.js';

// A representative hero geometry shared by most cases: 1200x800, disc
// centred in the middle of that box.
const HERO = { heroWidth: 1200, heroHeight: 800, discCenterX: 600, discCenterY: 400 };

test('idle/default (no pointer): disc is at its full resting strength, wings are calm', () => {
  const result = computeHeroIntensities({
    pointerX: null,
    pointerY: null,
    ...HERO,
    focusedRegion: null,
  });

  assert.ok(result.discStrength > 0.9, `expected disc near-maximal at idle, got ${result.discStrength}`);
  assert.ok(result.aiStrength < 0.3, `expected ai calm at idle, got ${result.aiStrength}`);
  assert.ok(result.mathsStrength < 0.3, `expected maths calm at idle, got ${result.mathsStrength}`);
  // Idle must be perfectly symmetric between the two wings.
  assert.equal(result.aiStrength, result.mathsStrength);
});

test('pure up-and-centered pointer: disc reaches its strongest state, wings stay at the calm baseline', () => {
  const idle = computeHeroIntensities({ pointerX: null, pointerY: null, ...HERO, focusedRegion: null });
  const result = computeHeroIntensities({
    pointerX: HERO.discCenterX,
    pointerY: 0,
    ...HERO,
    focusedRegion: null,
  });

  assert.ok(result.discStrength >= idle.discStrength - 1e-9, 'expected disc at least as strong as idle when up-and-centered');
  assert.ok(result.discStrength > 0.9, `expected disc near-maximal up-and-centered, got ${result.discStrength}`);
  assert.equal(result.aiStrength, result.mathsStrength, 'expected symmetric wings when perfectly centered');
});

test('pure toward-AI pointer: aiStrength rises to its maximum while disc and maths both recede', () => {
  const idle = computeHeroIntensities({ pointerX: null, pointerY: null, ...HERO, focusedRegion: null });
  const result = computeHeroIntensities({
    pointerX: HERO.heroWidth, // far right edge
    pointerY: 0, // top edge, well above the midline
    ...HERO,
    focusedRegion: null,
  });

  assert.ok(result.aiStrength > 0.9, `expected aiStrength near-maximal, got ${result.aiStrength}`);
  assert.ok(result.discStrength < idle.discStrength, 'expected discStrength to recede below idle');
  assert.ok(result.mathsStrength < idle.mathsStrength, 'expected mathsStrength to recede below idle');
});

test('pure toward-Maths pointer: mathsStrength rises to its maximum while disc and ai both recede (mirror of AI case)', () => {
  const idle = computeHeroIntensities({ pointerX: null, pointerY: null, ...HERO, focusedRegion: null });
  const result = computeHeroIntensities({
    pointerX: 0, // far left edge
    pointerY: 0, // top edge, well above the midline
    ...HERO,
    focusedRegion: null,
  });

  assert.ok(result.mathsStrength > 0.9, `expected mathsStrength near-maximal, got ${result.mathsStrength}`);
  assert.ok(result.discStrength < idle.discStrength, 'expected discStrength to recede below idle');
  assert.ok(result.aiStrength < idle.aiStrength, 'expected aiStrength to recede below idle');

  const aiCase = computeHeroIntensities({ pointerX: HERO.heroWidth, pointerY: 0, ...HERO, focusedRegion: null });
  assert.ok(
    Math.abs(result.mathsStrength - aiCase.aiStrength) < 1e-9,
    'expected the maths-side extreme to mirror the ai-side extreme exactly'
  );
  assert.ok(
    Math.abs(result.discStrength - aiCase.discStrength) < 1e-9,
    'expected discStrength recession to be symmetric between the two sides'
  );
});

test('at or below the vertical midline: flat calm baseline regardless of horizontal position', () => {
  const midline = HERO.heroHeight / 2;
  const idle = computeHeroIntensities({ pointerX: null, pointerY: null, ...HERO, focusedRegion: null });

  const atMidlineLeft = computeHeroIntensities({ pointerX: 0, pointerY: midline, ...HERO, focusedRegion: null });
  const atMidlineRight = computeHeroIntensities({ pointerX: HERO.heroWidth, pointerY: midline, ...HERO, focusedRegion: null });
  const belowMidlineCentered = computeHeroIntensities({
    pointerX: HERO.discCenterX,
    pointerY: midline + 150,
    ...HERO,
    focusedRegion: null,
  });
  const belowMidlineFarRight = computeHeroIntensities({
    pointerX: HERO.heroWidth,
    pointerY: HERO.heroHeight, // bottom-right corner
    ...HERO,
    focusedRegion: null,
  });

  for (const result of [atMidlineLeft, atMidlineRight, belowMidlineCentered, belowMidlineFarRight]) {
    assert.deepEqual(result, idle, `expected flat idle baseline at/below midline regardless of x, got ${JSON.stringify(result)}`);
  }
});

test('keyboard focus snap: focusing the disc link (or nothing focused) returns the idle state', () => {
  const idle = computeHeroIntensities({ pointerX: null, pointerY: null, ...HERO, focusedRegion: null });
  const discFocused = computeHeroIntensities({
    pointerX: null,
    pointerY: null,
    ...HERO,
    focusedRegion: 'disc',
  });

  assert.deepEqual(discFocused, idle);
});

test('keyboard focus snap: focusing the AI Engineering link snaps to the same end-state a mouse resting fully on that side reaches', () => {
  const mouseOnAi = computeHeroIntensities({
    pointerX: HERO.heroWidth,
    pointerY: 0,
    ...HERO,
    focusedRegion: null,
  });
  const aiFocused = computeHeroIntensities({
    // Pointer position must be irrelevant once focusedRegion overrides it —
    // deliberately pass a pointer that, read literally, would mean something
    // else entirely (far left / below midline).
    pointerX: 0,
    pointerY: HERO.heroHeight,
    ...HERO,
    focusedRegion: 'ai',
  });

  assert.deepEqual(aiFocused, mouseOnAi);
});

test('keyboard focus snap: focusing the Mathematics link snaps to the same end-state a mouse resting fully on that side reaches', () => {
  const mouseOnMaths = computeHeroIntensities({
    pointerX: 0,
    pointerY: 0,
    ...HERO,
    focusedRegion: null,
  });
  const mathsFocused = computeHeroIntensities({
    pointerX: HERO.heroWidth,
    pointerY: HERO.heroHeight,
    ...HERO,
    focusedRegion: 'maths',
  });

  assert.deepEqual(mathsFocused, mouseOnMaths);
});

test('every output strength always stays within [0, 1] across a spread of inputs', () => {
  const xs = [-500, 0, 300, 600, 900, 1200, 1700];
  const ys = [-200, 0, 200, 400, 600, 800, 1000];
  for (const x of xs) {
    for (const y of ys) {
      const result = computeHeroIntensities({ pointerX: x, pointerY: y, ...HERO, focusedRegion: null });
      for (const [key, value] of Object.entries(result)) {
        assert.ok(value >= 0 && value <= 1, `${key} out of [0,1] at (${x},${y}): ${value}`);
      }
    }
  }
});
