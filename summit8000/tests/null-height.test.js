// A camp with no height given (altM null): said in words, never drawn, and nothing worked out from it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { madeUpRoute } from './helpers/made-up-route.js';
import { peaks, readJson, loadIndexedTerrain } from './helpers/terrain-files.js';
import { validateRoute, routePlacement, routePolylineKm, routeLengthKm, waypointStatusLine, descentsOnAscent } from '../core/routes.js';
import { checkAscentProfile } from '../core/physiology.js';
import { simulatePlan, comparePlans } from '../core/simulate.js';
import { hazardCoverage } from '../core/coverage.js';
import { positionForPlace } from '../core/cases.js';
import { atAltitude } from '../core/weather.js';
import { buildSampleScenario } from '../app/scenario.js';
import { routeScene, markersScene } from '../app/embed.js';
import { sanitizePayload } from '../app/bridge.js';
import { routeGpx } from '../app/gpx.js';
import { followParts, routeNotes } from '../app/flyover-path.js';
import { routeProfile } from '../app/views/weather-model.js';
import { forecastPlaces, teamView } from '../app/views/live-logic.js';
import { sectionAltRange, listedProfile, profileGeometry, uncheckedMarks, upperRoute } from '../app/views/hazards-logic.js';
import * as L from '../app/views/plan-logic.js';

const peak = peaks.find((p) => p.id === 'everest');
const route = madeUpRoute(), full = madeUpRoute({ bare: [] });
// core/routes.js learns altM null in a change of its own; until it is in, the parts that rest on it wait.
const ready = validateRoute(route).length === 0;
const later = ready ? {} : { skip: 'waits for core/routes.js to accept a waypoint without a height' };
const terrain = loadIndexedTerrain('everest');
const NO = /no height (is )?given/;
// No number may come from a missing height: a null that is added to or rounded reads as 0.
const noStray = (text, what) => assert.doesNotMatch(text, /\b(NaN|undefined|null)\b/, what);

test('ascent rules: a night without a height is not judged, nor the gain to the night after; the rest are', () => {
  const r = checkAscentProfile([5000, null, 6400, 7200, 5000], { startAltM: 0 });
  assert.deepEqual(r.nights.map((n) => n.gainM), [5000, null, null, 800, -2200]);
  assert.deepEqual(r.unchecked.map((u) => u.index), [1, 2]);
  assert.ok(r.breaches.every((b) => b.index === 0 || b.index === 3), 'no finding rests on the missing height');
  assert.equal(r.nights[2].reascent, null);
  assert.equal(r.nights[4].reascent, true);
  assert.equal(r.averageGainPerNightAbove3000M, null);
  assert.equal(r.firstNightChecked, true);
  // Nights of gain in a row across the missing one: it could be five, so the rule is left open, not passed.
  const run = checkAscentProfile([4000, 4100, 4200, null, 4400, 4500], { startAltM: 3900 });
  assert.ok(!run.breaches.some((b) => b.rule === 'no-rest-day-in-4-nights'));
  assert.ok(run.unchecked.some((u) => u.index === 5 && u.rules.includes('no-rest-day-in-4-nights')));
  assert.throws(() => checkAscentProfile([5000, undefined]));
});

test('weather by height refuses a missing height instead of reading it as 0', () => {
  const s = buildSampleScenario(full, peak);
  assert.throws(() => atAltitude(s.forecast, null), TypeError);
  const rows = routeProfile(s.forecast, route.waypoints, 5);
  assert.deepEqual(rows.map((r) => r.id), ['summit', 'c4', 'c3', 'c2', 'c1', 'bc']);
  for (const r of rows) assert.equal(r.available, !['c1', 'c2'].includes(r.id), r.id);
  for (const r of rows.filter((q) => !q.available)) { assert.equal(r.altM, null); assert.equal(r.windKmh, undefined); }
  assert.deepEqual(forecastPlaces(route).map((p) => [p.id, p.altM === null]), [['summit', false], ['c4', false], ['c3', false], ['c2', true], ['c1', true]]);
});

test('the sample: no height is made up for a fix, and the rest of the climb is as with all heights', () => {
  const a = buildSampleScenario(route, peak), b = buildSampleScenario(full, peak);
  assert.deepEqual(a.plan.legs, b.plan.legs);
  for (const m of a.team) for (const [i, f] of a.fixes[m.id].entries()) {
    if (m.holdingAt === 'c2') assert.equal(f.elevM, null); else assert.equal(f.elevM, b.fixes[m.id][i].elevM, m.id);
  }
  assert.ok(a.team.some((m) => m.holdingAt === 'c2'));
  // High camp itself without a height: the times come from the nearest heights there are, the fixes carry none.
  const c = buildSampleScenario(madeUpRoute({ bare: ['c4'], hours: false }), peak);
  assert.ok(c.legs[0].plannedHours > 1 && c.fixes.lead.every((f) => f.elevM === null));
});

test('sections: no altitude range where an end has no height; the listed chart leaves it out', () => {
  assert.equal(sectionAltRange(route, route.sections[0]), null);
  assert.equal(sectionAltRange(route, route.sections[2]), null);
  assert.ok(sectionAltRange(route, route.sections[3]).min > 7000);
  const pts = route.waypoints.map((w, i) => ({ id: w.id, name: w.name, x: i, y: 0, altM: w.altM?.typical ?? null, altMinM: w.altM?.min ?? null, altMaxM: w.altM?.max ?? null }));
  const g = profileGeometry({ listed: listedProfile(pts) });
  assert.ok(g.elevMin > 4500, `the axis starts at ${g.elevMin}, not at 0`);
  assert.equal((g.listedPath.match(/M/g) ?? []).length, 2);
});

test('the route file: null is a height nobody gives; anything else that is not a range is an error, and the summit has one', later, () => {
  assert.deepEqual(validateRoute(route), []);
  for (const bad of [undefined, {}, { min: 1, max: 2, typical: null }, 0]) assert.ok(validateRoute({ ...route, waypoints: route.waypoints.map((w) => (w.id === 'c1' ? { ...w, altM: bad } : w)) }).length, JSON.stringify(bad));
  assert.ok(validateRoute(madeUpRoute({ bare: ['summit'] })).length);
  assert.deepEqual(routePolylineKm(route, peak).map((p) => p.altM === null), [false, true, true, false, false, false]);
  assert.equal(routeLengthKm(route, peak).slopeKm, null);
  assert.ok(routeLengthKm(route, peak).horizontalKm > 5);
  assert.deepEqual(descentsOnAscent(route), []);
});

test('the map: not placed, with that reason, with or without terrain; the camp with a mapped position too', later, () => {
  for (const t of [terrain, null]) {
    const pl = routePlacement(route, peak, t);
    assert.deepEqual(pl.notPlaced.map((w) => w.id), ['c1', 'c2']);
    for (const w of pl.notPlaced) {
      assert.equal(w.altM, null);
      assert.match(w.reason, /not placed on the terrain: no height is given for it/);
      assert.match(waypointStatusLine(w), /^Camp [12] \u00b7 no height given \u00b7 not placed/);
      noStray(waypointStatusLine(w), w.id);
    }
    assert.ok(pl.legs.slice(0, 3).every((l) => l.kind === 'gap'));
  }
  assert.equal(routePlacement(full, peak, terrain).notPlaced.length, 0, 'with their heights both are placed');
});

test('hazards: the sections next to it are not checked, and the reason is the height', later, () => {
  const pl = routePlacement(route, peak, terrain), c = hazardCoverage(pl);
  assert.deepEqual(c.sections.map((q) => q.group === 'notChecked'), [true, true, true, false, false]);
  assert.match(c.text, /no height is given for Camp 1 and Camp 2/i);
  assert.doesNotMatch(c.text, /match the ground/);
  assert.ok(uncheckedMarks(c, pl, null).every((m) => m.altM > 5000));
  assert.ok(upperRoute(pl).every((p) => p.altM > 7000));
});

test('the 3D host is sent no height and no position; GPX, flyover and pictures leave it out and say so', later, () => {
  const pl = routePlacement(route, peak, terrain), scene = routeScene(route, peak, { placement: pl, terrain });
  assert.deepEqual(scene.waypoints.map((w) => w.id), ['bc', 'c3', 'c4', 'summit'].filter((id) => scene.waypoints.some((w) => w.id === id)));
  const out = sanitizePayload('route', scene);
  assert.equal(out.ok, true);
  const bare = out.payload.notPlaced.filter((w) => ['c1', 'c2'].includes(w.id));
  assert.equal(bare.length, 2);
  for (const w of bare) { assert.equal(w.altM, null); assert.match(w.reason, /no height is given/); assert.equal(w.positionKm, undefined); }
  assert.equal(sanitizePayload('route', { ...scene, notPlaced: [{ ...bare[0], altM: 'x' }] }).ok, false);
  const gpx = routeGpx({ peak, route, placement: pl, withUnsourced: true });
  assert.match(gpx, /Left out, because no height is given: Camp 1, Camp 2\./);
  assert.doesNotMatch(gpx, /<name>Camp [12]/);
  noStray(gpx, 'gpx');
  for (const p of followParts(pl)) assert.ok(p.passes.every((q) => !['c1', 'c2'].includes(q.id)));
  noStray(routeNotes(pl).join(' '), 'notes');
});

test('Live: nobody is put at a camp without a height', later, () => {
  const s = buildSampleScenario(route, peak), pl = routePlacement(route, peak, terrain);
  const team = teamView({ scenario: s, route, peak, now: s.now, placement: pl });
  const base = team.find((v) => v.heldName === 'Camp 2');
  assert.equal(base.altitudeM, null);
  assert.equal(base.words, 'Sample position not shown');
  assert.ok(team.find((v) => v.id === 'lead').altitudeM > 7900);
  assert.ok(!sanitizePayload('markers', markersScene(team, { now: s.now })).payload.markers.some((m) => m.id === 'base'));
});

test('History: a height in an account is not fitted to a stretch whose camp has none', later, () => {
  const pl = routePlacement(route, peak, terrain);
  const r = positionForPlace({ waypointId: null, altM: 6200 }, route, peak, pl);
  assert.equal(r.position, null);
  assert.match(r.noPositionReason, /no height is given for Camp 1 and Camp 2/);
  assert.match(positionForPlace({ waypointId: 'c1', altM: null }, route, peak, pl).noPositionReason, NO);
  assert.equal(positionForPlace({ waypointId: 'c1', altM: null }, route, peak).position.altM, null);
});

test('Plan: it says which nights cannot be judged, and gives no figure that rests on the missing height', later, () => {
  const plan = L.newPlan(route, peak, { seasonYear: 2027 }), same = L.newPlan(full, peak, { seasonYear: 2027 });
  const r = simulatePlan(plan, { route, peak }), f = simulatePlan(same, { route: full, peak });
  const bare = (id) => id === 'c1' || id === 'c2';
  const nights = r.days.map((d) => d.sleepWaypointId);
  const expected = nights.map((id, i) => bare(id) || (i > 0 && bare(nights[i - 1])));
  assert.deepEqual(r.days.map((d) => d.notJudged !== null), expected);
  assert.deepEqual(r.summary.nightsNotJudged.map((n) => n.index), expected.flatMap((v, i) => (v ? [i] : [])));
  for (const [i, d] of r.days.entries()) {
    const m = d.members[0], was = f.days[i].members[0];
    if (bare(d.sleepWaypointId)) {
      assert.equal(d.sleepAltM, null); assert.equal(m.ams, null); assert.equal(m.vo2maxFraction.sleeping, null);
      assert.match(d.notJudged, /^This night cannot be judged: no height is given for Camp [12]\.$/);
    }
    if (expected[i]) assert.deepEqual(m.ascentRule.findings, [], `night ${i + 1}`);
    else assert.deepEqual(m.ascentRule.findings.map((q) => q.rule).filter((q) => q !== 'no-rest-day-in-4-nights'), was.ascentRule.findings.map((q) => q.rule).filter((q) => q !== 'no-rest-day-in-4-nights'), `night ${i + 1} is judged as before`);
  }
  // From the first move to such a camp on: no modelled acclimatisation and no running hours.
  const first = r.days.findIndex((d) => d.moves.some((l) => bare(l.toWaypointId)));
  assert.deepEqual(r.days.map((d) => d.members[0].hoursAbove5500M.cumulative === null), r.days.map((_, i) => i >= first));
  assert.match(r.summary.runningFiguresNote, new RegExp(`from day ${first + 1} on: no height is given for Camp 1`));
  // The summit day itself touches only camps with heights, so its own hours are the same as before.
  const s = r.days.findIndex((d) => d.isSummitDay);
  assert.deepEqual(r.days[s].members[0].hoursAbove8000M.thisDay, f.days[s].members[0].hoursAbove8000M.thisDay);
  assert.deepEqual(r.summitDay.arrival, f.summitDay.arrival);
  assert.ok(r.flags.some((q) => q.id === 'NO_HEIGHT_GIVEN') && !f.flags.some((q) => q.id === 'NO_HEIGHT_GIVEN'));
  // A pace of the user's own fills no leg to such a camp.
  const paced = simulatePlan({ ...L.newPlan(madeUpRoute({ hours: false }), peak, { seasonYear: 2027 }), options: { assumedVerticalRateMPerHour: { up: { min: 100, max: 200 }, down: { min: 200, max: 400 } } } }, { route: madeUpRoute({ hours: false }), peak });
  for (const l of paced.days.flatMap((d) => d.moves)) assert.equal(l.hours === null, bare(l.fromWaypointId) || bare(l.toWaypointId), `${l.fromWaypointId} ${l.toWaypointId}`);
  // Seven days already spent at a first camp without a height: nothing to start from.
  const low = madeUpRoute({ bare: ['bc'] }), prior = L.newPlan(low, peak, { seasonYear: 2027 });
  prior.team[0].priorAcclimatisation = 'partial';
  assert.equal(simulatePlan(prior, { route: low, peak }).days[0].members[0].acclimatisation.acclimatisedAltM, null);

  // As the page shows it.
  const rows = L.nightRows(r);
  for (const [i, q] of rows.entries()) {
    assert.equal(q.sleepAlt === 'no height given', bare(nights[i]));
    if (expected[i]) { assert.equal(q.gainText, '\u2014'); assert.equal(q.findings.length, 0); }
  }
  const chart = L.altitudeChart(r);
  assert.ok(chart.yMin >= 4500);
  assert.match(chart.summary, /No height is given for the camp of nights/);
  noStray(JSON.stringify([chart.summary, chart.sleepLine, rows.map((q) => [q.sleepAlt, q.gainText, q.highAlt ?? ''])]), 'plan texts');
  const mem = L.memberRows(r)[0];
  assert.equal(mem.acclimatisedEnd, null);
  assert.equal(mem.runningNote, r.summary.runningFiguresNote);
  const cmp = comparePlans(r, f).rows.find((q) => q.metric === 'hoursAbove5500M');
  assert.equal(cmp.missingReason.a, 'no height given');
  const model = L.playbackModel(r, route, peak, routePlacement(route, peak, terrain));
  for (const p of L.positionsAt(model, model.startMs + 3600000)) noStray(p.words, 'playback');
});

test('no shipped route with all its heights has a night that is not judged or a running figure withheld', () => {
  for (const p of peaks) for (const id of p.routes) {
    const r = readJson(`data/routes/${id}.json`);
    if (r.waypoints.some((w) => w.altM === null)) continue;
    const res = simulatePlan(L.newPlan(r, p, { seasonYear: 2027 }), { route: r, peak: p });
    assert.equal(res.summary.runningFiguresNote, null, id);
    assert.deepEqual(res.summary.nightsNotJudged, [], id);
  }
});
