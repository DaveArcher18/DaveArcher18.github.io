/*
  assets/js/landing.js — Slice B: enhancement orchestration / lifecycle glue

  Thin bootstrap only. All DOM wiring for the field lives here so
  assets/js/guilloche.js can stay canvas/model-only:
    - detects prefers-reduced-motion and document.visibilityState;
    - mounts the guilloché controller on DOMContentLoaded;
    - replaces the Slice A static placeholder with the live <canvas> ONLY
      once mounting succeeds — any failure leaves the static placeholder
      fully intact and inserts no canvas at all;
    - debounces resize instead of rebuilding geometry on every event;
    - pauses/resumes the animation loop on visibilitychange;
    - lowers curve/sample count on narrow viewports (guilloche.js decides
      the actual tier; this file just reports viewport size).

  Cape Town time (Slice C) is intentionally not referenced here — this
  bootstrap only ever passes the neutral default theme through.
*/

import { createGuillocheModel, mountGuilloche } from './guilloche.js';

// Fixed seed — never randomized per load. The field must be exactly
// reproducible for a given seed + viewport + theme/time input.
const FIELD_SEED = 133769;

const RESIZE_DEBOUNCE_MS = 180;

function readDriftDurationMs() {
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--drift-duration').trim();
  const seconds = parseFloat(raw);
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 240000;
}

function stageViewport(stage) {
  const rect = stage.getBoundingClientRect();
  return { width: Math.max(1, Math.round(rect.width)), height: Math.max(1, Math.round(rect.height)) };
}

function initField() {
  const stage = document.querySelector('.field-stage');
  if (!stage) return;

  const placeholder = stage.querySelector('.field-placeholder');
  const entrance = stage.querySelector('.field-entrance');

  const reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  let controller = null;
  let canvas = null;

  try {
    const viewport = stageViewport(stage);

    canvas = document.createElement('canvas');
    canvas.className = 'field-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    // The field-entrance <a> remains the ONLY interactive target for this
    // section; the canvas never receives a click/keyboard handler.
    stage.insertBefore(canvas, entrance || null);

    const model = createGuillocheModel({ seed: FIELD_SEED, viewport });
    controller = mountGuilloche(canvas, {
      model,
      motion: { reduced: reducedMotion, driftDuration: readDriftDurationMs() },
    });
    controller.resize(viewport);

    // Only now, with a working controller in hand, hide the static
    // placeholder — it is never removed from the DOM, only hidden, so a
    // later destroy() could in principle restore it.
    if (placeholder) placeholder.style.display = 'none';

    let resizeTimer = null;
    window.addEventListener('resize', () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        controller.resize(stageViewport(stage));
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
    if (canvas && canvas.parentNode) canvas.parentNode.removeChild(canvas);
    if (placeholder) placeholder.style.display = '';
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initField);
} else {
  initField();
}
