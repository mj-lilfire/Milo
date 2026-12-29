import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  createPlan, scheduleFor, projectArrival, plannedRemainingHours, oxygenRemaining,
  createLog, appendLog, exportLog, formatLocal, toIso, NEPAL_UTC_OFFSET_MIN, FLAGS,
} from '../core/plan.js';

// Synthetic route for tests only: not a real mountain, no sourced values.
const wp = (id, kind, yKm, alt) => ({
  id, name: id.toUpperCase(), kind, lat: 28 + yKm / 110.95, lon: 87,
  altM: { min: alt - 50, max: alt + 50, typical: alt }, positionVerified: false,
});
const route = {
  id: 'test-route', peakId: 'test-peak', name: 'Fixture',
  season: { main: null, summitWindow: null, notes: null },
  waypoints: [wp('bc', 'basecamp', -6, 5000), wp('c1', 'camp', -4, 6000), wp('c2', 'camp', -2, 7000), wp('top', 'summit', 0, 8000)],
  sections: [
    { id: 's1', name: 'BC-C1', from: 'bc', to: 'c1', hazards: [], hoursUp: { min: 3, max: 5 }, hoursDown: { min: 1, max: 2 }, fixedRope: null },
    { id: 's2', name: 'C1-C2', from: 'c1', to: 'c2', hazards: [], hoursUp: { min: 3, max: 5 }, hoursDown: { min: 1, max: 2 }, fixedRope: null },
    { id: 's3', name: 'C2-top', from: 'c2', to: 'top', hazards: [], hoursUp: null, hoursDown: { min: 2, max: 4 }, fixedRope: null },
  ],
  summitDay: { typicalStart: null, hoursRoundTrip: null, turnaround: null },
  oxygen: { typicalUse: null }, sources: [], flags: ['synthetic test fixture'],
};
const member = { id: 'm1', name: 'Member One', role: 'climber', oxygen: { bottles: [{ litres: 1200 }, { litres: 1200 }], flowLpmClimb: 2, flowLpmSleep: 0.5 } };
const base = () => ({
  route,
  startTime: '2027-05-20T00:00:00Z',
  legs: [{ from: 'bc', to: 'c1', plannedHours: 4 }, { from: 'c1', to: 'c2', plannedHours: 4 }, { from: 'c2', to: 'top', plannedHours: 8 }],
  turnaroundTime: '2027-05-20T18:00:00Z',
  team: [member, { id: 'm2', name: 'No-O2', role: 'climber', oxygen: null }],
});

test('createPlan normalises times, freezes, and records the target', () => {
  const plan = createPlan({ ...base(), startTime: '2027-05-20T05:45:00+05:45' });
  assert.equal(plan.startTime, '2027-05-20T00:00:00.000Z');
  assert.equal(plan.targetWaypointId, 'top');
  assert.equal(plan.targetIsSummit, true);
  assert.ok(Object.isFrozen(plan) && Object.isFrozen(plan.legs[0]) && Object.isFrozen(plan.team[0].oxygen.bottles));
});

test('createPlan rejects invalid input and lists every problem', () => {
  const bad = (patch, re) => assert.throws(() => createPlan({ ...base(), ...patch }), re);
  bad({ startTime: '2027-05-20 00:00' }, /startTime/);
  bad({ startTime: '2027-05-20T00:00:00' }, /explicit offset/); // zone-less is ambiguous
  bad({ turnaroundTime: '2027-05-19T00:00:00Z' }, /after startTime/);
  bad({ legs: [] }, /non-empty/);
  bad({ legs: [{ from: 'bc', to: 'nowhere', plannedHours: 1 }] }, /not a waypoint/);
  bad({ legs: [{ from: 'c1', to: 'bc', plannedHours: 1 }] }, /up-route/);
  bad({ legs: [{ from: 'bc', to: 'c1', plannedHours: 0 }] }, /plannedHours/);
  bad({ legs: [{ from: 'bc', to: 'c1', plannedHours: 1 }, { from: 'c2', to: 'top', plannedHours: 1 }] }, /must equal/);
  bad({ team: [member, member] }, /duplicated/);
  bad({ team: [{ id: 'x', oxygen: { bottles: [{ litres: -1 }], flowLpmClimb: 2, flowLpmSleep: 0.5 } }] }, /litres/);
  bad({ team: [{ id: 'x', oxygen: { bottles: [], flowLpmClimb: 'fast', flowLpmSleep: 0.5 } }] }, /flowLpmClimb/);
  assert.throws(() => createPlan({ ...base(), route: null }), /route/);
  try {
    createPlan({ ...base(), startTime: 'x', legs: [] });
    assert.fail('should throw');
  } catch (e) {
    assert.equal(e.errors.length, 2);
  }
});

test('scheduleFor gives arrival at each waypoint in UTC and Nepal time', () => {
  const s = scheduleFor(createPlan(base()), { utcOffsetMinutes: NEPAL_UTC_OFFSET_MIN });
  assert.deepEqual(s.map((r) => r.waypointId), ['bc', 'c1', 'c2', 'top']);
  assert.deepEqual(s.map((r) => r.arrival), [
    '2027-05-20T00:00:00.000Z', '2027-05-20T04:00:00.000Z', '2027-05-20T08:00:00.000Z', '2027-05-20T16:00:00.000Z',
  ]);
  assert.equal(s[0].arrivalLocal, '2027-05-20T05:45:00+05:45');
  assert.equal(s[3].arrivalLocal, '2027-05-20T21:45:00+05:45');
  assert.equal(s[3].cumulativeHours, 16);
});

test('formatLocal handles negative offsets and date rollover', () => {
  assert.equal(formatLocal('2027-05-20T20:00:00Z', 345), '2027-05-21T01:45:00+05:45');
  assert.equal(formatLocal('2027-05-20T02:00:00Z', -210), '2027-05-19T22:30:00-03:30');
  assert.equal(toIso('2027-05-20T05:45:00+05:45'), '2027-05-20T00:00:00.000Z');
});

test('projectArrival: on plan pace, positive margin before turnaround', () => {
  const plan = createPlan(base());
  const p = projectArrival(plan, { from: 'c2', to: 'top', fraction: 0.5, observedPace: { ratio: 1, ratioSd: 0.1 } }, '2027-05-20T12:00:00Z');
  assert.equal(p.plannedHoursRemaining, 4);
  assert.equal(p.expected, '2027-05-20T16:00:00.000Z');
  assert.equal(p.earliest, '2027-05-20T15:12:00.000Z'); // 4 h x 0.8
  assert.equal(p.latest, '2027-05-20T16:48:00.000Z'); // 4 h x 1.2
  assert.equal(p.projectedAfterTurnaround, false);
  assert.equal(p.marginMinutes, 120);
  assert.ok(p.marginMinutes > 0);
  assert.deepEqual(p.marginMinutesRange, { min: 72, max: 168 });
  assert.equal(p.uncertainty.paceSdSource, 'observed');
});

test('projectArrival: slow pace gives negative margin after turnaround', () => {
  const plan = createPlan(base());
  const p = projectArrival(plan, { atWaypointId: 'c2', observedPace: { ratio: 1.5, ratioSd: 0 } }, '2027-05-20T08:00:00Z');
  assert.equal(p.expected, '2027-05-20T20:00:00.000Z');
  assert.equal(p.projectedAfterTurnaround, true);
  assert.equal(p.marginMinutes, -120);
  assert.ok(p.marginMinutes < 0);
});

test('projectArrival: band can straddle the turnaround time', () => {
  const plan = createPlan(base());
  const p = projectArrival(plan, { atWaypointId: 'c2', observedPace: { ratio: 1.2, ratioSd: 0.1 } }, '2027-05-20T08:00:00Z');
  assert.equal(p.projectedAfterTurnaround, false); // expected 17:36
  assert.equal(p.earliestAfterTurnaround, false);
  assert.equal(p.latestAfterTurnaround, true); // latest 19:12
  assert.ok(p.marginMinutesRange.min < 0 && p.marginMinutesRange.max > 0);
});

test('projectArrival: pace from samples, fallback band flagged, order holds', () => {
  const plan = createPlan(base());
  const two = projectArrival(plan, {
    atWaypointId: 'c2',
    observedPace: { samples: [{ plannedHours: 4, actualHours: 5 }, { plannedHours: 4, actualHours: 4.6 }] },
  }, '2027-05-20T09:36:00Z');
  assert.ok(Math.abs(two.uncertainty.paceRatio - 1.2) < 1e-12);
  assert.equal(two.uncertainty.paceSdSource, 'observed-floored'); // n = 2: the fallback sd is a floor
  assert.ok(Math.abs(two.uncertainty.paceRatioSd - 0.3) < 1e-12);
  assert.ok(two.earliest < two.expected && two.expected < two.latest);

  const none = projectArrival(plan, { atWaypointId: 'bc' }, '2027-05-20T00:00:00Z', { utcOffsetMinutes: 345 });
  assert.equal(none.uncertainty.paceSdSource, 'fallback');
  assert.equal(none.uncertainty.assumptions.length, 2);
  assert.equal(none.uncertainty.verified, false);
  assert.equal(none.expected, '2027-05-20T16:00:00.000Z');
  assert.equal(none.local.expected, '2027-05-20T21:45:00+05:45');
  assert.ok(none.earliest < none.expected && none.expected < none.latest);
});

test('projectArrival: already at the target, and output carries no advice text', () => {
  const plan = createPlan(base());
  const p = projectArrival(plan, { atWaypointId: 'top' }, '2027-05-20T15:00:00Z');
  assert.equal(p.plannedHoursRemaining, 0);
  assert.equal(p.expected, '2027-05-20T15:00:00.000Z');
  assert.equal(p.earliest, p.latest);
  assert.equal(p.marginMinutes, 180);
  assert.doesNotMatch(JSON.stringify(p), /should|recommend|advis|no-go|turn back|abort|\bgo\b/i);
  assert.throws(() => projectArrival(plan, { atWaypointId: 'zzz' }, '2027-05-20T15:00:00Z'), /not a waypoint/);
});

test('plannedRemainingHours: position inside a multi-waypoint leg, descent sources', () => {
  const plan = createPlan({ ...base(), legs: [{ from: 'bc', to: 'c2', plannedHours: 8 }, { from: 'c2', to: 'top', plannedHours: 8 }] });
  const r = plannedRemainingHours(plan, { from: 'c1', to: 'c2', fraction: 0.5 });
  assert.equal(r.climbHours, 10); // quarter of leg 1 left (2 h) + 8 h
  assert.deepEqual(r.descentHours, { min: 4, max: 8 });
  assert.equal(r.descentSource, 'route.sections.hoursDown');

  const own = createPlan({ ...base(), legs: base().legs.map((l) => ({ ...l, plannedHoursDown: l.plannedHours / 2 })) });
  assert.deepEqual(plannedRemainingHours(own, { atWaypointId: 'bc' }).descentHours, { min: 8, max: 8 });

  const gap = { ...route, sections: route.sections.map((s) => (s.id === 's2' ? { ...s, hoursDown: null } : s)) };
  assert.equal(plannedRemainingHours(createPlan({ ...base(), route: gap }), { atWaypointId: 'bc' }).descentHours, null);
});

test('oxygenRemaining: litres and hours at each flow', () => {
  const log = [
    { time: '2027-05-20T00:00:00Z', flowLpm: 2 },
    { time: '2027-05-20T05:00:00Z', flowLpm: 0.5 },
  ];
  const o = oxygenRemaining(member, log, '2027-05-20T09:00:00Z');
  assert.equal(o.litresStart, 2400);
  assert.equal(o.litresUsed, 720); // 5 h x 120 L/h + 4 h x 30 L/h
  assert.equal(o.litresRemaining, 1680);
  assert.equal(o.hoursRemaining.atClimbFlow, 14);
  assert.equal(o.hoursRemaining.atSleepFlow, 56);
  assert.equal(o.currentFlowLpm, 0.5);
  assert.equal(o.depletedAt, null);
  assert.equal(o.uncertainty.verified, false);
  assert.equal(o.uncertainty.isUpperBound, true);
  assert.equal(o.planned, null);
});

test('oxygenRemaining: planned legs versus supply as numbers', () => {
  const log = [{ time: '2027-05-20T00:00:00Z', flowLpm: 2 }];
  const ok = oxygenRemaining(member, log, '2027-05-20T04:00:00Z', { climbHours: 8, descentHours: { min: 4, max: 6 } });
  assert.equal(ok.litresRemaining, 1920);
  assert.deepEqual(ok.planned.litresRequired, { min: 1440, max: 1680 });
  assert.deepEqual(ok.planned.litresMargin, { min: 240, max: 480 });
  assert.deepEqual(ok.planned.exceedsSupply, { atMin: false, atMax: false });

  const tight = oxygenRemaining(member, log, '2027-05-20T04:00:00Z', { climbHours: 10, descentHours: { min: 5, max: 8 }, sleepHours: 2 });
  assert.deepEqual(tight.planned.litresRequired, { min: 1860, max: 2220 });
  assert.deepEqual(tight.planned.exceedsSupply, { atMin: false, atMax: true });
  assert.equal(tight.planned.litresMargin.min, -300);

  const unknownDescent = oxygenRemaining(member, log, '2027-05-20T04:00:00Z', { climbHours: 8, descentHours: null });
  assert.equal(unknownDescent.planned.descentIncluded, false);
  assert.equal(unknownDescent.planned.climbIncluded, true);
  assert.equal(unknownDescent.planned.hours.descent, null);

  // a null climb is "not known" too, never silently zero hours
  const unknownClimb = oxygenRemaining(member, log, '2027-05-20T04:00:00Z', { climbHours: null, descentHours: 3 });
  assert.equal(unknownClimb.planned.climbIncluded, false);
  assert.equal(unknownClimb.planned.hours.climb, null);
  assert.deepEqual(unknownClimb.planned.litresRequired, { min: 360, max: 360 });
});

test('oxygenRemaining: depletion, bottle added, future events, no-oxygen member', () => {
  const one = { id: 'x', oxygen: { bottles: [{ litres: 600 }], flowLpmClimb: 4, flowLpmSleep: 0 } };
  const log = [{ time: '2027-05-20T00:00:00Z', flowLpm: 4 }, { time: '2027-05-20T08:00:00Z', flowLpm: 2 }];
  const d = oxygenRemaining(one, log, '2027-05-20T06:00:00Z');
  assert.equal(d.litresRemaining, 0);
  assert.equal(d.litresUsed, 600);
  assert.equal(d.depletedAt, '2027-05-20T02:30:00.000Z');
  assert.equal(d.hoursRemaining.atClimbFlow, 0);
  assert.equal(d.hoursRemaining.atSleepFlow, null); // flow 0: no finite endurance figure
  assert.equal(d.ignoredFutureEvents, 1);

  const swap = oxygenRemaining(one, [log[0], { time: '2027-05-20T03:00:00Z', litresDelta: 1200 }], '2027-05-20T04:00:00Z');
  assert.equal(swap.litresRemaining, 960);
  assert.equal(swap.depletedAt, null);

  const none = oxygenRemaining({ id: 'm2', oxygen: null }, [], '2027-05-20T04:00:00Z');
  assert.equal(none.usesOxygen, false);
  assert.throws(() => oxygenRemaining(one, [log[1], log[0]], '2027-05-20T09:00:00Z'), /chronological/);
});

test('decision log: immutable append, ISO timestamps, JSON export', () => {
  const l0 = createLog();
  const l1 = appendLog(l0, { time: '2027-05-20T05:45:00+05:45', author: 'leader', text: 'Left base camp.' });
  const l2 = appendLog(l1, { time: '2027-05-20T04:10:00Z', author: 'leader', text: 'Team at C1.' });
  assert.equal(l0.length, 0);
  assert.equal(l1.length, 1);
  assert.equal(l2.length, 2);
  assert.notEqual(l1, l2);
  assert.ok(Object.isFrozen(l2) && Object.isFrozen(l2[0]));
  assert.equal(l2[0], l1[0]);
  assert.equal(l1[0].time, '2027-05-20T00:00:00.000Z');
  assert.deepEqual(l2.map((e) => e.seq), [1, 2]);
  assert.throws(() => { l2.push({}); }, TypeError);
  assert.throws(() => appendLog(l2, { time: 'yesterday', author: 'a', text: 'b' }), /invalid time/);
  assert.throws(() => appendLog(l2, { time: '2027-05-20T04:10:00Z', author: '', text: 'b' }), /author/);
  assert.throws(() => appendLog(l2, { time: '2027-05-20T04:10:00Z', author: 'a', text: ' ' }), /text/);

  const out = JSON.parse(exportLog(l2, { utcOffsetMinutes: 345 }));
  assert.equal(out.entryCount, 2);
  assert.equal(out.entries[1].text, 'Team at C1.');
  assert.equal(out.entries[0].timeLocal, '2027-05-20T05:45:00+05:45');
  assert.equal(JSON.parse(exportLog(l2)).entries[0].timeLocal, undefined);
});

test('FLAGS state what is unverified', () => {
  assert.ok(FLAGS.length >= 4 && FLAGS.every((f) => typeof f === 'string'));
});

const realPath = fileURLToPath(new URL('../data/routes/everest-south-col.json', import.meta.url));
test('plan over the real everest-south-col route file', { skip: !existsSync(realPath) && 'route file not present' }, () => {
  const real = JSON.parse(readFileSync(realPath, 'utf8'));
  const w = real.waypoints;
  const legs = w.slice(1).map((x, i) => ({ from: w[i].id, to: x.id, plannedHours: 3 }));
  const plan = createPlan({ route: real, startTime: '2027-05-20T00:00:00Z', legs, turnaroundTime: '2027-06-01T00:00:00Z', team: [member] });
  const s = scheduleFor(plan, { utcOffsetMinutes: NEPAL_UTC_OFFSET_MIN });
  assert.equal(s.length, w.length);
  assert.equal(s.at(-1).cumulativeHours, 3 * legs.length);
  const p = projectArrival(plan, { atWaypointId: w[0].id }, '2027-05-20T00:00:00Z');
  assert.equal(p.plannedHoursRemaining, 3 * legs.length);
  assert.equal(p.projectedAfterTurnaround, false);
});

test('toMs rejects impossible calendar dates and non-millisecond numbers', () => {
  for (const bad of ['2027-02-30T00:00:00Z', '2027-02-31T10:00Z', '2027-04-31T00:00:00+05:45', '2027-13-01T00:00:00Z', '2027-05-20T24:00:00Z', '2027-05-20T10:60:00Z']) {
    assert.throws(() => toIso(bad), /invalid time/, bad);
    assert.throws(() => createPlan({ ...base(), turnaroundTime: bad }), /turnaroundTime/, bad);
  }
  assert.throws(() => toIso(1810000000), /invalid time/); // epoch seconds would read as 1970
  assert.throws(() => toIso(1.81e15), /invalid time/); // epoch microseconds
  assert.equal(toIso(1810000000000), '2027-05-11T01:46:40.000Z');
  assert.equal(toIso('2028-02-29T00:00:00Z'), '2028-02-29T00:00:00.000Z'); // real leap day
  assert.equal(toIso(new Date('2027-05-20T00:00:00Z')), '2027-05-20T00:00:00.000Z');
});

test('projectArrival: before startTime the projection runs from startTime and matches the schedule', () => {
  const plan = createPlan(base());
  const sched = scheduleFor(plan);
  const early = projectArrival(plan, { atWaypointId: 'bc', observedPace: { ratio: 1, ratioSd: 0.1 } }, '2027-05-19T21:00:00Z');
  assert.equal(early.notStarted, true);
  assert.equal(early.projectedFrom, plan.startTime);
  assert.equal(early.expected, sched.at(-1).arrival);
  assert.equal(early.marginMinutes, 120); // not 300
  assert.equal(early.asOf, '2027-05-19T21:00:00.000Z');
  // once under way, or already above the start, now is the base
  const onTime = projectArrival(plan, { atWaypointId: 'bc' }, '2027-05-20T01:00:00Z');
  assert.equal(onTime.notStarted, false);
  assert.equal(onTime.expected, '2027-05-20T17:00:00.000Z');
  const ahead = projectArrival(plan, { atWaypointId: 'c1' }, '2027-05-19T23:00:00Z');
  assert.equal(ahead.notStarted, false);
  assert.equal(ahead.projectedFrom, '2027-05-19T23:00:00.000Z');
});

test('projectArrival: a descending member gets no ascent projection, only remaining descent hours', () => {
  const plan = createPlan(base());
  const now = '2027-05-20T17:00:00Z';
  const cases = [
    { from: 'top', to: 'c2', fraction: 0.5 }, // from above to
    { from: 'c2', to: 'top', fraction: 0.5, state: 'descending' }, // tracking.progressFor shape
    { from: 'c2', to: 'top', fraction: 0.5, direction: 'down' },
    { from: 'c2', to: 'top', fraction: 0.5, reachedTarget: true },
  ];
  for (const mp of cases) {
    const p = projectArrival(plan, mp, now, { utcOffsetMinutes: 345 });
    assert.equal(p.ascentProjection, false, JSON.stringify(mp));
    assert.match(p.noProjectionReason, /no ascent projection/);
    for (const k of ['expected', 'earliest', 'latest', 'marginMinutes', 'marginMinutesRange', 'projectedAfterTurnaround', 'plannedHoursRemaining']) {
      assert.equal(p[k], null, k);
    }
    // half of s3 (2-4 h) plus s2 and s1 (1-2 h each)
    assert.deepEqual(p.descent.plannedHoursRemaining, { min: 3, max: 6 });
    assert.equal(p.descent.source, 'route.sections.hoursDown');
    assert.equal(p.local.expected, null);
    assert.doesNotMatch(JSON.stringify(p), /should|recommend|advis|no-go|turn back|abort/i);
  }
  const r = plannedRemainingHours(plan, cases[0]);
  assert.equal(r.direction, 'descending');
  assert.equal(r.climbHours, null);
  assert.deepEqual(r.descentHours, { min: 4, max: 8 });
  const up = plannedRemainingHours(plan, { from: 'c2', to: 'top', fraction: 0.5, state: 'ascending' });
  assert.equal(up.direction, 'ascending');
  assert.equal(up.climbHours, 4);
  assert.equal(projectArrival(plan, { atWaypointId: 'c2', state: 'stationary' }, now).ascentProjection, true);

  const gap = { ...route, sections: route.sections.map((s) => (s.id === 's2' ? { ...s, hoursDown: null } : s)) };
  const noDescent = projectArrival(createPlan({ ...base(), route: gap }), cases[0], now);
  assert.equal(noDescent.descent.plannedHoursRemaining, null);
});

test('projectArrival: the band never collapses on few or zero-variance samples', () => {
  const plan = createPlan(base());
  const now = '2027-05-20T08:00:00Z';
  const same = projectArrival(plan, { atWaypointId: 'c2', observedPace: { samples: [{ plannedHours: 4, actualHours: 6 }, { plannedHours: 4, actualHours: 6 }] } }, now);
  assert.equal(same.uncertainty.paceRatio, 1.5);
  assert.equal(same.uncertainty.paceSdSource, 'observed-floored');
  assert.ok(same.uncertainty.paceRatioSd > 0);
  assert.ok(same.earliest < same.expected && same.expected < same.latest);
  assert.ok(same.marginMinutesRange.min < same.marginMinutesRange.max);
  assert.ok(same.uncertainty.assumptions.some((a) => /floor/.test(a)));

  const zero = projectArrival(plan, { atWaypointId: 'c2', observedPace: { ratio: 1.5, ratioSd: 0 } }, now);
  assert.equal(zero.uncertainty.paceSdSource, 'observed-floored');
  assert.ok(zero.earliest < zero.latest);
  const few = projectArrival(plan, { atWaypointId: 'c2', observedPace: { ratio: 1, ratioSd: 0.01, sampleCount: 2 } }, now);
  assert.equal(few.uncertainty.paceRatioSd, 0.25);
  const many = projectArrival(plan, { atWaypointId: 'c2', observedPace: { ratio: 1, ratioSd: 0.01, sampleCount: 12 } }, now);
  assert.equal(many.uncertainty.paceRatioSd, 0.01);
  assert.equal(many.uncertainty.paceSdSource, 'observed');

  // six samples: the observed sd stands even though it is small
  const six = projectArrival(plan, { atWaypointId: 'c2', observedPace: { samples: [1, 1.02, 0.98, 1, 1.01, 0.99].map((r) => ({ plannedHours: 2, actualHours: 2 * r })) } }, now);
  assert.equal(six.uncertainty.paceSdSource, 'observed');

  const unusable = projectArrival(plan, { atWaypointId: 'c2', observedPace: { samples: [{ plannedHours: 0, actualHours: 3 }] } }, now);
  assert.equal(unusable.uncertainty.paceRatio, 1);
  assert.equal(unusable.uncertainty.paceSampleCount, 0);
  assert.ok(unusable.uncertainty.assumptions.some((a) => /no usable pace samples/.test(a)));
  assert.equal(unusable.uncertainty.paceSdSource, 'fallback');
});

test('oxygenRemaining: a removal that empties the supply sets depletedAt and reports the excess', () => {
  const log = [{ time: '2027-05-19T17:15:00Z', flowLpm: 2 }, { time: '2027-05-19T18:15:00Z', litresDelta: -5000 }];
  const o = oxygenRemaining(member, log, '2027-05-20T03:15:00Z');
  assert.equal(o.litresRemaining, 0);
  assert.equal(o.litresUsed, 120);
  assert.equal(o.depletedAt, '2027-05-19T18:15:00.000Z');
  assert.equal(o.litresRemovedBeyondSupply, 2720); // 5000 asked, 2280 were left
  const exact = oxygenRemaining(member, [{ time: '2027-05-19T18:15:00Z', litresDelta: -2400 }], '2027-05-20T03:15:00Z');
  assert.equal(exact.depletedAt, '2027-05-19T18:15:00.000Z');
  assert.equal(exact.litresRemovedBeyondSupply, 0);
  // a later bottle clears depletedAt; burning it down sets a new one
  const refilled = oxygenRemaining(member, [...log, { time: '2027-05-19T19:15:00Z', litresDelta: 240 }], '2027-05-19T20:15:00Z');
  assert.equal(refilled.litresRemaining, 120);
  assert.equal(refilled.depletedAt, null);
  assert.equal(oxygenRemaining(member, [...log, { time: '2027-05-19T19:15:00Z', litresDelta: 240 }], '2027-05-20T03:15:00Z').depletedAt, '2027-05-19T21:15:00.000Z');
  assert.equal(oxygenRemaining(member, [log[0]], '2027-05-19T18:15:00Z').litresRemovedBeyondSupply, 0);
});

// ---------- progressFor output, derived pace, oxygen ranges, log fields ----------

const trackFix = (min, yKm, elevM) => ({
  time: new Date(Date.UTC(2027, 4, 20, 0, min)).toISOString(), lat: 28 + yKm / 110.95, lon: 87, elevM,
});

test('projectArrival and plannedRemainingHours accept a tracking.progressFor result as it is', async () => {
  const { progressFor } = await import('../core/tracking.js');
  const plan = createPlan(base());
  const now = '2027-05-20T12:10:00Z';
  // 12 h after the start, halfway between c2 and top: exactly on plan pace
  const prog = progressFor([trackFix(700, -1.1, 7450), trackFix(710, -1.05, 7475), trackFix(720, -1, 7500)], route, { now });
  assert.equal(prog.from, undefined); // the position really is nested
  assert.deepEqual([prog.section.from, prog.section.to], ['c2', 'top']);
  const flat = { from: 'c2', to: 'top', fraction: prog.section.fraction };

  const nested = plannedRemainingHours(plan, prog);
  assert.deepEqual(nested, plannedRemainingHours(plan, flat));
  assert.ok(Math.abs(nested.climbHours - 4) < 1e-6);

  const p = projectArrival(plan, prog, now);
  assert.equal(p.ascentProjection, true);
  assert.ok(Math.abs(p.plannedHoursRemaining - 4) < 1e-6);
  // same numbers as the flat form given the same fix time
  const q = projectArrival(plan, { ...flat, lastFixTime: prog.lastFixTime }, now);
  assert.equal(p.expected, q.expected);
  assert.deepEqual(p.marginMinutesRange, q.marginMinutesRange);

  // a fix on a waypoint, a descending state and a fix-less result all behave
  const atC2 = progressFor([trackFix(470, -2.02, 6990), trackFix(480, -2, 7000)], route, { now: '2027-05-20T08:05:00Z' });
  assert.equal(atC2.atWaypointId, 'c2');
  assert.equal(plannedRemainingHours(plan, atC2).climbHours, 8);
  const down = progressFor([trackFix(700, -1, 7500), trackFix(720, -1.4, 7300)], route, { now });
  assert.equal(down.state, 'descending');
  assert.equal(projectArrival(plan, down, now).ascentProjection, false);
  assert.throws(() => projectArrival(plan, progressFor([], route, { now }), now), /no position/);
  assert.throws(() => plannedRemainingHours(plan, { section: { from: 'c2', to: 'zzz', fraction: 0.5 } }), /section\.to "zzz"/);
});

test('projectArrival: pace is derived from progress when none is supplied, and the output says so', () => {
  const plan = createPlan(base());
  // halfway up the last leg = 12 planned hours covered; 15 h elapsed => ratio 1.25
  const slow = projectArrival(plan, { from: 'c2', to: 'top', fraction: 0.5 }, '2027-05-20T15:00:00Z');
  assert.equal(slow.uncertainty.paceSource, 'derived-from-progress');
  assert.equal(slow.uncertainty.observedPaceUsed, true);
  assert.ok(Math.abs(slow.uncertainty.paceRatio - 1.25) < 1e-12);
  assert.equal(slow.uncertainty.paceSampleCount, 1);
  assert.equal(slow.uncertainty.paceSdSource, 'fallback');
  assert.deepEqual(slow.uncertainty.paceDerivation, {
    plannedHoursCovered: 12, elapsedHours: 15, measuredFrom: '2027-05-20T00:00:00.000Z', measuredFromSource: 'plan.startTime',
    measuredTo: '2027-05-20T15:00:00.000Z', measuredToSource: 'now',
  });
  assert.match(slow.uncertainty.assumptions[0], /pace derived from progress: 12 planned hours covered in 15 h/);
  assert.ok(!slow.uncertainty.assumptions.some((a) => /no observed pace supplied/.test(a)));
  assert.equal(slow.expected, '2027-05-20T20:00:00.000Z'); // 4 planned hours x 1.25 after 15:00
  assert.equal(slow.projectedAfterTurnaround, true);

  // the pace is measured to the fix, not to now, when the progress carries its fix time
  const fromFix = projectArrival(plan, { from: 'c2', to: 'top', fraction: 0.5, lastFixTime: '2027-05-20T12:00:00Z' }, '2027-05-20T12:20:00Z');
  assert.equal(fromFix.uncertainty.paceRatio, 1);
  assert.equal(fromFix.uncertainty.paceDerivation.measuredToSource, 'memberProgress.lastFixTime');

  // a supplied pace always wins
  const given = projectArrival(plan, { from: 'c2', to: 'top', fraction: 0.5, observedPace: { ratio: 1, ratioSd: 0.1 } }, '2027-05-20T15:00:00Z');
  assert.equal(given.uncertainty.paceSource, 'supplied');
  assert.equal(given.uncertainty.paceDerivation, null);
  assert.equal(given.uncertainty.paceRatio, 1);

  // nothing to derive from: stated once, in plain words
  const cases = [
    [{ atWaypointId: 'bc' }, '2027-05-20T01:00:00Z', {}, /less than 0\.5 planned hours/],
    [{ atWaypointId: 'c1' }, '2027-05-19T23:00:00Z', {}, /not later than plan\.startTime/],
    [{ from: 'c2', to: 'top', fraction: 0.5 }, '2027-05-20T15:00:00Z', { derivePace: false }, /turned off/],
  ];
  for (const [mp, now, opts, re] of cases) {
    const u = projectArrival(plan, mp, now, opts).uncertainty;
    assert.equal(u.paceSource, 'none');
    assert.equal(u.observedPaceUsed, false);
    assert.equal(u.paceRatio, 1);
    assert.equal(u.paceDerivation, null);
    assert.match(u.assumptions[0], re);
    assert.match(u.assumptions[0], /planned pace \(ratio 1\) used/);
    assert.equal(u.assumptions.filter((a) => /no observed pace supplied/.test(a)).length, 1);
  }
  // unusable supplied samples are not reported as an observation
  const unusable = projectArrival(plan, { atWaypointId: 'c2', observedPace: { samples: [{ plannedHours: 0, actualHours: 3 }] } }, '2027-05-20T10:00:00Z');
  assert.equal(unusable.uncertainty.paceSource, 'none');
  assert.ok(FLAGS.some((f) => /derives one sample from progress/.test(f)));
});

test('projectArrival: a derived pace is refused when the time is short or the ratio implausible, and never excludes the plan', () => {
  const plan = createPlan(base());
  const pos = { from: 'bc', to: 'c1', fraction: 0.25 }; // 1 planned hour covered, 15 remaining
  const planned = projectArrival(plan, pos, '2027-05-20T00:10:00Z', { derivePace: false });

  // Left 45 minutes early and exactly on pace: ten minutes after the planned start the old
  // derivation gave a ratio of 0.17 and a summit time about seven hours early.
  const early = projectArrival(plan, pos, '2027-05-20T00:10:00Z');
  assert.equal(early.uncertainty.paceSource, 'none');
  assert.equal(early.uncertainty.paceRatio, 1);
  assert.match(early.uncertainty.assumptions[0], /only 0\.17 h have passed since plan\.startTime \(under 0\.5 h\)/);
  assert.deepEqual([early.earliest, early.expected, early.latest], [planned.earliest, planned.expected, planned.latest]);

  // Long enough to measure, but far too fast to be a pace: 6 planned hours in 2 h.
  const fast = projectArrival(plan, { from: 'c1', to: 'c2', fraction: 0.5 }, '2027-05-20T02:00:00Z');
  assert.equal(fast.uncertainty.paceSource, 'none');
  assert.equal(fast.uncertainty.paceRatio, 1);
  assert.ok(Math.abs(fast.uncertainty.paceRejected.ratio - 1 / 3) < 1e-12);
  assert.match(fast.uncertainty.assumptions[0], /0\.33 x planned time, outside 0\.5 to 3; more likely the team left before that time/);
  assert.equal(fast.expected, '2027-05-20T12:00:00.000Z'); // 10 planned hours at planned pace

  // Far too slow: planned pace is still the expected value, but the late end is taken out to 3 x.
  const slow = projectArrival(plan, pos, '2027-05-20T05:00:00Z');
  assert.equal(slow.uncertainty.paceSource, 'none');
  assert.equal(slow.uncertainty.paceRejected.ratio, 5);
  assert.equal(slow.uncertainty.paceBandRatio.high, 3);
  assert.equal(slow.latest, '2027-05-22T02:00:00.000Z'); // 05:00 + 15 h x 3
  assert.match(slow.uncertainty.assumptions[0], /late end of the range is taken out to 3 x planned time/);

  // Every accepted derived ratio keeps the planned-pace arrival inside its range.
  for (const [hours, fraction] of [[2.4, 1], [3, 1], [6, 1], [9, 0.75], [5, 0.5]]) {
    const now = Date.UTC(2027, 4, 20) + hours * 3600000;
    const mp = fraction === 1 ? { atWaypointId: 'c1' } : { from: 'bc', to: 'c1', fraction };
    const d = projectArrival(plan, mp, now);
    const base1 = projectArrival(plan, mp, now, { derivePace: false });
    assert.equal(d.uncertainty.paceSource, 'derived-from-progress', `${hours} h`);
    assert.ok(d.uncertainty.paceRatio >= 0.5 && d.uncertainty.paceRatio <= 3);
    assert.ok(Date.parse(d.earliest) <= Date.parse(base1.expected) && Date.parse(base1.expected) <= Date.parse(d.latest), `${hours} h`);
    assert.ok(Date.parse(d.earliest) <= Date.parse(d.expected) && Date.parse(d.expected) <= Date.parse(d.latest));
  }
  assert.ok(FLAGS.some((f) => /plausiblePaceRatio/.test(f)));
});

test('projectArrival: with a paceBaseline fix the pace is measured from that fix, not from plan.startTime', () => {
  const plan = createPlan(base());
  // Left c1 at 03:15 (45 min early), on pace: halfway to c2 two hours later.
  const mp = { from: 'c1', to: 'c2', fraction: 0.5, lastFixTime: '2027-05-20T05:15:00Z', paceBaseline: { time: '2027-05-20T03:15:00Z', atWaypointId: 'c1' } };
  const p = projectArrival(plan, mp, '2027-05-20T05:20:00Z');
  assert.equal(p.uncertainty.paceSource, 'derived-from-progress');
  assert.equal(p.uncertainty.paceRatio, 1);
  assert.deepEqual(p.uncertainty.paceDerivation, {
    plannedHoursCovered: 2, elapsedHours: 2, measuredFrom: '2027-05-20T03:15:00.000Z', measuredFromSource: 'memberProgress.paceBaseline',
    measuredTo: '2027-05-20T05:15:00.000Z', measuredToSource: 'memberProgress.lastFixTime',
  });
  assert.match(p.uncertainty.assumptions[0], /since the baseline fix at 2027-05-20T03:15:00\.000Z; counts stops as pace/);
  assert.doesNotMatch(p.uncertainty.assumptions[0], /assumes departure/);
  // A baseline between waypoints, in the nested form tracking.progressFor returns.
  const mid = projectArrival(plan, { ...mp, paceBaseline: { time: '2027-05-20T04:15:00Z', section: { from: 'c1', to: 'c2', fraction: 0.25 } } }, '2027-05-20T05:20:00Z');
  assert.equal(mid.uncertainty.paceRatio, 1);
  assert.equal(mid.uncertainty.paceDerivation.plannedHoursCovered, 1);
  // The baseline is the present fix: nothing to measure.
  const same = projectArrival(plan, { ...mp, paceBaseline: { time: mp.lastFixTime, section: { from: 'c1', to: 'c2', fraction: 0.5 } } }, '2027-05-20T05:20:00Z');
  assert.equal(same.uncertainty.paceSource, 'none');
  // An unreadable baseline falls back to the plan start and says so.
  const bad = projectArrival(plan, { ...mp, paceBaseline: { time: 'yesterday', atWaypointId: 'c1' } }, '2027-05-20T05:20:00Z');
  assert.equal(bad.uncertainty.paceDerivation.measuredFromSource, 'plan.startTime');
  assert.ok(bad.uncertainty.assumptions.some((a) => /paceBaseline could not be read/.test(a)));
});

test('oxygenRemaining: low/high ranges sit beside the single figures', async () => {
  const { OXYGEN_RESERVE_FRACTION } = await import('../core/plan.js');
  const { CONSTANTS } = await import('../core/physiology.js');
  assert.equal(OXYGEN_RESERVE_FRACTION.low, CONSTANTS.BOTTLE_RESERVE_FRACTION.low);
  assert.equal(OXYGEN_RESERVE_FRACTION.high, CONSTANTS.BOTTLE_RESERVE_FRACTION.high);
  assert.equal(OXYGEN_RESERVE_FRACTION.verified, false);

  const log = [{ time: '2027-05-20T00:00:00Z', flowLpm: 2 }, { time: '2027-05-20T05:00:00Z', flowLpm: 0.5 }];
  const o = oxygenRemaining(member, log, '2027-05-20T09:00:00Z');
  assert.equal(o.litresRemaining, 1680); // existing single figures unchanged
  assert.equal(o.hoursRemaining.atClimbFlow, 14);
  // 2400 L supplied: 10 % = 240 L, 5 % = 120 L taken off the remainder
  assert.deepEqual(o.litresRemainingRange, { low: 1440, high: 1560, ideal: 1680 });
  assert.deepEqual(o.hoursRemainingRange.atClimbFlow, { low: 12, high: 13, ideal: 14 });
  assert.deepEqual(o.hoursRemainingRange.atSleepFlow, { low: 48, high: 52, ideal: 56 });
  assert.equal(o.litresSupplied, 2400);
  assert.equal(o.uncertainty.lowIsGuaranteedFloor, false);
  assert.match(o.uncertainty.rangeBasis, /not a guaranteed floor/);
  assert.ok(o.litresRemainingRange.low <= o.litresRemainingRange.high && o.litresRemainingRange.high <= o.litresRemaining);

  // near the end of the supply the low end reaches zero before the ideal figure does
  const late = oxygenRemaining(member, [{ time: '2027-05-20T00:00:00Z', flowLpm: 2 }], '2027-05-20T18:30:00Z');
  assert.equal(late.litresRemaining, 180);
  assert.deepEqual(late.litresRemainingRange, { low: 0, high: 60, ideal: 180 });
  assert.equal(late.hoursRemainingRange.atClimbFlow.low, 0);

  // an added bottle adds to the supplied capacity
  const one = { id: 'x', oxygen: { bottles: [{ litres: 600 }], flowLpmClimb: 4, flowLpmSleep: 0 } };
  const swap = oxygenRemaining(one, [{ time: '2027-05-20T00:00:00Z', flowLpm: 4 }, { time: '2027-05-20T01:00:00Z', litresDelta: 1200 }], '2027-05-20T02:00:00Z');
  assert.equal(swap.litresSupplied, 1800);
  assert.deepEqual(swap.litresRemainingRange, { low: 1320 - 180, high: 1320 - 90, ideal: 1320 });
  assert.equal(swap.hoursRemainingRange.atSleepFlow, null);

  // planned comparison against the range
  const pl = oxygenRemaining(member, [{ time: '2027-05-20T00:00:00Z', flowLpm: 2 }], '2027-05-20T04:00:00Z', { climbHours: 8, descentHours: { min: 4, max: 6 } });
  assert.deepEqual(pl.planned.litresMargin, { min: 240, max: 480 }); // unchanged
  assert.deepEqual(pl.planned.litresMarginRange, { low: 1680 - 1680, high: 1800 - 1440 });
  assert.deepEqual(pl.planned.exceedsSupplyRange, { atLow: false, atHigh: false });
  const tight = oxygenRemaining(member, [{ time: '2027-05-20T00:00:00Z', flowLpm: 2 }], '2027-05-20T04:00:00Z', { climbHours: 9.5, descentHours: 5 });
  assert.deepEqual(tight.planned.exceedsSupply, { atMin: false, atMax: false });
  assert.deepEqual(tight.planned.exceedsSupplyRange, { atLow: true, atHigh: false });

  // the allowance can be changed by the caller, and a no-oxygen member still has the fields
  const none = oxygenRemaining(member, log, '2027-05-20T09:00:00Z', null, { reserveFraction: { low: 0, high: 0 } });
  assert.deepEqual(none.litresRemainingRange, { low: 1680, high: 1680, ideal: 1680 });
  assert.throws(() => oxygenRemaining(member, log, '2027-05-20T09:00:00Z', null, { reserveFraction: { low: 0.2, high: 0.1 } }), /reserveFraction/);
  const noO2 = oxygenRemaining({ id: 'm2', oxygen: null }, [], '2027-05-20T09:00:00Z');
  assert.deepEqual(noO2.litresRemainingRange, { low: 0, high: 0, ideal: 0 });
  assert.deepEqual(noO2.hoursRemainingRange, { atClimbFlow: null, atSleepFlow: null });
});

test('decision log: optional clockSource and sample fields', () => {
  const plain = appendLog(createLog(), { time: '2027-05-20T00:00:00Z', author: 'leader', text: 'Left base camp.' });
  assert.deepEqual(Object.keys(plain[0]), ['seq', 'time', 'author', 'text']); // nothing added unless given
  const log = appendLog(plain, { time: '2027-05-20T04:10:00Z', author: 'leader', text: 'Team at C1.', clockSource: ' simulated ', sample: true });
  assert.equal(log[1].clockSource, 'simulated');
  assert.equal(log[1].sample, true);
  assert.ok(Object.isFrozen(log[1]));
  const withFalse = appendLog(log, { time: '2027-05-20T05:00:00Z', author: 'leader', text: 'Radio check.', clockSource: 'device', sample: false });
  assert.equal(withFalse[2].sample, false);

  const out = JSON.parse(exportLog(withFalse, { utcOffsetMinutes: 345 }));
  assert.equal(out.sampleEntryCount, 1);
  assert.equal(out.entries[0].clockSource, undefined);
  assert.deepEqual([out.entries[1].clockSource, out.entries[1].sample, out.entries[2].clockSource], ['simulated', true, 'device']);
  assert.equal(out.entries[1].timeLocal, '2027-05-20T09:55:00+05:45');

  const at = { time: '2027-05-20T04:10:00Z', author: 'a', text: 'b' };
  assert.throws(() => appendLog(log, { ...at, clockSource: 7 }), /clockSource/);
  assert.throws(() => appendLog(log, { ...at, clockSource: '  ' }), /clockSource/);
  assert.throws(() => appendLog(log, { ...at, sample: 'yes' }), /sample/);
});
