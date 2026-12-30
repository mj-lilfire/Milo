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
  hazardScene, sunForClock, openingCameraShared, cameraReadout, createScenePublisher, markerNear,
} from '../app/embed.js';
import { teamView } from '../app/views/live-logic.js';
import { routeHazardCells } from '../app/views/hazards-logic.js';
import { routePolylineKm } from '../core/routes.js';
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
    const r = routeScene(route, peak);
    const clean = sanitizePayload('route', r);
    assert.equal(clean.ok, true, route.id);
    assert.equal(clean.payload.polyline.length, route.waypoints.length);
    // The summit is the origin of the local frame (routes.test.js holds the data to exactly that).
    assert.ok(Math.hypot(...clean.payload.polyline.at(-1).slice(0, 2)) < 1.5, `${route.id}: the summit is at the origin`);
    assert.equal(clean.payload.waypoints.at(-1).kind, 'summit');
    const scenario = buildSampleScenario(route, peak);
    const team = teamView({ scenario, route, peak, now: scenario.now });
    const m = markersScene(team, { now: scenario.now, selectedMemberId: 'lead' });
    const cleanM = sanitizePayload('markers', m);
    assert.equal(cleanM.ok, true, route.id);
    assert.equal(cleanM.payload.markers.length, 5);
    assert.equal(cleanM.payload.time, scenario.now);
    assert.equal(cleanM.payload.markers.filter((k) => k.selected).map((k) => k.id).join(), 'lead');
    for (const k of cleanM.payload.markers) assert.match(k.fixTime, /Z$/);
  }
  assert.deepEqual(routeScene(null, null), { routeId: null, polyline: [], waypoints: [] });
  assert.equal(sanitizePayload('route', routeScene(null, null)).ok, true);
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
  assert.equal(hazardScene(out.cells, { cellKm: out.cellKm, terrain: loadIndexedTerrain('k2') }).basis, 'geometry-only, 30 m terrain, not an avalanche forecast');
  for (const c of clean.payload.cells) assert.ok(c[2] > 4000 && c[2] < 9000 && c[3] > 0 && c[3] <= 1);
  // More cells than one message carries: every nth is sent and the basis says so.
  const many = Array.from({ length: LIMITS.hazardCells * 2 + 10 }, (_, i) => ({ x: (i % 500) * 0.01 - 2, y: Math.floor(i / 500) * 0.01 - 2, kind: 'avalanche', opacity: 0.75 }));
  const thinned = hazardScene(many, { cellKm: 0.01, terrain });
  assert.ok(thinned.cells.length <= LIMITS.hazardCells && thinned.cells.length > LIMITS.hazardCells / 2);
  assert.match(thinned.basis, /every 3th cell sent|every 3rd cell sent/);
  assert.equal(sanitizePayload('hazardCells', thinned).ok, true);
  // No cells (layer off): an empty set that still validates, so the host clears the old one.
  assert.equal(sanitizePayload('hazardCells', hazardScene([], {})).ok, true);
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
    teamView, hazardCellsFor: () => ({ cells: [{ x: 0.1, y: 0.1, kind: 'avalanche', opacity: 0.75 }], counts: { avalanche: 1, runout: 0 }, cellKm: 0.07 }),
    loadTerrain: async (id) => { terrainAsked.push(id); return { elevationAt: () => 7000 }; },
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
  assert.deepEqual(terrainAsked, [], 'no terrain is loaded while the layer is off');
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
  assert.deepEqual(sent.map(([t]) => t), ['hazardCells']);
  assert.deepEqual(sent[0][1].cells, [[0.1, 0.1, 7000, 1]]);
  assert.deepEqual(terrainAsked, ['everest']);
  assert.equal(store.get().hazardScene.sent, 1);

  // A view's own cells stand in for the layer's until the view closes.
  sent.length = 0;
  pub.setViewCells([{ x: 0.2, y: 0.2, sizeKm: 0.05, kind: 'fall', opacity: 0.9 }], { elevationAt: () => 6500 });
  assert.deepEqual(sent.map(([t, p]) => [t, p.cells.length, p.cellSizeKm]), [['hazardCells', 1, 0.05]]);
  sent.length = 0;
  pub.setViewCells(null);
  await settle();
  assert.deepEqual(sent.map(([t, p]) => [t, p.cells.length]), [['hazardCells', 1]], 'the layer\'s cells are sent again');

  sent.length = 0;
  const route = routes['k2-abruzzi'], peak = peakOf(route);
  store.set(routePatch(store.get(), { route, peak, terrain: null, buildScenario: () => buildSampleScenario(route, peak) }));
  await settle();
  assert.deepEqual(sent.map(([t]) => t), ['route', 'markers', 'hazardCells']);
  assert.equal(sent[0][1].routeId, 'k2-abruzzi');

  driver = false;
  sent.length = 0;
  store.set({ now: new Date(Date.parse(store.get().now) + 600000).toISOString() });
  await settle();
  assert.deepEqual(sent, []);
  pub.stop();
});
