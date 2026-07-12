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

import { createGuillocheModel, mountGuilloche } from './guilloche.js';
import { getCapeTownCivilDate, getApparentSolarPhase } from './cape-town-time.js';

// Fixed seed — never randomized per load. The field must be exactly
// reproducible for a given seed + viewport + theme/time input.
const FIELD_SEED = 133769;

const RESIZE_DEBOUNCE_MS = 180;

function readDriftDurationMs() {
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--drift-duration').trim();
  const seconds = parseFloat(raw);
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 240000;
}

// ---------------------------------------------------------------------
// Slice C — Cape Town solar-time colour layer
//
// One restrained instrument accent across the whole solar day: a single
// warm-ember hue family that never leaves that family, modulated gently by
// apparent solar phase (time of day) and Cape Town civil weekday/weekend.
// Saturation stays modest throughout on both modes — this is never a second
// colour, just a quieter or crisper reading of the same one.
//
// Weekdays read cooler, tauter, more machined: a tighter hue range and a
// touch more saturation/contrast. Weekends read warmer, slower, more
// textile: a warmer hue lean and softer (lower) saturation. The motion
// pacing difference is expressed purely through the existing
// --drift-duration timing token (read once per page load by
// readDriftDurationMs() above) — never through a second colour.
// ---------------------------------------------------------------------

const THEME_UPDATE_INTERVAL_MS = 5 * 60 * 1000; // coarse; never per animation frame

const WEEKDAY_THEME = {
  hueCenter: 15, // deeper ember-red end of the warm family: tauter, machined
  hueAmplitude: 4, // tight hue range across the solar day
  saturation: 64, // slightly higher contrast pop
  lightness: 45,
  driftDurationMs: 200000, // a little tauter/faster than the neutral default
};

const WEEKEND_THEME = {
  hueCenter: 27, // amber/gold lean: still the same warm family, just warmer
  hueAmplitude: 9, // looser, more textile drift across the solar day
  saturation: 44, // softer, lower-contrast pop
  lightness: 51,
  driftDurationMs: 300000, // a little slower/looser than the neutral default
};

/**
 * Pure-ish (only reads Date.now() via its argument) mapping from a UTC
 * instant to a restrained HSL ember accent + drift pacing. Delegates all
 * calendar/solar math to cape-town-time.js; this function only ever
 * combines the two outputs into a single warm-family colour + timing token.
 */
function computeCapeTownTheme(nowUtcMs) {
  const civil = getCapeTownCivilDate(nowUtcMs);
  const phase = getApparentSolarPhase(nowUtcMs);
  const mode = civil.isWeekend ? WEEKEND_THEME : WEEKDAY_THEME;

  // 1 at apparent solar noon (phase 0.5), -1 at apparent solar midnight
  // (phase 0/1) — the warm end of the mode's hue range sits at solar noon,
  // the cool end at solar midnight. A visit lasting minutes moves this
  // swing by an imperceptible amount; only hours/days make it legible.
  const swing = Math.cos((phase - 0.5) * 2 * Math.PI);

  const hue = mode.hueCenter + mode.hueAmplitude * swing;
  const lightness = mode.lightness + 3 * swing; // small day/night breathing

  return {
    h: Math.round(hue * 10) / 10,
    s: mode.saturation,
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

    const model = createGuillocheModel({ seed: FIELD_SEED, viewport });
    controller = mountGuilloche(canvas, {
      model,
      // Seed the canvas ember with the same Cape Town colour already applied
      // to :root above, so the first frame never shows the neutral
      // guilloche.js fallback while waiting for the next interval tick.
      theme: { h: initialCapeTownTheme.h, s: initialCapeTownTheme.s, l: initialCapeTownTheme.l },
      motion: { reduced: reducedMotion, driftDuration: readDriftDurationMs() },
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

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initField);
} else {
  initField();
}
