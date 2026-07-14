/*
  assets/js/landing.js — Slice B/C: enhancement orchestration / lifecycle glue

  Thin bootstrap only. All DOM wiring for the field lives here so
  assets/js/guilloche.js can stay canvas/model-only and assets/js/cape-town-
  time.js can stay a pure calculation module:
    - detects prefers-reduced-motion and document.visibilityState;
    - mounts the guilloché controller on DOMContentLoaded;
    - replaces the Slice A static placeholder with the live <canvas> ONLY
      once mounting succeeds — any failure leaves the static placeholder
      fully intact and inserts no canvas at all;
    - debounces resize instead of rebuilding geometry on every event;
    - pauses/resumes the animation loop on visibilitychange;
    - lowers curve/sample count on narrow viewports (guilloche.js decides
      the actual tier; this file just reports viewport size);
    - (Slice C) computes the Cape Town solar-time colour event and writes it
      to the --event-h/--event-s/--event-l custom properties on :root, and
      hands the same numbers to the guilloché controller's setTheme() so the
      one permitted colour accent inside the field always matches the CSS
      layer. The renderer/geometry stay completely unaware of Cape Town or
      calendars — they only ever see three plain HSL numbers.
*/

import { createGuillocheModel, mountGuilloche, PATTERN_IDS, DEFAULT_PATTERN } from './guilloche.js';
import { getCapeTownCivilDate, getApparentSolarPhase, getCapeTownClock } from './cape-town-time.js';
import { computeHeroIntensities } from './hero-intensity.js';

// Fixed seed — never randomized per load. The field must be exactly
// reproducible for a given seed + viewport + theme/time input.
const FIELD_SEED = 133769;

const RESIZE_DEBOUNCE_MS = 180;

function readDriftDurationMs() {
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--drift-duration').trim();
  const seconds = parseFloat(raw);
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 380000;
}

// ---------------------------------------------------------------------
// Cape Town solar-time colour layer — wide solar gamut
//
// The disc's material colour sweeps a full day-arc: deep blue at apparent
// solar midnight, through violet-rose at the dawn/dusk shoulders, to gold
// at apparent solar noon — deliberately routed around the green quadrant of
// the wheel (blue -> violet -> rose -> gold), the way a sky actually
// transits. Still ONE hue at any moment, still the page's single colour
// event, and still almost imperceptible within a visit: the hue moves less
// than half a degree per five-minute update. Only hours and return visits
// make the difference legible.
//
// Weekdays read cooler, tauter, more machined: a cooler lean and slightly
// lower saturation, with faster drift pacing. Weekends read warmer, slower,
// more textile. The pacing difference is expressed purely through the
// existing --drift-duration timing token (read once per page load by
// readDriftDurationMs() above) — never through a second colour.
// ---------------------------------------------------------------------

const THEME_UPDATE_INTERVAL_MS = 5 * 60 * 1000; // coarse; never per animation frame

// Hue endpoints of the day arc. Noon gold sits at 42; midnight blue at 228,
// reached by travelling DOWN through rose (~350) and violet (~315) — i.e.
// 42 - 174 ≡ 228 (mod 360) — so the path never crosses green.
const HUE_NOON = 42;
const HUE_SPAN = 174;

const WEEKDAY_MODE = {
  hueOffset: -6, // cooler lean along the same arc: tauter, machined
  saturationOffset: -4,
  driftDurationMs: 320000, // a little tauter/faster than the neutral default
};

const WEEKEND_MODE = {
  hueOffset: 6, // warmer lean: same arc, more textile
  saturationOffset: 2,
  driftDurationMs: 460000, // a little slower/looser than the neutral default
};

/**
 * Pure-ish (only reads Date.now() via its argument) mapping from a UTC
 * instant to the disc's material HSL + drift pacing. Delegates all
 * calendar/solar math to cape-town-time.js; this function only combines
 * those outputs into one colour + timing token.
 */
function computeCapeTownTheme(nowUtcMs) {
  const civil = getCapeTownCivilDate(nowUtcMs);
  const phase = getApparentSolarPhase(nowUtcMs);
  const mode = civil.isWeekend ? WEEKEND_MODE : WEEKDAY_MODE;

  // u: 0 at apparent solar noon -> 1 at apparent solar midnight, moving
  // smoothly (cosine) so the shoulders linger at the violet-rose transit.
  const swing = Math.cos((phase - 0.5) * 2 * Math.PI); // 1 noon, -1 midnight
  const u = (1 - swing) / 2;

  const hue = (((HUE_NOON - HUE_SPAN * u + mode.hueOffset) % 360) + 360) % 360;
  // Saturation stays modest all day, with a slight lift at the dawn/dusk
  // shoulders (the rose transit) and the mode's weekday/weekend lean.
  const saturation = 46 - 4 * u + 6 * Math.sin(Math.PI * u) + mode.saturationOffset;
  // Brighter material at noon, deeper at night.
  const lightness = 54 - 14 * u;

  return {
    h: Math.round(hue * 10) / 10,
    s: Math.round(saturation * 10) / 10,
    l: Math.round(lightness * 10) / 10,
    driftDurationMs: mode.driftDurationMs,
    isWeekend: civil.isWeekend,
  };
}

function applyThemeToRoot(theme) {
  const root = document.documentElement;
  root.style.setProperty('--event-h', String(theme.h));
  root.style.setProperty('--event-s', `${theme.s}%`);
  root.style.setProperty('--event-l', `${theme.l}%`);
}

// Holds the live controller (if any) so the coarse interval below can push
// colour updates into the canvas without landing.js reaching into
// guilloche.js internals or initField()'s closure.
let activeController = null;

// Applied once, synchronously, before initField() ever runs — this is what
// lets readDriftDurationMs() (called at mount time) pick up the correct
// weekday/weekend pacing for the whole session with no extra plumbing.
// (Drift duration is intentionally NOT touched again by the interval below:
// per-curve drift rate is baked into the model once at mount, and re-tuning
// motion pacing mid-visit would be a far more conspicuous change than the
// slow colour drift the spec actually asks for.)
const initialCapeTownTheme = computeCapeTownTheme(Date.now());
applyThemeToRoot(initialCapeTownTheme);
document.documentElement.style.setProperty('--drift-duration', `${initialCapeTownTheme.driftDurationMs / 1000}s`);

function scheduleThemeUpdates() {
  window.setInterval(() => {
    const theme = computeCapeTownTheme(Date.now());
    applyThemeToRoot(theme);
    if (activeController) activeController.setTheme({ h: theme.h, s: theme.s, l: theme.l });
  }, THEME_UPDATE_INTERVAL_MS);
}

scheduleThemeUpdates();

function stageViewport(stage) {
  const rect = stage.getBoundingClientRect();
  return { width: Math.max(1, Math.round(rect.width)), height: Math.max(1, Math.round(rect.height)) };
}

function initField() {
  const stage = document.querySelector('.field-stage');
  if (!stage) return;

  // index.html now nests the field inside a dedicated .field-disc region
  // (one of three hero siblings — see landing.css); the instrument shell
  // (instruments/guilloche/) has no such wrapper and stays the whole
  // .field-stage, exactly as before. Falling back to stage keeps that page
  // unaffected by the vestibule's hero rework.
  const discRegion = stage.querySelector('.field-disc') || stage;

  const placeholder = discRegion.querySelector('.field-placeholder');

  const reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  let controller = null;
  let canvas = null;

  try {
    const viewport = stageViewport(discRegion);

    canvas = document.createElement('canvas');
    canvas.className = 'field-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    // discRegion (.field-disc, or .field-stage on the instrument shell)
    // remains the ONLY interactive target for this region; the canvas
    // never receives a click/keyboard handler.
    discRegion.appendChild(canvas);

    const model = createGuillocheModel({ seed: FIELD_SEED, viewport, pattern: DEFAULT_PATTERN });
    controller = mountGuilloche(canvas, {
      model,
      // Seed the canvas ember with the same Cape Town colour already applied
      // to :root above, so the first frame never shows the neutral
      // guilloche.js fallback while waiting for the next interval tick.
      theme: { h: initialCapeTownTheme.h, s: initialCapeTownTheme.s, l: initialCapeTownTheme.l },
      motion: { reduced: reducedMotion, driftDuration: readDriftDurationMs() },
      // Watch furniture (hands at live Cape Town time, case, crystal) —
      // study page only, declared via data-furniture on its .field-stage.
      // The vestibule's stage carries no attribute: bare plate, always.
      furniture: stage.dataset.furniture === 'watch' ? makeWatchFurniture() : null,
    });
    controller.resize(viewport);
    activeController = controller;

    // Only now, with a working controller in hand, hide the static
    // placeholder — it is never removed from the DOM, only hidden, so a
    // later destroy() could in principle restore it.
    if (placeholder) placeholder.style.display = 'none';

    let resizeTimer = null;
    window.addEventListener('resize', () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        controller.resize(stageViewport(discRegion));
      }, RESIZE_DEBOUNCE_MS);
    });

    document.addEventListener('visibilitychange', () => {
      if (!controller) return;
      if (document.hidden) controller.pause();
      else controller.resume();
    });

    initPatternSwitcher(controller);
    initFurnitureSwitcher(controller);
  } catch (err) {
    // Any failure (unsupported canvas, thrown geometry error, etc.) leaves
    // the Slice A static achromatic placeholder fully intact — never a
    // broken or partially-drawn canvas.
    if (controller) {
      try {
        controller.destroy();
      } catch (_) {
        /* already broken; nothing more to clean up */
      }
    }
    if (activeController === controller) activeController = null;
    if (canvas && canvas.parentNode) canvas.parentNode.removeChild(canvas);
    if (placeholder) placeholder.style.display = '';
  }
}

// ---------------------------------------------------------------------
// Pattern switcher — study page only
//
// The instrument shell carries an empty [data-pattern-switcher] container;
// this fills it with real <button>s once (and only once) a live controller
// exists. Injected by JS on purpose: with scripts disabled the container
// stays empty, so the no-JS page never shows dead controls.
// ---------------------------------------------------------------------

const PATTERN_LABELS = {
  'fan-scale': 'Fan scale',
  barleycorn: "Grain d'orge",
  flamme: 'Flamme',
  'clous-de-paris': 'Clous de Paris',
};

function initPatternSwitcher(controller) {
  const host = document.querySelector('[data-pattern-switcher]');
  if (!host) return;

  const buttons = new Map();

  function select(pattern) {
    controller.setPattern(pattern);
    const active = controller.getPattern();
    for (const [id, button] of buttons) {
      button.setAttribute('aria-pressed', id === active ? 'true' : 'false');
    }
  }

  for (const id of PATTERN_IDS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pattern-switch';
    button.textContent = PATTERN_LABELS[id] || id;
    button.setAttribute('aria-pressed', id === controller.getPattern() ? 'true' : 'false');
    button.addEventListener('click', () => select(id));
    buttons.set(id, button);
    host.appendChild(button);
  }

  host.removeAttribute('hidden');
}

// The furniture bundle handed to guilloche.js: live Cape Town wall-clock
// time for the hands (never the visitor's timezone — the watch shows the
// studio's time), plus the rendition spec extracted from the reference
// dial (see skills/watch-spec-extraction and assets/watch-specs/).
function makeWatchFurniture() {
  return {
    getTime: () => getCapeTownClock(Date.now()),
    spec: { hands: 'dauphine', case: 'polished-round', crystal: 'domed-low-glare' },
  };
}

// Bare plate / cased watch toggle — same JS-injected, no-dead-controls
// discipline as the pattern switcher above.
function initFurnitureSwitcher(controller) {
  const host = document.querySelector('[data-furniture-switcher]');
  if (!host) return;

  const OPTIONS = [
    { id: 'plate', label: 'Bare plate' },
    { id: 'watch', label: 'Cased watch' },
  ];
  const buttons = new Map();

  function select(id) {
    controller.setFurniture(id === 'watch' ? makeWatchFurniture() : null);
    const active = controller.hasFurniture() ? 'watch' : 'plate';
    for (const [optionId, button] of buttons) {
      button.setAttribute('aria-pressed', optionId === active ? 'true' : 'false');
    }
  }

  const current = controller.hasFurniture() ? 'watch' : 'plate';
  for (const option of OPTIONS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pattern-switch';
    button.textContent = option.label;
    button.setAttribute('aria-pressed', option.id === current ? 'true' : 'false');
    button.addEventListener('click', () => select(option.id));
    buttons.set(option.id, button);
    host.appendChild(button);
  }

  host.removeAttribute('hidden');
}

// ---------------------------------------------------------------------
// Pointer/keyboard-driven hero intensity
//
// Wires computeHeroIntensities() (assets/js/hero-intensity.js -- one pure
// function, no DOM inside it) to the three always-present hero regions:
//   - --ai-strength / --maths-strength custom properties for the two CSS
//     texture columns (landing.css reads them via `opacity: var(...)`);
//   - guilloche.js controller.setStrength(discStrength) for the canvas's
//     own line-alpha/ember fade (see guilloche.js draw()).
//
// Only .field-stage pages that actually have a .field-disc wing layout
// (index.html) get this wiring -- the instrument shell
// (instruments/guilloche/) has a bare .field-stage with no wings/columns
// at all, so it intentionally keeps the controller's default strength (1,
// full resting appearance) untouched.
// ---------------------------------------------------------------------

// Per-sampled-frame smoothing factor for the eased cross-fade between
// intensity states (pointer moving, or a keyboard-focus snap landing).
// Under reduced motion this is bypassed entirely -- rendered jumps straight
// to the target value every sample, i.e. an instant snap, never a tween.
// Halved from its first tuning: the cross-fade should feel like light
// moving across a room, not a UI transition.
const INTENSITY_LERP = 0.09;
const INTENSITY_EPSILON = 0.002;

function lerp(from, to, t) {
  return from + (to - from) * t;
}

function initHeroIntensity() {
  const stage = document.querySelector('.field-stage');
  if (!stage) return;

  const discLink = stage.querySelector('.field-disc');
  const mathsLink = stage.querySelector('.field-column--maths');
  const aiLink = stage.querySelector('.field-column--ai');
  // No disc region at all (e.g. the instrument shell's bare .field-stage) --
  // nothing for this pointer/keyboard engine to drive: bail out and leave
  // the guilloché controller at its untouched default (full) strength.
  if (!discLink) return;

  const root = document.documentElement;
  const reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // Idle defaults mirror hero-intensity.js's own IDLE_RESULT exactly. The
  // disc rests at 0.82 — below its up-and-centred ceiling of 1 — so the
  // canvas is nudged to the resting value once, synchronously, right after
  // the regions are bound below (the instrument shell, which has no disc
  // link, never reaches that call and keeps the controller's full default).
  let rendered = { discStrength: 0.82, aiStrength: 0.18, mathsStrength: 0.18 };

  // Raw input state -- pointermove/pointerleave/focus/blur handlers below
  // only ever write to these two small pieces of state; the actual
  // computeHeroIntensities() call + DOM/canvas writes happen at most once
  // per animation frame in tick(), never once per raw event.
  let pointerX = null;
  let pointerY = null;
  let focusedRegion = null;
  let ticking = false;

  function geometry() {
    const stageRect = stage.getBoundingClientRect();
    const discRect = discLink.getBoundingClientRect();
    return {
      heroWidth: stageRect.width,
      heroHeight: stageRect.height,
      discCenterX: discRect.left - stageRect.left + discRect.width / 2,
      discCenterY: discRect.top - stageRect.top + discRect.height / 2,
    };
  }

  function computeTarget() {
    return computeHeroIntensities({ pointerX, pointerY, ...geometry(), focusedRegion });
  }

  function applyRendered(values) {
    root.style.setProperty('--ai-strength', values.aiStrength.toFixed(4));
    root.style.setProperty('--maths-strength', values.mathsStrength.toFixed(4));
    if (activeController) activeController.setStrength(values.discStrength);
  }

  function settled(target) {
    return (
      Math.abs(rendered.discStrength - target.discStrength) < INTENSITY_EPSILON &&
      Math.abs(rendered.aiStrength - target.aiStrength) < INTENSITY_EPSILON &&
      Math.abs(rendered.mathsStrength - target.mathsStrength) < INTENSITY_EPSILON
    );
  }

  function tick() {
    const target = computeTarget();

    if (reducedMotion) {
      rendered = target;
    } else {
      rendered = {
        discStrength: lerp(rendered.discStrength, target.discStrength, INTENSITY_LERP),
        aiStrength: lerp(rendered.aiStrength, target.aiStrength, INTENSITY_LERP),
        mathsStrength: lerp(rendered.mathsStrength, target.mathsStrength, INTENSITY_LERP),
      };
    }

    applyRendered(rendered);

    if (!reducedMotion && !settled(target)) {
      requestAnimationFrame(tick);
    } else {
      ticking = false;
    }
  }

  // The one throttle point: however many raw pointermove/focus events fire,
  // this only ever queues a single rAF-scheduled tick() at a time. tick()
  // itself keeps re-scheduling on its own while easing toward a moving
  // target, so a burst of mousemove events during that window costs nothing
  // extra -- they just update pointerX/pointerY for the next already-queued
  // frame to pick up.
  function scheduleTick() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(tick);
  }

  stage.addEventListener('pointermove', (event) => {
    const stageRect = stage.getBoundingClientRect();
    pointerX = event.clientX - stageRect.left;
    pointerY = event.clientY - stageRect.top;
    scheduleTick();
  });

  stage.addEventListener('pointerleave', () => {
    pointerX = null;
    pointerY = null;
    scheduleTick();
  });

  // Keyboard parity: focusing one of the three real hero links snaps to
  // that region's end-state; blurring it (with nothing else in the hero
  // taking focus) falls back to whatever the live pointer position implies,
  // or idle if there is none. Focus wins over pointer while it's active
  // because computeHeroIntensities() ignores pointerX/pointerY entirely
  // whenever focusedRegion is set (see hero-intensity.js) -- pointermove
  // above never touches focusedRegion, so the two states coexist cleanly.
  function bindRegion(link, region) {
    if (!link) return;

    link.addEventListener('focus', () => {
      focusedRegion = region;
      scheduleTick();
    });
    link.addEventListener('blur', () => {
      if (focusedRegion === region) focusedRegion = null;
      scheduleTick();
    });

    // Touch (and mouse) press: reach the same snapped end-state as focus
    // synchronously, before the subsequent click completes navigation --
    // pointerdown fires well ahead of click on every touch browser, so the
    // snapped visual has time to paint even though we never delay the
    // navigation itself.
    link.addEventListener('pointerdown', () => {
      focusedRegion = region;
      rendered = computeHeroIntensities({ pointerX: null, pointerY: null, ...geometry(), focusedRegion: region });
      applyRendered(rendered);
      scheduleTick();
    });
  }

  bindRegion(discLink, 'disc');
  bindRegion(mathsLink, 'maths');
  bindRegion(aiLink, 'ai');

  // Establish the resting state immediately (disc 0.82, wings at their CSS
  // default baseline) so the idle appearance matches hero-intensity.js's
  // contract before any pointer or focus event ever fires.
  applyRendered(rendered);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initField);
  document.addEventListener('DOMContentLoaded', initHeroIntensity);
} else {
  initField();
  initHeroIntensity();
}
