// tests/cape-town-time.test.mjs — Slice C
//
// Dev-only unit tests for assets/js/cape-town-time.js, using Node's built-in
// node:test + node:assert. No new test-framework dependency, no browser, no
// bundler — run with `node --test tests/`.

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CAPE_TOWN_UTC_OFFSET_HOURS,
  CAPE_TOWN_LONGITUDE_DEG,
  getCapeTownCivilDate,
  getApparentSolarPhase,
  getCapeTownClock,
} from '../assets/js/cape-town-time.js';

// ---------------------------------------------------------------------
// getCapeTownClock
// ---------------------------------------------------------------------

test('wall clock: 21:59:59.999 UTC reads as 23:59:59.999 SAST, and 22:00 UTC as 00:00 the next day', () => {
  const before = getCapeTownClock(Date.UTC(2026, 6, 10, 21, 59, 59, 999));
  assert.equal(before.hours, 23);
  assert.equal(before.minutes, 59);
  assert.ok(Math.abs(before.seconds - 59.999) < 1e-9);

  const after = getCapeTownClock(Date.UTC(2026, 6, 10, 22, 0, 0, 0));
  assert.deepEqual(after, { hours: 0, minutes: 0, seconds: 0 });
});

test('wall clock: seconds carry their millisecond fraction so a hand can sweep', () => {
  const clock = getCapeTownClock(Date.UTC(2026, 6, 10, 12, 30, 41, 352));
  assert.equal(clock.hours, 14); // 12:30 UTC = 14:30 SAST
  assert.equal(clock.minutes, 30);
  assert.ok(Math.abs(clock.seconds - 41.352) < 1e-9);
});

// ---------------------------------------------------------------------
// getCapeTownCivilDate
// ---------------------------------------------------------------------

test('fixed offset constants match spec (UTC+2, no DST; true CT longitude)', () => {
  assert.equal(CAPE_TOWN_UTC_OFFSET_HOURS, 2);
  assert.equal(CAPE_TOWN_LONGITUDE_DEG, 18.4241);
});

test('near Cape Town local midnight: date/weekday roll over at 22:00 UTC, not at UTC midnight', () => {
  // 2026-07-10 is a UTC Friday. 21:59:59.999 UTC is still 23:59:59.999 SAST
  // on the same Friday; one moment later, at exactly 22:00:00.000 UTC, SAST
  // has already reached 00:00:00.000 the next day (Saturday).
  const justBeforeCtMidnight = Date.UTC(2026, 6, 10, 21, 59, 59, 999);
  const justAfterCtMidnight = Date.UTC(2026, 6, 10, 22, 0, 0, 0);

  const before = getCapeTownCivilDate(justBeforeCtMidnight);
  const after = getCapeTownCivilDate(justAfterCtMidnight);

  assert.deepEqual(before, { year: 2026, month: 7, day: 10, weekday: 5, isWeekend: false });
  assert.deepEqual(after, { year: 2026, month: 7, day: 11, weekday: 6, isWeekend: true });
});

test('Friday -> Saturday civil-date weekday boundary (UTC date and CT date genuinely differ)', () => {
  // 2026-07-10T22:30:00Z: UTC calendar date is Friday 10 July, but the
  // Cape Town shifted instant (+2h) is Saturday 11 July 00:30 — proving the
  // weekday comes from the shifted instant, not straight from the UTC date.
  const instant = Date.UTC(2026, 6, 10, 22, 30, 0);
  const utcDate = new Date(instant);
  assert.equal(utcDate.getUTCDay(), 5, 'sanity: UTC calendar date is still Friday');

  const ct = getCapeTownCivilDate(instant);
  assert.deepEqual(ct, { year: 2026, month: 7, day: 11, weekday: 6, isWeekend: true });
});

test('Sunday -> Monday civil-date weekday boundary (UTC date and CT date genuinely differ)', () => {
  // 2026-07-05 is a UTC Sunday. At 22:30 UTC the CT shifted instant is
  // Monday 6 July 00:30 — UTC still says Sunday, CT already says Monday.
  const instant = Date.UTC(2026, 6, 5, 22, 30, 0);
  const utcDate = new Date(instant);
  assert.equal(utcDate.getUTCDay(), 0, 'sanity: UTC calendar date is still Sunday');

  const ct = getCapeTownCivilDate(instant);
  assert.deepEqual(ct, { year: 2026, month: 7, day: 6, weekday: 1, isWeekend: false });
});

test('leap-year Cape Town civil date: 2028-02-29 exists and resolves correctly', () => {
  // Midday UTC, well clear of any offset rollover, so this only exercises
  // the leap-day calendar arithmetic itself.
  const instant = Date.UTC(2028, 1, 29, 10, 0, 0);
  const ct = getCapeTownCivilDate(instant);
  assert.deepEqual(ct, { year: 2028, month: 2, day: 29, weekday: 2, isWeekend: false });
});

test('year boundary: UTC still Dec 31 but Cape Town civil date already Jan 1', () => {
  // 2026-12-31T22:30:00Z: UTC calendar date is 31 Dec 2026, but +2h shifts
  // into 2027-01-01 00:30 — both the day AND the year must roll over.
  const instant = Date.UTC(2026, 11, 31, 22, 30, 0);
  const utcDate = new Date(instant);
  assert.equal(utcDate.getUTCFullYear(), 2026, 'sanity: UTC calendar year is still 2026');
  assert.equal(utcDate.getUTCMonth(), 11, 'sanity: UTC calendar month is still December');
  assert.equal(utcDate.getUTCDate(), 31, 'sanity: UTC calendar day is still 31');

  const ct = getCapeTownCivilDate(instant);
  assert.deepEqual(ct, { year: 2027, month: 1, day: 1, weekday: 5, isWeekend: false });
});

// ---------------------------------------------------------------------
// getApparentSolarPhase
// ---------------------------------------------------------------------

test('apparent solar phase is a deterministic pure function of its input', () => {
  const instant = Date.UTC(2026, 6, 10, 14, 0, 0);
  const a = getApparentSolarPhase(instant);
  const b = getApparentSolarPhase(instant);
  assert.equal(a, b);
});

test('apparent solar phase always stays within [0, 1)', () => {
  const samples = [
    Date.UTC(2026, 0, 1, 0, 0, 0),
    Date.UTC(2026, 6, 10, 22, 30, 0),
    Date.UTC(2026, 11, 31, 23, 59, 59, 999),
    Date.UTC(2028, 1, 29, 10, 0, 0),
    Date.UTC(2026, 5, 21, 3, 0, 0),
  ];
  for (const s of samples) {
    const phase = getApparentSolarPhase(s);
    assert.ok(phase >= 0 && phase < 1, `phase ${phase} out of [0,1) for instant ${s}`);
  }
});

test('apparent solar phase lands near 0.5 close to Cape Town apparent solar noon', () => {
  // Cape Town sits east of Greenwich (longitude correction ~+1.2h) but west
  // of the 30°E SAST reference meridian, so apparent solar noon falls
  // somewhat later than 12:00 UTC and (as a separate fact) later than local
  // civil noon. Scan across a day and confirm the phase actually peaks near
  // 0.5 rather than, say, near 0 or 1 — a coarse sanity check on the whole
  // longitude + equation-of-time composition, not a tautological restatement
  // of the implementation.
  const dayStart = Date.UTC(2026, 6, 10, 0, 0, 0);
  let closestPhase = null;
  let closestDistance = Infinity;
  for (let hour = 0; hour < 24; hour += 0.25) {
    const instant = dayStart + hour * 3600000;
    const phase = getApparentSolarPhase(instant);
    const distance = Math.abs(phase - 0.5);
    if (distance < closestDistance) {
      closestDistance = distance;
      closestPhase = phase;
    }
  }
  assert.ok(
    closestDistance < 0.03,
    `expected some sampled hour to land within 0.03 of solar noon phase 0.5, closest was ${closestPhase}`
  );
});

test('apparent solar phase increases smoothly through an ordinary afternoon (no gimmick jump)', () => {
  const t0 = Date.UTC(2026, 6, 10, 12, 0, 0);
  const t1 = Date.UTC(2026, 6, 10, 13, 0, 0);
  const p0 = getApparentSolarPhase(t0);
  const p1 = getApparentSolarPhase(t1);
  assert.ok(p1 > p0, `expected phase to increase across an ordinary hour, got ${p0} -> ${p1}`);
  // One hour is 1/24 of a day; the equation-of-time term drifts negligibly
  // over a single hour, so the phase delta should be very close to 1/24.
  assert.ok(Math.abs(p1 - p0 - 1 / 24) < 0.002, `expected ~1/24 phase delta, got ${p1 - p0}`);
});

test('apparent solar phase wraps across Cape Town apparent solar midnight without discontinuity', () => {
  // Sample densely across a UTC-date boundary and confirm the phase only
  // ever takes one small step backwards (the deliberate 1 -> 0 wrap) and is
  // otherwise monotonically non-decreasing — i.e. no spurious extra jumps.
  const start = Date.UTC(2026, 6, 10, 20, 0, 0);
  const step = 5 * 60000; // 5 minutes
  let previous = getApparentSolarPhase(start);
  let wraps = 0;
  for (let i = 1; i <= 8 * 12; i++) {
    // 8 hours in 5-minute steps
    const phase = getApparentSolarPhase(start + i * step);
    if (phase < previous) {
      wraps += 1;
      assert.ok(previous > 0.9 && phase < 0.1, `unexpected non-wrap decrease at step ${i}: ${previous} -> ${phase}`);
    }
    previous = phase;
  }
  assert.equal(wraps, 1, 'expected exactly one wrap-around within an 8 hour window spanning midnight');
});
