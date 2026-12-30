// Runs the Unreal host's protocol code (compiled with stand-in Unreal types) against the web
// tool's real bridge.js.   node --test summit8000/unreal/Tests/embed/embed.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBridge, createUeTransport } from '../../../app/bridge.js';
import { createStore } from '../../../app/store.js';
import { solarPosition } from '../../../app/solar.js';
import { toLocalKm } from '../../../core/routes.js';
import { readFileSync } from 'node:fs';
import { buildHost, startHost } from './host.mjs';

const exe = buildHost();

function setup(count) {
  const wins = Array.from({ length: count }, () => ({}));
  const host = startHost(exe, wins.map((window) => ({ run: (script) => new Function('window', script)(window) })));
  const sent = [];
  wins.forEach((w, n) => { w.ue = { summit8000: { postmessage: (text) => { sent.push(text); host.command(`M ${n} ${text}`); } } }; });
  const bridges = [];
  const page = (n, state) => {
    const store = createStore(state);
    const bridge = createBridge({ store, transport: createUeTransport({ window: wins[n] }), role: 'panel', sourceId: `panel-${['right', 'top'][n]}-t${bridges.length}`, pingIntervalMs: 60 });
    const seen = [];
    for (const type of ['pick', 'cameraChanged', 'pong']) bridge.on(type, (p) => seen.push([type, p]));
    bridge.on('problem', (p) => seen.push(['problem', p]));
    bridges.push(bridge);
    return { store, bridge, seen };
  };
  const settle = async (ms = 60) => { await new Promise((r) => setTimeout(r, ms)); await host.idle(); };
  return { host, wins, page, settle, sent, stop: () => { bridges.forEach((b) => b.stop()); host.stop(); } };
}

test('handshake, state both ways, scene data, pick and camera', async () => {
  const t = setup(1);
  try {
    const { store, bridge, seen } = t.page(0, { peakId: 'everest', routeId: 'everest-south-col', camera: null });
    bridge.start();
    bridge.send('route', { routeId: 'r', polyline: [[0, 0, 8849]], waypoints: [] });
    await t.settle();
    assert.equal(bridge.hasViewer(), true);
    const can = bridge.peers().find((p) => p.role === 'viewer').capabilities;
    for (const c of ['glassBlur', 'hazardClass', 'hazardNotes']) assert.ok(can.includes(c), c);
    assert.equal(t.host.log.values.peakId, '"everest"');
    assert.deepEqual(t.host.log.scenes, ['route']);
    store.set({ peakId: 'k2' });
    await t.settle();
    assert.equal(t.host.log.values.peakId, '"k2"');
    await t.host.command('L peakId makalu');
    assert.equal(store.get().peakId, 'makalu');
    await t.host.command('K -1.2 0.8');
    assert.deepEqual(seen.find(([k]) => k === 'pick')[1].positionKm, [-1.2, 0.8]);
    await t.host.command('C -6 -2');
    assert.deepEqual(store.get().camera.positionKm, [-6, -2]);
    await t.settle(200);
    assert.ok(seen.some(([k]) => k === 'pong'));
    assert.deepEqual(seen.filter(([k]) => k === 'problem'), []);
    assert.deepEqual(t.host.log.notes, []);
  } finally { t.stop(); }
});

test('the level that is open when a page starts wins over the page default, and survives a page reload', async () => {
  const t = setup(1);
  try {
    await t.host.command('L peakId k2');
    const first = t.page(0, { peakId: 'everest' });
    first.bridge.start();
    await t.settle();
    assert.equal(first.store.get().peakId, 'k2');
    first.store.set({ peakId: 'manaslu' });
    await t.settle();
    first.bridge.stop();
    const again = t.page(0, { peakId: 'everest' });
    again.bridge.start();
    await t.settle();
    assert.equal(again.store.get().peakId, 'manaslu');
  } finally { t.stop(); }
});

test('two panels: the host relays each to the other and nothing loops', async () => {
  const t = setup(2);
  try {
    const a = t.page(0, { peakId: 'everest', now: '2026-05-20T03:00:00.000Z' });
    const b = t.page(1, { peakId: 'everest', now: '2026-05-20T03:00:00.000Z' });
    a.bridge.start(); b.bridge.start();
    await t.settle(120);
    b.store.set({ peakId: 'k2' });
    a.store.set({ now: '2026-05-20T09:00:00.000Z' });
    await t.settle(120);
    for (const p of [a, b]) assert.deepEqual([p.store.get().peakId, p.store.get().now], ['k2', '2026-05-20T09:00:00.000Z']);
    const states = () => t.sent.filter((x) => JSON.parse(x).type === 'state').length;
    const before = states();
    await t.settle(200);
    assert.equal(states(), before);
    // Relayed text is a JSON string literal, so text from a page is never run as script.
    assert.ok(t.host.log.relays.every((s) => /^window\.summit8000Receive&&window\.summit8000Receive\("\{.*\}"\);$/s.test(s)));
  } finally { t.stop(); }
});

test('bad messages are dropped and do not move the counter', async () => {
  const t = setup(1);
  try {
    const m = (o) => JSON.stringify({ v: 1, type: 'state', seq: 5, source: 'ui-x', time: 1, payload: { patch: { peakId: 'k2' } }, ...o });
    const bad = ['{not json', '[]', m({ v: 2 }), m({ source: 'unreal' }), m({ source: 'a b' }), m({ seq: -1 }), m({ seq: 1.5 }), m({ seq: '5' }), m({ seq: 2 ** 50 + 2 }), m({ seq: 2 ** 40 }), m({ type: 7 })];
    for (const text of bad) await t.host.command(`M 0 ${text}`);
    assert.equal(t.host.log.notes.length, bad.length);
    assert.equal(t.host.log.values.peakId, undefined);
    await t.host.command(`M 0 ${m({ type: 'somethingNew' })}`);
    await t.host.command(`M 0 ${m({ type: 'glassRects', payload: { windowWidth: 10, windowHeight: 10, rects: [] } })}`);
    assert.deepEqual(t.host.log.scenes, ['glassRects']);
    await t.host.command(`M 0 ${m({ payload: { patch: { peakId: 7, layers: null, sun: [] } } })}`);
    assert.deepEqual(t.host.log.values, {});
    await t.host.command(`M 0 ${m({ type: 'ping', seq: 9, payload: { id: 3 } })}`);
    const pong = JSON.parse(JSON.parse(/\((".*")\);$/s.exec(t.host.log.scripts.at(-1))[1]));
    assert.deepEqual([pong.type, pong.payload.id, pong.seq], ['pong', 3, 10]);
  } finally { t.stop(); }
});

test('sun angles from the web tool come back out of the sky controller formula', async () => {
  const t = setup(1);
  try {
    // S8KSkyController::Apply, repeated here.
    const controller = (lat, day, hours) => {
      const r = Math.PI / 180, L = lat * r, d = 23.44 * r * Math.sin(2 * Math.PI * (284 + day) / 365), h = 15 * (hours - 12) * r;
      const el = Math.asin(Math.sin(L) * Math.sin(d) + Math.cos(L) * Math.cos(d) * Math.cos(h));
      const az = Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(L) - Math.tan(d) * Math.cos(L)) + Math.PI;
      return { el: el / r, az: (az / r + 360) % 360 };
    };
    let worst = 0;
    for (const [lat, lon] of [[27.98833, 86.92528], [35.8825, 76.5133]]) {
      for (let day = 0; day < 365; day += 9) for (let hour = 0; hour < 24; hour += 1) {
        const at = Date.UTC(2026, 0, 1 + day, hour);
        const sun = solarPosition(at, lat, lon);
        const [answer] = await t.host.command(`S ${lat} ${sun.azimuthDeg} ${sun.elevationDeg} ${day + 1}`);
        const [, n, hours] = answer.split(' ').map(Number);
        const got = controller(lat, n, hours), r = Math.PI / 180;
        const cos = Math.sin(got.el * r) * Math.sin(sun.elevationDeg * r) + Math.cos(got.el * r) * Math.cos(sun.elevationDeg * r) * Math.cos((got.az - sun.azimuthDeg) * r);
        worst = Math.max(worst, Math.acos(Math.min(1, cos)) / r);
      }
    }
    console.log(`largest sun error ${worst.toFixed(3)} degrees`);
    assert.ok(worst < 0.5, `sun off by ${worst} degrees`);
  } finally { t.stop(); }
});

test('level names, and Lhotse placed in the Everest level with the web projection', async () => {
  const t = setup(1);
  try {
    const peaks = JSON.parse(readFileSync(new URL('../../../data/peaks.json', import.meta.url), 'utf8'));
    const everest = peaks.find((p) => p.id === 'everest');
    const names = {};
    for (const p of peaks) {
      const [line] = await t.host.command(`P ${p.id} ${p.lat} ${p.lon} everest ${everest.lat} ${everest.lon}`);
      const [, name, x, y] = line.split(' ');
      names[p.id] = name;
      const want = toLocalKm(p.lat, p.lon, everest.lat, everest.lon);
      if (p.id === 'lhotse') assert.ok(Math.abs(want.x - x) < 0.001 && Math.abs(want.y - y) < 0.001);
    }
    assert.equal(names.lhotse, 'Everest');
    assert.equal(names['nanga-parbat'], 'NangaParbat');
    assert.equal(names['gasherbrum-ii'], 'GasherbrumIi');
    assert.equal(names['annapurna-i'], 'AnnapurnaI');
  } finally { t.stop(); }
});
