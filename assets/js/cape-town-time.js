/*
  assets/js/cape-town-time.js — Slice C: Cape Town solar-time layer

  Pure, side-effect-free, framework-free functions. No DOM, no canvas, no
  Date.now()/performance.now() calls of its own — every function takes an
  explicit `nowUtcMs` (milliseconds since the Unix epoch, UTC) so it is
  trivially deterministic and importable/unit-testable from plain Node with
  no browser and no bundler.

  Two responsibilities, kept isolated per spec:

    - getCapeTownCivilDate(nowUtcMs): Cape Town / SAST (South African
      Standard Time) is a FIXED UTC+2 offset year-round — South Africa does
      not observe daylight saving time — so the civil calendar date and
      weekday are derived by shifting the UTC instant by a constant +2h and
      reading the calendar fields off that shifted instant. This never
      consults the visitor's local timezone.

    - getApparentSolarPhase(nowUtcMs): combines UTC clock time, Cape Town's
      true longitude (18.4241°E — east of the 30°E meridian SAST is nominally
      keyed to, so apparent solar noon in Cape Town does not coincide with
      12:00 SAST), day-of-year, and the Spencer (1971) equation-of-time
      approximation to produce a continuous 0..1 phase across the apparent
      solar day, where 0/1 is apparent solar midnight and 0.5 is apparent
      solar noon. This is intentionally NOT the same thing as the civil
      clock: it is the position of the actual sun over Cape Town.

  No network request, no weather query, no simulation of weather — everything
  here is a closed-form calculation over a single millisecond timestamp.
*/

// Fixed standard-time offset. South Africa does not observe DST, so this is
// a constant, not a rule that varies by date.
const CAPE_TOWN_UTC_OFFSET_HOURS = 2;

// True geographic longitude of Cape Town, in degrees East. Used only for the
// mean-solar-time longitude correction in getApparentSolarPhase — NOT used
// by getCapeTownCivilDate, which is a pure civil-calendar (SAST) concern.
const CAPE_TOWN_LONGITUDE_DEG = 18.4241;

const MS_PER_HOUR = 3600000;
const MS_PER_DAY = 86400000;

/**
 * Derive Cape Town's civil calendar date and weekday from a UTC instant,
 * using the fixed UTC+2 SAST offset (never the visitor's local timezone).
 *
 * @param {number} nowUtcMs - milliseconds since Unix epoch, UTC.
 * @returns {{year: number, month: number, day: number, weekday: number, isWeekend: boolean}}
 *   month is 1-based (1 = January). weekday is 0 = Sunday .. 6 = Saturday,
 *   matching Date#getUTCDay so callers can reuse familiar conventions.
 */
function getCapeTownCivilDate(nowUtcMs) {
  const shifted = new Date(nowUtcMs + CAPE_TOWN_UTC_OFFSET_HOURS * MS_PER_HOUR);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const weekday = shifted.getUTCDay();
  const isWeekend = weekday === 0 || weekday === 6;
  return { year, month, day, weekday, isWeekend };
}

/**
 * Continuous apparent solar-time phase (0..1) over Cape Town, derived from
 * UTC clock time, Cape Town's longitude, and the Spencer (1971) equation of
 * time. 0 and 1 are apparent solar midnight; 0.5 is apparent solar noon.
 *
 * This is the position of the real sun, not the SAST clock: Cape Town sits
 * ~11.6° west of the 30°E meridian SAST is nominally keyed to, so apparent
 * solar noon here falls noticeably after 12:00 SAST.
 *
 * @param {number} nowUtcMs - milliseconds since Unix epoch, UTC.
 * @returns {number} phase in [0, 1).
 */
function getApparentSolarPhase(nowUtcMs) {
  const date = new Date(nowUtcMs);

  const utcHours =
    date.getUTCHours() +
    date.getUTCMinutes() / 60 +
    date.getUTCSeconds() / 3600 +
    date.getUTCMilliseconds() / 3600000;

  // Fractional day-of-year (0-based: Jan 1st 00:00 UTC == 0), continuous
  // across the whole day so the resulting phase never steps at midnight.
  const startOfYearUtcMs = Date.UTC(date.getUTCFullYear(), 0, 1);
  const fractionalDayOfYear = (nowUtcMs - startOfYearUtcMs) / MS_PER_DAY;

  // Spencer (1971) day angle, in radians.
  const gamma = ((2 * Math.PI) / 365) * fractionalDayOfYear;

  // Spencer (1971) equation of time approximation, in minutes.
  const equationOfTimeMinutes =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));

  // Mean solar time correction for true longitude vs the Greenwich (UTC)
  // meridian: 15 degrees of longitude per hour.
  const longitudeCorrectionHours = CAPE_TOWN_LONGITUDE_DEG / 15;

  const apparentSolarHours = utcHours + longitudeCorrectionHours + equationOfTimeMinutes / 60;

  let phase = (apparentSolarHours / 24) % 1;
  if (phase < 0) phase += 1;
  return phase;
}

/**
 * Cape Town civil wall-clock time (SAST, fixed UTC+2) as continuous hand
 * angles' raw material: hours (0-23), minutes, and seconds carrying their
 * fractional part so a watch's seconds hand can sweep smoothly rather than
 * tick. Same discipline as everything else here: explicit timestamp in,
 * plain numbers out, no visitor-timezone leakage.
 *
 * @param {number} nowUtcMs - milliseconds since Unix epoch, UTC.
 * @returns {{hours: number, minutes: number, seconds: number}}
 *   seconds includes the millisecond fraction (e.g. 41.352).
 */
function getCapeTownClock(nowUtcMs) {
  const shifted = new Date(nowUtcMs + CAPE_TOWN_UTC_OFFSET_HOURS * MS_PER_HOUR);
  return {
    hours: shifted.getUTCHours(),
    minutes: shifted.getUTCMinutes(),
    seconds: shifted.getUTCSeconds() + shifted.getUTCMilliseconds() / 1000,
  };
}

export { CAPE_TOWN_UTC_OFFSET_HOURS, CAPE_TOWN_LONGITUDE_DEG, getCapeTownCivilDate, getApparentSolarPhase, getCapeTownClock };
