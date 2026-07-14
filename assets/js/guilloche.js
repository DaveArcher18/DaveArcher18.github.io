/*
  assets/js/guilloche.js — deterministic engine-turned guilloché disc

  Renders a CARVED fan-scale guilloché (rose-engine family: radial sectors
  of nested scalloped arcs, after the engraved watch-dial reference David
  supplied) into a coloured material disc — grooves drawn as paired
  shadow/highlight strokes, wedge-level light play across sectors, a soft
  self-fading rim. The disc itself is the page's single colour event; the
  hue/sat/light come from outside (Cape Town solar layer) via setTheme().

  Responsibilities stay deliberately separate:
    - geometry/seed parameters  -> createGuillocheModel()  (pure, no canvas/DOM)
    - line/material rendering   -> mountGuilloche() paint()
    - motion parameters         -> mountGuilloche() motion option
    - semantic colour input     -> mountGuilloche() theme option / setTheme()
    - viewport/quality adaption -> tierFor() + controller.resize()

  createGuillocheModel({seed, viewport, quality}) is pure and deterministic:
  the same seed + viewport + quality always produces the same ring data, and
  it never calls Math.random — only mulberry32(seed). No canvas/DOM
  dependency; safe from plain Node.

  Motion has two layers:
    1. An engrave-in reveal on mount — rings are cut in from the centre
       outward, each sweeping around the disc like a rose-engine pass
       (REVEAL_MS total, skipped entirely under prefers-reduced-motion).
    2. A persistent, near-imperceptible light drift afterwards — the lighting
       angle creeps (one revolution per --drift-duration), so the wedge
       shading and groove highlights slowly turn forever. Its rate scales
       with discStrength, so "up and to the middle" genuinely strengthens
       the animation while an engaged wing nearly stills it.

  Steady-state cost stays tiny: the full carved disc is painted into an
  offscreen layer only when its inputs (quantized light angle, strength,
  theme, size, reveal progress) actually change; every other frame is one
  drawImage blit.
*/

// ---------------------------------------------------------------------
// seeded PRNG — mulberry32. Deterministic, fast, no external dependency.
// Used ONLY for tightly-bounded micro-variation between rings (hand-cut
// warmth); never for anything that would make the disc non-reproducible.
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
// viewports get a lighter disc (fewer rings/sectors, fewer samples).
const NARROW_BREAKPOINT = 640;

// Per-pattern quality tiers. Every pattern defines its own densities: the
// engine's cost scales with strokes × samples, so narrow viewports always
// get a lighter cut of the same plate.
const QUALITY_TIERS = {
  'fan-scale': {
    desktop: { sectorCount: 18, ringCount: 33, samplesPerSector: 70 },
    narrow: { sectorCount: 14, ringCount: 22, samplesPerSector: 50 },
  },
  barleycorn: {
    desktop: { sectorCount: 26, ringCount: 36, samplesPerSector: 44 },
    narrow: { sectorCount: 18, ringCount: 24, samplesPerSector: 32 },
  },
  flamme: {
    desktop: { waveCount: 44, ringCount: 34, samplesPerRev: 1500 },
    narrow: { waveCount: 32, ringCount: 22, samplesPerRev: 900 },
  },
  'clous-de-paris': {
    desktop: { linesPerFamily: 29, samplesPerLine: 2 },
    narrow: { linesPerFamily: 19, samplesPerLine: 2 },
  },
};

const PATTERN_IDS = Object.keys(QUALITY_TIERS);
const DEFAULT_PATTERN = 'fan-scale';

function tierFor(viewportWidth) {
  return viewportWidth <= NARROW_BREAKPOINT ? 'narrow' : 'desktop';
}

// ---------------------------------------------------------------------
// pattern geometry — engine-turned families, each a pure builder from a
// seeded PRNG to a list of unit-space strokes. All four are real guilloché
// vocabulary: fan-scale/barleycorn/flamme come off a rose engine (circular
// work), clous de Paris off a straight-line engine (crossed grooves).
// ---------------------------------------------------------------------

const RADIUS_INNER = 0.055;
const RADIUS_OUTER = 0.97;
const RADIUS_POWER = 0.92; // <1 packs rings slightly tighter toward centre
const BULGE_FRACTION = 0.72; // scallop apex reach, as a fraction of ring gap

// Shared helper: trace one closed ring whose radius is modulated by
// `profile(theta, sampleIndex)`, accumulating true path length.
function traceRing({ sampleCount, radiusAt }) {
  const points = new Float32Array((sampleCount + 1) * 2);
  let pathLength = 0;
  let prevX = 0;
  let prevY = 0;
  for (let s = 0; s <= sampleCount; s++) {
    const theta = (s / sampleCount) * Math.PI * 2;
    const rho = radiusAt(theta, s);
    const x = rho * Math.cos(theta);
    const y = rho * Math.sin(theta);
    points[s * 2] = x;
    points[s * 2 + 1] = y;
    if (s > 0) pathLength += Math.hypot(x - prevX, y - prevY);
    prevX = x;
    prevY = y;
  }
  return { points, pathLength };
}

// Evenly-spaced ring radii shared by the three circular patterns.
function ringRadii(ringCount) {
  const radii = [];
  for (let k = 0; k < ringCount; k++) {
    const t0 = ringCount <= 1 ? 0 : k / (ringCount - 1);
    const t1 = ringCount <= 1 ? 1 : Math.min(1, (k + 1) / (ringCount - 1));
    const base = RADIUS_INNER + (RADIUS_OUTER - RADIUS_INNER) * Math.pow(t0, RADIUS_POWER);
    const next = RADIUS_INNER + (RADIUS_OUTER - RADIUS_INNER) * Math.pow(t1, RADIUS_POWER);
    radii.push({ base, gap: Math.max(0.004, next - base) });
  }
  return radii;
}

// Fan scale ("écailles") — nested scallop rows whose cusps align radially
// into crisp wedge seams (after the engraved-dial reference this engine
// was built from). Jitter stays tiny throughout all builders: engine
// turning is machine-precise, and this audience can tell.
function buildFanScale(rand, params) {
  const { sectorCount, ringCount, samplesPerSector } = params;
  return ringRadii(ringCount).map(({ base, gap }) => {
    const bulge = gap * BULGE_FRACTION * (1 + jitter(rand, 0.015));
    const radius = base + jitter(rand, gap * 0.04);
    const sampleCount = sectorCount * samplesPerSector;
    return traceRing({
      sampleCount,
      radiusAt: (theta, s) => {
        const u = (s % samplesPerSector) / samplesPerSector;
        return radius + bulge * Math.sin(Math.PI * u);
      },
    });
  });
}

// Grain d'orge (barleycorn) — rows of sharper crescent grains, each row
// advanced half a sector so the grains interlock like kernels (after the
// red chiming-watch platine in the dial studies).
function buildBarleycorn(rand, params) {
  const { sectorCount, ringCount, samplesPerSector } = params;
  return ringRadii(ringCount).map(({ base, gap }, k) => {
    const bulge = gap * 0.8 * (1 + jitter(rand, 0.015));
    const radius = base + jitter(rand, gap * 0.03);
    const rowShift = (k % 2) * 0.5; // the half-step that makes it barleycorn
    const sampleCount = sectorCount * samplesPerSector;
    return traceRing({
      sampleCount,
      radiusAt: (theta, s) => {
        const u = (s / samplesPerSector + rowShift) % 1;
        // ^1.5 sharpens the crescent into a grain rather than a soft wave.
        return radius + bulge * Math.pow(Math.sin(Math.PI * u), 1.5);
      },
    });
  });
}

// Flamme — one wave traced over turning rings, every pass in phase with
// the last, so the crests stack into columns that appear to radiate (after
// the gold radiating-wave dial in the studies). Nothing radiates: it is
// interference between circles.
function buildFlamme(rand, params) {
  const { waveCount, ringCount, samplesPerRev } = params;
  const phase0 = jitter(rand, Math.PI); // whole-plate rotation, still deterministic
  return ringRadii(ringCount).map(({ base, gap }, k) => {
    const t = ringCount <= 1 ? 0 : k / (ringCount - 1);
    const amplitude = gap * (0.35 + 0.55 * t) * (1 + jitter(rand, 0.02));
    const radius = base + jitter(rand, gap * 0.03);
    const phase = phase0 + jitter(rand, 0.015);
    return traceRing({
      sampleCount: samplesPerRev,
      radiusAt: (theta) => radius + amplitude * Math.sin(waveCount * theta + phase),
    });
  });
}

// Clous de Paris (hobnail) — two crossed families of straight parallel
// grooves off the straight-line engine; the uncut squares between them
// read as tiny pyramids once the shadow/highlight pairing lands. Strokes
// are ordered by distance from centre so the engrave-in reveal still grows
// outward from the middle.
function buildClousDeParis(rand, params) {
  const { linesPerFamily } = params;
  const strokes = [];
  const familyAngles = [Math.PI / 4, -Math.PI / 4];
  for (const angle of familyAngles) {
    const ux = Math.cos(angle);
    const uy = Math.sin(angle);
    const nx = -uy;
    const ny = ux;
    for (let i = 0; i < linesPerFamily; i++) {
      const t = linesPerFamily <= 1 ? 0.5 : i / (linesPerFamily - 1);
      const d = (t * 2 - 1) * RADIUS_OUTER * 0.985 + jitter(rand, 0.0015);
      const half = Math.sqrt(Math.max(0, RADIUS_OUTER * RADIUS_OUTER - d * d));
      if (half < 0.02) continue;
      const points = new Float32Array(4);
      points[0] = nx * d - ux * half;
      points[1] = ny * d - uy * half;
      points[2] = nx * d + ux * half;
      points[3] = ny * d + uy * half;
      strokes.push({ points, pathLength: half * 2, centreDistance: Math.abs(d) });
    }
  }
  strokes.sort((a, b) => a.centreDistance - b.centreDistance);
  return strokes;
}

const PATTERN_BUILDERS = {
  'fan-scale': buildFanScale,
  barleycorn: buildBarleycorn,
  flamme: buildFlamme,
  'clous-de-paris': buildClousDeParis,
};

// Patterns whose scallop cusps align into radial columns get the faint
// machined seam hairlines; the others have no cusp columns to trace.
const PATTERNS_WITH_SEAMS = new Set(['fan-scale']);

/**
 * Pure geometry + seed model. No canvas, no DOM, no Date/performance calls —
 * deterministic given {seed, viewport, quality, pattern}. Safe to call from
 * plain Node for unit testing.
 *
 * Returns { seed, tier, pattern, sectorCount, strokes }, where each stroke
 * is { points: Float32Array, pathLength } in unit space (radii 0..1); the
 * renderer scales by the live pixel radius at draw time so ordinary resizes
 * never regenerate this data. Strokes are ordered centre-out — the
 * engrave-in reveal relies on that ordering.
 */
function createGuillocheModel({
  seed = 133769,
  viewport = { width: 1280, height: 800 },
  quality,
  pattern = DEFAULT_PATTERN,
} = {}) {
  const patternId = PATTERN_BUILDERS[pattern] ? pattern : DEFAULT_PATTERN;
  const tiers = QUALITY_TIERS[patternId];
  const tier = quality && tiers[quality] ? quality : tierFor(viewport.width);
  const params = tiers[tier];
  const rand = mulberry32(seed);

  const strokes = PATTERN_BUILDERS[patternId](rand, params);

  return {
    seed,
    tier,
    pattern: patternId,
    // Wedge light-play facets; patterns without a sector concept still get
    // a stable facet count for the lighting pass.
    sectorCount: params.sectorCount || 18,
    strokes,
  };
}

// ---------------------------------------------------------------------
// rendering — browser-only half.
// ---------------------------------------------------------------------

// Calm neutral fallback so the disc never looks broken if mounted before
// the Cape Town colour layer supplies a live theme.
const DEFAULT_THEME = Object.freeze({ h: 220, s: 40, l: 44 });

const DEFAULT_DRIFT_DURATION_MS = 240000; // matches --drift-duration fallback

// Engrave-in reveal: total duration, and the per-ring sweep window as a
// fraction of overall progress (ring k begins its cut at 0.75·k/(K-1) and
// completes over the following 0.25).
const REVEAL_MS = 4400;
const RING_SWEEP_WINDOW = 0.25;

// Base disc rotation so each ring's cut begins at 12 o'clock, not 3.
const START_ANGLE = -Math.PI / 2;

// Strength mapping (see assets/js/hero-intensity.js for the state space:
// floor 0.10, idle 0.82, ceiling 1.0). presence drives line/fill alpha;
// saturation drains faster than the linework so a fully-engaged wing leaves
// an achromatic ghost of the engraving, never a coloured one.
function presenceOf(strength) {
  return Math.max(0, Math.min(1, (strength - 0.1) / 0.9));
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function buildStrokePaths(model) {
  return model.strokes.map((stroke) => {
    const path = new Path2D();
    const { points } = stroke;
    const sampleCount = points.length / 2 - 1;
    for (let s = 0; s <= sampleCount; s++) {
      const x = points[s * 2];
      const y = points[s * 2 + 1];
      if (s === 0) path.moveTo(x, y);
      else path.lineTo(x, y);
    }
    return { path, pathLength: stroke.pathLength };
  });
}

// One Path2D of faint radial seam segments along the aligned scallop cusps.
// Only meaningful for patterns whose cusps actually align into columns
// (PATTERNS_WITH_SEAMS); returns null for the rest.
function buildSeamPath(model) {
  if (!PATTERNS_WITH_SEAMS.has(model.pattern)) return null;
  const path = new Path2D();
  for (let j = 0; j < model.sectorCount; j++) {
    const angle = (j / model.sectorCount) * Math.PI * 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    path.moveTo(cos * RADIUS_INNER, sin * RADIUS_INNER);
    path.lineTo(cos * RADIUS_OUTER, sin * RADIUS_OUTER);
  }
  return path;
}

// Annular wedge fills used for the per-sector light play.
function buildWedgePaths(model) {
  const wedges = [];
  const r0 = RADIUS_INNER * 0.9;
  const r1 = RADIUS_OUTER + 0.015;
  for (let j = 0; j < model.sectorCount; j++) {
    const a0 = (j / model.sectorCount) * Math.PI * 2;
    const a1 = ((j + 1) / model.sectorCount) * Math.PI * 2;
    const path = new Path2D();
    path.arc(0, 0, r1, a0, a1);
    path.arc(0, 0, r0, a1, a0, true);
    path.closePath();
    wedges.push({ path, midAngle: (a0 + a1) / 2 });
  }
  return wedges;
}

/**
 * Mounts a live carved guilloché disc on `canvas`. Returns a controller
 * with resize/pause/resume/setTheme/setStrength/destroy. Never throws for
 * ordinary inputs except when the 2d context truly cannot be created —
 * callers (landing.js) wrap this in try/catch and fall back to the static
 * placeholder on any failure.
 */
function mountGuilloche(canvas, { model, theme = DEFAULT_THEME, motion = {} } = {}) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('guilloche: 2d context unavailable');

  const reducedMotion = !!motion.reduced;
  const driftDurationMs = Number(motion.driftDuration) > 0 ? Number(motion.driftDuration) : DEFAULT_DRIFT_DURATION_MS;
  const lightRateBase = (Math.PI * 2) / driftDurationMs;

  let currentModel = model;
  let strokePaths = buildStrokePaths(currentModel);
  let seamPath = buildSeamPath(currentModel);
  let wedgePaths = buildWedgePaths(currentModel);
  let currentTheme = { ...DEFAULT_THEME, ...theme };

  // The engrave-in reveal is measured from this elapsed-time epoch so that
  // setPattern() can re-run the cut for the newly mounted plate.
  let revealEpochMs = 0;

  // discStrength from hero-intensity.js — floor 0.10, idle 0.82, max 1.
  // The instrument shell never calls setStrength, so it stays at full.
  let strength = 1;

  let W = 0;
  let H = 0;
  let R = 0;
  let dpr = 1;

  let rafId = null;
  let paused = false;
  let destroyed = false;
  let startTime = null;
  let elapsedAccum = 0;

  // Light angle is integrated (not derived from elapsed directly) because
  // its rate varies live with strength — the "vigor" channel.
  let lightAngle = Math.PI * 0.32;
  let lastElapsedMs = 0;

  // Offscreen layer: the carved disc is repainted only when one of these
  // quantized inputs changes; all other frames are a single blit.
  const layer = document.createElement('canvas');
  const layerCtx = layer.getContext('2d');
  let layerKey = '';

  function applySize(viewport) {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, viewport.width);
    H = Math.max(1, viewport.height);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    layer.width = canvas.width;
    layer.height = canvas.height;
    layerCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    R = Math.min(W, H) * 0.46;
    layerKey = '';
  }

  function currentElapsed() {
    if (startTime === null) return 0;
    return paused ? elapsedAccum : performance.now() - startTime;
  }

  function revealProgress(elapsedMs) {
    if (reducedMotion) return 1;
    return easeOutCubic(Math.max(0, Math.min(1, (elapsedMs - revealEpochMs) / REVEAL_MS)));
  }

  // Paints the full carved disc into the offscreen layer.
  function paintLayer(reveal) {
    const g = layerCtx;
    g.clearRect(0, 0, W, H);

    const presence = presenceOf(strength);
    const satScale = Math.pow(presence, 1.2);
    const lineAlpha = 0.18 + 0.82 * presence;
    const { h } = currentTheme;
    const s = currentTheme.s * satScale;
    const l = currentTheme.l;

    // Material appears early in the reveal, before the rings cut in.
    const fillIn = reducedMotion ? 1 : Math.max(0, Math.min(1, reveal / 0.3));
    const fillAlpha = (0.12 + 0.88 * presence) * fillIn;

    g.save();
    g.translate(W / 2, H / 2);

    // 1. Base material: radial gradient, lighter crown -> deeper rim, with
    //    its own soft alpha fade at the circumference (self-fading disc).
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, R);
    grad.addColorStop(0, `hsla(${h} ${s}% ${Math.min(94, l + 6)}% / ${fillAlpha})`);
    grad.addColorStop(0.5, `hsla(${h} ${s}% ${l}% / ${fillAlpha})`);
    grad.addColorStop(0.88, `hsla(${h} ${s}% ${Math.max(4, l - 12)}% / ${fillAlpha * 0.9})`);
    grad.addColorStop(1, `hsla(${h} ${s}% ${Math.max(4, l - 16)}% / 0)`);
    g.fillStyle = grad;
    g.beginPath();
    g.arc(0, 0, R, 0, Math.PI * 2);
    g.fill();

    g.rotate(START_ANGLE);
    g.scale(R, R);

    // 2. Wedge light play: each sector shades by its angle to the light.
    for (const w of wedgePaths) {
      const m = Math.cos(w.midAngle + START_ANGLE - lightAngle); // -1..1
      const a = 0.075 * Math.abs(m) * fillIn * (0.35 + 0.65 * presence);
      if (a < 0.004) continue;
      g.fillStyle = m > 0 ? `hsla(0 0% 100% / ${a})` : `hsla(0 0% 0% / ${a})`;
      g.fill(w.path);
    }

    // 3. Radial seams along the cusp columns — faint machined hairlines
    //    (only for patterns whose cusps align into columns).
    if (seamPath) {
      g.lineWidth = 0.6 / R;
      g.strokeStyle = `hsla(${h} ${s * 0.5}% ${Math.max(4, l - 24)}% / ${0.35 * lineAlpha * fillIn})`;
      g.stroke(seamPath);
    }

    // 4. The grooves: each stroke drawn twice — shadow away from the light,
    //    highlight toward it — so the cuts read as incised, not printed.
    const K = strokePaths.length;
    const off = 0.8 / R;
    const shadowX = -Math.cos(lightAngle) * off;
    const shadowY = -Math.sin(lightAngle) * off;
    const lightX = Math.cos(lightAngle) * off * 0.7;
    const lightY = Math.sin(lightAngle) * off * 0.7;
    const shadowStyle = `hsla(${h} ${s}% ${Math.max(3, l - 30)}% / ${0.78 * lineAlpha})`;
    const highlightStyle = `hsla(${h} ${Math.min(100, s * 0.75)}% ${Math.min(97, l + 30)}% / ${0.62 * lineAlpha})`;

    for (let k = 0; k < K; k++) {
      const stroke = strokePaths[k];
      let sweep = 1;
      if (reveal < 1) {
        const start = (0.75 * k) / Math.max(1, K - 1);
        sweep = Math.max(0, Math.min(1, (reveal - start) / RING_SWEEP_WINDOW));
        if (sweep <= 0) continue;
        if (sweep < 1) g.setLineDash([sweep * stroke.pathLength, stroke.pathLength]);
      }

      g.save();
      g.translate(shadowX, shadowY);
      g.lineWidth = 0.9 / R;
      g.strokeStyle = shadowStyle;
      g.stroke(stroke.path);
      g.restore();

      g.save();
      g.translate(lightX, lightY);
      g.lineWidth = 0.65 / R;
      g.strokeStyle = highlightStyle;
      g.stroke(stroke.path);
      g.restore();

      if (sweep < 1) g.setLineDash([]);
    }

    g.restore();
  }

  function paint(elapsedMs) {
    // Integrate the light angle: its rate scales with strength ("vigor"),
    // so up-and-centred visibly quickens the turning while an engaged wing
    // nearly stills it. dt is clamped so a background tab resuming after
    // hours doesn't produce one giant jump.
    const dt = Math.max(0, Math.min(1000, elapsedMs - lastElapsedMs));
    lastElapsedMs = elapsedMs;
    if (!reducedMotion) {
      lightAngle += dt * lightRateBase * (0.35 + 0.65 * strength);
    }

    const reveal = revealProgress(elapsedMs);

    // Quantized repaint key: while this is stable, frames are pure blits.
    const key = [
      reveal < 1 ? elapsedMs.toFixed(0) : 'done',
      Math.round(lightAngle / 0.013),
      Math.round(strength * 250),
      currentTheme.h,
      currentTheme.s,
      currentTheme.l,
      W,
      H,
    ].join('|');

    if (key !== layerKey) {
      paintLayer(reveal);
      layerKey = key;
    }

    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(layer, 0, 0, layer.width, layer.height, 0, 0, W, H);
  }

  function loop(now) {
    if (destroyed || paused) return;
    if (startTime === null) startTime = now;
    paint(now - startTime);
    rafId = requestAnimationFrame(loop);
  }

  function redrawNow() {
    paint(currentElapsed());
  }

  function resize(viewport) {
    if (destroyed) return;
    const nextTier = tierFor(viewport.width);
    if (nextTier !== currentModel.tier) {
      currentModel = createGuillocheModel({
        seed: currentModel.seed,
        viewport,
        quality: nextTier,
        pattern: currentModel.pattern,
      });
      strokePaths = buildStrokePaths(currentModel);
      seamPath = buildSeamPath(currentModel);
      wedgePaths = buildWedgePaths(currentModel);
    }
    applySize(viewport);
    redrawNow();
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
    if (reducedMotion || paused || rafId === null) redrawNow();
  }

  function setStrength(nextStrength) {
    const clamped = Math.max(0, Math.min(1, Number(nextStrength)));
    if (clamped === strength) return;
    strength = clamped;
    if (reducedMotion || paused || rafId === null) redrawNow();
  }

  // Re-cuts the plate as a different pattern: rebuild the geometry at the
  // current size/tier and re-run the engrave-in reveal from now (skipped,
  // as always, under reduced motion — the finished plate appears at once).
  function setPattern(nextPattern) {
    if (destroyed || !PATTERN_BUILDERS[nextPattern] || nextPattern === currentModel.pattern) return;
    currentModel = createGuillocheModel({
      seed: currentModel.seed,
      viewport: { width: W, height: H },
      quality: currentModel.tier,
      pattern: nextPattern,
    });
    strokePaths = buildStrokePaths(currentModel);
    seamPath = buildSeamPath(currentModel);
    wedgePaths = buildWedgePaths(currentModel);
    revealEpochMs = currentElapsed();
    layerKey = '';
    if (reducedMotion || paused || rafId === null) redrawNow();
  }

  function getPattern() {
    return currentModel.pattern;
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

  if (reducedMotion) {
    // One finished static plate — the reveal is skipped entirely, exactly
    // what prefers-reduced-motion shows forever.
    paint(REVEAL_MS);
  } else {
    paint(0);
    rafId = requestAnimationFrame(loop);
  }

  return { resize, pause, resume, setTheme, setStrength, setPattern, getPattern, destroy };
}

export { mulberry32, createGuillocheModel, mountGuilloche, tierFor, NARROW_BREAKPOINT, PATTERN_IDS, DEFAULT_PATTERN };
