import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as L from '../app/views/replay-logic.js';
import * as C from '../core/cases.js';
import * as S from '../core/simulate.js';

const dir = new URL('../data/', import.meta.url);
const json = (rel) => JSON.parse(readFileSync(new URL(rel, dir), 'utf8'));
const peaks = json('peaks.json');
const cases = readdirSync(new URL('cases/', dir)).filter((f) => f.endsWith('.json') && f !== 'index.json').sort().map((f) => {
  const caseData = json(`cases/${f}`);
  const route = json(`routes/${caseData.routeId}.json`);
  const peak = peaks.find((p) => p.id === caseData.peakId);
  return { caseData, route, peak, replay: C.buildReplay(caseData, route, peak) };
});
const byId = (id) => cases.find((c) => c.caseData.id === id);
const e96 = byId('everest-1996-may');

// A form filled the way a user could: base camp for every unstated night, no higher high point.
function filled(plan, route) {
  const f = L.initialWhatIfForm(plan, route);
  for (const n of f.nights) { if (!n.sleep) n.sleep = 'bc'; if (!n.high) n.high = 'same'; }
  if (!f.from) f.from = (f.nights[f.summitDay - 1] ?? f.nights[0]).sleep;
  if (!f.startTime) f.startTime = '01:00';
  Object.assign(f, { turnaroundMode: 'time', turnaroundTime: '14:00', residenceAltM: '500', priorAcclimatisation: 'partial', oxygenMode: 'none' });
  return f;
}

test('there are six cases and each builds a replay', () => {
  assert.equal(cases.length, 6);
  for (const c of cases) assert.ok(c.replay.steps.length > 0, c.caseData.id);
});

test('certainty, outcome and kind have words for every value the engine allows', () => {
  for (const c of C.TIME_CERTAINTIES) assert.match(L.CERTAINTY_WORDS[c].word, /^[A-Z][a-z]+$/);
  for (const o of C.OUTCOMES) assert.equal(typeof L.OUTCOME_WORDS[o], 'string');
  for (const k of C.ENTRY_KINDS) assert.equal(typeof L.KIND_WORDS[k], 'string');
  assert.equal(L.CERTAINTY_WORDS.disputed.word, 'Disputed');
});

test('dates and times are written out', () => {
  assert.equal(L.fmtCaseDate('1996-05-10'), '10 May 1996');
  assert.equal(L.fmtCaseDate('1996-05-10', { weekday: true }), 'Friday 10 May 1996');
  assert.equal(L.fmtCaseDate('2008-08-01', { year: false }), '1 August');
  const timed = e96.replay.steps.find((s) => s.timePrecision === 'minute');
  const dated = e96.replay.steps.find((s) => s.timePrecision === 'day');
  assert.match(L.stepTimeText(timed), /^\d\d:\d\d$/);
  assert.equal(L.stepTimeText(dated), 'Time of day not stated');
  assert.match(L.stepWhenText(dated), /time of day not stated$/);
});

test('groupByDay keeps every step once, in order, one group per local day', () => {
  for (const { replay } of cases) {
    const days = L.groupByDay(replay);
    assert.deepEqual(days.flatMap((d) => d.steps.map((s) => s.index)), replay.steps.map((s) => s.index));
    assert.equal(days.length, new Set(replay.steps.map((s) => s.localDate)).size);
    for (const d of days) assert.ok(d.steps.every((s) => s.localDate === d.date));
  }
});

test('team codes are unique and follow case order', () => {
  for (const { replay } of cases) {
    const codes = L.teamCodes(replay);
    assert.equal(new Set(codes.values()).size, replay.teams.length);
    assert.equal(codes.get(replay.teams[0].id), 'A');
  }
  const many = { teams: Array.from({ length: 28 }, (_, i) => ({ id: `t${i}` })) };
  assert.equal(L.teamCodes(many).get('t26'), 'A2');
});

test('positionsAtStep lists each team once, as named or not named, and gives no team a position', () => {
  for (const { replay } of cases) {
    for (const step of replay.steps) {
      const pos = L.positionsAtStep(replay, step.index);
      assert.deepEqual([...pos.named, ...pos.notNamed].map((t) => t.teamId).sort(), replay.teams.map((t) => t.id).sort(), `${replay.caseId} step ${step.index}`);
      assert.deepEqual(pos.named.map((t) => t.teamId).sort(), [...step.teamIds].sort());
      for (const t of [...pos.named, ...pos.notNamed]) {
        assert.ok(!('xKm' in t) && !('yKm' in t) && !('where' in t), 'a team carries no position');
        assert.doesNotMatch(t.text, /\bstated:|estimated|between /i);
      }
      // The place is the entry's own, or none: nothing is carried forward or interpolated.
      if (step.position) {
        assert.equal(pos.place.stepIndex, step.index);
        assert.equal(pos.place.xKm, step.position.xKm);
        assert.equal(pos.noPlaceReason, null);
      } else {
        assert.equal(pos.place, null);
        assert.ok(pos.noPlaceReason.length > 10);
      }
      for (const t of pos.notNamed) if (t.lastNamed) assert.ok(t.lastNamed.stepIndex < step.index && replay.steps[t.lastNamed.stepIndex].teamIds.includes(t.teamId));
    }
  }
});

test('the map marker is the place of the entry, never a team, and never an interpolated point', () => {
  const sigs = new Set();
  for (const { replay } of cases) {
    for (const step of replay.steps) {
      const pos = L.positionsAtStep(replay, step.index);
      const markers = L.markersFor(pos);
      assert.equal(markers.length, step.position ? 1 : 0);
      for (const mk of markers) {
        assert.match(mk.kind, /^event(-reading)?$/);
        assert.notEqual(mk.kind, 'member');
        assert.equal(mk.label, String(step.index + 1));
        assert.ok(!('teamIds' in mk) && !mk.estimated);
        assert.match(mk.title, /^(Place|One reading of the place) of entry \d+: /);
        if (step.teamIds.length) assert.match(mk.title, /does not say each of them was here/);
      }
      if (replay.caseId === 'everest-1996-may') sigs.add(L.markerSignature(markers));
    }
  }
  assert.ok(sigs.size > 5);
  assert.deepEqual(L.markersFor(L.positionsAtStep(e96.replay, -1)), []);
  assert.match(L.PLACE_NOTE, /does not say that each named team was at that place, so no team is drawn/);
});

// Entries the review found drawn as "Stated" team positions or as movements nobody made. Numbers are
// the view's (from 1).
test('teams named on an entry are not placed at it: base camp tally, radio calls, search, release height', () => {
  const at = (c, n) => L.positionsAtStep(c.replay, n - 1);
  const tally = at(e96, 74);
  assert.match(e96.replay.steps[73].event, /count of climbers still out above the South Col/);
  assert.deepEqual(tally.named.map((t) => t.teamId).sort(), ['adventure-consultants', 'base-camp-coordination', 'mountain-madness', 'taiwanese-expedition']);
  assert.equal(L.markersFor(tally).length, 1); // the place of the tally, one event marker
  assert.match(L.markersFor(tally)[0].title, /Place of entry 74: Everest Base Camp.*does not say each of them was here/);
  // The radio call from the South Summit names the base camp staff; they are not put on the ridge.
  for (const n of [70, 71, 75, 81]) {
    const p = at(e96, n);
    assert.ok(p.named.some((t) => t.teamId === 'base-camp-coordination'), `entry ${n}`);
    assert.equal(p.named.find((t) => t.teamId === 'base-camp-coordination').text, 'Named in this entry. Where this team was is not stated for it.');
  }
  // Entry 75: teams it does not name are not moved between the entries either side of it.
  const call = at(e96, 75);
  const mm = call.notNamed.find((t) => t.teamId === 'mountain-madness');
  assert.equal(mm.text, 'Not named in this entry.');
  assert.equal(mm.lastNamed.stepIndex, 73);
  // Through the whole summit day the aggregate "other expeditions" team is nowhere on the map.
  for (let n = 13; n <= 60; n++) assert.ok(L.markersFor(at(e96, n)).every((mk) => !/Other expeditions/.test(mk.title) || e96.replay.steps[n - 1].teamIds.includes('other-expeditions')));
  const k21 = byId('k2-2021-winter');
  assert.match(k21.replay.steps[43].event, /helicopter/i);
  assert.ok(L.markersFor(at(k21, 44)).every((mk) => mk.kind !== 'member'));
});

test('a place given as alternatives, a span or on a disputed entry is drawn as one reading and says so', () => {
  const at = (id, n) => L.positionsAtStep(byId(id).replay, n - 1);
  const doubt = (id, n, re) => {
    const p = at(id, n);
    assert.ok(p.place, `${id} entry ${n} has a place`);
    assert.equal(p.place.oneReading, true, `${id} entry ${n}: ${byId(id).replay.steps[n - 1].place.description}`);
    assert.match(p.place.doubts.join('; '), re);
    const mk = L.markersFor(p)[0];
    assert.equal(mk.kind, 'event-reading');
    assert.match(mk.title, /^One reading of the place of entry/);
  };
  doubt('k2-2022-july-22', 31, /marks this entry as disputed/); // a summit that is itself one of two versions
  doubt('k2-2021-winter', 1, /more than one place/); // 7,000 m in one account, Camp 2 in another
  doubt('k2-2021-winter', 34, /more than one place/); // 7,800 m to 8,000 m in different accounts
  doubt('k2-2022-july-22', 29, /more than one place/); // from Camp 4 towards Camps 3 and 2
  doubt('k2-2022-july-22', 6, /more than one place/); // Camp 3 (fixing team); Camp 2 (most other climbers)
  doubt('manaslu-2012-september', 20, /more than one place/); // 7400 m or 7500 m
  // A plain place is not doubted.
  const plain = e96.replay.steps.find((s) => s.place.description === 'Camp 4, South Col' && s.timeCertainty !== 'disputed' && !s.disputedIndexes.length);
  const p = L.positionsAtStep(e96.replay, plain.index);
  assert.equal(p.place.oneReading, false);
  assert.equal(L.markersFor(p)[0].kind, 'event');
  for (const text of ['Summit', 'Camp 3', 'Base Camp', 'Camp 4, South Col (7980 m in the record)', 'Camp IV on the Shoulder; the source gives 7,800-7,900 m']) {
    assert.deepEqual(L.placeDoubts({ place: { description: text }, timeCertainty: 'reported', disputedIndexes: [] }), [], text);
  }
});

test('the what-if says where the summit day or the start time it reads is disputed', () => {
  const k22 = byId('k2-2022-july-22');
  const indep = L.whatIfTeams(C, k22.caseData, k22.route, k22.peak).find((t) => t.teamId === 'indep3');
  assert.equal(indep.available, true);
  assert.equal(indep.summitDoubt, 'summit entry is disputed in the case');
  assert.ok(indep.plan.caveats.some((c) => /summit entry for this team .* is marked disputed/.test(c)));
  const teams = L.whatIfTeams(C, e96.caseData, e96.route, e96.peak);
  assert.equal(teams.find((t) => t.teamId === 'mountain-madness').summitDoubt, null);
  // The Adventure Consultants start is one of two versions: said in the hint, the row and the run's input list.
  const ac = teams.find((t) => t.teamId === 'adventure-consultants');
  assert.equal(ac.plan.context.departureTimeCertainty, 'disputed');
  assert.match(L.startCertaintyNote(ac.plan), /^23:30 is one of the versions in the case: the departure entry is marked disputed/);
  const form = filled(ac.plan, e96.route);
  assert.equal(form.startCertainty, 'disputed');
  const diff = L.inputDifferences(ac.plan, form, e96.route);
  assert.equal(diff.kept.length, 1);
  assert.match(diff.kept[0], /Start time 23:30 is kept\. 23:30 is one of the versions/);
  const { plan } = L.buildPlanFromForm(ac.plan, form, e96.route);
  const rows = L.summariseSimulation(S.simulatePlan(plan), e96.route, { startNote: L.startCertaintyNote(ac.plan) });
  assert.match(rows.find((r) => r.label === 'Push starts').note, /From the input\. 23:30 is one of the versions/);
  // Hours above 8,000 m rest on a placeholder for legs with no duration; the row says so.
  assert.match(rows.find((r) => /Hours above 8,000 m/.test(r.label)).note, /placeholder share of waking hours for \d+ legs? with no sourced duration/);
  // A changed start is a change, not a kept doubt; a reported start carries no note.
  assert.equal(L.inputDifferences(ac.plan, { ...form, startTime: '22:00' }, e96.route).kept.length, 0);
  assert.equal(L.startCertaintyNote(teams.find((t) => t.teamId === 'mountain-madness').plan), null);
});

test('playback speed sets the interval between entries', () => {
  assert.equal(L.playbackIntervalMs(1), L.BASE_STEP_MS);
  assert.equal(L.playbackIntervalMs(4), L.BASE_STEP_MS / 4);
  assert.equal(L.playbackIntervalMs(7), L.BASE_STEP_MS);
});

test('whatIfTeams offers only teams for which the case reads a summit day', () => {
  let offered = 0;
  for (const { caseData, route, peak } of cases) {
    const teams = L.whatIfTeams(C, caseData, route, peak);
    assert.equal(teams.length, caseData.teams.length);
    assert.ok(teams.some((t) => t.available), caseData.id);
    for (const t of teams) {
      if (t.available) { offered++; assert.ok(t.plan.planInput.itinerary.length > 0); } else assert.ok(t.reason.length > 10);
    }
  }
  assert.ok(offered >= 20);
});

test('the initial form fills only what the case states', () => {
  const t = L.whatIfTeams(C, e96.caseData, e96.route, e96.peak).find((x) => x.teamId === 'adventure-consultants');
  const f = L.initialWhatIfForm(t.plan, e96.route);
  assert.equal(f.from, 'c4');
  assert.equal(f.startTime, '23:30');
  assert.equal(f.startDay, f.summitDay - 1);
  assert.equal(f.turnaroundMode, '');
  assert.equal(f.residenceAltM, '');
  assert.equal(f.priorAcclimatisation, '');
  assert.equal(f.oxygenMode, '');
  assert.equal(f.nights[f.summitDay].high, 'summit');
  assert.equal(f.nights[f.summitDay - 1].sleepBasis, 'departure');
  t.plan.planInput.itinerary.forEach((row, i) => {
    if (row.sleepWaypointId) assert.equal(f.nights[i].sleepBasis, 'case');
    else if (i !== f.summitDay - 1) assert.equal(f.nights[i].sleep, '');
  });
  const missing = L.missingFields(f).map((x) => x.field);
  for (const field of ['itinerary[].sleepWaypointId', 'summitPush.turnaroundTimeLocal', 'team[0].residenceAltM', 'team[0].priorAcclimatisation', 'team[0].oxygen']) assert.ok(missing.includes(field), field);
  assert.ok(!missing.includes('summitPush.startTimeLocal'));
});

test('missingFields checks each kind of input', () => {
  const t = L.whatIfTeams(C, e96.caseData, e96.route, e96.peak).find((x) => x.available);
  const f = filled(t.plan, e96.route);
  assert.deepEqual(L.missingFields(f), []);
  assert.equal(L.missingFields({ ...f, residenceAltM: '9000' })[0].field, 'team[0].residenceAltM');
  assert.equal(L.missingFields({ ...f, startTime: '25:00' })[0].field, 'summitPush.startTimeLocal');
  assert.equal(L.missingFields({ ...f, turnaroundMode: 'time', turnaroundTime: '' })[0].field, 'summitPush.turnaroundTimeLocal');
  assert.deepEqual(L.missingFields({ ...f, turnaroundMode: 'none', turnaroundTime: '' }), []);
  assert.equal(L.missingFields({ ...f, oxygenMode: 'bottles' })[0].field, 'team[0].oxygen');
  const o2 = { bottleCount: '3', litresPerBottle: '1200', flowClimb: '2', flowSleep: '0.5', startAt: 'c3' };
  assert.deepEqual(L.missingFields({ ...f, oxygenMode: 'bottles', oxygen: o2 }), []);
  assert.equal(L.missingFields({ ...f, oxygenMode: 'bottles', oxygen: { ...o2, bottleCount: '2.5' } }).length, 1);
});

test('dates before 2000 are moved by whole 28-year cycles for the simulator', () => {
  assert.deepEqual(L.simulatorStartDate('1996-04-09'), { date: '2024-04-09', shifted: true, years: 28 });
  assert.deepEqual(L.simulatorStartDate('1978-03-24'), { date: '2006-03-24', shifted: true, years: 28 });
  assert.deepEqual(L.simulatorStartDate('2008-07-31'), { date: '2008-07-31', shifted: false, years: 0 });
  assert.equal(new Date('1996-04-09T00:00Z').getUTCDay(), new Date('2024-04-09T00:00Z').getUTCDay());
});

test('every offered team gives a plan the simulator accepts once the form is filled', () => {
  for (const { caseData, route, peak } of cases) {
    for (const t of L.whatIfTeams(C, caseData, route, peak).filter((x) => x.available)) {
      const f = filled(t.plan, route);
      assert.deepEqual(L.missingFields(f), [], `${caseData.id}/${t.teamId}`);
      const { plan, adjustments } = L.buildPlanFromForm(t.plan, f, route);
      assert.deepEqual(S.validatePlan(plan), [], `${caseData.id}/${t.teamId}`);
      assert.equal(plan.weatherSeries, null);
      assert.equal(plan.team[0].oxygen, null);
      assert.equal(adjustments.some((a) => /dates from 2000/.test(a)), Number(caseData.dateRange.from.slice(0, 4)) < 2000);
      if (!t.plan.context.reachedSummitInCase) assert.ok(adjustments.some((a) => /no entry naming the team at the summit/.test(a)));
      const rows = L.summariseSimulation(S.simulatePlan(plan), route);
      assert.ok(rows.filter((r) => r.isRange).length >= 2, `${caseData.id}/${t.teamId}`);
      for (const r of rows) {
        assert.equal(typeof r.value, 'string');
        assert.doesNotMatch(`${r.label} ${r.value} ${r.note ?? ''}`, /undefined|NaN|\bnull\b/);
      }
    }
  }
});

test('a missing duration is written "no sourced value" with the legs named, never as zero', () => {
  const t = L.whatIfTeams(C, e96.caseData, e96.route, e96.peak).find((x) => x.teamId === 'adventure-consultants');
  const { plan } = L.buildPlanFromForm(t.plan, filled(t.plan, e96.route), e96.route);
  const rows = L.summariseSimulation(S.simulatePlan(plan), e96.route);
  const total = rows.find((r) => r.label === 'Ascent to the summit, total');
  assert.equal(total.value, L.NO_VALUE_TEXT);
  assert.equal(total.isRange, false);
  assert.match(total.note, /South Summit to Hillary Step/);
  assert.match(rows.find((r) => /Wind and temperature/.test(r.label)).note, /no weather figures/);
  assert.match(rows.find((r) => r.label === 'Supplemental oxygen').note, /not a statement about the case/);
});

test('oxygen input reaches the plan and the output rows', () => {
  const t = L.whatIfTeams(C, e96.caseData, e96.route, e96.peak).find((x) => x.teamId === 'adventure-consultants');
  const f = filled(t.plan, e96.route);
  f.oxygenMode = 'bottles';
  f.oxygen = { bottleCount: '3', litresPerBottle: '1200', flowClimb: '2', flowSleep: '0.5', startAt: 'c3' };
  const { plan } = L.buildPlanFromForm(t.plan, f, e96.route);
  assert.deepEqual(plan.team[0].oxygen, { bottles: [{ litres: 1200 }, { litres: 1200 }, { litres: 1200 }], flowLpmClimb: 2, flowLpmSleep: 0.5, startAtWaypointId: 'c3' });
  const rows = L.summariseSimulation(S.simulatePlan(plan), e96.route);
  assert.ok(rows.find((r) => r.label === 'Oxygen at the start of the push').isRange);
});

test('inputDifferences separates what was changed from what the user supplied', () => {
  const t = L.whatIfTeams(C, e96.caseData, e96.route, e96.peak).find((x) => x.teamId === 'adventure-consultants');
  const f = filled(t.plan, e96.route);
  assert.deepEqual(L.inputDifferences(t.plan, f, e96.route).changed, []);
  f.startTime = '22:00';
  f.turnaroundMode = 'none';
  const d = L.inputDifferences(t.plan, f, e96.route);
  assert.deepEqual(d.changed, ['Start time 22:00 in place of 23:30 in the case']);
  assert.ok(d.supplied.includes('no turnaround time'));
  assert.ok(d.supplied.includes('no supplemental oxygen'));
  assert.ok(d.supplied.some((s) => /^sleeping place on \d+ of \d+ nights$/.test(s)));
});

test('recordedForTeam restates the case for the team and points at its entries', () => {
  const t = L.whatIfTeams(C, e96.caseData, e96.route, e96.peak).find((x) => x.teamId === 'adventure-consultants');
  const rows = L.recordedForTeam(e96.replay, t.plan);
  assert.equal(rows[0].stepIndex, t.plan.context.departureStepIndex);
  assert.equal(rows[0].certainty, e96.replay.steps[rows[0].stepIndex].timeCertainty);
  assert.equal(rows[1].stepIndex, t.plan.context.highPointStepIndex);
  assert.equal(rows.at(-1).value, 'Accident');
  const k2 = byId('k2-2021-winter');
  const d = L.whatIfTeams(C, k2.caseData, k2.route, k2.peak).find((x) => x.teamId === 'team-d');
  assert.equal(L.recordedForTeam(k2.replay, d.plan)[1].label, 'Highest waypoint entry naming the team');
});

test('range and clock text', () => {
  assert.equal(L.rangeText({ min: 3, max: 6 }, 'h', 1), '3.0\u20136.0 h');
  assert.equal(L.rangeText({ min: -90, max: 30 }, 'min'), '\u221290 to 30 min');
  assert.equal(L.rangeText({ min: 5, max: 5 }, 'L'), '5 L');
  assert.equal(L.rangeText({ min: null, max: 5 }, 'L'), null);
  assert.equal(L.rangeText(null, 'L'), null);
  const at = (local) => ({ local });
  assert.equal(L.clockRangeText({ earliest: at('2024-05-10T02:30:00+05:45'), latest: at('2024-05-10T05:30:00+05:45') }, '2024-05-10'), '02:30\u201305:30');
  assert.equal(L.clockRangeText({ earliest: at('2024-05-10T22:30:00+05:45'), latest: at('2024-05-11T01:30:00+05:45') }, '2024-05-10'), '22:30\u201301:30 (11 May)');
  assert.equal(L.clockRangeText(null), null);
});

test('every field path the engine can leave or state has plain words', () => {
  for (const { caseData, route, peak } of cases) {
    for (const t of L.whatIfTeams(C, caseData, route, peak)) {
      for (const x of [...t.plan.leftToUser, ...t.plan.stated]) assert.equal(typeof L.FIELD_WORDS[x.field], 'string', x.field);
    }
  }
  for (const f of Object.keys(L.LEFT_OUT_FIELDS)) assert.match(L.LEFT_OUT_FIELDS[f], /^Left out of the run/);
});

test('the tool\'s own wording carries no blame, and the what-if heading is the agreed one', () => {
  assert.equal(L.WHAT_IF_HEADING, 'Simulator output for a different input');
  assert.match(C.WHAT_IF_NOTE, /not a claim about what would have happened/);
  const own = [
    ...Object.values(L.CERTAINTY_WORDS).flatMap((c) => [c.word, c.title]), ...Object.values(L.OUTCOME_WORDS), ...Object.values(L.FIELD_WORDS),
    ...Object.values(L.LEFT_OUT_FIELDS), L.NOT_STATED_HEADING,
  ];
  for (const { replay } of cases) {
    for (const step of replay.steps) {
      const pos = L.positionsAtStep(replay, step.index);
      own.push(...pos.named.map((t) => t.text), ...pos.notNamed.map((t) => t.text), ...(pos.place ? [pos.place.note, ...pos.place.doubts] : []));
    }
    own.push(L.PLACE_NOTE);
  }
  for (const text of own) for (const re of L.WORDING_BLOCKLIST) assert.doesNotMatch(text, re);
  assert.ok(L.WORDING_BLOCKLIST.some((re) => re.test('The leader was to blame.')));
});
