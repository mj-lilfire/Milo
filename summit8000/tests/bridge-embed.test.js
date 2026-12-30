// How the app shell uses the bridge (app/embed.js): the mappings between the store and the
// protocol, the scene data, and which docked panel sends it. Uses the real bridge and the
// real route data; no browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createStore, routePatch, DEFAULT_LAYERS } from '../app/store.js';
import { buildSampleScenario } from '../app/scenario.js';
import { loadIndexedTerrain, loadGlo30Terrain } from './helpers/terrain-files.js';
import { createBridge, sanitizePayload, sanitizeStatePatch, readEmbedMode, LIMITS } from '../app/bridge.js';
import {
  PANEL_PARTS, DRIVER_ORDER, sourceIdFor, isSceneDriver, toShared, createApplyShared, routeScene, markersScene,
  hazardScene, sunForClock, openingCameraShared, cameraReadout, createScenePublisher, markerNear, syncCloudLook,
  hazardStatusScene, hazardInfo, createHazardRefusals, HAZARD_OFF_REASON,
} from '../app/embed.js';
import { teamView } from '../app/views/live-logic.js';
import { routeHazardCells, hostHazardState, hazardWords, HAZARD_SAY } from '../app/views/hazards-logic.js';
import { routePolylineKm, routePlacement } from '../core/routes.js';
import * as hazard from '../core/hazard.js';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(fs.readFileSync(new URL(p, root), 'utf8'));
const peaks = read('data/peaks.json').peaks ?? read('data/peaks.json');
const routes = Object.fromEntries(peaks.flatMap((p) => p.routes).map((id) => [id, read(`data/routes/${id}.json`)]));
const dataset = { peaks, routes };
const peakOf = (route) => peaks.find((p) => p.id === route.peakId);

function stateFor(routeId, base = { layers: { ...DEFAULT_LAYERS } }) {
  const route = routes[routeId], peak = peakOf(route);
  return { ...base, ...routePatch(base, { route, peak, terrain: null, buildScenario: () => buildSampleScenario(route, peak) }) };
}

// Two pages and a host on one wire: what one sends, the others receive.
function wire() {
  const ends = new Map();
  return {
    transport(name) {
      return {
        name,
        start(h) { ends.set(name, h); h.onStatus('open'); },
        send(text) { for (const [other, h] of [...ends]) if (other !== name) h.onMessage(text); return true; },
        stop() { ends.delete(name); },
      };
    },
  };
}
const noTimers = { setTimeout: () => 0, clearTimeout: () => {} };

// A page as main.js sets it up: store, selectRoute, bridge with the two mappers.
function page(net, embed, routeId = 'everest-south-col') {
  const store = createStore(stateFor(routeId));
  const selected = [];
  const selectRoute = (id, opts = {}) => {
    selected.push({ id, ...opts });
    const route = routes[id], peak = peakOf(route);
    const patch = routePatch(store.get(), { route, peak, terrain: null, buildScenario: () => buildSampleScenario(route, peak) });
    if (typeof opts.now === 'string') patch.now = opts.now;
    store.set({ ...patch, ...(opts.extra ?? {}) });
  };
  const sourceId = sourceIdFor(embed, () => Math.random());
  const bridge = createBridge({
    store, transport: net.transport(sourceId), role: embed.mode === 'panel' ? 'panel' : 'ui', sourceId, timers: noTimers,
    toShared, applyShared: createApplyShared({ dataset, selectRoute }),
  });
  return { store, bridge, selectRoute, selected, sourceId, embed };
}

test('each docked panel has a part of the Live screen, and the scene job has an order', () => {
  assert.deepEqual(Object.keys(PANEL_PARTS).sort(), ['bottom', 'left', 'right', 'top']);
  assert.deepEqual(Object.values(PANEL_PARTS).map((p) => p.part).sort(), ['band', 'rail', 'side', 'topbar']);
  assert.deepEqual([...DRIVER_ORDER].sort(), ['bottom', 'left', 'right', 'top']);
  assert.equal(DRIVER_ORDER[0], 'left', 'the team panel sends the markers');
});

test('source ids name the panel and stay valid protocol ids', () => {
  for (const panel of ['left', 'right', 'bottom', 'top']) {
    const id = sourceIdFor(readEmbedMode(`?embed=panel&panel=${panel}`));
    assert.match(id, new RegExp(`^panel-${panel}-[0-9a-z]{8}$`));
  }
  assert.match(sourceIdFor(readEmbedMode('?embed=overlay')), /^ui-[0-9a-z]{8}$/);
  assert.match(sourceIdFor(readEmbedMode('')), /^ui-[0-9a-z]{8}$/);
});

test('isSceneDriver: one page among the panels, by panel order then id; a page on its own always', () => {
  const panel = (name) => readEmbedMode(`?embed=panel&panel=${name}`);
  const peers = (...ids) => ids.map((source) => ({ source, role: source.startsWith('panel') ? 'panel' : source === 'unreal' ? 'viewer' : 'ui' }));
  assert.equal(isSceneDriver(readEmbedMode('?embed=overlay'), 'ui-aaaaaaaa', peers('panel-left-aaaaaaaa')), true);
  assert.equal(isSceneDriver(readEmbedMode(''), 'ui-aaaaaaaa', []), true);
  const all = ['panel-top-aaaaaaaa', 'panel-left-zzzzzzzz', 'panel-right-bbbbbbbb', 'panel-bottom-cccccccc', 'unreal'];
  const driversOf = (ids) => ids.filter((id) => id.startsWith('panel')).filter((id) => isSceneDriver(panel(id.split('-')[1]), id, peers(...ids.filter((o) => o !== id))));
  assert.deepEqual(driversOf(all), ['panel-left-zzzzzzzz']);
  assert.deepEqual(driversOf(all.filter((id) => !id.includes('left'))), ['panel-bottom-cccccccc']);
  assert.deepEqual(driversOf(['panel-top-aaaaaaaa', 'unreal']), ['panel-top-aaaaaaaa']);
  // Two pages for the same dock (a reload overlapping the old page): the lower id.
  assert.deepEqual(driversOf(['panel-left-bbbbbbbb', 'panel-left-aaaaaaaa']), ['panel-left-aaaaaaaa']);
  // A peer whose id does not name a panel never outranks one that does.
  assert.equal(isSceneDriver(panel('top'), 'panel-top-aaaaaaaa', [{ source: 'panel-7c0d93bq', role: 'panel' }]), true);
});

test('toShared gives ids and protocol-valid values for every shared key', () => {
  const st = { ...stateFor('k2-abruzzi'), camera: openingCameraShared(routes['k2-abruzzi'], peakOf(routes['k2-abruzzi'])), selectedMemberId: 'lead', weatherScenario: 'clear' };
  st.sun = sunForClock(st.now, st.peak);
  const shared = toShared(st);
  assert.equal(shared.peakId, 'k2');
  assert.equal(shared.routeId, 'k2-abruzzi');
  assert.match(shared.now, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
  const { patch, rejected, unknown } = sanitizeStatePatch(shared);
  assert.deepEqual(rejected, []);
  assert.deepEqual(unknown, []);
  assert.deepEqual(Object.keys(patch).sort(), ['camera', 'layers', 'now', 'peakId', 'routeId', 'selectedMemberId', 'sun', 'weatherScenario']);
  // Before a route is chosen there is nothing to share but the layers.
  assert.deepEqual(toShared({ layers: {} }), { peakId: null, routeId: null, now: null, selectedMemberId: null, layers: {}, camera: null, sun: null, weatherScenario: null });
});

test('scene payloads for every route pass the bridge\'s own validation unchanged in size', () => {
  for (const route of Object.values(routes)) {
    const peak = peakOf(route);
    // Placed against the terrain the page shows for the peak, as the scene-sending page does.
    const terrain = loadIndexedTerrain(peak.id);
    const placement = routePlacement(route, peak, terrain);
    const r = routeScene(route, peak, { placement, terrain });
    const clean = sanitizePayload('route', r);
    assert.equal(clean.ok, true, route.id);
    assert.deepEqual(clean.payload, r, `${route.id}: the bridge passes every field of the route message`);
    // Only placed waypoints, each with its flag; a waypoint that is not placed has no position anywhere in the message.
    // Nor has one whose position nobody could source, even where the page draws it.
    const goes = (w) => w.placed && w.sourcing !== 'unverified';
    assert.deepEqual(clean.payload.waypoints.map((w) => w.id), placement.waypoints.filter(goes).map((w) => w.id), route.id);
    for (const w of clean.payload.waypoints) assert.ok(['verified', 'derived', 'unverified'].includes(w.position), `${route.id}/${w.id}`);
    assert.deepEqual(clean.payload.notPlaced.map((w) => w.id), placement.waypoints.filter((w) => !goes(w)).map((w) => w.id), route.id);
    for (const w of clean.payload.notPlaced) {
      assert.equal(w.positionKm, undefined);
      const src = placement.waypoints.find((x) => x.id === w.id);
      if (src.sourcing === 'unverified') assert.match(w.reason, /^position has no source(; |$)/, `${route.id}/${w.id}`);
      if (src.noHeight) { assert.equal(w.altM, null); assert.match(w.reason, /not placed on the terrain: no height is given for it/); }
      else if (!src.placed) assert.match(w.reason, /not placed on the terrain: its listed position does not match the ground \(terrain [\d,]+ m, listed [\d,\u2013]+ m\)$/);
    }
    assert.equal(clean.payload.placementChecked, true);
    // polyline (the field a first-version host reads) is the longest unbroken mapped piece and nothing else.
    const pieces = placement.mapped?.pieces ?? [];
    const longest = pieces.slice().sort((a, b) => b.lengthKm - a.lengthKm)[0];
    assert.equal(clean.payload.polyline.length, longest ? longest.to - longest.from + 1 : 0, route.id);
    assert.equal(clean.payload.linePlaced, Boolean(route.routeLine), route.id);
    assert.equal(clean.payload.basis, route.routeLine ? `Mapped route line${pieces.length > 1 ? ' in 2 pieces that are not joined' : ''}, \u00a9 OpenStreetMap contributors (ODbL)` : 'No mapped line for this route', route.id);
    for (const w of clean.payload.waypoints) {
      const src = route.waypoints.find((x) => x.id === w.id);
      const want = src.positionVerified || src.positionSource ? 'sourced' : src.positionDerived ? 'derived' : 'unverified';
      assert.equal(w.placement, want, `${route.id}/${w.id}`);
      assert.equal(w.placed, true, `${route.id}/${w.id}`);
      assert.notEqual(w.placement, 'unverified', `${route.id}/${w.id}`);
      assert.equal(w.positionVerified, src.positionVerified === true, `${route.id}/${w.id}`);
    }
    assert.ok(clean.payload.polyline.length <= LIMITS.polylinePoints);
    assert.equal(clean.payload.lines.filter((l) => l.kind === 'mapped').length, pieces.length);
    // Straight links between camps are never sent.
    assert.ok(clean.payload.lines.every((l) => l.kind === 'mapped' || l.kind === 'derived'), route.id);
    assert.equal(clean.payload.lineSource, placement.mapped ? placement.mapped.source : undefined);
    assert.match(clean.payload.attribution, /\u00a9 OpenStreetMap contributors \(ODbL\)/, `${route.id}: every route has at least its summit from OpenStreetMap or a cross-check`);
    const scenario = buildSampleScenario(route, peak);
    const team = teamView({ scenario, route, peak, now: scenario.now, placement });
    const m = markersScene(team, { now: scenario.now, selectedMemberId: 'lead' });
    const cleanM = sanitizePayload('markers', m);
    assert.equal(cleanM.ok, true, route.id);
    assert.deepEqual(cleanM.payload, m, `${route.id}: the bridge passes every field of the markers message`);
    // A sample member placed from a waypoint that is not placed has no marker and is named in notShown.
    const withheld = team.filter((v) => v.sampleWithheld && !v.position);
    assert.equal(cleanM.payload.markers.length, 5 - withheld.length, route.id);
    assert.deepEqual((cleanM.payload.notShown ?? []).map((k) => k.id), withheld.map((v) => v.id), route.id);
    for (const k of cleanM.payload.notShown ?? []) assert.match(k.reason, /not placed on the terrain/);
    for (const k of cleanM.payload.markers) assert.equal(k.sample, true, `${route.id}/${k.id}`);
    if (!cleanM.payload.markers.length) continue;
    assert.equal(cleanM.payload.time, scenario.now);
    assert.equal(cleanM.payload.markers.filter((k) => k.selected).map((k) => k.id).join(), cleanM.payload.markers.some((k) => k.id === 'lead') ? 'lead' : '');
    for (const k of cleanM.payload.markers) assert.match(k.fixTime, /Z$/);
  }
  // Without terrain nothing can be checked: only verified waypoints, the cited summit and the mapped line go out.
  const k2 = routeScene(routes['k2-abruzzi'], peakOf(routes['k2-abruzzi']));
  assert.equal(k2.placementChecked, false);
  assert.deepEqual(k2.waypoints.map((w) => [w.id, w.position]), [['summit', 'verified']]);
  assert.deepEqual(k2.lines.map((l) => l.kind), ['mapped']);
  assert.deepEqual(k2.notPlaced.map((w) => w.id), ['bc', 'c1', 'c2', 'c3', 'c4', 'bottleneck']);
  assert.match(k2.notPlaced.find((w) => w.id === 'c1').reason, /could not check its position against the terrain/);
  assert.equal(k2.notPlaced.find((w) => w.id === 'c4').reason, 'position has no source');
  // A receiver written against the first version of protocol 1 reads these three fields and nothing else.
  for (const key of ['routeId', 'polyline', 'waypoints']) assert.ok(key in k2);
  for (const w of k2.waypoints) assert.deepEqual(Object.keys(w).filter((k) => !['position', 'placed', 'positionVerified', 'placement'].includes(k)), ['id', 'name', 'kind', 'positionKm', 'altM']);
  // An older sender's message (no added fields) is still valid, and nothing is invented for it.
  const old = sanitizePayload('route', { routeId: 'k2-abruzzi', polyline: [[0, 0, 5000], [1, 1, 6000]], waypoints: [{ id: 'bc', name: 'Base Camp', kind: 'basecamp', positionKm: [0, 0], altM: 5000 }] });
  assert.equal(old.ok, true);
  assert.deepEqual(Object.keys(old.payload), ['routeId', 'polyline', 'waypoints']);
  assert.equal(old.payload.waypoints[0].position, undefined);
  // Malformed added fields are refused, not passed on.
  assert.equal(sanitizePayload('route', { ...k2, lines: [{ kind: 'dotted', points: [[0, 0, 0], [1, 1, 1]] }] }).ok, false);
  assert.equal(sanitizePayload('route', { ...k2, lines: [{ kind: 'mapped', points: [[0, 0, 0]] }] }).ok, false);
  assert.equal(sanitizePayload('route', { ...k2, notPlaced: [{ id: 'x' }] }).ok, false);
  assert.equal(sanitizePayload('route', { ...k2, waypoints: [{ ...k2.waypoints[0], position: 'guessed' }] }).payload.waypoints[0].position, undefined);
  assert.equal(sanitizePayload('route', { ...k2, lines: [{ kind: 'straight', points: [[0, 0, 0], [1, 1, 1]] }] }).ok, false);
  // The marks for the 3D host pass only with their own types; anything else is left out, never guessed.
  const odd = sanitizePayload('route', { ...k2, linePlaced: 'yes', basis: 7, waypoints: [{ ...k2.waypoints[0], placed: 1, positionVerified: 'true', placement: 'surveyed' }] });
  assert.equal(odd.ok, true);
  for (const key of ['linePlaced', 'basis']) assert.equal(key in odd.payload, false, key);
  for (const key of ['placed', 'positionVerified', 'placement']) assert.equal(key in odd.payload.waypoints[0], false, key);
  assert.deepEqual(routeScene(null, null), { routeId: null, polyline: [], waypoints: [] });
  assert.equal(sanitizePayload('route', routeScene(null, null)).ok, true);
});

test('what the 3D host is told on K2, Makalu, Manaslu and Everest: placed marks, line and basis', () => {
  const sent = (id) => {
    const route = routes[id], peak = peakOf(route);
    const out = sanitizePayload('route', routeScene(route, peak, { terrain: loadIndexedTerrain(peak.id) }));
    assert.equal(out.ok, true, id);
    return { ...out.payload, marks: Object.fromEntries(out.payload.waypoints.map((w) => [w.id, [w.placed, w.placement, w.positionVerified]])) };
  };
  const osm = 'Mapped route line, \u00a9 OpenStreetMap contributors (ODbL)';
  const S = [true, 'sourced', true], E = [true, 'sourced', false]; // E: sourced, not verified

  const k2 = sent('k2-abruzzi');
  assert.deepEqual(k2.marks, { bc: E, c1: E, c2: E, summit: S });
  assert.deepEqual(k2.notPlaced.map((w) => w.id), ['c3', 'c4', 'bottleneck']);
  assert.deepEqual(k2.notPlaced.slice(1).map((w) => [w.reason, 'positionKm' in w]), [['position has no source', false], ['position has no source', false]]);
  assert.deepEqual([k2.linePlaced, k2.basis, k2.lines.length], [true, osm, 1]);
  assert.deepEqual(k2.polyline, k2.lines[0].points);
  // The mapped line ends below Camp 1, so nothing sent reaches higher than that.
  assert.ok(Math.max(...k2.polyline.map((p) => p[2])) < 6200);

  const makalu = sent('makalu-nw-ridge');
  // The summit: a cited position, not verified, its sources differ.
  assert.deepEqual(makalu.marks, { bc: S, summit: E });
  assert.equal(makalu.waypoints.at(-1).position, 'unverified');
  assert.deepEqual([makalu.linePlaced, makalu.basis, makalu.lines, makalu.polyline], [false, 'No mapped line for this route', [], []]);

  const manaslu = sent('manaslu-ne-face');
  assert.deepEqual(manaslu.marks, { bc: S, c1: S, c2: [true, 'derived', false], c3: S, c4: S, summit: S });
  assert.deepEqual([manaslu.linePlaced, manaslu.basis, manaslu.notPlaced], [true, osm, []]);

  const everest = sent('everest-south-col');
  assert.equal(everest.waypoints.length, 9);
  for (const [id, m] of Object.entries(everest.marks)) assert.deepEqual(m, id === 'bc' || id === 'summit' ? E : S, id);
  assert.deepEqual([everest.linePlaced, everest.basis], [true, osm]);
});

test('markers say whether they are the scripted sample team or imported fixes', () => {
  const route = routes['everest-south-col'], peak = peakOf(route);
  const scenario = buildSampleScenario(route, peak);
  const terrain = loadIndexedTerrain('everest');
  // One member on imported fixes: the same track with the sample mark gone, as the importer stores it.
  const fixes = { ...scenario.fixes, lead: scenario.fixes.lead.map(({ sample, basisWaypointIds, ...f }) => ({ ...f, source: 'inreach-kml' })) };
  const team = teamView({ scenario: { ...scenario, fixes }, route, peak, now: scenario.now, placement: routePlacement(route, peak, terrain) });
  const out = sanitizePayload('markers', markersScene(team, { now: scenario.now }));
  assert.equal(out.ok, true);
  assert.equal(out.payload.markers.length, 5);
  for (const k of out.payload.markers) assert.equal(k.sample, k.id !== 'lead', k.id);
  // An older sender says nothing about it, and nothing is invented.
  const old = sanitizePayload('markers', { markers: [{ id: 'a', positionKm: [0, 0], altM: 1, sample: 'no' }] });
  assert.equal('sample' in old.payload.markers[0], false);
});

test('a marker is sent as measured only when it is drawn at a reported fix', () => {
  const m = markersScene([
    { id: 'a', name: 'A', position: { xKm: 1, yKm: 2, altM: 8000, estimated: false }, progress: { lastFixTime: '2027-05-20T00:50:00.000Z' } },
    { id: 'b', name: 'B', position: { xKm: 1.5, yKm: 2, altM: 8000, estimated: true }, progress: {} },
    { id: 'c', name: 'C', position: null },
  ], { now: '2027-05-20T00:52:00.000Z' });
  assert.deepEqual(m.markers.map((k) => [k.id, k.estimated]), [['a', false], ['b', true]]);
  assert.equal(markerNear(m.markers, 1.05, 2, 0.2).id, 'a');
  assert.equal(markerNear(m.markers, 3, 2, 0.2), null);
});

test('hazard cells: geometry-derived cells with their altitude and basis, thinned to the message limit', () => {
  const route = routes['everest-south-col'], peak = peakOf(route);
  // The Everest terrain the web tool shows: the finer grid, through terrain/index.json.
  const terrain = loadIndexedTerrain('everest');
  assert.equal(terrain.cols, 2305);
  const out = routeHazardCells(hazard, terrain, routePolylineKm(route, peak));
  // The corridor grid is set by the extent, not by the node count: as many cells as on the 30 m file.
  assert.equal(out.sampled, routeHazardCells(hazard, loadGlo30Terrain('everest'), routePolylineKm(route, peak)).sampled);
  assert.ok(out.cells.length > 100 && out.counts.avalanche > 0);
  const payload = hazardScene(out.cells, { cellKm: out.cellKm, terrain });
  const clean = sanitizePayload('hazardCells', payload);
  assert.equal(clean.ok, true);
  assert.equal(clean.payload.cells.length, out.cells.length);
  assert.match(clean.payload.basis, /geometry-only/);
  assert.match(clean.payload.basis, /not an avalanche forecast/);
  // The basis names the grid the cells were computed on, and a 30 m peak keeps the old words.
  assert.match(clean.payload.basis, /16 m terrain averaged to 30 m cells/);
  assert.equal(hazardScene(out.cells, { cellKm: out.cellKm, terrain: loadIndexedTerrain('dhaulagiri') }).basis, 'geometry-only, 30 m terrain, not an avalanche forecast');
  for (const c of clean.payload.cells) assert.ok(c[2] > 4000 && c[2] < 9000 && c[3] > 0 && c[3] <= 1);
  // More cells than one message carries: every nth is sent and the basis says so.
  const many = Array.from({ length: LIMITS.hazardCells * 2 + 10 }, (_, i) => ({ x: (i % 500) * 0.01 - 2, y: Math.floor(i / 500) * 0.01 - 2, kind: 'avalanche', level: 1 }));
  const thinned = hazardScene(many, { cellKm: 0.01, terrain });
  assert.ok(thinned.cells.length <= LIMITS.hazardCells && thinned.cells.length > LIMITS.hazardCells / 2);
  assert.match(thinned.basis, /every 3th cell sent|every 3rd cell sent/);
  assert.equal(sanitizePayload('hazardCells', thinned).ok, true);
  // No cells (layer off): an empty set that still validates, so the host clears the old one.
  assert.equal(sanitizePayload('hazardCells', hazardScene([], {})).ok, true);
  // The level is the class's own, fall in its three steps; it decides the outline at the host.
  const flat = { elevationAt: () => 7000 };
  const cell = (kind, level) => ({ x: 0, y: 0, kind, level });
  assert.deepEqual(hazardScene([cell('fall', 0.33), cell('fall', 1), cell('runout', 0.6)], { cellKm: 0.05, terrain: flat }).cells.map((c) => c[3]), [0.33, 1, 0.6]);
});

test('cloud: sent when the reader sets it, given back to a weather scenario, its height dropped with the peak', () => {
  const store = createStore({ peak: { id: 'k2' }, weatherScenario: null, cloudLook: undefined });
  const sent = [];
  const stop = syncCloudLook({ store, send: (type, p) => sent.push([type, p]) });
  store.set({ weatherScenario: 'storm' });
  assert.deepEqual(sent, [], 'nothing before a look is set');
  store.set({ cloudLook: { look: 'collar', amount: 0.5 } });
  store.set({ cloudLook: { look: 'collar', amount: 0.8, baseM: 6200 } });
  store.set({ peak: { id: 'everest' } });
  store.set({ weatherScenario: 'clear' }); // a peer's choice
  store.set({ cloudLook: { look: 'sea', amount: 0.5 } });
  store.set({ weatherScenario: 'clear', cloudLook: null }); // the same scenario pressed again here
  assert.deepEqual(sent.map(([t, p]) => [t, JSON.stringify(p)]), [
    ['cloudLook', '{"look":"collar","amount":0.5}'], ['cloudLook', '{"look":"collar","amount":0.8,"baseM":6200}'],
    ['cloudLook', '{"look":"collar","amount":0.8}'], ['cloudLook', '{}'], ['cloudLook', '{"look":"sea","amount":0.5}'], ['cloudLook', '{}']]);
  assert.equal(store.get().cloudLook, null);
  stop();
});

test('sun and camera values are protocol-valid; the camera readout gives the bearing it looks along', () => {
  const route = routes['nanga-parbat-kinshofer'], peak = peakOf(route);
  const sun = sunForClock('2027-07-20T06:00:00.000Z', peak);
  assert.ok(sun.elevationDeg > 30 && sun.azimuthDeg > 60 && sun.azimuthDeg < 180, JSON.stringify(sun));
  assert.equal(sunForClock('not a time', peak), null);
  const camera = openingCameraShared(route, peak);
  assert.deepEqual(sanitizeStatePatch({ camera, sun }).rejected, []);
  assert.equal(cameraReadout({ positionKm: [-6, -2], altM: 9600, targetKm: [0, 0], targetAltM: 8000 }).bearingDeg.toFixed(1), '71.6');
  assert.equal(cameraReadout({ positionKm: [0, 5], altM: 1, targetKm: [0, 0], targetAltM: 1 }).bearingDeg, 180);
  assert.equal(cameraReadout(null), null);
});

test('a route chosen on one page opens on the other with the same clock, and nothing is sent back', () => {
  const net = wire();
  const top = page(net, readEmbedMode('?embed=panel&panel=top'));
  const left = page(net, readEmbedMode('?embed=panel&panel=left'));
  const sent = [];
  top.bridge.on('sent', (e) => sent.push(['top', e.type, e.payload]));
  left.bridge.on('sent', (e) => sent.push(['left', e.type, e.payload]));
  top.bridge.start();
  left.bridge.start();
  assert.equal(top.bridge.status(), 'connected');
  sent.length = 0;

  top.selectRoute('k2-abruzzi');
  assert.equal(left.store.get().route.id, 'k2-abruzzi');
  assert.equal(left.store.get().peak.id, 'k2');
  assert.equal(left.store.get().now, top.store.get().now);
  assert.equal(left.selected.length, 1);
  assert.equal(left.selected[0].now, top.store.get().now, 'the peer\'s clock went into the same store write');
  const states = sent.filter(([, type]) => type === 'state');
  assert.deepEqual(states.map(([who]) => who), ['top'], 'the receiving page answers with no state of its own');
  assert.deepEqual(Object.keys(states[0][2].patch).sort(), ['now', 'peakId', 'routeId']);

  // The clock moved on the left page reaches the top page, once.
  sent.length = 0;
  const later = new Date(Date.parse(left.store.get().now) + 3600000).toISOString();
  left.store.set({ now: later });
  assert.equal(top.store.get().now, later);
  assert.deepEqual(sent.filter(([, type]) => type === 'state').map(([who, , p]) => [who, Object.keys(p.patch).join()]), [['left', 'now']]);

  // Back on Everest the receiving page takes the sender's clock for that route, not its own saved one.
  left.store.set({ now: later });
  top.store.set({ now: '2027-07-20T02:00:00.000Z' });
  top.selectRoute('everest-south-col');
  assert.equal(left.store.get().route.id, 'everest-south-col');
  assert.equal(left.store.get().now, top.store.get().now);

  // Layers, selection, camera and sun are plain writes.
  top.store.set({ layers: { ...top.store.get().layers, hazards: true }, selectedMemberId: 'climber-b' });
  assert.equal(left.store.get().layers.hazards, true);
  assert.equal(left.store.get().layers.route, true);
  assert.equal(left.store.get().selectedMemberId, 'climber-b');
  top.bridge.stop();
  left.bridge.stop();
});

test('a peer naming a route this page does not have is reported and changes nothing', () => {
  const store = createStore(stateFor('everest-south-col'));
  const apply = createApplyShared({ dataset, selectRoute: () => { throw new Error('must not be called'); } });
  assert.throws(() => apply({ routeId: 'olympus-mons' }, store), /does not have/);
  assert.equal(store.get().route.id, 'everest-south-col');
  // A peak id alone opens that peak's first route.
  const calls = [];
  createApplyShared({ dataset, selectRoute: (id, opts) => calls.push([id, opts.now]) })({ peakId: 'makalu' }, store);
  assert.deepEqual(calls, [['makalu-nw-ridge', store.get().now]]);
});

test('the scene publisher sends only while this page has the job, and only what changed', async () => {
  const store = createStore(stateFor('everest-south-col'));
  const sent = [];
  let driver = false;
  const terrainAsked = [];
  const pub = createScenePublisher({
    store, isDriver: () => driver, send: (type, payload) => { sent.push([type, payload]); return true; },
    teamView, hazardCellsFor: () => ({ cells: [{ x: 0.1, y: 0.1, kind: 'avalanche', level: 1 }], counts: { avalanche: 1, runout: 0 }, cellKm: 0.07 }),
    // Reads each sourced waypoint's own listed height at its position, and 7,000 m everywhere else.
    loadTerrain: async (id) => {
      terrainAsked.push(id);
      const { route, peak } = store.get();
      const at = routePlacement(route, peak).waypoints.filter((w) => w.sourcing === 'sourced' && !w.conflict);
      return { elevationAt: (x, y) => at.find((w) => Math.hypot(w.x - x, w.y - y) < 0.001)?.altM ?? 7000 };
    },
    defer: (fn) => fn(),
  });
  const settle = () => new Promise((r) => setTimeout(r, 5));

  store.set({ now: new Date(Date.parse(store.get().now) + 600000).toISOString() });
  await settle();
  assert.deepEqual(sent, [], 'not the scene page: nothing is sent');

  driver = true;
  pub.refresh();
  await settle();
  assert.deepEqual(sent.map(([t]) => t), ['route', 'markers', 'hazardCells']);
  assert.equal(sent[2][1].cells.length, 0, 'Hazards layer off: an empty set');
  assert.equal(sent[2][1].status, 'working', 'an empty set of a layer that is off is neither a failure nor an answer');
  assert.equal(sent[2][1].reason, HAZARD_OFF_REASON);
  assert.equal(store.get().hazardScene, null);
  // The terrain is asked for once, to decide which waypoints are placed on it.
  assert.deepEqual(terrainAsked, ['everest'], 'the terrain is loaded once to place the waypoints');
  assert.equal(sent[0][1].placementChecked, true);
  assert.equal(store.get().scenePlacement.routeId, 'everest-south-col', 'the placement is left in the store for this page\'s own views');
  assert.equal(pub.markers().length, 5);

  sent.length = 0;
  store.set({ now: new Date(Date.parse(store.get().now) + 600000).toISOString() });
  await settle();
  assert.deepEqual(sent.map(([t]) => t), ['markers'], 'the clock moves the markers only');
  sent.length = 0;
  store.set({ selectedMemberId: 'lead' });
  await settle();
  assert.equal(sent.length, 1);
  assert.equal(sent[0][1].markers.find((k) => k.id === 'lead').selected, true);

  sent.length = 0;
  store.set({ layers: { ...store.get().layers, hazards: true } });
  await settle();
  assert.deepEqual(sent.map(([t, p]) => [t, p.status, p.cells.length]), [['hazardCells', 'working', 0], ['hazardCells', 'ready', 1]]);
  assert.deepEqual(sent[1][1].cells, [[0.1, 0.1, 7000, 1, 'avalanche']]);
  assert.deepEqual(terrainAsked, ['everest', 'everest']);
  assert.equal(store.get().hazardScene.sent, 1);

  // A view's own cells stand in for the layer's until the view closes.
  sent.length = 0;
  pub.setViewCells([{ x: 0.2, y: 0.2, sizeKm: 0.05, kind: 'fall', level: 1 }], { elevationAt: () => 6500 });
  assert.deepEqual(sent.map(([t, p]) => [t, p.cells.length, p.cellSizeKm]), [['hazardCells', 1, 0.05]]);
  sent.length = 0;
  pub.setViewCells(null);
  await settle();
  assert.deepEqual(sent.map(([t, p]) => [t, p.status, p.cells.length]), [['hazardCells', 'working', 0], ['hazardCells', 'ready', 1]], 'the layer\'s cells are sent again');

  sent.length = 0;
  const route = routes['k2-abruzzi'], peak = peakOf(route);
  store.set(routePatch(store.get(), { route, peak, terrain: null, buildScenario: () => buildSampleScenario(route, peak) }));
  await settle();
  assert.deepEqual(sent.map(([t, p]) => p.status ?? t), ['working', 'route', 'markers', 'ready'], 'the old route\'s cells are cleared before anything is loaded');
  sent.shift();
  assert.equal(sent[0][1].routeId, 'k2-abruzzi');
  // The stand-in terrain fits only the sourced waypoints without a conflict
  // (Camp 3 lists 7,200 to 7,400 m: 200 m off its 7,000 m).
  assert.deepEqual(sent[0][1].waypoints.map((w) => w.id), ['bc', 'c1', 'c2', 'summit']);
  assert.deepEqual(sent[0][1].notPlaced.map((w) => w.id), ['c3', 'c4', 'bottleneck']);
  // The sample puts the K2 push on Camp 4, the Bottleneck and the summit and the support at Camp 4:
  // none of those is placed here, so only the member holding at Camp 2 has a marker.
  assert.deepEqual(sent[1][1].markers.map((k) => k.id), ['base']);
  assert.deepEqual(sent[1][1].notShown.map((k) => k.id), ['lead', 'climber-a', 'climber-b', 'support']);

  driver = false;
  sent.length = 0;
  store.set({ now: new Date(Date.parse(store.get().now) + 600000).toISOString() });
  await settle();
  assert.deepEqual(sent, []);
  pub.stop();
});

// ---- the hazard layer is on and nothing is drawn ----------------------------------------------

const flatTerrain = { elevationAt: () => 7000 };
const oneCell = () => ({ cells: [{ x: 0.1, y: 0.1, kind: 'avalanche', level: 1 }], counts: { avalanche: 1, runout: 0 }, sampled: 4, cellKm: 0.07 });
const pause = () => new Promise((r) => setTimeout(r, 5));
function hazardPublisher({ cells = oneCell, terrain = async () => flatTerrain, accept = () => true, on = true } = {}) {
  const store = createStore({ ...stateFor('everest-south-col'), terrain: flatTerrain });
  store.set({ layers: { ...store.get().layers, hazards: on } });
  const sent = [];
  const pub = createScenePublisher({
    store, isDriver: () => true, teamView, hazardCellsFor: cells, loadTerrain: terrain, defer: (fn) => fn(),
    send: (type, payload) => { assert.equal(sanitizePayload(type, payload).ok, true); if (!accept(type, payload)) return false; if (type === 'hazardCells') sent.push(payload); return true; },
  });
  return { store, sent, pub, said: () => sent.map((p) => `${p.status} ${p.cells.length}`) };
}

test('hazard status: ready with cells, ready without any, and failed with its reason', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const none = () => ({ cells: [], counts: { avalanche: 0, runout: 0 }, sampled: 9, cellKm: 0.07 });
  for (const [name, opts, last, reason] of [
    ['cells', {}, 'ready 1', null],
    ['none found', { cells: none }, 'ready 0', null],
    ['no terrain', { terrain: async () => null }, 'failed 0', /no terrain model/],
    ['terrain load throws', { terrain: async () => { throw new Error('404'); } }, 'failed 0', /could not be computed \(404\)/],
    ['an exception', { cells: () => { throw new Error('boom'); } }, 'failed 0', /could not be computed \(boom\)/],
    ['waypoints not placed', { cells: () => ({ ...none(), sampled: 0 }) }, 'failed 0', /no ground was checked|no section of this route could be checked/],
    ['no height for any cell', { terrain: async () => ({ elevationAt: () => NaN }) }, 'failed 0', /no ground height/],
    ['the message is refused by the bridge', { accept: (type, p) => type !== 'hazardCells' || p.cells.length === 0 }, 'failed 0', /could not be sent/],
  ]) {
    const { store, sent, pub, said } = hazardPublisher(opts);
    pub.refresh();
    await pause();
    assert.deepEqual(said(), ['working 0', last], name);
    if (reason) assert.match(sent.at(-1).reason, reason, name); else assert.equal(sent.at(-1).reason, undefined, name);
    assert.equal(store.get().hazardScene.status, last.split(' ')[0], name);
    pub.stop();
  }
});

test('hazard status: a clock tick while the cells are being worked out starts nothing again', async () => {
  let give, asked = 0;
  const { store, pub, said } = hazardPublisher({ terrain: () => { asked++; return new Promise((r) => { give = r; }); } });
  pub.refresh();
  await pause();
  store.set({ now: new Date(Date.parse(store.get().now) + 600000).toISOString() });
  await pause();
  assert.equal(asked, 1);
  assert.equal(store.get().hazardScene.status, 'working');
  // Switched off before the answer: the answer is not sent.
  store.set({ layers: { ...store.get().layers, hazards: false } });
  give(flatTerrain);
  await pause();
  assert.deepEqual(said(), ['working 0', 'working 0']);
  assert.equal(store.get().hazardScene, null);
  pub.stop();
});

test('hazard status: a view that closes on a route change does not bring the old route\'s cells to the new mountain', async () => {
  const asked = [];
  let slow = null;
  const { store, sent, pub } = hazardPublisher({
    cells: (terrain, route) => { asked.push(route.id); return oneCell(); },
    terrain: (id) => (id === 'k2' ? new Promise((r) => { slow = () => r(flatTerrain); }) : Promise.resolve(flatTerrain)),
  });
  pub.setViewCells([], flatTerrain, { status: 'working' });
  pub.setViewCells(null); // the view closes: work starts for Everest, and at once the route is K2
  const route = routes['k2-abruzzi'], peak = peakOf(route);
  store.set(routePatch(store.get(), { route, peak, terrain: null, buildScenario: () => buildSampleScenario(route, peak) }));
  await pause();
  assert.deepEqual(asked, []);
  assert.equal(sent.some((p) => p.status === 'ready'), false);
  assert.equal(sent.at(-1).sections, 6, 'K2 is being worked out');
  while (store.get().hazardScene?.status !== 'ready') { slow?.(); await pause(); }
  assert.deepEqual(asked, ['k2-abruzzi']);
  // Back to Everest: nothing left over blocks it.
  const e = routes['everest-south-col'];
  store.set(routePatch(store.get(), { route: e, peak: peakOf(e), terrain: null, buildScenario: () => buildSampleScenario(e, peakOf(e)) }));
  await pause();
  assert.equal(sent.at(-1).status, 'ready');
  assert.equal(sent.at(-1).sections, 8);
  pub.stop();
});

test('hazard status: a view that draws its own cells says working, failed or none found; closing it brings the layer back', async () => {
  const { sent, pub, said } = hazardPublisher();
  pub.setViewCells([], flatTerrain, { status: 'working' });
  pub.setViewCells([], flatTerrain, { status: 'failed', reason: 'why' });
  assert.equal(sent.at(-1).reason, 'why');
  pub.setViewCells([], flatTerrain, { status: 'ready' });
  assert.deepEqual(said(), ['working 0', 'failed 0', 'ready 0']);
  pub.refresh(); // this page has just become the scene page: the view's set again, not the layer's
  await pause();
  assert.deepEqual(said().slice(3), ['ready 0']);
  pub.setViewCells(null);
  await pause();
  assert.deepEqual(said().slice(4), ['working 0', 'ready 1']);
  pub.stop();
});

test('a refusal counts when a host names hazardCells, until cells are sent again or the host is gone', () => {
  const said = [];
  const r = createHazardRefusals((t) => said.push(t));
  assert.equal(r.error({ code: 'unsupported-version', message: 'version' }, 'h1', 'viewer'), false);
  assert.equal(r.error({ code: 'x', message: 'hazardCells bad' }, 'p', 'panel'), false, 'a sibling page draws nothing');
  assert.equal(r.error({ code: 'invalid-payload', message: 'hazardCells too many' }, 'h1', 'viewer'), true);
  r.sending();
  assert.equal(r.error({ code: 'hazardCells', message: '' }, 'h2', null), true);
  r.present(['h1']);
  assert.deepEqual(said, ['hazardCells too many', null, 'hazardCells', null]);
});

test('the error the Unreal viewer sends for a set it refuses or reads in part counts as a refusal', () => {
  const said = [];
  const r = createHazardRefusals((t) => said.push(t));
  for (const message of ['', '12 of 1349 cells could not be read']) {
    const clean = sanitizePayload('error', { code: 'hazard-cells', message });
    assert.equal(clean.payload.code, 'hazard-cells');
    assert.equal(r.error(clean.payload, 'unreal', 'viewer'), true);
  }
  assert.deepEqual(said, ['hazard-cells', '12 of 1349 cells could not be read']);
  assert.equal(hostHazardState({ own: { status: 'ready', sent: 1349 }, refused: said[1], viewer: true }).say, 'failed');
});

test('which sentence a page inside a 3D host shows', () => {
  const say = (o) => hostHazardState({ viewer: true, ...o }).say;
  const ready = { status: 'ready', sent: 3 };
  assert.equal(say({}), 'working', 'nothing heard yet');
  assert.equal(say({ own: { status: 'working' } }), 'working');
  assert.equal(say({ own: ready }), null);
  assert.equal(say({ own: { status: 'ready', sent: 0 } }), 'none');
  assert.equal(say({ own: { status: 'failed', reason: 'x' } }), 'failed');
  assert.equal(say({ own: ready, refused: 'hazardCells' }), 'failed');
  assert.equal(say({ own: ready, viewer: false }), 'working', 'no host draws them');
  assert.equal(say({ own: ready, layerOn: false }), 'working', 'the host draws nothing while the layer is off');
  assert.equal(hazardWords({ say: 'failed', why: 'no terrain.' }), `${HAZARD_SAY.failed} No terrain.`);
  assert.equal(hazardWords({ say: null }), '');
  // What a docked panel makes of the scene page's message.
  assert.deepEqual([hazardInfo(hazardStatusScene('failed', 'r')).status, hazardInfo({ cellSizeKm: 1, cells: [] }).status, hazardInfo({ cellSizeKm: 1, cells: [[0, 0, 0, 1]] }).status], ['failed', 'working', 'ready']);
});

test('the sample team is taken off the host while Replay or History is open, and comes back', async () => {
  const store = createStore({ ...stateFor('everest-south-col'), terrain: null });
  const sent = [];
  const pub = createScenePublisher({ store, isDriver: () => true, teamView, hazardCellsFor: () => ({ cells: [], counts: {}, sampled: 1, cellKm: 0.07 }),
    loadTerrain: async () => null, defer: (fn) => fn(), send: (type, payload) => { if (type === 'markers') { assert.equal(sanitizePayload(type, payload).ok, true); sent.push(payload.markers.length); } return true; } });
  const settle = () => new Promise((r) => setTimeout(r, 10));
  pub.refresh(); await settle();
  const full = sent.at(-1);
  assert.ok(full > 0);
  pub.hideTeam(true); await settle();
  assert.equal(sent.at(-1), 0);
  assert.deepEqual(pub.markers(), [], 'a click on the host cannot select a member who is not shown');
  store.set({ now: new Date(Date.parse(store.get().now) + 600000).toISOString() }); await settle();
  pub.refresh(); await settle();
  assert.equal(sent.at(-1), 0, 'the clock, or a host that joins late, does not bring it back');
  pub.hideTeam(false); await settle();
  assert.equal(sent.at(-1), full);
});
