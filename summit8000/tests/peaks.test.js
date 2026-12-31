// The opening globe: rows, search, readiness, the camera and the labels.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as P from '../app/views/peaks-logic.js';
import * as G from '../app/globe-math.js';
import { openingCamera, showsEdge } from '../app/camera.js';
import { upperRoute } from '../app/views/hazards-logic.js';
import { computeReadiness } from '../tools/build_readiness.mjs';
import { manyMountains } from './helpers/many-mountains.js';

const read = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const peaks = read('data/peaks.json'), index = read('data/mountains.json'), terrainIndex = read('terrain/index.json'), readiness = read('data/readiness.json');

test('the index lists the fourteen, and height and position are those of peaks.json', () => {
  const { rows, problems } = P.mountainRows(index, peaks);
  assert.deepEqual(problems, []);
  assert.deepEqual(rows.map((r) => r.id).sort(), peaks.map((p) => p.id).sort());
  for (const r of rows) {
    const p = peaks.find((q) => q.id === r.id);
    assert.deepEqual([r.name, r.heightM, r.lat, r.lon, r.countries, r.range], [p.name, p.elevationM, p.summit.lat, p.summit.lon, p.countries, p.range]);
    assert.equal(r.collection, '8000ers');
    assert.ok(r.heightSource);
  }
  assert.equal(rows[0].name, 'Everest');
  // No second copy: a row of the index that repeats a figure must not disagree with it.
  for (const raw of index.mountains) for (const [k, q] of [['heightM', 'elevationM'], ['lat', 'lat'], ['lon', 'lon']]) {
    const p = peaks.find((x) => x.id === raw.id);
    if (p && k in raw) assert.equal(raw[k], p[q], `${raw.id} ${k}`);
  }
});

test('a new mountain is one row; a row that lacks its position is left out and named', () => {
  const row = { id: 'made-up', name: 'Made-up Peak', heightM: 6100, heightSource: 'test', lat: -20, lon: -68, countries: ['A', 'B'], range: 'Test Range', collection: 'test' };
  const { rows, problems } = P.mountainRows({ mountains: [...index.mountains, row, { id: 'no-place', name: 'X', heightM: 5 }, { ...row }] }, peaks);
  assert.equal(rows.length, 15);
  assert.equal(rows.at(-1).name, 'Made-up Peak');
  assert.equal(problems.length, 2);
  assert.deepEqual(P.readyParts(rows.at(-1), { terrainIndex, readiness }).map((p) => p.text), ['Planned']);
});

test('readiness.json is what the route files say today (run node tools/build_readiness.mjs when this fails)', async () => {
  assert.deepEqual(readiness, await computeReadiness());
});

test('readiness follows the files and the browser, and is typed nowhere', () => {
  const { rows } = P.mountainRows(index, peaks);
  const of = (id, opts = {}) => P.readyParts(rows.find((r) => r.id === id), { terrainIndex, readiness, ...opts }).map((p) => p.text);
  assert.deepEqual(of('everest'), ['3D terrain, finer', 'Route mapped']);
  assert.deepEqual(of('k2'), ['3D terrain, finer', 'Route partly mapped']);
  assert.deepEqual(of('kangchenjunga'), ['3D terrain']);
  assert.deepEqual(of('everest', { terrainIndex: { peaks: {} }, readiness: null }), ['Planned']);
  assert.deepEqual(of('makalu', { team: new Set(['makalu']) }), ['3D terrain, finer', 'Live team']);
  for (const word of ['Route mapped', '3D terrain', 'Live team', 'Planned']) assert.ok(!JSON.stringify(index.mountains).includes(word));
});

test('the sample team is never a live team; an imported file is', () => {
  const sample = { peakId: 'k2', fixes: { lead: [{ sample: true }] } };
  assert.equal(P.peaksWithRealTeam({ scenario: sample }).size, 0);
  assert.equal(P.peaksWithRealTeam({ scenario: { ...sample, fixSources: { lead: 'user' } } }).size, 0, 'fixes marked as sample do not count, whatever their source says');
  const real = { ...sample, fixes: { lead: [{ lat: 1 }] }, fixSources: { lead: 'user' } };
  assert.deepEqual([...P.peaksWithRealTeam({ scenario: real })], ['k2']);
  assert.deepEqual([...P.peaksWithRealTeam({ scenario: sample, routeSessions: { a: { scenario: { ...real, peakId: 'makalu' } } } })], ['makalu']);
});

test('search takes every word, ignores case and accents, and the range filter narrows it', () => {
  const { rows } = P.mountainRows({ mountains: [...index.mountains, { id: 'n', name: 'Ñandú', heightM: 6000, lat: 0, lon: 0, countries: ['Perú'], range: 'Andes' }] }, peaks);
  assert.deepEqual(P.findRows(rows, 'gasherbrum').map((r) => r.id), ['gasherbrum-i', 'gasherbrum-ii']);
  assert.deepEqual(P.findRows(rows, 'NANDU peru').map((r) => r.id), ['n']);
  assert.equal(P.findRows(rows, 'pakistan').length, 5);
  assert.deepEqual(P.findRows(rows, 'china', 'Jugal Himal').map((r) => r.id), ['shishapangma']);
  assert.equal(P.findRows(rows, 'zzz').length, 0);
  assert.equal(P.rangesOf(rows).reduce((n, r) => n + r.count, 0), 15);
});

test('500 made-up mountains: the list is found quickly and labels never overlap', () => {
  const { rows, problems } = P.mountainRows({ mountains: [...index.mountains, ...manyMountains(500)] }, peaks);
  assert.equal(rows.length, 514);
  assert.deepEqual(problems, []);
  const t0 = performance.now();
  for (const q of ['e', 'pe', 'peak 4', 'range 3 peak', '']) P.findRows(rows, q);
  assert.ok(performance.now() - t0 < 50);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pts = rows.map((r) => ({ id: r.id, rank: r.rank, w: 120 + rnd() * 60, x: rnd() ** 2 * 1400, y: rnd() * 850 }));
  const blocked = [[0, 90, 400, 840], [0, 0, 1440, 80]];
  const t1 = performance.now();
  const { labels, rest, groups } = G.layoutLabels(pts, { width: 1440, height: 900, blocked, max: 32 });
  assert.ok(performance.now() - t1 < 80, 'one layout is quick');
  assert.ok(groups.length < pts.length, 'close peaks share a place');
  assert.ok(labels.length > 8 && labels.length <= 32);
  assert.equal(new Set([...labels.flatMap((l) => l.ids), ...rest]).size, pts.length, 'every mountain is in a label or a dot');
  const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  labels.forEach((l, i) => {
    assert.ok(l.box[0] >= 0 && l.box[1] >= 0 && l.box[2] <= 1440 && l.box[3] <= 900);
    for (const b of blocked) assert.ok(!hit(l.box, b));
    for (const m of labels.slice(i + 1)) assert.ok(!hit(l.box, m.box), `${l.id} and ${m.id}`);
  });
});

test('close peaks share a label under the highest name, and each has a row of its own when the group is open', () => {
  const pts = [{ id: 'k2', rank: 0, x: 600, y: 400, w: 110 }, { id: 'broad', rank: 2, x: 606, y: 404, w: 140 }, { id: 'g1', rank: 1, x: 612, y: 409, w: 150 }, { id: 'far', rank: 3, x: 900, y: 400, w: 100 }];
  const shut = G.layoutLabels(pts, { width: 1200, height: 800 });
  assert.deepEqual(shut.labels.map((l) => [l.kind, l.id, l.ids.length]), [['group', 'k2', 3], ['one', 'far', 1]]);
  const open = G.layoutLabels(pts, { width: 1200, height: 800, selectedId: 'g1', open: (ids) => ids.includes('g1') });
  assert.deepEqual(open.labels.map((l) => l.id).sort(), ['broad', 'far', 'g1', 'k2']);
  assert.ok(open.labels.filter((l) => l.kind === 'row').every((l) => l.from));
});

test('the camera stands at its distance, above the ground, and a flight starts and ends where it should', () => {
  const a = { lat: 31, lon: 82, distKm: 2600, pitchDeg: 34, bearingDeg: 27 }, b = { lat: 35.88, lon: 76.51, distKm: 90, pitchDeg: 30, bearingDeg: 27 };
  const c = G.cameraAt(a);
  assert.ok(Math.abs(Math.hypot(...c.position.map((v, i) => v - c.target[i])) - 2.6) < 1e-9);
  assert.ok(Math.hypot(...c.position) > G.EARTH_R + 1);
  assert.deepEqual(G.mixPose(a, b, 0, { dip: true }), a);
  const end = G.mixPose(a, b, 1, { dip: true });
  for (const k of Object.keys(b)) assert.ok(Math.abs(end[k] - b[k]) < 1e-9, k);
  let before = Infinity;
  for (let t = 0; t <= 1; t += 0.05) { const p = G.mixPose(a, b, t, { dip: true }); assert.ok(p.distKm <= before && Math.hypot(...G.cameraAt(p).position) > G.EARTH_R + 0.03); before = p.distKm; }
  // The short way round the date line.
  assert.ok(Math.abs(G.mixPose({ ...a, lon: 170 }, { ...b, lon: -170 }, 0.5).lon) >= 179.9);
  assert.equal(G.overHorizon(G.unitAt(31, 82), c.position), true);
  assert.equal(G.overHorizon(G.unitAt(-31, -98), c.position), false);
});

test('the pictures of the globe are small, credited and named by their file', () => {
  const g = read('data/globe/globe.json');
  let bytes = 0;
  for (const k of ['land', 'shade', 'relief']) bytes += fs.statSync(new URL(`../data/globe/${g[k].file}`, import.meta.url)).size;
  assert.ok(bytes < 3e6, `${bytes} bytes`);
  assert.match(g.credits.map((c) => c.text).join(' '), /Natural Earth.*Copernicus/);
  for (const p of peaks) assert.ok(p.lat > g.relief.south + 2 && p.lat < g.relief.north - 2 && p.lon > g.relief.west + 2 && p.lon < g.relief.east - 2, p.id);
});

// ---------- framing of the Live and Hazards maps ----------

const bowl = { elevationAt: (x, y) => (Math.abs(x) > 16 || Math.abs(y) > 16 ? NaN : 8000 - 220 * Math.hypot(x, y)) };
const line = [{ x: 0, y: -9, altM: 6000 }, { x: 0, y: -5, altM: 6900 }, { x: 0, y: 0, altM: 8000 }];

test('showsEdge: a picture from far outside a tile shows its edge, one from close by does not', () => {
  const far = { position: { xKm: 0, yKm: -60, altM: 20000 }, target: { xKm: 0, yKm: 0, altM: 7000 } };
  const near = { position: { xKm: 0, yKm: -6, altM: 9000 }, target: { xKm: 0, yKm: 0, altM: 7000 } };
  assert.ok(showsEdge(bowl, far) > 0);
  assert.equal(showsEdge(bowl, near), 0);
  assert.equal(showsEdge(null, far), 0);
});

test('with sky asked for the view is level enough to show some, and the summit is above the start of the route', () => {
  const insets = { left: 0.05, right: 0.05, top: 0.15, bottom: 0.3 };
  const plain = openingCamera(line, bowl, { aspect: 0.5, insets });
  const sky = openingCamera(line, bowl, { aspect: 0.5, insets, sky: true });
  const pitch = (p) => Math.atan2((p.position.altM - p.target.altM) / 1000, Math.hypot(p.position.xKm - p.target.xKm, p.position.yKm - p.target.yKm)) * 180 / Math.PI;
  assert.ok(pitch(sky) <= 16.01, `${pitch(sky)}`);
  assert.ok(sky.position.yKm < -5, 'from the side the route comes from');
  assert.ok(plain.position && sky.unhiddenShare > 0.8);
});

test('upperRoute keeps the top of the route, two points at least', () => {
  const placed = [5000, 6000, 7000, 7900, 8600].map((altM, i) => ({ id: String(i), altM }));
  assert.deepEqual(upperRoute({ placed }).map((p) => p.altM), [7900, 8600]);
  assert.equal(upperRoute({ placed: placed.slice(0, 2) }).length, 2);
  assert.deepEqual(upperRoute(null), []);
});

test('a sourced waypoint well off the end of its mapped line says so, on every route, and is not moved', async () => {
  const R = await import('../core/routes.js');
  const { peaks: ps, routes } = await R.createRouteLoader({ readFile: (p) => fs.promises.readFile(p, 'utf8'), baseUrl: `${fileURLToPath(new URL('../data', import.meta.url))}/` }).loadAll();
  const said = [];
  for (const p of ps) for (const id of p.routes) {
    const pl = R.routePlacement(routes[id], p, null);
    for (const w of pl.waypoints) {
      const legs = pl.legs.filter((l) => l.kind === 'mapped'), km = Math.max(0, ...legs.flatMap((l) => [l.fromId === w.id ? l.joinKm.from : 0, l.toId === w.id ? l.joinKm.to : 0]));
      const end = pl.mapped?.points.at(-1), endKm = end && w.kind === 'summit' && w.placed ? Math.hypot(end.x - w.x, end.y - w.y) : 0;
      assert.equal(Boolean(w.lineGapText), w.mark === 'sourced' && (km > R.OFF_LINE_KM || (endKm > R.OFF_LINE_KM && endKm <= R.MAPPED_JOIN_MAX_KM)), `${id} ${w.id} ${km} ${endKm}`);
      const raw = routes[id].waypoints.find((q) => q.id === w.id);
      assert.deepEqual([w.lat, w.lon], [raw.lat, raw.lon]);
      if (w.lineGapText) { said.push(`${id}:${w.id}`); assert.ok(R.waypointStatusLine(w).includes(w.lineGapText)); assert.ok(R.waypointStatusText(w).includes('The route line')); assert.ok(!/\.\./.test(R.waypointStatusLine(w))); }
    }
  }
  assert.deepEqual(said.sort(), ['broad-peak-west-face:bc', 'broad-peak-west-face:summit', 'everest-south-col:bc', 'lhotse-west-face:bc']);
  const b = R.routePlacement(routes['broad-peak-west-face'], ps.find((p) => p.id === 'broad-peak'), null).waypoints.at(-1);
  assert.equal(b.lineGapText, 'The route line ends about 760 m from this marker: nothing is mapped between them.');
  const e = R.routePlacement(routes['everest-south-col'], ps.find((p) => p.id === 'everest'), null).waypoints[0];
  assert.equal(e.lineGapText, 'The route line starts about 660 m from this marker, 620 m at its nearest: the two come from different sources.');
});

// ---------- inside a 3D host ----------

test('createHostWatch: a first word, a late copy and a snapshot are no choice; another level is', async () => {
  const { createHostWatch } = await import('../app/hostCover.js');
  const w = createHostWatch(), says = (peakId, extra = {}) => ({ patch: { peakId }, accepted: { peakId }, snapshot: false, ...extra });
  w.present([{ source: 'u', capabilities: [] }]);
  assert.equal(w.on('everest'), false, 'not known yet');
  assert.equal(w.state('u', says('everest', { snapshot: true })), null);
  assert.equal(w.on('everest'), true);
  assert.equal(w.on('lhotse'), true, 'Lhotse is in the Everest level');
  assert.equal(w.state('u', says('everest')), null, 'repeated');
  assert.equal(w.state('u', says('everest', { accepted: {} })), null, 'late');
  assert.equal(w.state('u', says('k2', { accepted: {} })), null, 'older than what this page holds');
  assert.equal(w.state('u', { patch: { now: 'x' }, accepted: {} }), null);
  assert.equal(w.state('u', says('k2')), 'k2', 'its user opened another level');
  assert.equal(w.on('k2'), false, 'still opening');
  w.camera('u');
  assert.equal(w.on('k2'), true);
  const late = createHostWatch();
  late.present([{ source: 'u', capabilities: [] }]);
  assert.equal(late.state('u', says('everest')), null, 'a first word that is not a snapshot');
});

test('createHostWatch: a chosen peak counts as open only after the host has read it and spoken again', async () => {
  const { createHostWatch } = await import('../app/hostCover.js');
  const w = createHostWatch(), snap = { patch: { peakId: 'everest' }, accepted: {}, snapshot: true };
  w.present([{ source: 'a', capabilities: [] }, { source: 'b', capabilities: ['level'] }]);
  w.state('a', snap); w.state('b', snap);
  w.asked('k2', 7);
  w.camera('a');
  assert.equal(w.on('k2'), false, 'a camera from before it read the choice');
  w.pong('a', 6); w.camera('a');
  assert.equal(w.on('k2'), false, 'an answer to an older ping');
  w.pong('a', 7);
  assert.equal(w.on('k2'), false);
  w.camera('a');
  assert.equal(w.on('k2'), false, 'the second host is not there yet');
  assert.equal(w.other('k2'), 'everest');
  w.level('b', { peakId: 'k2', status: 'opening' });
  assert.equal(w.on('k2'), false);
  w.level('b', { peakId: 'k2', status: 'failed', reason: 'not built' });
  assert.equal(w.failed('k2'), 'not built');
  w.level('b', { peakId: 'k2', status: 'ready' });
  assert.equal(w.on('k2'), true);
  w.asked('k2', 8);
  assert.equal(w.on('everest'), false);
});

test('under the globe the host gets an empty route, no team and the cells of a layer that is off', async () => {
  const { createScenePublisher, createApplyShared, HAZARD_OFF_REASON } = await import('../app/embed.js');
  const { sanitizePayload } = await import('../app/bridge.js');
  const { createStore } = await import('../app/store.js');
  const peak = peaks[0], route = read(`data/routes/${peak.routes[0]}.json`), sent = [];
  let loads = 0;
  const store = createStore({ route, peak, scenario: {}, now: '2027-05-20T00:00:00Z', layers: { hazards: true } });
  const pub = createScenePublisher({ store, isDriver: () => true, send: (type, payload) => { const r = sanitizePayload(type, payload); assert.ok(r.ok, type); sent.push([type, r.payload]); return true; },
    teamView: () => [{ id: 'a', name: 'A', position: { xKm: 0, yKm: 0, altM: 8000 }, sample: true }], hazardCellsFor: () => ({ cells: [], sampled: 0 }), loadTerrain: async () => { loads += 1; return null; }, defer: (f) => f() });
  pub.cover(true);
  await new Promise((r) => { setTimeout(r, 20); });
  const last = (t) => sent.filter(([k]) => k === t).at(-1)?.[1];
  assert.deepEqual([last('route').routeId, last('route').waypoints.length, last('route').polyline.length], [null, 0, 0]);
  assert.equal(last('markers').markers.length, 0);
  assert.equal(last('hazardCells').status, 'working');
  assert.equal(last('hazardCells').reason, HAZARD_OFF_REASON);
  assert.ok(last('hazardCells').notChecked.length > 0);
  assert.equal(loads, 0, 'nothing is loaded for it');
  pub.cover(false);
  await new Promise((r) => { setTimeout(r, 20); });
  assert.equal(last('route').routeId, route.id);
  assert.equal(last('markers').markers.length, 1);
  pub.stop();
  // null in the shared state is no choice of a route, and does not hide the peak that came with it.
  const chosen = [], apply = createApplyShared({ dataset: { peaks, routes: { 'k2-abruzzi': {} } }, selectRoute: (id) => chosen.push(id) });
  apply({ routeId: null }, store);
  assert.deepEqual(chosen, []);
  apply({ routeId: null, peakId: 'k2' }, store);
  assert.deepEqual(chosen, ['k2-abruzzi']);
});
