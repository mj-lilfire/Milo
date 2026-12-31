// What a forecast does not say: hours without data, a model that falls silent, an old fetch, a limit nobody set, and
// figures nobody entered. One test, or more, for each finding of the review of commit 853b624.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as W from '../core/weather.js';
import * as S from '../core/simulate.js';
import * as P from '../app/views/plan-logic.js';
import * as WM from '../app/views/weather-model.js';
import { routePatch } from '../app/store.js';
import { buildSampleScenario } from '../app/scenario.js';
import { altitudeBand } from '../app/views/live-logic.js';
import { peaks, readJson } from './helpers/terrain-files.js';

// Loaded so that a version without it fails test by test, not as a file.
const words = await import('../app/views/wind-words.js').catch(() => ({}));
const H = 3600000, route = readJson('data/routes/everest-south-col.json'), peak = peaks.find((p) => p.id === 'everest');
const MODELS = ['ecmwf_ifs025', 'ncep_gfs_seamless', 'dwd_icon_seamless'];
const iso = (ms) => new Date(ms).toISOString();

/** A parsed forecast. wind(model, i) gives km/h, or null for no data. */
function forecast({ t0, n = 96, wind = () => 30, temp = () => -25, fetchedAt = null }) {
  const start = Date.parse(t0), hourly = { time: Array.from({ length: n }, (_, i) => iso(start + i * H).slice(0, 16)) }, hourly_units = {};
  for (const m of MODELS) for (const [hpa, z] of [[300, 9600], [400, 7500], [500, 5850], [600, 4400]]) {
    const put = (k, unit, f) => { hourly[`${k}_${hpa}hPa_${m}`] = Array.from({ length: n }, (_, i) => f(i)); hourly_units[`${k}_${hpa}hPa_${m}`] = unit; };
    put('wind_speed', 'km/h', (i) => wind(m, i)); put('wind_direction', '\u00b0', () => 270); put('temperature', '\u00b0C', (i) => temp(i)); put('geopotential_height', 'm', () => z);
  }
  const s = W.parseOpenMeteo({ latitude: 28, longitude: 87, elevation: 8849, utc_offset_seconds: 0, hourly, hourly_units });
  return fetchedAt ? { ...s, meta: { ...s.meta, fetchedAt } } : s;
}

// The push leaves at 00:00 local (18:15 UTC the day before) with a turnaround at 13:00.
const base = P.setPush(P.newPlan(route, peak, { seasonYear: 2027 }), route, { startTimeLocal: '00:00', turnaroundTimeLocal: '13:00' });
const summitDate = P.dayDate(base.startDate, P.summitDayOf(base, route).summitDay), day0 = iso(Date.parse(`${summitDate}T00:00:00Z`) - 24 * H);
const run = (plan, series, more = {}) => { const r = P.runPlan(plan, { route, peak, weatherSeries: series, thresholdKmh: 50, ...more }); assert.ok(r.ok, JSON.stringify(r.problems)); return r.result; };
// Hour i of the series is day0 + i h. The push starts at hour 18:15.
const until = (i) => (m, k) => (k < i ? 30 : null);

test('1 a forecast with every hour is full, with no word of anything missing', () => {
  const r = run(base, forecast({ t0: day0 })), w = r.summitDay.weather;
  assert.equal(w.coverage, 'full');
  assert.equal(w.windHours.knownHours, w.windHours.totalHours);
  assert.equal(w.noArrivalFigure, null);
  assert.deepEqual(w.candidateWindows.dropouts, []);
  const row = P.compareRows(r, r).rows.find((q) => q.metric === 'windKmhOverPush');
  assert.equal(row.noteA, null);
  assert.equal(P.forecastAlignment(base, route, forecast({ t0: day0 })).coverage, 'full');
});

test('1 plan: time stamps without values are not coverage, and the hours that are known are counted', () => {
  // Stamps run on; the values stop two hours into the push.
  const r = run(base, forecast({ t0: day0, wind: until(21) })), w = r.summitDay.weather;
  assert.equal(w.coverage, 'partial');
  assert.ok(Math.abs(w.windHours.knownHours - 1.75) < 1e-9);
  assert.match(S.hoursKnownText('wind', w.windHours), /^wind for 2 of \d\d hours; the rest is not known$/);
  assert.match(P.compareRows(r, r).rows.find((q) => q.metric === 'windKmhOverPush').noteA, /wind for 2 of \d\d hours; the rest is not known/);
});

test('1 plan: a gap in the middle is partial although both ends have data', () => {
  const w = run(base, forecast({ t0: day0, wind: (m, i) => (i > 21 && i < 27 ? null : 30) })).summitDay.weather;
  assert.equal(w.coverage, 'partial');
  assert.equal(w.windHours.known.length, 2);
});

test('1 plan: no value in any hour of the push is no data, not a figure', () => {
  const w = run(base, forecast({ t0: day0, wind: until(12) })).summitDay.weather;
  assert.equal(w.coverage, 'none');
  assert.equal(w.windKmh, null);
});

test('1 wind panel: the alignment counts hours of the push, not dates', () => {
  // The summit date is in the series, the values end three hours into the push.
  const a = P.forecastAlignment(base, route, forecast({ t0: day0, n: 22 }));
  assert.equal(a.coverage, 'partial');
  assert.equal(a.summitDayCovered, false);
  assert.match(S.hoursKnownText('wind', a), /^wind for 3 of 13 hours/);
  const nulls = P.forecastAlignment(base, route, forecast({ t0: day0, wind: until(10) }));
  assert.equal(nulls.coverage, 'none');
  // An evening start is on the day before: the date offered has that evening in the forecast.
  const eve = P.setPush(base, route, { startTimeLocal: '21:00', turnaroundTimeLocal: '13:00', eveningStart: true }), s = forecast({ t0: '2027-03-01T00:00:00Z', n: 120 });
  assert.equal(P.forecastAlignment({ ...eve, startDate: P.forecastAlignment(eve, route, s).alignedStartDate }, route, s).coverage, 'full');
});

test('2 no wind at the summit arrival from another hour: the forecast has ended', () => {
  // The North Col route lists hours for every leg, so it has an expected arrival: 07:30 for a start at 00:00.
  const north = readJson('data/routes/everest-north-col.json');
  const plan = P.setPush(P.newPlan(north, peak, { seasonYear: 2027 }), north, { startTimeLocal: '00:00', turnaroundTimeLocal: '13:00' });
  const go = (wind) => P.runPlan(plan, { route: north, peak, thresholdKmh: 50, weatherSeries: forecast({ t0, wind }) }).result.summitDay;
  const t0 = iso(Date.parse(P.runPlan(plan, { route: north, peak }).result.summitDay.start.utc)), arrival = Date.parse(go(() => 30).arrival.expected.utc);
  const ok = go(() => 30).weather;
  assert.ok(Math.abs(Date.parse(ok.atExpectedArrival.seriesTime.utc) - arrival) <= H / 2);
  assert.equal(ok.noArrivalFigure, null);
  const cut = go((m, i) => (i < 4 ? 30 : null)).weather;
  assert.equal(cut.atExpectedArrival, null);
  assert.equal(cut.noArrivalFigure, 'the forecast ends before the expected arrival');
  const gap = go((m, i) => (i > 5 && i < 10 ? null : 30)).weather;
  assert.equal(gap.atExpectedArrival, null);
  assert.equal(gap.noArrivalFigure, 'the forecast has no data around the expected arrival');
});

test('2 a value stands only for its own hour or between two neighbours, never past the end', () => {
  const t = [0, 1, 2, 3, 6].map((h) => h * H), all = () => true;
  assert.equal(W.valueIndexAt(t, all, 2 * H), 2);
  assert.equal(W.valueIndexAt(t, all, 1.4 * H), 1);
  assert.equal(W.valueIndexAt(t, all, 6.2 * H), -1, 'past the end');
  assert.equal(W.valueIndexAt(t, all, -0.1 * H), -1, 'before the start');
  assert.equal(W.valueIndexAt(t, all, 3.2 * H), -1, 'in a gap of three hours');
  assert.equal(W.valueIndexAt(t, (i) => i !== 2, 2 * H), -1, 'its own step is empty');
});

test('2 live and weather: the clock in a gap or past the end has no figure', () => {
  const s = forecast({ t0: '2027-05-18T00:00:00Z', wind: (m, i) => (i === 5 || i > 20 ? null : 30) }), t = Date.parse('2027-05-18T00:00:00Z');
  const band = altitudeBand(s, 8849);
  assert.equal(words.rowAt(band, t + 4 * H).wind.median, 30);
  for (const h of [5, 4.9, 20.2, 30]) assert.equal(words.rowAt(band, t + h * H).wind, null, `hour ${h}`);
  assert.equal(WM.nearestIndex(s.timesMs, t + 500 * H).index, -1, 'not the first step');
});

test('3 a model that falls silent opens no window, and is named with the time it went', () => {
  const s = forecast({ t0: '2027-05-18T00:00:00Z', n: 72, wind: (m, i) => (m.startsWith('ncep') ? (i < 24 ? 95 : null) : 30) });
  const r = W.findWindows(s, { maxWindKmh: 50, altM: 8849 });
  assert.deepEqual(r.windows, []);
  assert.equal(r.dropouts.length, 1);
  assert.equal(r.dropouts[0].hidesWindow, true);
  const text = words.silentText(r, (ms) => iso(ms).slice(5, 16)).join(' ');
  assert.match(text, /^NOAA GFS has no data from 05-19T00:00 on, so no candidate window is given there, although the other models are at or below the limit\. Last value before that: 95 km\/h for 05-18T23:00\.$/);
});

test('3 a calm model that falls silent closes the window too; full data opens it with nothing said', () => {
  const at = '2027-05-18T00:00:00Z', find = (wind) => W.findWindows(forecast({ t0: at, n: 72, wind }), { maxWindKmh: 50, altM: 8849 });
  const cut = find((m, i) => (m.startsWith('dwd') && i >= 30 ? null : 30));
  assert.deepEqual(cut.windows.map((w) => [w.startIndex, w.endIndex, w.touchesSeriesEnd]), [[0, 29, true]]);
  const good = find(() => 30);
  assert.deepEqual(good.windows.map((w) => [w.startIndex, w.endIndex]), [[0, 71]]);
  assert.deepEqual(words.silentText(good, iso), []);
});

test('3 a model that never reported is named as absent; a window from one model says so', () => {
  const s = forecast({ t0: '2027-05-18T00:00:00Z', n: 48, wind: (m) => (m.startsWith('ecmwf') ? 30 : null) });
  const r = W.findWindows(s, { maxWindKmh: 50, altM: 8849 });
  assert.deepEqual([...r.absentModels].sort(), ['dwd_icon_seamless', 'ncep_gfs_seamless']);
  assert.match(words.silentText(r, iso)[0], /gave no wind at all in this forecast/);
  assert.equal(r.windows[0].minModels, 1);
  assert.match(WM.windowDisplay(r.windows[0], 0).models, /one model only/);
});

test('3 plan: the same windows, and the silent model, reach the summit day', () => {
  const w = run(base, forecast({ t0: day0, wind: (m, i) => (m.startsWith('ncep') ? (i < 20 ? 95 : null) : 30) })).summitDay.weather;
  assert.deepEqual(w.candidateWindows.windows, []);
  assert.equal(w.candidateWindows.dropouts[0].model, 'ncep_gfs_seamless');
});

test('3 plan: a model with hours missing over the push is named beside the range, with or without a limit', () => {
  const s = forecast({ t0: day0, wind: (m, i) => (m.startsWith('ncep') && i > 20 ? null : 30) });
  assert.deepEqual(run(base, s, { thresholdKmh: null }).summitDay.weather.modelsWithGaps, ['ncep_gfs_seamless']);
  assert.deepEqual(run(base, forecast({ t0: day0 })).summitDay.weather.modelsWithGaps, []);
});

test('4 the limit is the sample\u2019s until it is set, and an empty one stays empty', () => {
  const open = (state, id) => ({ ...state, ...routePatch(state, { route: { id }, peak: {}, terrain: null, buildScenario: () => ({ forecast: {}, now: 'x', thresholdKmh: 50 }) }) });
  let st = open({ thresholdKmh: null, routeSessions: {} }, 'a');
  assert.deepEqual([st.thresholdKmh, st.thresholdIsSample], [50, true]);
  assert.equal(words.limitOf(st).whose, 'the sample limit');
  st = open({ ...st, ...words.ownLimit(null) }, 'b');
  assert.equal(st.thresholdKmh, null, 'an emptied limit does not come back with another route');
  st = open({ ...st, ...words.ownLimit(50) }, 'a');
  assert.equal(words.limitOf(st).whose, 'your limit', 'the same figure, once entered, is the person\u2019s own');
});

test('4 the core and the plan say whose limit it is, and look for no window without one', () => {
  const s = forecast({ t0: day0 });
  assert.equal(run(base, s, { thresholdIsSample: true }).summitDay.weather.candidateWindows.thresholdSource, 'sample value');
  assert.equal(run(base, s).summitDay.weather.candidateWindows.thresholdSource, 'user input');
  assert.equal(run(base, s, { thresholdKmh: null }).summitDay.weather.candidateWindows, null);
  assert.ok(!W.findWindows(s, { maxWindKmh: 50, altM: 8849, thresholdSource: 'sample value' }).caveats.some((c) => /threshold you entered/.test(c)));
});

test('5 the sample sign follows what is on the screen: team, forecast and limit', () => {
  const sc = buildSampleScenario(route, peak), live = forecast({ t0: day0 });
  const own = { ...sc, plan: { ...sc.plan, sample: false }, team: sc.team.map((m) => ({ ...m, entered: true })), fixes: {} };
  const at = (more) => words.sampleOnScreen({ scenario: own, weatherSeries: live, thresholdKmh: 40, thresholdIsSample: false, ...more });
  assert.equal(at({}), false);
  assert.equal(at({ weatherSeries: sc.forecast }), true, 'back to the sample forecast');
  assert.equal(at({ thresholdKmh: 50, thresholdIsSample: true }), true, 'the sample limit is drawn');
  assert.equal(at({ scenario: sc }), true);
  assert.equal(at({ scenario: { ...own, team: 'not a list' } }), true, 'a team that cannot be read keeps the sign on, and nothing fails');
  assert.match(fs.readFileSync(new URL('../app/main.js', import.meta.url), 'utf8'), /sampleOnScreen\(st\)/);
});

test('6 a forecast says when it was fetched and how old it is, and is called old after the stated hours', () => {
  const s = forecast({ t0: day0, fetchedAt: '2027-05-18T04:00:00.000Z' }), t = Date.parse('2027-05-18T04:00:00Z');
  assert.equal(words.forecastAge(s, t + 3 * 24 * H).text, 'fetched 18 May 04:00 UTC, 3 days ago');
  assert.match(words.forecastAge(s, t + 3 * 24 * H).warning, /Old forecast/);
  assert.equal(words.forecastAge(s, t + W.OLD_AFTER_HOURS * H).warning, null);
  assert.equal(words.forecastAge(s, t + 20 * 60000).text, 'fetched 18 May 04:00 UTC, 20 minutes ago');
  assert.equal(words.forecastAge(buildSampleScenario(route, peak).forecast, t), null, 'a sample is not old');
});

test('6 what is still sample is read from the state; windows that ended are not offered', () => {
  const sc = buildSampleScenario(route, peak);
  assert.match(words.stillSample({ scenario: sc, weatherSeries: null, thresholdKmh: 50, thresholdIsSample: true }), /^Still sample data: plan, 5 team positions, wind limit and clock\.$/);
  const own = { ...sc, plan: { ...sc.plan, sample: false }, team: sc.team.map((m) => ({ ...m, entered: true })), fixes: {} };
  assert.equal(words.stillSample({ scenario: own, weatherSeries: null, thresholdKmh: null, clockReal: true }), '');
  const { open, over } = words.splitWindows([{ endMs: 5 }, { endMs: 10 }, { endMs: 20 }], 10);
  assert.deepEqual([open.length, over.length], [2, 1]);
  assert.match(words.overText(1), /1 earlier window is over/);
});

test('7 a turnaround before the start is read as the next day, dated, and asked about', () => {
  const plan = P.setPush(base, route, { startTimeLocal: '06:00', turnaroundTimeLocal: '05:00' });
  const t = P.turnaroundOf(plan, route);
  assert.equal(t.nextDay, true);
  assert.equal(t.date, P.dayDate(summitDate, 1));
  assert.match(t.question, /05:00, is before the start, 06:00.*23 hours after the start\. Is that what you mean\?/);
  const m = P.summitModel(run(plan, null), route);
  assert.equal(m.turnaroundNextDay, true);
  assert.equal(m.turnaroundQuestion, t.question);
  assert.match(P.turnaroundOf(P.setPush(base, route, { startTimeLocal: '06:00', turnaroundTimeLocal: '06:00' }), route).question, /the same as the start/);
});

test('7 an ordinary turnaround is not asked about, an evening start included', () => {
  assert.equal(P.turnaroundOf(base, route).question, null);
  const eve = P.setPush(base, route, { startTimeLocal: '21:00', turnaroundTimeLocal: '13:00', eveningStart: true });
  const t = P.turnaroundOf(eve, route);
  assert.deepEqual([t.question, t.nextDay, t.date], [null, true, summitDate]);
});

test('8 oxygen starts empty and the plan asks; a flow of 0 leaves no "oxygen remaining"', () => {
  const plan = P.setOxygen(base, 0, {}, route), out = P.runPlan(plan, { route, peak });
  assert.equal(out.ok, false);
  assert.deepEqual(out.problems.map((p) => p.path), ['team[0].oxygen.bottles[0].litres', 'team[0].oxygen.flowLpmClimb', 'team[0].oxygen.flowLpmSleep']);
  // A plan kept from before, with the old placeholders in it.
  const old = run(P.setOxygen(base, 0, { bottles: [{ litres: 1200 }], flowLpmClimb: 0, flowLpmSleep: 0 }, route), null);
  assert.equal(P.memberRows(old)[0].oxygen.remainingEnd, null);
  assert.equal(P.memberRows(old)[0].oxygen.flowEntered, false);
  assert.equal(P.summitModel(old, route).members[0].oxygen.noFlow, true);
  const real = run(P.setOxygen(base, 0, { bottles: [{ litres: 1200 }], flowLpmClimb: 2, flowLpmSleep: 0 }, route), null);
  assert.equal(P.memberRows(real)[0].oxygen.flowEntered, true);
});

test('nearby: a cell of the model strip with hours missing is not "at or below for the whole cell"', () => {
  const t = [0, H, 2 * H, 3 * H];
  const strip = WM.agreementStrip({ a: [10, null, 10, 10], b: [10, 10, 90, null] }, t, 50, { binHours: 2 });
  assert.deepEqual(strip.rows.map((r) => r.cells.map((c) => c.cls)), [['part', 'under'], ['under', 'over']]);
});

test('nearby: the 24 h pressure change is not taken between different sets of models', () => {
  const s = forecast({ t0: '2027-05-18T00:00:00Z', n: 48 }), drop = structuredClone(s);
  for (const l of Object.values(drop.models.ncep_gfs_seamless.levels)) l.geopotentialM = l.geopotentialM.map((v, i) => (i < 24 ? v : null));
  assert.ok(Number.isFinite(W.summitPressure(s, 8849).trend24hHpa[30]));
  assert.equal(W.summitPressure(drop, 8849).trend24hHpa[30], null);
});

// ---------- second round: a range that rests on fewer models says so, with or without a limit ----------
const at0 = '2027-05-18T00:00:00Z', stampOf = (ms) => iso(ms).slice(11, 16);
const gfsGone = (from, to = 1e9) => (m, i) => (m.startsWith('ncep') && i >= from && i < to ? null : 30);

test('9 the figure at an hour names the model that has none, in the words for that hour', () => {
  const s = forecast({ t0: at0, wind: gfsGone(9, 12) });
  assert.deepEqual(words.fewerAt(s, [{ name: 'Summit', altM: 8849 }], 9, '09:00'), ['Range from 2 of 3 models: NOAA GFS has no data for 09:00.']);
  assert.deepEqual(words.fewerAt(s, [{ name: 'Summit', altM: 8849 }], 8, '08:00'), []);
  assert.equal(words.shareAt(s, 8849, 9), '2 of 3 models');
  assert.deepEqual(words.namesAt(s, 8849, 9), ['ecmwf_ifs025', 'dwd_icon_seamless']);
  const one = forecast({ t0: at0, wind: (m) => (m.startsWith('ecmwf') ? 30 : null) });
  assert.match(words.fewerAt(one, [{ name: 'Summit', altM: 8849 }], 2, '02:00')[0], /^Figure from 1 of 3 models: NOAA GFS and DWD ICON have no data for 02:00\.$/);
});

test('9 places are named only where they differ, and a missing temperature is said apart', () => {
  const s = structuredClone(forecast({ t0: at0 }));
  s.models.ncep_gfs_seamless.levels[300].windKmh[4] = null; // the summit lies between 300 and 400 hPa, a camp at 6,400 m does not
  const places = [{ name: 'Summit', altM: 8849 }, { name: 'Camp 2', altM: 6400 }];
  assert.deepEqual(words.fewerAt(s, places, 4, '04:00'), ['Summit: range from 2 of 3 models: NOAA GFS has no data for 04:00.']);
  const t = structuredClone(s); // a series is never changed in place in the tool, so neither here
  t.models.dwd_icon_seamless.levels[300].tempC[5] = null;
  assert.deepEqual(words.fewerAt(t, places.slice(0, 1), 5, '05:00'), ['Temperature and wind chill from 2 of 3 models: DWD ICON has no data for 05:00.']);
});

test('9 the stretches of a silent model are named without a limit; with one nothing is said twice', () => {
  const s = forecast({ t0: at0, n: 48, wind: gfsGone(24) });
  assert.deepEqual(words.narrowText(s, 8849, null, stampOf), ['NOAA GFS has no data from 00:00 on: the range and median there are from the other models.']);
  const r = W.findWindows(s, { maxWindKmh: 50, altM: 8849 });
  assert.equal(words.silentText(r, stampOf).length, 1);
  assert.deepEqual(words.narrowText(s, 8849, r, stampOf), []);
  // A model that starts late: said without a limit, and with one by the text on windows.
  const late = forecast({ t0: at0, n: 48, wind: (m, i) => (m.startsWith('dwd') && i < 6 ? null : 30) }), rl = W.findWindows(late, { maxWindKmh: 50, altM: 8849 });
  assert.match(words.narrowText(late, 8849, null, stampOf)[0], /^DWD ICON has no data before 06:00/);
  assert.match(words.silentText(rl, stampOf)[0], /^DWD ICON has no data up to 05:00, so no candidate window is given there/);
  assert.deepEqual(words.narrowText(late, 8849, rl, stampOf), []);
  const never = forecast({ t0: at0, n: 48, wind: (m) => (m.startsWith('dwd') ? null : 30) });
  assert.match(words.narrowText(never, 8849, null, stampOf)[0], /every range and median is from 2 of 3 models/);
  assert.deepEqual(words.narrowText(forecast({ t0: at0 }), 8849, null, stampOf), [], 'good data: nothing');
  assert.deepEqual(words.narrowText(forecast({ t0: at0, wind: () => null }), 8849, null, stampOf), [], 'no data at all is said elsewhere');
});

test('9 a model with many gaps is one sentence, not one for each gap', () => {
  const s = forecast({ t0: at0, n: 60, wind: (m, i) => (m.startsWith('ncep') && i % 6 !== 0 ? null : 30) });
  assert.equal(words.narrowText(s, 8849, null, stampOf).length, 1);
  assert.equal(words.silentText(W.findWindows(s, { maxWindKmh: 50, altM: 8849 }), stampOf).length, 1);
});

test('9 compare: a range over the push from fewer models carries the name of the missing one', () => {
  const s = forecast({ t0: day0, wind: (m, i) => (m.startsWith('ncep') && i > 20 ? null : 30) }), r = run(base, s, { thresholdKmh: null });
  const row = (x, k) => P.compareRows(x, x).rows.find((q) => q.metric === k);
  for (const k of ['windKmhOverPush', 'windChillCOverPush']) assert.match(row(r, k).noteA, /not from every model for every hour: missing for some or all of it NOAA GFS/);
  assert.equal(row(run(base, forecast({ t0: day0 })), 'windChillCOverPush').noteA, null);
});

test('9 what leaves the page holds no forecast figure: plan file, log, link, host state', async () => {
  const F = await import('../app/views/plan-files-logic.js'), LL = await import('../app/views/live-logic.js'), { shareHash } = await import('../app/share.js'), E = await import('../app/embed.js');
  const marked = forecast({ t0: day0, wind: () => 37.123 }), sc = { ...buildSampleScenario(route, peak), forecast: marked };
  const out = {
    plan: F.plansFile([{ route: route.id, name: 'A', plan: { ...base, weatherSeries: marked } }], { savedAt: iso(0), thresholdKmh: 40 }),
    log: LL.exportDecisionLog(sc.log, { utcOffsetMinutes: 345, scenarioIsSample: true }),
    link: shareHash({ peakId: 'everest', routeId: route.id, layers: { wind: true }, weather: 'jet-wind' }),
    host: JSON.stringify(E.toShared({ scenario: sc, weatherSeries: marked, now: iso(0), route, peak, layers: { wind: true } })),
  };
  for (const [k, t] of Object.entries(out)) assert.ok(!/37\.123|windKmh|weatherSeries|timesMs/.test(t), k);
  // The wind limit of a plan file is the person's own entry, under its own name; every log entry has its time.
  assert.equal(JSON.parse(out.plan).thresholdKmh, 40);
  assert.ok(JSON.parse(out.log).entries.every((e) => Number.isFinite(Date.parse(e.time))));
});
