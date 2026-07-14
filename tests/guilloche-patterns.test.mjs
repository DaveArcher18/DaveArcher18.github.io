// tests/guilloche-patterns.test.mjs — pure-geometry checks for the pattern
// registry in assets/js/guilloche.js. Node-only (node:test + node:assert);
// createGuillocheModel() never touches canvas/DOM, so every pattern's
// geometry can be exercised exactly as the renderer will consume it.

import test from 'node:test';
import assert from 'node:assert/strict';

import { createGuillocheModel, PATTERN_IDS, DEFAULT_PATTERN } from '../assets/js/guilloche.js';

const VIEWPORT = { width: 1280, height: 800 };

test('the registry exposes the four engine-turned patterns, defaulting to fan-scale', () => {
  assert.deepEqual([...PATTERN_IDS].sort(), ['barleycorn', 'clous-de-paris', 'fan-scale', 'flamme']);
  assert.equal(DEFAULT_PATTERN, 'fan-scale');
});

for (const pattern of ['fan-scale', 'barleycorn', 'flamme', 'clous-de-paris']) {
  test(`${pattern}: identical seed + viewport + pattern produces byte-identical geometry`, () => {
    const a = createGuillocheModel({ seed: 133769, viewport: VIEWPORT, pattern });
    const b = createGuillocheModel({ seed: 133769, viewport: VIEWPORT, pattern });

    assert.equal(a.pattern, pattern);
    assert.equal(a.strokes.length, b.strokes.length);
    for (let i = 0; i < a.strokes.length; i++) {
      assert.deepEqual(Array.from(a.strokes[i].points), Array.from(b.strokes[i].points));
      assert.equal(a.strokes[i].pathLength, b.strokes[i].pathLength);
    }
  });

  test(`${pattern}: a different seed produces different geometry`, () => {
    const a = createGuillocheModel({ seed: 133769, viewport: VIEWPORT, pattern });
    const b = createGuillocheModel({ seed: 42, viewport: VIEWPORT, pattern });

    const identical = a.strokes.every((stroke, i) => {
      const other = b.strokes[i];
      if (!other || other.points.length !== stroke.points.length) return false;
      for (let p = 0; p < stroke.points.length; p++) {
        if (stroke.points[p] !== other.points[p]) return false;
      }
      return true;
    });
    assert.equal(identical, false, 'expected seed 42 to cut a different plate than seed 133769');
  });

  test(`${pattern}: every stroke stays within the unit disc envelope and has a real path length`, () => {
    const model = createGuillocheModel({ seed: 133769, viewport: VIEWPORT, pattern });
    assert.ok(model.strokes.length > 10, `expected a real family of strokes, got ${model.strokes.length}`);
    for (const stroke of model.strokes) {
      assert.ok(stroke.pathLength > 0);
      for (let p = 0; p < stroke.points.length; p += 2) {
        const r = Math.hypot(stroke.points[p], stroke.points[p + 1]);
        assert.ok(r <= 1.02, `${pattern} point escaped the disc envelope: r=${r}`);
      }
    }
  });

  test(`${pattern}: the narrow tier is a genuinely lighter cut`, () => {
    const desktop = createGuillocheModel({ seed: 133769, viewport: VIEWPORT, quality: 'desktop', pattern });
    const narrow = createGuillocheModel({ seed: 133769, viewport: VIEWPORT, quality: 'narrow', pattern });
    const weight = (m) => m.strokes.reduce((sum, s) => sum + s.points.length, 0);
    assert.ok(weight(narrow) < weight(desktop), 'narrow tier must carry fewer total samples');
  });
}

test('patterns are visibly distinct: same seed cuts different plates per pattern', () => {
  const signatures = PATTERN_IDS.map((pattern) => {
    const model = createGuillocheModel({ seed: 133769, viewport: VIEWPORT, pattern });
    // Cheap geometry signature: stroke count plus total path length.
    const total = model.strokes.reduce((sum, s) => sum + s.pathLength, 0);
    return `${model.strokes.length}|${total.toFixed(6)}`;
  });
  assert.equal(new Set(signatures).size, PATTERN_IDS.length, `expected unique signatures, got ${signatures}`);
});

test('clous-de-paris strokes are ordered centre-out so the reveal grows from the middle', () => {
  const model = createGuillocheModel({ seed: 133769, viewport: VIEWPORT, pattern: 'clous-de-paris' });
  let previous = -Infinity;
  for (const stroke of model.strokes) {
    // Midpoint distance from centre is a faithful proxy for a straight chord.
    const mx = (stroke.points[0] + stroke.points[stroke.points.length - 2]) / 2;
    const my = (stroke.points[1] + stroke.points[stroke.points.length - 1]) / 2;
    const d = Math.hypot(mx, my);
    assert.ok(d >= previous - 1e-9, 'chords must be sorted by distance from centre');
    previous = d;
  }
});

test('an unknown pattern id falls back to the default rather than throwing', () => {
  const model = createGuillocheModel({ seed: 133769, viewport: VIEWPORT, pattern: 'no-such-pattern' });
  assert.equal(model.pattern, DEFAULT_PATTERN);
});
