import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  simulatePlan, validatePlan, comparePlans, templatePlan,
  FLAGS, TIERS, LIMITS, CONVENTIONS, TEMPLATE_PLACEHOLDER_START_DATE,
} from '../core/simulate.js';
import { windChillC } from '../core/physiology.js';
import { validateRoute } from '../core/routes.js';

// Synthetic route for tests only: not a real mountain, no sourced values. Altitudes have no spread
// (min = typical = max) so hand calculations are exact; 8,000 m is halfway up the top leg.
const wp = (id, kind, yKm, alt, spread = 0) => ({
  id, name: id.toUpperCase(), kind, lat: 28 + yKm / 110.95, lon: 87,
  altM: { min: alt - spread, max: alt + spread, typical: alt }, positionVerified: false,
});
const fixtureRoute = (over = {}) => ({
  id: 'test-route', peakId: 'test-peak', name: 'Fixture', utcOffsetMinutes: 345,
  season: { main: null, summitWindow: null, notes: null },
  waypoints: [wp('bc', 'basecamp', -6, 5000), wp('c1', 'camp', -4, 6000), wp('c2', 'camp', -2, 7400), wp('top', 'summit', 0, 8600)],
  sections: [
    { id: 's1', name: 'BC-C1', from: 'bc', to: 'c1', hazards: [], hoursUp: { min: 3, max: 5 }, hoursDown: { min: 1, max: 2 }, fixedRope: null },
    { id: 's2', name: 'C1-C2', from: 'c1', to: 'c2', hazards: [], hoursUp: { min: 4, max: 6 }, hoursDown: { min: 2, max: 3 }, fixedRope: null },
    { id: 's3', name: 'C2-top', from: 'c2', to: 'top', hazards: [], hoursUp: { min: 6, max: 10 }, hoursDown: { min: 3, max: 5 }, fixedRope: null },
  ],
  summitDay: { typicalStart: null, hoursRoundTrip: null, turnaround: null },
  oxygen: { typicalUse: null }, sources: [], flags: ['synthetic test fixture'],
  ...over,
});
const route = fixtureRoute();
const peak = { id: 'test-peak', name: 'Fixture Peak', lat: 28, lon: 87, elevationM: 8600, coordsVerified: false };
const noO2 = { id: 'a', label: 'Member A', residenceAltM: 0, priorAcclimatisation: 'none', oxygen: null };
const withO2 = {
  id: 'b', label: 'Member B', residenceAltM: 1000, priorAcclimatisation: 'recent',
  oxygen: { bottles: [{ litres: 1200 }, { litres: 1200 }], flowLpmClimb: 2, flowLpmSleep: 0.5, startAtWaypointId: 'c2' },
};
// Evening start: the push leaves C2 at 23:00 on day 2 and tops out on day 3.
const basePlan = (over = {}) => ({
  route: 'test-route', peak: 'test-peak', startDate: '2027-05-10',
  itinerary: [
    { sleepWaypointId: 'bc' }, { sleepWaypointId: 'c1' }, { sleepWaypointId: 'c2' },
    { sleepWaypointId: 'c2', highWaypointId: 'top', note: 'summit day' }, { sleepWaypointId: 'bc' },
  ],
  summitPush: { fromWaypointId: 'c2', startTimeLocal: '23:00', turnaroundTimeLocal: '11:00', dayIndex: 2 },
  team: [noO2, withO2],
  ...over,
});
const sim = (plan = basePlan(), r = route, options) => simulatePlan(plan, { route: r, peak, options });
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} is not within ${eps} of ${b}`);
const nearRange = (r, [min, expected, max], eps) => { near(r.min, min, eps); near(r.expected, expected, eps); near(r.max, max, eps); };

function deepFreeze(o) {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(deepFreeze); }
  return o;
}
// Every { min, max } anywhere in a result must be ordered when both ends are numbers.
function checkRanges(node, path = 'result') {
  if (!node || typeof node !== 'object') return;
  if (typeof node.min === 'number' && typeof node.max === 'number') {
    assert.ok(node.min <= node.max + 1e-9, `${path}: min ${node.min} > max ${node.max}`);
    if (typeof node.expected === 'number') assert.ok(node.expected >= node.min - 1e-9 && node.expected <= node.max + 1e-9, `${path}: expected ${node.expected} outside ${node.min}..${node.max}`);
  }
  for (const [k, v] of Object.entries(node)) checkRanges(v, `${path}.${k}`);
}

test('fixture route is schema-valid', () => {
  assert.deepEqual(validateRoute(route), []);
});

test('deterministic, JSON-safe and does not mutate its input', () => {
  const plan = deepFreeze(basePlan());
  const frozenRoute = deepFreeze(fixtureRoute());
  const a = simulatePlan(plan, { route: frozenRoute, peak });
  const b = simulatePlan(plan, { route: frozenRoute, peak });
  assert.deepEqual(a, b);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  assert.deepEqual(JSON.parse(JSON.stringify(a)), a, 'no undefined, NaN or Infinity in the result');
  checkRanges(a);
});

test('result states its limits: unvalidated above 5,500 m, population-level, no verdict', () => {
  const r = sim();
  assert.match(r.statements.unvalidatedAbove5500M, /unvalidated above about 5,500 m/);
  assert.match(r.statements.populationLevel, /not a prediction for any team member/);
  assert.match(r.statements.notAVerdict, /no go\/no-go verdict/);
  const ids = r.flags.map((f) => f.id);
  for (const id of ['UNVALIDATED_ABOVE_5500', 'POPULATION_LEVEL', 'NOT_A_VERDICT', 'DAY_MODEL', 'EXPECTED_MIDPOINT', 'ACCLIM_DESIGN_ASSUMPTION', 'WMS_RULE', 'PRIOR_ACCLIMATISATION', 'OXYGEN_USE_CONVENTION']) {
    assert.ok(ids.includes(id), `flag ${id} listed`);
  }
  assert.equal(new Set(ids).size, ids.length, 'flags are listed once each');
  assert.ok(r.flags.every((f) => typeof f.text === 'string' && f.text.length > 0));
  // Every flag id used anywhere in the result resolves to a listed flag.
  const used = new Set();
  (function walk(n) { if (!n || typeof n !== 'object') return; if (Array.isArray(n.flagIds)) n.flagIds.forEach((x) => used.add(x)); Object.values(n).forEach(walk); })(r);
  for (const id of used) assert.ok(ids.includes(id), `flagId ${id} resolves`);
  assert.ok(r.tiers.some((t) => t.item === 'step' && t.tier === 3));
  assert.ok(r.tiers.some((t) => t.item === 'dayModel' && t.tier === 3));
  assert.equal(r.team[0].populationLevel, true);
  assert.ok(Object.isFrozen(FLAGS) && Object.isFrozen(TIERS) && Object.isFrozen(LIMITS) && Object.isFrozen(CONVENTIONS));
});

test('validatePlan lists every problem and simulatePlan refuses the plan', () => {
  assert.deepEqual(validatePlan(basePlan(), route), []);
  const bad = basePlan({
    startDate: '2027-02-30',
    utcOffsetMinutes: 1.5,
    itinerary: [{ sleepWaypointId: 'bc' }, { sleepWaypointId: 'nowhere' }, { sleepWaypointId: 'c2', highWaypointId: 'c1' }],
    summitPush: { fromWaypointId: 'top', startTimeLocal: '25:00', turnaroundTimeLocal: 'noon', dayIndex: 9 },
    team: [
      { id: 'a', residenceAltM: -5, priorAcclimatisation: 'lots', oxygen: null },
      { id: 'a', residenceAltM: 0, priorAcclimatisation: 'none', oxygen: { bottles: [{ litres: 0 }], flowLpmClimb: -1, flowLpmSleep: 0.5, startAtWaypointId: 'x' } },
    ],
    thresholdKmh: -1,
    weatherSeries: { times: 'x' },
    options: { paceScaling: { ascentFactor: { min: 2, max: 1 } }, assumedVerticalRateMPerHour: { up: { min: 100, max: 200 } } },
  });
  const paths = validatePlan(bad, route).map((p) => p.path);
  for (const p of ['startDate', 'utcOffsetMinutes', 'itinerary[1].sleepWaypointId', 'itinerary[2].highWaypointId',
    'summitPush.fromWaypointId', 'summitPush.startTimeLocal', 'summitPush.turnaroundTimeLocal', 'summitPush.dayIndex',
    'team[0].residenceAltM', 'team[0].priorAcclimatisation', 'team[1].id', 'team[1].oxygen.bottles[0].litres',
    'team[1].oxygen.flowLpmClimb', 'team[1].oxygen.startAtWaypointId', 'thresholdKmh', 'weatherSeries',
    'options.paceScaling.ascentFactor', 'options.assumedVerticalRateMPerHour.down']) {
    assert.ok(paths.includes(p), `problem reported at ${p} (got ${paths.join(', ')})`);
  }
  assert.throws(() => sim(bad), (e) => Array.isArray(e.problems) && e.problems.length === paths.length);

  assert.deepEqual(validatePlan(null, route).map((p) => p.path), ['plan']);
  assert.deepEqual(validatePlan(basePlan()).map((p) => p.path), ['route'], 'a route id alone is not a route');
  assert.ok(validatePlan(basePlan({ route: 'other-route' }), route).some((p) => p.path === 'route'));
  assert.ok(validatePlan(basePlan({ peak: 'other-peak' }), route).some((p) => p.path === 'peak'));
  assert.ok(validatePlan(basePlan({ itinerary: [] }), route).some((p) => p.path === 'itinerary'));
  assert.ok(validatePlan(basePlan({ team: [] }), route).some((p) => p.path === 'team'));
  // The push must start where the itinerary has the team, and the summit must be on that day or the next.
  const wrongCamp = basePlan(); wrongCamp.summitPush.fromWaypointId = 'c1';
  assert.ok(validatePlan(wrongCamp, route).some((p) => p.path === 'summitPush.fromWaypointId'));
  const wrongDay = basePlan(); wrongDay.summitPush.dayIndex = 0;
  assert.ok(validatePlan(wrongDay, route).some((p) => p.path === 'summitPush.dayIndex'));
  // An invalid route is reported, not thrown on.
  assert.ok(validatePlan(basePlan(), { ...route, waypoints: [] }).every((p) => p.path === 'route'));
  // The route object may travel inside the plan.
  assert.deepEqual(validatePlan(basePlan({ route })), []);
  assert.equal(simulatePlan(basePlan({ route, peak })).route.id, 'test-route');
});

test('a plan that breaks the ascent rule has the breach reported on the night it happens', () => {
  const r = sim();
  const a = r.days[1].members[0].ascentRule; // BC 5000 -> C1 6000
  assert.equal(a.night.gainM, 1000);
  assert.deepEqual(a.findings.map((f) => f.rule), ['gain-over-500-above-3000']);
  assert.match(a.findings[0].detail, /up 1000 m to 6000 m/);
  // Residence at sea level, no prior acclimatisation: the first night is checked against it.
  assert.ok(r.days[0].members[0].ascentRule.findings.some((f) => f.rule === 'low-to-above-2750-in-one-day'));
  assert.equal(r.team[0].ascentProfile.firstNightChecked, true);
  // 'recent' gives no origin altitude, so the first night is listed as unchecked rather than clean.
  assert.equal(r.team[1].ascentProfile.firstNightChecked, false);
  assert.equal(r.days[0].members[1].ascentRule.unchecked.length, 1);
  assert.equal(r.days[0].members[1].ascentRule.findings.length, 0);
  assert.ok(r.team[0].ascentProfile.breachCount >= 3);
  assert.equal(r.summary.members[0].ascentRuleBreachCount, r.team[0].ascentProfile.breachCount);
  // Rest nights and descents carry no finding.
  assert.equal(r.days[4].members[0].ascentRule.findings.length, 0);
  assert.equal(r.days[1].members[0].ams.band, 'above-data-range');
  assert.equal(r.days[1].members[0].ams.prevalencePct.low, null);
});

test('summit-day times match a hand calculation', () => {
  const r = sim();
  const sd = r.summitDay;
  assert.equal(sd.dayIndex, 3);
  assert.equal(sd.pushStartDayIndex, 2);
  assert.equal(sd.eveningStart, true);
  // 23:00 at UTC+5:45 on 12 May = 17:15 UTC.
  assert.equal(sd.start.utc, '2027-05-12T17:15:00.000Z');
  assert.equal(sd.start.local, '2027-05-12T23:00:00+05:45');
  assert.equal(r.utcOffsetSource, 'route');
  // One ascent leg, 6-10 h, midpoint 8.
  assert.deepEqual(sd.ascent.legs.map((l) => l.hours), [{ min: 6, expected: 8, max: 10 }]);
  assert.deepEqual(sd.ascent.totalHours, { min: 6, expected: 8, max: 10 });
  assert.equal(sd.arrival.earliest.local, '2027-05-13T05:00:00+05:45');
  assert.equal(sd.arrival.expected.local, '2027-05-13T07:00:00+05:45');
  assert.equal(sd.arrival.latest.local, '2027-05-13T09:00:00+05:45');
  // Turnaround 11:00 is read as the first 11:00 after the start: 13 May.
  assert.equal(sd.turnaround.local, '2027-05-13T11:00:00+05:45');
  assert.deepEqual(sd.turnaroundMarginMinutes, { min: 120, expected: 240, max: 360 });
  assert.deepEqual(sd.arrivalAfterTurnaround, { atEarliest: false, atExpected: false, atLatest: false });
  // Descent 3-5 h straight back to C2.
  assert.equal(sd.descent.toWaypointId, 'c2');
  assert.deepEqual(sd.descent.totalHours, { min: 3, expected: 4, max: 5 });
  assert.equal(sd.descent.back.earliest.local, '2027-05-13T08:00:00+05:45');
  assert.equal(sd.descent.back.expected.local, '2027-05-13T11:00:00+05:45');
  assert.equal(sd.descent.back.latest.local, '2027-05-13T14:00:00+05:45');
  // 8,000 m is halfway up the top leg: half the ascent and half the descent are above it.
  nearRange(r.days[3].members[0].hoursAbove8000M.cumulative, [4.5, 6, 7.5]);
  nearRange(r.days[4].members[0].hoursAbove8000M.cumulative, [4.5, 6, 7.5]);
  nearRange(r.days[4].members[0].hoursAbove8000M.thisDay, [0, 0, 0]);
  // The evening start puts the first hour of the push (7400 m to under 8000 m) on day 2.
  nearRange(r.days[2].members[0].hoursAbove8000M.cumulative, [0, 0, 0]);
  // Base camp at 5,000 m: nothing above 5,500 m on day 0, everything on a full day at C1.
  nearRange(r.days[0].members[0].hoursAbove5500M.cumulative, [0, 0, 0]);
  // Half of the 3-5 h climb is below 5,500 m, so the slowest climb gives the fewest hours above it.
  nearRange(r.days[1].members[0].hoursAbove5500M.cumulative, [24 - 5 / 2, 24 - 4 / 2, 24 - 3 / 2]);
});

test('a late arrival is reported as a negative margin, as a fact', () => {
  const plan = basePlan();
  plan.summitPush.turnaroundTimeLocal = '08:00';
  const sd = sim(plan).summitDay;
  assert.deepEqual(sd.turnaroundMarginMinutes, { min: -60, expected: 60, max: 180 });
  assert.deepEqual(sd.arrivalAfterTurnaround, { atEarliest: false, atExpected: false, atLatest: true });
  const none = basePlan();
  none.summitPush.turnaroundTimeLocal = null;
  const sd2 = sim(none).summitDay;
  assert.equal(sd2.turnaround, null);
  assert.equal(sd2.turnaroundMarginMinutes, null);
  assert.equal(sd2.turnaroundMarginNote, 'no turnaround time entered');
});

test('a same-day start is placed on the summit day itself', () => {
  const plan = basePlan();
  plan.summitPush = { fromWaypointId: 'c2', startTimeLocal: '02:00', turnaroundTimeLocal: '12:00', dayIndex: 3 };
  const sd = sim(plan).summitDay;
  assert.equal(sd.eveningStart, false);
  assert.equal(sd.start.local, '2027-05-13T02:00:00+05:45');
  assert.equal(sd.arrival.expected.local, '2027-05-13T10:00:00+05:45');
  assert.deepEqual(sd.turnaroundMarginMinutes, { min: 0, expected: 120, max: 240 });
});

test('oxygen arithmetic matches a hand calculation', () => {
  const r = sim();
  const o = r.summitDay.members[1].oxygen;
  assert.equal(r.summitDay.members[0].oxygen, null);
  // Before the push: one sleep block at C2 from 16:00 to the 23:00 start, 7 h x 0.5 L/min x 60 = 210 L.
  // 2400 - 210 = 2190 ideal; the low end takes 10 % of 2400 off.
  nearRange(o.litresAtPushStart, [1950, 2190, 2190]);
  assert.equal(o.supplyComplete, true);
  nearRange(o.hoursOfSupplyAtClimbFlow, [1950 / 120, 2190 / 120, 2190 / 120]);
  // 2 L/min: ascent 6/8/10 h = 720/960/1200 L, descent 3/4/5 h = 360/480/600 L.
  assert.deepEqual(o.litresRequired.ascent, { min: 720, expected: 960, max: 1200 });
  assert.deepEqual(o.litresRequired.descent, { min: 360, expected: 480, max: 600 });
  assert.deepEqual(o.litresRequired.roundTrip, { min: 1080, expected: 1440, max: 1800 });
  nearRange(o.litresMargin.roundTrip, [1950 - 1800, 2190 - 1440, 2190 - 1080]);
  nearRange(o.litresMargin.ascentOnly, [1950 - 1200, 2190 - 960, 2190 - 720]);
  assert.deepEqual(o.requiredExceedsSupply.roundTrip, { leastRequiredVsMostSupply: false, mostRequiredVsLeastSupply: false });

  // Per day. Nothing is used below the starting waypoint.
  nearRange(r.days[1].members[1].oxygen.litresRemaining, [2400 - 240, 2400, 2400]);
  assert.deepEqual(r.days[1].members[1].oxygen.inUse, { sleeping: false, atHighPoint: false });
  // Day 2 ends at midnight, one hour into the push: 210 + 1 h x 120.
  nearRange(r.days[2].members[1].oxygen.litresRemaining, [2400 - 330 - 240, 2400 - 330, 2400 - 330]);
  // Day 3: rest of the push, then 8 h asleep at C2 (240 L). Expected 2400 - 210 - 1440 - 240 = 510.
  // Longest case: 2400 - 210 - 1800 - 240 = 150, less the 240 L allowance, floored at zero.
  nearRange(r.days[3].members[1].oxygen.litresRemaining, [0, 510, 870]);
  // The low end is floored at zero, so the earliest depletion (same low supply) is a time; the ideal runs do not run out.
  const dep = r.days[3].members[1].oxygen.depletedAt;
  assert.equal(typeof dep.earliest, 'string');
  assert.deepEqual([dep.expected, dep.latest], [null, null]);
  // Day 4 descends below the starting waypoint: no further use.
  nearRange(r.days[4].members[1].oxygen.litresRemaining, [0, 510, 870]);
  assert.deepEqual(r.summary.members[1].oxygenLitresRemainingAtEnd, r.days[4].members[1].oxygen.litresRemaining);
  assert.equal(r.days[0].members[0].oxygen, null);

  // Effective altitude on oxygen is a range with no central value, lower than the real altitude at its low end.
  const e = r.summitDay.members[1].effectiveAltitudeAtSummitM;
  assert.equal(e.expected, null);
  assert.ok(e.min < e.max && e.max <= 8600 && e.min > 0);
  assert.equal(e.tier, 3);
  assert.ok(e.flagIds.includes('OXYGEN_LARGEST_UNRESOLVED'));
  const night = r.days[3].members[1].oxygen.effectiveAltitudeM;
  assert.ok(night.sleeping.min < night.sleeping.max && night.sleeping.max <= 7400);
  assert.ok(night.atHighPoint.max <= 8600);
});

test('a supply too small for the plan shows as a negative margin and a depletion time', () => {
  const plan = basePlan();
  plan.team = [{ ...withO2, oxygen: { ...withO2.oxygen, bottles: [{ litres: 1200 }] } }];
  const r = sim(plan);
  const o = r.summitDay.members[0].oxygen;
  // 1200 - 210 = 990 at the start; round trip needs 1080-1800.
  nearRange(o.litresAtPushStart, [870, 990, 990]);
  assert.deepEqual(o.requiredExceedsSupply.roundTrip, { leastRequiredVsMostSupply: true, mostRequiredVsLeastSupply: true });
  assert.ok(o.litresMargin.roundTrip.max < 0);
  const d = r.days[3].members[0].oxygen;
  assert.equal(d.litresRemaining.max, 0);
  // Expected run: 990 L at 2 L/min lasts 8.25 h from 23:00.
  assert.equal(d.depletedAt.expected, '2027-05-13T01:30:00.000Z');
  // Earliest: the 870 L low supply at the start lasts 7.25 h. It is not the same instant as the latest.
  assert.equal(d.depletedAt.earliest, '2027-05-13T00:30:00.000Z');
  assert.equal(d.depletedAt.latest, '2027-05-13T01:30:00.000Z');
  assert.match(d.depletedAtBasis, /allowance/);
});

test('oxygen is never reported complete when a leg on oxygen has no duration, whatever the start time', () => {
  // A day push late enough that the known hours fill the day: the unknown leg's placeholder share is zero.
  const sections = fixtureRoute().sections.map((s) => (s.id === 's3' ? { ...s, hoursDown: null } : s));
  const gappy = fixtureRoute({ sections });
  for (const startTimeLocal of ['00:30', '09:00', '10:00', '12:00', '15:30']) {
    const plan = basePlan({ summitPush: { fromWaypointId: 'c2', startTimeLocal, turnaroundTimeLocal: null, dayIndex: 3 }, team: [withO2] });
    const r = sim(plan, gappy);
    assert.deepEqual(r.summitDay.members[0].oxygen.missingLegs.descent, ['top to c2'], startTimeLocal);
    for (const i of [3, 4]) {
      const o = r.days[i].members[0].oxygen;
      assert.equal(o.complete, false, `${startTimeLocal} day ${i}`);
      assert.equal(o.upperBoundOnly, true);
      assert.deepEqual([o.litresRemaining.min, o.litresRemaining.expected], [null, null]);
      assert.ok(o.flagIds.includes('OXYGEN_UNKNOWN_LEGS'));
    }
    assert.equal(r.summary.members[0].oxygenLitresRemainingAtEnd.min, null);
  }
});

test('a leg with one listed figure is marked: spread not known, and not compared as a range', () => {
  const sections = fixtureRoute().sections.map((s) => (s.id === 's3' ? { ...s, hoursUp: { min: 6, max: 6 } } : s));
  const one = fixtureRoute({ sections });
  const r = sim(basePlan(), one);
  assert.equal(r.summitDay.ascent.legs[0].singleFigure, true);
  assert.deepEqual(r.summitDay.ascent.singleFigureLegs, ['c2 to top']);
  assert.equal(r.summitDay.ascent.singleFigureOnly, true);
  assert.equal(r.summitDay.descent.singleFigureOnly, false);
  assert.ok(r.flags.some((f) => f.id === 'SINGLE_FIGURE'));
  assert.ok(!sim().flags.some((f) => f.id === 'SINGLE_FIGURE'));
  const later = sim(basePlan({ summitPush: { ...basePlan().summitPush, turnaroundTimeLocal: '09:00' } }), one);
  const rows = comparePlans(r, later).rows;
  const get = (metric) => rows.find((x) => x.metric === metric);
  for (const metric of ['summitAscentHours', 'turnaroundMarginMinutes']) {
    assert.equal(get(metric).rangesOverlap, null, metric);
    assert.match(get(metric).notComparableReason, /single listed figure/);
    assert.deepEqual(get(metric).singleFigure, { a: true, b: true });
  }
  // The descent has a listed range, so the return time keeps a spread and is compared.
  assert.equal(get('summitDescentHours').rangesOverlap, true);
  assert.equal(get('backBeforeSunsetMinutes').notComparableReason, null);
});

test('comparePlans says why a side has no figure', () => {
  const a = sim();
  const noPush = basePlan({ summitPush: null, team: [{ ...noO2, id: 'zz' }] });
  noPush.itinerary[3] = { sleepWaypointId: 'c2' };
  const b = sim(noPush);
  const rows = comparePlans(a, b).rows;
  const get = (metric, memberId = null) => rows.find((x) => x.metric === metric && x.memberId === memberId);
  assert.deepEqual(get('summitAscentHours').missingReason, { a: null, b: 'no summit push entered' });
  assert.equal(get('windKmhOverPush').missingReason.a, 'no forecast loaded');
  assert.equal(get('hoursAbove8000M', 'a').missingReason.b, 'this member is not in this variant');
  assert.equal(get('oxygenLitresRemainingAtEnd', 'a').missingReason.a, 'no oxygen entered for this member');
  assert.equal(get('oxygenLitresRemainingAtEnd', 'zz').missingReason.b, 'no oxygen entered for this member');
  assert.equal(get('oxygenRoundTripMarginLitres', 'zz').missingReason.a, 'this member is not in this variant');
  const noTurn = sim(basePlan({ summitPush: { ...basePlan().summitPush, turnaroundTimeLocal: null } }));
  assert.equal(comparePlans(a, noTurn).rows.find((x) => x.metric === 'turnaroundMarginMinutes').missingReason.b, 'no turnaround time entered');
  const sections = fixtureRoute().sections.map((s) => (s.id === 's3' ? { ...s, hoursUp: null } : s));
  const gap = sim(basePlan(), fixtureRoute({ sections }));
  const g = comparePlans(a, gap).rows;
  assert.equal(g.find((x) => x.metric === 'summitAscentHours').missingReason.b, 'no sourced value');
  // Hours above 8,000 m rest on a placeholder for the leg without a duration, and the row says so.
  assert.match(g.find((x) => x.metric === 'hoursAbove8000M' && x.memberId === 'a').note.b, /placeholder share of waking hours for 1 leg/);
  assert.equal(g.find((x) => x.metric === 'hoursAbove8000M' && x.memberId === 'a').note.a, null);
  assert.deepEqual(gap.summary.exposure.legsWithoutSourcedDuration, 1);
  assert.equal(a.summary.exposure.placeholder, false);
});

test('missing durations propagate as "no sourced value", never as zero', () => {
  const sections = fixtureRoute().sections.map((s) => (s.id === 's3' ? { ...s, hoursUp: null } : s));
  const gappy = fixtureRoute({ sections });
  const r = sim(basePlan(), gappy);
  const sd = r.summitDay;
  assert.equal(sd.ascent.legs[0].hours, null);
  assert.equal(sd.ascent.legs[0].noSourcedValue, true);
  assert.equal(sd.ascent.legs[0].arrival, null);
  assert.equal(sd.ascent.totalHours, null);
  assert.equal(sd.ascent.complete, false);
  assert.deepEqual(sd.ascent.missingLegs, ['c2 to top']);
  assert.equal(sd.arrival, null);
  assert.equal(sd.turnaroundMarginMinutes, null);
  assert.equal(sd.arrivalAfterTurnaround, null);
  assert.match(sd.turnaroundMarginNote, /no sourced ascent duration/);
  // The descent is still sourced, but a return time needs the ascent too.
  assert.deepEqual(sd.descent.totalHours, { min: 3, expected: 4, max: 5 });
  assert.equal(sd.descent.back, null);
  assert.equal(sd.daylight.backBeforeSunsetMinutes, null);
  assert.equal(r.summary.summit.ascentHours, null);
  // Oxygen: the requirement is unknown, and after the push only an upper bound is left.
  const o = sd.members[1].oxygen;
  assert.equal(o.litresRequired.ascent, null);
  assert.equal(o.litresRequired.roundTrip, null);
  assert.equal(o.litresMargin.roundTrip, null);
  assert.deepEqual(o.missingLegs.ascent, ['c2 to top']);
  nearRange(o.litresAtPushStart, [1950, 2190, 2190]); // nothing unknown before the push
  const after = r.days[3].members[1].oxygen;
  assert.equal(after.litresRemaining.min, null);
  assert.equal(after.litresRemaining.expected, null);
  assert.ok(after.litresRemaining.max > 0);
  assert.equal(after.upperBoundOnly, true);
  assert.ok(after.flagIds.includes('OXYGEN_UNKNOWN_LEGS'));
  assert.equal(r.days[3].exposureBasis, 'schematic split for legs with no sourced duration');
  assert.ok(r.flags.some((f) => f.id === 'SCHEMATIC_MOVE_HOURS'));
  assert.deepEqual(r.assumedVerticalRate.applied, false);

  // A user-entered vertical rate fills the gap, and says so.
  const filled = sim(basePlan(), gappy, { assumedVerticalRateMPerHour: { up: { min: 100, max: 200 }, down: { min: 300, max: 600 } } });
  const leg = filled.summitDay.ascent.legs[0];
  assert.deepEqual(leg.hours, { min: 6, expected: 9, max: 12 }); // 1200 m at 200 and 100 m/h
  assert.equal(leg.hoursSource, 'assumed-vertical-rate');
  assert.equal(leg.noSourcedValue, true);
  assert.equal(filled.assumedVerticalRate.applied, true);
  assert.equal(filled.assumedVerticalRate.tier, 3);
  assert.ok(filled.flags.some((f) => f.id === 'ASSUMED_VERTICAL_RATE'));
  assert.equal(filled.summitDay.descent.legs[0].hoursSource, 'route', 'sourced legs are left alone');
});

test('pace scaling is off by default, optional, tier 3 and visible when on', () => {
  const off = sim();
  assert.equal(off.paceScaling.applied, false);
  assert.ok(!off.flags.some((f) => f.id === 'PACE_SCALING'));
  assert.ok(off.summitDay.ascent.legs.every((l) => l.paceScaled === false));
  const on = sim(basePlan({ options: { paceScaling: { ascentFactor: { min: 1, max: 1.5 } } } }));
  assert.equal(on.paceScaling.applied, true);
  assert.equal(on.paceScaling.tier, 3);
  assert.deepEqual(on.paceScaling.descentFactor, { min: 1, max: 1 });
  assert.deepEqual(on.summitDay.ascent.totalHours, { min: 6, expected: 10.5, max: 15 });
  assert.deepEqual(on.summitDay.descent.totalHours, { min: 3, expected: 4, max: 5 });
  assert.ok(on.summitDay.ascent.legs[0].paceScaled);
  assert.ok(on.flags.some((f) => f.id === 'PACE_SCALING'));
  assert.ok(on.tiers.some((t) => t.item === 'paceScaling' && t.tier === 3));
});

test('per-day rows carry listed altitude ranges, daylight and physiology ranges', () => {
  const spread = fixtureRoute();
  spread.waypoints = [wp('bc', 'basecamp', -6, 5000, 50), wp('c1', 'camp', -4, 6000, 100), wp('c2', 'camp', -2, 7400, 100), wp('top', 'summit', 0, 8600)];
  const r = sim(basePlan(), spread);
  assert.equal(r.days.length, 5);
  assert.deepEqual(r.days.map((d) => d.date), ['2027-05-10', '2027-05-11', '2027-05-12', '2027-05-13', '2027-05-14']);
  assert.deepEqual(r.days[1].sleepAltM, { min: 5900, typical: 6000, max: 6100 });
  assert.deepEqual(r.days[3].highAltM, { min: 8600, typical: 8600, max: 8600 });
  assert.equal(r.days[3].isSummitDay, true);
  assert.equal(r.days[3].highPointSource, 'entered');
  assert.equal(r.days[1].highPointSource, 'defaulted to the sleeping point');
  // Day 4 starts at C2 and sleeps at BC: the high point is where the day began.
  assert.equal(r.days[4].highWaypointId, 'c2');
  assert.match(r.days[4].highPointSource, /previous sleeping point/);
  assert.deepEqual(r.days[4].moves.map((m) => `${m.fromWaypointId}>${m.toWaypointId}:${m.direction}`), ['c2>c1:down', 'c1>bc:down']);
  assert.equal(r.days[3].note, 'summit day');
  for (const d of r.days) {
    assert.match(d.daylight.sunriseLocal, /^0[4-6]:\d\d$/); // 28 N in May
    assert.match(d.daylight.sunsetLocal, /^1[89]:\d\d$/);
    assert.equal(d.daylight.flatHorizon, true);
    for (const m of d.members) {
      const v = m.vo2maxFraction.atHighPoint;
      assert.ok(v.min < v.expected && v.expected < v.max && v.max < 1);
      assert.ok(m.acclimatisation.acclimatisedAltM.min <= m.acclimatisation.acclimatisedAltM.max);
      assert.equal(m.acclimatisation.unvalidatedAbove5500M, true);
      assert.equal(m.acclimatisation.tier, 3);
    }
  }
  // 'recent' starts better acclimatised than 'none' from sea level, in this model.
  assert.ok(r.days[0].members[1].acclimatisation.acclimatisedAltM.expected > r.days[0].members[0].acclimatisation.acclimatisedAltM.expected);
  assert.equal(r.team[1].priorAcclimatisation.mappedTo.assumedDaysAtFirstNightAltitude, 21);
  assert.equal(r.team[1].priorAcclimatisation.tier, 3);
  assert.equal(r.team[0].priorAcclimatisation.mappedTo.assumedDaysAtFirstNightAltitude, 0);
  // Prior exposure is not counted in this plan's hour counters.
  assert.deepEqual(r.days[0].members[1].hoursAbove5500M.cumulative, r.days[0].members[0].hoursAbove5500M.cumulative);
  assert.equal(r.summitDay.members[0].vo2maxFractionAtSummit.tier, 3);
  assert.equal(r.summitDay.daylight.startBeforeSunriseMinutes > 300, true);
  assert.ok(r.summitDay.daylight.backBeforeSunsetMinutes.min > 0);
  assert.deepEqual(r.summitDay.daylight.backAfterSunset, { atEarliest: false, atExpected: false, atLatest: false });
  checkRanges(r);
});

test('without a stated offset, UTC is assumed and flagged; the plan offset wins when given', () => {
  const { utcOffsetMinutes, ...noOffset } = fixtureRoute();
  const r = sim(basePlan(), noOffset);
  assert.equal(r.utcOffsetSource, 'assumed-utc');
  assert.ok(r.flags.some((f) => f.id === 'NO_OFFSET_STATED'));
  assert.equal(r.summitDay.start.utc, '2027-05-12T23:00:00.000Z');
  const p = sim(basePlan({ utcOffsetMinutes: 300 }));
  assert.equal(p.utcOffsetSource, 'plan');
  assert.equal(p.summitDay.start.utc, '2027-05-12T18:00:00.000Z');
});

test('without an offset no sunrise or sunset is given, with the reason; an offset in the plan gives them', () => {
  const { utcOffsetMinutes, ...noOffset } = fixtureRoute();
  // A day push, so the fixture's sunrise would be easy to compare against if it were given.
  const day = { summitPush: { fromWaypointId: 'c2', startTimeLocal: '01:00', turnaroundTimeLocal: '10:00', dayIndex: 3 } };
  const r = sim(basePlan(day), noOffset);
  for (const d of r.days) {
    assert.deepEqual([d.daylight.sunriseLocal, d.daylight.sunsetLocal, d.daylight.dayLengthHours], [null, null, null]);
    assert.equal(d.daylight.withheld, true);
    assert.match(d.daylight.withheldReason, /UTC offset/);
  }
  const dl = r.summitDay.daylight;
  assert.deepEqual([dl.startBeforeSunriseMinutes, dl.summitArrivalBeforeSunsetMinutes, dl.backBeforeSunsetMinutes, dl.backAfterSunset], [null, null, null, null]);
  assert.equal(r.summary.daylightWithheld, true);
  assert.match(FLAGS.NO_OFFSET_STATED, /withheld/);
  const withOffset = sim(basePlan({ ...day, utcOffsetMinutes: 345 }), noOffset);
  assert.equal(withOffset.summitDay.daylight.withheld, false);
  assert.match(withOffset.summitDay.daylight.sunriseLocal, /^0[4-6]:\d\d$/); // 28 N, 87 E in May at UTC+5:45
  assert.match(withOffset.summitDay.daylight.sunsetLocal, /^1[89]:\d\d$/);
  assert.ok(withOffset.summitDay.daylight.backBeforeSunsetMinutes.min > 0);
  assert.equal(withOffset.summary.daylightWithheld, false);
});

// Two models, hourly from 12 May 12:00 UTC for 30 h. Wind is the same at both levels, so the value at
// 8,600 m is the level value: 20 and 30 km/h until 03:00 UTC on 13 May, then 60 and 70.
function weatherFixture() {
  const t0 = Date.UTC(2027, 4, 12, 12);
  const timesMs = Array.from({ length: 31 }, (_, i) => t0 + i * 3600000);
  const calmUntil = Date.UTC(2027, 4, 13, 3);
  const model = (calm, windy) => {
    const wind = timesMs.map((t) => (t <= calmUntil ? calm : windy));
    const level = (z, tempC) => ({ windKmh: wind, windDirDeg: timesMs.map(() => 270), tempC: timesMs.map(() => tempC), geopotentialM: timesMs.map(() => z) });
    return { levels: { 300: level(9100, -30), 400: level(7100, -30) }, surface: {} };
  };
  return {
    times: timesMs.map((t) => new Date(t).toISOString()), timesMs,
    models: { 'model-a': model(20, 60), 'model-b': model(30, 70) },
    meta: { kind: 'forecast', source: 'test fixture', lat: 28, lon: 87, responseElevationM: null }, flags: [],
  };
}

test('summit weather over the push and candidate-window overlap are reported as facts', () => {
  const r = sim(basePlan({ weatherSeries: weatherFixture(), thresholdKmh: 40 }));
  const w = r.summitDay.weather;
  assert.equal(w.altM, 8600);
  assert.equal(w.interval.start.utc, '2027-05-12T17:15:00.000Z');
  assert.equal(w.interval.end.utc, '2027-05-13T08:15:00.000Z'); // latest return, 14:00 local
  assert.match(w.interval.basis, /latest return/);
  assert.equal(w.coverage, 'full');
  assert.equal(w.stepsInInterval, 15); // 18:00 to 08:00 UTC
  assert.deepEqual(w.windKmh, { min: 20, max: 70, medianMin: 25, medianMax: 65 });
  assert.deepEqual(w.tempC, { min: -30, max: -30, medianMin: -30, medianMax: -30 });
  near(w.windChillC.min, windChillC(-30, 70));
  near(w.windChillC.max, windChillC(-30, 20));
  assert.equal(w.frostbiteTimeBand.atColdest.band, '1-to-7-min'); // about -51 C
  assert.equal(w.frostbiteTimeBand.atMildest.band, '7-to-30-min'); // about -43 C
  // Expected arrival 07:00 local = 01:15 UTC: nearest step 01:00, still in the calm period.
  assert.equal(w.atExpectedArrival.seriesTime.utc, '2027-05-13T01:00:00.000Z');
  assert.deepEqual(w.atExpectedArrival.windKmh, { min: 20, max: 30, medianMin: 25, medianMax: 25 });
  const cw = w.candidateWindows;
  assert.equal(cw.thresholdKmh, 40);
  assert.equal(cw.thresholdSource, 'user input');
  assert.equal(cw.windows.length, 1);
  const win = cw.windows[0];
  assert.equal(win.label, 'candidate window');
  assert.equal(win.end.utc, '2027-05-13T03:00:00.000Z');
  assert.equal(win.overlapsPush, true);
  near(win.overlapHours, 9.75); // 17:15 to 03:00 UTC
  assert.equal(win.coversWholeInterval, false);
  assert.equal(win.containsExpectedSummitArrival, true);
  assert.equal(cw.anyOverlap, true);
  // Facts only: no field anywhere offers a judgement.
  assert.ok(!/"(verdict|advice|recommendation|go|safe|winner)"\s*:/.test(JSON.stringify(r)));
  assert.ok(r.flags.some((f) => f.source === 'weather'));
  assert.deepEqual(r.summary.summit.windKmhOverPush, { min: 20, expected: null, max: 70 });

  // No threshold: nothing is looked for, and the result says why.
  const noThreshold = sim(basePlan({ weatherSeries: weatherFixture() })).summitDay.weather;
  assert.equal(noThreshold.candidateWindows, null);
  assert.match(noThreshold.candidateWindowsNote, /No wind threshold was entered/);
  // A higher threshold than any wind: the one window covers the whole interval.
  const all = sim(basePlan({ weatherSeries: weatherFixture(), thresholdKmh: 100 })).summitDay.weather.candidateWindows.windows[0];
  assert.equal(all.coversWholeInterval, true);
  near(all.overlapHours, 15);
  // A series that does not reach the push gives nulls, not zeros.
  const early = weatherFixture();
  const shift = 10 * 86400000;
  early.timesMs = early.timesMs.map((t) => t - shift);
  early.times = early.timesMs.map((t) => new Date(t).toISOString());
  const miss = sim(basePlan({ weatherSeries: early, thresholdKmh: 40 })).summitDay.weather;
  assert.equal(miss.coverage, 'none');
  assert.equal(miss.windKmh, null);
  assert.equal(miss.windChillC, null);
  assert.equal(miss.candidateWindows.anyOverlap, false);
  assert.equal(sim().summitDay.weather, null);
  assert.equal(sim().summitDay.weatherNote, 'no weather series supplied');
});

test('a plan without a summit push still runs', () => {
  const r = sim(basePlan({ summitPush: null }));
  assert.equal(r.summitDay, null);
  assert.equal(r.summitDayNote, 'no summit push entered');
  assert.equal(r.summary.summit, null);
  assert.equal(r.days.length, 5);
});

test('comparePlans is symmetric, row per metric, both ranges, no winner', () => {
  const a = sim();
  const slower = basePlan({ options: { paceScaling: { ascentFactor: { min: 1.5, max: 2.5 } } } });
  slower.itinerary.splice(1, 0, { sleepWaypointId: 'bc' });
  slower.summitPush.dayIndex = 3;
  slower.team = [noO2];
  const b = sim(slower);
  const ab = comparePlans(a, b);
  const ba = comparePlans(b, a);
  assert.equal(ab.rows.length, ba.rows.length);
  ab.rows.forEach((row, i) => {
    const other = ba.rows[i];
    assert.equal(row.metric, other.metric);
    assert.equal(row.memberId, other.memberId);
    assert.deepEqual(row.a, other.b);
    assert.deepEqual(row.b, other.a);
    assert.equal(row.rangesOverlap, other.rangesOverlap);
    assert.deepEqual(row.missing, { a: other.missing.b, b: other.missing.a });
  });
  assert.deepEqual(ab.a, ba.b);
  const get = (metric, memberId = null) => ab.rows.find((r) => r.metric === metric && r.memberId === memberId);
  assert.deepEqual(get('nights').a, { min: 5, expected: 5, max: 5 });
  assert.deepEqual(get('nights').b, { min: 6, expected: 6, max: 6 });
  // A count is not a range: nothing is said about overlap.
  assert.equal(get('nights').rangesOverlap, null);
  assert.equal(get('nights').kind, 'count');
  assert.equal(get('nights').countsEqual, false);
  assert.match(get('nights').notComparableReason, /counts/);
  assert.deepEqual(get('summitAscentHours').a, { min: 6, expected: 8, max: 10 });
  assert.deepEqual(get('summitAscentHours').b, { min: 9, expected: 17, max: 25 });
  assert.equal(get('summitAscentHours').rangesOverlap, true);
  // Member b is only in plan A: shown as missing on the other side, with no overlap claim.
  assert.equal(get('hoursAbove8000M', 'b').b, null);
  assert.equal(get('hoursAbove8000M', 'b').rangesOverlap, null);
  assert.deepEqual(get('hoursAbove8000M', 'b').missing, { a: false, b: true });
  assert.equal(get('oxygenLitresRemainingAtEnd', 'a').a, null);
  // No ranking anywhere.
  const text = JSON.stringify(ab);
  assert.ok(!/"(winner|better|best|preferred|verdict|score|rank)"\s*:/i.test(text));
  assert.match(ab.note, /ranks nothing/);
  // Comparing a result with itself: every present row overlaps.
  assert.ok(comparePlans(a, a).rows.every((r) => r.rangesOverlap === true || r.countsEqual === true || (r.missing.a && r.missing.b)));
  assert.throws(() => comparePlans(a, {}), TypeError);
});

test('templatePlan is labelled a template, uses only the route\'s camps and simulates', () => {
  const t = templatePlan(route, peak, { startDate: '2027-05-01' });
  assert.equal(t.template.isTemplate, true);
  assert.match(t.template.label, /Template itinerary/);
  assert.match(t.template.convention, /tool convention/);
  assert.deepEqual(t.template.campsUsed, ['bc', 'c1', 'c2']);
  assert.deepEqual(t.itinerary.map((e) => e.sleepWaypointId), ['bc', 'c1', 'bc', 'bc', 'c1', 'c2', 'c2', 'bc']);
  assert.ok(t.itinerary.every((e) => e.note.startsWith('template:')));
  assert.equal(t.itinerary[6].highWaypointId, 'top');
  assert.deepEqual(t.summitPush, { fromWaypointId: 'c2', startTimeLocal: '00:00', turnaroundTimeLocal: null, dayIndex: 6 });
  assert.equal(t.utcOffsetMinutes, 345);
  assert.ok(t.template.placeholders.some((p) => p.startsWith('summitPush.turnaroundTimeLocal')));
  assert.ok(!t.template.placeholders.some((p) => p.startsWith('startDate')));
  assert.deepEqual(validatePlan(t, route), []);
  assert.equal(JSON.stringify(templatePlan(route, peak)), JSON.stringify(templatePlan(route, peak)));
  const placeholder = templatePlan(route);
  assert.equal(placeholder.startDate, TEMPLATE_PLACEHOLDER_START_DATE);
  assert.ok(placeholder.template.placeholders.some((p) => p.startsWith('startDate')));
  const r = simulatePlan(t, { route, peak });
  assert.equal(r.isTemplate, true);
  assert.equal(r.summitDay.turnaroundMarginMinutes, null);
  assert.equal(sim().isTemplate, false);
  assert.throws(() => templatePlan({}), TypeError);
});

const dataDir = fileURLToPath(new URL('../data/', import.meta.url));
const peaks = JSON.parse(readFileSync(`${dataDir}peaks.json`, 'utf8'));
const routeFiles = readdirSync(`${dataDir}routes`).filter((f) => f.endsWith('.json')).sort();

test('the dataset has the 15 routes this test covers', () => {
  assert.equal(routeFiles.length, 15);
});

for (const file of routeFiles) {
  test(`real route ${file}: the template simulates without throwing`, () => {
    const real = JSON.parse(readFileSync(`${dataDir}routes/${file}`, 'utf8'));
    const realPeak = peaks.find((p) => p.id === real.peakId);
    const plan = templatePlan(real, realPeak, { startDate: '2027-05-01' });
    assert.deepEqual(validatePlan(plan, real), []);
    plan.summitPush.turnaroundTimeLocal = '13:00';
    plan.team.push({
      id: 'with-oxygen', label: 'Template member on oxygen', residenceAltM: 500, priorAcclimatisation: 'partial',
      oxygen: { bottles: [{ litres: 1200 }, { litres: 1200 }, { litres: 1200 }], flowLpmClimb: 2, flowLpmSleep: 0.5, startAtWaypointId: plan.summitPush.fromWaypointId },
    });
    const r = simulatePlan(plan, { route: real, peak: realPeak });
    assert.equal(r.days.length, plan.itinerary.length);
    assert.equal(r.route.id, real.id);
    assert.equal(r.route.sourceVerified, Boolean(real.verification));
    assert.equal(r.route.allWaypointPositionsVerified, real.waypoints.every((w) => w.positionVerified === true));
    assert.equal(r.summitDay.summitWaypointId, real.waypoints.at(-1).id);
    assert.deepEqual(JSON.parse(JSON.stringify(r)), r);
    checkRanges(r);
    // Arrival is given exactly when every ascent leg of the push has a sourced duration.
    const legs = r.summitDay.ascent.legs;
    assert.equal(r.summitDay.arrival !== null, legs.every((l) => l.hours !== null));
    assert.equal(r.summitDay.turnaroundMarginMinutes !== null, r.summitDay.arrival !== null);
    for (const l of legs) assert.equal(l.hours === null, l.hoursSource === null);
    const high = r.summary.runningFiguresNote ? r.days.find((d) => d.isSummitDay).members[0].hoursAbove8000M.thisDay : r.summary.members[0].hoursAbove8000M;
    assert.ok(high.max > 0, 'a summit above 8,000 m is counted');
    assert.equal(comparePlans(r, r).rows.length > 0, true);
  });
}
