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

// The step of a timeline entry by its index in the case file (the changes notes use these indexes).
const stepOf = (c, timelineIndex) => c.replay.steps.find((s) => s.timelineIndex === timelineIndex);
const posOf = (c, timelineIndex) => L.positionsAtStep(c.replay, stepOf(c, timelineIndex).index);
const labels = (pos) => L.markersFor(pos).map((mk) => `${mk.label}/${mk.kind}`);
const ids = (list) => list.map((t) => t.teamId);

test('positionsAtStep lists each team once: on the map, in words only, not placed, or not named', () => {
  for (const { replay, caseData } of cases) {
    for (const step of replay.steps) {
      const pos = L.positionsAtStep(replay, step.index);
      const where = `${replay.caseId} entry ${step.timelineIndex}`;
      assert.deepEqual([...ids(pos.onMap), ...ids(pos.inWords), ...ids(pos.notPlaced), ...ids(pos.notNamed)].sort(), replay.teams.map((t) => t.id).sort(), where);
      assert.deepEqual(ids(pos.named).sort(), [...step.teamIds].sort(), where);
      const items = new Map(caseData.timeline[step.timelineIndex].teamPlaces.map((t) => [t.teamId, t]));
      for (const t of pos.onMap) {
        // Drawn only from this entry's own teamPlaces: placed, with a waypoint or an altitude, and a located team.
        const item = items.get(t.teamId);
        assert.ok(item.at === 'entry-place' || item.at === 'elsewhere', where);
        assert.ok(item.waypointId !== null || item.altM !== null, where);
        assert.equal(caseData.teams.find((x) => x.id === t.teamId).located, true, where);
        assert.equal(t.basis, item.basis ?? null, where);
        assert.equal(t.basisNote, item.basisNote ?? null, where);
        assert.ok((t.basis ?? t.basisNote).length > 3, where);
        assert.equal(t.part, item.part, where);
        assert.ok(Number.isFinite(t.xKm) && Number.isFinite(t.yKm), where);
      }
      for (const t of pos.inWords) {
        assert.notEqual(items.get(t.teamId).at, 'not-stated', where);
        assert.ok(!('xKm' in t) && !('yKm' in t), 'a team placed in words only carries no position');
        assert.match(t.text, /Not drawn: /);
      }
      for (const t of pos.notPlaced) {
        const team = caseData.teams.find((x) => x.id === t.teamId);
        assert.ok(items.get(t.teamId).at === 'not-stated' || team.located === false, where);
        assert.ok(!('xKm' in t) && !('yKm' in t) && !('where' in t), 'a team that is not placed carries no position');
        assert.match(t.text, team.located ? /does not say where this team was/ : /Never drawn: this label covers several separate parties/);
      }
      for (const t of pos.notNamed) {
        assert.ok(!('xKm' in t) && !('where' in t));
        assert.ok(!t.lastNamed || !('place' in t.lastNamed), 'nothing is carried forward from an earlier entry');
        if (t.lastNamed) assert.ok(t.lastNamed.stepIndex < step.index && replay.steps[t.lastNamed.stepIndex].teamIds.includes(t.teamId));
      }
      for (const t of [...pos.named, ...pos.notNamed]) assert.doesNotMatch(t.text, /estimated|interpolat|between /i);
    }
  }
});

test('markers: the place by its certainty, then only the teams this entry\'s account places', () => {
  const sigs = new Set();
  const seen = { stated: 0, span: 0, alternatives: 0, team: 0, part: 0 };
  for (const { replay } of cases) {
    for (const step of replay.steps) {
      const pos = L.positionsAtStep(replay, step.index);
      const markers = L.markersFor(pos);
      const n = step.index + 1;
      const event = markers.filter((mk) => /^event/.test(mk.kind));
      const teams = markers.filter((mk) => /^team/.test(mk.kind));
      assert.equal(event.length + teams.length, markers.length);
      assert.equal(new Set(markers.map((mk) => mk.id)).size, markers.length, 'marker ids are unique');
      const c = step.place.certainty;
      if (c === 'stated') {
        assert.equal(event.length, step.position ? 1 : 0);
        // One place is solid, unless the case marks the place of that entry as disputed: then it is dashed and says so.
        const disputed = step.disputeAbout.includes('place');
        for (const mk of event) {
          assert.equal(mk.kind, disputed ? 'event-disputed' : 'event'); assert.equal(mk.label, String(n)); assert.equal(mk.oneReading, disputed); assert.match(mk.title, /^Place of entry \d+: /);
          assert.equal(/The case marks the place of this entry as disputed/.test(mk.title), disputed);
          seen.stated++;
        }
      } else if (c === 'span' || c === 'alternatives') {
        for (const mk of event) {
          assert.equal(mk.kind, 'event-option');
          assert.equal(mk.oneReading, true);
          assert.match(mk.label, new RegExp(`^${n}([a-z]|\u00d7\\d)$`)); // "48a", or "37\u00d73" where three options share the point
          assert.equal(mk.label, mk.letters.length === 1 ? `${n}${mk.letters[0]}` : `${n}\u00d7${mk.letters.length}`);
          // "Accounts differ" is said only where the case itself marks the place as disputed.
          assert.match(mk.title, c === 'span' ? /^Part of the span of entry \d+, /
            : step.disputeAbout.includes('place') ? /^One version of the place of entry \d+, .*Accounts differ; the tool does not choose between them\.$/
              : /^One of the ways the account gives the place of entry \d+, .*The case does not mark the place as disputed; the tool does not choose between them\.$/);
          seen[c]++;
        }
        // Every option that can be placed is drawn; none is singled out.
        const drawable = step.place.options.filter((o) => o.position || o.rangePositions);
        assert.deepEqual([...new Set(event.flatMap((mk) => mk.letters))].sort(), drawable.map((o) => String.fromCharCode(97 + o.index)).sort());
      } else {
        assert.equal(event.length, 0, `${replay.caseId} entry ${step.timelineIndex}: a ${c} place has no marker`);
        assert.ok(pos.noPlaceReason.length > 10);
      }
      assert.deepEqual(teams.map((mk) => mk.teamId), ids(pos.onMap));
      for (const mk of teams) {
        assert.equal(mk.kind, mk.part ? 'team-part' : 'team');
        assert.match(mk.label, /^[A-Z]\d?$/); // the team's letter; a part is told by the kind and the title
        assert.match(mk.title, /Words of the account: \u201c.+\u201d$|What the account says, in our own words: .+$/);
        if (mk.part) { assert.match(mk.title, /part of it only \(/); seen.part++; } else seen.team++;
        assert.ok(!mk.estimated);
      }
      if (replay.caseId === 'everest-1996-may') sigs.add(L.markerSignature(markers));
    }
  }
  assert.ok(sigs.size > 5);
  assert.ok(Object.values(seen).every((k) => k > 0), JSON.stringify(seen));
  assert.deepEqual(L.markersFor(L.positionsAtStep(e96.replay, -1)), []);
  assert.match(L.PLACE_NOTE, /drawn only where the account of this entry places that team/);
  assert.match(L.PLACE_NOTE, /Nothing is carried over from an earlier entry/);
});

// Entry numbers here are indexes into the case file's timeline, as in the curation notes.
test('Everest 1996: curated places and team places on entries 9, 12, 47, 51, 53, 74, 75', () => {
  // 9: arrival at Camp 4. The two commercial teams whole; the Taiwanese party as a part.
  let p = posOf(e96, 9);
  assert.deepEqual(labels(p), ['10/event', 'A/team', 'B/team', 'C/team-part']);
  assert.equal(p.onMap.find((t) => t.teamId === 'taiwanese-expedition').part, 'expedition leader and two Sherpa');
  assert.ok(p.onMap.every((t) => t.where === 'Camp 4 (South Col)'));
  // 12: the 10 p.m. decision. The line gives no place for it, so nothing is drawn, and neither leader is placed.
  p = posOf(e96, 12);
  assert.deepEqual(labels(p), []);
  assert.equal(p.place.certainty, 'not-stated');
  assert.deepEqual(ids(p.notPlaced), ['adventure-consultants', 'mountain-madness']);
  assert.deepEqual(p.onMap, []);
  // 47: South Summit in one account, near the South Col tents in another. Both dashed, neither chosen.
  p = posOf(e96, 47);
  assert.equal(p.place.certainty, 'alternatives');
  assert.deepEqual(labels(p), ['48a/event-option', '48b/event-option']);
  assert.deepEqual(p.place.parts.map((o) => o.where), ['South Summit', 'Camp 4 (South Col)']);
  assert.deepEqual(ids(p.inWords), ['adventure-consultants']); // no waypoint for the team: not drawn at either version
  assert.equal(L.disputeText(stepOf(e96, 47)), 'time, place and outcome');
  // 51: the Balcony is one stated place (a height estimate for the same meeting is not another place).
  p = posOf(e96, 51);
  assert.equal(p.place.certainty, 'stated');
  assert.deepEqual(labels(p), ['52/event', 'A/team-part', 'B/team-part']);
  assert.equal(L.disputeText(stepOf(e96, 51)), '');
  // 53: the entry describes two places, so no event marker; one team part has a waypoint of its own.
  p = posOf(e96, 53);
  assert.deepEqual(labels(p), ['A/team-part']);
  assert.equal(p.onMap[0].where, 'Hillary Step');
  assert.match(p.onMap[0].basisNote, /from the Hillary Step on the way down$/);
  assert.deepEqual(ids(p.inWords), ['mountain-madness']);
  assert.equal(p.inWords[0].at, 'elsewhere');
  assert.deepEqual(ids(p.notPlaced), ['base-camp-coordination']); // an aggregate label is never drawn, even where an item names base camp
  assert.match(p.noPlaceReason, /names no route waypoint and gives no altitude/);
  // 74: the radio call. The leader on the South Summit; the base camp staff are not put on the ridge.
  p = posOf(e96, 74);
  assert.deepEqual(labels(p), ['75/event', 'A/team-part']);
  assert.equal(p.onMap[0].part, 'expedition leader');
  assert.deepEqual(ids(p.notPlaced), ['base-camp-coordination']);
  // 75: two Sherpa leave Camp 4. The leaders they went for are placed in words, away from it, and not drawn.
  p = posOf(e96, 75);
  assert.deepEqual(labels(p), ['76/event', 'A/team-part']);
  assert.deepEqual(p.inWords.map((t) => `${t.teamId}:${t.at}`), ['mountain-madness:elsewhere', 'taiwanese-expedition:elsewhere']);
  assert.ok(p.inWords.every((t) => /away from the place of this entry\. Not drawn/.test(t.text)));
  // Through the whole summit day the two aggregate labels are never on the map.
  for (const step of e96.replay.steps) {
    assert.ok(L.markersFor(L.positionsAtStep(e96.replay, step.index)).every((mk) => !['base-camp-coordination', 'other-expeditions'].includes(mk.teamId)));
  }
});

test('K2 2008: the account does not list the groups, so entries 0 to 5 draw no team; 17 and 20', () => {
  const k08 = byId('k2-2008-august');
  const six = ['norit', 'norwegian', 'serbian', 'korean', 'american', 'french'];
  for (const i of [0, 1, 2, 3, 4, 5]) {
    const p = posOf(k08, i);
    assert.deepEqual(p.onMap, [], `entry ${i}`);
    assert.deepEqual(p.inWords, [], `entry ${i}`);
    assert.deepEqual(ids(p.notPlaced).slice(0, 6), six, `entry ${i}`);
    assert.ok(labels(p).every((l) => /\/event/.test(l)), `entry ${i}`);
  }
  assert.deepEqual(labels(posOf(k08, 0)), ['1/event']); // Camp IV, with no team at it
  assert.deepEqual(labels(posOf(k08, 4)), ['5/event']);
  assert.deepEqual([1, 2, 3].map((i) => posOf(k08, i).place.certainty), ['not-stated', 'not-stated', 'not-stated']);
  assert.deepEqual(labels(posOf(k08, 1)), []); // no longer put at Camp IV
  const rope = posOf(k08, 5);
  assert.equal(rope.place.certainty, 'span');
  assert.deepEqual(labels(rope), []); // neither end names a waypoint or a height
  assert.match(rope.noPlaceReason, /none of them names a waypoint or an altitude/);
  assert.equal(L.placeDrawnText(stepOf(k08, 5)), 'a span in 2 parts; none can be drawn');
  // 17: above the traverse. A relative place: nothing drawn, four teams placed in words, one not placed.
  const stranded = posOf(k08, 17);
  assert.equal(stranded.place.certainty, 'relative');
  assert.deepEqual(labels(stranded), []);
  assert.deepEqual(ids(stranded.inWords), ['norit', 'korean', 'french', 'italian']);
  assert.deepEqual(ids(stranded.notPlaced), ['american']);
  // 20: the fall above the Bottleneck is not drawn at the Bottleneck; the witness at its foot is.
  const fall = posOf(k08, 20);
  assert.deepEqual(labels(fall), ['A/team-part']);
  assert.equal(fall.onMap[0].teamId, 'norit');
  assert.equal(fall.onMap[0].at, 'elsewhere');
  assert.match(fall.onMap[0].text, /away from the place of this entry: The Bottleneck\./);
  assert.deepEqual(ids(fall.inWords), ['french']);
  assert.deepEqual(ids(fall.notPlaced), ['korean']);
});

test('K2 2021 entry 44 and Manaslu entry 20', () => {
  const k21 = byId('k2-2021-winter');
  const search = posOf(k21, 44);
  assert.match(stepOf(k21, 44).event, /helicopter/i);
  assert.equal(search.place.certainty, 'span');
  assert.deepEqual(labels(search), ['45a/event-option']); // the top of the sweep, dashed: not a position
  assert.match(L.markersFor(search)[0].title, /^Part of the span of entry 45, a: Top of the helicopter search sweep/);
  assert.deepEqual(search.onMap, []);
  assert.deepEqual(ids(search.notPlaced), ['search']); // helicopter crews and volunteers: no single position
  // Three versions of the turnaround height, all at the Bottleneck: one dashed marker carrying all three.
  assert.deepEqual(labels(posOf(k21, 36)), ['37\u00d73/event-option', 'E/team', 'F/team-part']);
  assert.deepEqual(L.markersFor(posOf(k21, 36))[0].letters, ['a', 'b', 'c']);
  const man = byId('manaslu-2012-september');
  const av = posOf(man, 20);
  assert.equal(av.place.certainty, 'stated'); // Camp 3; what differs is the time
  assert.deepEqual(labels(av), ['21/event']);
  assert.equal(L.disputeText(stepOf(man, 20)), 'time');
  assert.match(stepOf(man, 20).disputeNote, /4:00, 4:30, 4:45 or 5 am/);
  assert.deepEqual(ids(av.notPlaced), ['all']);
  assert.deepEqual(av.onMap, []);
});

test('dispute tags say what is disputed and come from the case file, not from wording', () => {
  let tagged = 0;
  for (const { replay, caseData } of cases) {
    for (const step of replay.steps) {
      const e = caseData.timeline[step.timelineIndex];
      assert.deepEqual(step.disputeAbout, e.disputeAbout);
      const text = L.disputeText(step);
      assert.equal(text === '', e.disputeAbout.length === 0);
      for (const d of e.disputeAbout) assert.ok(text.includes(L.DISPUTE_WORDS[d]));
      if (text) { tagged++; assert.ok(step.disputeNote.length > 10); }
      if (step.timeCertainty === 'disputed') assert.match(text, /time/);
    }
  }
  assert.ok(tagged > 50);
  assert.equal(L.disputeText({ disputeAbout: ['time', 'place'] }), 'time and place');
  assert.equal(L.disputeText({ disputeAbout: ['event'] }), 'event');
  assert.equal(typeof L.placeDoubts, 'undefined', 'the wording heuristic is gone');
  for (const c of C.PLACE_CERTAINTIES) assert.equal(typeof L.PLACE_CERTAINTY_WORDS[c].word, 'string');
  for (const d of C.DISPUTE_ABOUT) assert.equal(typeof L.DISPUTE_WORDS[d], 'string');
});

test('source links: with names hidden a source is its site name only, with no address and no link target', () => {
  // The symptom: with names off, 19 link targets of K2 2021 still held a person's name, such as this one.
  const url = 'https://explorersweb.com/mingma-g-answers-k2-summit-questions/';
  assert.deepEqual(L.sourceLinkText(url, { showNames: false }), { text: 'explorersweb.com', href: null, printedUrl: null, note: null });
  assert.deepEqual(L.sourceLinkText(url, { showNames: true }), { text: 'explorersweb.com', href: url, printedUrl: url, note: null });
  assert.doesNotMatch(JSON.stringify(L.sourceLinkText(url, { showNames: false })), /mingma/i);
  assert.match(L.NAMES_HIDDEN_NOTE, /address can contain a person\u2019s name, so addresses are neither printed nor linked while names are hidden/);
  // A record served only from a search form: the link opens the form, and the text says how to reach the record.
  const hdb = L.sourceLinkText('https://www.himalayandatabase.com/scripts/getexprecrd.php#POST:ExpList=EVER781021978', { showNames: true });
  assert.match(hdb.note, /opens the site\u2019s search form, not the record itself.*ExpList=EVER781021978/);
  assert.equal(L.sourceLinkText('https://www.himalayandatabase.com/scripts/getexprecrd.php#POST:ExpList=EVER781021978', { showNames: false }).note, null);
  assert.equal(L.siteName('https://www.himalayandatabase.com/x'), 'himalayandatabase.com');
  assert.equal(L.siteName('not a url'), 'source');
  // The site name itself never carries a person's name, for any source of any case.
  for (const { caseData } of cases) {
    const names = C.namesIn(json(`cases/names/${caseData.id}.json`));
    const urls = JSON.stringify(caseData).match(/https?:\/\/[^"\\]+/g);
    for (const u of urls) for (const nm of names) assert.ok(!L.sourceLinkText(u, { showNames: false }).text.toLowerCase().includes(nm.toLowerCase()), `${u} ${nm}`);
  }
});

test('the what-if says where the summit day or the start time it reads is disputed', () => {
  const k22 = byId('k2-2022-july-22');
  const k22teams = L.whatIfTeams(C, k22.caseData, k22.route, k22.peak);
  // The independent party's summit is one of several versions with no waypoint for the team: no summit day is read for it.
  const indep = k22teams.find((t) => t.teamId === 'indep3');
  assert.equal(indep.available, false);
  assert.match(indep.reason, /no entry placing this team on the summit/);
  // An aggregate label gets no summit day, and says why.
  assert.match(k22teams.find((t) => t.teamId === 'late').reason, /covers several separate parties/);
  const imagine = k22teams.find((t) => t.teamId === 'imagine');
  assert.equal(imagine.available, true);
  assert.equal(imagine.summitDoubt, 'summit entry is disputed in the case (outcome)');
  assert.ok(imagine.plan.caveats.some((c) => /summit entry for this team .* is marked disputed in the case \(outcome\)/.test(c)));
  const e78 = byId('everest-1978-no-oxygen');
  assert.equal(L.whatIfTeams(C, e78.caseData, e78.route, e78.peak).find((t) => t.teamId === 'no-oxygen-pair').summitDoubt, 'summit entry is disputed in the case (time, outcome)');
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
      if (!t.plan.context.reachedSummitInCase) assert.ok(adjustments.some((a) => /no entry placing the team on the summit/.test(a)));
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
  assert.equal(L.recordedForTeam(k2.replay, d.plan)[1].label, 'Highest waypoint at which an entry places the team');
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
    ...Object.values(L.LEFT_OUT_FIELDS), L.NOT_STATED_HEADING, L.NOT_PLACED_HEADING, L.IN_WORDS_HEADING, L.ON_MAP_HEADING, L.SHOW_NAMES_LABEL, L.PLACE_NOTE,
    ...Object.values(L.PLACE_CERTAINTY_WORDS).flatMap((c) => [c.word, c.title]), ...Object.values(L.DISPUTE_WORDS),
    ...C.HONESTY.map((x) => x.text), ...C.FLAGS, ...Object.values(C.NO_SINGLE_PLACE), ...Object.values(C.TEAM_NOT_PLACED),
  ];
  for (const { replay } of cases) {
    for (const step of replay.steps) {
      const pos = L.positionsAtStep(replay, step.index);
      // Marker titles quote option descriptions and basis words from the case file; the tool's own part is checked through the texts below.
      own.push(...pos.named.map((t) => t.text), ...pos.notNamed.map((t) => t.text), pos.place.note ?? '', pos.noPlaceReason ?? '', L.placeDrawnText(step));
    }
  }
  for (const text of own) for (const re of L.WORDING_BLOCKLIST) assert.doesNotMatch(text, re);
  assert.ok(L.WORDING_BLOCKLIST.some((re) => re.test('The leader was to blame.')));
});

// ---------- review fixes ----------

const marksOf = (c, tl) => L.markersFor(posOf(c, tl));

test('a team at a relative place is listed in words, never drawn, and no row says the account puts it on a waypoint', () => {
  // Everest 1996 entry 80 (timeline index): "near the South Summit". It was drawn on the South Summit waypoint
  // with "The account puts this team at the place of this entry: South Summit."
  const affected = [[e96, [57, 64, 65, 67, 71, 80, 84, 85]], [byId('k2-2021-winter'), [9, 12, 13, 15]]];
  for (const [c, list] of affected) {
    for (const tl of list) {
      const p = posOf(c, tl);
      assert.equal(p.place.certainty, 'relative', `${c.caseData.id} ${tl}`);
      assert.deepEqual(marksOf(c, tl).filter((mk) => /^team/.test(mk.kind) && p.step.teamPlaces.find((t) => t.teamId === mk.teamId).at === 'entry-place'), [], `${c.caseData.id} ${tl}`);
      for (const t of p.inWords.filter((x) => x.at === 'entry-place')) {
        assert.match(t.text, /^The account puts this team at the place of this entry\. Not drawn: the account gives the place of this entry only relative to another place/);
        assert.doesNotMatch(t.text, /South Summit|Bottleneck|Camp \d| m along the route/);
      }
    }
  }
  const p80 = posOf(e96, 80);
  assert.deepEqual(labels(p80), []);
  assert.deepEqual(ids(p80.inWords), ['adventure-consultants']);
  // In every case, at every entry: no drawn team marker belongs to a team "at" a relative or unstated place.
  for (const c of cases) {
    for (const step of c.replay.steps) {
      if (step.place.certainty !== 'relative' && step.place.certainty !== 'not-stated') continue;
      const pos = L.positionsAtStep(c.replay, step.index);
      for (const t of pos.onMap) assert.equal(t.at, 'elsewhere', `${c.caseData.id} entry ${step.timelineIndex} ${t.teamId}`);
    }
  }
});

test('a point placed by altitude says it is approximate, in the team row and in the marker title', () => {
  let seen = 0;
  for (const c of cases) {
    for (const step of c.replay.steps) {
      const pos = L.positionsAtStep(c.replay, step.index);
      const titles = new Map(L.markersFor(pos).filter((mk) => mk.teamId).map((mk) => [mk.teamId, mk.title]));
      for (const t of pos.onMap) {
        const byAltitude = !step.teamPlaces.find((x) => x.teamId === t.teamId).position.waypointId;
        assert.equal(t.approximate, byAltitude);
        assert.equal(/approximate/.test(t.text), byAltitude, t.text);
        assert.equal(/approximate/.test(titles.get(t.teamId)), byAltitude, titles.get(t.teamId));
        if (byAltitude) {
          seen++;
          // The figure is one the entry's own words hold (validateCase), so "placed by the account at N m" is true.
          const n = Math.round(t.altM);
          const words = JSON.stringify(c.caseData.timeline[step.timelineIndex]);
          assert.ok(words.includes(String(n)) || words.includes(n.toLocaleString('en-GB')), `${c.caseData.id} entry ${step.timelineIndex}: ${n} m`);
        }
      }
    }
  }
  // The fixture below makes sure the wording is exercised even if no shipped entry places a team by altitude.
  const route = { id: 'r', peakId: 'p', name: 'R', waypoints: [
    { id: 'bc', name: 'BC', kind: 'basecamp', lat: 27.9, lon: 87, altM: { min: 5000, max: 5000, typical: 5000 }, positionVerified: false },
    { id: 'top', name: 'TOP', kind: 'summit', lat: 27.98, lon: 87, altM: { min: 8000, max: 8000, typical: 8000 }, positionVerified: false }] };
  const src = [{ url: 'https://example.org/x', quote: 'reached 6,500 m' }];
  const caseData = {
    id: 'fx', title: 'Fixture', summary: 'Fixture.', peakId: 'p', routeId: 'r', dateRange: { from: '2030-05-01', to: '2030-05-01' }, outcome: 'mixed', utcOffsetMinutes: 0,
    teams: [{ id: 'a', label: 'Party', size: null, style: null, located: true, locatedNote: null }],
    timeline: [{ time: '2030-05-01', timeCertainty: 'reported', teamIds: ['a'], place: { waypointId: null, altM: 6500, description: 'On the route', certainty: 'stated', options: [] },
      teamPlaces: [{ teamId: 'a', at: 'entry-place', part: null, waypointId: null, altM: 6500, description: null, basis: 'reached 6,500 m' }], kind: 'movement', event: 'The party reaches 6,500 m.', sources: src, disputeAbout: [], disputeNote: null }],
    decisionPoints: [], weather: { summary: 'None.', sources: src }, factorsCitedBySources: [], lessonsCitedBySources: [], disputed: [], notFound: [], verification: { method: 'fixture' },
  };
  const rp = C.buildReplay(caseData, route, { id: 'p', name: 'P', lat: 27.98, lon: 87 });
  const pos = L.positionsAtStep(rp, 0);
  assert.equal(pos.onMap[0].text, `The account puts this team at the place of this entry: 6,500 m along the route (${L.APPROXIMATE_POINT}).`);
  assert.match(L.markersFor(pos).find((mk) => mk.teamId === 'a').title, /placed by the account at 6,500 m along the route \(placed by altitude on the line joining two waypoints; approximate\)/);
  assert.ok(seen >= 0);
});

test('the Disputed tag and the drawing agree', () => {
  const man = byId('manaslu-2012-september');
  // Manaslu entries 14, 15, 22: "Disputed: place" was beside a solid marker and "One place, as the account gives it".
  for (const tl of [14, 15, 22]) {
    const step = stepOf(man, tl);
    assert.ok(step.disputeAbout.includes('place'));
    const p = posOf(man, tl);
    assert.equal(p.place.disputed, true);
    const ev = marksOf(man, tl).filter((mk) => /^event/.test(mk.kind));
    assert.equal(ev.length, 1);
    assert.equal(ev[0].kind, 'event-disputed');
    assert.equal(ev[0].oneReading, true);
    assert.match(L.placeDrawnText(step), /^one place, drawn dashed \(the case marks the place as disputed\) at /);
  }
  // In every case: a place the case marks disputed is never drawn solid.
  for (const c of cases) {
    for (const step of c.replay.steps) {
      if (!step.disputeAbout.includes('place')) continue;
      for (const mk of L.markersFor(L.positionsAtStep(c.replay, step.index)).filter((x) => /^event/.test(x.kind))) assert.equal(mk.oneReading, true, `${c.caseData.id} entry ${step.timelineIndex}`);
    }
  }
  // A place given in more than one way without a place dispute is not called "accounts differ".
  for (const [id, tl] of [['everest-1996-may', 46], ['k2-2008-august', 15], ['k2-2008-august', 31], ['k2-2021-winter', 7]]) {
    const c = byId(id); const step = stepOf(c, tl);
    assert.equal(step.place.certainty, 'alternatives');
    assert.ok(!step.disputeAbout.includes('place'));
    assert.match(L.placeDrawnText(step), /^given in \d ways, not marked as disputed; /);
    for (const mk of marksOf(c, tl).filter((x) => x.kind === 'event-option')) assert.doesNotMatch(mk.title, /Accounts differ|One version/);
  }
  assert.match(L.placeDrawnText(stepOf(e96, 47)), /^accounts differ, 2 versions; /);
  // A time dispute beside a time that is itself reported or approximate is said on the chip.
  for (const [id, tl, text] of [['k2-2021-winter', 19, 'Time: reported; part disputed'], ['k2-2022-july-22', 33, 'Time: reported; part disputed'], ['k2-2021-winter', 30, 'Time: approximate; part disputed'], ['k2-2022-july-22', 15, 'Time: approximate; part disputed']]) {
    assert.equal(L.timeChipText(stepOf(byId(id), tl)), text, `${id} ${tl}`);
  }
  for (const c of cases) {
    for (const step of c.replay.steps) {
      const t = L.timeChipText(step);
      assert.equal(/disputed/.test(t), step.disputeAbout.includes('time'), `${c.caseData.id} entry ${step.timelineIndex}: ${t}`);
    }
  }
  // Everest 1996 entry 76: Camp 4 is where the two Sherpa returned to, not a version of the disputed high point.
  const p76 = posOf(e96, 76);
  assert.deepEqual(labels(p76), ['A/team-part']);
  assert.deepEqual(p76.place.parts.map((o) => o.drawn), [false, false]);
  assert.equal(p76.onMap[0].at, 'elsewhere');
});

test('the pinned line is short, names the entry, and has wording for a page with no map of its own', () => {
  let longest = 0;
  for (const c of cases) {
    for (const step of c.replay.steps) {
      const pos = L.positionsAtStep(c.replay, step.index);
      const cap = L.pinCaption(pos);
      assert.ok(cap.startsWith(`Entry ${step.index + 1}: `));
      longest = Math.max(longest, cap.length);
      const host = L.pinCaption(pos, { map: false });
      assert.doesNotMatch(host, /drawn|dashed|marker/, host);
      assert.doesNotMatch(L.placeDrawnText(step, { map: false }), /drawn|dashed|marker/);
    }
  }
  assert.ok(longest <= 96, `longest pinned line is ${longest} characters`);
  assert.match(L.HOST_MAP_NOTE, /It is not sent the place of this entry or the teams of this case/);
  assert.match(L.HOST_MAP_NOTE, /taken off the picture while Replay is open; if any team marker is still there, it belongs to the live sample scenario, not to this case/);
});

test('names in a text: a possessive stays with its role phrase', () => {
  assert.deepEqual(L.nameParts([{ text: 'By ' }, { text: 'the son', names: ['A Name'] }, { text: '\u2019s account, the rope was fixed.' }]),
    [{ text: 'By ' }, { text: 'the son\u2019s', names: ['A Name'] }, { text: ' account, the rope was fixed.' }]);
  assert.deepEqual(L.nameParts([{ text: 'the son', names: ['A Name'] }, { text: '\u2019s' }]), [{ text: 'the son\u2019s', names: ['A Name'] }]);
  const plain = [{ text: 'the son', names: ['A Name'] }, { text: ' said so.' }];
  assert.deepEqual(L.nameParts(plain), plain);
  // The words of the text are unchanged.
  const k21 = byId('k2-2021-winter');
  const shown = C.attachNames(k21.caseData, json('cases/names/k2-2021-winter.json'));
  for (const [i, it] of shown.timeline.entries()) assert.equal(L.nameParts(it.event).map((p) => p.text).join(''), k21.caseData.timeline[i].event);
  assert.ok(shown.timeline.some((it) => L.nameParts(it.event).some((p) => p.names && /\u2019s$/.test(p.text))), 'the K2 2021 texts have such a possessive');
});

test('the Show names choice is kept between visits', () => {
  const m = new Map();
  const storage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
  assert.equal(L.readShowNames(storage), null);
  assert.equal(L.writeShowNames(storage, false), true);
  assert.equal(L.readShowNames(storage), false);
  L.writeShowNames(storage, true);
  assert.equal(L.readShowNames(storage), true);
  assert.deepEqual([...m.keys()], [L.SHOW_NAMES_KEY]);
  assert.equal(L.readShowNames(null), null);
  assert.equal(L.readShowNames({ getItem() { throw new Error('blocked'); } }), null);
  assert.equal(L.writeShowNames({ setItem() { throw new Error('full'); } }, false), false);
});
