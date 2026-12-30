// The user's own team, turnaround and log in place of the sample: nothing is filled in for them,
// nothing of the sample is lent to them, and what is missing stays missing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as O from '../app/own-team.js';
import * as L from '../app/views/live-logic.js';
import { buildSampleScenario } from '../app/scenario.js';
import { markersScene } from '../app/embed.js';
import { toMs } from '../core/plan.js';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const route = read('../data/routes/everest-south-col.json'), peak = read('../data/peaks.json').find((p) => p.id === 'everest');
const sample = buildSampleScenario(route, peak), nowMs = toMs(sample.now);
const at = (min) => new Date(nowMs + min * 60000).toISOString();
const person = (more = {}) => O.checkMember({ id: 'own-1', name: 'Anna', role: 'Leader', number: 1, status: 'climbing', ...more }, route);
const own = (more = {}) => O.checkOwn({ ...O.emptyOwn(), members: [person()], ...more }, route);
const view = (scenario, now = sample.now) => L.teamView({ scenario, route, peak, now });
const push = (more = {}) => ({ turnaroundAt: at(300), startAt: at(-400), startPlace: 'c4', target: 'summit', plannedHours: 10, setBy: 'Anna', setAt: at(-60), ...more });
const wp = (id) => route.waypoints.find((w) => w.id === id);
const climb = (from = 'c4', to = 'balcony') => [60, 45, 30, 15, 2].map((m, i) => { const a = wp(from), b = wp(to), f = 0.2 + i * 0.1; return { time: at(-m), lat: a.lat + f * (b.lat - a.lat), lon: a.lon + f * (b.lon - a.lon), elevM: 8100 + i * 20, validGpsFix: true, inEmergency: false, userSupplied: true }; });
const memory = () => { const map = new Map(); return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) }; };

test('with nothing entered the sample is unchanged, and clearing gives it back', () => {
  const same = O.withOwn(sample, O.emptyOwn(), route);
  assert.deepEqual(same.team, sample.team);
  assert.deepEqual(same.log.map((e) => e.text), sample.log.map((e) => e.text));
  const back = O.withOwn(O.withOwn(sample, own(), route), O.emptyOwn(), route);
  assert.deepEqual(back.team, sample.team);
  assert.deepEqual(view(back).map((v) => v.projection?.expected), view(sample).map((v) => v.projection?.expected));
});

test('once a person is the user\u2019s own the sample turnaround is not used for anyone, and none is filled in', () => {
  const s = O.withOwn(sample, own(), route);
  assert.equal(s.own.push, null);
  assert.equal(s.ownPlan, null);
  assert.deepEqual(O.teamMix(s), { entered: 1, sample: 5 });
  for (const v of view(s)) assert.equal(v.projection, null, v.name);
  assert.match(view(s).find((v) => v.id === 'lead').noProjection.text, /sample person is not set against your own/);
  assert.match(O.missingForProjection(null), /^no turnaround time, planned start, start place, target or planned hours entered$/);
  assert.equal(L.sampleParts(s, null).any, true, 'sample people are still shown');
  const all = O.withOwn(sample, own({ removed: sample.team.map((m) => m.id) }), route);
  assert.equal(L.sampleParts(all, null).any, false);
  assert.equal(all.log.length, 0, 'the sample log goes with the sample team');
});

test('an entered person with no tracker has no place, no height, no arrival and no marker', () => {
  const s = O.withOwn(sample, own({ push: push() }), route), v = view(s).find((x) => x.id === 'own-1');
  assert.equal(v.entered, true); assert.equal(v.sample, false);
  assert.equal(v.position, null); assert.equal(v.altitudeM, null); assert.equal(v.projection, null); assert.equal(v.oxygen, null);
  assert.match(v.words, /Climbing, as entered\. No fix/);
  assert.ok(!L.markersFor(view(s)).some((m) => m.id === 'own-1'));
  assert.match(view(O.withOwn(sample, own({ members: [person({ status: 'holding', holdingAt: 'c2' })] }), route)).at(-1).words, /Holding at Camp 2, as entered/);
});

test('with a tracker and the user\u2019s own plan complete there is a projection with a range; one figure less and there is none', () => {
  const with_ = (p, more = {}) => { const s = O.withOwn(sample, own({ push: p }), route); return view({ ...L.withImportedFixes(s, 'own-1', climb()), ...more }).find((v) => v.id === 'own-1'); };
  const v = with_(push());
  assert.equal(v.projection.ascentProjection, true);
  assert.ok(toMs(v.projection.earliest) < toMs(v.projection.latest));
  assert.equal(v.projection.turnaroundTime, at(300));
  const scene = markersScene([v], { now: sample.now });
  assert.equal(scene.markers[0].sample, false);
  assert.deepEqual(Object.keys(scene.markers[0]).sort(), ['altM', 'estimated', 'fixTime', 'id', 'label', 'positionKm', 'sample', 'selected'], 'the host gets what a marker already carried');
  for (const k of ['turnaroundAt', 'startAt', 'startPlace', 'target', 'plannedHours']) {
    const w = with_(push({ [k]: null }));
    assert.equal(w.projection, null, k);
    assert.equal(w.noProjection.code, 'no-plan');
    assert.ok(w.position, 'the place is still shown');
  }
  assert.equal(with_(push()).status, 'climbing');
});

test('oxygen: a missing figure is said and nothing is assumed; a reading and a flow give a range', () => {
  const ox = (o, ms = nowMs) => L.ownOxygen(person({ oxygen: o }), ms);
  assert.equal(ox(null), null);
  assert.equal(ox({}), null, 'an empty form is nothing entered');
  assert.equal(ox({ none: true }).usesOxygen, false);
  assert.match(ox({ bottles: 2, litresEach: 1200, startedAt: at(-60) }).missing, /no flow entered/);
  assert.match(ox({ bottles: 2, litresEach: 1200, flowLpm: 2 }).missing, /no reading or time it was turned on entered/);
  assert.match(ox({ flowLpm: 2, startedAt: at(-60) }).missing, /no reading, or number and size of bottles entered/);
  for (const o of [{ bottles: 2, flowLpm: 2 }, { litresEach: 1200 }]) { const r = ox(o); assert.equal(r.figure, false); assert.equal(r.fractionRange ?? null, null); }
  const a = ox({ bottles: 2, litresEach: 1200, flowLpm: 2, startedAt: at(-100) });
  assert.equal(a.litresRemaining, 2200);
  assert.equal(a.litresRemainingRange.low, 2200 - 240); assert.equal(a.litresRemainingRange.high, 2200 - 120);
  const b = ox({ bottles: 2, litresEach: 1200, flowLpm: 2, startedAt: at(-300), readings: [{ time: at(-50), litres: 1000 }, { time: at(20), litres: 700 }] });
  assert.equal(b.basis, 'reading'); assert.equal(b.litresRemaining, 900); assert.equal(b.laterReadings, 1);
  assert.ok(Math.abs(b.litresRemainingRange.low - (900 - 240)) < 1e-6, 'the allowance is a share of the full bottles');
  const c = ox({ flowLpm: 2, readings: [{ time: at(-50), litres: 1000 }] });
  assert.equal(c.fractionRange, null, 'no share of a supply nobody entered');
  assert.ok(c.litresRemainingRange.low < c.litresRemainingRange.high);
});

test('what is entered is checked in plain words', () => {
  const no = (fn, re) => assert.throws(fn, (e) => e instanceof O.NotUsable && re.test(e.message), String(re));
  no(() => person({ name: ' ' }), /A name is needed/);
  no(() => person({ number: 1.5 }), /whole number from 1 to 99/);
  no(() => person({ number: null }), /A number is needed/);
  no(() => person({ status: null }), /what the person is doing/);
  no(() => person({ status: 'holding' }), /where the person is holding/);
  no(() => person({ status: 'holding', holdingAt: 'moon' }), /not a place on this route/);
  no(() => person({ oxygen: { flowLpm: 40 } }), /The flow has to be/);
  no(() => person({ oxygen: { bottles: 1, litresEach: 1000, readings: [{ time: at(0), litres: 1200 }] } }), /more than the bottles hold/);
  no(() => person({ oxygen: { readings: [{ time: at(0) }] } }), /needs its time and the litres/);
  no(() => O.checkPush(push({ turnaroundAt: at(-500) }), route), /after the planned start/);
  no(() => O.checkPush(push({ target: 'c3' }), route), /higher on the route/);
  no(() => O.checkPush(push({ turnaroundAt: '2027-02-30T10:00:00Z' }), route), /not a date and time/);
  no(() => O.checkOwn({ members: [person(), person({ id: 'own-2' })] }, route), /number 1/);
  assert.equal(O.checkPush({}, route), null, 'nothing entered is nothing kept');
  assert.equal(O.checkPush({ setBy: 'Anna' }, route).turnaroundAt, null);
  assert.equal(person({ name: 'A\u202eb\u0000' }).name, 'A b');
});

test('kept per route, read back the same, and what cannot be read is said and not guessed at', () => {
  const s = memory(), k2 = read('../data/routes/k2-abruzzi.json');
  const entry = { time: at(-5), author: 'Anna', text: 'At the Balcony', clockKind: 'real', wallClockTime: at(0) };
  const mine = own({ push: push(), log: [entry], clock: 'real' });
  assert.equal(O.keepOwn(s, route, mine).error, null);
  assert.deepEqual(O.readOwn(s, route).own, mine);
  assert.equal(O.readOwn(s, k2).own, null);
  // Another tab added an entry meanwhile: it is not lost.
  const r = O.keepOwn(s, route, { ...mine, log: [{ ...mine.log[0], text: 'Second', wallClockTime: at(1) }] }, { mergeLog: true });
  assert.deepEqual(r.own.log.map((e) => e.text), ['At the Balcony', 'Second']);
  // The real clock on the sample alone is not kept.
  O.keepOwn(s, route, { ...O.emptyOwn(), clock: 'real' });
  assert.equal(O.readOwn(s, route).own, null);
  s.setItem(O.OWN_KEY, JSON.stringify({ routes: { [route.id]: { members: [{ id: 'x' }] } } }));
  assert.match(O.readOwn(s, route).error, /could not be read/);
  assert.match(O.keepOwn(null, route, mine).error, /does not keep/);
  assert.match(O.keepOwn({ getItem: () => null, setItem() { throw new Error('full'); } }, route, mine).error, /could not be kept.*full/);
});

test('in real time the sample has no positions, and an old fix of the user\u2019s is stale', () => {
  const s = { ...L.withImportedFixes(O.withOwn(sample, own({ push: push(), clock: 'real' }), route), 'own-1', climb()) };
  assert.equal(s.realClock, true);
  const later = view(s, at(600));
  assert.ok(later.filter((v) => !v.entered).every((v) => !v.progress.hasFix && v.position === null && v.sample));
  const v = later.find((x) => x.entered);
  assert.equal(v.stale, true); assert.equal(v.projection, null);
  assert.ok(Math.abs(v.fixAgeMinutes - 602) < 1);
});

test('log entries on the two clocks are told apart, in the log and in the export', () => {
  let log = L.appendUserLogEntry([], { time: sample.now, author: 'A', text: 'one', wallClockTime: at(9), clockIsSample: true });
  assert.equal(log[0].clockKind, 'scenario');
  log = L.appendUserLogEntry(log, { time: at(9), author: 'A', text: 'two', wallClockTime: at(9), clockReal: true });
  assert.equal(log[1].clockSource, 'real time');
  const doc = JSON.parse(L.exportDecisionLog(log, { utcOffsetMinutes: 345, scenarioIsSample: true }));
  assert.match(doc.clockSource, /mixed/);
  assert.match(doc.clockNote, /real time.*scenario clock/);
  assert.deepEqual(doc.entries.map((e) => [e.clockKind, e.sample]), [['scenario', false], ['real', false]]);
});

test('an expedition file round-trips, can leave names out, and hostile files are refused in plain words', () => {
  const mine = own({ push: push(), log: [{ time: at(0), author: 'Anna', text: 'x', wallClockTime: at(0) }] });
  const file = O.ownFile(mine, route, { savedAt: at(0) }), r = O.readOwnFile(file, route);
  assert.equal(r.ok, true);
  assert.deepEqual(r.own, mine);
  assert.match(file, /no go\/no-go verdict/);
  assert.doesNotMatch(O.ownFile(mine, route, { savedAt: at(0), names: false }), /Anna|Leader/);
  const d = JSON.parse(file), k2 = read('../data/routes/k2-abruzzi.json');
  for (const [body, re, on = route] of [['', /nothing in it/], ['{', /not an expedition file/], ['[]', /not an expedition file/], [JSON.stringify({ kind: 'summit8000-plans' }), /Load it on the Plan screen/], [JSON.stringify({ ...d, version: 9 }), /newer version/],
    [JSON.stringify({ ...d, version: '1' }), /not one this tool knows/], [file, /It is for Everest\. Choose that route first/, k2], [JSON.stringify({ ...d, route: 'atlantis' }), /Its route is not one this tool has/],
    [JSON.stringify({ ...d, members: Array(41).fill(d.members[0]) }), /41 people, more than the 40/], [JSON.stringify({ ...d, members: 'x' }), /not a list/], [JSON.stringify({ ...d, log: [{ time: 'x' }] }), /not a date and time/], [' '.repeat(2_000_001) + 'x', /larger than/]]) {
    const out = O.readOwnFile(body, on, { routeName: (id) => (id === route.id ? 'Everest' : null) });
    assert.equal(out.ok, false, body.slice(0, 50)); assert.match(out.error, re); assert.match(out.error, /Nothing was loaded\.$/);
  }
});
