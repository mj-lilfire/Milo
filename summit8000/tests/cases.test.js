import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {
  validateCase, createCaseLoader, buildCaseIndex, buildReplay, positionForPlace, stepsAt, nextStep, prevStep,
  teamPositionAt, caseToPlanInput, parseCaseTime, HONESTY, WHAT_IF_NOTE, FLAGS, POSITION_BASIS,
  TIME_CERTAINTIES, ENTRY_KINDS,
} from '../core/cases.js';

const DATA = fileURLToPath(new URL('../data/', import.meta.url));
const readJson = async (rel) => JSON.parse(await readFile(DATA + rel, 'utf8'));
const clone = (o) => JSON.parse(JSON.stringify(o));

const peaks = await readJson('peaks.json');
const caseFiles = (await readdir(DATA + 'cases')).filter((f) => f.endsWith('.json') && f !== 'index.json').sort();
const real = await Promise.all(caseFiles.map(async (f) => {
  const caseData = await readJson('cases/' + f);
  const route = await readJson(`routes/${caseData.routeId}.json`);
  return { file: f, caseData, route, peak: peaks.find((p) => p.id === caseData.peakId) };
}));
const byId = (id) => real.find((r) => r.caseData.id === id);

// Synthetic case on a synthetic straight route, for exact checks. Not a real event.
const wp = (id, kind, lat, alt) => ({ id, name: id.toUpperCase(), kind, lat, lon: 87, altM: { min: alt, max: alt, typical: alt }, positionVerified: false });
const tRoute = {
  id: 'test-route', peakId: 'test-peak', name: 'Fixture',
  waypoints: [wp('bc', 'basecamp', 27.90, 5000), wp('c1', 'camp', 27.92, 6000), wp('c2', 'camp', 27.94, 7000), wp('ridge', 'feature', 27.96, 7600), wp('top', 'summit', 27.98, 8000)],
};
const tPeak = { id: 'test-peak', name: 'Test Peak', lat: 27.98, lon: 87 };
const src = [{ url: 'https://example.org/fixture', quote: 'synthetic fixture quote' }];
const entry = (time, teamIds, waypointId, altM, event, extra = {}) => ({
  time, timeCertainty: 'reported', teamIds, place: { waypointId, altM, description: 'fixture place' }, kind: 'movement', event, sources: src, ...extra,
});
const tCase = {
  id: 'test-case', title: 'Synthetic fixture case', peakId: 'test-peak', routeId: 'test-route',
  dateRange: { from: '2030-05-01', to: '2030-05-04' }, outcome: 'mixed', summary: 'Synthetic fixture, not a real event.',
  utcOffsetMinutes: 345,
  teams: [
    { id: 'alpha', label: 'Synthetic party of one', size: 1, style: null },
    { id: 'beta', label: 'Synthetic second party', size: null, style: 'fixture style' },
  ],
  timeline: [
    /* 0 */ entry('2030-05-01', ['alpha', 'beta'], 'bc', 5000, 'Both parties are at base camp.'),
    /* 1 */ entry('2030-05-02T16:00', ['alpha'], 'c2', 7000, 'Alpha reaches the second camp.'),
    /* 2 */ entry('2030-05-03T10:00', ['alpha'], 'ridge', 7600, 'Alpha is on the ridge.'),
    /* 3 */ entry('2030-05-03', ['alpha'], null, null, 'Alpha rests; the account does not say where.'),
    /* 4 */ entry('2030-05-03T02:00', ['alpha'], 'c2', 7000, 'Alpha leaves the second camp for the top.', { timeCertainty: 'approximate' }),
    /* 5 */ entry('2030-05-03T12:00', ['alpha'], 'top', 8000, 'Alpha stands on the top.', { timeCertainty: 'disputed', kind: 'outcome' }),
    /* 6 */ entry('2030-05-03T15:00', ['alpha'], null, 7300, 'Alpha is seen descending at about 7300 m.'),
    /* 7 */ entry('2030-05-03T15:30', ['beta'], null, 9500 - 600, 'Beta reports a height above the route.'),
    /* 8 */ entry('2030-05-04', [], 'bc', 5000, 'Snow falls at base camp.', { kind: 'weather' }),
  ],
  decisionPoints: [{ timelineIndex: 4, decision: 'Start at two in the morning.', informationAvailable: 'A clear sky.', alternativesInSources: null, sources: src }],
  weather: { summary: 'Fixture weather prose.', sources: src },
  factorsCitedBySources: [{ factor: 'fixture factor', sources: src }],
  lessonsCitedBySources: [{ lesson: 'fixture lesson', sources: src }],
  disputed: [
    { point: 'When Alpha stands on the top.', versions: [{ account: 'noon', sources: src }, { account: 'one o\'clock', sources: src }] },
    { point: 'Whether the weather forecast was seen.', versions: [{ account: 'yes', sources: src }] },
  ],
  notFound: ['Where Alpha rested on 3 May.', 'Any numeric wind record.'],
  verification: { method: 'synthetic', checkedBy: 'fixture' },
};
const tReplay = buildReplay(tCase, tRoute, tPeak);
const stepOfEntry = (replay, i) => replay.steps.find((s) => s.timelineIndex === i);

test('the six real cases validate, against their routes too', () => {
  assert.equal(real.length, 6);
  for (const { file, caseData, route } of real) {
    assert.deepEqual(validateCase(caseData), [], file);
    assert.deepEqual(validateCase(caseData, { route }), [], `${file} with route`);
    assert.equal(`${caseData.id}.json`, file);
  }
});

test('validateCase reports an entry without a source, wherever it is', () => {
  const paths = [
    (c) => { c.timeline[1].sources = []; return /^timeline\[1\]\.sources: no source/; },
    (c) => { delete c.timeline[2].sources; return /^timeline\[2\]\.sources: no source/; },
    (c) => { c.timeline[0].sources[0].quote = ' '; return /timeline\[0\]\.sources\[0\]\.quote/; },
    (c) => { c.decisionPoints[0].sources = []; return /^decisionPoints\[0\]\.sources: no source/; },
    (c) => { c.disputed[0].versions[1].sources = []; return /^disputed\[0\]\.versions\[1\]\.sources: no source/; },
    (c) => { c.factorsCitedBySources[0].sources = []; return /^factorsCitedBySources\[0\]\.sources: no source/; },
    (c) => { c.lessonsCitedBySources[0].sources = []; return /^lessonsCitedBySources\[0\]\.sources: no source/; },
    (c) => { c.weather.sources = []; return /^weather\.sources: no source/; },
  ];
  for (const mutate of paths) {
    const c = clone(tCase);
    const re = mutate(c);
    const errors = validateCase(c);
    assert.equal(errors.length, 1, errors.join(' | '));
    assert.match(errors[0], re);
  }
});

test('validateCase reports shape problems', () => {
  assert.deepEqual(validateCase(tCase), []);
  assert.deepEqual(validateCase(null), ['case: expected an object']);
  const bad = (mutate) => { const c = clone(tCase); mutate(c); return validateCase(c, { route: tRoute }).join(' | '); };
  assert.match(bad((c) => { c.timeline[1].time = '2030-02-30T10:00'; }), /timeline\[1\]\.time/);
  assert.match(bad((c) => { c.timeline[1].time = '2030-05-02T16:00Z'; }), /timeline\[1\]\.time/);
  assert.match(bad((c) => { c.timeline[1].timeCertainty = 'certain'; }), /timeCertainty/);
  assert.match(bad((c) => { c.timeline[1].kind = 'verdict'; }), /kind/);
  assert.match(bad((c) => { c.timeline[1].teamIds = ['gamma']; }), /unknown team "gamma"/);
  assert.match(bad((c) => { c.timeline[1].place.waypointId = 'c9'; }), /"c9" is not a waypoint of route "test-route"/);
  assert.match(bad((c) => { c.decisionPoints[0].timelineIndex = 99; }), /timelineIndex/);
  assert.match(bad((c) => { c.teams[1].id = 'alpha'; }), /duplicate id/);
  assert.match(bad((c) => { c.outcome = 'safe'; }), /outcome/);
  assert.match(bad((c) => { c.notFound = 'none'; }), /notFound/);
  assert.match(bad((c) => { c.dateRange.to = '2030-04-01'; }), /dateRange/);
  assert.match(bad((c) => { c.routeId = 'other-route'; }), /routeId/);
  assert.match(bad((c) => { c.sideNote = { summary: 'x' }; }), /sideNote\.sources: no source/);
});

test('loader reads the index and cases through injected readFile or fetch', async () => {
  const viaFile = createCaseLoader({ readFile: (p) => readFile(p, 'utf8'), baseUrl: DATA });
  const index = await viaFile.loadIndex();
  assert.equal(index.cases.length, 6);
  const first = await viaFile.loadCase(index.cases[0].id);
  assert.deepEqual(first.errors, []);
  assert.equal(first.caseData.id, index.cases[0].id);
  const full = await viaFile.loadCaseWithRoute('k2-2008-august');
  assert.deepEqual(full.errors, []);
  assert.equal(full.route.id, 'k2-abruzzi');
  assert.equal(full.peak.id, 'k2');

  const asked = [];
  const viaFetch = createCaseLoader({
    fetch: async (url) => { asked.push(url); return url.endsWith('missing.json') ? { ok: false, status: 404 } : { ok: true, json: async () => clone(tCase) }; },
    baseUrl: './data',
  });
  const got = await viaFetch.loadCase('test-case');
  assert.deepEqual(asked, ['./data/cases/test-case.json']);
  assert.deepEqual(got.errors, []);
  await assert.rejects(viaFetch.loadCase('missing'), /HTTP 404/);
  await assert.rejects(viaFetch.loadCase('../peaks'), /invalid case id/);
  assert.throws(() => createCaseLoader({}), /provide fetch or readFile/);
});

test('data/cases/index.json is what buildCaseIndex makes from the six files', async () => {
  const index = await readJson('cases/index.json');
  assert.deepEqual(index, buildCaseIndex(real.map((r) => r.caseData)));
  for (const e of index.cases) {
    assert.deepEqual(Object.keys(e), ['id', 'title', 'peakId', 'routeId', 'outcome', 'dateRange', 'file']);
    assert.ok(caseFiles.includes(e.file));
  }
});

test('every real case builds a replay; steps keep every entry and its sources', () => {
  for (const { file, caseData, route, peak } of real) {
    const r = buildReplay(caseData, route, peak);
    assert.equal(r.steps.length, caseData.timeline.length, file);
    assert.deepEqual(r.steps.map((s) => s.timelineIndex).sort((a, b) => a - b), caseData.timeline.map((_, i) => i), file);
    r.steps.forEach((s, i) => {
      const e = caseData.timeline[s.timelineIndex];
      assert.equal(s.index, i);
      assert.equal(s.time, e.time);
      assert.equal(s.timeCertainty, e.timeCertainty);
      assert.ok(TIME_CERTAINTIES.includes(s.timeCertainty));
      assert.ok(ENTRY_KINDS.includes(s.kind));
      assert.equal(s.event, e.event);
      assert.ok(s.sources.length >= 1 && s.sources.every((x) => x.url && x.quote), `${file} step ${i} sources`);
      assert.deepEqual(s.teams.map((t) => t.id), e.teamIds);
      assert.ok(s.teams.every((t) => t.label.length > 0));
    });
    assert.deepEqual(r.notKnown.items, caseData.notFound, file);
    assert.ok(r.notKnown.items.length > 0, file);
    assert.equal(r.honesty, HONESTY);
    assert.equal(r.disputed.length, caseData.disputed.length);
    assert.equal(r.tracks.length, caseData.teams.length);
  }
});

test('step ordering: days in order, timed entries in time order, date-only entries by place in the account', () => {
  for (const { file, caseData, route, peak } of real) {
    const { steps } = buildReplay(caseData, route, peak);
    for (let i = 1; i < steps.length; i++) assert.ok(steps[i - 1].localDate <= steps[i].localDate, `${file} step ${i} day order`);
    const timed = steps.filter((s) => s.timePrecision === 'minute');
    for (let i = 1; i < timed.length; i++) assert.ok(timed[i - 1].timeMs <= timed[i].timeMs, `${file} timed order`);
    for (const s of steps) {
      assert.equal(s.timePrecision, s.time.length === 10 ? 'day' : 'minute');
      assert.equal(s.timeUtc === null, s.timePrecision === 'day');
      assert.match(s.orderBasis, s.timePrecision === 'day' ? /date only/ : /time of day/);
    }
  }
  // Fixture: entry 4 (02:00) is filed after entries 2 (10:00) and 3 (date only) of the same day.
  assert.deepEqual(tReplay.steps.map((s) => s.timelineIndex), [0, 1, 4, 3, 2, 5, 6, 7, 8]);
  const s = stepOfEntry(tReplay, 1);
  assert.equal(s.timeUtc, '2030-05-02T10:15:00.000Z'); // 16:00 at UTC+5:45
  assert.equal(stepOfEntry(tReplay, 0).timeEndMs - stepOfEntry(tReplay, 0).timeMs, 86400000 - 1);
});

test('positions: waypoint, altitude along the route line, or none', () => {
  const atWp = stepOfEntry(tReplay, 1);
  assert.equal(atWp.positionBasis, 'route waypoint');
  assert.equal(atWp.position.waypointId, 'c2');
  assert.equal(atWp.position.lat, 27.94);
  assert.equal(atWp.position.positionVerified, false);
  assert.equal(atWp.position.approximate, true);

  const byAlt = stepOfEntry(tReplay, 6); // 7300 m, half way from c2 (7000) to ridge (7600)
  assert.equal(byAlt.positionBasis, 'altitude along the route line, approximate');
  assert.equal(POSITION_BASIS.altitude, 'altitude along the route line, approximate');
  assert.equal(byAlt.position.waypointId, null);
  assert.ok(Math.abs(byAlt.position.lat - 27.95) < 1e-9);
  assert.equal(byAlt.position.altM, 7300);
  assert.deepEqual(byAlt.position.betweenWaypointIds, ['c2', 'ridge']);
  assert.equal(byAlt.position.approximate, true);

  const nowhere = stepOfEntry(tReplay, 3);
  assert.equal(nowhere.position, null);
  assert.equal(nowhere.positionBasis, null);
  assert.match(nowhere.noPositionReason, /no route waypoint and gives no altitude/);
  const above = stepOfEntry(tReplay, 7);
  assert.equal(above.position, null);
  assert.match(above.noPositionReason, /outside the altitudes of the route waypoints/);

  // An altitude that fits two stretches of a route that dips is not placed.
  const dip = clone(tRoute);
  dip.waypoints[2].altM = { min: 5500, max: 5500, typical: 5500 };
  const amb = positionForPlace({ waypointId: null, altM: 5800, description: 'x' }, dip, tPeak);
  assert.equal(amb.position, null);
  assert.match(amb.noPositionReason, /more than one stretch/);
  assert.match(positionForPlace({ waypointId: 'c9', altM: 6000, description: 'x' }, tRoute, tPeak).noPositionReason, /not on route/);
});

test('real cases: a step has a position only where the entry names a waypoint or a usable altitude', () => {
  let placedByAltitude = 0;
  let unplaced = 0;
  for (const { file, caseData, route, peak } of real) {
    const ids = new Set(route.waypoints.map((w) => w.id));
    const r = buildReplay(caseData, route, peak);
    for (const s of r.steps) {
      const place = caseData.timeline[s.timelineIndex].place;
      if (place.waypointId !== null) {
        assert.ok(ids.has(place.waypointId), `${file}: ${place.waypointId}`);
        assert.equal(s.positionBasis, POSITION_BASIS.waypoint);
        const w = route.waypoints.find((x) => x.id === place.waypointId);
        assert.equal(s.position.lat, w.lat);
        assert.equal(s.position.lon, w.lon);
      } else if (place.altM === null) {
        assert.equal(s.position, null, `${file} step ${s.index} has no place in the account`);
        assert.ok(s.noPositionReason);
        unplaced++;
      } else if (s.position) {
        assert.equal(s.positionBasis, POSITION_BASIS.altitude);
        assert.equal(s.position.approximate, true);
        assert.equal(s.position.altM, place.altM);
        const [a, b] = s.position.betweenWaypointIds.map((id) => route.waypoints.find((x) => x.id === id));
        assert.ok(s.position.lat >= Math.min(a.lat, b.lat) - 1e-12 && s.position.lat <= Math.max(a.lat, b.lat) + 1e-12);
        placedByAltitude++;
      } else {
        assert.ok(s.noPositionReason);
        unplaced++;
      }
      if (s.position) assert.equal(s.position.positionVerified, false, 'no camp position is verified at present');
    }
    assert.equal(r.notKnown.stepsWithoutPosition, r.steps.filter((s) => !s.position).length);
  }
  assert.ok(placedByAltitude > 0);
  assert.ok(unplaced > 0);
});

test('team tracks use only the team\'s own entries and never bridge an unplaced entry', () => {
  const alpha = tReplay.tracks.find((t) => t.teamId === 'alpha');
  const beta = tReplay.tracks.find((t) => t.teamId === 'beta');
  assert.deepEqual(alpha.points.map((p) => tReplay.steps[p.stepIndex].timelineIndex), [0, 1, 4, 2, 5, 6]);
  assert.deepEqual(beta.points.map((p) => tReplay.steps[p.stepIndex].timelineIndex), [0]);
  assert.ok(alpha.points.every((p) => p.estimated === false));
  assert.equal(alpha.membersMayBeApart, false);
  assert.equal(beta.membersMayBeApart, true);
  assert.deepEqual(alpha.unpositionedStepIndexes.map((i) => tReplay.steps[i].timelineIndex), [3]);

  const seg = (a, b) => alpha.segments.find((g) => tReplay.steps[g.fromStepIndex].timelineIndex === a && tReplay.steps[g.toStepIndex].timelineIndex === b);
  assert.ok(alpha.segments.every((g) => g.estimated === true));
  assert.equal(seg(0, 1).canInterpolate, false);
  assert.match(seg(0, 1).noInterpolationReason, /no time of day/);
  assert.equal(seg(1, 4).canInterpolate, true);
  assert.equal(seg(4, 2).canInterpolate, false); // entry 3, with no position, lies between
  assert.match(seg(4, 2).noInterpolationReason, /has no position in the account/);
  assert.equal(seg(2, 5).canInterpolate, true);
  assert.deepEqual(seg(2, 5).timeCertaintyOfEnds, ['reported', 'disputed']);

  for (const { caseData, route, peak } of real) {
    const r = buildReplay(caseData, route, peak);
    for (const t of r.tracks) {
      for (const p of t.points) {
        const s = r.steps[p.stepIndex];
        assert.ok(s.teamIds.includes(t.teamId));
        assert.ok(s.position);
        assert.equal(p.estimated, false);
      }
      for (const g of t.segments) {
        assert.equal(g.estimated, true);
        const between = t.ownStepIndexes.filter((i) => i > g.fromStepIndex && i < g.toStepIndex);
        if (between.length) assert.equal(g.canInterpolate, false);
        if (g.canInterpolate) {
          assert.ok(g.toTimeMs > g.fromTimeMs);
          assert.equal(r.steps[g.fromStepIndex].timePrecision, 'minute');
          assert.equal(r.steps[g.toStepIndex].timePrecision, 'minute');
        } else assert.ok(g.noInterpolationReason);
      }
    }
  }
});

test('teamPositionAt gives stated points, and an estimate only when asked and only where allowed', () => {
  const exact = teamPositionAt(tReplay, 'alpha', '2030-05-03T10:00');
  assert.equal(tReplay.steps[exact.stated.stepIndex].timelineIndex, 2);
  assert.equal(exact.estimated, null);

  const mid = teamPositionAt(tReplay, 'alpha', '2030-05-03T11:00'); // ridge 10:00 -> top 12:00
  assert.equal(mid.stated, null);
  assert.equal(mid.estimated, null);
  assert.equal(mid.noEstimateReason, 'interpolation not requested');
  assert.equal(tReplay.steps[mid.lastStated.stepIndex].timelineIndex, 2);
  assert.equal(tReplay.steps[mid.nextStated.stepIndex].timelineIndex, 5);

  const est = teamPositionAt(tReplay, 'alpha', '2030-05-03T11:00', { interpolate: true });
  assert.equal(est.estimated.estimated, true);
  assert.match(est.estimated.positionBasis, /estimated/);
  assert.ok(Math.abs(est.estimated.lat - 27.97) < 1e-9);
  assert.equal(est.estimated.altM, null);
  assert.deepEqual(est.estimated.timeCertaintyOfEnds, ['reported', 'disputed']);

  // Between the 02:00 start and the 10:00 ridge entry lies an entry with no position: nothing is invented.
  const gap = teamPositionAt(tReplay, 'alpha', '2030-05-03T06:00', { interpolate: true });
  assert.equal(gap.estimated, null);
  assert.match(gap.noEstimateReason, /has no position in the account/);
  const after = teamPositionAt(tReplay, 'beta', '2030-05-03T18:00', { interpolate: true });
  assert.equal(after.estimated, null);
  assert.match(after.noEstimateReason, /after the last entry/);
  assert.throws(() => teamPositionAt(tReplay, 'gamma', '2030-05-03T06:00'), /unknown team/);

  // UTC instants and case-local strings agree (UTC+5:45).
  const utc = teamPositionAt(tReplay, 'alpha', '2030-05-03T04:15:00Z');
  assert.equal(tReplay.steps[utc.stated.stepIndex].timelineIndex, 2);
});

test('stepsAt, nextStep and prevStep', () => {
  const at = stepsAt(tReplay, '2030-05-03T10:00');
  assert.deepEqual(at.reached.map((s) => s.timelineIndex), [0, 1, 4, 3, 2]); // date-only entry 3 precedes a reached timed step
  assert.equal(at.current.timelineIndex, 2);
  assert.deepEqual(at.atTime.map((s) => s.timelineIndex), [2]);
  assert.equal(at.upcoming.timelineIndex, 5);

  const early = stepsAt(tReplay, '2030-05-03T01:00');
  assert.deepEqual(early.reached.map((s) => s.timelineIndex), [0, 1]);
  assert.deepEqual(early.sameDayTimeNotStated.map((s) => s.timelineIndex), [3]);
  assert.equal(early.upcoming.timelineIndex, 4);

  const wholeDay = stepsAt(tReplay, '2030-05-03');
  assert.equal(wholeDay.wholeDay, true);
  assert.deepEqual(wholeDay.atTime.map((s) => s.timelineIndex), [4, 3, 2, 5, 6, 7]);
  assert.equal(stepsAt(tReplay, '2030-04-01').current, null);
  assert.equal(stepsAt(tReplay, '2030-04-01').upcoming.timelineIndex, 0);
  assert.equal(stepsAt(tReplay, tReplay.steps[4].timeMs).current.index, 4);
  assert.throws(() => stepsAt(tReplay, 'noon'), /invalid time/);
  assert.throws(() => stepsAt(tReplay, '2030-05-03T10:00:00'), /invalid time/); // no zone, not the case-local form

  assert.equal(nextStep(tReplay, null).index, 0);
  assert.equal(nextStep(tReplay, 0).index, 1);
  assert.equal(nextStep(tReplay, tReplay.steps[3]).index, 4);
  assert.equal(nextStep(tReplay, tReplay.steps.length - 1), null);
  assert.equal(prevStep(tReplay, 0), null);
  assert.equal(prevStep(tReplay, tReplay.steps[5]).index, 4);

  for (const { caseData, route, peak } of real) {
    const r = buildReplay(caseData, route, peak);
    let n = 0;
    for (let s = nextStep(r, null); s; s = nextStep(r, s)) n++;
    assert.equal(n, r.steps.length);
    assert.equal(stepsAt(r, caseData.dateRange.to).reached.length, r.steps.length);
  }
});

test('decision points link to their steps', () => {
  const d = tReplay.decisionPoints[0];
  assert.equal(tReplay.steps[d.stepIndex].timelineIndex, 4);
  assert.deepEqual(tReplay.steps[d.stepIndex].decisionPointIndexes, [0]);
  assert.match(d.alternativesNote, /no alternative/);
  for (const { caseData, route, peak } of real) {
    const r = buildReplay(caseData, route, peak);
    assert.equal(r.decisionPoints.length, caseData.decisionPoints.length);
    r.decisionPoints.forEach((dp, i) => {
      assert.equal(r.steps[dp.stepIndex].timelineIndex, caseData.decisionPoints[i].timelineIndex);
      assert.ok(r.steps[dp.stepIndex].decisionPointIndexes.includes(i));
      assert.equal(dp.decision, caseData.decisionPoints[i].decision);
      assert.ok(dp.sources.length >= 1);
    });
  }
});

test('disputed points keep every version and link to steps only where the wording singles one out', () => {
  const [when, forecast] = tReplay.disputed;
  assert.deepEqual(when.stepIndexes.map((i) => tReplay.steps[i].timelineIndex), [5]);
  assert.match(when.links[0].basis, /automatic/);
  assert.match(when.links[0].basis, /may be wrong/);
  assert.deepEqual(stepOfEntry(tReplay, 5).disputedIndexes, [0]);
  assert.deepEqual(forecast.stepIndexes, []);
  assert.match(forecast.linkNote, /Not linked/);
  assert.equal(when.versions.length, 2);
  assert.deepEqual(tReplay.stepsWithDisputedTime.map((i) => tReplay.steps[i].timelineIndex), [5]);

  let linked = 0;
  for (const { caseData, route, peak } of real) {
    const r = buildReplay(caseData, route, peak);
    r.disputed.forEach((d, i) => {
      assert.deepEqual(d.versions, caseData.disputed[i].versions);
      assert.ok(d.stepIndexes.length <= 3);
      for (const l of d.links) {
        assert.ok(r.steps[l.stepIndex].disputedIndexes.includes(i));
        assert.ok(l.sharedWords.length >= 2);
        if (/^(when|time|start time|date)\b/i.test(d.point)) assert.equal(r.steps[l.stepIndex].timeCertainty, 'disputed');
        linked++;
      }
    });
    assert.deepEqual(r.stepsWithDisputedTime, r.steps.filter((s) => s.timeCertainty === 'disputed').map((s) => s.index));
  }
  assert.ok(linked > 0);
  const e96 = buildReplay(byId('everest-1996-may').caseData, byId('everest-1996-may').route, byId('everest-1996-may').peak);
  const storm = e96.disputed.find((d) => d.point === 'When the storm arrived.');
  assert.equal(storm.stepIndexes.length, 1);
  assert.match(e96.steps[storm.stepIndexes[0]].event, /^The storm arrives/);
});

test('buildReplay refuses an invalid case or the wrong route or peak', () => {
  const c = clone(tCase);
  c.timeline[0].sources = [];
  assert.throws(() => buildReplay(c, tRoute, tPeak), (e) => /invalid case/.test(e.message) && e.errors.length === 1);
  assert.throws(() => buildReplay(tCase, { ...tRoute, id: 'other' }, tPeak), /is on route "test-route"/);
  assert.throws(() => buildReplay(tCase, tRoute, { ...tPeak, id: 'other' }), /is on peak "test-peak"/);
});

test('honesty constants cover what a view must show', () => {
  const text = (id) => HONESTY.find((h) => h.id === id).text;
  assert.match(text('reconstruction'), /reconstruction from published accounts, mostly secondary sources/);
  assert.match(text('times'), /reported, approximate or disputed/);
  assert.match(text('disputed'), /shown as disputed/);
  assert.match(text('lessons'), /stated by the cited sources/);
  assert.match(text('lessons'), /not the tool's judgement/);
  assert.match(text('what-if'), /simulator's output under a different input/);
  assert.match(text('what-if'), /not a claim about what would have happened/);
  assert.match(text('roles'), /by role/);
  assert.match(text('positions'), /no position is shown/);
  assert.equal(WHAT_IF_NOTE, text('what-if'));
  assert.ok(Object.isFrozen(HONESTY) && HONESTY.every(Object.isFrozen));
  assert.ok(FLAGS.some((f) => /oxygen: null .* means "not filled"/.test(f)));
  const all = [...HONESTY.map((h) => h.text), ...FLAGS].join(' ');
  assert.doesNotMatch(all, /\b(safe|recommended|go\/no-go)\b/i);
});

test('caseToPlanInput fills what the case states and lists the rest', () => {
  const r = caseToPlanInput(tCase, tRoute, tPeak, 'alpha');
  const p = r.planInput;
  assert.deepEqual(Object.keys(p), ['route', 'peak', 'startDate', 'utcOffsetMinutes', 'itinerary', 'summitPush', 'team', 'weatherSeries', 'thresholdKmh']);
  assert.equal(p.route, tRoute);
  assert.equal(p.peak, tPeak);
  assert.equal(p.startDate, '2030-05-01');
  assert.equal(p.utcOffsetMinutes, 345);
  assert.deepEqual(p.summitPush, { fromWaypointId: 'c2', startTimeLocal: '02:00', turnaroundTimeLocal: null, dayIndex: 2 });
  assert.equal(p.itinerary.length, 3);
  assert.deepEqual(p.itinerary.map((d) => d.highWaypointId), ['bc', 'c2', 'top']);
  assert.deepEqual(p.itinerary.map((d) => d.sleepWaypointId), [null, 'c2', null]); // day 1 ends and day 2 begins at c2
  assert.ok(p.itinerary.every((d) => typeof d.note === 'string' && d.note.length > 0));
  assert.deepEqual(p.team, [{ id: 'alpha', label: 'Synthetic party of one', residenceAltM: null, priorAcclimatisation: null, oxygen: null }]);
  assert.equal(p.weatherSeries, null);
  assert.equal(p.thresholdKmh, null);

  const left = r.leftToUser.map((l) => l.field);
  for (const f of ['summitPush.turnaroundTimeLocal', 'team[0].residenceAltM', 'team[0].priorAcclimatisation', 'team[0].oxygen', 'weatherSeries', 'thresholdKmh', 'itinerary[].sleepWaypointId']) {
    assert.ok(left.includes(f), `${f} must be left to the user`);
  }
  assert.ok(!left.includes('summitPush.startTimeLocal'));
  assert.ok(r.leftToUser.every((l) => l.reason.length > 0));
  assert.match(r.leftToUser.find((l) => l.field === 'team[0].oxygen').reason, /not in the case/);
  const start = r.stated.find((s) => s.field === 'summitPush.startTimeLocal');
  assert.equal(start.timelineIndex, 4);
  assert.equal(start.timeCertainty, 'approximate');
  assert.ok(r.caveats.some((c) => /marked "approximate"/.test(c)));
  assert.equal(r.whatIfNote, WHAT_IF_NOTE);
  assert.equal(r.context.reachedSummitInCase, true);
  assert.equal(r.context.weatherSummary, 'Fixture weather prose.');

  // A team the case never places high gets no summit day at all.
  const b = caseToPlanInput(tCase, tRoute, tPeak, 'beta');
  assert.deepEqual(b.planInput.summitPush, { fromWaypointId: null, startTimeLocal: null, turnaroundTimeLocal: null, dayIndex: null });
  assert.deepEqual(b.planInput.itinerary, []);
  for (const f of ['itinerary', 'summitPush.fromWaypointId', 'summitPush.startTimeLocal', 'summitPush.dayIndex']) assert.ok(b.leftToUser.some((l) => l.field === f), f);
  assert.match(b.leftToUser.find((l) => l.field === 'team[0].oxygen').reason, /null here means not filled/);
  assert.throws(() => caseToPlanInput(tCase, tRoute, tPeak, 'gamma'), /no team "gamma"/);

  // Departure wording without a time of day is not turned into a start time.
  const c = clone(tCase);
  c.timeline[4].time = '2030-05-03';
  const noTime = caseToPlanInput(c, tRoute, tPeak, 'alpha');
  assert.equal(noTime.planInput.summitPush.startTimeLocal, null);
  assert.equal(noTime.planInput.summitPush.fromWaypointId, null);
  assert.equal(noTime.planInput.summitPush.dayIndex, 2); // still on the summit that day
  assert.ok(noTime.leftToUser.some((l) => l.field === 'summitPush.startTimeLocal'));
  // A timed camp entry without departure wording is not one either.
  const d = clone(tCase);
  d.timeline[4].event = 'Alpha is at the second camp in strong wind.';
  assert.equal(caseToPlanInput(d, tRoute, tPeak, 'alpha').planInput.summitPush.startTimeLocal, null);
});

test('caseToPlanInput on every team of every real case never fills what the case lacks', () => {
  let withStart = 0;
  for (const { file, caseData, route, peak } of real) {
    for (const team of caseData.teams) {
      const r = caseToPlanInput(caseData, route, peak, team.id);
      const p = r.planInput;
      const where = `${file} ${team.id}`;
      assert.equal(p.summitPush.turnaroundTimeLocal, null, where);
      assert.equal(p.weatherSeries, null, where);
      assert.equal(p.thresholdKmh, null, where);
      assert.deepEqual(p.team, [{ id: team.id, label: team.label, residenceAltM: null, priorAcclimatisation: null, oxygen: null }], where);
      assert.equal(p.utcOffsetMinutes, caseData.utcOffsetMinutes);
      const left = new Set(r.leftToUser.map((l) => l.field));
      for (const f of ['summitPush.turnaroundTimeLocal', 'team[0].residenceAltM', 'team[0].priorAcclimatisation', 'team[0].oxygen', 'weatherSeries', 'thresholdKmh']) assert.ok(left.has(f), `${where} ${f}`);
      for (const k of ['fromWaypointId', 'startTimeLocal', 'dayIndex']) {
        assert.equal(p.summitPush[k] === null, left.has(`summitPush.${k}`), `${where} summitPush.${k} is either filled or listed`);
      }
      if (p.summitPush.startTimeLocal !== null) {
        withStart++;
        const st = r.stated.find((s) => s.field === 'summitPush.startTimeLocal');
        const e = caseData.timeline[st.timelineIndex];
        assert.ok(e.teamIds.includes(team.id), where);
        assert.equal(e.time.slice(11), p.summitPush.startTimeLocal, where);
        assert.equal(e.place.waypointId, p.summitPush.fromWaypointId, where);
        assert.match(e.event, /\b(leaves?|left|starts?|started|sets? (off|out)|depart)/i, where);
      }
      if (p.itinerary.length) {
        assert.equal(p.itinerary.length, r.planInput.summitPush.dayIndex === null ? p.itinerary.length : Math.max(p.itinerary.length, p.summitPush.dayIndex + 1));
        assert.ok(p.summitPush.dayIndex < p.itinerary.length, where);
        const ids = new Set(route.waypoints.map((w) => w.id));
        for (const d of p.itinerary) {
          assert.ok(d.highWaypointId === null || ids.has(d.highWaypointId));
          assert.ok(d.sleepWaypointId === null || ids.has(d.sleepWaypointId));
        }
      } else assert.ok(left.has('itinerary'), where);
    }
  }
  assert.ok(withStart >= 5);

  // Everest 1996: the turnaround time is a disputed point, so it is pointed to, not filled.
  const e = byId('everest-1996-may');
  const ac = caseToPlanInput(e.caseData, e.route, e.peak, 'adventure-consultants');
  assert.deepEqual(ac.planInput.summitPush, { fromWaypointId: 'c4', startTimeLocal: '23:30', turnaroundTimeLocal: null, dayIndex: 30 });
  assert.ok(ac.caveats.some((c) => /23:30 is marked "disputed"/.test(c)));
  assert.match(ac.leftToUser.find((l) => l.field === 'summitPush.turnaroundTimeLocal').reason, /disputed point/);
  assert.ok(ac.context.turnaroundMentions.disputedIndexes.length >= 1);
});

test('parseCaseTime accepts only the two case-local forms', () => {
  assert.deepEqual(parseCaseTime('1996-05-10'), { date: '1996-05-10', precision: 'day', localMs: Date.UTC(1996, 4, 10), minutesOfDay: null });
  assert.equal(parseCaseTime('1996-05-10T23:30').minutesOfDay, 23 * 60 + 30);
  for (const bad of ['1996-5-10', '1996-05-10T24:00', '1996-02-30', '1996-05-10T23:30:00', '', null, 5]) assert.equal(parseCaseTime(bad), null);
});

test('core/cases.js has no node: imports', async () => {
  const text = await readFile(fileURLToPath(new URL('../core/cases.js', import.meta.url)), 'utf8');
  assert.doesNotMatch(text, /from\s+['"]node:/);
});
