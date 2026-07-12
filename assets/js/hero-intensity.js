/*
  assets/js/hero-intensity.js — pointer-driven hero intensity engine

  One pure function, no DOM/canvas/rAF/Date/Math.random: it maps a pointer
  position within the hero (plus an optional keyboard-focus override) to
  three output strengths in [0, 1] — discStrength, aiStrength, mathsStrength.
  Later slices sample this on a throttled rAF tick and feed the numbers to
  the guilloché canvas (disc) and CSS custom properties (the two texture
  columns) — none of that lives here.

  Model
  -----
  Only vertical position ABOVE the hero's vertical midline is meaningful.
  At or below the midline the system is flat and calm regardless of x:
  discStrength sits at its normal resting (idle) value and both wings sit at
  a low calm baseline. This is exactly the idle/default state too, so idle
  and "pointer parked in the lower half" read identically.

  Above the midline, two normalized numbers describe the pointer:
    vf — vertical progress from the midline (0) to the top edge (1)
    hx — horizontal offset from the disc's centre, in [-1, 1]
         (negative = toward Mathematics/left, positive = toward AI/right)

  The three outputs are a barycentric blend of three corner states —
  idle-corner (disc maximal, wings calm), ai-corner (ai maximal, disc and
  maths both receded), maths-corner (mirror of ai-corner) — with blend
  weights wIdle = 1 - vf*|hx|, wAi = vf*max(hx,0), wMaths = vf*max(-hx,0).
  That keeps it one conserved, reciprocal energy redistributing between the
  three destinations rather than three independent dials, and it falls out
  of the same weights whether the pointer sits exactly at the midline
  (wIdle = 1 there for any hx) or dead centre at the top (wIdle = 1 there
  for any vf).

  Keyboard parity: a focusedRegion of 'ai' or 'maths' snaps straight to that
  corner state (vf=1, hx=+-1) regardless of any pointer coordinates passed
  alongside it; 'disc' or null snaps to the idle corner.
*/

// Disc resting/idle strength — its "normal resting value" per the design
// brief, and also its strongest reachable state (up-and-centered reinforces
// this same ceiling rather than exceeding it).
const DISC_IDLE = 1;

// Low calm baseline for a wing that isn't being engaged — present and
// legible, but quiet. Also the idle-corner value for both wings.
const CALM_BASELINE = 0.18;

// Floor the disc recedes toward when a wing is fully engaged. Never zero —
// "fading toward calm, never vanishing abruptly" per the design brief.
const DISC_FLOOR = 0.12;

// Ceiling a wing reaches when it is the one being engaged.
const WING_MAX = 1;

// Floor the *other* wing recedes toward when one wing is fully engaged —
// deliberately lower than CALM_BASELINE so it visibly recedes rather than
// merely holding its idle baseline.
const WING_FLOOR = 0.05;

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

function clamp01Signed(value) {
  return Math.max(-1, Math.min(1, value));
}

const IDLE_RESULT = Object.freeze({
  discStrength: DISC_IDLE,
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
  if (focusedRegion === 'disc') return IDLE_RESULT;

  if (pointerX == null || pointerY == null) return IDLE_RESULT;

  const halfHeight = heroHeight / 2;
  const halfWidth = heroWidth / 2;

  // Vertical progress from the midline (0) up to the top edge (1). At or
  // below the midline this clamps to 0, which alone collapses wAi/wMaths to
  // 0 and wIdle to 1 below — i.e. the flat idle baseline — for any hx.
  const vf = halfHeight > 0 ? clamp01((halfHeight - pointerY) / halfHeight) : 0;

  // Horizontal offset from the disc centre, normalized to [-1, 1].
  const hx = halfWidth > 0 ? clamp01Signed((pointerX - discCenterX) / halfWidth) : 0;

  const wAi = vf * Math.max(hx, 0);
  const wMaths = vf * Math.max(-hx, 0);
  const wIdle = 1 - wAi - wMaths;

  return {
    discStrength: wIdle * IDLE_RESULT.discStrength + wAi * AI_FOCUSED_RESULT.discStrength + wMaths * MATHS_FOCUSED_RESULT.discStrength,
    aiStrength: wIdle * IDLE_RESULT.aiStrength + wAi * AI_FOCUSED_RESULT.aiStrength + wMaths * MATHS_FOCUSED_RESULT.aiStrength,
    mathsStrength: wIdle * IDLE_RESULT.mathsStrength + wAi * AI_FOCUSED_RESULT.mathsStrength + wMaths * MATHS_FOCUSED_RESULT.mathsStrength,
  };
}
