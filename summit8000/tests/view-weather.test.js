import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  parseThreshold, nearestIndex, windowLetter, fmtSpan, summitWind, windowDisplay, classifyCell,
  chooseBinHours, agreementStrip, stripRowSummary, frostbiteSpan, routeProfile, apparentAltitude,
  licenceItems, forecastParams, loadErrorMessage, hasUsableWind, fmtLocal,
} from '../app/views/weather-model.js';
import { buildSampleScenario } from '../app/scenario.js';
import * as weather from '../core/weather.js';

const read = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url)));
const peaks = read('../data/peaks.json');
const route = read('../data/routes/everest-south-col.json');
const peak = peaks.find((p) => p.id === route.peakId);
const scenario = buildSampleScenario(route, peak);
const series = scenario.forecast;
const H = 3.6e6;

test('parseThreshold accepts only finite non-negative numbers', () => {
  assert.equal(parseThreshold('50'), 50);
  assert.equal(parseThreshold(' 42,5 '), 42.5);
  assert.equal(parseThreshold(0), 0);
  for (const bad of ['', '  ', 'abc', '-5', null, undefined, NaN, Infinity]) assert.equal(parseThreshold(bad), null);
});

test('nearestIndex reports a clock outside the series', () => {
  const t = [0, H, 2 * H];
  assert.deepEqual(nearestIndex(t, 1.4 * H), { index: 1, inRange: true });
  assert.deepEqual(nearestIndex(t, 5 * H), { index: 0, inRange: false });
  assert.deepEqual(nearestIndex(t, NaN), { index: 0, inRange: false });
  assert.deepEqual(nearestIndex([], 0), { index: -1, inRange: false });
});

test('windowLetter and fmtSpan', () => {
  assert.deepEqual([0, 1, 25, 26, 27].map(windowLetter), ['A', 'B', 'Z', 'AA', 'AB']);
  assert.equal(fmtSpan(28.2, 45.7, 'km/h'), '28\u201346 km/h');
  assert.equal(fmtSpan(-27.4, -31.6, '\u00b0C'), '\u221232 to \u221227 \u00b0C');
  assert.equal(fmtSpan(-0.2, -0.2, 'hPa', 1), '\u22120.2 hPa');
  assert.equal(fmtSpan(null, 3), '\u2014');
  assert.equal(fmtLocal(Date.UTC(2027, 4, 20, 1, 5), 345), 'Thu 20 May 06:50');
});

test('summitWind matches the core and gives no windows without a threshold', () => {
  const altM = peak.elevationM;
  const none = summitWind(series, altM, null);
  assert.equal(none.windows, null);
  assert.equal(none.modelNames.length, 3);
  const m = summitWind(series, altM, 50);
  const direct = weather.findWindows(series, { maxWindKmh: 50, altM });
  assert.deepEqual(m.windows.windows.map((w) => [w.start, w.end]), direct.windows.map((w) => [w.start, w.end]));
  assert.equal(m.windows.label, 'candidate windows');
  assert.ok(m.windows.windows.length >= 1);
  m.stats.median.forEach((v, i) => assert.ok(m.stats.min[i] <= v && v <= m.stats.max[i]));
});

test('windowDisplay passes the core wording through unchanged', () => {
  const m = summitWind(series, peak.elevationM, 50);
  const w = m.windows.windows[0];
  const d = windowDisplay(w, 0, { utcOffsetMinutes: 345, zoneLabel: 'NPT' });
  assert.equal(d.title, `${weather.CANDIDATE_LABEL} A`);
  assert.equal(d.agreementText, `model agreement: ${w.modelAgreement.level}`);
  assert.deepEqual(d.reasons, w.modelAgreement.reasons);
  assert.equal(d.caveat, weather.AGREEMENT_CAVEAT);
  assert.equal(d.basis, w.modelAgreement.basis);
  assert.match(d.when, /NPT$/);
  const { caveat, reasons, basis, ...own } = d; // the view's own wording, apart from the core's
  assert.doesNotMatch(JSON.stringify(own), /\bsafe\b|recommend|go\/no-go|confidence|usable/i);
});

test('a window touching the end of the data is shown as open-ended', () => {
  const d = windowDisplay({
    label: 'candidate window', start: '2027-05-20T00:00:00Z', end: '2027-05-20T06:00:00Z', hours: 6,
    touchesSeriesStart: false, touchesSeriesEnd: true, windKmh: { min: 10, max: 20 }, headroomKmh: 30, maxSpreadKmh: 5, minModels: 1,
    leadHours: null, modelAgreement: { level: null, reasons: ['r'], caveat: 'c', basis: 'b', components: {} },
  }, 1);
  assert.equal(d.length, 'at least 6 h');
  assert.match(d.lengthNote, /true length is unknown/);
  assert.match(d.chartLabel, /^B \u00b7 \u2265 6 h/);
  assert.equal(d.agreementText, 'model agreement: not applicable');
});

test('classifyCell uses only the threshold, with no extra margin', () => {
  assert.equal(classifyCell(10, 50, 50), 'under');
  assert.equal(classifyCell(40, 50.1, 50), 'crosses');
  assert.equal(classifyCell(50.1, 80, 50), 'over');
  assert.equal(classifyCell(null, null, 50), 'nodata');
  assert.equal(classifyCell(1, 2, null), 'nodata');
});

test('agreementStrip bins every sample once and aligns on local midnight', () => {
  const m = summitWind(series, peak.elevationM, 50);
  assert.equal(chooseBinHours(m.timesMs, 24), 6);
  const strip = agreementStrip(m.wind, m.timesMs, 50, { utcOffsetMinutes: 345 });
  assert.equal(strip.binHours, 6);
  assert.equal(strip.rows.length, 3);
  assert.ok(strip.bins.length <= 24);
  assert.ok(strip.bins.some((b) => (b.startMs + 345 * 60000) % 86400000 === 0));
  assert.ok(strip.bins[0].startMs <= m.timesMs[0] && strip.bins.at(-1).endMs > m.timesMs.at(-1));
  for (const r of strip.rows) {
    assert.equal(r.cells.length, strip.bins.length);
    assert.equal(Object.values(r.counts).reduce((a, b) => a + b, 0), r.cells.length);
    assert.ok(r.counts.under >= 1, 'the sample lull shows in every model');
    assert.match(stripRowSummary(r, strip.binHours), /6-hour cells/);
  }
});

test('agreementStrip marks missing values as no data', () => {
  const t = [0, H, 2 * H, 3 * H];
  const strip = agreementStrip({ a: [10, 60, null, null], b: [70, 80, 90, 40] }, t, 50, { binHours: 2 });
  assert.deepEqual(strip.rows[0].cells.map((c) => c.cls), ['crosses', 'nodata']);
  assert.deepEqual(strip.rows[1].cells.map((c) => c.cls), ['over', 'crosses']);
});

test('frostbiteSpan names both ends when the range spans bands', () => {
  assert.equal(frostbiteSpan(-40, -30).text, '7\u201330 min');
  assert.equal(frostbiteSpan(-50, -40).text, '1\u20137 min to 7\u201330 min');
  assert.match(frostbiteSpan(2, 5).text, /no frostbite time/);
  assert.equal(frostbiteSpan(null, -3), null);
});

test('routeProfile gives ranges at every waypoint, highest first', () => {
  const { index } = nearestIndex(series.timesMs, Date.parse(scenario.now));
  const rows = routeProfile(series, route.waypoints, index);
  assert.equal(rows.length, route.waypoints.length);
  assert.equal(rows[0].kind, 'summit');
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i - 1].altM >= rows[i].altM);
  for (const r of rows.filter((x) => x.available)) {
    assert.ok(r.windKmh.min <= r.windKmh.median && r.windKmh.median <= r.windKmh.max);
    assert.ok(r.windChillC.max <= r.tempC.max + 1e-9, 'wind chill is never warmer than the air here');
    assert.ok(r.frostbite.text.length > 0);
    assert.ok(r.windChillFlags.length > 0);
  }
  assert.ok(rows[0].available);
});

test('routeProfile reports altitudes the levels do not reach instead of guessing', () => {
  const one = { ...series, models: Object.fromEntries(Object.entries(series.models).map(([k, m]) => [k, { ...m, levels: { 300: m.levels[300], 400: m.levels[400] } }])) };
  const rows = routeProfile(one, route.waypoints, 0);
  const bc = rows.find((r) => r.kind === 'basecamp');
  assert.equal(bc.available, false);
  assert.equal(bc.windKmh, undefined);
  assert.equal(rows[0].available, true);
});

test('apparentAltitude returns ordered ranges from summitPressure', () => {
  const ap = apparentAltitude(series, peak.elevationM, 30);
  assert.equal(ap.available, true);
  assert.ok(ap.equivalentAltitudeM.min <= ap.equivalentAltitudeM.median && ap.equivalentAltitudeM.median <= ap.equivalentAltitudeM.max);
  assert.ok(ap.pressureHpa.min <= ap.pressureHpa.max);
  assert.ok(Math.abs(ap.shiftM.min - (ap.equivalentAltitudeM.min - peak.elevationM)) < 1e-9);
  assert.equal(ap.verified, false);
  assert.ok(ap.notes.length >= 1);
  assert.equal(apparentAltitude(series, 12000, 30).available, false);
});

test('licenceItems keeps the core text and drops non-text fields', () => {
  const items = licenceItems();
  assert.ok(items.length >= 6);
  assert.ok(items.every((i) => i.text === weather.LICENCE_NOTES[i.key] && i.title));
  assert.ok(!items.some((i) => i.key === 'verified'));
});

test('live path with an injected fetch: parsed series is usable, failures are explained', async () => {
  const n = 48;
  const time = Array.from({ length: n }, (_, i) => new Date(Date.UTC(2026, 11, 29) + i * H).toISOString().slice(0, 16));
  const hourly = { time };
  for (const model of weather.DEFAULT_MODELS) {
    for (const [hpa, z, w] of [[300, 9200, 90], [350, 8100, 70], [400, 7200, 55], [500, 5600, 30]]) {
      hourly[`wind_speed_${hpa}hPa_${model}`] = time.map((_, i) => w + (i % 5));
      hourly[`wind_direction_${hpa}hPa_${model}`] = time.map(() => 270);
      hourly[`temperature_${hpa}hPa_${model}`] = time.map(() => -30);
      hourly[`geopotential_height_${hpa}hPa_${model}`] = time.map(() => z);
    }
  }
  let requested = null;
  const ok = async (url) => { requested = url; return { ok: true, status: 200, json: async () => ({ latitude: peak.lat, longitude: peak.lon, elevation: 8848, hourly }) }; };
  const live = await weather.fetchForecast(forecastParams(peak), { fetch: ok });
  assert.match(requested, new RegExp(`latitude=${peak.lat}&longitude=${peak.lon}`));
  assert.equal(hasUsableWind(live, peak.elevationM), true);
  assert.equal(summitWind(live, peak.elevationM, 80).modelNames.length, 3);
  // The scenario clock is outside a live series: the view falls back to the first step.
  assert.equal(nearestIndex(live.timesMs, Date.parse(scenario.now)).inRange, false);

  await assert.rejects(weather.fetchForecast(forecastParams(peak), { fetch: async () => ({ ok: false, status: 503 }) }), /HTTP 503/);
  const empty = await weather.fetchForecast(forecastParams(peak), { fetch: async () => ({ ok: true, json: async () => ({ hourly: { time } }) }) });
  assert.equal(hasUsableWind(empty, peak.elevationM), false);

  const offline = loadErrorMessage(new TypeError('Failed to fetch'), { online: false });
  assert.match(offline.lead, /offline/);
  assert.equal(offline.detail, 'Failed to fetch');
  assert.match(loadErrorMessage(new Error('fetchForecast: HTTP 503')).lead, /did not succeed/);
});
