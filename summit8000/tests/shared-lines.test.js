// Stretches of a mapped line used by a second route (data/shared-stretches.json).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildSharedLines, stretchPoints } from '../tools/build_shared_lines.mjs';
import { routePlacement, placementNotes, validateRoute } from '../core/routes.js';
import { hazardCoverage } from '../core/coverage.js';
import { routeNotes } from '../app/flyover-path.js';
import { routeGpx, groundKm } from '../app/gpx.js';
import { loadIndexedTerrain } from './helpers/terrain-files.js';

const text = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n'), read = (p) => JSON.parse(text(p));
const entries = read('data/shared-stretches.json'), lhotse = read('data/routes/lhotse-west-face.json'), everest = read('data/routes/everest-south-col.json');
const L = lhotse.routeLine, E = everest.routeLine;

test('the route files are what tools/build_shared_lines.mjs writes, and every entry gives its reason', () => {
  for (const [f, t] of Object.entries(buildSharedLines())) assert.ok(text(f) === t, `${f} is out of date: run node tools/build_shared_lines.mjs`);
  for (const e of entries) assert.ok(e.reason.length > 80 && e.words.length > 20 && /^\d{4}-\d\d-\d\d$/.test(e.checkedOn), e.route);
  // Only the routes with an entry carry one, and the route a stretch comes from does not.
  for (const f of fs.readdirSync(new URL('../data/routes/', import.meta.url))) { const r = read(`data/routes/${f}`); assert.equal(Boolean(r.routeLine?.shared), entries.some((e) => e.route === r.id), r.id); }
});

test('Lhotse follows the Everest line vertex for vertex to the cut before it bends to the South Col, and no further', () => {
  const n = L.points.length;
  assert.deepEqual(L.points.slice(0, n - 1), E.points.slice(0, n - 1), 'the same mapped vertices, from the first');
  assert.equal(L.shared[0].afterPoint, 482);
  assert.equal(L.shared[0].joined, true, 'they meet at the same vertex: one line, no break');
  assert.equal(L.breaksAfter, undefined);
  const m = (a, b) => groundKm(...a, ...b) * 1000, cut = L.points[n - 1], [before, bend] = [E.points[n - 2], E.points[n - 1]];
  assert.ok(Math.abs(m(before, cut) + m(cut, bend) - m(before, bend)) < 0.5, 'the end lies on the mapped segment');
  assert.ok(m(cut, bend) > 15 && m(cut, bend) < 25);
  assert.equal(E.points.length, 611);
});

test('what is said of the longer line: its end, its source, and that Camp 3 to Camp 4 is still not mapped through', () => {
  const peak = read('data/peaks.json').find((p) => p.id === 'lhotse'), pl = routePlacement(lhotse, peak, loadIndexedTerrain('lhotse'));
  assert.ok(routeNotes(pl).includes('Mapped route ends 580 m beyond Camp 3. Upper route not shown.'));
  for (const said of [placementNotes(pl).join(' '), routeGpx({ peak, route: lhotse, placement: pl })]) assert.match(said, /Above Camp 3 the line is the Everest South Col line, used here because the two routes share it.*heatmap, not surveyed/);
  const c = hazardCoverage(pl);
  assert.deepEqual(c.counts, { notChecked: 0, estimated: 2, straight: 0, mapped: 3 });
  assert.match(c.text, /Camp 3 to Camp 4 follows the mapped line for part of the way, then a straight line of 0\.5 km to a position that has no source\./);
  assert.equal(pl.mapped.reachesTop, false);
});

test('a stretch that does not meet the line stays a piece of its own; a wrong entry is refused', () => {
  const e = entries[0], build = (x) => JSON.parse(buildSharedLines([{ ...e, ...x }])['data/routes/lhotse-west-face.json']);
  const apart = build({ start: E.points[486] });
  assert.deepEqual(apart.routeLine.breaksAfter, [482]);
  assert.equal(apart.routeLine.shared[0].joined, false);
  assert.deepEqual(validateRoute(apart), []);
  assert.throws(() => build({ end: [27.9675, 86.9240] }), /m from the line it is said to be on/);
  assert.throws(() => build({ start: e.end, end: e.start }), /lower end first/);
  const cut = stretchPoints({ points: E.points, breaksAfter: [500] }, { ...e, start: E.points[501] });
  assert.equal(cut.length, 4);
  assert.throws(() => stretchPoints({ points: E.points, breaksAfter: [490] }, e), /crosses a break/);
  const bad = structuredClone(lhotse); delete bad.routeLine.shared[0].reason;
  assert.ok(validateRoute(bad).some((x) => /routeLine\.shared/.test(x)));
});
