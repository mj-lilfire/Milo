import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as W from '../core/weather.js';

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));
const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} not within ${tol} of ${b}`);

// Hourly series of already-at-altitude wind, for window tests.
function windSeries(perModel, { start = Date.UTC(2026, 4, 18), stepH = 1, skipAfter = null } = {}) {
  const n = Object.values(perModel)[0].length;
  const timesMs = Array.from({ length: n }, (_, i) => start + (i + (skipAfter !== null && i > skipAfter ? 5 : 0)) * stepH * 3.6e6);
  return {
    times: timesMs.map((t) => new Date(t).toISOString()), timesMs,
    models: Object.fromEntries(Object.entries(perModel).map(([k, v]) => [k, { windKmh: v }])),
  };
}

test('fixtures declare themselves synthetic', () => {
  for (const f of ['openmeteo-multi-model.json', 'openmeteo-single-model.json']) {
    assert.match(fixture(f)._note, /SYNTHETIC/);
  }
});

test('buildForecastUrl: variables, models, elevation, self-hosted base', () => {
  const url = W.buildForecastUrl({ lat: 27.9881, lon: 86.925, elevationM: 8849, days: 5 });
  assert.ok(url.startsWith('https://api.open-meteo.com/v1/forecast?'));
  for (const hpa of [250, 300, 400, 500, 600, 700]) {
    for (const v of ['wind_speed', 'wind_direction', 'temperature', 'geopotential_height']) {
      assert.ok(url.includes(`${v}_${hpa}hPa`), `${v}_${hpa}hPa`);
    }
  }
  assert.ok(url.includes('temperature_2m') && url.includes('surface_pressure'));
  assert.ok(url.includes('latitude=27.9881&longitude=86.925&elevation=8849'));
  assert.ok(url.includes('models=ecmwf_ifs025,ncep_gfs_seamless,dwd_icon_seamless'));
  assert.ok(!url.includes('350hPa'), '350 hPa is not a documented forecast-API level');
  assert.ok(url.includes('forecast_days=5') && url.includes('wind_speed_unit=kmh') && url.includes('timezone=GMT'));

  const self = W.buildForecastUrl({ lat: 1, lon: 2, baseUrl: 'http://localhost:8080/v1/forecast', models: ['ncep_gfs_seamless'], pressureLevelsHpa: [300] });
  assert.ok(self.startsWith('http://localhost:8080/v1/forecast?latitude=1&longitude=2&hourly='));
  assert.ok(!self.includes('elevation=') && !self.includes('400hPa'));
  assert.ok(W.buildForecastUrl({ lat: 1, lon: 2, elevationM: NaN }).includes('elevation=nan'));
  assert.throws(() => W.buildForecastUrl({ lat: 'x', lon: 2 }), TypeError);
  assert.throws(() => W.buildForecastUrl({ lat: 95, lon: 2 }), RangeError);
});

test('LICENCE_NOTES and FLAGS carry the unverified status', () => {
  assert.equal(W.LICENCE_NOTES.verified, false);
  assert.match(W.LICENCE_NOTES.openMeteoHostedApi, /non-commercial/);
  assert.match(W.LICENCE_NOTES.ecmwfOpenData, /CC-BY-4\.0/);
  assert.match(W.LICENCE_NOTES.gfs, /not confirmed/);
  assert.ok(W.FLAGS.some((f) => /checked once against a real answer.*were not yet seen/.test(f)));
});

test('fetchForecast needs an injected fetch and parses its result', async () => {
  await assert.rejects(() => W.fetchForecast({ lat: 1, lon: 2 }), TypeError);
  let seen = null;
  const fake = async (url) => { seen = url; return { ok: true, json: async () => fixture('openmeteo-single-model.json') }; };
  const s = await W.fetchForecast({ lat: 35.88, lon: 76.51 }, { fetch: fake });
  assert.equal(s.meta.url, seen);
  assert.equal(s.times.length, 4);
  await assert.rejects(() => W.fetchForecast({ lat: 1, lon: 2 }, { fetch: async () => ({ ok: false, status: 429 }) }), /429/);
});

test('parseOpenMeteo: multi-model response', () => {
  const s = W.parseOpenMeteo(fixture('openmeteo-multi-model.json'));
  assert.deepEqual(Object.keys(s.models).sort(), ['dwd_icon_seamless', 'ecmwf_ifs025', 'ncep_gfs_seamless']);
  assert.equal(s.times.length, 24);
  assert.equal(s.times[0], '2026-05-18T00:00:00.000Z');
  assert.equal(s.timesMs[1] - s.timesMs[0], 3.6e6);
  const g = s.models.ncep_gfs_seamless.levels[300];
  assert.equal(g.windKmh[0], 74);
  assert.equal(g.windKmh[10], null);
  assert.equal(g.geopotentialM[0], 9608);
  assert.equal(g.windDirDeg[0], 274);
  // level present in the response but entirely null
  assert.ok(s.models.ecmwf_ifs025.levels[350].windKmh.every((v) => v === null));
  assert.equal(s.models.dwd_icon_seamless.surface.surface_pressure.length, 24);
  assert.equal(s.meta.responseElevationM, 8849);
  assert.equal(s.meta.verifiedShape, true); assert.match(W.SHAPE_CHECK, /checked once against a real answer/);
});

test('parseOpenMeteo: single model, unit conversion, nulls, missing pieces', () => {
  const s = W.parseOpenMeteo(fixture('openmeteo-single-model.json'));
  assert.deepEqual(Object.keys(s.models), ['unspecified']);
  const l = s.models.unspecified.levels;
  near(l[300].windKmh[0], 36); // 10 m/s
  assert.equal(l[300].windKmh[2], null);
  assert.equal(l[300].geopotentialM[3], null);
  assert.deepEqual(s.models.unspecified.surface.temperature_2m, [-5, -5.5, null, -6]);

  // a level with only some variables, a short array, and non-numeric junk
  const p = W.parseOpenMeteo({ hourly: { time: ['2026-01-01T00:00', '2026-01-01T01:00'], wind_speed_300hPa_m1: [5], temperature_300hPa_m1: ['x', 2] } });
  assert.deepEqual(p.models.m1.levels[300].windKmh, [5, null]);
  assert.deepEqual(p.models.m1.levels[300].tempC, [null, 2]);
  assert.deepEqual(p.models.m1.levels[300].geopotentialM, [null, null]);
  assert.ok(p.flags.some((f) => /m1/.test(f)));

  const none = W.parseOpenMeteo({ hourly: { time: [] } });
  assert.deepEqual(none.models, {});
  assert.throws(() => W.parseOpenMeteo({}), TypeError);
  assert.throws(() => W.parseOpenMeteo({ error: true, reason: 'bad' }), /bad/);
});

test('atAltitude: interpolates between bracketing levels', () => {
  const s = W.parseOpenMeteo(fixture('openmeteo-single-model.json'));
  const a = W.atAltitude(s, 8600); // halfway between 7600 m (400 hPa) and 9600 m (300 hPa)
  const m = a.models.unspecified;
  near(m.windKmh[0], 27);          // (18 + 36) / 2
  near(m.tempC[0], -23);
  near(m.windDirDeg[0], 0);        // 10 deg and 350 deg meet across north, not at 180
  near(m.pressureHpa[0], Math.sqrt(300 * 400)); // log-linear in height
  assert.deepEqual(m.bracketHpa[0], { lower: 400, upper: 300 });
  assert.equal(m.nearestLevelGapM[0], 1000);
  assert.equal(m.windKmh[2], null); // upper wind null
  near(m.tempC[2], -23);            // temperature still available at that step
  assert.equal(m.windKmh[3], null); // upper geopotential null: only one level left
  assert.equal(m.pressureHpa[3], null);
  assert.equal(a.gap.responseElevationM, 5400);
  assert.equal(a.gap.altMinusResponseElevationM, 3200);
  assert.equal(a.gap.perModelMedianNearestLevelGapM.unspecified, 1000);
  assert.throws(() => W.atAltitude(s, null), TypeError);
});

test('atAltitude: skips null levels and limits extrapolation', () => {
  const s = W.parseOpenMeteo(fixture('openmeteo-multi-model.json'));
  const a = W.atAltitude(s, 8849);
  // ECMWF has no 350 hPa data, so it must bracket with 400 and 300
  assert.deepEqual(a.models.ecmwf_ifs025.bracketHpa[0], { lower: 400, upper: 300 });
  near(a.models.ecmwf_ifs025.windKmh[0], 49 + 21 * ((8849 - 7550) / 2050), 1e-9);
  assert.deepEqual(a.models.ncep_gfs_seamless.bracketHpa[0], { lower: 350, upper: 300 });
  assert.equal(a.models.ncep_gfs_seamless.windKmh[10], null);
  assert.ok(a.models.ncep_gfs_seamless.pressureHpa[0] > 300 && a.models.ncep_gfs_seamless.pressureHpa[0] < 350);

  const single = W.parseOpenMeteo(fixture('openmeteo-single-model.json'));
  const up = W.atAltitude(single, 9800); // 200 m above the top level
  assert.equal(up.models.unspecified.extrapolated[0], true);
  near(up.models.unspecified.windKmh[0], 18 + 18 * 1.1);
  assert.ok(up.flags.some((f) => /extrapolated/.test(f)));
  const far = W.atAltitude(single, 12000);
  assert.equal(far.models.unspecified.windKmh[0], null);
  assert.equal(far.models.unspecified.extrapolated[0], false);
  assert.equal(far.models.unspecified.nearestLevelGapM[0], 2400);
});

test('ensembleStats: median, min, max, spread, nulls', () => {
  const st = W.ensembleStats({ a: [10, 20, null, null], b: [30, null, null, 5], c: [20, 40, null] });
  assert.deepEqual(st.count, [3, 2, 0, 1]);
  assert.deepEqual(st.median, [20, 30, null, 5]);
  assert.deepEqual(st.min, [10, 20, null, 5]);
  assert.deepEqual(st.max, [30, 40, null, 5]);
  assert.deepEqual(st.spread, [20, 20, null, 0]);
  assert.deepEqual(W.ensembleStats([[1, 2], [3, 4]]).median, [2, 3]);
  assert.deepEqual(W.ensembleStats({}).median, []);
});

test('modelAgreement', () => {
  const ag = W.modelAgreement({ a: [10, 10, 10, null], b: [20, 40, null, null], c: [25, 50, null, null] }, 30);
  assert.deepEqual(ag.fractionAtOrBelow, [1, 1 / 3, 1, null]);
  assert.deepEqual(ag.agreement, [1, 1 - 1 / 3, null, null]); // one model cannot agree with itself
  assert.throws(() => W.modelAgreement({ a: [1] }), TypeError);
});

test('findWindows: threshold is a required user input', () => {
  const s = windSeries({ a: [10, 10] });
  assert.throws(() => W.findWindows(s, {}), /user input/);
  assert.throws(() => W.findWindows(s, { maxWindKmh: 30, minHours: -1 }), TypeError);
  assert.throws(() => W.findWindows(W.parseOpenMeteo(fixture('openmeteo-single-model.json')), { maxWindKmh: 30 }), /altM/);
});

test('findWindows: basic detection and wording', () => {
  const s = windSeries({
    a: [60, 20, 22, 24, 21, 60, 60, 25, 60, 60],
    b: [65, 22, 23, 25, 22, 70, 55, 26, 62, 61],
    c: [62, 21, 24, 23, 20, 66, 58, 24, 64, 60],
  });
  const r = W.findWindows(s, { maxWindKmh: 30, minHours: 2 });
  assert.equal(r.label, 'candidate windows');
  assert.equal(r.thresholdSource, 'user input');
  assert.equal(r.stepHours, 1);
  assert.equal(r.windows.length, 1); // the single sample at index 7 spans 0 h
  const w = r.windows[0];
  assert.equal(w.label, 'candidate window');
  assert.deepEqual([w.startIndex, w.endIndex, w.hours], [1, 4, 3]);
  assert.equal(w.windKmh.max, 25);
  assert.equal(w.headroomKmh, 5);
  assert.equal(w.maxSpreadKmh, 2);
  assert.equal(w.touchesSeriesStart, false);
  assert.equal(w.touchesSeriesEnd, false);
  // 5 km/h under a 30 km/h threshold is not enough headroom for 'higher'
  assert.equal(w.modelAgreement.level, 'moderate');
  assert.equal(w.modelAgreement.verified, false);
  assert.equal(w.modelAgreement.notConfidenceInOutcome, true);
  assert.equal(w.confidence, undefined);
  assert.ok(r.caveats.includes(W.AGREEMENT_CAVEAT));
  assert.equal(W.findWindows(s, { maxWindKmh: 30, minHours: 0 }).windows.length, 2);
  // never a verdict: no safe/recommended/go wording anywhere in the output
  assert.doesNotMatch(JSON.stringify(r).replace(/not a verdict[^"]*/g, ''), /\bsafe\b|recommend|\bgo\b|no-go/i);
});

test('findWindows: zero windows', () => {
  const r = W.findWindows(windSeries({ a: [60, 70, 80], b: [65, 75, 85] }), { maxWindKmh: 30 });
  assert.deepEqual(r.windows, []);
  assert.ok(r.caveats.length > 0);
  const empty = W.findWindows({ times: [], timesMs: [], models: {} }, { maxWindKmh: 30 });
  assert.deepEqual(empty.windows, []);
  // all null is not a window
  assert.deepEqual(W.findWindows(windSeries({ a: [null, null, null] }), { maxWindKmh: 30 }).windows, []);
});

test('findWindows: null gaps', () => {
  // every model null at index 3 splits the period
  const split = W.findWindows(windSeries({ a: [10, 10, 10, null, 10, 10, 10], b: [12, 12, 12, null, 12, 12, 12] }), { maxWindKmh: 30, minHours: 2 });
  assert.deepEqual(split.windows.map((w) => [w.startIndex, w.endIndex]), [[0, 2], [4, 6]]);
  assert.equal(W.findWindows(windSeries({ a: [10, 10, 10, null, 10, 10, 10] }), { maxWindKmh: 30, minHours: 3 }).windows.length, 0);
  // one model null: no window rests on the others alone, and the silent one is named
  const part = W.findWindows(windSeries({ a: [10, 10, 10, null, 10, 10, 10], b: [12, 12, 12, 12, 12, 12, 12] }), { maxWindKmh: 30, minHours: 2 });
  assert.deepEqual(part.windows.map((w) => [w.startIndex, w.endIndex, w.minModels]), [[0, 2, 2], [4, 6, 2]]);
  assert.deepEqual(part.dropouts.map((d) => [d.model, d.startIndex, d.endIndex, d.hidesWindow, d.lastValueKmh]), [['a', 3, 3, true, 10]]);
  // a jump in the time axis also splits
  const jump = W.findWindows(windSeries({ a: [10, 10, 10, 10, 10, 10], b: [10, 10, 10, 10, 10, 10] }, { skipAfter: 2 }), { maxWindKmh: 30 });
  assert.deepEqual(jump.windows.map((w) => [w.startIndex, w.endIndex]), [[0, 2], [3, 5]]);
});

test('findWindows: periods touching the series edges are marked open-ended', () => {
  const r = W.findWindows(windSeries({ a: [10, 10, 10, 60, 60, 10, 10, 10], b: [11, 11, 11, 61, 61, 11, 11, 11] }), { maxWindKmh: 30, minHours: 2 });
  assert.equal(r.windows.length, 2);
  assert.deepEqual([r.windows[0].touchesSeriesStart, r.windows[0].touchesSeriesEnd], [true, false]);
  assert.deepEqual([r.windows[1].touchesSeriesStart, r.windows[1].touchesSeriesEnd], [false, true]);
  assert.equal(r.windows[1].endIndex, 7);
  assert.equal(r.windows[1].hours, 2);
  const whole = W.findWindows(windSeries({ a: [1, 1, 1], b: [1, 1, 1] }), { maxWindKmh: 30 });
  assert.deepEqual([whole.windows[0].touchesSeriesStart, whole.windows[0].touchesSeriesEnd], [true, true]);
});

test('findWindows: model agreement never reads higher without headroom', () => {
  const three = (v, n = 4) => windSeries({ a: new Array(n).fill(v), b: new Array(n).fill(v), c: new Array(n).fill(v) });
  // three models in perfect agreement 1 km/h under the line
  const tight = W.findWindows(three(49), { maxWindKmh: 50 }).windows[0];
  assert.equal(tight.headroomKmh, 1);
  assert.equal(tight.modelAgreement.level, 'moderate');
  assert.ok(tight.modelAgreement.reasons.some((r) => /headroom/.test(r)));
  assert.equal(tight.modelAgreement.components.headroomKmh, 1);
  assert.equal(tight.modelAgreement.components.maxSpreadKmh, 0);
  assert.match(tight.modelAgreement.caveat, /not confidence/);
  // zero threshold, zero wind: no headroom at all
  assert.notEqual(W.findWindows(three(0), { maxWindKmh: 0 }).windows[0].modelAgreement.level, 'higher');
  // exactly at the margin (20 % of 50) is enough; just inside it is not
  assert.equal(W.findWindows(three(40), { maxWindKmh: 50 }).windows[0].modelAgreement.level, 'higher');
  assert.equal(W.findWindows(three(41), { maxWindKmh: 50 }).windows[0].modelAgreement.level, 'moderate');
  // headroom must also cover the model spread
  const spread = W.findWindows(windSeries({ a: [30, 30], b: [35, 35], c: [38, 38] }), { maxWindKmh: 50, minHours: 0 }).windows[0];
  assert.equal(spread.modelAgreement.level, 'higher'); // spread 8, headroom 12
  // lead time is measured from referenceTimeMs when given
  const s = three(10);
  const late = W.findWindows(s, { maxWindKmh: 30, referenceTimeMs: s.timesMs[0] - 100 * 3.6e6 }).windows[0];
  assert.equal(late.leadHours, 100);
  assert.equal(late.modelAgreement.level, 'moderate');
  assert.equal(late.modelAgreement.components.leadReference, 'supplied');
  assert.equal(late.modelAgreement.components.leadMeasuredFrom, 'the reference time supplied');
  // no code identifier leaks into user-facing text
  assert.ok(late.modelAgreement.reasons.some((x) => /after the reference time supplied/.test(x)));
  assert.ok(!JSON.stringify(late.modelAgreement).includes('referenceTimeMs'));
  assert.ok(!W.FLAGS.some((f) => /referenceTimeMs/.test(f)));
  const named = W.findWindows(s, { maxWindKmh: 30, referenceTimeMs: s.timesMs[0] - 100 * 3.6e6, referenceLabel: 'now' }).windows[0];
  assert.ok(named.modelAgreement.reasons.some((x) => /after now$/.test(x)));
  assert.match(W.findWindows(s, { maxWindKmh: 30 }).windows[0].modelAgreement.components.leadMeasuredFrom, /first timestamp/);
  assert.throws(() => W.findWindows(s, { maxWindKmh: 30, referenceTimeMs: 'now' }), TypeError);
});

test('findWindows: model agreement follows spread, agreement and lead time', () => {
  const level = (perModel, opts = {}) => W.findWindows(windSeries(perModel), { maxWindKmh: 30, ...opts }).windows[0].modelAgreement.level;
  assert.equal(level({ a: [10, 10, 10], b: [11, 11, 11], c: [12, 12, 12] }), 'higher');
  assert.equal(level({ a: [10, 10, 10], b: [11, 11, 11] }), 'moderate');             // two models
  assert.equal(level({ a: [10, 10, 10], b: [11, 11, 11], c: [20, 20, 20] }), 'moderate'); // spread 10 of 30
  assert.equal(level({ a: [5, 5, 5], b: [11, 11, 11], c: [25, 25, 25] }), 'low');     // spread 20 of 30
  assert.equal(level({ a: [10, 10, 10] }), 'low');                                    // single model
  // median criterion admits a step where one model is over; that disagreement is reported
  const s = { a: [10, 10, 10], b: [11, 11, 11], c: [45, 12, 12] };
  assert.equal(W.findWindows(windSeries(s), { maxWindKmh: 30 }).windows[0].startIndex, 1);
  const med = W.findWindows(windSeries(s), { maxWindKmh: 30, criterion: 'median' }).windows[0];
  assert.equal(med.startIndex, 0);
  assert.equal(med.modelAgreement.level, 'low');
  // lead time
  const long = Object.fromEntries(['a', 'b', 'c'].map((k) => [k, Array.from({ length: 130 }, (_, i) => (i < 80 || (i > 100 && i < 125) ? 60 : 10))]));
  const lv = W.findWindows(windSeries(long), { maxWindKmh: 30 }).windows.map((w) => w.modelAgreement.level);
  assert.deepEqual(lv, ['moderate', 'low']);
});

test('findWindows on the multi-model fixture via altM', () => {
  const s = W.parseOpenMeteo(fixture('openmeteo-multi-model.json'));
  const r = W.findWindows(s, { maxWindKmh: 30, minHours: 3, altM: 8849 });
  assert.equal(r.altM, 8849);
  // GFS wind is null at hour 10, so the calm spell is two windows and not one over it.
  assert.deepEqual(r.windows.map((x) => [x.startIndex, x.endIndex]), [[6, 9], [11, 15]]);
  assert.equal(r.dropouts.length, 1);
  const w = r.windows[0];
  assert.equal(w.minModels, 3);
  assert.equal(w.modelAgreement.level, 'moderate');
  assert.equal(W.findWindows(s, { maxWindKmh: 30, minHours: 12, altM: 8849 }).windows.length, 0);
  assert.equal(W.findWindows(s, { maxWindKmh: 15, altM: 8849 }).windows.length, 0);
});

test('pressure helpers', () => {
  // PM s1: West equation gives about 253 Torr on the Everest summit and 760 at sea level
  near(W.hPaToTorr(W.westPressureHpa(8848)), 253, 0.5);
  near(W.hPaToTorr(W.westPressureHpa(0)), 760, 0.5);
  near(W.equivalentAltitudeFromHpaM(W.westPressureHpa(7000)), 7000, 1e-6);
  near(W.inspiredPO2TorrFromHpa(W.torrToHPa(253)), 43.1, 0.05); // PM s1
  assert.ok(W.equivalentAltitudeFromHpaM(302) > W.equivalentAltitudeFromHpaM(340));
  assert.equal(W.equivalentAltitudeFromHpaM(null), null);
  assert.equal(W.inspiredPO2TorrFromHpa(undefined), null);
  const t = [0, 1, 2, 3].map((h) => h * 12 * 3.6e6);
  assert.deepEqual(W.pressureTrend([335, 334, 329, null], t, 24), [null, null, -6, null]);
});

test('summitPressure returns ranges across models', () => {
  const s = W.parseOpenMeteo(fixture('openmeteo-multi-model.json'));
  const p = W.summitPressure(s, 8849);
  assert.equal(p.modelCount[0], 3);
  const r = p.pressureHpa[0];
  assert.ok(r.min <= r.median && r.median <= r.max && r.min < r.max);
  assert.ok(r.min > 300 && r.max < 400);
  const e = p.equivalentAltitudeM[0];
  assert.ok(e.min <= e.median && e.median <= e.max);
  assert.ok(p.inspiredPO2Torr[0].min <= p.inspiredPO2Torr[0].max);
  assert.equal(p.verified, false);
  assert.equal(p.trend24hHpa.length, 24);
});

test('ERA5 replay: normalised shape runs through the same functions; CSV adapter is a stub', () => {
  const times = ['1996-05-10T00:00:00Z', '1996-05-10T01:00:00Z', '1996-05-10T02:00:00Z'];
  const lvl = (z, w, t) => ({ windKmh: [w, w, null], windDirDeg: [270, 270, 270], tempC: [t, t, t], geopotentialM: [z, z, z] });
  const s = W.makeReplaySeries({ times, levels: { 400: lvl(7500, 40, -18), 300: lvl(9500, 80, -34) } });
  assert.equal(s.meta.kind, 'reanalysis');
  assert.deepEqual(Object.keys(s.models), ['era5']);
  assert.ok(s.flags.some((f) => /reanalysis/.test(f)));
  const a = W.atAltitude(s, 8500);
  near(a.models.era5.windKmh[0], 60);
  assert.equal(a.models.era5.windKmh[2], null);
  const r = W.findWindows(s, { maxWindKmh: 70, altM: 8500 });
  assert.deepEqual([r.windows[0].startIndex, r.windows[0].endIndex], [0, 1]);
  // a replay gets a reanalysis caveat, not a forecast agreement level
  assert.equal(r.kind, 'reanalysis');
  assert.equal(r.windows[0].modelAgreement.level, null);
  assert.equal(r.windows[0].modelAgreement.kind, 'reanalysis');
  assert.match(r.windows[0].modelAgreement.caveat, /reconstructions/);
  assert.ok(r.caveats.some((c) => /Reanalysis replay/.test(c)));
  assert.ok(W.summitPressure(s, 8500).pressureHpa[0].median > 300);
  assert.throws(() => W.makeReplaySeries({ times, levels: { 300: { windKmh: [1] } } }), RangeError);
  assert.throws(() => W.parseCdsTimeseriesCsv('a,b\n1,2'), /not implemented/);
  assert.match(W.REPLAY_SERIES_SHAPE.meta, /reanalysis/);
});

test('core/weather.js imports nothing (browser-loadable)', () => {
  const src = readFileSync(new URL('../core/weather.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /^\s*import\s/m);
  assert.doesNotMatch(src, /node:/);
});

test('pressure helpers that take hPa say so in their names', async () => {
  // physiology.js exports equivalentAltitudeM / inspiredPO2Torr taking Torr; weather must not reuse those names.
  assert.equal(W.equivalentAltitudeM, undefined);
  assert.equal(W.inspiredPO2Torr, undefined);
  const P = await import('../core/physiology.js');
  const hpa = 337; // Everest summit pressure
  near(W.equivalentAltitudeFromHpaM(hpa), P.equivalentAltitudeM(P.pressureFromHpa(hpa)), 1e-3);
  near(W.inspiredPO2TorrFromHpa(hpa), P.inspiredPO2Torr(P.pressureFromHpa(hpa)), 1e-3);
  near(W.equivalentAltitudeFromHpaM(hpa), 8845, 5);
  const shared = Object.keys(W).filter((k) => typeof W[k] === 'function' && typeof P[k] === 'function');
  assert.deepEqual(shared, [], 'no function name is exported by both science modules');
});

test('parseOpenMeteo: units are converted consistently or flagged, never guessed', () => {
  const resp = (hourly_units) => ({
    ...(hourly_units ? { hourly_units } : {}),
    hourly: {
      time: ['2026-01-01T00:00'], temperature_2m: [-13], temperature_300hPa: [-13], wind_speed_300hPa: [100],
      wind_speed_10m: [10], wind_gusts_10m: [20], geopotential_height_300hPa: [9000],
    },
  });
  const ok = { temperature_2m: '°C', temperature_300hPa: '°C', wind_speed_300hPa: 'km/h', wind_speed_10m: 'km/h', wind_gusts_10m: 'km/h', geopotential_height_300hPa: 'm' };
  assert.deepEqual(W.parseOpenMeteo(resp(ok)).flags, []);

  // Fahrenheit: surface and level temperature get the same conversion
  const f = W.parseOpenMeteo(resp({ ...ok, temperature_2m: '°F', temperature_300hPa: '°F' })).models.unspecified;
  near(f.levels[300].tempC[0], -25, 1e-9);
  near(f.surface.temperature_2m[0], -25, 1e-9);

  // unrecognised wind unit: dropped and flagged, not read as km/h
  const bad = W.parseOpenMeteo(resp({ ...ok, wind_speed_300hPa: 'ft/s', wind_gusts_10m: 'furlong/fortnight' }));
  assert.deepEqual(bad.models.unspecified.levels[300].windKmh, [null]);
  assert.deepEqual(bad.models.unspecified.surface.wind_gusts_10m, [null]);
  assert.deepEqual(bad.models.unspecified.surface.wind_speed_10m, [10]);
  assert.equal(bad.flags.filter((x) => /unrecognised unit/.test(x)).length, 2);
  assert.ok(bad.flags.some((x) => /wind_speed_300hPa/.test(x) && /ft\/s/.test(x)));
  // the flag reaches consumers of the interpolated series
  assert.ok(W.atAltitude(bad, 9000).flags.some((x) => /unrecognised unit/.test(x)));

  // recognised alternatives convert
  const alt = W.parseOpenMeteo(resp({ ...ok, wind_speed_300hPa: 'kn', wind_speed_10m: 'mp/h', temperature_300hPa: 'K', geopotential_height_300hPa: 'ft' })).models.unspecified;
  near(alt.levels[300].windKmh[0], 185.2, 1e-9);
  near(alt.surface.wind_speed_10m[0], 16.09344, 1e-9);
  near(alt.levels[300].tempC[0], -286.15, 1e-9);
  near(alt.levels[300].geopotentialM[0], 2743.2, 1e-9);

  // no hourly_units at all: values kept under the assumed units, with a flag saying so
  const none = W.parseOpenMeteo(resp(null));
  assert.deepEqual(none.models.unspecified.levels[300].windKmh, [100]);
  assert.equal(none.flags.filter((x) => /no unit declared for 6 variable/.test(x)).length, 1);
  // partially missing
  const { wind_speed_300hPa: _omit, ...partial } = ok;
  assert.ok(W.parseOpenMeteo(resp(partial)).flags.some((x) => /no unit declared for 1 variable\(s\) \(wind_speed_300hPa\)/.test(x)));
});

test('fixtures parse without unit flags', () => {
  for (const f of ['openmeteo-multi-model.json', 'openmeteo-single-model.json']) {
    assert.deepEqual(W.parseOpenMeteo(fixture(f)).flags.filter((x) => /unit/.test(x)), [], f);
  }
});

test('findWindows: reanalysis replay is not scored by forecast lead time', () => {
  const n = 200;
  const wind = Array.from({ length: n }, (_, i) => (i >= 150 ? 10 : 90));
  const lvl = (z) => ({ windKmh: wind, geopotentialM: new Array(n).fill(z) });
  const times = Array.from({ length: n }, (_, i) => new Date(Date.UTC(1996, 4, 1) + i * 3.6e6).toISOString());
  const s = W.makeReplaySeries({ times, levels: { 400: lvl(7500), 300: lvl(9500) } });
  assert.equal(W.atAltitude(s, 8500).meta.kind, 'reanalysis'); // meta survives interpolation
  for (const series of [s, W.atAltitude(s, 8500)]) {
    const r = W.findWindows(series, { maxWindKmh: 30, altM: 8500 });
    const w = r.windows[0];
    assert.equal(w.startIndex, 150);
    assert.equal(w.leadHours, null);
    assert.equal(w.modelAgreement.level, null);
    assert.equal(w.modelAgreement.components.leadHours, null);
    assert.doesNotMatch(JSON.stringify(w.modelAgreement.reasons), /h after|into the series/);
  }
  // the same data labelled as a forecast is still marked down for lead time
  const fc = W.findWindows({ ...s, meta: { ...s.meta, kind: 'forecast' } }, { maxWindKmh: 30, altM: 8500 }).windows[0];
  assert.equal(fc.leadHours, 150);
  assert.equal(fc.modelAgreement.level, 'low');
});

test('default request: documented levels and current model identifiers', () => {
  assert.deepEqual(W.DEFAULT_PRESSURE_LEVELS_HPA, [250, 300, 400, 500, 600, 700]);
  assert.deepEqual(W.DEFAULT_MODELS, ['ecmwf_ifs025', 'ncep_gfs_seamless', 'dwd_icon_seamless']);
  assert.deepEqual(W.OPTIONAL_MODELS, ['ecmwf_aifs025_single']);
  const url = W.buildForecastUrl({ lat: 28, lon: 87, models: [...W.DEFAULT_MODELS, ...W.OPTIONAL_MODELS] });
  assert.ok(url.includes('dwd_icon_seamless,ecmwf_aifs025_single'));
  assert.ok(W.FLAGS.some((f) => /ncep_gfs_seamless/.test(f) && /not tested/.test(f)));
  assert.ok(W.FLAGS.some((f) => /350 hPa is not a documented level/.test(f)));
  assert.ok(W.FLAGS.some((f) => /interpolated to hourly/.test(f)));
  assert.match(W.LICENCE_NOTES.openMeteoData, /link must be shown/);
  assert.match(W.LICENCE_NOTES.ecmwfOpenData, /12 runs/);
  for (const f of ['openmeteo-multi-model.json', 'openmeteo-single-model.json']) {
    assert.match(fixture(f)._note, /documentation pages/);
    assert.match(fixture(f)._note, /NOT checked against a live response/);
  }
});

test('600 and 700 hPa give interpolated values at base-camp heights', () => {
  const s = W.parseOpenMeteo(fixture('openmeteo-multi-model.json'));
  for (const altM of [5300, 4500, 3600]) {
    const a = W.atAltitude(s, altM);
    for (const name of W.DEFAULT_MODELS) {
      const m = a.models[name];
      assert.ok(Number.isFinite(m.tempC[0]) && Number.isFinite(m.pressureHpa[0]), `${name} at ${altM} m`);
      assert.equal(m.extrapolated[0], false);
    }
  }
  assert.deepEqual(W.atAltitude(s, 5300).models.ecmwf_ifs025.bracketHpa[0], { lower: 600, upper: 500 });
  // without the two lower levels the same height is out of reach
  const upper = { ...s, models: Object.fromEntries(Object.entries(s.models).map(([k, m]) => [k, {
    ...m, levels: Object.fromEntries(Object.entries(m.levels).filter(([hpa]) => Number(hpa) <= 500)),
  }])) };
  assert.equal(W.atAltitude(upper, 5300).models.ecmwf_ifs025.tempC[0], null);
});

test('parseOpenMeteo still reads stored data keyed by the old model identifiers', () => {
  const stored = { hourly: {
    time: ['2026-05-18T00:00', '2026-05-18T01:00'],
    wind_speed_300hPa_gfs_seamless: [70, 72], geopotential_height_300hPa_gfs_seamless: [9600, 9600],
    wind_speed_400hPa_gfs_seamless: [50, 52], geopotential_height_400hPa_gfs_seamless: [7600, 7600],
    wind_speed_350hPa_icon_seamless: [60, 61], geopotential_height_350hPa_icon_seamless: [8500, 8500],
    wind_speed_300hPa_icon_seamless: [68, 69], geopotential_height_300hPa_icon_seamless: [9590, 9590],
  } };
  const s = W.parseOpenMeteo(stored);
  assert.deepEqual(Object.keys(s.models).sort(), ['gfs_seamless', 'icon_seamless']);
  assert.equal(s.models.icon_seamless.levels[350].windKmh[1], 61);
  near(W.atAltitude(s, 8600).models.gfs_seamless.windKmh[0], 60);
  assert.equal(W.canonicalModelId('gfs_seamless'), 'ncep_gfs_seamless');
  assert.equal(W.canonicalModelId('icon_seamless'), 'dwd_icon_seamless');
  assert.equal(W.canonicalModelId('ecmwf_ifs025'), 'ecmwf_ifs025');
});
