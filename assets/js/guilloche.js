/*
  assets/js/guilloche.js — Slice B: deterministic guilloché field

  Evolves the single-line 2:3 harmonograph study from design/plate into a
  dense engraved FIELD: a family of closely-spaced, individually-detuned
  curves drawn from the same harmonograph parametric family, using a small
  seeded PRNG only for tightly-bounded per-curve micro-variation.

  Responsibilities are kept deliberately separate:
    - geometry/seed parameters  -> createGuillocheModel()   (pure, no canvas/DOM)
    - line/material rendering   -> mountGuilloche() draw()
    - motion parameters         -> mountGuilloche() motion option + drift math
    - semantic colour input     -> mountGuilloche() theme option (Slice C wires
                                    Cape Town time to this; this file never
                                    computes time itself)
    - viewport/quality adaption -> tierFor() + controller.resize()

  createGuillocheModel({seed, viewport, quality}) is pure and deterministic:
  the same seed + viewport + quality always produces the same point data, and
  it never calls Math.random — only mulberry32(seed). It has no dependency on
  canvas/DOM and can be exercised from plain Node.

  mountGuilloche(canvas, {model, theme, motion}) is the only browser-facing
  half: it builds cached Path2D geometry once per model, then repaints on
  each animation tick using cheap ctx transforms (translate/rotate/scale) —
  no per-frame array allocation, no per-frame trigonometry over the full
  point set.
*/

// ---------------------------------------------------------------------
// seeded PRNG — mulberry32. Deterministic, fast, no external dependency.
// Used ONLY for tightly-bounded micro-variation between curves; never for
// anything that would make the field non-reproducible for a given seed.
// ---------------------------------------------------------------------
function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// rand() in [0,1) -> a value in [-range, range]
function jitter(rand, range) {
  return (rand() * 2 - 1) * range;
}

// ---------------------------------------------------------------------
// viewport/quality adaptation
// ---------------------------------------------------------------------

// Matches the .field-stage responsive breakpoint in landing.css — narrow
// viewports get a lighter field (fewer curves, fewer samples per curve).
const NARROW_BREAKPOINT = 640;

// Each curve traces roughly 360 oscillations over TMAX (see BASE below), so
// sampleCount must stay high enough per curve to resolve that smoothly —
// the field's density comes from stacking several richly-detailed curves,
// not from under-sampling many of them (under-sampling reads as a spiky
// starburst rather than an engraved line).
const QUALITY_TIERS = {
  desktop: { curveCount: 11, sampleCount: 3200, emberCount: 2, emberSampleCount: 900 },
  narrow: { curveCount: 6, sampleCount: 1600, emberCount: 1, emberSampleCount: 500 },
};

// Golden angle (radians) — used to spread each curve's base rotation evenly
// around the full circle regardless of its radial scale, so the family
// reads as a radially even engraved rosette rather than a lopsided cluster.
const GOLDEN_ANGLE = 2.399963229728653;

function tierFor(viewportWidth) {
  return viewportWidth <= NARROW_BREAKPOINT ? 'narrow' : 'desktop';
}

// ---------------------------------------------------------------------
// base harmonograph family — the centre figure every curve perturbs.
// Derived directly from design/plate's single-line study (gentle 2:3
// detune, light exponential damping) rather than invented fresh.
// ---------------------------------------------------------------------
const BASE = Object.freeze({
  f1: 2.0,
  f2: 3.008,
  f3: 3.0,
  f4: 2.006,
  p1: 0.0,
  p2: 1.94,
  p3: 0.7,
  p4: 2.42,
  d: 0.0019,
});

// Halved from design/plate's single-curve TMAX (760) so each of the many
// curves in the field keeps enough samples-per-oscillation to read as an
// engraved line rather than an aliased, spiky scribble — sampleCount above
// is tuned against this value, not against the original single-line study.
const TMAX = 380;

// The ember accent is a handful of SEPARATE, much smaller/shorter curves —
// not a recoloured subset of the web curves — so it reads as one delicate
// concentrated point of colour rather than a solid painted disc (a dense
// harmonograph curve fills its own envelope solid once it completes enough
// oscillations, which is the right look for the silver web but wrong for a
// single colour event).
const TMAX_EMBER = 46;

/**
 * Pure geometry + seed model. No canvas, no DOM, no Date/performance calls —
 * deterministic given {seed, viewport, quality}. Safe to call from plain
 * Node for unit testing.
 *
 * Returns { seed, tier, curveCount, sampleCount, curves }, where each curve
 * is { points: Float32Array, scale, rotationBase, driftCyclesPerDuration,
 * driftSign, isEmber }. `points` are in unit space (roughly -1..1); the
 * renderer scales them by the live canvas radius at draw time so ordinary
 * resizes never require regenerating this array.
 */
function buildCurve(rand, { sampleCount, tmax, spread, scaleBase, scaleRange, index, indexCount, isEmber }) {
  const f2 = BASE.f2 + jitter(rand, 0.01);
  const f4 = BASE.f4 + jitter(rand, 0.01);
  const p1 = BASE.p1 + jitter(rand, 0.18);
  const p2 = BASE.p2 + jitter(rand, 0.18);
  const p3 = BASE.p3 + jitter(rand, 0.18);
  const p4 = BASE.p4 + jitter(rand, 0.18);
  const d = Math.max(0.0006, BASE.d + jitter(rand, 0.0007));

  const scale = scaleBase - spread * scaleRange + jitter(rand, scaleRange * 0.06);
  // Rotation is spread with the golden angle rather than tied to `spread`,
  // so rings of every size land at different angles instead of clustering
  // along one side of the field.
  const rotationBase = (index * GOLDEN_ANGLE) % (Math.PI * 2) + jitter(rand, 0.05);

  // Motion is expressed as "rotations per --drift-duration token", not a
  // raw rad/ms rate, so the CSS motion token actually controls speed.
  // mountGuilloche() converts this to an angular rate once it knows the
  // live drift-duration value.
  const driftCyclesPerDuration = 0.12 + rand() * 0.35;
  const driftSign = rand() < 0.5 ? -1 : 1;

  const points = new Float32Array((sampleCount + 1) * 2);
  for (let s = 0; s <= sampleCount; s++) {
    const t = (s / sampleCount) * tmax;
    const e = Math.exp(-d * t);
    const x = (Math.sin(BASE.f1 * t + p1) + Math.sin(f2 * t + p2)) * 0.5 * e;
    const y = (Math.sin(BASE.f3 * t + p3) + Math.sin(f4 * t + p4)) * 0.5 * e;
    points[s * 2] = x;
    points[s * 2 + 1] = y;
  }

  return { points, scale, rotationBase, driftCyclesPerDuration, driftSign, isEmber };
}

function createGuillocheModel({ seed = 133769, viewport = { width: 1280, height: 800 }, quality } = {}) {
  const tier = quality && QUALITY_TIERS[quality] ? quality : tierFor(viewport.width);
  const { curveCount, sampleCount, emberCount, emberSampleCount } = QUALITY_TIERS[tier];
  const rand = mulberry32(seed);

  const curves = [];

  // Silver web: a concentric family of richly-detailed curves, outer curves
  // near full scale shrinking toward the centre — reads as an engine-turned
  // engraving rather than a single overlapping tangle of same-size lines.
  for (let i = 0; i < curveCount; i++) {
    const spread = curveCount <= 1 ? 0 : i / (curveCount - 1); // 0 (outer) -> 1 (inner)
    curves.push(
      buildCurve(rand, {
        sampleCount,
        tmax: TMAX,
        spread,
        scaleBase: 1.0,
        scaleRange: 0.5,
        index: i,
        isEmber: false,
      })
    );
  }

  // Ember accent: separate, much shorter/smaller curves (own tmax + sample
  // count) so the one permitted colour event stays a delicate concentrated
  // point rather than a solid painted disc.
  for (let i = 0; i < emberCount; i++) {
    const spread = emberCount <= 1 ? 0 : i / (emberCount - 1);
    curves.push(
      buildCurve(rand, {
        sampleCount: emberSampleCount,
        tmax: TMAX_EMBER,
        spread,
        scaleBase: 0.24,
        scaleRange: 0.1,
        index: curveCount + i,
        isEmber: true,
      })
    );
  }

  return { seed, tier, curveCount, sampleCount, curves };
}

// ---------------------------------------------------------------------
// rendering — browser-only half. Builds cached Path2D geometry once per
// model and repaints per tick using only cheap ctx transforms.
// ---------------------------------------------------------------------

// Calm neutral fallback so the field never looks broken if mounted before
// Slice C's Cape Town colour layer supplies a live theme.
const DEFAULT_THEME = Object.freeze({ h: 18, s: 55, l: 48 });

const LINE_COLOR_OUTER = 'rgba(236, 234, 230, 0.14)';
const LINE_COLOR_INNER = 'rgba(236, 234, 230, 0.22)';

const DEFAULT_DRIFT_DURATION_MS = 240000; // matches --drift-duration fallback

function buildPaths(model, driftDurationMs) {
  return model.curves.map((curve) => {
    const path = new Path2D();
    const { points } = curve;
    const sampleCount = points.length / 2 - 1;
    for (let s = 0; s <= sampleCount; s++) {
      const x = points[s * 2];
      const y = points[s * 2 + 1];
      if (s === 0) path.moveTo(x, y);
      else path.lineTo(x, y);
    }
    const driftRate = (curve.driftCyclesPerDuration * curve.driftSign * 2 * Math.PI) / driftDurationMs;
    return {
      path,
      scale: curve.scale,
      rotationBase: curve.rotationBase,
      driftRate,
      isEmber: curve.isEmber,
    };
  });
}

/**
 * Mounts a live guilloché field on `canvas`. Returns a controller with
 * resize/pause/resume/setTheme/destroy. Never throws for ordinary inputs
 * except when the 2d context truly cannot be created — callers (landing.js)
 * are expected to wrap this in try/catch and fall back to the static
 * placeholder on any failure.
 */
function mountGuilloche(canvas, { model, theme = DEFAULT_THEME, motion = {} } = {}) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('guilloche: 2d context unavailable');

  const reducedMotion = !!motion.reduced;
  const driftDurationMs = Number(motion.driftDuration) > 0 ? Number(motion.driftDuration) : DEFAULT_DRIFT_DURATION_MS;

  let currentModel = model;
  let paths = buildPaths(currentModel, driftDurationMs);
  let currentTheme = { ...DEFAULT_THEME, ...theme };

  // discStrength (see assets/js/hero-intensity.js) -- 1 is the full resting
  // appearance this controller has always drawn; landing.js drives this
  // down toward hero-intensity.js's DISC_FLOOR as the pointer/keyboard
  // engages a wing, and back up as it returns toward the disc/idle. Applied
  // purely as a per-frame alpha scale in draw() below -- never reallocates
  // geometry, never changes curveCount/sampleCount.
  let strength = 1;

  let W = 0;
  let H = 0;
  let R = 0;

  let rafId = null;
  let paused = false;
  let destroyed = false;
  let startTime = null;
  let elapsedAccum = 0;

  function applySize(viewport) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, viewport.width);
    H = Math.max(1, viewport.height);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    R = Math.min(W, H) * 0.42;
  }

  function currentElapsed() {
    if (reducedMotion || startTime === null) return 0;
    return paused ? elapsedAccum : performance.now() - startTime;
  }

  function draw(elapsedMs) {
    ctx.clearRect(0, 0, W, H);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const emberColor = `hsl(${currentTheme.h} ${currentTheme.s}% ${currentTheme.l}%)`;

    // Web lines fade toward a calm floor as strength drops but never below
    // it ("fading toward calm, never vanishing abruptly" -- the disc's own
    // hero-intensity.js floor never reaches 0 either). The ember colour
    // event recedes all the way toward 0 alpha so the extremes read as pure
    // achromatic texture with no colour at all.
    const webAlphaScale = 0.28 + 0.72 * strength;
    const emberAlphaScale = strength;

    for (const c of paths) {
      const radius = R * c.scale;
      if (radius <= 0) continue;
      const drift = reducedMotion ? 0 : c.driftRate * elapsedMs;
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.rotate(c.rotationBase + drift);
      ctx.scale(radius, radius);
      ctx.lineWidth = (c.isEmber ? 1.1 : 0.75) / radius;
      ctx.globalAlpha = c.isEmber ? 0.55 * emberAlphaScale : webAlphaScale;
      ctx.strokeStyle = c.isEmber ? emberColor : c.scale > 0.7 ? LINE_COLOR_OUTER : LINE_COLOR_INNER;
      ctx.stroke(c.path);
      ctx.restore();
    }
  }

  function loop(now) {
    if (destroyed || paused) return;
    if (startTime === null) startTime = now;
    draw(now - startTime);
    rafId = requestAnimationFrame(loop);
  }

  function resize(viewport) {
    if (destroyed) return;
    const nextTier = tierFor(viewport.width);
    applySize(viewport);
    if (nextTier !== currentModel.tier) {
      currentModel = createGuillocheModel({ seed: currentModel.seed, viewport, quality: nextTier });
      paths = buildPaths(currentModel, driftDurationMs);
    }
    draw(currentElapsed());
  }

  function pause() {
    if (paused || destroyed) return;
    paused = true;
    if (startTime !== null) elapsedAccum = performance.now() - startTime;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function resume() {
    if (destroyed || reducedMotion || !paused) return;
    paused = false;
    startTime = performance.now() - elapsedAccum;
    rafId = requestAnimationFrame(loop);
  }

  function setTheme(nextTheme) {
    currentTheme = { ...currentTheme, ...nextTheme };
    if (reducedMotion || paused || rafId === null) draw(currentElapsed());
  }

  // Same seam/pattern as setTheme() above: cheap per-frame state, no
  // geometry rebuild, and an immediate redraw only when the loop isn't
  // already about to paint a frame on its own (paused, reduced motion, or
  // not yet started).
  function setStrength(nextStrength) {
    const clamped = Math.max(0, Math.min(1, Number(nextStrength)));
    if (clamped === strength) return;
    strength = clamped;
    if (reducedMotion || paused || rafId === null) draw(currentElapsed());
  }

  function destroy() {
    destroyed = true;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  applySize({
    width: canvas.clientWidth || (model.tier === 'narrow' ? 360 : 1280),
    height: canvas.clientHeight || (model.tier === 'narrow' ? 480 : 800),
  });
  // First frame renders immediately and fully-formed (no progressive
  // reveal): this is also exactly what prefers-reduced-motion shows forever.
  draw(0);
  if (!reducedMotion) {
    rafId = requestAnimationFrame(loop);
  }

  return { resize, pause, resume, setTheme, setStrength, destroy };
}

export { mulberry32, createGuillocheModel, mountGuilloche, tierFor, NARROW_BREAKPOINT };
