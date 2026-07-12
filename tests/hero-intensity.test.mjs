// tests/hero-intensity.test.mjs — pointer-driven hero intensity engine
//
// Dev-only unit tests for assets/js/hero-intensity.js, using Node's built-in
// node:test + node:assert. No new test-framework dependency, no browser, no
// bundler — run with `node --test tests/hero-intensity.test.mjs`.
//
// Seam under test: the single exported pure function
// computeHeroIntensities({ pointerX, pointerY, heroWidth, heroHeight,
// discCenterX, discCenterY, focusedRegion }) -> { discStrength, aiStrength,
// mathsStrength }. No DOM, no canvas, no requestAnimationFrame — just numbers
// in, numbers out.
//
// The load-bearing behavioural rule (this replaced an earlier midline
// dead-zone model that made the exact height of the wing labels inert):
// horizontal cross-fade works at EVERY height inside the hero; vertical
// position only adds the up-and-centred disc boost.

import test from 'node:test';
import assert from 'node:assert/strict';

import { computeHeroIntensities } from '../assets/js/hero-intensity.js';

// A representative hero geometry shared by most cases: 1200x800, disc
// centred in the middle of that box.
const HERO = { heroWidth: 1200, heroHeight: 800, discCenterX: 600, discCenterY: 400 };

const MID_HEIGHT = HERO.heroHeight / 2; // the height the wing labels sit at

test('idle/default (no pointer): disc at its resting strength, wings calm and symmetric', () => {
  const result = computeHeroIntensities({
    pointerX: null,
    pointerY: null,
    ...HERO,
    focusedRegion: null,
  });

  assert.ok(result.discStrength > 0.75, `expected disc strong at idle, got ${result.discStrength}`);
  assert.ok(result.discStrength < 1, 'expected idle to leave headroom below the up-and-centred ceiling');
  assert.ok(result.aiStrength < 0.3, `expected ai calm at idle, got ${result.aiStrength}`);
  assert.equal(result.aiStrength, result.mathsStrength, 'idle must be perfectly symmetric between the two wings');
});

test('horizontal cross-fade works at mid-height: pointer over the AI wing at label height engages AI', () => {
  const idle = computeHeroIntensities({ pointerX: null, pointerY: null, ...HERO, focusedRegion: null });
  const result = computeHeroIntensities({
    pointerX: HERO.heroWidth * 0.9, // well inside the AI column
    pointerY: MID_HEIGHT, // exactly the height the labels sit at
    ...HERO,
    focusedRegion: null,
  });

  assert.ok(result.aiStrength > 0.85, `expected AI strongly engaged at label height, got ${result.aiStrength}`);
  assert.ok(result.discStrength < 0.25, `expected disc to recede markedly, got ${result.discStrength}`);
  assert.ok(result.mathsStrength < idle.mathsStrength, 'expected the far wing to recede below its idle baseline');
});

test('horizontal cross-fade works at ANY height: same x gives the same wing engagement at top, middle, and bottom', () => {
  const x = HERO.heroWidth * 0.9;
  const top = computeHeroIntensities({ pointerX: x, pointerY: 40, ...HERO, focusedRegion: null });
  const middle = computeHeroIntensities({ pointerX: x, pointerY: MID_HEIGHT, ...HERO, focusedRegion: null });
  const bottom = computeHeroIntensities({ pointerX: x, pointerY: HERO.heroHeight - 10, ...HERO, focusedRegion: null });

  for (const result of [top, middle, bottom]) {
    assert.equal(result.aiStrength, top.aiStrength, 'wing engagement must not depend on height');
    assert.ok(result.aiStrength > 0.85, `expected AI engaged regardless of height, got ${result.aiStrength}`);
  }
});

test('toward-Maths mirrors toward-AI exactly', () => {
  const ai = computeHeroIntensities({ pointerX: HERO.heroWidth, pointerY: MID_HEIGHT, ...HERO, focusedRegion: null });
  const maths = computeHeroIntensities({ pointerX: 0, pointerY: MID_HEIGHT, ...HERO, focusedRegion: null });

  assert.ok(Math.abs(maths.mathsStrength - ai.aiStrength) < 1e-9, 'engaged-wing strengths must mirror');
  assert.ok(Math.abs(maths.aiStrength - ai.mathsStrength) < 1e-9, 'far-wing strengths must mirror');
  assert.ok(Math.abs(maths.discStrength - ai.discStrength) < 1e-9, 'disc recession must be symmetric');
});

test('wing engagement rises monotonically with horizontal distance from centre', () => {
  let previous = -Infinity;
  for (const frac of [0.5, 0.6, 0.7, 0.8, 0.9, 1.0]) {
    const result = computeHeroIntensities({
      pointerX: HERO.heroWidth * frac,
      pointerY: MID_HEIGHT,
      ...HERO,
      focusedRegion: null,
    });
    assert.ok(
      result.aiStrength >= previous - 1e-9,
      `expected aiStrength to rise monotonically toward the edge, dropped at frac=${frac}`
    );
    previous = result.aiStrength;
  }
});

test('small horizontal wiggle directly over the disc centre changes nothing', () => {
  const centred = computeHeroIntensities({ pointerX: HERO.discCenterX, pointerY: MID_HEIGHT, ...HERO, focusedRegion: null });
  const wiggled = computeHeroIntensities({
    pointerX: HERO.discCenterX + HERO.heroWidth * 0.05, // within the ENGAGE_START dead-band
    pointerY: MID_HEIGHT,
    ...HERO,
    focusedRegion: null,
  });

  assert.equal(wiggled.aiStrength, centred.aiStrength, 'tiny wiggle over the disc must not begin a cross-fade');
  assert.equal(wiggled.mathsStrength, centred.mathsStrength);
});

test('up-and-centred boosts the disc above its resting value, toward its ceiling', () => {
  const idle = computeHeroIntensities({ pointerX: null, pointerY: null, ...HERO, focusedRegion: null });
  const restingAtCentre = computeHeroIntensities({
    pointerX: HERO.discCenterX,
    pointerY: HERO.discCenterY,
    ...HERO,
    focusedRegion: null,
  });
  const upAndCentred = computeHeroIntensities({
    pointerX: HERO.discCenterX,
    pointerY: 0,
    ...HERO,
    focusedRegion: null,
  });

  assert.ok(Math.abs(restingAtCentre.discStrength - idle.discStrength) < 1e-9, 'pointer at disc centre = resting value');
  assert.ok(upAndCentred.discStrength > idle.discStrength, 'moving up while centred must strengthen the disc');
  assert.ok(upAndCentred.discStrength > 0.98, `expected the ceiling up-and-centred, got ${upAndCentred.discStrength}`);
  assert.equal(upAndCentred.aiStrength, upAndCentred.mathsStrength, 'wings stay symmetric while centred');
});

test('below the disc centre while centred: resting value, never a dead or dimmed zone', () => {
  const idle = computeHeroIntensities({ pointerX: null, pointerY: null, ...HERO, focusedRegion: null });
  const lowCentred = computeHeroIntensities({
    pointerX: HERO.discCenterX,
    pointerY: HERO.heroHeight - 20,
    ...HERO,
    focusedRegion: null,
  });

  assert.deepEqual(lowCentred, idle, 'low-and-centred must read exactly as the idle resting state');
});

test('keyboard focus snap: disc focus reaches the same ceiling as up-and-centred pointing', () => {
  const discFocused = computeHeroIntensities({ pointerX: null, pointerY: null, ...HERO, focusedRegion: 'disc' });

  assert.equal(discFocused.discStrength, 1, 'disc focus = disc ceiling');
  assert.equal(discFocused.aiStrength, discFocused.mathsStrength, 'wings symmetric under disc focus');
});

test('keyboard focus snap: AI focus matches a pointer resting fully on the AI side, and ignores any pointer passed alongside', () => {
  const mouseFullAi = computeHeroIntensities({ pointerX: HERO.heroWidth, pointerY: MID_HEIGHT, ...HERO, focusedRegion: null });
  const aiFocused = computeHeroIntensities({
    // Pointer position must be irrelevant once focusedRegion overrides it —
    // deliberately pass a pointer that, read literally, would mean the maths side.
    pointerX: 0,
    pointerY: MID_HEIGHT,
    ...HERO,
    focusedRegion: 'ai',
  });

  assert.ok(Math.abs(aiFocused.aiStrength - mouseFullAi.aiStrength) < 1e-9);
  assert.ok(Math.abs(aiFocused.discStrength - mouseFullAi.discStrength) < 1e-9);
  assert.ok(Math.abs(aiFocused.mathsStrength - mouseFullAi.mathsStrength) < 1e-9);
});

test('keyboard focus snap: Maths focus mirrors AI focus', () => {
  const aiFocused = computeHeroIntensities({ pointerX: null, pointerY: null, ...HERO, focusedRegion: 'ai' });
  const mathsFocused = computeHeroIntensities({ pointerX: null, pointerY: null, ...HERO, focusedRegion: 'maths' });

  assert.equal(mathsFocused.mathsStrength, aiFocused.aiStrength);
  assert.equal(mathsFocused.aiStrength, aiFocused.mathsStrength);
  assert.equal(mathsFocused.discStrength, aiFocused.discStrength);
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
