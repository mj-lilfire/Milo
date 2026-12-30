import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  validateRoute, validatePeaks, validateDataset, toLocalKm, routePolylineKm, routeLengthKm,
  sectionForWaypointPair, descentsOnAscent, createRouteLoader, HAZARD_TYPES, FLAGS, SUMMIT_TOLERANCE_KM,
  routeUtcOffsetMinutes, UTC_OFFSET_MINUTES_RANGE,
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
  const required = ['id', 'name', 'elevationM', 'lat', 'lon', 'range', 'countries', 'coordsVerified', 'routes'];
  // Other keys are allowed: coordsBasis, previousCoords and demSummit are validated when present,
  // anything else is carried and not read by core.
  for (const p of peaks) {
    for (const k of required) assert.ok(k in p, `${p.id}: missing ${k}`);
  }
});

// The only peaks with a supported "sets-verified" change in the checked research (2026-12-29).
// Adding a peak here needs such a change; reading a value on one page is not enough.
const COORDS_VERIFIED = ['annapurna-i', 'broad-peak', 'nanga-parbat'];

test('a coordinate is marked verified only where the checked research set it verified', () => {
  assert.deepEqual(peaks.filter((p) => p.coordsVerified).map((p) => p.id).sort(), COORDS_VERIFIED);
  for (const p of peaks) {
    if (p.coordsVerified) assert.match(p.coordsBasis ?? '', /^read at source/, `${p.id}: coordsVerified without a basis`);
    else assert.match(p.coordsBasis ?? '', /^not checked at source|^value read at source .*; not marked verified because /, `${p.id}: basis must say why the position is not verified`);
  }
  // Peak and route describe the same point, so they carry the same position and the same flag.
  for (const r of routes) {
    const peak = peakById.get(r.peakId);
    const top = r.waypoints.find((w) => w.kind === 'summit');
    assert.equal(top.positionVerified, peak.coordsVerified, `${r.id}: summit positionVerified differs from the peak's coordsVerified`);
    assert.deepEqual([top.lat, top.lon], [peak.lat, peak.lon], `${r.id}: summit waypoint is not at the peak position`);
  }
  // No position is a terrain high point: that is recorded in demSummit, never used as lat/lon.
  for (const p of peaks) assert.doesNotMatch(p.coordsBasis, /^terrain high point/, p.id);
  for (const r of routes) {
    const peak = peakById.get(r.peakId);
    // only a summit waypoint can be verified, and only on a peak whose position was read at source
    for (const w of r.waypoints.filter((x) => x.positionVerified)) {
      assert.equal(w.kind, 'summit', `${r.id}/${w.id}`);
      assert.equal(peak.coordsVerified, true, `${r.id}/${w.id}`);
      assert.ok(r.flags.some((f) => f.startsWith('summit-coords')), `${r.id}: verified summit without a summit-coords flag`);
    }
    assert.equal(routeLengthKm(r, peak).positionsVerified, false, r.id);
  }
  // the "sourced from an extract" distinction lives in flags, not in the boolean
  for (const id of ['k2-abruzzi', 'nanga-parbat-kinshofer', 'gasherbrum-i-japanese-couloir', 'gasherbrum-ii-sw-ridge', 'broad-peak-west-face']) {
    const r = routes.find((x) => x.id === id);
    assert.ok(r.flags.some((f) => f.startsWith('summit-coords')), id);
    if (!peakById.get(r.peakId).coordsVerified) {
      assert.ok(r.flags.some((f) => /^summit-coords-sourced-extract.*(not checked at source|sources disagree, so positionVerified and the peak.s coordsVerified stay false)/.test(f)), id);
    }
  }
  assert.ok(FLAGS.some((f) => /counts as checked only where the peak has coordsVerified:true/.test(f)));
});

test('recalled summit coordinates say how they relate to the figure in the notes', () => {
  for (const r of routes) {
    const f = r.flags.find((x) => x.startsWith('summit-coords-recall'));
    if (!f) continue;
    // the flag describes the route's own summit waypoint; whether that matches the peak is checked with the polyline
    const top = r.waypoints.at(-1);
    assert.ok(f.includes(`${top.lat} N, ${top.lon} E`), `${r.id}: flag does not quote the stored value`);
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
  // a crevasse hazard below Camp 1 is allowed only as part of a recorded source re-check
  if (sec('bc-to-c1').hazards.some((h) => h.type === 'crevasse')) assert.match(k2.verification?.date ?? '', /^\d{4}-\d{2}-\d{2}$/);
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
      if (w.kind !== 'summit' || !peak.coordsVerified) assert.equal(w.positionVerified, false, `${r.id}/${w.id}`);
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

test('2026-season items appear only as flags that state their source status', () => {
  for (const r of routes) {
    for (const f of r.flags.filter((x) => /2026/.test(x) && /^(season|access)-2026/.test(x))) assert.match(f, /unverified|verified|read at source/, r.id);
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
  // The peak position is the terrain origin, so a summit waypoint anywhere else is drawn off the summit.
  const offOrigin = routes.map((r) => {
    const end = routePolylineKm(r, peakById.get(r.peakId)).at(-1);
    return { id: r.id, km: Math.hypot(end.x, end.y) };
  }).filter((x) => x.km >= 1e-9).map((x) => `${x.id} summit waypoint is ${(x.km * 1000).toFixed(0)} m from the peak position in peaks.json`);
  assert.deepEqual(offOrigin, []);
  for (const r of routes) {
    const peak = peakById.get(r.peakId);
    const line = routePolylineKm(r, peak);
    assert.equal(line.length, r.waypoints.length);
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
const hasEverestTerrain = existsSync(TERRAIN + 'everest.json') && existsSync(TERRAIN + 'everest.bin') && existsSync(TERRAIN + 'hma/everest.bin');
// Both Everest terrain files: the finer one the web tool shows (hma/, 15.6 m) and the 30 m file
// it falls back to. The waypoints were fitted against the 30 m file; they have to hold on both.
for (const everestFile of ['hma/everest', 'everest']) test(`everest-north-col ridge waypoints agree with the Everest terrain model (terrain/${everestFile})`, { skip: !hasEverestTerrain && 'terrain file not present' }, async () => {
  // Minimal bilinear sampler written against the shared terrain contract.
  const t = JSON.parse(await readFile(TERRAIN + everestFile + '.json', 'utf8'));
  const buf = await readFile(TERRAIN + everestFile + '.bin');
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
  const TOL_M = 75; // set for the 30 m model on steep ground; kept, not widened, for the finer grid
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

test('optional route fields: utcOffsetMinutes and verification', () => {
  const good = clone(routes.find((r) => r.id === 'dhaulagiri-ne-ridge'));
  delete good.utcOffsetMinutes; delete good.verification;
  assert.deepEqual(validateRoute(good), []); // both are optional
  assert.equal(routeUtcOffsetMinutes(good), null);

  const ok = (patch) => assert.deepEqual(validateRoute({ ...clone(good), ...patch }), [], JSON.stringify(patch));
  const bad = (patch, re) => assert.ok(validateRoute({ ...clone(good), ...patch }).some((e) => re.test(e)), JSON.stringify(patch));
  for (const off of [345, 300, 480, 0, -210, UTC_OFFSET_MINUTES_RANGE.min, UTC_OFFSET_MINUTES_RANGE.max]) {
    ok({ utcOffsetMinutes: off });
    assert.equal(routeUtcOffsetMinutes({ ...good, utcOffsetMinutes: off }), off);
  }
  for (const off of [5.75, '345', null, NaN, 900, -721]) {
    bad({ utcOffsetMinutes: off }, /utcOffsetMinutes/);
    assert.equal(routeUtcOffsetMinutes({ ...good, utcOffsetMinutes: off }), null); // never a guess
  }
  assert.equal(routeUtcOffsetMinutes(null), null);
  assert.equal(routeUtcOffsetMinutes(undefined), null);

  ok({ verification: {} });
  ok({ verification: { date: '2026-12-29', method: 'read at source', notes: 'notes.md', stillUnverified: ['camp positions'], extra: 1 } });
  bad({ verification: 'yes' }, /verification: expected an object/);
  bad({ verification: null }, /verification: expected an object/);
  bad({ verification: { date: '29 Dec 2026' } }, /verification\.date/);
  bad({ verification: { method: '' } }, /verification\.method/);
  bad({ verification: { stillUnverified: 'everything' } }, /verification\.stillUnverified/);
  bad({ verification: { stillUnverified: [1] } }, /verification\.stillUnverified/);

  // the shipped data: a stated offset is one of the three in use on these ranges, and every re-check is dated
  for (const r of routes) {
    const off = routeUtcOffsetMinutes(r);
    if ('utcOffsetMinutes' in r) assert.ok([300, 345, 480].includes(off), `${r.id}: ${r.utcOffsetMinutes}`);
    else assert.equal(off, null, r.id);
    if (r.verification) {
      assert.match(r.verification.date, /^\d{4}-\d{2}-\d{2}$/, r.id);
      assert.ok(Array.isArray(r.verification.stillUnverified), `${r.id}: a re-check must list what is still unverified`);
    }
  }
  assert.ok(FLAGS.some((f) => /utcOffsetMinutes/.test(f) && /not a time-zone rule/.test(f)));
  assert.ok(FLAGS.some((f) => /"verification" object/.test(f)));
});

test('optional peak fields: coordsBasis, previousCoords, demSummit', () => {
  const base = clone(peaks[0]);
  for (const k of ['coordsBasis', 'previousCoords', 'demSummit']) delete base[k];
  assert.deepEqual(validatePeaks([base]), []);
  const ok = (patch) => assert.deepEqual(validatePeaks([{ ...base, ...patch }]), [], JSON.stringify(patch));
  const bad = (patch, re) => assert.ok(validatePeaks([{ ...base, ...patch }]).some((e) => re.test(e)), JSON.stringify(patch));
  ok({ coordsBasis: 'terrain high point', previousCoords: { lat: 27.9881, lon: 86.925 }, demSummit: { elevM: 8738, offsetM: 97 } });
  ok({ demSummit: { elevM: 8044, offsetM: 0 } });
  bad({ coordsBasis: '' }, /coordsBasis/);
  bad({ coordsBasis: 3 }, /coordsBasis/);
  bad({ previousCoords: [27.9, 86.9] }, /previousCoords/);
  bad({ previousCoords: { lat: 127, lon: 86.9 } }, /previousCoords\.lat/);
  bad({ previousCoords: { lat: 27.9 } }, /previousCoords\.lon/);
  bad({ demSummit: 8738 }, /demSummit/);
  bad({ demSummit: { elevM: '8738', offsetM: 97 } }, /demSummit\.elevM/);
  bad({ demSummit: { elevM: 8738, offsetM: -1 } }, /demSummit\.offsetM/);
  bad({ demSummit: { elevM: 8738 } }, /demSummit\.offsetM/);
  // A peak on a finer terrain file keeps the 30 m model's figure beside the finer one.
  ok({ demSummit: { elevM: 8839, offsetM: 35, source: 'finer file', glo30: { elevM: 8738, offsetM: 97, source: '30 m file' } } });
  bad({ demSummit: { elevM: 8839, offsetM: 35, glo30: 8738 } }, /demSummit\.glo30/);
  bad({ demSummit: { elevM: 8839, offsetM: 35, glo30: { elevM: 8738 } } }, /demSummit\.glo30\.offsetM/);
  bad({ demSummit: { elevM: 8839, offsetM: 35, glo30: { elevM: 9500, offsetM: 97 } } }, /demSummit\.glo30\.elevM/);
});
