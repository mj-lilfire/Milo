import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  validateRoute, validatePeaks, validateDataset, toLocalKm, routePolylineKm, routeLengthKm,
  sectionForWaypointPair, descentsOnAscent, createRouteLoader, HAZARD_TYPES, FLAGS, SUMMIT_TOLERANCE_KM,
} from '../core/routes.js';

const DATA = fileURLToPath(new URL('../data/', import.meta.url));
const readJson = async (rel) => JSON.parse(await readFile(DATA + rel, 'utf8'));
const peaks = await readJson('peaks.json');
const routeFiles = (await readdir(DATA + 'routes')).filter((f) => f.endsWith('.json')).sort();
const routes = await Promise.all(routeFiles.map((f) => readJson('routes/' + f)));
const peakById = new Map(peaks.map((p) => [p.id, p]));
const clone = (o) => JSON.parse(JSON.stringify(o));

const EXPECTED_ROUTES = [
  'everest-south-col', 'everest-north-col', 'kangchenjunga-sw-face', 'lhotse-west-face', 'makalu-nw-ridge',
  'cho-oyu-nw-ridge', 'dhaulagiri-ne-ridge', 'manaslu-ne-face', 'annapurna-north-face', 'shishapangma-north',
  'k2-abruzzi', 'nanga-parbat-kinshofer', 'gasherbrum-i-japanese-couloir', 'gasherbrum-ii-sw-ridge', 'broad-peak-west-face',
];

test('peaks.json validates and holds the fourteen peaks', () => {
  assert.deepEqual(validatePeaks(peaks), []);
  assert.equal(peaks.length, 14);
  assert.deepEqual(peaks.map((p) => p.id).sort(), [
    'annapurna-i', 'broad-peak', 'cho-oyu', 'dhaulagiri', 'everest', 'gasherbrum-i', 'gasherbrum-ii',
    'k2', 'kangchenjunga', 'lhotse', 'makalu', 'manaslu', 'nanga-parbat', 'shishapangma',
  ]);
  for (const p of peaks) {
    assert.deepEqual(Object.keys(p), ['id', 'name', 'elevationM', 'lat', 'lon', 'range', 'countries', 'coordsVerified', 'routes']);
  }
});

test('no coordinate is marked verified: none was checked at source', () => {
  assert.deepEqual(peaks.filter((p) => p.coordsVerified).map((p) => p.id), []);
  for (const r of routes) {
    assert.deepEqual(r.waypoints.filter((w) => w.positionVerified).map((w) => w.id), [], r.id);
    assert.equal(routeLengthKm(r, peakById.get(r.peakId)).positionsVerified, false, r.id);
  }
  // the "sourced from an extract" distinction lives in flags, not in the boolean
  for (const id of ['k2-abruzzi', 'nanga-parbat-kinshofer', 'gasherbrum-i-japanese-couloir', 'gasherbrum-ii-sw-ridge', 'broad-peak-west-face']) {
    assert.ok(routes.find((r) => r.id === id).flags.some((f) => /^summit-coords-sourced-extract.*not checked at source/.test(f)), id);
  }
  assert.ok(FLAGS.some((f) => /coordsVerified and positionVerified are false for every peak/.test(f)));
});

test('recalled summit coordinates say how they relate to the figure in the notes', () => {
  for (const r of routes) {
    const f = r.flags.find((x) => x.startsWith('summit-coords-recall'));
    if (!f) continue;
    const peak = peakById.get(r.peakId);
    assert.ok(f.includes(`${peak.lat} N, ${peak.lon} E`), `${r.id}: flag does not quote the stored value`);
    assert.match(f, /not the three-decimal recalled value/, r.id);
  }
  const nepalTibet = routes.filter((r) => !['k2', 'nanga-parbat', 'gasherbrum-i', 'gasherbrum-ii', 'broad-peak'].includes(r.peakId));
  for (const r of nepalTibet) assert.ok(r.flags.some((f) => /^summit-coords(-recall)?:/.test(f)), `${r.id}: no summit-coords flag`);
});

test('no waypoint carries an altitude the notes do not have (Shishapangma starts at Camp 1)', () => {
  const r = routes.find((x) => x.id === 'shishapangma-north');
  assert.deepEqual(r.waypoints.map((w) => w.id), ['c1', 'c2', 'c3', 'summit']);
  assert.deepEqual(r.waypoints.map((w) => w.altM.typical), [6350, 6800, 7300, 8027]);
  assert.equal(r.waypoints[0].kind, 'camp');
  assert.ok(r.flags.some((f) => f.startsWith('start-above-basecamp:c1')));
  assert.ok(r.flags.some((f) => f.startsWith('omitted-feature') && /Central Summit/.test(f)));
  assert.ok(!JSON.stringify(r.waypoints).includes('5600') && !JSON.stringify(r.waypoints).includes('8008'));
  // the escape hatch is explicit: without the flag the same file is rejected
  const bare = clone(r);
  bare.flags = bare.flags.filter((f) => !f.startsWith('start-above-basecamp'));
  assert.ok(validateRoute(bare).some((e) => /basecamp/.test(e)));
  bare.flags.push('start-above-basecamp:c2 wrong waypoint');
  assert.ok(validateRoute(bare).some((e) => /basecamp/.test(e)));
});

test('hazards and fixed ropes the notes do not support are not asserted', () => {
  const k2 = routes.find((r) => r.id === 'k2-abruzzi');
  const sec = (id) => k2.sections.find((s) => s.id === id);
  assert.ok(!sec('bc-to-c1').hazards.some((h) => h.type === 'crevasse'));
  assert.ok(!sec('c4-to-bottleneck').hazards.some((h) => h.type === 'cold'));
  assert.equal(sec('bc-to-c1').fixedRope, null);
  assert.equal(sec('bottleneck-to-summit').fixedRope, null);
  assert.ok(k2.flags.some((f) => f.startsWith('fixed-rope:') && /null on bc-to-c1/.test(f)));
  const dh = routes.find((r) => r.id === 'dhaulagiri-ne-ridge');
  assert.ok(dh.flags.some((f) => f.startsWith('hazard-localisation') && /1998/.test(f)));
});

test('all fifteen standard routes are present, one file per id', () => {
  assert.deepEqual(routes.map((r) => r.id).sort(), [...EXPECTED_ROUTES].sort());
  for (const [i, r] of routes.entries()) assert.equal(routeFiles[i], r.id + '.json');
});

test('every route file validates', () => {
  for (const r of routes) assert.deepEqual(validateRoute(r), [], r.id);
});

test('every route peakId exists and the peak lists the route', () => {
  for (const r of routes) {
    const peak = peakById.get(r.peakId);
    assert.ok(peak, `${r.id}: unknown peakId ${r.peakId}`);
    assert.ok(peak.routes.includes(r.id), `${r.id} not listed on ${peak.id}`);
  }
  const listed = peaks.flatMap((p) => p.routes).sort();
  assert.deepEqual(listed, routes.map((r) => r.id).sort());
});

test('waypoints run base camp to summit with non-decreasing typical altitude unless a descent is flagged', () => {
  for (const r of routes) {
    const startsHigh = r.flags.some((f) => f.startsWith(`start-above-basecamp:${r.waypoints[0].id}`));
    assert.equal(r.waypoints[0].kind, startsHigh ? 'camp' : 'basecamp', r.id);
    assert.equal(r.waypoints.at(-1).kind, 'summit', r.id);
    for (const id of descentsOnAscent(r)) {
      assert.ok(r.flags.some((f) => f.startsWith(`descent:${id}`)), `${r.id}: unflagged descent at ${id}`);
    }
  }
});

test('every section endpoint exists and sections chain the waypoint order', () => {
  for (const r of routes) {
    const ids = new Set(r.waypoints.map((w) => w.id));
    for (const s of r.sections) {
      assert.ok(ids.has(s.from), `${r.id}/${s.id}: from ${s.from}`);
      assert.ok(ids.has(s.to), `${r.id}/${s.id}: to ${s.to}`);
    }
    assert.equal(r.sections.length, r.waypoints.length - 1, r.id);
    r.waypoints.slice(1).forEach((w, i) => {
      const hit = sectionForWaypointPair(r, r.waypoints[i].id, w.id);
      assert.ok(hit && !hit.reversed, `${r.id}: no section ${r.waypoints[i].id} -> ${w.id}`);
    });
  }
});

test('summit waypoint lies within 1.5 km of the peak position and inside its altitude range', () => {
  assert.equal(SUMMIT_TOLERANCE_KM, 1.5);
  for (const r of routes) {
    const peak = peakById.get(r.peakId);
    const top = r.waypoints.at(-1);
    const { x, y } = toLocalKm(top.lat, top.lon, peak.lat, peak.lon);
    assert.ok(Math.hypot(x, y) <= 1.5, `${r.id}: summit ${Math.hypot(x, y).toFixed(2)} km off`);
    assert.ok(top.altM.min <= peak.elevationM && peak.elevationM <= top.altM.max, `${r.id}: summit altitude vs peak elevation`);
  }
});

test('whole dataset passes cross-file validation', () => {
  assert.deepEqual(validateDataset(peaks, routes), []);
});

test('unsourced positions are marked unverified and every route says so', () => {
  for (const r of routes) {
    const peak = peakById.get(r.peakId);
    for (const w of r.waypoints) {
      assert.equal(w.positionVerified, false, `${r.id}/${w.id}`);
      if (w.kind === 'summit') assert.equal(peak.coordsVerified, false, `${r.id}/${w.id}`);
    }
    assert.ok(r.flags.some((f) => f.startsWith('positions-approximate')), `${r.id}: missing positions flag`);
    assert.ok(r.flags.some((f) => f.startsWith('unverified-at-source')), `${r.id}: missing source-status flag`);
    assert.ok(r.sources.length > 0, `${r.id}: no sources`);
  }
});

test('gaps in the notes stay null and are flagged', () => {
  const byId = new Map(routes.map((r) => [r.id, r]));
  for (const id of ['k2-abruzzi', 'nanga-parbat-kinshofer', 'gasherbrum-i-japanese-couloir', 'gasherbrum-ii-sw-ridge', 'broad-peak-west-face']) {
    const r = byId.get(id);
    assert.equal(r.summitDay.turnaround, null, id);
    assert.ok(r.flags.some((f) => /turnaround/.test(f)), `${id}: turnaround gap not flagged`);
  }
  for (const r of routes) {
    if (r.summitDay.turnaround === null) assert.ok(r.flags.some((f) => /turnaround/.test(f)), `${r.id}: null turnaround not flagged`);
    const empty = r.sections.filter((s) => s.hazards.length === 0);
    if (empty.length) assert.ok(r.flags.some((f) => f.includes('no sourced hazard detail')), `${r.id}: empty hazards not flagged`);
  }
});

test('2026-season items appear only as flags marked unverified', () => {
  for (const r of routes) {
    for (const f of r.flags.filter((x) => /2026/.test(x) && /^(season|access)-2026/.test(x))) assert.match(f, /unverified/, r.id);
    const body = JSON.stringify({ ...r, flags: [], sources: [] });
    assert.ok(!/season-2026|access-2026/.test(body), `${r.id}: 2026 item outside flags`);
  }
  for (const id of ['everest-north-col', 'cho-oyu-nw-ridge', 'shishapangma-north']) {
    assert.ok(routes.find((r) => r.id === id).flags.some((f) => f.startsWith('access-2026 [unverified')), id);
  }
});

test('shared lower routes use identical waypoints', () => {
  const byId = new Map(routes.map((r) => [r.id, r]));
  const head = (id, n) => byId.get(id).waypoints.slice(0, n);
  assert.deepEqual(head('lhotse-west-face', 4), head('everest-south-col', 4));
  assert.deepEqual(head('gasherbrum-i-japanese-couloir', 2), head('gasherbrum-ii-sw-ridge', 2));
});

test('validateRoute reports schema errors', () => {
  const good = routes[0];
  assert.ok(validateRoute(null).length > 0);
  const cases = [
    [(r) => { r.sections[0].hazards.push({ type: 'yeti', severity: 2, note: 'x' }); }, /unknown hazard type/],
    [(r) => { r.sections[0].hazards.push({ type: 'fall', severity: 4, note: 'x' }); }, /severity/],
    [(r) => { r.sections[0].to = 'nowhere'; }, /unknown waypoint id/],
    [(r) => { r.waypoints[1].lat = null; }, /lat/],
    [(r) => { r.waypoints[1].altM = { min: 6000, max: 5000, typical: 5500 }; }, /altM/],
    [(r) => { r.waypoints[1].id = r.waypoints[0].id; }, /duplicate id/],
    [(r) => { r.waypoints[0].kind = 'camp'; }, /basecamp/],
    [(r) => { r.sections[0].hoursUp = { min: 5, max: 2 }; }, /min 5 > max 2/],
    [(r) => { r.sections[0].fixedRope = 'yes'; }, /fixedRope/],
    [(r) => { delete r.summitDay.hoursRoundTrip; }, /hoursRoundTrip/],
    [(r) => { r.oxygen = {}; }, /oxygen/],
    [(r) => { r.sources = ['not a url']; }, /sources/],
    [(r) => { delete r.flags; }, /flags/],
    [(r) => { r.id = 'Bad Id'; }, /kebab/],
  ];
  for (const [mutate, pattern] of cases) {
    const r = clone(good);
    mutate(r);
    const errs = validateRoute(r);
    assert.ok(errs.some((e) => pattern.test(e)), `expected ${pattern}, got ${JSON.stringify(errs)}`);
  }
});

test('validatePeaks and validateDataset report errors', () => {
  assert.ok(validatePeaks({}).length > 0);
  const bad = clone(peaks);
  bad[0].coordsVerified = 'no';
  bad[1].id = bad[0].id;
  bad[2].lat = 123;
  const errs = validatePeaks(bad);
  assert.ok(errs.some((e) => /coordsVerified/.test(e)));
  assert.ok(errs.some((e) => /duplicate id/.test(e)));
  assert.ok(errs.some((e) => /lat/.test(e)));

  const moved = clone(routes);
  moved[0].waypoints.at(-1).lat += 0.05;
  assert.ok(validateDataset(peaks, moved).some((e) => /km from the peak/.test(e)));

  const dipped = clone(routes);
  dipped[0].waypoints[2].altM = { min: 100, max: 100, typical: 100 };
  assert.ok(validateDataset(peaks, dipped).some((e) => /altitude drops/.test(e)));
  dipped[0].flags.push(`descent:${dipped[0].waypoints[2].id} test`);
  assert.ok(!validateDataset(peaks, dipped).some((e) => /altitude drops at "c/.test(e) && e.includes(dipped[0].waypoints[2].id + '"')));

  const orphan = clone(routes);
  orphan[0].peakId = 'olympus-mons';
  assert.ok(validateDataset(peaks, orphan).some((e) => /not in peaks/.test(e)));
  assert.ok(validateDataset(peaks, routes.slice(1)).some((e) => /missing or invalid/.test(e)));
});

test('toLocalKm follows the project convention', () => {
  assert.deepEqual(toLocalKm(28, 86, 28, 86), { x: 0, y: 0 });
  const p = toLocalKm(28.01, 86.01, 28, 86);
  assert.ok(Math.abs(p.y - 1.1095) < 1e-9);
  assert.ok(Math.abs(p.x - 0.01 * Math.cos((28 * Math.PI) / 180) * 111.32) < 1e-9);
  assert.ok(toLocalKm(27.9, 85.9, 28, 86).x < 0 && toLocalKm(27.9, 85.9, 28, 86).y < 0);
});

test('routePolylineKm ends at the origin and routeLengthKm carries its uncertainty', () => {
  for (const r of routes) {
    const peak = peakById.get(r.peakId);
    const line = routePolylineKm(r, peak);
    assert.equal(line.length, r.waypoints.length);
    const end = line.at(-1);
    assert.ok(Math.hypot(end.x, end.y) < 1e-9, r.id);
    assert.equal(line[0].altM, r.waypoints[0].altM.typical);
    const len = routeLengthKm(r, peak);
    assert.ok(len.horizontalKm > 1 && len.horizontalKm < 40, `${r.id}: ${len.horizontalKm}`);
    assert.ok(len.slopeKm >= len.horizontalKm);
    assert.equal(len.isLowerBound, true);
    assert.equal(len.positionsVerified, false);
    assert.ok(len.uncertainty.length > 0);
    // Base camp should sit a plausible distance from the summit.
    const d0 = Math.hypot(line[0].x, line[0].y);
    assert.ok(d0 > 2 && d0 < 25, `${r.id}: base camp ${d0.toFixed(1)} km from summit`);
  }
});

test('sectionForWaypointPair works in both directions', () => {
  const r = routes.find((x) => x.id === 'k2-abruzzi');
  assert.equal(sectionForWaypointPair(r, 'c2', 'c3').section.id, 'black-pyramid');
  assert.equal(sectionForWaypointPair(r, 'c3', 'c2').reversed, true);
  assert.equal(sectionForWaypointPair(r, 'bc', 'summit'), null);
});

test('loader works with an injected readFile and an injected fetch', async () => {
  const viaFile = await createRouteLoader({ readFile: (p) => readFile(p, 'utf8'), baseUrl: DATA }).loadAll();
  assert.deepEqual(viaFile.errors, []);
  assert.equal(viaFile.peaks.length, 14);
  assert.equal(Object.keys(viaFile.routes).length, 15);
  assert.equal(viaFile.flags, FLAGS);

  const calls = [];
  const fakeFetch = async (url) => {
    calls.push(url);
    try {
      const text = await readFile(DATA + url.replace('https://example.test/data/', ''), 'utf8');
      return { ok: true, status: 200, json: async () => JSON.parse(text) };
    } catch {
      return { ok: false, status: 404, json: async () => ({}) };
    }
  };
  const loader = createRouteLoader({ fetch: fakeFetch, baseUrl: 'https://example.test/data' });
  const all = await loader.loadAll();
  assert.deepEqual(all.errors, []);
  assert.equal(calls[0], 'https://example.test/data/peaks.json');
  assert.equal((await loader.loadRoute('k2-abruzzi')).peakId, 'k2');
  await assert.rejects(() => loader.loadRoute('no-such-route'), /HTTP 404/);
  assert.throws(() => loader.loadRoute('../peaks'), /invalid route id/);
  assert.throws(() => createRouteLoader({}), /fetch or readFile/);
});

test('core/routes.js has no node: imports and data names no hazard type outside the contract', async () => {
  const src = await readFile(fileURLToPath(new URL('../core/routes.js', import.meta.url)), 'utf8');
  assert.ok(!/from\s+['"]node:/.test(src) && !/require\(/.test(src));
  for (const r of routes) for (const s of r.sections) for (const hz of s.hazards) assert.ok(HAZARD_TYPES.includes(hz.type));
});

const TERRAIN = fileURLToPath(new URL('../terrain/', import.meta.url));
const hasEverestTerrain = existsSync(TERRAIN + 'everest.json') && existsSync(TERRAIN + 'everest.bin');
test('everest-north-col ridge waypoints agree with the Everest terrain model', { skip: !hasEverestTerrain && 'terrain file not present' }, async () => {
  // Minimal bilinear sampler written against the shared terrain contract.
  const t = JSON.parse(await readFile(TERRAIN + 'everest.json', 'utf8'));
  const buf = await readFile(TERRAIN + 'everest.bin');
  const cell = (r, c) => buf.readUInt16LE(2 * (r * t.cols + c)) / t.elevScale;
  const demAt = (lat, lon) => {
    const { x, y } = toLocalKm(lat, lon, t.lat0, t.lon0);
    const c = ((x - t.x0Km) / (t.x1Km - t.x0Km)) * (t.cols - 1);
    const r = ((t.y1Km - y) / (t.y1Km - t.y0Km)) * (t.rows - 1);
    if (c < 0 || r < 0 || c > t.cols - 1 || r > t.rows - 1) return null;
    const c0 = Math.min(Math.floor(c), t.cols - 2);
    const r0 = Math.min(Math.floor(r), t.rows - 2);
    const fc = c - c0;
    const fr = r - r0;
    return (cell(r0, c0) * (1 - fc) + cell(r0, c0 + 1) * fc) * (1 - fr) + (cell(r0 + 1, c0) * (1 - fc) + cell(r0 + 1, c0 + 1) * fc) * fr;
  };
  const r = routes.find((x) => x.id === 'everest-north-col');
  const TOL_M = 75; // 30 m model on steep ground
  for (const id of ['c1', 'c2', 'c3', 'first-step', 'second-step', 'third-step']) {
    const w = r.waypoints.find((x) => x.id === id);
    const e = demAt(w.lat, w.lon);
    assert.ok(e !== null && e >= w.altM.min - TOL_M && e <= w.altM.max + TOL_M, `${id}: terrain ${e?.toFixed(0)} m vs altM ${w.altM.min}-${w.altM.max}`);
    assert.equal(w.positionVerified, false);
  }
  assert.ok(r.flags.some((f) => f.startsWith('terrain-fit')));
  // every waypoint the terrain cannot support says so in a flag
  for (const w of r.waypoints) {
    const e = demAt(w.lat, w.lon);
    const mismatch = e === null || e < w.altM.min - 200 || e > w.altM.max + 200;
    const flagged = r.flags.some((f) => f.startsWith('terrain-mismatch') && f.toLowerCase().includes(w.name.split(' (')[0].toLowerCase()));
    if (mismatch) assert.ok(flagged || /base camp/i.test(w.name) && r.flags.some((f) => /terrain-mismatch.*base camp/i.test(f)), `${w.id}: terrain ${e === null ? 'outside tile' : e.toFixed(0) + ' m'} not flagged`);
  }
  const c2Flag = r.flags.find((f) => f.startsWith('c2-altitude-disagreement'));
  assert.doesNotMatch(c2Flag, /midpoint placeholder/);
});
