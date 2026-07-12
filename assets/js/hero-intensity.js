/*
  assets/js/hero-intensity.js — pointer-driven hero intensity engine

  One pure function, no DOM/canvas/rAF/Date/Math.random: it maps a pointer
  position within the hero (plus an optional keyboard-focus override) to
  three output strengths in [0, 1] — discStrength, aiStrength, mathsStrength.
  landing.js samples this on a throttled rAF tick and feeds the numbers to
  the guilloché canvas (disc) and CSS custom properties (the two texture
  columns) — none of that lives here.

  Model
  -----
  Horizontal position works at EVERY height inside the hero (the earlier
  midline dead-zone made the exact height of the wing labels inert, which
  read as "nothing happens" — that rule is gone). Two normalized numbers
  describe the pointer:

    hx     — horizontal offset from the disc's centre, in [-1, 1]
             (negative = toward Mathematics/left, positive = toward AI/right)
    vBoost — vertical proximity to the top edge, 0 at/below the disc's
             centre height rising to 1 at the very top

  Wing engagement is a smoothstep of |hx| between ENGAGE_START (deep inside
  the disc, so small wiggles over the centre change nothing) and ENGAGE_FULL
  (comfortably inside a wing column). The engaged wing rises toward WING_MAX
  while the disc recedes toward DISC_FLOOR and the other wing recedes toward
  WING_FLOOR — one energy redistributing, reciprocal, never three
  independent dials.

  "Up and to the middle strengthens the disc": the disc rests at DISC_IDLE
  and gains headroom up to DISC_MAX as the pointer moves up while staying
  horizontally centred (vBoost × centredness). Moving down simply returns to
  the resting value — nothing inside the hero is ever dead.

  Keyboard parity: focusedRegion 'ai'/'maths' snaps straight to that wing's
  fully-engaged state; 'disc' snaps to the disc's strongest (up-and-centred)
  state; null falls back to the pointer, or idle when there is none.
*/

// Disc resting/idle strength — the everyday appearance with no pointer.
const DISC_IDLE = 0.82;

// Disc ceiling, reached by moving up-and-centred (or focusing the disc).
const DISC_MAX = 1;

// Floor the disc recedes toward when a wing is fully engaged. Pronounced on
// purpose — a subtle fade read as "nothing happened" in live QA.
const DISC_FLOOR = 0.1;

// Low calm baseline for a wing that isn't being engaged — present and
// legible, but quiet. Also the idle value for both wings.
const CALM_BASELINE = 0.18;

// Ceiling a wing reaches when it is the one being engaged.
const WING_MAX = 1;

// Floor the *other* wing recedes toward when one wing is fully engaged —
// deliberately lower than CALM_BASELINE so it visibly recedes rather than
// merely holding its idle baseline.
const WING_FLOOR = 0.05;

// |hx| band over which wing engagement ramps 0 -> 1. The disc column spans
// roughly |hx| < 0.56 at the built 56% width, so engagement begins well
// inside the disc and completes just inside the wing columns.
const ENGAGE_START = 0.25;
const ENGAGE_FULL = 0.8;

// |hx| beyond which the up-and-centred disc boost has fully faded.
const BOOST_CENTRE_WIDTH = 0.5;

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

function clamp01Signed(value) {
  return Math.max(-1, Math.min(1, value));
}

function smoothstep01(t) {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

function lerp(from, to, t) {
  return from + (to - from) * t;
}

const IDLE_RESULT = Object.freeze({
  discStrength: DISC_IDLE,
  aiStrength: CALM_BASELINE,
  mathsStrength: CALM_BASELINE,
});

const DISC_FOCUSED_RESULT = Object.freeze({
  discStrength: DISC_MAX,
  aiStrength: CALM_BASELINE,
  mathsStrength: CALM_BASELINE,
});

const AI_FOCUSED_RESULT = Object.freeze({
  discStrength: DISC_FLOOR,
  aiStrength: WING_MAX,
  mathsStrength: WING_FLOOR,
});

const MATHS_FOCUSED_RESULT = Object.freeze({
  discStrength: DISC_FLOOR,
  aiStrength: WING_FLOOR,
  mathsStrength: WING_MAX,
});

/**
 * Compute the three hero intensity strengths for a given pointer position
 * (or keyboard-focus override).
 *
 * @param {object} input
 * @param {number|null} input.pointerX - pointer x within the hero, or null when idle/no-pointer.
 * @param {number|null} input.pointerY - pointer y within the hero, or null when idle/no-pointer.
 * @param {number} input.heroWidth - hero bounding box width.
 * @param {number} input.heroHeight - hero bounding box height.
 * @param {number} input.discCenterX - disc centre x, in the same coordinate space as pointerX.
 * @param {number} input.discCenterY - disc centre y, in the same coordinate space as pointerY.
 * @param {'disc'|'ai'|'maths'|null} [input.focusedRegion] - keyboard-focus override; when set, ignores pointer position entirely.
 * @returns {{discStrength: number, aiStrength: number, mathsStrength: number}}
 */
export function computeHeroIntensities({
  pointerX,
  pointerY,
  heroWidth,
  heroHeight,
  discCenterX,
  discCenterY,
  focusedRegion = null,
} = {}) {
  if (focusedRegion === 'ai') return AI_FOCUSED_RESULT;
  if (focusedRegion === 'maths') return MATHS_FOCUSED_RESULT;
  if (focusedRegion === 'disc') return DISC_FOCUSED_RESULT;

  if (pointerX == null || pointerY == null) return IDLE_RESULT;

  const halfWidth = heroWidth / 2;

  // Horizontal offset from the disc centre, normalized to [-1, 1]. This is
  // the ONLY input to wing engagement — it works identically at any height.
  const hx = halfWidth > 0 ? clamp01Signed((pointerX - discCenterX) / halfWidth) : 0;

  // Wing engagement ramps smoothly across the ENGAGE band of |hx|.
  const wWing = smoothstep01((Math.abs(hx) - ENGAGE_START) / (ENGAGE_FULL - ENGAGE_START));
  const towardAi = hx > 0;

  // "Up and to the middle": vertical proximity to the top edge, gated by
  // horizontal centredness, lifts the disc from its resting value toward
  // its ceiling. At or below the disc's centre height the boost is simply 0
  // — the resting value, not a dead zone.
  const vBoost = discCenterY > 0 ? clamp01((discCenterY - pointerY) / discCenterY) : 0;
  const centredness = 1 - clamp01(Math.abs(hx) / BOOST_CENTRE_WIDTH);
  const boost = vBoost * centredness;

  const discBase = lerp(DISC_IDLE, DISC_MAX, boost);
  const engagedWing = lerp(CALM_BASELINE, WING_MAX, wWing);
  const otherWing = lerp(CALM_BASELINE, WING_FLOOR, wWing);

  return {
    discStrength: lerp(discBase, DISC_FLOOR, wWing),
    aiStrength: towardAi ? engagedWing : otherWing,
    mathsStrength: towardAi ? otherWing : engagedWing,
  };
}
