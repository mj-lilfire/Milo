import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {
  validateCase, validateNames, attachNames, namesIn, createCaseLoader, buildCaseIndex, buildReplay, positionForPlace, stepsAt, nextStep, prevStep,
  teamPositionAt, caseToPlanInput, parseCaseTime, HONESTY, WHAT_IF_NOTE, FLAGS, POSITION_BASIS,
  TIME_CERTAINTIES, ENTRY_KINDS, PLACE_CERTAINTIES, TEAM_PLACE_AT, DISPUTE_ABOUT, NO_SINGLE_PLACE, TEAM_NOT_PLACED,
  UNQUOTED_SITES,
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
const namesOf = Object.fromEntries(await Promise.all(real.map(async (r) => [r.caseData.id, await readJson(`cases/names/${r.caseData.id}.json`)])));

// Words of the case texts that are also part of somebody's name in a names file (a place, a team, a month).
const NOT_A_NAME = new Set(['Sherpa']);

// Synthetic case on a synthetic straight route, for exact checks. Not a real event.
const wp = (id, kind, lat, alt) => ({ id, name: id.toUpperCase(), kind, lat, lon: 87, altM: { min: alt, max: alt, typical: alt }, positionVerified: false });
const tRoute = {
  id: 'test-route', peakId: 'test-peak', name: 'Fixture',
  waypoints: [wp('bc', 'basecamp', 27.90, 5000), wp('c1', 'camp', 27.92, 6000), wp('c2', 'camp', 27.94, 7000), wp('ridge', 'feature', 27.96, 7600), wp('top', 'summit', 27.98, 8000)],
};
const tPeak = { id: 'test-peak', name: 'Test Peak', lat: 27.98, lon: 87 };
const src = [{ url: 'https://example.org/fixture', quote: 'synthetic fixture quote' }];
// One stated place where the fixture gives a waypoint or a height, with every listed team at it;
// no place at all otherwise. Tests that need a span, alternatives or a team elsewhere change a clone.
const entry = (time, teamIds, waypointId, altM, event, extra = {}) => {
  const given = waypointId !== null || altM !== null;
  const disputed = extra.timeCertainty === 'disputed';
  return {
    time, timeCertainty: 'reported', teamIds,
    place: { waypointId, altM, description: altM === null ? 'fixture place' : `fixture place at ${altM} m`, certainty: given ? 'stated' : 'not-stated', options: [] },
    teamPlaces: teamIds.map((teamId) => (given
      ? { teamId, at: 'entry-place', part: null, waypointId, altM, description: null, basis: 'synthetic basis words' }
      : { teamId, at: 'not-stated', part: null, waypointId: null, altM: null, description: null, basis: null })),
    kind: 'movement', event, sources: src,
    disputeAbout: disputed ? ['time'] : [], disputeNote: disputed ? 'Noon in one account, one o\'clock in another.' : null,
    ...extra,
  };
};
const tCase = {
  id: 'test-case', title: 'Synthetic fixture case', peakId: 'test-peak', routeId: 'test-route',
  dateRange: { from: '2030-05-01', to: '2030-05-04' }, outcome: 'mixed', summary: 'Synthetic fixture, not a real event.',
  utcOffsetMinutes: 345,
  teams: [
    { id: 'alpha', label: 'Synthetic party of one', size: 1, style: null, located: true, locatedNote: null },
    { id: 'beta', label: 'Synthetic second party', size: null, style: 'fixture style', located: true, locatedNote: null },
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
    (c) => { c.timeline[0].sources[0].quote = ' '; return /^timeline\[0\]\.sources\[0\]: quote: expected non-empty/; },
    (c) => { delete c.timeline[0].sources[0].quote; return /^timeline\[0\]\.sources\[0\]: expected either quote or usedFor/; },
    (c) => { c.timeline[0].sources[0].usedFor = 'the date'; return /^timeline\[0\]\.sources\[0\]: expected either quote or usedFor/; },
    // A page of a site this project does not quote carries a note in our own words.
    (c) => { c.timeline[0].sources[0].url = 'https://explorersweb.com/page/'; return /^timeline\[0\]\.sources\[0\]: this site is not quoted/; },
    (c) => { c.timeline[0].sources = [{ url: 'https://explorersweb.com/page/', usedFor: 'the date' }]; c.timeline[1].sources = []; return /^timeline\[1\]\.sources: no source/; },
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

test('validateCase checks the curated place, team-place and dispute fields', () => {
  const bad = (mutate) => { const c = clone(tCase); mutate(c); return validateCase(c, { route: tRoute }).join(' | '); };
  const opt = (over = {}) => ({ role: null, waypointId: 'c1', altM: null, altRangeM: null, description: 'one version', basis: 'words', ...over });
  // teams
  assert.match(bad((c) => { delete c.teams[0].located; }), /teams\[0\]\.located: expected true or false/);
  assert.match(bad((c) => { c.teams[1].located = false; }), /teams\[1\]\.locatedNote: a team that is not located needs a note/);
  assert.equal(bad((c) => { c.teams[1].located = false; c.teams[1].locatedNote = 'Several separate parties.'; }), '');
  // place certainty and options
  assert.match(bad((c) => { c.timeline[1].place.certainty = 'likely'; }), /place\.certainty: expected one of stated, span, alternatives, relative, not-stated/);
  assert.match(bad((c) => { c.timeline[1].place.certainty = 'alternatives'; }), /place\.options: a place marked "alternatives" needs at least one option/);
  assert.match(bad((c) => { c.timeline[1].place.options = [opt()]; }), /only a span or alternatives has options; this place is "stated"/);
  assert.match(bad((c) => { delete c.timeline[1].place.options; }), /place\.options: expected an array/);
  const withOpt = (o) => (c) => { c.timeline[1].place.certainty = 'span'; c.timeline[1].place.options = [o]; };
  assert.equal(bad(withOpt(opt({ role: 'from' }))), '');
  assert.equal(bad(withOpt(opt({ waypointId: null, altRangeM: { min: 6000, max: 6400 }, basis: null }))), '');
  assert.match(bad(withOpt(opt({ role: 'via' }))), /options\[0\]\.role/);
  assert.match(bad(withOpt(opt({ waypointId: 'c9' }))), /options\[0\]\.waypointId: "c9" is not a waypoint/);
  assert.match(bad(withOpt(opt({ altRangeM: { min: 7000, max: 6000 } }))), /options\[0\]\.altRangeM/);
  assert.match(bad(withOpt(opt({ description: '' }))), /options\[0\]\.description/);
  // team places: one per team, in order; a basis for a placed team; nothing on a team that is not placed
  assert.match(bad((c) => { c.timeline[0].teamPlaces.pop(); }), /timeline\[0\]\.teamPlaces: expected exactly one item per team in teamIds, in the same order/);
  assert.match(bad((c) => { c.timeline[0].teamPlaces.reverse(); }), /teamPlaces: expected exactly one item per team/);
  assert.match(bad((c) => { delete c.timeline[1].teamPlaces; }), /teamPlaces: expected an array/);
  assert.match(bad((c) => { c.timeline[1].teamPlaces[0].at = 'nearby'; }), /teamPlaces\[0\]\.at: expected one of entry-place, elsewhere, not-stated/);
  assert.match(bad((c) => { c.timeline[1].teamPlaces[0].basis = null; }), /teamPlaces\[0\]\.basis: a placed team needs the words of the account/);
  assert.match(bad((c) => { c.timeline[1].teamPlaces[0].at = 'not-stated'; }), /a team the account does not place carries no waypoint, altitude or basis/);
  assert.match(bad((c) => { c.timeline[1].teamPlaces[0].waypointId = 'c9'; }), /teamPlaces\[0\]\.waypointId: "c9" is not a waypoint/);
  assert.match(bad((c) => { c.timeline[1].teamPlaces[0].part = ''; }), /teamPlaces\[0\]\.part/);
  assert.equal(bad((c) => { Object.assign(c.timeline[1].teamPlaces[0], { at: 'elsewhere', part: 'one member', waypointId: 'c1', altM: null }); }), '');
  // disputes
  assert.match(bad((c) => { c.timeline[1].disputeAbout = ['blame']; }), /disputeAbout: expected an array of time, place, event, outcome/);
  assert.match(bad((c) => { c.timeline[1].disputeAbout = ['place']; }), /disputeNote: a disputed entry needs a note on what differs/);
  assert.match(bad((c) => { c.timeline[1].disputeNote = 'x differs'; }), /disputeNote: a note without anything in disputeAbout/);
  assert.match(bad((c) => { c.timeline[5].disputeAbout = ['place']; }), /the time is marked disputed, so "time" belongs here/);
  assert.equal(bad((c) => { c.timeline[1].disputeAbout = ['place', 'outcome']; c.timeline[1].disputeNote = 'Two camps are named.'; }), '');
});

// The words of the account, or what it says in our own words where its site is not quoted.
const basisKey = (o) => ('basisNote' in o ? 'basisNote' : 'basis');
test('the six real case files keep one shape: every curated field present on every team and entry', () => {
  for (const { file, caseData } of real) {
    for (const t of caseData.teams) assert.deepEqual(Object.keys(t), ['id', 'label', 'size', 'style', 'located', 'locatedNote'], file);
    caseData.timeline.forEach((e, i) => {
      const where = `${file} entry ${i}`;
      assert.deepEqual(Object.keys(e), ['time', 'timeCertainty', 'teamIds', 'place', 'teamPlaces', 'kind', 'event', 'sources', 'disputeAbout', 'disputeNote'], where);
      assert.deepEqual(Object.keys(e.place), ['waypointId', 'altM', 'description', 'certainty', 'options'], where);
      assert.ok(PLACE_CERTAINTIES.includes(e.place.certainty), where);
      for (const o of e.place.options) assert.deepEqual(Object.keys(o), ['role', 'waypointId', 'altM', 'altRangeM', 'description', basisKey(o)], where);
      for (const t of e.teamPlaces) {
        assert.deepEqual(Object.keys(t), ['teamId', 'at', 'part', 'waypointId', 'altM', 'description', basisKey(t)], where);
        assert.ok(TEAM_PLACE_AT.includes(t.at), where);
      }
      assert.ok(e.disputeAbout.every((d) => DISPUTE_ABOUT.includes(d)), where);
    });
    assert.ok(caseData.timeline.some((e) => e.disputeAbout.length > 0), file);
    assert.ok(caseData.timeline.some((e) => e.place.certainty !== 'stated'), file);
  }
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
      assert.ok(s.sources.length >= 1 && s.sources.every((x) => x.url && Boolean(x.quote) !== Boolean(x.usedFor)), `${file} step ${i} sources`);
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
  assert.equal(nowhere.noPositionReason, NO_SINGLE_PLACE['not-stated']);
  assert.match(positionForPlace({ waypointId: null, altM: null, description: 'x' }, tRoute, tPeak).noPositionReason, /no route waypoint and gives no altitude/);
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
      assert.equal(s.place.certainty, place.certainty);
      if (place.certainty !== 'stated') {
        // A span, differing versions, a relative place or none: no single position, whatever the file holds.
        assert.equal(s.position, null, `${file} step ${s.index}: ${place.certainty}`);
        assert.equal(s.noPositionReason, NO_SINGLE_PLACE[place.certainty]);
        unplaced++;
      } else if (place.waypointId !== null) {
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
      // A waypoint position carries the route file's own flag; a point placed by altitude is never verified.
      if (s.position) assert.equal(s.position.positionVerified, place.waypointId !== null ? route.waypoints.find((x) => x.id === place.waypointId).positionVerified : false);
    }
    assert.equal(r.notKnown.stepsWithoutPosition, r.steps.filter((s) => !s.position).length);
  }
  assert.ok(placedByAltitude > 0);
  assert.ok(unplaced > 0);
});

test('options of a span or of alternatives are each placed on their own, or not at all', () => {
  let placed = 0, ranges = 0, wordsOnly = 0;
  for (const { file, caseData, route, peak } of real) {
    const r = buildReplay(caseData, route, peak);
    for (const s of r.steps) {
      const src = caseData.timeline[s.timelineIndex].place.options;
      assert.equal(s.place.options.length, src.length);
      assert.equal(s.place.options.length > 0, s.place.certainty === 'span' || s.place.certainty === 'alternatives', `${file} entry ${s.timelineIndex}`);
      s.place.options.forEach((o, k) => {
        assert.equal(o.index, k);
        assert.equal(o.description, src[k].description);
        assert.equal(o.basis, src[k].basis ?? null);
        assert.equal(o.basisNote, src[k].basisNote ?? null);
        if (o.position) { placed++; assert.equal(o.noPositionReason, null); if (src[k].waypointId) assert.equal(o.position.waypointId, src[k].waypointId); }
        else if (o.rangePositions) { ranges++; assert.equal(o.rangePositions.length, 2); assert.ok(src[k].altRangeM); }
        else { wordsOnly++; assert.ok(o.noPositionReason.length > 10); }
      });
    }
  }
  assert.ok(placed > 20 && wordsOnly > 5, `${placed} ${ranges} ${wordsOnly}`);
});

test('a team is placed at an entry only by that entry\'s own teamPlaces', () => {
  const counts = { placed: 0, notLocated: 0, notStated: 0, wordsOnly: 0, other: 0 };
  for (const { file, caseData, route, peak } of real) {
    const r = buildReplay(caseData, route, peak);
    for (const s of r.steps) {
      const e = caseData.timeline[s.timelineIndex];
      assert.deepEqual(s.teamPlaces.map((t) => t.teamId), e.teamIds, `${file} entry ${s.timelineIndex}`);
      s.teamPlaces.forEach((t, k) => {
        const item = e.teamPlaces[k];
        const team = caseData.teams.find((x) => x.id === t.teamId);
        const where = `${file} entry ${s.timelineIndex} ${t.teamId}`;
        assert.equal(t.at, item.at); assert.equal(t.part, item.part); assert.equal(t.basis, item.basis ?? null); assert.equal(t.basisNote, item.basisNote ?? null);
        if (t.placed) {
          counts.placed++;
          assert.equal(team.located, true, where);
          assert.notEqual(item.at, 'not-stated', where);
          assert.ok(item.waypointId !== null || item.altM !== null, where);
          assert.ok(t.position && (t.basis || t.basisNote), where);
          // The team's own point, which need not be the place of the event.
          if (item.waypointId) assert.equal(t.position.waypointId, item.waypointId, where);
          assert.equal(t.notPlacedReason, null);
        } else {
          assert.equal(t.position, null, where);
          if (!team.located) { counts.notLocated++; assert.equal(t.notPlacedReason, TEAM_NOT_PLACED.notLocated); }
          else if (item.at === 'not-stated') { counts.notStated++; assert.equal(t.notPlacedReason, TEAM_NOT_PLACED.notStated); }
          // A team "at the place of this entry" has no point where that place is relative or not stated, whatever the file holds for it.
          else if (item.at === 'entry-place' && e.place.certainty === 'relative') { counts.entryRelative = (counts.entryRelative ?? 0) + 1; assert.equal(t.notPlacedReason, TEAM_NOT_PLACED.entryRelative, where); }
          else if (item.at === 'entry-place' && e.place.certainty === 'not-stated') { counts.entryNotStated = (counts.entryNotStated ?? 0) + 1; assert.equal(t.notPlacedReason, TEAM_NOT_PLACED.entryNotStated, where); }
          else if (item.waypointId === null && item.altM === null) { counts.wordsOnly++; assert.equal(t.notPlacedReason, TEAM_NOT_PLACED.wordsOnly); }
          else { counts.other++; assert.match(t.notPlacedReason, /altitude .* (lies outside|fits more than one)/, where); }
        }
      });
    }
    assert.deepEqual(r.notKnown.teamsNotLocated, caseData.teams.filter((t) => !t.located).map((t) => t.id));
    assert.equal(Object.values(r.notKnown.stepsByPlaceCertainty).reduce((a, b) => a + b, 0), r.steps.length);
    assert.deepEqual(r.stepsWithDispute, r.steps.filter((s) => s.disputeAbout.length).map((s) => s.index));
  }
  assert.ok(counts.placed > 150 && counts.notLocated > 20 && counts.notStated > 50 && counts.wordsOnly > 40, JSON.stringify(counts));

  // Fixture: a team placed elsewhere, a part of a team, a team that is not located, a place that is a span.
  const c = clone(tCase);
  c.teams[1].located = false;
  c.teams[1].locatedNote = 'A label for several separate parties.';
  Object.assign(c.timeline[2].teamPlaces[0], { at: 'elsewhere', part: 'one member', waypointId: 'c1', altM: null }); // event on the ridge, alpha's member at c1
  c.timeline[1].place = { waypointId: null, altM: null, description: 'from the first camp to the second', certainty: 'span', options: [
    { role: 'from', waypointId: 'c1', altM: null, altRangeM: null, description: 'first camp', basis: 'left the first camp' },
    { role: 'to', waypointId: null, altM: null, altRangeM: { min: 6900, max: 7000 }, description: 'near the second camp', basis: null },
    { role: null, waypointId: null, altM: null, altRangeM: null, description: 'somewhere between', basis: null }] };
  const r = buildReplay(c, tRoute, tPeak);
  const s2 = stepOfEntry(r, 2);
  assert.equal(s2.position.waypointId, 'ridge'); // the event
  assert.equal(s2.teamPlaces[0].position.waypointId, 'c1'); // the team
  assert.equal(s2.teamPlaces[0].part, 'one member');
  const s0 = stepOfEntry(r, 0);
  assert.deepEqual(s0.teamPlaces.map((t) => t.placed), [true, false]);
  assert.equal(s0.teamPlaces[1].notPlacedReason, TEAM_NOT_PLACED.notLocated);
  assert.equal(s0.teamPlaces[1].locatedNote, 'A label for several separate parties.');
  const s1 = stepOfEntry(r, 1);
  assert.equal(s1.position, null);
  assert.equal(s1.noPositionReason, NO_SINGLE_PLACE.span);
  assert.equal(s1.place.options[0].position.waypointId, 'c1');
  assert.equal(s1.place.options[1].position, null);
  assert.deepEqual(s1.place.options[1].rangePositions.map((p) => p.altM), [6900, 7000]);
  assert.match(s1.place.options[2].noPositionReason, /in words only/);
  assert.equal(s1.teamPlaces[0].position.waypointId, 'c2'); // alpha's own item still says the second camp
  // The team that is not located has no track point and gets no summit day.
  assert.deepEqual(r.tracks.find((t) => t.teamId === 'beta').points, []);
  assert.match(caseToPlanInput(c, tRoute, tPeak, 'beta').leftToUser.find((l) => l.field === 'itinerary').reason, /covers several separate parties/);
  // A team the account does not place at an entry breaks its track there: nothing is carried across.
  const d = clone(tCase);
  Object.assign(d.timeline[2].teamPlaces[0], { at: 'not-stated', waypointId: null, altM: null, basis: null });
  const rd = buildReplay(d, tRoute, tPeak);
  assert.deepEqual(rd.tracks.find((t) => t.teamId === 'alpha').points.map((p) => rd.steps[p.stepIndex].timelineIndex), [0, 1, 4, 5, 6]);
  assert.equal(teamPositionAt(rd, 'alpha', '2030-05-03T10:00').stated, null);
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
        const tp = s.teamPlaces.find((x) => x.teamId === t.teamId);
        assert.equal(tp.placed, true);
        assert.equal(p.position, tp.position);
        assert.equal(t.located, true);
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
  assert.match(text('roles'), /by role and team, never by name; that wording is the text of record/);
  assert.match(text('names'), /Names come from public sources, each cited with the name in the People panel; they identify who a role refers to and are not findings about anyone's conduct/);
  assert.match(text('names-shown'), /only where a cited source links the two/);
  assert.match(text('names-shown'), /Show names switch hides every name/);
  assert.match(text('disputed'), /its time, its place, the event itself or its outcome/);
  assert.match(text('positions'), /no position is shown/);
  assert.match(text('positions'), /dashed marker for each, labelled as one version where the case marks the place as disputed; the tool does not choose between them/);
  assert.match(text('positions'), /A team is drawn only at an entry where the account places it/);
  assert.match(text('positions'), /listed as not placed by the account/);
  assert.match(text('positions'), /Nothing is carried forward from an earlier entry and nothing is interpolated/);
  assert.doesNotMatch(HONESTY.map((h) => h.text).join(' '), /one reading|no team is drawn at it/);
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
        assert.equal(e.teamPlaces.find((x) => x.teamId === team.id).waypointId, p.summitPush.fromWaypointId, where);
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
  // A summit day is read only from entries whose account places the team itself at a waypoint.
  for (const { file, caseData, route, peak } of real) {
    for (const team of caseData.teams) {
      const r = caseToPlanInput(caseData, route, peak, team.id);
      if (r.context.highPointStepIndex === null) continue;
      assert.equal(team.located, true, `${file} ${team.id}`);
      const rp = buildReplay(caseData, route, peak);
      const tp = rp.steps[r.context.highPointStepIndex].teamPlaces.find((x) => x.teamId === team.id);
      assert.ok(tp.placed && tp.position.waypointId, `${file} ${team.id}`);
      assert.equal(r.context.highPointTeamPart, tp.part);
    }
  }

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

test('the six names files validate against their cases and carry only the agreed fields', () => {
  for (const { file, caseData } of real) {
    const n = namesOf[caseData.id];
    assert.deepEqual(validateNames(n, caseData), [], file);
    assert.deepEqual(Object.keys(n), ['caseId', 'people', 'timelineRefs', 'otherRefs'], file);
    for (const p of n.people) {
      // sourceNote and variantNotes are optional: how to find a record its address does not open, and where a spelling was read.
      assert.deepEqual(Object.keys(p).filter((k) => !['sourceNote', 'variantNotes'].includes(k)), ['id', 'name', 'nameVariants', 'teamId', 'roleLabel', 'sourceUrl', UNQUOTED_SITES.test(p.sourceUrl) ? 'usedFor' : 'quote'], file);
      // A variant is a spelling only, so a search for names can match it.
      for (const v of p.nameVariants) assert.doesNotMatch(v, /\((?:[^()]*(?:HDB|\.com)[^()]*)\)\s*$/, `${file} ${p.id}: "${v}" carries a note`);
      if (p.variantNotes) assert.equal(p.variantNotes.length, p.nameVariants.length, `${file} ${p.id}`);
      assert.match(p.sourceUrl, /^https?:\/\//);
      assert.ok((p.quote ?? p.usedFor).length > 5 && p.roleLabel.length > 3);
    }
    // Names stay out of the case files: role wording is the text of record.
    const text = JSON.stringify(caseData);
    for (const nm of namesIn(n)) assert.ok(!text.includes(nm), `${file} holds the name "${nm}"`);
  }
  const { caseData } = byId('everest-1996-may');
  const bad = (mutate) => { const n = clone(namesOf[caseData.id]); mutate(n); return validateNames(n, caseData).join(' | '); };
  assert.match(bad((n) => { n.caseId = 'other'; }), /caseId/);
  assert.match(bad((n) => { n.people[0].sourceUrl = ''; }), /people\[0\]\.sourceUrl: a name needs the address of the public source/);
  assert.match(bad((n) => { n.people[0].note = 'free text'; }), /unexpected field note/);
  assert.match(bad((n) => { n.people[0].sourceNote = ''; }), /sourceNote/);
  assert.match(bad((n) => { n.people[0].nameVariants = ['A Name']; n.people[0].variantNotes = []; }), /variantNotes: expected one item per name variant/);
  assert.match(bad((n) => { n.people[0].nameVariants = ['A Name (HDB member list)']; }), /belongs in variantNotes/);
  assert.match(bad((n) => { n.people[0].teamId = 'nobody'; }), /unknown team "nobody"/);
  assert.match(bad((n) => { n.timelineRefs[0].links[0].personId = 'p999'; }), /unknown person "p999"/);
  assert.match(bad((n) => { n.timelineRefs[0].links[0].phrase = 'a phrase the entry does not have'; }), /is not in the text it is linked to/);
  assert.match(bad((n) => { n.otherRefs[0].section = 'verdict'; }), /otherRefs\[0\]\.section/);
  assert.match(bad((n) => { n.timelineRefs[0].index = 999; }), /expected an index into timeline/);
});

test('attachNames puts a name only after a role phrase a source links to it', () => {
  let marks = 0, beside = 0;
  for (const { file, caseData } of real) {
    const n = namesOf[caseData.id];
    const a = attachNames(caseData, n);
    assert.equal(a.shown, true);
    assert.equal(a.people.length, n.people.length);
    assert.equal(a.timeline.length, caseData.timeline.length);
    const joined = (parts) => parts.map((p) => p.text).join('');
    // The role wording is kept whole: parts join back to the case text exactly.
    a.timeline.forEach((it, i) => assert.equal(joined(it.event), caseData.timeline[i].event, `${file} entry ${i}`));
    assert.equal(joined(a.summary.summary), caseData.summary);
    a.disputed.forEach((d, i) => { assert.equal(joined(d.point), caseData.disputed[i].point); d.versions.forEach((v, j) => assert.equal(joined(v), caseData.disputed[i].versions[j].account)); });
    a.factors.forEach((f, i) => assert.equal(joined(f.factor), caseData.factorsCitedBySources[i].factor));
    a.lessons.forEach((l, i) => assert.equal(joined(l.lesson), caseData.lessonsCitedBySources[i].lesson));
    a.decisionPoints.forEach((d, i) => assert.equal(joined(d.decision), caseData.decisionPoints[i].decision));
    // Every named part is a phrase the names file links for that item, with exactly those people.
    const byName = new Map(n.people.map((p) => [p.id, p.name]));
    a.timeline.forEach((it, i) => {
      const links = n.timelineRefs.filter((r) => r.index === i).flatMap((r) => r.links);
      for (const part of it.event.filter((p) => p.names)) {
        marks++;
        const expected = [...new Set(links.filter((l) => l.phrase === part.text).map((l) => byName.get(l.personId)))];
        assert.ok(expected.length > 0, `${file} entry ${i}: "${part.text}" is not a linked phrase`);
        assert.deepEqual(part.names, expected);
        assert.equal(caseData.timeline[i].event.split(part.text).length, 2, 'a name is placed only where the phrase occurs once');
      }
      beside += it.beside.length;
      for (const b of it.beside) assert.ok(links.some((l) => l.phrase === b.phrase));
      if (!links.length) assert.ok(it.event.every((p) => !p.names) && it.beside.length === 0);
    });
  }
  assert.ok(marks > 300 && beside > 0, `${marks} ${beside}`);

  // Fixture: one phrase once, one phrase twice, one phrase inside another.
  const c = clone(tCase);
  c.timeline[1].event = 'The leader and a member reach the second camp; a member turns back.';
  c.summary = 'The party leader leads.';
  const names = {
    caseId: 'test-case',
    people: [
      { id: 'p1', name: 'Fixture Person', nameVariants: ['F. Person'], teamId: 'alpha', roleLabel: 'the leader', sourceUrl: 'https://example.org/fixture', quote: 'led by Fixture Person' },
      { id: 'p2', name: 'Other Fixture', nameVariants: [], teamId: null, roleLabel: 'a member', sourceUrl: 'https://example.org/fixture', quote: 'Other Fixture, a member' },
    ],
    timelineRefs: [{ index: 1, links: [{ personId: 'p1', phrase: 'The leader' }, { personId: 'p2', phrase: 'a member' }] }],
    otherRefs: [{ section: 'summary', index: null, links: [{ personId: 'p1', phrase: 'The party leader' }, { personId: 'p2', phrase: 'party leader' }] }],
  };
  assert.deepEqual(validateNames(names, c), []);
  const before = JSON.stringify([c, names]);
  const a = attachNames(c, names);
  assert.equal(JSON.stringify([c, names]), before, 'attachNames changes neither argument');
  assert.deepEqual(a.timeline[1].event, [{ text: 'The leader', names: ['Fixture Person'] }, { text: ' and a member reach the second camp; a member turns back.' }]);
  assert.deepEqual(a.timeline[1].beside, [{ phrase: 'a member', names: ['Other Fixture'], reason: 'this wording occurs more than once here' }]);
  assert.deepEqual(a.summary.summary, [{ text: 'The party leader', names: ['Fixture Person'] }, { text: ' leads.' }]);
  assert.equal(a.summary.beside[0].reason, 'this wording is part of another linked phrase');
  assert.deepEqual(a.timeline[0].event, [{ text: c.timeline[0].event }]);
  assert.deepEqual(a.people.map((p) => [p.name, p.teamLabel]), [['Fixture Person', 'Synthetic party of one'], ['Other Fixture', null]]);
  assert.throws(() => attachNames(c, { ...names, caseId: 'other' }), (e) => /invalid names file/.test(e.message) && e.errors.length === 1);
});

test('with names off the output holds no person name from any names file', () => {
  const all = [...new Set(Object.values(namesOf).flatMap((n) => namesIn(n)))];
  assert.ok(all.length > 200);
  for (const { file, caseData, route, peak } of real) {
    const off = attachNames(caseData, null);
    assert.equal(off.shown, false);
    assert.deepEqual(off.people, []);
    const walk = (o) => {
      if (Array.isArray(o)) { for (const x of o) walk(x); return; }
      if (o && typeof o === 'object') { assert.ok(!('names' in o), `${file}: a part carries names with names off`); if ('beside' in o) assert.deepEqual(o.beside, []); for (const v of Object.values(o)) walk(v); }
    };
    walk(off);
    // Everything a view prints with names off: the texts as parts, and the replay built from the case.
    const printed = JSON.stringify([off, buildReplay(caseData, route, peak)]);
    for (const nm of all) assert.ok(!printed.includes(nm), `${file}: "${nm}" appears with names off`);
    // The same check sees the names when they are on, so it is not passing by accident.
    const on = JSON.stringify(attachNames(caseData, namesOf[caseData.id]));
    assert.ok(namesIn(namesOf[caseData.id]).some((nm) => on.includes(nm)), file);
  }
});

test('the loader reads a names file only when asked', async () => {
  const asked = [];
  const loader = createCaseLoader({ readFile: (p) => { asked.push(p.slice(DATA.length).replace(/^[\\/]+/, '')); return readFile(p, 'utf8'); }, baseUrl: DATA });
  const { caseData } = await loader.loadCase('k2-2008-august');
  await loader.loadCaseWithRoute('k2-2008-august');
  await loader.loadIndex();
  assert.ok(asked.every((p) => !p.includes('names')), asked.join(' '));
  const { names, errors } = await loader.loadNames('k2-2008-august', caseData);
  assert.deepEqual(errors, []);
  assert.equal(names.caseId, 'k2-2008-august');
  assert.equal(asked.at(-1), 'cases/names/k2-2008-august.json');
  await assert.rejects(loader.loadNames('../peaks'), /invalid case id/);
});

test('core/cases.js has no node: imports', async () => {
  const text = await readFile(fileURLToPath(new URL('../core/cases.js', import.meta.url)), 'utf8');
  assert.doesNotMatch(text, /from\s+['"]node:/);
});

// ---------- review fixes ----------

test('a team said to be at a place given only relative to another place is never placed', () => {
  // The symptom: Everest 1996 entry 80 ("near the South Summit") drew the team on the South Summit waypoint,
  // and entries 57 to 71 drew teams "at 7,900 m", a figure in no quoted source.
  const { caseData, route, peak } = byId('everest-1996-may');
  const r = buildReplay(caseData, route, peak);
  const stepOf = (tl) => r.steps.find((s) => s.timelineIndex === tl);
  for (const tl of [57, 64, 65, 67, 71, 80, 84, 85]) {
    const s = stepOf(tl);
    assert.equal(s.place.certainty, 'relative', `entry ${tl}`);
    assert.equal(s.position, null);
    for (const t of s.teamPlaces.filter((x) => x.at === 'entry-place')) {
      assert.equal(t.placed, false, `entry ${tl} ${t.teamId}`);
      assert.equal(t.position, null);
      if (t.located) assert.equal(t.notPlacedReason, TEAM_NOT_PLACED.entryRelative);
    }
  }
  const k = byId('k2-2021-winter');
  const kr = buildReplay(k.caseData, k.route, k.peak);
  for (const tl of [9, 12, 13, 15]) {
    const s = kr.steps.find((x) => x.timelineIndex === tl);
    assert.ok(s.teamPlaces.every((t) => !t.placed), `K2 2021 entry ${tl}`);
  }
  // In every case: no placed team sits "at" a relative or unstated place.
  for (const { file, caseData: c, route: rt, peak: pk } of real) {
    for (const s of buildReplay(c, rt, pk).steps) {
      if (s.place.certainty !== 'relative' && s.place.certainty !== 'not-stated') continue;
      for (const t of s.teamPlaces) assert.ok(!(t.placed && t.at === 'entry-place'), `${file} entry ${s.timelineIndex} ${t.teamId}`);
    }
  }
  // The same rule on the fixture: the waypoint the file holds is not used.
  const c = clone(tCase);
  c.timeline[1].place = { waypointId: null, altM: null, description: 'Just below the second camp', certainty: 'relative', options: [] };
  c.timeline[1].teamPlaces[0] = { teamId: 'alpha', at: 'entry-place', part: null, waypointId: 'c2', altM: null, description: null, basis: 'just below the second camp' };
  assert.deepEqual(validateCase(c, { route: tRoute }), []);
  const tp = buildReplay(c, tRoute, tPeak).steps[1].teamPlaces[0];
  assert.equal(tp.placed, false);
  assert.equal(tp.notPlacedReason, TEAM_NOT_PLACED.entryRelative);
  // A team the account puts elsewhere, with its own basis, is still placed.
  c.timeline[1].teamPlaces[0] = { ...c.timeline[1].teamPlaces[0], at: 'elsewhere' };
  assert.equal(buildReplay(c, tRoute, tPeak).steps[1].teamPlaces[0].placed, true);
});

test('an altitude without a waypoint has to be a figure in the words of the entry', () => {
  for (const { file, caseData, route } of real) assert.deepEqual(validateCase(caseData, { route }).filter((e) => /in none of the words/.test(e)), [], file);
  const c = clone(tCase);
  c.timeline[1].teamPlaces[0] = { teamId: 'alpha', at: 'entry-place', part: null, waypointId: null, altM: 6900, description: '200 m below the ridge', basis: 'was 200 m below the ridge' };
  assert.match(validateCase(c, { route: tRoute }).join(' | '), /timeline\[1\]\.teamPlaces\[0\]\.altM: 6900 m is in none of the words of this entry/);
  c.timeline[1].teamPlaces[0].basis = 'was at about 6,900 m';
  assert.deepEqual(validateCase(c, { route: tRoute }), []);
  // The entries the review named hold no worked-out altitude any more.
  const e96 = byId('everest-1996-may').caseData;
  for (const tl of [57, 64, 65, 67, 71]) {
    assert.equal(e96.timeline[tl].place.altM, null, `entry ${tl}`);
    for (const t of e96.timeline[tl].teamPlaces) assert.equal(t.altM, null, `entry ${tl} ${t.teamId}`);
  }
  const k21 = byId('k2-2021-winter').caseData;
  for (const tl of [13, 15, 25]) {
    assert.equal(k21.timeline[tl].place.altM, null);
    assert.equal(k21.timeline[tl].teamPlaces[0].altM, null);
  }
});

test('Everest 1996: entry 12 has no stated place, and entry 76 offers only the two disputed high points', () => {
  const { caseData, route, peak } = byId('everest-1996-may');
  const r = buildReplay(caseData, route, peak);
  const s12 = r.steps.find((s) => s.timelineIndex === 12);
  assert.equal(s12.place.certainty, 'not-stated');
  assert.equal(s12.position, null);
  assert.ok(s12.teamPlaces.every((t) => t.at === 'not-stated' && !t.placed));
  const s76 = r.steps.find((s) => s.timelineIndex === 76);
  assert.deepEqual(s76.disputeAbout, ['place']);
  assert.equal(s76.place.options.length, 2);
  assert.ok(s76.place.options.every((o) => /^Their high point/.test(o.description) && o.waypointId === null && !o.position));
  // The team's own place at that hour is still Camp 4, as a team placed elsewhere.
  assert.equal(s76.teamPlaces[0].at, 'elsewhere');
  assert.equal(s76.teamPlaces[0].position.waypointId, 'c4');
});

test('names files: no link on a conduct or health statement the names check removed elsewhere', () => {
  const k22 = namesOf['k2-2022-july-22'];
  assert.ok(!k22.otherRefs.some((r) => r.section === 'factorsCitedBySources' && r.index === 9), 'K2 2022 factor 9 (slow pace, persistent cough) is linked to no one');
  const e96 = namesOf['everest-1996-may'];
  for (const [section, index] of [['factorsCitedBySources', 12], ['disputed', 2]]) {
    const links = e96.otherRefs.filter((r) => r.section === section && r.index === index).flatMap((r) => r.links);
    assert.ok(!links.some((l) => l.personId === 'p5'), `Everest 1996 ${section} ${index}`);
  }
  const shown = attachNames(byId('everest-1996-may').caseData, e96);
  const flat = (parts) => parts.filter((p) => p.names).flatMap((p) => p.names).join(' ');
  assert.doesNotMatch(flat(shown.factors[12].factor), /Lobsang/);
  assert.doesNotMatch(flat(shown.disputed[2].point) + shown.disputed[2].versions.map(flat).join(' '), /Lobsang/);
  const shown22 = attachNames(byId('k2-2022-july-22').caseData, k22);
  assert.deepEqual(shown22.factors[9].factor.filter((p) => p.names), []);
  assert.deepEqual(shown22.factors[9].beside, []);
  // The role wording is untouched.
  assert.match(byId('everest-1996-may').caseData.factorsCitedBySources[12].factor, /the Mountain Madness sirdar/);
});

test('names files: no first name of a person in a case file, source notes are kept, quotes carry no rank or rite', () => {
  // The symptom: with names off, K2 2022 entry 15 printed "gave Ali water, cheese".
  for (const { file, caseData } of real) {
    const tokens = new Set(namesOf[caseData.id].people.flatMap((p) => [p.name, ...p.nameVariants]).flatMap((n) => n.split(/[\s()"\u201c\u201d,.]+/)).filter((t) => t.length >= 3));
    const noUrls = JSON.stringify(caseData, (k, v) => (k === 'url' ? undefined : v));
    const hits = [...tokens].filter((t) => new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(noUrls) && !NOT_A_NAME.has(t));
    assert.deepEqual(hits, [], `${file}: name tokens outside url fields`);
  }
  assert.match(byId('k2-2022-july-22').caseData.timeline[14].sources[4].usedFor, /gave him water/);
  const e96 = namesOf['everest-1996-may'].people;
  assert.match(e96.find((p) => p.id === 'p28').sourceNote, /EVER-961-15/);
  for (const id of ['p30', 'p31', 'p32']) assert.doesNotMatch(e96.find((p) => p.id === id).quote, /Subedar|Lance Naik|Head Constable/);
  assert.doesNotMatch(namesOf['k2-2022-july-22'].people.find((p) => p.id === 'p9').usedFor, /last rites|closed his eyes/);
  // attachNames passes the notes on and counts the links of each person.
  const shown = attachNames(byId('everest-1996-may').caseData, namesOf['everest-1996-may']);
  assert.match(shown.people.find((p) => p.id === 'p28').sourceNote, /POST ExpList=EVER961151996/);
  const man = attachNames(byId('manaslu-2012-september').caseData, namesOf['manaslu-2012-september']);
  const p4 = man.people.find((p) => p.id === 'p4');
  assert.deepEqual(p4.nameVariants, ['Ludovic Paul Nicolas Challeat', 'Ludo Challeat']);
  assert.deepEqual(p4.variantNotes, ['HDB member list', 'HDB route details; alanarnette.com']);
  assert.ok(namesIn(namesOf['manaslu-2012-september']).includes('Ludovic Paul Nicolas Challeat'));
  const k21 = attachNames(byId('k2-2021-winter').caseData, namesOf['k2-2021-winter']);
  for (const id of ['p24', 'p25', 'p26']) assert.equal(k21.people.find((p) => p.id === id).linkCount, 0, id);
  assert.ok(k21.people.some((p) => p.linkCount > 0));
});
