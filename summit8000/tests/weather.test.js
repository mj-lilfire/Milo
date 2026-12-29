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
  for (const hpa of [300, 350, 400, 500]) {
    for (const v of ['wind_speed', 'wind_direction', 'temperature', 'geopotential_height']) {
      assert.ok(url.includes(`${v}_${hpa}hPa`), `${v}_${hpa}hPa`);
    }
  }
  assert.ok(url.includes('temperature_2m') && url.includes('surface_pressure'));
  assert.ok(url.includes('latitude=27.9881&longitude=86.925&elevation=8849'));
  assert.ok(url.includes('models=ecmwf_ifs025,gfs_seamless,icon_seamless'));
  assert.ok(url.includes('forecast_days=5') && url.includes('wind_speed_unit=kmh') && url.includes('timezone=GMT'));

  const self = W.buildForecastUrl({ lat: 1, lon: 2, baseUrl: 'http://localhost:8080/v1/forecast', models: ['gfs_seamless'], pressureLevelsHpa: [300] });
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
  assert.ok(W.FLAGS.some((f) => /from memory/.test(f)));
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
  assert.deepEqual(Object.keys(s.models).sort(), ['ecmwf_ifs025', 'gfs_seamless', 'icon_seamless']);
  assert.equal(s.times.length, 24);
  assert.equal(s.times[0], '2026-05-18T00:00:00.000Z');
  assert.equal(s.timesMs[1] - s.timesMs[0], 3.6e6);
  const g = s.models.gfs_seamless.levels[300];
  assert.equal(g.windKmh[0], 74);
  assert.equal(g.windKmh[10], null);
  assert.equal(g.geopotentialM[0], 9608);
  assert.equal(g.windDirDeg[0], 274);
  // level present in the response but entirely null
  assert.ok(s.models.ecmwf_ifs025.levels[350].windKmh.every((v) => v === null));
  assert.equal(s.models.icon_seamless.surface.surface_pressure.length, 24);
  assert.equal(s.meta.responseElevationM, 8849);
  assert.equal(s.meta.verifiedShape, false);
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
  assert.deepEqual(a.models.gfs_seamless.bracketHpa[0], { lower: 350, upper: 300 });
  assert.equal(a.models.gfs_seamless.windKmh[10], null);
  assert.ok(a.models.gfs_seamless.pressureHpa[0] > 300 && a.models.gfs_seamless.pressureHpa[0] < 350);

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
  assert.equal(w.confidence.level, 'higher');
  assert.equal(w.confidence.verified, false);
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
  // one model null: the period continues on the others but confidence drops
  const part = W.findWindows(windSeries({ a: [10, 10, 10, null, 10, 10, 10], b: [12, 12, 12, 12, 12, 12, 12] }), { maxWindKmh: 30, minHours: 2 });
  assert.equal(part.windows.length, 1);
  assert.equal(part.windows[0].minModels, 1);
  assert.equal(part.windows[0].confidence.level, 'low');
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

test('findWindows: confidence follows spread, agreement and lead time', () => {
  const level = (perModel, opts = {}) => W.findWindows(windSeries(perModel), { maxWindKmh: 30, ...opts }).windows[0].confidence.level;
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
  assert.equal(med.confidence.level, 'low');
  // lead time
  const long = Object.fromEntries(['a', 'b', 'c'].map((k) => [k, Array.from({ length: 130 }, (_, i) => (i < 80 || (i > 100 && i < 125) ? 60 : 10))]));
  const lv = W.findWindows(windSeries(long), { maxWindKmh: 30 }).windows.map((w) => w.confidence.level);
  assert.deepEqual(lv, ['moderate', 'low']);
});

test('findWindows on the multi-model fixture via altM', () => {
  const s = W.parseOpenMeteo(fixture('openmeteo-multi-model.json'));
  const r = W.findWindows(s, { maxWindKmh: 30, minHours: 6, altM: 8849 });
  assert.equal(r.altM, 8849);
  assert.equal(r.windows.length, 1);
  const w = r.windows[0];
  assert.deepEqual([w.startIndex, w.endIndex, w.hours], [6, 15, 9]);
  assert.equal(w.minModels, 2); // GFS wind is null at hour 10
  assert.equal(w.confidence.level, 'moderate');
  assert.equal(W.findWindows(s, { maxWindKmh: 30, minHours: 12, altM: 8849 }).windows.length, 0);
  assert.equal(W.findWindows(s, { maxWindKmh: 15, altM: 8849 }).windows.length, 0);
});

test('pressure helpers', () => {
  // PM s1: West equation gives about 253 Torr on the Everest summit and 760 at sea level
  near(W.hPaToTorr(W.westPressureHpa(8848)), 253, 0.5);
  near(W.hPaToTorr(W.westPressureHpa(0)), 760, 0.5);
  near(W.equivalentAltitudeM(W.westPressureHpa(7000)), 7000, 1e-6);
  near(W.inspiredPO2Torr(W.torrToHPa(253)), 43.1, 0.05); // PM s1
  assert.ok(W.equivalentAltitudeM(302) > W.equivalentAltitudeM(340));
  assert.equal(W.equivalentAltitudeM(null), null);
  assert.equal(W.inspiredPO2Torr(undefined), null);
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
  assert.equal(r.windows[0].confidence.level, 'low'); // one reanalysis is one model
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
