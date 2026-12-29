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
  assert.equal(two.uncertainty.paceSdSource, 'observed');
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
  assert.equal(unknownDescent.planned.hours.descent, null);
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
