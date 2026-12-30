import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { buildSampleScenario, localTimeFor, SAMPLE_LABEL } from '../app/scenario.js';
import { scheduleFor, projectArrival, oxygenRemaining, formatLocal, toMs, exportLog } from '../core/plan.js';
import { progressFor } from '../core/tracking.js';
import { atAltitude, ensembleStats, findWindows } from '../core/weather.js';
import { solarPosition, sunDayLandmarks } from '../app/solar.js';
import { teamView } from '../app/views/live-logic.js';
import { routePlacement } from '../core/routes.js';
import { loadIndexedTerrain } from './helpers/terrain-files.js';

const dir = new URL('../data/', import.meta.url);
const peaks = JSON.parse(readFileSync(new URL('peaks.json', dir), 'utf8'));
const routes = readdirSync(new URL('routes/', dir)).map((f) => JSON.parse(readFileSync(new URL(`routes/${f}`, dir), 'utf8')));
const peakOf = (r) => peaks.find((p) => p.id === r.peakId);
const everest = routes.find((r) => r.id === 'everest-south-col');
const scenario = buildSampleScenario(everest, peakOf(everest));

test('builds for all 15 routes and every part is flagged as sample data', () => {
  assert.equal(routes.length, 15);
  for (const r of routes) {
    const s = buildSampleScenario(r, peakOf(r));
    assert.equal(s.sample, true, r.id);
    assert.equal(s.label, SAMPLE_LABEL);
    assert.equal(s.plan.sample, true);
    assert.equal(s.forecast.sample, true);
    assert.equal(s.forecast.meta.sample, true);
    assert.equal(s.team.length, 5);
    assert.ok(s.team.every((m) => m.sample === true));
    assert.ok(Object.values(s.fixes).flat().every((f) => f.sample === true && f.source === 'sample'));
    assert.ok(s.log.length >= 2 && s.log.every((e) => /sample/.test(e.author)));
    assert.ok(s.flags.some((f) => f.startsWith('Sample data')));
    assert.ok(toMs(s.plan.startTime) < toMs(s.now) && toMs(s.now) < toMs(s.plan.turnaroundTime), r.id);
  }
});

test('all 15 routes open 30 to 60 minutes after sunrise there, on the invented day, with everyone in a state that fits', () => {
  for (const r of routes) {
    const peak = peakOf(r), s = buildSampleScenario(r, peak), now = toMs(s.now), start = toMs(s.plan.startTime), turn = toMs(s.plan.turnaroundTime), off = s.localTime.utcOffsetMinutes * 60000;
    const local = new Date(now + off).toISOString(), day = Date.parse(`${local.slice(0, 10)}T00:00:00Z`) - off, sun = sunDayLandmarks(day, peak.lat, peak.lon);
    const after = (now - day) / 60000 - sun.sunriseMin;
    assert.ok(after >= 30 && after <= 60, `${r.id}: ${after} min after sunrise`);
    assert.ok(solarPosition(now, peak.lat, peak.lon).elevationDeg > 5, r.id);
    assert.equal(local.slice(0, 10), off === 300 * 60000 ? '2027-07-20' : '2027-05-20', `${r.id}: the same invented day`);
    // The push: left in the night before, still going up, and well before its turnaround.
    const hours = s.legs.reduce((a, l) => a + l.plannedHours, 0), share = (now - start) / 3600000 / hours, from = new Date(start + off).toISOString();
    assert.ok(share > 0.5 && share <= 0.8, `${r.id}: ${share.toFixed(2)} of the ascent`);
    assert.ok(from.slice(11, 16) === '23:40' || (from.slice(0, 10) === local.slice(0, 10) && from.slice(11, 16) < '04:00'), `${r.id}: left at ${from}`);
    assert.ok(turn - now > 90 * 60000 && turn > start + hours * 3600000, `${r.id}: turnaround after the planned arrival and still ahead`);
    // Everyone: the three climbers between the high camp and the top, the two others where they hold.
    const top = r.waypoints.at(-1), camp = r.waypoints.find((w) => w.id === s.plan.legs[0].from), byId = (id) => r.waypoints.find((w) => w.id === id);
    for (const m of s.team) {
      const f = s.fixes[m.id].filter((q) => toMs(q.time) <= now).at(-1);
      if (m.status === 'climbing') assert.ok(f.elevM > camp.altM.typical + 20 && f.elevM < top.altM.typical - 20, `${r.id} ${m.id} at ${f.elevM} m`);
      else if (byId(m.holdingAt).altM === null) assert.equal(f.elevM, null, `${r.id} ${m.id}`);
      else assert.ok(Math.abs(f.elevM - byId(m.holdingAt).altM.typical) < 10, `${r.id} ${m.id}`);
      const p = s.plan.team.find((q) => q.id === m.id);
      if (p.oxygen) {
        const o = oxygenRemaining(p, s.oxygenLog[m.id], s.now);
        assert.ok(o.litresRemaining > 0 && (m.status === 'climbing' ? o.litresRemaining < o.litresStart : o.litresRemaining === o.litresStart), `${r.id} ${m.id}: ${o.litresRemaining} of ${o.litresStart} L`);
      }
    }
    // What Live shows at the opening: nobody on the summit or on the way down.
    const terrain = loadIndexedTerrain(peak.id), team = teamView({ scenario: s, route: r, peak, now: s.now, placement: routePlacement(r, peak, terrain) });
    for (const v of team) assert.ok(v.progress?.state !== 'descending' && v.reached === null, `${r.id} ${v.id}`);
    // The log: in order, all of it before the clock, and naming the turnaround of the plan.
    const times = s.log.map((e) => toMs(e.time));
    assert.ok(times.every((t, i) => t < now && (!i || t >= times[i - 1])), r.id);
    assert.ok(s.log.at(-1).text.includes(new Date(turn + off).toISOString().slice(11, 16)), r.id);
    // The forecast: from before the start to well past the turnaround, with the quiet spell about the summit hours.
    assert.ok(s.forecast.timesMs[0] <= start && s.forecast.timesMs.at(-1) >= turn + 24 * 3600000, r.id);
    const at = atAltitude(s.forecast, top.altM.typical), wind = ensembleStats(Object.fromEntries(Object.entries(at.models).map(([k, v]) => [k, v.windKmh]))).median, near = (t) => wind[s.forecast.timesMs.findIndex((x) => x >= t)];
    assert.ok(near(now) < 60 && near(start + hours * 3600000) < 60 && Math.max(...wind) > near(now) + 15, `${r.id}: wind ${near(now)} now`);
  }
});

test('is deterministic', () => {
  const again = buildSampleScenario(everest, peakOf(everest));
  assert.deepEqual(JSON.parse(JSON.stringify(again)), JSON.parse(JSON.stringify(scenario)));
});

test('does not call Math.random', (t) => {
  t.mock.method(Math, 'random', () => { throw new Error('Math.random used'); });
  for (const r of routes) buildSampleScenario(r, peakOf(r));
});

test('different routes give different samples', () => {
  const k2 = routes.find((r) => r.id === 'k2-abruzzi');
  const s = buildSampleScenario(k2, peakOf(k2));
  assert.notDeepEqual(s.forecast.models, scenario.forecast.models);
});

test('rejects a missing route or peak', () => {
  assert.throws(() => buildSampleScenario(null, peaks[0]), TypeError);
  assert.throws(() => buildSampleScenario(everest, null), TypeError);
});

test('Everest plan runs from Camp 4 to the summit and matches the board clock', () => {
  const { plan } = scenario;
  assert.equal(plan.legs[0].from, 'c4');
  assert.equal(plan.targetWaypointId, 'summit');
  assert.equal(plan.targetIsSummit, true);
  assert.equal(formatLocal(plan.startTime, 345).slice(11, 16), '23:40');
  assert.equal(formatLocal(plan.turnaroundTime, 345).slice(11, 16), '11:00');
  const sched = scheduleFor(plan, { utcOffsetMinutes: 345 });
  assert.ok(sched);
});

test('team of five: four with oxygen, ids match the plan', () => {
  assert.deepEqual(scenario.team.map((m) => m.number), [1, 2, 3, 4, 5]);
  assert.deepEqual(scenario.team.map((m) => m.id), scenario.plan.team.map((m) => m.id));
  assert.equal(scenario.plan.team.filter((m) => m.oxygen).length, 4);
  for (const m of scenario.team) assert.equal(m.usesOxygen, scenario.plan.team.find((p) => p.id === m.id).oxygen !== null);
});

// Sample fixes run on past the default clock for forward rehearsal; "seen" is what a view uses at the clock.
const seen = (id, s = scenario) => s.fixes[id].filter((f) => toMs(f.time) <= toMs(s.now));

test('fixes are every 10 minutes; the newest at the clock is 2 minutes old and they continue past it', () => {
  for (const r of routes) {
    const s = buildSampleScenario(r, peakOf(r));
    for (const m of s.team) {
      const fx = s.fixes[m.id];
      assert.ok(seen(m.id, s).length > 10, `${r.id} ${m.id}`);
      assert.equal(toMs(s.now) - toMs(seen(m.id, s).at(-1).time), 2 * 60000);
      for (let i = 1; i < fx.length; i++) assert.equal(toMs(fx[i].time) - toMs(fx[i - 1].time), 10 * 60000);
      assert.ok(toMs(fx[0].time) >= toMs(s.plan.startTime));
      // Forward rehearsal: fixes go on after the default clock (17 % of the planned ascent hours).
      assert.ok(toMs(fx.at(-1).time) - toMs(s.now) >= 30 * 60000, `${r.id} ${m.id}`);
    }
  }
  assert.ok(toMs(scenario.fixes.lead.at(-1).time) - toMs(scenario.now) >= 80 * 60000, 'Everest: over an hour of forward fixes');
});

test('core tracking reads the fixes: climbers ascending on route, holders stationary', () => {
  const origin = { lat0: peakOf(everest).lat, lon0: peakOf(everest).lon };
  const progress = Object.fromEntries(scenario.team.map((m) => [m.id,
    progressFor(seen(m.id), everest, { now: scenario.now, origin, offRouteThresholdKm: 0.2 })]));
  for (const id of ['lead', 'climber-a', 'climber-b']) {
    assert.equal(progress[id].hasFix, true);
    assert.equal(progress[id].state, 'ascending', id);
    assert.equal(progress[id].stale, false);
    assert.equal(progress[id].offRoute, false);
  }
  assert.equal(progress.support.state, 'stationary');
  assert.equal(progress.base.state, 'stationary');
  assert.ok(progress.lead.altitudeM > progress['climber-b'].altitudeM);
  assert.ok(progress.lead.altitudeM > 8382 && progress.lead.altitudeM < 8848);
});

test('core plan projects an arrival range for a sample climber', () => {
  const origin = { lat0: peakOf(everest).lat, lon0: peakOf(everest).lon };
  const p = progressFor(seen('climber-b'), everest, { now: scenario.now, origin });
  // The progressFor result goes straight in; core derives the pace from it.
  const arrival = projectArrival(scenario.plan, p, scenario.now);
  assert.equal(arrival.uncertainty.paceSource, 'derived-from-progress');
  assert.equal(arrival.ascentProjection, true);
  assert.ok(toMs(arrival.earliest) < toMs(arrival.expected) && toMs(arrival.expected) < toMs(arrival.latest));
  // The slow sample climber is expected after the sample turnaround, as on the concept board.
  assert.ok(arrival.marginMinutes < 0);
});

test('oxygen log works with oxygenRemaining and the slowest climber has used the most', () => {
  const left = (id) => oxygenRemaining(scenario.plan.team.find((m) => m.id === id), scenario.oxygenLog[id], scenario.now);
  assert.equal(left('base').usesOxygen, false);
  assert.equal(left('support').litresRemaining, left('support').litresStart);
  assert.ok(left('climber-b').litresRemaining < left('lead').litresRemaining);
  assert.ok(left('climber-b').litresRemaining > 0);
});

test('forecast has the parsed weather shape and interpolates at every waypoint altitude', () => {
  for (const r of routes) {
    const s = buildSampleScenario(r, peakOf(r));
    const f = s.forecast;
    assert.equal(f.times.length, 120);
    assert.equal(f.timesMs.length, 120);
    assert.equal(Object.keys(f.models).length, 3);
    assert.equal(f.meta.kind, 'forecast');
    assert.ok(f.timesMs[0] < toMs(s.now) && toMs(s.now) < f.timesMs.at(-1));
    for (const w of r.waypoints) {
      if (w.altM === null) continue; // no height given: nothing to interpolate to
      const at = atAltitude(f, w.altM.typical);
      for (const m of Object.values(at.models)) {
        assert.ok(m.windKmh.every((v) => Number.isFinite(v) && v >= 0), `${r.id} ${w.id}`);
        assert.ok(m.tempC.every(Number.isFinite));
      }
    }
  }
});

test('forecast spread grows with lead time and wind rises with altitude', () => {
  const at = atAltitude(scenario.forecast, 8849);
  const stats = ensembleStats(Object.fromEntries(Object.entries(at.models).map(([k, v]) => [k, v.windKmh])));
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  assert.ok(mean(stats.spread.slice(96)) > mean(stats.spread.slice(0, 24)));
  const low = atAltitude(scenario.forecast, 6400);
  const lowStats = ensembleStats(Object.fromEntries(Object.entries(low.models).map(([k, v]) => [k, v.windKmh])));
  assert.ok(mean(lowStats.median) < mean(stats.median));
});

test('findWindows returns candidate windows around the scenario clock at the sample threshold', () => {
  const res = findWindows(scenario.forecast, { maxWindKmh: scenario.thresholdKmh, altM: 8849, minHours: 3, referenceTimeMs: toMs(scenario.now) });
  assert.ok(Array.isArray(res.windows));
  assert.ok(res.windows.length >= 1);
});

test('decision log is in time order and exports', () => {
  const times = scenario.log.map((e) => toMs(e.time));
  assert.deepEqual([...times].sort((a, b) => a - b), times);
  assert.ok(times.at(-1) < toMs(scenario.now));
  assert.equal(JSON.parse(exportLog(scenario.log, { utcOffsetMinutes: 345 })).entryCount, scenario.log.length);
});

test('local time is the route data\'s utcOffsetMinutes; the approach-side convention is only a fallback', () => {
  const by = (id) => { const r = routes.find((x) => x.id === id); return localTimeFor(r, peakOf(r)); };
  assert.equal(by('everest-south-col').utcOffsetMinutes, 345);
  assert.equal(by('everest-north-col').utcOffsetMinutes, 480);
  assert.equal(by('shishapangma-north').label, 'CST');
  assert.equal(by('k2-abruzzi').label, 'PKT');
  assert.equal(by('kangchenjunga-sw-face').label, 'NPT');
  for (const r of routes) {
    const tz = localTimeFor(r, peakOf(r));
    // Every shipped route states its offset, so the top bar never falls back to the convention on real data.
    assert.ok(Number.isInteger(r.utcOffsetMinutes), `${r.id}: no stated offset`);
    assert.equal(tz.utcOffsetMinutes, r.utcOffsetMinutes, r.id);
    assert.equal(tz.source, 'route-data', r.id);
    assert.match(tz.basis, /utcOffsetMinutes in the route data/, r.id);
    // The fallback agrees with the stated offset wherever a route states one.
    const { utcOffsetMinutes: _, ...bare } = r;
    assert.equal(localTimeFor(bare, peakOf(r)).utcOffsetMinutes, tz.utcOffsetMinutes, r.id);
    assert.equal(localTimeFor(bare, peakOf(r)).source, 'convention');
    assert.match(localTimeFor(bare, peakOf(r)).basis, /the route data states no UTC offset/);
  }
  assert.equal(routes.length, 15);
  // A stated offset wins even where the convention would say otherwise, and an unusual one gets a UTC label.
  const odd = localTimeFor({ ...everest, utcOffsetMinutes: -210 }, peakOf(everest));
  assert.equal(odd.utcOffsetMinutes, -210);
  assert.equal(odd.label, 'UTC\u22123:30');
});

test('no sample text states a verdict', () => {
  const text = JSON.stringify(routes.map((r) => { const s = buildSampleScenario(r, peakOf(r)); return [s.flags, s.log, s.team, s.title]; }));
  assert.doesNotMatch(text, /\b(safe|recommended|go\/no-go|no-go)\b/i);
});
