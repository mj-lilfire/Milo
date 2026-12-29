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
