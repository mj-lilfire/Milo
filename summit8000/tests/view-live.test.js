import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as L from '../app/views/live-logic.js';
import { buildSampleScenario } from '../app/scenario.js';
import { toMs, projectArrival } from '../core/plan.js';

const dir = new URL('../data/', import.meta.url);
const peaks = JSON.parse(readFileSync(new URL('peaks.json', dir), 'utf8'));
const routes = readdirSync(new URL('routes/', dir)).map((f) => JSON.parse(readFileSync(new URL(`routes/${f}`, dir), 'utf8')));
const peakOf = (r) => peaks.find((p) => p.id === r.peakId);
const route = routes.find((r) => r.id === 'everest-south-col');
const peak = peakOf(route);
const scenario = buildSampleScenario(route, peak);
const nowMs = toMs(scenario.now);
const MIN = 60000;

test('team view works for every route and gives each climbing member a projection with a range', () => {
  for (const r of routes) {
    const s = buildSampleScenario(r, peakOf(r));
    const team = L.teamView({ scenario: s, route: r, peak: peakOf(r), now: s.now });
    assert.equal(team.length, 5, r.id);
    for (const v of team) {
      assert.equal(v.progress.hasFix, true, `${r.id} ${v.id}`);
      assert.ok(Number.isFinite(v.position.xKm) && Number.isFinite(v.position.yKm));
      assert.equal(v.sample, true);
      assert.equal(typeof v.words, 'string');
      if (v.status === 'climbing') {
        const p = v.projection;
        assert.equal(p.ascentProjection, true, `${r.id} ${v.id}`);
        assert.ok(toMs(p.earliest) <= toMs(p.expected) && toMs(p.expected) <= toMs(p.latest));
        assert.ok(p.marginMinutesRange.min <= p.marginMinutes && p.marginMinutes <= p.marginMinutesRange.max);
        assert.ok(Number.isFinite(v.planDeltaMinutes));
      } else {
        assert.equal(v.projection, null); // holding members are not projected to the summit
      }
    }
  }
});

test('the slower sample climber projects later than the lead, from observed pace', () => {
  const team = L.teamView({ scenario, route, peak, now: scenario.now });
  const lead = team.find((v) => v.id === 'lead');
  const b = team.find((v) => v.id === 'climber-b');
  assert.ok(lead.projection.uncertainty.paceRatio < 1, 'lead is faster than plan');
  assert.ok(b.projection.uncertainty.paceRatio > 1.05, 'climber B is slower than plan');
  assert.ok(toMs(b.projection.expected) > toMs(lead.projection.expected));
  assert.ok(lead.planDeltaMinutes < 0 && b.planDeltaMinutes > 0);
  assert.ok(lead.projection.uncertainty.paceSampleCount >= 1);
});

test('pace comes from core: derived from progress, the lead at 1.04x plan speed gives a ratio near 1/1.04', () => {
  const lead = L.teamView({ scenario, route, peak, now: scenario.now }).find((v) => v.id === 'lead');
  const u = lead.projection.uncertainty;
  assert.equal(u.paceSource, 'derived-from-progress');
  assert.equal(u.observedPaceUsed, true);
  assert.ok(Math.abs(u.paceRatio - 1 / 1.04) < 0.08, String(u.paceRatio));
  assert.equal(u.paceDerivation.measuredToSource, 'memberProgress.lastFixTime');
  assert.equal(L.paceSamples, undefined, 'the view no longer computes pace itself');
});

test('holding members are described at their camp, climbers by section', () => {
  const team = L.teamView({ scenario, route, peak, now: scenario.now });
  assert.equal(team.find((v) => v.id === 'support').words, 'At Camp 4');
  assert.equal(team.find((v) => v.id === 'base').words, 'At Camp 2');
  assert.match(team.find((v) => v.id === 'lead').words, /Balcony|South Summit|Hillary/);
});

test('fixes later than the clock are not used; scrubbing back moves the member down', () => {
  const early = nowMs - 180 * MIN;
  assert.ok(L.fixesUpTo(scenario.fixes.lead, early).every((f) => toMs(f.time) <= early));
  const then = L.teamView({ scenario, route, peak, now: early }).find((v) => v.id === 'lead');
  const now = L.teamView({ scenario, route, peak, now: nowMs }).find((v) => v.id === 'lead');
  assert.ok(then.altitudeM < now.altitudeM - 100);
  assert.ok(then.fixAgeMinutes >= 0 && then.fixAgeMinutes <= 10);
  assert.ok(then.oxygen.litresRemaining > now.oxygen.litresRemaining);
});

test('before any fix the member has no position and no projection', () => {
  const v = L.teamView({ scenario, route, peak, now: toMs(scenario.plan.startTime) - 60 * MIN })[0];
  assert.equal(v.progress.hasFix, false);
  assert.equal(v.position, null);
  assert.equal(v.projection, null);
  assert.equal(v.words, 'No position fix');
  assert.deepEqual(L.markersFor([v]), []);
});

test('stale fixes are flagged and drawn with the stale marker kind', () => {
  const late = toMs(scenario.fixes.lead.at(-1).time) + 90 * MIN;
  const team = L.teamView({ scenario, route, peak, now: late });
  for (const v of team) {
    assert.equal(v.stale, true);
    assert.ok(v.fixAgeMinutes > 30);
  }
  const mk = L.markersFor(team);
  assert.ok(mk.every((k) => k.kind === 'stale' && /stale fix/.test(k.title)));
});

test('a member moving fast enough is dead-reckoned and marked estimated with an uncertainty', () => {
  const c4 = route.waypoints.find((w) => w.id === 'c4');
  const bal = route.waypoints.find((w) => w.id === 'balcony');
  const t0 = nowMs - 26 * MIN;
  const fixes = [0, 0.5, 1].map((f, i) => ({
    time: new Date(t0 + i * 10 * MIN).toISOString(),
    lat: c4.lat + (bal.lat - c4.lat) * f, lon: c4.lon + (bal.lon - c4.lon) * f, elevM: 7925 + 450 * f,
    validGpsFix: true, source: 'test',
  }));
  const member = scenario.team.find((t) => t.id === 'climber-a');
  const v = L.memberView({ member, thePlan: scenario.plan, route, peak, fixes, oxygenLog: [], nowMs, utcOffsetMinutes: 345 });
  assert.equal(v.position.estimated, true);
  assert.equal(v.position.method, 'dead-reckoned');
  assert.ok(v.position.uncertaintyKm > 0);
  assert.equal(v.sample, false);
  assert.equal(L.markersFor([v])[0].estimated, true);
  // The projection still runs from the last reported fix, which is the Balcony.
  assert.equal(v.progress.atWaypointId ?? v.progress.section.to, 'balcony');
});

test('sample members slow enough to sit inside the noise allowance are held at the last fix, not estimated', () => {
  const lead = L.teamView({ scenario, route, peak, now: scenario.now })[0];
  assert.equal(lead.position.estimated, false);
  assert.equal(lead.position.uncertaintyKm, null);
});

test('oxygen: remaining is bounded by the supply and the planned margin is a range', () => {
  const team = L.teamView({ scenario, route, peak, now: scenario.now });
  for (const v of team.filter((t) => t.status === 'climbing')) {
    const ox = v.oxygen;
    assert.ok(ox.fraction > 0 && ox.fraction < 1);
    assert.ok(ox.planned.litresMargin.min <= ox.planned.litresMargin.max);
    assert.equal(ox.planned.climbIncluded, true);
    assert.equal(ox.uncertainty.isUpperBound, true);
  }
  assert.equal(team.find((t) => t.id === 'base').oxygen, null);
  const support = team.find((t) => t.id === 'support').oxygen;
  assert.equal(support.fraction, 1);
  assert.equal(support.planned, null);
});

test('a descending member gets no ascent projection', () => {
  const up = scenario.fixes.lead;
  const lastMs = toMs(up[up.length - 1].time);
  const down = up.slice(-4).reverse().map((f, i) => ({ ...f, time: new Date(lastMs + (i + 1) * 10 * MIN).toISOString() }));
  const fixes = [...up, ...down];
  const member = scenario.team[0];
  const v = L.memberView({ member, thePlan: scenario.plan, route, peak, fixes, oxygenLog: scenario.oxygenLog.lead, nowMs: lastMs + 41 * MIN });
  assert.equal(v.progress.state, 'descending');
  assert.equal(v.projection.ascentProjection, false);
  assert.equal(v.planDeltaMinutes, null);
  assert.equal(v.projection.marginMinutes, null);
});

test('turnaround countdown is signed minutes to the plan turnaround', () => {
  const turn = toMs(scenario.plan.turnaroundTime);
  assert.deepEqual(L.turnaroundCountdown(scenario.plan, turn - 30 * MIN), { minutes: 30, passed: false, turnaroundTime: scenario.plan.turnaroundTime });
  assert.equal(L.turnaroundCountdown(scenario.plan, turn + 20 * MIN).passed, true);
  assert.equal(L.turnaroundCountdown(scenario.plan, turn + 20 * MIN).minutes, -20);
});

test('forecast rows: median sits inside the range, wind falls with altitude in the sample, chill has a range', () => {
  const places = L.forecastPlaces(route);
  assert.equal(places[0].id, 'summit');
  assert.deepEqual(places.slice(1).map((p) => p.id), ['c4', 'c3', 'c2', 'c1']);
  const rows = places.map((p) => L.forecastRow(L.altitudeBand(scenario.forecast, p.altM), nowMs));
  for (const r of rows) {
    assert.equal(r.models, 3);
    assert.ok(r.wind.min <= r.wind.median && r.wind.median <= r.wind.max);
    assert.ok(r.temp.min <= r.temp.median && r.temp.median <= r.temp.max);
    assert.ok(r.chill.min <= r.chill.median && r.chill.median <= r.chill.max);
    assert.ok(r.chill.median < r.temp.median);
    assert.ok(r.fromDeg >= 0 && r.fromDeg < 360);
    assert.ok(Math.abs(r.stepMs - nowMs) <= 30 * MIN);
  }
  assert.ok(rows[0].wind.median > rows[4].wind.median);
});

test('forecast row is empty when the clock is outside the series or the altitude is not covered', () => {
  const band = L.altitudeBand(scenario.forecast, 8848);
  const far = L.forecastRow(band, nowMs + 400 * 3600000);
  assert.equal(far.index, -1);
  assert.equal(far.wind, null);
  const low = L.forecastRow(L.altitudeBand(scenario.forecast, 1000), nowMs);
  assert.equal(low.wind, null);
  assert.equal(L.stepIndexAt([], nowMs), -1);
});

test('wind direction mean handles the wrap at north', () => {
  const band = { timesMs: [0, 3600000], wind: { count: [2, 2], median: [10, 10], min: [8, 8], max: [12, 12] },
    temp: { count: [0, 0], median: [null, null], min: [null, null], max: [null, null] }, dirByModel: [[350, 350], [10, 10]] };
  const r = L.forecastRow(band, 0);
  assert.ok(r.fromDeg < 1 || r.fromDeg > 359, String(r.fromDeg));
  assert.equal(r.temp, null);
  assert.equal(r.chill, null);
});

test('candidate windows follow the user threshold and none is found without one', () => {
  const alt = L.forecastPlaces(route)[0].altM;
  const w50 = L.windowPeriods(scenario.forecast, alt, 50, nowMs);
  assert.ok(w50.periods.length >= 1);
  assert.equal(w50.result.label, 'candidate windows');
  assert.equal(w50.result.thresholdSource, 'user input');
  for (const p of w50.periods) assert.ok(p.endMs >= p.startMs);
  const w5 = L.windowPeriods(scenario.forecast, alt, 5, nowMs);
  assert.equal(w5.periods.length, 0);
  assert.deepEqual(L.windowPeriods(scenario.forecast, alt, null, nowMs), { periods: [], result: null, leadMeasuredFrom: null });
});

test('clock range is the forecast series while the clock is inside it, and a short span around the clock otherwise', () => {
  const t = scenario.forecast.timesMs;
  const r = L.clockRange({ seriesTimesMs: t, nowMs });
  assert.equal(r.alignedWithSeries, true);
  assert.equal(r.minMs, t[0]);
  assert.equal(r.maxMs, t[t.length - 1]);
  assert.equal(r.stepMs, 10 * MIN);
  const old = Date.UTC(2025, 4, 20, 3);
  // Fixes from another date do not stretch the slider across years while the clock is in the series.
  assert.deepEqual(L.clockRange({ seriesTimesMs: t, nowMs, fixTimesMs: [old] }), r);
  // Clock on the imported track: the slider covers that track, not the gap to the series.
  const onTrack = L.clockRange({ seriesTimesMs: t, nowMs: old, fixTimesMs: [old - 5 * 3600000, old, nowMs] });
  assert.equal(onTrack.alignedWithSeries, false);
  assert.ok(onTrack.minMs <= old - 6 * 3600000 && onTrack.maxMs >= old + 6 * 3600000);
  assert.ok(onTrack.maxMs - onTrack.minMs < 3 * 24 * 3600000, 'not a year-long slider');
  assert.equal(L.clampClock(old - 1e9, onTrack), onTrack.minMs);
  assert.equal(L.clampClock(nowMs, r), nowMs);
  const none = L.clockRange({ seriesTimesMs: null, nowMs });
  assert.ok(none.minMs < nowMs && none.maxMs > nowMs);
});

const KML = `<?xml version="1.0"?><kml><Document><Folder>
<Placemark><TimeStamp><when>2027-05-19T20:00:00Z</when></TimeStamp><ExtendedData>
<Data name="Latitude"><value>27.9740</value></Data><Data name="Longitude"><value>86.9300</value></Data>
<Data name="Elevation"><value>7950.00 m from MSL</value></Data><Data name="Valid GPS Fix"><value>True</value></Data>
</ExtendedData><Point><coordinates>86.9300,27.9740,7950</coordinates></Point></Placemark>
<Placemark><TimeStamp><when>2027-05-19T20:10:00Z</when></TimeStamp><ExtendedData>
<Data name="Latitude"><value>27.9760</value></Data><Data name="Longitude"><value>86.9290</value></Data>
<Data name="Elevation"><value>8010.00 m from MSL</value></Data><Data name="Valid GPS Fix"><value>True</value></Data>
</ExtendedData><Point><coordinates>86.9290,27.9760,8010</coordinates></Point></Placemark>
</Folder></Document></kml>`;

const GEOJSON = JSON.stringify({ type: 'Feature', geometry: { type: 'LineString', coordinates: [[86.93, 27.974, 7950], [86.929, 27.976, 8010]] },
  properties: { coordTimes: ['2027-05-19T20:00:00Z', '2027-05-19T20:10:00Z'] } });

test('tracker import parses KML and GeoJSON and never marks imported fixes as sample', () => {
  for (const [text, format] of [[KML, 'inReach KML'], [GEOJSON, 'GeoJSON']]) {
    const p = L.parseTrackerText(text);
    assert.equal(p.format, format);
    assert.equal(p.timedCount, 2);
    assert.equal(p.firstMs, Date.UTC(2027, 4, 19, 20));
    assert.equal(p.lastMs, Date.UTC(2027, 4, 19, 20, 10));
    assert.ok(p.fixes.every((f) => f.userSupplied === true && f.sample !== true));
  }
  assert.equal(L.parseTrackerText(KML).fieldNamesVerified, false);
  assert.match(L.parseTrackerText(KML).note, /unverified/);
});

test('tracker import rejects empty, malformed and untimed input with a plain message', () => {
  assert.throws(() => L.parseTrackerText('  '), /Nothing to import/);
  assert.throws(() => L.parseTrackerText('not a track'), /neither KML/);
  assert.throws(() => L.parseTrackerText('<kml></kml>'), /no position fixes/);
  assert.throws(() => L.parseTrackerText(JSON.stringify({ type: 'Point', coordinates: [86.9, 27.9] })), /none has a usable time/);
});

test('imported fixes replace one member only; the sample flag clears for that member only', () => {
  const parsed = L.parseTrackerText(KML);
  const next = L.withImportedFixes(scenario, 'climber-a', parsed.fixes);
  assert.notEqual(next, scenario);
  assert.equal(scenario.fixes['climber-a'][0].sample, true, 'input scenario is untouched');
  assert.equal(next.fixes.lead, scenario.fixes.lead);
  assert.equal(next.fixSources['climber-a'], 'user');
  assert.throws(() => L.withImportedFixes(scenario, 'nobody', parsed.fixes), RangeError);
  const parts = L.sampleParts(next, scenario.forecast);
  assert.deepEqual(parts.trackerMembers, ['lead', 'climber-b', 'support', 'base']);
  assert.equal(parts.any, true, 'plan and forecast are still sample, so the chip stays');
  const team = L.teamView({ scenario: next, route, peak, now: Date.UTC(2027, 4, 19, 20, 12) });
  const a = team.find((v) => v.id === 'climber-a');
  assert.equal(a.sample, false);
  assert.equal(a.fixSource, 'inreach-kml');
  assert.equal(team.find((v) => v.id === 'lead').sample, true);
});

test('sampleParts reports nothing left when plan, forecast and all trackers are user data', () => {
  const user = { ...scenario, plan: { ...scenario.plan, sample: false },
    fixes: Object.fromEntries(scenario.team.map((t) => [t.id, [{ time: scenario.now, lat: 27.98, lon: 86.92, userSupplied: true }]])) };
  assert.equal(L.sampleParts(user, { meta: { sample: false } }).any, false);
  assert.equal(L.sampleParts(user, scenario.forecast).any, true);
});

test('tracker feed fetch uses the injected fetch and reports failures in words', async () => {
  const calls = [];
  const ok = async (url) => { calls.push(url); return { ok: true, status: 200, text: async () => KML }; };
  const p = await L.fetchTrackerFeed(' https://example.invalid/feed.kml ', { fetch: ok });
  assert.equal(p.timedCount, 2);
  assert.deepEqual(calls, ['https://example.invalid/feed.kml']);
  await assert.rejects(L.fetchTrackerFeed('https://example.invalid/x', { fetch: async () => ({ ok: false, status: 403 }) }), /HTTP 403/);
  await assert.rejects(L.fetchTrackerFeed('https://example.invalid/x', { fetch: async () => { throw new TypeError('Failed to fetch'); } }), /could not be reached/);
  await assert.rejects(L.fetchTrackerFeed('ftp://x', { fetch: ok }), /http/);
  await assert.rejects(L.fetchTrackerFeed('https://example.invalid/x'), TypeError);
});

test('projection is core projectArrival on the progressFor result plus the baseline fix (same numbers for the same inputs)', () => {
  const v = L.teamView({ scenario, route, peak, now: scenario.now }).find((t) => t.id === 'climber-b');
  assert.equal(v.paceBaseline.basis, 'last-fix-at-start');
  const direct = projectArrival(scenario.plan, { ...v.progress, paceBaseline: v.paceBaseline }, nowMs, { utcOffsetMinutes: 345 });
  assert.equal(direct.expected, v.projection.expected);
  assert.equal(direct.marginMinutes, v.projection.marginMinutes);
  assert.equal(direct.latest, v.projection.latest);
  assert.equal(v.projection.uncertainty.paceSource, 'derived-from-progress');
  // The slow sample climber is projected after the sample turnaround.
  assert.ok(v.projection.marginMinutes < 0);
});

test('oxygen is given as a low-to-high range around the ideal arithmetic', () => {
  const v = L.teamView({ scenario, route, peak, now: scenario.now }).find((t) => t.id === 'climber-b');
  const ox = v.oxygen;
  assert.ok(ox.litresRemainingRange.low < ox.litresRemainingRange.high && ox.litresRemainingRange.high < ox.litresRemainingRange.ideal);
  assert.ok(ox.fractionRange.low < ox.fractionRange.high && ox.fractionRange.high < ox.fraction);
  assert.ok(ox.hoursRemainingRange.atClimbFlow.low < ox.hoursRemainingRange.atClimbFlow.high);
  assert.ok(ox.planned.litresMarginRange.low <= ox.planned.litresMarginRange.high);
  assert.equal(ox.uncertainty.lowIsGuaranteedFloor, false);
});

test('lead time is counted from the fetch time when the series records one, otherwise core says from where', () => {
  const alt = L.forecastPlaces(route)[0].altM;
  const plain = L.windowPeriods(scenario.forecast, alt, 50);
  assert.equal(plain.leadMeasuredFrom, 'the first timestamp of the series');
  assert.deepEqual(L.leadReference(scenario.forecast), {});
  const fetched = { ...scenario.forecast, meta: { ...scenario.forecast.meta, fetchedAt: new Date(scenario.forecast.timesMs[3]).toISOString() } };
  assert.equal(L.leadReference(fetched).referenceTimeMs, scenario.forecast.timesMs[3]);
  assert.equal(L.windowPeriods(fetched, alt, 50).leadMeasuredFrom, 'the time the forecast was fetched');
  // The Open-Meteo link is asked for only where Open-Meteo data is shown.
  assert.equal(L.dataAttribution(scenario.forecast), null);
  assert.deepEqual(L.dataAttribution({ meta: { source: 'open-meteo' } }), { text: 'Weather data by Open-Meteo.com', href: 'https://open-meteo.com/' });
});

// ---------- review fixes ----------

const wp = (id) => route.waypoints.find((w) => w.id === id);
const member = (id) => scenario.team.find((t) => t.id === id);
const fixAt = (ms, lat, lon, elevM, extra = {}) => ({ time: new Date(ms).toISOString(), lat, lon, elevM, validGpsFix: true, source: 'test', ...extra });
const view = (id, fixes, at) => L.memberView({ member: member(id), thePlan: scenario.plan, route, peak, fixes, oxygenLog: scenario.oxygenLog[id] ?? [], nowMs: at, utcOffsetMinutes: 345 });

test('a stale climbing member gets no projection, plan delta or planned oxygen margin', () => {
  const fixes = L.fixesUpTo(scenario.fixes.lead, nowMs);
  for (const hours of [1, 5, 87, 3400]) {
    const v = view('lead', fixes, nowMs + hours * 60 * MIN);
    assert.equal(v.stale, true);
    assert.equal(v.projection, null, `${hours} h`);
    assert.equal(v.planDeltaMinutes, null);
    assert.equal(v.planDeltaRange, null);
    assert.equal(v.noProjection.code, 'stale');
    assert.match(v.noProjection.text, /old/);
    assert.equal(v.oxygen.planned, null);
  }
  assert.equal(L.fmtAge(302), '5.0 h');
  assert.equal(L.fmtAge(42), '42 min');
  assert.match(L.fmtAge(141 * 1440), /141 days/);
});

test('the early end of the arrival range moves earlier by the age of the last fix', () => {
  const fixes = L.fixesUpTo(scenario.fixes.lead, nowMs);
  const fresh = view('lead', fixes, nowMs);
  const older = view('lead', fixes, nowMs + 20 * MIN); // last fix now 22 minutes old, not stale
  assert.equal(older.stale, false);
  assert.ok(Math.abs(older.projection.fixAgeAllowanceMinutes - 22) < 1e-6);
  const width = (v) => toMs(v.projection.latest) - toMs(v.projection.earliest);
  assert.ok(width(older) > width(fresh) + 15 * MIN);
  assert.ok(toMs(older.projection.earliest) >= toMs(older.projection.projectedFrom));
  assert.ok(older.projection.marginMinutesRange.max >= older.projection.marginMinutes);
});

test('sample fixes continue past the default clock, so scrubbing forward moves the climbers', () => {
  const now = L.teamView({ scenario, route, peak, now: nowMs }).find((v) => v.id === 'lead');
  const later = L.teamView({ scenario, route, peak, now: nowMs + 60 * MIN }).find((v) => v.id === 'lead');
  assert.equal(later.stale, false);
  assert.ok(later.altitudeM > now.altitudeM + 30);
  assert.equal(later.projection.ascentProjection, true);
  // Nobody in the sample reaches the plan target at any sample fix time, on any route.
  for (const r of routes) {
    const s = buildSampleScenario(r, peakOf(r));
    const end = toMs(s.fixes.lead.at(-1).time);
    for (const v of L.teamView({ scenario: s, route: r, peak: peakOf(r), now: end })) assert.equal(v.reached, null, `${r.id} ${v.id}`);
  }
});

test('a fix far from the route is off the route line: no section, no projection, no plan delta', () => {
  const cases = [
    [fixAt(nowMs - 30 * MIN, 27.90, 86.80, 5200), fixAt(nowMs - 20 * MIN, 27.90, 86.80, 5210)], // about 12 km away
    [fixAt(nowMs - 20 * MIN, 86.9279, 27.983, 8500)], // latitude and longitude swapped
    [fixAt(nowMs - 20 * MIN, 45.8326, 6.8652, 4800)], // another range entirely
  ];
  for (const fixes of cases) {
    const v = view('climber-a', fixes, nowMs - 15 * MIN);
    assert.equal(v.offRoute, true);
    assert.match(v.words, /^Off the route line by [\d,.]+ km$/);
    assert.doesNotMatch(v.words, /Icefall|Camp|Balcony/);
    assert.equal(v.projection, null);
    assert.equal(v.planDeltaMinutes, null);
    assert.equal(v.noProjection.code, 'off-route');
    assert.equal(v.oxygen.planned, null);
    assert.equal(L.markersFor([v])[0].kind, 'alert');
  }
  assert.ok(L.OFF_ROUTE_KM > 0);
  // A fix a few tens of metres off the chords is still on the route.
  const near = view('climber-a', L.fixesUpTo(scenario.fixes['climber-a'], nowMs), nowMs);
  assert.equal(near.offRoute, false);
});

test('off-route fixes are not counted as progress along the route', () => {
  const far = [fixAt(nowMs - 120 * MIN, 27.90, 86.80, 5200), fixAt(nowMs - 20 * MIN, 27.91, 86.81, 5300)];
  assert.deepEqual(L.trackOnRoute(route, far, L.originOf(peak)), []);
});

// Camp 4 up to the summit in six 20-minute steps, then back down slowly (about 60 m/h),
// which core/tracking classes as stationary for over an hour.
function summitAndDown() {
  const ids = ['c4', 'balcony', 'south-summit', 'hillary-step', 'summit'].filter((id) => wp(id));
  const up = ids.map((id, i) => fixAt(nowMs + i * 20 * MIN, wp(id).lat, wp(id).lon, wp(id).altM.typical));
  const top = wp('summit'), below = wp(ids[ids.length - 2]);
  const tTop = nowMs + (ids.length - 1) * 20 * MIN;
  const down = [1, 2, 3, 4].map((k) => {
    const f = k * 0.2;
    return fixAt(tTop + k * 20 * MIN, top.lat + (below.lat - top.lat) * f, top.lon + (below.lon - top.lon) * f, top.altM.typical - 20 * k);
  });
  return { fixes: [...up, ...down], tTop };
}

test('a member who has reached the target gets no ascent projection, on top or while moving down', () => {
  const { fixes, tTop } = summitAndDown();
  const before = view('lead', fixes, tTop - 19 * MIN);
  assert.equal(before.reached, null);
  assert.equal(before.projection.ascentProjection, true);
  for (const minutesAfter of [1, 21, 41, 61, 81]) {
    const v = view('lead', fixes, tTop + minutesAfter * MIN);
    assert.equal(v.reached?.waypointId, 'summit', `+${minutesAfter} min`);
    assert.equal(v.reached.time, new Date(tTop).toISOString());
    assert.equal(v.projection.ascentProjection, false, `+${minutesAfter} min (core state ${v.progress.state})`);
    assert.equal(v.projection.expected, null);
    assert.equal(v.projection.marginMinutes, null);
    assert.equal(v.planDeltaMinutes, null);
  }
});

test('a member lower on the route than an earlier fix is not projected upward, whatever core state says', () => {
  const c4 = wp('c4'), bal = wp('balcony');
  const at = (f) => [c4.lat + (bal.lat - c4.lat) * f, c4.lon + (bal.lon - c4.lon) * f, c4.altM.typical + (bal.altM.typical - c4.altM.typical) * f];
  const legKm = Math.hypot((bal.lat - c4.lat) * 110.95, (bal.lon - c4.lon) * 111.32 * Math.cos(c4.lat * Math.PI / 180));
  // Up to 80 % of the leg, then back down 12 m of route per 20 minutes at a constant altitude:
  // inside core's noise allowance for any 30-minute window, yet 60 m below the high point.
  const step = 0.012 / legKm;
  const fr = [0.2, 0.5, 0.8, 0.8 - step, 0.8 - 2 * step, 0.8 - 3 * step, 0.8 - 4 * step, 0.8 - 5 * step];
  const fixes = fr.map((f, i) => fixAt(nowMs + i * 20 * MIN, at(f)[0], at(f)[1], i < 3 ? at(f)[2] : at(0.8)[2]));
  const v = view('climber-a', fixes, nowMs + 7 * 20 * MIN + MIN);
  assert.notEqual(v.progress.state, 'descending', 'core does not class this slow retreat as descending');
  assert.equal(v.reached, null);
  assert.equal(v.projection.ascentProjection, false);
  assert.equal(v.planDeltaMinutes, null);
  const h = L.routeHistory(scenario.plan, route, fixes, L.originOf(peak));
  assert.equal(h.movedDown, true);
  assert.ok(h.retreatKm > L.RETREAT_KM);
});

test('a holding member is named at the camp only when the fix is at the camp', () => {
  // Between the Balcony and the South Summit, on the route line, while the plan says "holding at Camp 2".
  const fixes = [fixAt(nowMs - 15 * MIN, 27.982, 86.9285, 8430), fixAt(nowMs - 5 * MIN, 27.984, 86.9272, 8580)];
  const v = view('base', fixes, nowMs);
  assert.doesNotMatch(v.words, /Camp 2/);
  assert.equal(v.holdingAway, true);
  assert.equal(v.heldName, 'Camp 2');
  const c2 = wp('c2');
  const atCamp = view('base', [fixAt(nowMs - 5 * MIN, c2.lat + 0.0002, c2.lon, 6400)], nowMs); // about 22 m north
  assert.equal(atCamp.words, 'At Camp 2');
  assert.equal(atCamp.holdingAway, false);
});

test('the tracker emergency flag, event and message are carried to the member and the marker', () => {
  const lead = L.fixesUpTo(scenario.fixes.lead, nowMs).map(({ sample, ...f }) => f);
  const n = lead.length;
  const fixes = lead.map((f, i) => (i >= n - 2 ? { ...f, inEmergency: true, ...(i === n - 1 ? { event: 'SOS', text: 'Need help' } : {}) } : f));
  const v = view('lead', fixes, nowMs);
  assert.equal(v.tracker.inEmergency, true);
  assert.equal(v.tracker.emergencySince, fixes[n - 2].time);
  assert.deepEqual(v.tracker.message, { time: fixes[n - 1].time, event: 'SOS', text: 'Need help' });
  assert.equal(v.tracker.fieldNamesVerified, false);
  const mk = L.markersFor([v])[0];
  assert.equal(mk.kind, 'alert');
  assert.match(mk.title, /tracker reports emergency/);
  // Before the flagged fixes the clock shows no emergency; a later cleared flag is still remembered.
  assert.equal(view('lead', fixes, toMs(fixes[n - 3].time)).tracker.inEmergency, false);
  const cleared = [...fixes, { ...fixes[n - 1], time: new Date(nowMs + 5 * MIN).toISOString(), inEmergency: false, event: null, text: null }];
  const c = L.trackerReport(cleared);
  assert.equal(c.inEmergency, false);
  assert.equal(c.emergencyLastFlagged, fixes[n - 1].time);
  assert.equal(L.trackerReport(scenario.fixes.lead).inEmergency, false);
});

test('candidate windows are found the same way as on the Weather tab, whatever the clock', async () => {
  const { summitWind } = await import('../app/views/weather-model.js');
  for (const r of routes) {
    const s = buildSampleScenario(r, peakOf(r));
    const alt = L.forecastPlaces(r)[0].altM;
    for (const thr of [20, 30, 40, 50, 70, 90]) {
      const wx = summitWind(s.forecast, alt, thr).windows.windows;
      for (const clock of [toMs(s.now), toMs(s.now) + 400 * 24 * 3600000, Date.UTC(2019, 6, 1)]) {
        const live = L.windowPeriods(s.forecast, alt, thr, clock);
        assert.equal(live.periods.length, wx.length, `${r.id} ${thr}`);
        assert.deepEqual(live.periods.map((p) => p.agreement), wx.map((w) => w.modelAgreement.level), `${r.id} ${thr}`);
      }
    }
  }
  // A one-step window is listed, flagged as a single step.
  let single = false;
  for (const r of routes) {
    const s = buildSampleScenario(r, peakOf(r));
    for (let thr = 20; thr <= 90 && !single; thr++) {
      single = L.windowPeriods(s.forecast, L.forecastPlaces(r)[0].altM, thr).periods.some((p) => p.singleStep && p.hours === 0);
    }
  }
  assert.ok(single, 'some route and threshold gives a one-step window');
});

test('plan delta always carries its range and is neutral when the range straddles the plan', () => {
  const lead = L.teamView({ scenario, route, peak, now: scenario.now }).find((v) => v.id === 'lead');
  const d = L.planDeltaText(lead);
  assert.ok(lead.planDeltaRange.min < 0 && lead.planDeltaRange.max > 0);
  assert.equal(d.straddles, true);
  assert.equal(d.tone, 'muted');
  assert.match(d.text, /ahead of plan/);
  assert.match(d.rangeText, /^range \d+:\d\d ahead to \d+:\d\d behind$/);
  assert.equal(L.planDeltaText({ planDeltaMinutes: 40, planDeltaRange: { min: 10, max: 90 } }).tone, 'behind');
  assert.equal(L.planDeltaText({ planDeltaMinutes: -40, planDeltaRange: { min: -90, max: -10 } }).tone, 'ahead');
  assert.equal(L.planDeltaText({ planDeltaMinutes: null, planDeltaRange: null }), null);
});

test('forecast provenance and span are text, never a boolean', () => {
  assert.deepEqual(L.forecastProvenance(scenario.forecast).label, 'Sample data');
  const live = { ...scenario.forecast, sample: false, meta: { kind: 'forecast', sample: false, verifiedShape: false } };
  const p = L.forecastProvenance(live);
  assert.equal(p.sample, false);
  assert.match(p.label, /Loaded forecast.*unverified/);
  const checked = L.forecastProvenance({ ...live, meta: { ...live.meta, verifiedShape: true } });
  assert.equal(checked.label, 'Loaded forecast'); assert.match(checked.title, /checked once against a real answer, 31 Dec 2026; missing hours in a real answer not yet seen\. It is not a professional forecast/);
  assert.equal(typeof p.title, 'string');
  assert.equal(L.seriesSpanText(scenario.forecast.timesMs), '5 days');
  assert.equal(L.seriesSpanText(Array.from({ length: 24 }, (_, i) => i * 3600000)), '23 hours');
  assert.equal(L.seriesSpanText(Array.from({ length: 169 }, (_, i) => i * 3600000)), '7 days');
});

test('user log entries keep the real time beside the scenario clock and the export says which is which', () => {
  const wall = '2026-12-29T10:00:00.000Z';
  const log = L.appendUserLogEntry(scenario.log, { time: scenario.now, author: 'Leader', text: 'Real entry', wallClockTime: wall, clockIsSample: true });
  assert.equal(log.length, scenario.log.length + 1);
  assert.ok(Object.isFrozen(log) && Object.isFrozen(log.at(-1)));
  assert.equal(log.at(-1).wallClockTime, wall);
  assert.throws(() => L.appendUserLogEntry(log, { time: scenario.now, author: 'Leader', text: ' ' }), TypeError);
  const doc = JSON.parse(L.exportDecisionLog(log, { utcOffsetMinutes: 345, scenarioIsSample: true, exportedAt: wall }));
  assert.equal(doc.clockSource, 'scenario (sample)');
  assert.match(doc.clockNote, /not the real time/);
  assert.equal(doc.entryCount, log.length);
  assert.deepEqual(doc.entries.map((e) => e.sample), [...scenario.log.map(() => true), false]);
  assert.equal(doc.entries.at(-1).wallClockTime, wall);
  assert.equal(doc.entries.at(-1).enteredBy, 'user');
  assert.ok(doc.entries.every((e) => typeof e.timeLocal === 'string'));
});

test('a team that left before the plan start is not given a fast pace: the pace is measured between fixes', () => {
  const origin = L.originOf(peak);
  const leg = scenario.plan.legs[0];
  const a = route.waypoints[leg.fromIndex];
  const b = route.waypoints[leg.toIndex];
  const startMs = toMs(scenario.plan.startTime);
  const at = (f, minutesFromStart) => ({
    time: new Date(startMs + minutesFromStart * MIN).toISOString(),
    lat: a.lat + f * (b.lat - a.lat), lon: a.lon + f * (b.lon - a.lon), elevM: a.altM.typical + f * (b.altM.typical - a.altM.typical),
  });
  // Left 45 minutes early at exactly planned pace; fixes every 15 minutes.
  const frac = (min) => Math.max(0, (min + 45) / (leg.plannedHours * 60));
  const fixes = [-60, -45, -30, -15, 0, 15, 30].map((min) => at(frac(min), min));
  const base = L.paceBaselineFor(scenario.plan, route, fixes, origin);
  assert.equal(base.basis, 'last-fix-at-start');
  assert.ok(base.time === fixes[1].time || base.time === fixes[2].time, base.time); // within 50 m still counts as at the start
  const member = scenario.team.find((x) => x.status === 'climbing');
  const v = L.memberView({ member, thePlan: scenario.plan, route, peak, fixes, nowMs: startMs + 32 * MIN, utcOffsetMinutes: 345 });
  const u = v.projection.uncertainty;
  assert.equal(u.paceSource, 'derived-from-progress');
  assert.equal(u.paceDerivation.measuredFromSource, 'memberProgress.paceBaseline');
  assert.ok(Math.abs(u.paceRatio - 1) < 0.1, String(u.paceRatio));
  const planned = projectArrival(scenario.plan, v.progress, startMs + 32 * MIN, { derivePace: false });
  assert.ok(toMs(v.projection.earliest) <= toMs(planned.expected) && toMs(planned.expected) <= toMs(v.projection.latest));
  // With only the two latest fixes there is too little to measure, and planned pace stands in.
  const two = L.memberView({ member, thePlan: scenario.plan, route, peak, fixes: fixes.slice(-2), nowMs: startMs + 32 * MIN, utcOffsetMinutes: 345 });
  assert.equal(two.projection.uncertainty.paceSource, 'none');
  assert.equal(two.projection.uncertainty.paceRatio, 1);
});

test('an inReach feed with no emergency flag carries the SOS-omission note; a flagged feed and sample fixes do not', async () => {
  const { readFileSync } = await import('node:fs');
  const kml = readFileSync(new URL('./fixtures/inreach-feed-structure.kml', import.meta.url), 'utf8');
  const parsed = L.parseTrackerText(kml);
  assert.match(parsed.emergencyNote, /SOS mode are left out of these feeds/);
  assert.match(parsed.emergencyNote, /must never be read as "no emergency"/);
  assert.ok(parsed.fixes.every((f) => f.source === 'inreach-kml'));
  const quiet = parsed.fixes.map((f) => ({ ...f, inEmergency: false }));
  const r = L.trackerReport(quiet);
  assert.equal(r.inEmergency, false);
  assert.equal(r.noFlagNote, L.NO_FLAG_NOTE);
  assert.equal(L.NO_FLAG_NOTE, 'No SOS flag in this file. That does not mean no emergency.'); assert.match(L.NO_FLAG_WHY, /SOS-mode messages are left out/);
  assert.equal(L.trackerReport(quiet.map((f) => ({ ...f, inEmergency: true }))).noFlagNote, null);
  assert.equal(L.trackerReport(scenario.fixes.lead).noFlagNote, null); // sample fixes are not a feed
  assert.match(L.FLAG_FIELD_NOTE, /checked against Garmin MapShare KML exports from 2018; a current device has not been checked/);
  assert.doesNotMatch(L.FLAG_FIELD_NOTE, /unverified against a live feed/);
});
