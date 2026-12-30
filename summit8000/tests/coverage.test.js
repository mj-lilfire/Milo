// Every section of every route is either checked along a mapped line or has a notice, in every output that uses
// hazard results. Real routes and real terrain.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { hazardCoverage, coverageFields, coverageTextOfFields, countLine, nothingCheckedFields, hazardLines, hazardLineText, NOT_NO_HAZARD, SECTION_TEXT_MAX } from '../core/coverage.js';
import { routePlacement, gapMappedStretches, routeLines } from '../core/routes.js';
import { sanitizePayload, LIMITS, DEFAULT_MAX_BYTES, ENVELOPE_RESERVE } from '../app/bridge.js';
import { createScenePublisher, hazardInfo } from '../app/embed.js';
import { createStore, routePatch, DEFAULT_LAYERS } from '../app/store.js';
import { buildSampleScenario } from '../app/scenario.js';
import { teamView } from '../app/views/live-logic.js';
import { uncheckedMarks } from '../app/views/hazards-logic.js';
import { peaks, readJson, loadIndexedTerrain } from './helpers/terrain-files.js';

const root = new URL('../', import.meta.url);
const all = peaks.flatMap((peak) => peak.routes.map((id) => ({ id, peak, route: readJson(`data/routes/${id}.json`) })));
const cache = new Map();
const of = (r) => {
  if (!cache.has(r.id)) {
    const terrain = loadIndexedTerrain(r.peak.id), placement = routePlacement(r.route, r.peak, terrain);
    cache.set(r.id, { terrain, placement, coverage: hazardCoverage(placement, { peakName: r.peak.name }) });
  }
  return cache.get(r.id);
};
const byId = (id) => of(all.find((r) => r.id === id));
const short = (n) => n.replace(/\s*\(.*\)\s*$/, '');

test('all 15 routes: the groups follow routePlacement, and the sections are those of the section list', () => {
  assert.equal(all.length, 15);
  const sum = { notChecked: 0, estimated: 0, straight: 0, mapped: 0 };
  for (const r of all) {
    const { placement, coverage } = of(r);
    assert.deepEqual(coverage.sections.map((q) => [q.fromId, q.toId]), r.route.sections.map((q) => [q.from, q.to]), r.id);
    assert.equal(coverage.total, r.route.sections.length);
    coverage.sections.forEach((q, i) => {
      const a = placement.waypoints[i], b = placement.waypoints[i + 1];
      const want = !a.placed || !b.placed ? 'notChecked' : [a, b].some((w) => w.mark === 'unverified') ? 'estimated' : placement.legs[i].kind === 'chord' ? 'straight' : 'mapped';
      assert.equal(q.group, want, `${r.id} ${q.label}`);
      sum[want]++;
    });
  }
  // 18 straight legs with an unsourced end, and Broad Peak Camp 4 to the col on the mapped line.
  assert.deepEqual(sum, { notChecked: 28, estimated: 19, straight: 1, mapped: 34 });
});

test('all 15 routes: no section without a full check is missing from the page\'s words, and each reason is the true one', () => {
  for (const r of all) {
    const { placement, coverage } = of(r);
    for (const group of ['notChecked', 'estimated', 'straight']) {
      const mine = coverage.sections.filter((q) => q.group === group), line = coverage.lines.find((l) => l.group === group);
      assert.equal(Boolean(line), mine.length > 0, `${r.id} ${group}`);
      if (!line) continue;
      // Each section lies inside one of the named stretches.
      const names = placement.waypoints.map((w) => short(w.name));
      const stretches = line.text.slice(line.text.indexOf(': ') + 2, line.text.indexOf('.')).split(', ').map((t) => {
        for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) if (t === `${names[i]} to ${names[j]}`) return [i, j];
        return assert.fail(`${r.id}: "${t}" names no stretch`);
      });
      const covered = stretches.flatMap(([i, j]) => Array.from({ length: j - i }, (_, k) => i + k));
      assert.deepEqual(covered, mine.map((q) => q.index), `${r.id} ${group}`);
    }
    for (const w of placement.waypoints) {
      const name = short(w.name).replace(/^The /, 'the ');
      if (!w.placed && w.mark !== 'unverified') assert.match(coverage.text, new RegExp(`given for [^.]*${name}[^.]*not match the ground`), `${r.id} ${name}`);
      if (w.mark === 'unverified') assert.match(coverage.text, new RegExp(`positions? of [^.]*${name.replace(/[/]/g, '.')}[^.]* no source`), `${r.id} ${name}`);
    }
    assert.equal(coverage.text.includes(NOT_NO_HAZARD), coverage.counts.mapped < coverage.total, r.id);
    assert.doesNotMatch(coverage.text, /no terrain|no data|undefined|null|NaN/);
  }
});

test('all 15 routes: what the host is sent has the page\'s counts, one text per section, and passes the bridge unchanged', async () => {
  for (const r of all) {
    const { terrain, placement, coverage } = of(r);
    const base = { layers: { ...DEFAULT_LAYERS, hazards: true } };
    const store = createStore({ ...base, ...routePatch(base, { route: r.route, peak: r.peak, terrain, buildScenario: () => buildSampleScenario(r.route, r.peak) }) });
    const sent = [];
    const pub = createScenePublisher({
      store, isDriver: () => true, teamView, loadTerrain: async () => terrain, defer: (fn) => fn(),
      hazardCellsFor: () => ({ cells: [], counts: {}, sampled: hazardLines(placement).length, cellKm: 0.06 }),
      send: (type, payload) => { if (type === 'hazardCells') { const c = sanitizePayload(type, payload); assert.equal(c.ok, true); sent.push(c.payload); } return true; },
    });
    pub.refresh();
    await new Promise((done) => { setTimeout(done, 5); });
    // Working: nothing has been checked yet, and all four fields are there.
    assert.deepEqual([sent[0].status, sent[0].sections, sent[0].notChecked.length, sent[0].estimated, sent[0].straight], ['working', coverage.total, coverage.total, [], []], r.id);
    const last = sent.at(-1);
    if (r.id === 'dhaulagiri-ne-ridge') {
      assert.deepEqual([last.status, last.notChecked.length, last.reason], ['failed', 4, coverage.reason]);
    } else {
      assert.equal(last.status, 'ready', r.id);
      assert.deepEqual({ sections: last.sections, notChecked: last.notChecked, estimated: last.estimated, straight: last.straight }, coverageFields(coverage), r.id);
    }
    const counts = { notChecked: last.notChecked.length, estimated: last.estimated.length, straight: last.straight.length };
    assert.equal(countLine(counts, last.sections), coverage.count, `${r.id}: the counts on the page and at the host`);
    if (coverage.count) assert.ok(coverageTextOfFields(hazardInfo(last)).startsWith(coverage.count), `${r.id}: a docked panel reads the same`);
    for (const group of ['notChecked', 'estimated', 'straight']) last[group].forEach((t, i) => { if (last.status === 'ready') assert.ok(t.startsWith(coverage.sections.filter((q) => q.group === group)[i].label), t); });
    // The Hazards tab sends its own cells: the same fields.
    pub.setViewCells([], terrain, { status: 'ready' });
    assert.deepEqual(sent.at(-1).notChecked, coverageFields(coverage).notChecked, r.id);
    // Layer off.
    pub.setViewCells(null);
    store.set({ layers: { ...base.layers, hazards: false } });
    await new Promise((done) => { setTimeout(done, 5); });
    assert.equal(sent.at(-1).status, 'working');
    assert.equal(sent.at(-1).notChecked.length, coverage.total);
    pub.stop();
  }
});

test('Dhaulagiri: no section could be checked, and the reason fits what the viewer shows of it', () => {
  const { coverage } = byId('dhaulagiri-ne-ridge');
  assert.equal(coverage.all, true);
  assert.equal(coverage.reason, 'no section of this route could be checked: the positions of Camp 1, Camp 2 and Camp 3 have no source');
  assert.ok(coverage.reason.length <= 120);
  assert.deepEqual(all.filter((r) => of(r).coverage.all).map((r) => r.id), ['dhaulagiri-ne-ridge']);
});

test('without terrain nothing is checked, and that is the reason given', () => {
  const r = all.find((q) => q.id === 'everest-south-col');
  const c = hazardCoverage(routePlacement(r.route, r.peak, null), { peakName: 'Everest' });
  assert.equal(c.all, true);
  assert.equal(c.reason, 'no section of this route could be checked: there is no terrain model for Everest');
  assert.equal(nothingCheckedFields(r.route).notChecked.length, c.total);
});

test('the mapped line is checked where a stretch cannot be measured: Annapurna above Camp 2 only, and any single section', () => {
  const found = all.flatMap((r) => gapMappedStretches(of(r).placement).map((q) => [r.id, q.where, Number(q.lengthKm.toFixed(1))]));
  assert.deepEqual(found, [['annapurna-north-face', 'above Camp 2', 0.7]]);
  // K2 with a made-up Base Camp height that does not fit the ground: one section of its own cannot be measured.
  const { route, peak } = all.find((r) => r.id === 'k2-abruzzi'), wrong = structuredClone(route);
  wrong.waypoints[0].altM = { min: 5150, max: 5150, typical: 5150 };
  const placement = routePlacement(wrong, peak, loadIndexedTerrain('k2')), k2 = { placement, coverage: hazardCoverage(placement) };
  assert.equal(hazardLines(k2.placement).length, routeLines(k2.placement).length + 1);
  assert.match(hazardLineText(k2.placement), /and the mapped route line below Camp 1$/);
  // Only mapped vertices, apart from the join to the placed camp.
  const [q] = gapMappedStretches(k2.placement);
  assert.ok(q.lines[0].slice(0, -1).every((p) => k2.placement.mapped.points.some((m) => m.x === p.x && m.y === p.y)));
  assert.equal(k2.coverage.counts.notChecked, 3, 'the section still counts as not checked');
  assert.match(coverageFields(k2.coverage).notChecked[0], /only its mapped line is checked/);
});

test('marks on the map: labels only, where both ends are placed', () => {
  assert.deepEqual(uncheckedMarks(byId('k2-abruzzi').coverage, byId('k2-abruzzi').placement).map((m) => m.label), ['Not checked: Camp 2 to Camp 4']);
  for (const r of all) for (const m of uncheckedMarks(of(r).coverage, of(r).placement, of(r).terrain)) assert.ok(Number.isFinite(m.altM) && m.kind === 'unchecked' && /^gap:\d+$/.test(m.id));
});

test('bridge: the four fields are optional, bounded, and never turn "not known" into "none"', () => {
  const clean = (extra) => sanitizePayload('hazardCells', { cellSizeKm: 0.03, cells: [], ...extra }).payload;
  assert.equal('notChecked' in clean({}), false);
  assert.deepEqual(clean({ notChecked: [] }).notChecked, []);
  assert.equal('notChecked' in clean({ notChecked: 'none' }), false);
  assert.equal('notChecked' in clean({ notChecked: Array(LIMITS.hazardSections + 1).fill('a') }), false);
  assert.deepEqual(clean({ notChecked: [7, null, '', 'A to B'] }).notChecked, ['a section with no name', 'a section with no name', 'a section with no name', 'A to B']);
  assert.equal(clean({ straight: ['x'.repeat(500)] }).straight[0].length, SECTION_TEXT_MAX);
  assert.equal('sections' in clean({ sections: 1, notChecked: ['a'], estimated: ['b'] }), false, 'a total below the names is not believed');
  assert.equal(clean({ sections: 6, notChecked: ['a'], estimated: ['b'] }).sections, 6);
  for (const sections of [-1, 1.5, '6', 1001]) assert.equal('sections' in clean({ sections }), false);
  // The largest route with the largest set of cells still fits.
  const cells = Array.from({ length: LIMITS.hazardCells }, () => [-999.999, -999.999, 8849, 0.99, 'avalanche']);
  const most = clean({ cells, basis: 'x'.repeat(300), reason: 'x'.repeat(200), sections: 9, notChecked: Array(9).fill('x'.repeat(120)) });
  assert.ok(JSON.stringify(most).length <= DEFAULT_MAX_BYTES - ENVELOPE_RESERVE);
});

test('every file that uses hazard results shows the coverage, and there is no other', () => {
  const files = ['app', 'app/views', 'core'].flatMap((d) => fs.readdirSync(new URL(`${d}/`, root)).filter((f) => f.endsWith('.js')).map((f) => `${d}/${f}`));
  const users = files.filter((f) => /hazardAlongRoute|terrainHazardAt|mergeWithRouteHazards|computeRunout|overlayCells\(|routeHazardCells|hazardCellsFor|terrainDerived/.test(fs.readFileSync(new URL(f, root), 'utf8')) && f !== 'core/hazard.js');
  // hazards-logic.js holds the shared functions; main.js hands them to the scene publisher in embed.js.
  assert.deepEqual(users.sort(), ['app/embed.js', 'app/main.js', 'app/views/hazards-logic.js', 'app/views/hazards.js', 'app/views/live.js'], 'a new output of hazard results has to show core/coverage.js and be added here');
  for (const f of ['app/embed.js', 'app/views/hazards.js', 'app/views/live.js']) assert.match(fs.readFileSync(new URL(f, root), 'utf8'), /hazardCoverage\(/, f);
});

const header = new URL('unreal/Source/Summit8000/Embed/S8KEmbedHazards.h', root);
test('the count line and the field names are the Unreal viewer\'s', { skip: fs.existsSync(header) ? false : 'S8KEmbedHazards.h is not in this checkout yet' }, () => {
  const h = fs.readFileSync(header, 'utf8');
  for (const [word, group] of [['Not checked', 'NotChecked'], ['Estimated line', 'Estimated'], ['Straight line between camps', 'Straight']]) {
    assert.ok(h.includes(`AddCount(TEXT("${word}"), Set.${group}.Names.Num())`), word);
    assert.equal(countLine({ [group[0].toLowerCase() + group.slice(1)]: 2 }, 6), `${word}: 2 of 6 sections. ${NOT_NO_HAZARD}`);
  }
  for (const f of ['notChecked', 'estimated', 'straight', 'sections']) assert.ok(h.includes(`TEXT("${f}")`), f);
  assert.ok(h.includes(`TEXT("${NOT_NO_HAZARD}")`) && h.includes('TEXT(" of %d sections")') && h.includes('TEXT("Some sections may not have been checked.")'));
  assert.equal(Number(h.match(/AsString\(\)\.Left\((\d+)\)/)[1]), SECTION_TEXT_MAX);
  assert.equal(countLine({ notChecked: 3, estimated: 2, straight: 1 }, 6), 'Not checked: 3 of 6 sections. Estimated line: 2. Straight line between camps: 1. This does not mean there is no hazard.');
  assert.equal(countLine({ estimated: 5 }, 5), 'Estimated line: 5 of 5 sections. This does not mean there is no hazard.');
  assert.equal(countLine({}, 8), '');
});
