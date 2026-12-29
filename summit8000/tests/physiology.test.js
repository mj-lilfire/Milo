import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../core/physiology.js';

const near = (actual, expected, tol, msg) =>
  assert.ok(Math.abs(actual - expected) <= tol, `${msg ?? ''} expected ${expected} +/- ${tol}, got ${actual}`);

test('West pressure anchors from the notes', () => {
  const table = [[0, 760], [3500, 505], [5300, 404], [6400, 351], [7100, 320], [8000, 284], [8400, 269], [8848, 253]];
  for (const [alt, torr] of table) near(P.barometricPressureTorr(alt), torr, 1, `West at ${alt} m`);
  // Measured 272 Torr at 8400 m (Grocott): agreement within about 1 %.
  near(P.barometricPressureTorr(8400), 272, 272 * 0.015);
});

test('standard atmosphere is lower than West at Everest summit', () => {
  const std = P.barometricPressureTorr(8848, { model: 'standard' });
  near(std, 236, 2);
  assert.ok(std < P.barometricPressureTorr(8848, { model: 'west' }) - 10);
  near(P.barometricPressureTorr(0, { model: 'standard' }), 760, 1e-9);
  assert.throws(() => P.barometricPressureTorr(1000, { model: 'nope' }), RangeError);
});

test('pressure decreases monotonically with altitude (both models)', () => {
  for (const model of ['west', 'standard']) {
    let prev = Infinity;
    for (let a = 0; a <= 9000; a += 250) {
      const p = P.barometricPressureTorr(a, { model });
      assert.ok(p < prev, `${model} not decreasing at ${a}`);
      prev = p;
    }
  }
});

test('hPa <-> Torr helpers', () => {
  near(P.pressureFromHpa(1013.25), 760, 1e-9);
  near(P.pressureFromHpa(302), 226.5, 0.1); // notes §1
  near(P.pressureFromHpa(340), 255, 0.1);
  for (const t of [100, 253, 760]) near(P.hpaToTorr(P.torrToHpa(t)), t, 1e-9);
});

test('inspired PO2 anchors', () => {
  near(P.inspiredPO2Torr(253), 43.1, 0.1);
  near(P.inspiredPO2Torr(P.barometricPressureTorr(8848)), 43, 0.5);
  near(P.inspiredPO2Torr(P.pressureFromHpa(302)), 37.6, 0.2);
  near(P.inspiredPO2Torr(P.pressureFromHpa(340)), 43.5, 0.2);
  near(P.inspiredPO2Torr(760), 149.2, 0.1);
  assert.equal(P.inspiredPO2Torr(30), 0);
  assert.ok(P.inspiredPO2Torr(253, 1) > P.inspiredPO2Torr(253));
  assert.throws(() => P.inspiredPO2Torr(253, 1.2), RangeError);
});

test('equivalent altitude round-trips the West model', () => {
  for (let a = 0; a <= 9000; a += 137) near(P.equivalentAltitudeM(P.barometricPressureTorr(a)), a, 1e-6);
  for (const t of [230, 253, 300, 500, 760]) near(P.barometricPressureTorr(P.equivalentAltitudeM(t)), t, 1e-9);
  assert.ok(P.equivalentAltitudeM(780) < 0);
  assert.throws(() => P.equivalentAltitudeM(0), RangeError);
});

test('weather pressure swing shows as apparent altitude', () => {
  // South Col range 358-387 hPa: several hundred metres of apparent height (notes §1: "almost 750 m").
  const swing = P.equivalentAltitudeM(P.pressureFromHpa(358)) - P.equivalentAltitudeM(P.pressureFromHpa(387));
  assert.ok(swing > 400 && swing < 800, `swing ${swing}`);
  assert.ok(P.apparentAltitudeShiftM(8848, P.pressureFromHpa(302)) > 0); // low pressure feels higher
  near(P.apparentAltitudeShiftM(8848, P.barometricPressureTorr(8848)), 0, 1e-6);
});

test('VO2max fraction: range, anchors, monotonicity', () => {
  const sl = P.vo2maxFraction(0);
  assert.deepEqual([sl.low, sl.mid, sl.high], [1, 1, 1]);
  const at2500 = P.vo2maxFraction(2500);
  near(at2500.low, 0.89, 1e-9); near(at2500.mid, 0.90, 1e-9); near(at2500.high, 0.92, 1e-9);
  assert.equal(at2500.extrapolated, false);
  const top = P.vo2maxFraction(8848);
  // Linear form gives 59-80 % loss at 8.85 km, bracketing the measured 20-25 % of sea level.
  near(top.low, 0.19, 0.01); near(top.high, 0.41, 0.01);
  assert.ok(top.low <= P.ANCHORS.everestSummitVo2Fraction.low && top.high >= P.ANCHORS.everestSummitVo2Fraction.high);
  assert.equal(top.extrapolated, true);
  assert.equal(top.tier, 3);
  let prev = P.vo2maxFraction(0);
  for (let a = 250; a <= 9000; a += 250) {
    const f = P.vo2maxFraction(a);
    assert.ok(f.low <= f.mid && f.mid <= f.high);
    assert.ok(f.low <= prev.low && f.mid <= prev.mid && f.high <= prev.high);
    assert.ok(f.low >= 0);
    prev = f;
  }
  // Lower pressure day -> lower fraction.
  assert.ok(P.vo2maxFractionFromPressure(P.pressureFromHpa(302)).mid < P.vo2maxFractionFromPressure(P.pressureFromHpa(340)).mid);
  near(P.vo2maxFractionFromPressure(P.barometricPressureTorr(5300)).mid, P.vo2maxFraction(5300).mid, 1e-9);
});

test('acclimatisation state: approach, ordering, purity, composition', () => {
  const s0 = P.createAcclimatisationState();
  const frozen = JSON.stringify(s0);
  const s1 = P.step(s0, { altM: 5300, hours: 24 * 5, sleeping: true });
  assert.equal(JSON.stringify(s0), frozen, 'step must not mutate');
  const v = s1.ventAcclimAltM;
  assert.ok(0 < v.low && v.low < v.mid && v.mid < v.high && v.high < 5300);
  near(v.mid, 5300 * (1 - Math.exp(-1)), 1e-6); // 5 days at tau 5 days

  // step(a) then step(b) == step(a+b)
  const a = P.step(P.step(s0, { altM: 5300, hours: 30 }), { altM: 5300, hours: 90 });
  const b = P.step(s0, { altM: 5300, hours: 120 });
  for (const k of ['low', 'mid', 'high']) near(a.ventAcclimAltM[k], b.ventAcclimAltM[k], 1e-9);

  // Monotone rise with time, never exceeding the altitude or the ceiling.
  let s = s0; let prev = 0;
  for (let d = 0; d < 60; d++) {
    s = P.step(s, { altM: 7000, hours: 24 });
    assert.ok(s.ventAcclimAltM.mid > prev);
    assert.ok(s.ventAcclimAltM.high <= P.CONSTANTS.VENT_CEILING_M);
    prev = s.ventAcclimAltM.mid;
  }
  // Descent: decays, more slowly than it rose, and ordering holds.
  const down = P.step(s, { altM: 1300, hours: 24 * 5 });
  assert.ok(down.ventAcclimAltM.mid < s.ventAcclimAltM.mid);
  assert.ok(down.ventAcclimAltM.mid > 1300);
  assert.ok(down.ventAcclimAltM.low <= down.ventAcclimAltM.mid && down.ventAcclimAltM.mid <= down.ventAcclimAltM.high);
  // Zero-hour step changes nothing.
  assert.deepEqual(P.step(s1, { altM: 8000, hours: 0 }).ventAcclimAltM, s1.ventAcclimAltM);
  assert.throws(() => P.step(s0, { altM: 5000, hours: -1 }), RangeError);
});

test('acclimatisation state: exposure counters and summary', () => {
  let s = P.createAcclimatisationState({ residenceAltM: 500 });
  s = P.step(s, { altM: 5300, hours: 24 * 7, sleeping: true });
  assert.equal(s.hoursAbove5500, 0);
  assert.equal(s.hoursAtOrAbove5000, 168);
  assert.equal(s.lastSleepAltM, 5300);
  s = P.step(s, { altM: 6400, hours: 48, sleeping: true });
  s = P.step(s, { altM: 8300, hours: 10 });
  assert.equal(s.hoursAbove5500, 58);
  assert.equal(s.hoursAbove8000, 10);
  assert.equal(s.continuousHoursAbove8000, 10);
  assert.equal(s.maxSleepAltM, 6400);
  assert.equal(s.lastSleepAltM, 6400, 'awake time does not change sleeping altitude');
  const high = P.acclimatisationSummary(s);
  assert.equal(high.deterioration.band, 'above-8000m-exposure');
  assert.ok(high.altitudeDeficitM.low > 0 && high.altitudeDeficitM.low <= high.altitudeDeficitM.high);
  assert.ok(high.hbMassGainPct.low < high.hbMassGainPct.high);
  assert.ok(high.deterioration.bodyMassLossKg.low < high.deterioration.bodyMassLossKg.high);
  assert.ok(high.flags.some((f) => f.includes('population-level, not individual')));
  s = P.step(s, { altM: 5300, hours: 24 });
  assert.equal(s.continuousHoursAbove8000, 0);
  assert.equal(s.continuousHoursAbove5500, 0);
  assert.equal(s.hoursAbove8000, 10, 'cumulative exposure is kept');

  // Operation Everest II calibration: 40 days above 5500 m brackets 7.4 kg.
  const oe = P.acclimatisationSummary(P.step(P.createAcclimatisationState(), { altM: 6000, hours: 24 * 40 }));
  assert.ok(oe.deterioration.bodyMassLossKg.low <= 7.4 && oe.deterioration.bodyMassLossKg.high >= 7.4);
  // AltitudeOmics day-16 anchor (+7.6 %) falls inside the Hb range.
  const hb = P.acclimatisationSummary(P.step(P.createAcclimatisationState(), { altM: 5260, hours: 24 * 16 }));
  assert.ok(hb.hbMassGainPct.low <= 7.6 && hb.hbMassGainPct.high >= 7.6);
  assert.equal(P.acclimatisationSummary(P.createAcclimatisationState()).deterioration.band, 'none');
});

test('acclimatisation summary: Hb mass and mass loss are honest ranges', () => {
  const at = (altM, days, s = P.createAcclimatisationState()) => P.step(s, { altM, hours: 24 * days, sleeping: true });
  // AltitudeOmics day-7 anchor (+3.7 %) is inside the range too.
  const d7 = P.acclimatisationSummary(at(5260, 7)).hbMassGainPct;
  assert.ok(d7.low <= 3.7 && d7.high >= 3.7, `day 7 range ${d7.low}-${d7.high}`);
  // A month at a 4800 m base camp (below both hard thresholds) is not an exact zero.
  const bc = P.acclimatisationSummary(at(4800, 30));
  assert.equal(bc.hbMassGainPct.low, 0);
  assert.ok(bc.hbMassGainPct.high > 0);
  assert.equal(bc.deterioration.bodyMassLossKg.low, 0);
  assert.ok(bc.deterioration.bodyMassLossKg.high > 0);
  assert.equal(bc.deterioration.daysAtOrAbove4000, 30);
  // No exposure: zero is correct and labelled.
  const none = P.acclimatisationSummary(at(1300, 30));
  assert.deepEqual(none.hbMassGainPct, { low: 0, high: 0 });
  assert.equal(none.hbMassGainStatus, 'no-exposure-at-or-above-4000m');
  // After descent the retained lower bound shrinks, and the estimate is withdrawn after weeks low.
  const up = at(5300, 21);
  const full = P.acclimatisationSummary(up).hbMassGainPct;
  const week = P.acclimatisationSummary(at(1300, 7, up));
  assert.ok(week.hbMassGainPct.low < full.low && week.hbMassGainPct.low > 0);
  assert.equal(week.hbMassGainPct.high, full.high);
  assert.equal(week.hbMassGainStatus, 'decaying-loss-rate-not-sourced');
  const year = P.acclimatisationSummary(at(0, 365, up));
  assert.equal(year.hbMassGainPct, null);
  assert.equal(year.hbMassGainStatus, 'not-estimated-after-prolonged-time-low');
  // Going back up restarts the run of time low; a zero-hour step does not.
  const back = at(5300, 1, at(1300, 7, up));
  assert.equal(back.continuousHoursBelow4000, 0);
  assert.equal(P.step(at(1300, 7, up), { altM: 5300, hours: 0 }).continuousHoursBelow4000, 168);
  assert.ok(bc.flags.includes(P.FLAGS.HB_MASS) && bc.flags.includes(P.FLAGS.DETERIORATION));
});

test('checkAscentProfile: compliant profile has no WMS breaches', () => {
  const r = P.checkAscentProfile([1400, 2600, 2900, 3300, 3700, 3700, 4100, 4500, 4900, 4900, 5300]);
  assert.equal(r.wmsBreachCount, 0);
  assert.equal(r.breaches.length, 0);
  assert.ok(r.averageGainPerNightAbove3000M <= 500);
});

test('checkAscentProfile: flags the nights that break the rule', () => {
  const r = P.checkAscentProfile([{ altM: 1300 }, { altM: 2800 }, { altM: 3400 }, { altM: 4100 }, { altM: 4550 }, { altM: 4550 }]);
  const byRule = (rule) => r.breaches.filter((b) => b.rule === rule).map((b) => b.index);
  assert.deepEqual(byRule('low-to-above-2750-in-one-day'), [1]);
  assert.deepEqual(byRule('gain-over-500-above-3000'), [2, 3]);
  assert.deepEqual(byRule('gain-over-400-risk-marker'), [4]);
  assert.equal(r.wmsBreachCount, 3);
  assert.deepEqual(r.nights[5].rules, []);
  assert.equal(r.nights[0].gainM, null);
  // First night at 1300 m: no rule can apply, so nothing is left unchecked.
  assert.deepEqual(r.unchecked, []);
  assert.equal(r.firstNightChecked, true);
});

test('checkAscentProfile: first night is checked against the origin altitude, or reported as unchecked', () => {
  // Fly-in to about 3650 m (Lhasa-type arrival) from low altitude.
  const fly = P.checkAscentProfile([3650, 3650, 4300], { startAltM: 500 });
  assert.deepEqual(fly.breaches.filter((b) => b.index === 0).map((b) => b.rule),
    ['low-to-above-2750-in-one-day', 'gain-over-500-above-3000']);
  assert.equal(fly.nights[0].gainM, 3150);
  assert.equal(fly.wmsBreachCount, 3);
  assert.deepEqual(fly.unchecked, []);
  assert.equal(fly.startAltM, 500);
  assert.equal(P.checkAscentProfile([3650], { startAltM: 0 }).wmsBreachCount, 2);
  // Origin unknown: never a silently clean result.
  const unknown = P.checkAscentProfile([3650]);
  assert.equal(unknown.wmsBreachCount, 0);
  assert.equal(unknown.firstNightChecked, false);
  assert.equal(unknown.unchecked.length, 1);
  assert.equal(unknown.unchecked[0].index, 0);
  assert.match(unknown.unchecked[0].reason, /first night not checked: origin altitude unknown/);
  assert.ok(unknown.unchecked[0].rules.includes('low-to-above-2750-in-one-day'));
  assert.ok(unknown.flags.includes(P.FLAGS.FIRST_NIGHT_UNCHECKED));
  assert.deepEqual(P.checkAscentProfile([2800]).unchecked[0].rules, ['low-to-above-2750-in-one-day']);
  // Already living high: the origin night satisfies the rules.
  const resident = P.checkAscentProfile([3650, 4100], { startAltM: 3600 });
  assert.equal(resident.wmsBreachCount, 0);
  assert.equal(resident.firstNightChecked, true);
  assert.ok(!resident.flags.includes(P.FLAGS.FIRST_NIGHT_UNCHECKED));
  // The origin counts as an altitude already slept at.
  assert.equal(P.checkAscentProfile([5300], { startAltM: 5300 }).nights[0].reascent, true);
  assert.equal(P.checkAscentProfile([]).firstNightChecked, null);
  assert.throws(() => P.checkAscentProfile([3000], { startAltM: 'x' }), RangeError);
});

test('checkAscentProfile: boundaries, rest days, re-ascent', () => {
  // Exactly 500 m is within the rule; gain to exactly 3000 m is not "above 3000 m".
  assert.equal(P.checkAscentProfile([3500, 4000]).wmsBreachCount, 0);
  assert.equal(P.checkAscentProfile([3500, 4000]).unchecked.length, 1);
  assert.equal(P.checkAscentProfile([3500, 4001]).wmsBreachCount, 1);
  assert.equal(P.checkAscentProfile([2000, 3000]).wmsBreachCount, 0);
  // Five consecutive gain nights above 3000 m without a rest night.
  const noRest = P.checkAscentProfile([2900, 3200, 3500, 3800, 4100, 4400]);
  assert.deepEqual(noRest.breaches.filter((b) => b.rule === 'no-rest-day-in-4-nights').map((b) => b.index), [5]);
  const rest = P.checkAscentProfile([2900, 3200, 3500, 3800, 3800, 4100, 4400]);
  assert.equal(rest.breaches.filter((b) => b.rule === 'no-rest-day-in-4-nights').length, 0);
  // Rotation: back to a camp already slept at is still reported, but labelled.
  const rot = P.checkAscentProfile([5300, 6100, 5300, 6100]);
  const gains = rot.breaches.filter((b) => b.rule === 'gain-over-500-above-3000');
  assert.deepEqual(gains.map((b) => [b.index, b.reascent]), [[1, false], [3, true]]);
  // Custom low-altitude threshold.
  assert.equal(P.checkAscentProfile([1800, 2800]).wmsBreachCount, 0);
  assert.equal(P.checkAscentProfile([1800, 2800], { lowAltitudeM: 2000 }).wmsBreachCount, 1);
  assert.equal(P.checkAscentProfile([]).breaches.length, 0);
  assert.throws(() => P.checkAscentProfile([3000, 'x']), RangeError);
  assert.throws(() => P.checkAscentProfile(null), TypeError);
});

test('amsRiskBand: Maggiorini anchors, monotone, flagged population-level', () => {
  assert.deepEqual(P.amsRiskBand(2850).prevalencePct, { low: 9, high: 13 });
  assert.deepEqual(P.amsRiskBand(3050).prevalencePct, { low: 13, high: 34 });
  assert.deepEqual(P.amsRiskBand(3650).prevalencePct, { low: 34, high: 53 });
  assert.deepEqual(P.amsRiskBand(4559).prevalencePct, { low: 34, high: 53 });
  assert.equal(P.amsRiskBand(4559).band, 'high');
  assert.equal(P.amsRiskBand(4559).withinData, true);
  assert.equal(P.amsRiskBand(3300).withinData, true);
  assert.equal(P.amsRiskBand(3300).nearestAnchor, null);
  const order = ['low', 'moderate', 'high'];
  let prev = 0;
  for (let a = 1000; a <= 8848; a += 100) {
    const r = P.amsRiskBand(a);
    if (a >= 2850 && a <= 4559) {
      const i = order.indexOf(r.band);
      assert.ok(i >= prev, `band not monotone at ${a}`);
      prev = i;
      assert.equal(r.withinData, true);
    } else {
      // Outside the sourced range: no number and no risk word, at any altitude.
      assert.equal(r.withinData, false, `withinData at ${a}`);
      assert.deepEqual(r.prevalencePct, { low: null, high: null }, `prevalence at ${a}`);
      assert.equal(r.band, a < 2850 ? 'below-data-range' : 'above-data-range');
      assert.match(r.nearestAnchor.note, /reference only/);
      assert.equal(r.nearestAnchor.verified, false);
    }
    assert.equal(r.populationLevel, true);
    assert.ok(r.flags.some((f) => f.includes('population-level, not individual')));
  }
  // A high camp gets no unsupported figure, acclimatised or not.
  const camp2 = P.amsRiskBand(6400, { acclimatisedAltM: 6000 });
  assert.equal(camp2.band, 'above-data-range');
  assert.deepEqual(camp2.prevalencePct, { low: null, high: null });
  assert.deepEqual([camp2.nearestAnchor.altM, camp2.nearestAnchor.prevalencePct], [4559, 53]);
  assert.equal(P.amsRiskBand(2000).nearestAnchor.altM, 2850);
  const m = P.amsRiskBand(4000, { priorHistory: true, gainLast24hM: 600, acclimatisedAltM: 4200 }).modifiers;
  assert.deepEqual(m.map((x) => x.direction), ['raises', 'raises', 'lowers']);
  assert.ok(m.every((x) => x.quantified === false));
  assert.equal(P.amsRiskBand(4000).modifiers.length, 0);
});

test('HAPE / HACE indicators stay within sourced data', () => {
  assert.deepEqual(P.hapeIndicator(4500).incidencePct, { low: 0.2, high: 2 });
  assert.deepEqual(P.hapeIndicator(5500).incidencePct, { low: 0.2, high: 2 });
  assert.deepEqual(P.hapeIndicator(5000, { rapidAscent: true }).incidencePct, { low: 6, high: 15 });
  assert.equal(P.hapeIndicator(5000, { rapidAscent: true }).rapidAscentConditionVerified, false);
  const high = P.hapeIndicator(7000);
  assert.equal(high.withinData, false);
  assert.equal(high.band, 'above-data-range');
  for (const r of [high, P.hapeIndicator(7000, { rapidAscent: true }), P.hapeIndicator(3000), P.hapeIndicator(8848)]) {
    assert.deepEqual(r.incidencePct, { low: null, high: null });
    assert.equal(r.withinData, false);
    assert.match(r.nearestAnchor.note, /reference only/);
  }
  assert.deepEqual([P.hapeIndicator(7000, { rapidAscent: true }).nearestAnchor.altM, P.hapeIndicator(7000, { rapidAscent: true }).nearestAnchor.incidencePct], [5500, 15]);
  assert.equal(P.hapeIndicator(5000).nearestAnchor, null);
  const hace = P.haceIndicator(4500);
  assert.deepEqual([hace.combinedHaceHapeIncidencePct.low, hace.combinedHaceHapeIncidencePct.high], [0.1, 4]);
  assert.equal(hace.combinedHaceHapeIncidencePct.altitudeRangeStatedInSource, false);
  // No incidence at altitudes the figure cannot apply to or is not sourced for.
  for (const a of [0, 3999, 5501, 8848]) assert.equal(P.haceIndicator(a).combinedHaceHapeIncidencePct, null, `HACE at ${a}`);
  assert.equal(hace.haceIncidencePct.status, 'recall, unverified');
  assert.equal(P.haceIndicator(8000).haceIncidencePct, null);
  assert.equal(P.haceIndicator(8000).withinData, false);
  for (const r of [high, hace]) {
    assert.equal(r.populationLevel, true);
    assert.ok(r.flags.some((f) => f.includes('population-level, not individual')));
  }
});

test('bottle duration matches the notes table', () => {
  const litres = P.BOTTLES['summit-oxygen-4l'].litres;
  assert.equal(litres, 1200);
  const table = [[0.5, 40], [1, 20], [2, 10], [3, 6.67], [4, 5], [6, 3.33], [8, 2.5]];
  for (const [flow, h] of table) near(P.bottleDurationHours(litres, flow).ideal, h, 0.01, `flow ${flow}`);
  const d = P.bottleDurationHours(1200, 2);
  near(d.low, 9, 1e-9); near(d.high, 9.5, 1e-9);
  assert.ok(d.low < d.high && d.high < d.ideal);
  assert.ok(P.bottleDurationHours(1200, 4).ideal < P.bottleDurationHours(1200, 2).ideal);
  assert.throws(() => P.bottleDurationHours(1200, 0), RangeError);
  assert.equal(P.BOTTLES['poisk-3l'].verified, false);
  assert.equal(P.BOTTLES['poisk-3l'].litres, null);
});

test('effective altitude on oxygen reproduces both worked examples', () => {
  const opt = { pressureTorr: 253, efficiency: 1 }; // the worked examples assume a perfect mask
  const climb2 = P.effectiveAltitudeOnOxygen(8848, 2, { ...opt, activity: 'climbing' });
  near(climb2.pio2Torr.high, 57, 0.6); near(climb2.low, 7150, 120);
  const climb4 = P.effectiveAltitudeOnOxygen(8848, 4, { ...opt, activity: 'climbing' });
  near(climb4.pio2Torr.high, 70, 1); near(climb4.low, 5700, 150);
  const rest2 = P.effectiveAltitudeOnOxygen(8848, 2, { ...opt, activity: 'rest' });
  near(rest2.pio2Torr.high, 77, 0.6); near(rest2.low, 5100, 120);
  // The conflicting smaller benefit: about 51 Torr (J Travel Med "close to 50 mmHg").
  near(rest2.pio2Torr.low, 51, 0.6);
  assert.ok(rest2.high - rest2.low > 1500, 'range must span both interpretations');
  assert.ok(rest2.flags.some((f) => f.includes('LARGEST UNRESOLVED PARAMETER')));
  assert.equal(rest2.tier, 3);
});

test('effective altitude on oxygen: default range spans mask efficiency', () => {
  const def = P.effectiveAltitudeOnOxygen(8848, 2);
  assert.deepEqual(def.efficiency, { low: 0.5, high: 1 });
  assert.equal(def.efficiencyAssumed, true);
  assert.ok(def.flags.includes(P.FLAGS.OXYGEN_MASK_EFFICIENCY));
  // Every mask from simple (0.5) to perfect (1) must fall inside the default range.
  for (const efficiency of [0.5, 0.7, 0.9, 1]) {
    for (const activity of ['rest', 'climbing', 'max']) {
      const d = P.effectiveAltitudeOnOxygen(8848, 2, { activity });
      const r = P.effectiveAltitudeOnOxygen(8848, 2, { activity, efficiency });
      assert.ok(r.low >= d.low - 1e-9 && r.high <= d.high + 1e-9, `eta ${efficiency} ${activity}: ${r.low}-${r.high} outside ${d.low}-${d.high}`);
      assert.deepEqual(r.efficiency, { low: efficiency, high: efficiency });
      assert.equal(r.efficiencyAssumed, false);
    }
  }
  assert.throws(() => P.effectiveAltitudeOnOxygen(8848, 2, { efficiency: 1.5 }), RangeError);
});

test('effective altitude on oxygen: ordering and monotonicity', () => {
  const none = P.effectiveAltitudeOnOxygen(8000, 0);
  near(none.low, 8000, 1e-6); near(none.high, 8000, 1e-6);
  for (const activity of ['rest', 'climbing', 'max']) {
    let prev = P.effectiveAltitudeOnOxygen(8500, 0, { activity });
    for (const flow of [0.5, 1, 2, 3, 4, 6, 8]) {
      const r = P.effectiveAltitudeOnOxygen(8500, flow, { activity });
      assert.ok(r.low <= r.high && r.high < 8500);
      assert.ok(r.low < prev.low && r.high < prev.high, `${activity} @ ${flow}`);
      assert.ok(r.low >= 0);
      prev = r;
    }
  }
  // Benefit is largest at rest, smallest at maximal effort.
  const at = (activity) => P.effectiveAltitudeOnOxygen(8500, 2, { activity }).low;
  assert.ok(at('rest') < at('climbing') && at('climbing') < at('max'));
  assert.equal(at('sleep'), at('rest'));
  // Poorer mask -> less benefit.
  assert.ok(P.effectiveAltitudeOnOxygen(8500, 2, { efficiency: 0.5 }).low > P.effectiveAltitudeOnOxygen(8500, 2).low);
  // FIO2 never exceeds 1.
  assert.ok(P.effectiveAltitudeOnOxygen(8500, 50, { activity: 'rest' }).fio2.high <= 1);
  assert.throws(() => P.effectiveAltitudeOnOxygen(8500, 2, { activity: 'flying' }), RangeError);
});

test('wind chill: NWS example, limits, monotonicity', () => {
  // 0 F with 15 mph -> -19 F (notes §7).
  const wcF = P.windChillC((0 - 32) / 1.8, 15 * 1.609344) * 1.8 + 32;
  near(wcF, -19, 0.6);
  assert.equal(P.windChillC(-20, 0), -20);
  assert.equal(P.windChillC(-20, 3), -20);
  let prev = P.windChillC(-25, 5);
  for (let v = 10; v <= 120; v += 10) {
    const w = P.windChillC(-25, v);
    assert.ok(w < prev && w < -25);
    prev = w;
  }
  for (let t = -50; t < 0; t += 5) assert.ok(P.windChillC(t, 40) < P.windChillC(t + 5, 40));
  const d = P.windChillDetail(-27, 40, { altM: 8500 });
  assert.equal(d.altitudeAdjusted, false);
  assert.equal(d.tier, 2);
  assert.ok(d.biasAtAltitude.includes('overstates'));
  assert.equal(P.windChillDetail(15, 40).withinIndexRange, false);
  assert.throws(() => P.windChillC(-10, -5), RangeError);
});

test('frostbite time bands follow the quoted anchors', () => {
  assert.equal(P.frostbiteTimeBand(-10).band, 'over-30-min');
  // Above freezing skin cannot freeze: no time band at all.
  for (const t of [0.1, 5, P.windChillC(15, 3), 30]) {
    const warm = P.frostbiteTimeBand(t);
    assert.equal(warm.minutes, null, `minutes at ${t}`);
    assert.equal(warm.applicable, false);
    assert.equal(warm.band, 'above-freezing-no-frostbite-time');
  }
  assert.equal(P.frostbiteTimeBand(0).band, 'over-30-min');
  assert.equal(P.frostbiteTimeBand(-10).applicable, true);
  assert.deepEqual(P.frostbiteTimeBand(-28).minutes, { min: 7, max: 30 });
  assert.deepEqual(P.frostbiteTimeBand(-45).minutes, { min: 1, max: 7 }); // Everest season mean: about 7 min
  assert.deepEqual(P.frostbiteTimeBand(-65).minutes, { min: null, max: 1 });
  // "Always less than -30 C and 20 min" near the summit sits inside the 7-30 band.
  const b = P.frostbiteTimeBand(-30).minutes;
  assert.ok(b.min <= 20 && b.max >= 20);
  const order = ['over-30-min', '7-to-30-min', '1-to-7-min', 'under-1-min'];
  let prev = 0;
  for (let t = 0; t >= -80; t -= 1) {
    const i = order.indexOf(P.frostbiteTimeBand(t).band);
    assert.ok(i >= prev);
    prev = i;
  }
});

test('TIERS and FLAGS cover the public functions', () => {
  const required = ['barometricPressureTorr', 'pressureFromHpa', 'inspiredPO2Torr', 'equivalentAltitudeM', 'vo2maxFraction',
    'step', 'checkAscentProfile', 'amsRiskBand', 'hapeIndicator', 'haceIndicator', 'bottleDurationHours',
    'effectiveAltitudeOnOxygen', 'windChillC', 'frostbiteTimeBand'];
  for (const name of required) {
    assert.equal(typeof P[name], 'function', `${name} exported`);
    const t = P.TIERS[name];
    assert.ok(t, `tier recorded for ${name}`);
    assert.ok([1, 2, 3].includes(t.tier));
    assert.equal(typeof t.basis, 'string');
    for (const f of t.flags) assert.ok(P.FLAGS[f], `flag ${f} exists`);
  }
  assert.equal(P.TIERS.effectiveAltitudeOnOxygen.tier, 3);
  assert.equal(P.TIERS.barometricPressureTorr.tier, 1);
  assert.equal(P.TIERS.amsRiskBand.tier, 2);
  assert.ok(P.TIERS.effectiveAltitudeOnOxygen.flags.includes('OXYGEN_LARGEST_UNRESOLVED'));
  for (const a of Object.values(P.ANCHORS)) assert.equal(a.verified, false);
});

test('module has no node: imports (browser-loadable)', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../core/physiology.js', import.meta.url), 'utf8');
  assert.ok(!/from\s+['"]node:/.test(src) && !/\bimport\s*\(/.test(src) && !/^import /m.test(src));
});
