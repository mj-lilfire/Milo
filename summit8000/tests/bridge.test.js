import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PROTOCOL_VERSION, MESSAGE_TYPES, SHARED_KEYS, UE_RECEIVE_GLOBAL, LIMITS, DEFAULT_MAX_BYTES, ENVELOPE_RESERVE, MAX_SEQ, MAX_SEQ_JUMP,
  createBridge, encodeMessage, decodeMessage, sanitizeStatePatch, sanitizePayload,
  createUeTransport, createBroadcastTransport, createWebSocketTransport, createMultiTransport,
  createAutoTransport, hasUeBinding, backoffDelay, readEmbedMode, observeViewportRect, hostsReadHazardClass, hostsShowHazardNotes,
} from '../app/bridge.js';
import { createMockHost } from '../app/embed/mock-host.js';

// ---- fakes ----------------------------------------------------------------------------------

// Same contract as app/store.js (get, set, subscribe -> unsubscribe), kept local so this file
// does not depend on the shell.
function createStore(initial = {}) {
  let state = { ...initial };
  const subs = new Set();
  return {
    get: () => state,
    set(patch) {
      const changed = Object.keys(patch).some((k) => !Object.is(patch[k], state[k]));
      if (!changed) return state;
      const prev = state;
      state = { ...state, ...patch };
      for (const fn of [...subs]) fn(state, prev);
      return state;
    },
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
  };
}

function fakeTimers() {
  let t = 0, nextId = 0;
  const tasks = new Map();
  return {
    now: () => t,
    setTimeout(fn, ms) { nextId += 1; tasks.set(nextId, { at: t + Math.max(0, ms), fn, ms }); return nextId; },
    clearTimeout(id) { tasks.delete(id); },
    delays: () => [...tasks.values()].map((task) => task.ms),
    advance(ms) {
      const end = t + ms;
      for (;;) {
        let pick = null;
        for (const [id, task] of tasks) if (task.at <= end && (!pick || task.at < pick.task.at)) pick = { id, task };
        if (!pick) break;
        tasks.delete(pick.id);
        t = pick.task.at;
        pick.task.fn();
      }
      t = end;
    },
  };
}

// A shared medium like BroadcastChannel: what one endpoint sends reaches every other endpoint.
function createNet({ auto = true } = {}) {
  const endpoints = new Map();
  const pending = [];
  const log = [];
  const deliver = ({ from, text }) => {
    for (const [name, ep] of endpoints) if (name !== from && ep.handlers) ep.handlers.onMessage(text);
  };
  return {
    log,
    of: (type) => log.filter((m) => m.type === type),
    flush() { while (pending.length) deliver(pending.shift()); },
    inject(text, from = 'outside') { deliver({ from, text }); },
    transport(name) {
      const ep = { handlers: null };
      endpoints.set(name, ep);
      return {
        name: `net:${name}`,
        start(h) { ep.handlers = h; h.onStatus('open'); },
        send(text) {
          log.push({ from: name, ...JSON.parse(text) });
          if (auto) deliver({ from: name, text }); else pending.push({ from: name, text });
          return true;
        },
        stop() { ep.handlers = null; },
      };
    },
  };
}

// A transport driven by hand: records what is sent and lets the test inject input.
function manualTransport({ open = true } = {}) {
  const sent = [];
  let handlers = null;
  return {
    name: 'manual',
    sent,
    types: () => sent.map((m) => m.type),
    start(h) { handlers = h; if (open) h.onStatus('open'); },
    send(text) { sent.push(JSON.parse(text)); return true; },
    stop() { handlers = null; },
    status(s) { handlers?.onStatus(s); },
    receive(raw) { handlers?.onMessage(raw); },
    receiveMsg(type, payload, { seq, source = 'peer-1', v = 1, time = 0 } = {}) {
      handlers?.onMessage(JSON.stringify({ v, type, seq, source, time, payload }));
    },
  };
}

const START = { peakId: 'everest', routeId: 'everest-south-col', now: '2026-05-20T03:00:00.000Z', selectedMemberId: null, layers: { route: true, hazards: false } };

function peer(net, name, { initial = START, role = 'ui', timers = fakeTimers(), ...rest } = {}) {
  const store = createStore(initial);
  const bridge = createBridge({ store, transport: net.transport(name), role, sourceId: name, now: timers.now, timers, ...rest });
  return { store, bridge, timers };
}

const camera = { positionKm: [-6, -2], altM: 9600, targetKm: [0, 0], targetAltM: 8000 };

// ---- envelope -------------------------------------------------------------------------------

test('encodeMessage writes the versioned envelope and decodeMessage reads it back', () => {
  const text = encodeMessage({ type: 'pick', seq: 7, source: 'viewer-1', time: 1234, payload: { positionKm: [1.5, -2], altM: 6400 } });
  assert.deepEqual(JSON.parse(text), { v: 1, type: 'pick', seq: 7, source: 'viewer-1', time: 1234, payload: { positionKm: [1.5, -2], altM: 6400 } });
  const decoded = decodeMessage(text);
  assert.equal(decoded.ok, true);
  assert.equal(decoded.known, true);
  assert.deepEqual(decoded.message, { v: PROTOCOL_VERSION, type: 'pick', seq: 7, source: 'viewer-1', time: 1234, payload: { positionKm: [1.5, -2], altM: 6400 } });
  assert.throws(() => encodeMessage({ type: 'bad type', seq: 1, source: 'a', time: 0 }), TypeError);
  assert.throws(() => encodeMessage({ type: 'pick', seq: -1, source: 'a', time: 0 }), TypeError);
  assert.throws(() => encodeMessage({ type: 'pick', seq: 1, source: 'has space', time: 0 }), TypeError);
});

test('decodeMessage accepts an object as well as JSON text and strips what is not data', () => {
  const obj = { v: 1, type: 'ping', seq: 1, source: 'viewer-1', time: 0, payload: { id: 3, extra: () => 1 } };
  const decoded = decodeMessage(obj);
  assert.equal(decoded.ok, true);
  assert.deepEqual(decoded.message.payload, { id: 3 });
});

test('every message type in the protocol has a payload validator', () => {
  const samples = {
    hello: { role: 'viewer', capabilities: ['pick'], protocol: 1 },
    ready: {},
    state: { patch: { peakId: 'k2' } },
    route: { routeId: 'k2-abruzzi', polyline: [[0, 0, 8611], [1, -2, 7000]], waypoints: [{ id: 'c1', name: 'Camp 1', kind: 'camp', positionKm: [1, -2], altM: 6100 }] },
    markers: { markers: [{ id: 'm1', label: 'A', positionKm: [0.5, 0.5], altM: 7000, estimated: true }] },
    hazardCells: { cellSizeKm: 0.03, cells: [[0, 0, 7000, 0.5]] },
    viewportRect: { x: 320, y: 56, width: 1280, height: 800, dpr: 1.5, windowWidth: 1920, windowHeight: 1080, visible: true },
    glassRects: { windowWidth: 1920, windowHeight: 1080, rects: [{ x: 24, y: 24, width: 860, height: 56, radius: 28, blur: true }], notes: { x: 24, y: 1056 } },
    cloudLook: { look: 'collar', amount: 0.5, baseM: 6811, depthM: 1000 },
    weatherLook: { phase: 'storm', look: 'closed-in', amount: 0.7, baseM: 6400, snow: 0.8, wind: 0.6, windFromDeg: 270, grey: 0.9, overSeconds: 6 },
    flight: { id: 'follow-k2-1', action: 'pause', fromT: 3 },
    flightAt: { id: 'follow-k2-1', t: 3, state: 'paused' },
    pick: { positionKm: [1, 2], altM: 6000 },
    cameraChanged: { ...camera },
    level: { peakId: 'k2', status: 'ready' },
    error: { code: 'x', message: 'y' },
    ping: { id: 1 },
    pong: { id: 1 },
  };
  assert.deepEqual(Object.keys(samples).sort(), [...MESSAGE_TYPES].sort());
  for (const [type, payload] of Object.entries(samples)) assert.equal(sanitizePayload(type, payload).ok, true, type);
  assert.equal(sanitizePayload('nope', {}).code, 'unknown-type');
  assert.equal(sanitizePayload('pick', { positionKm: [1, 'x'], altM: 1 }).ok, false);
  assert.equal(sanitizePayload('route', { routeId: 'r', polyline: [[0, 0]], waypoints: [] }).ok, false);
  assert.equal(sanitizePayload('hazardCells', { cellSizeKm: 0.03, cells: [[0, 0, 7000, 2]] }).ok, false);
  assert.deepEqual(sanitizePayload('hazardCells', { cellSizeKm: 0.03, cells: [[0, 0, 7000, 1, 'lee']] }).payload.cells, [[0, 0, 7000, 1, 'lee']]);
  assert.equal(sanitizePayload('hazardCells', { cellSizeKm: 0.03, cells: [[0, 0, 7000, 1, 'other']] }).ok, false, 'an unknown class is refused');
});

test('glassRects: bounded, refused whole when an entry is bad, radius held to half the shorter side', () => {
  const rect = { x: 24, y: 24, width: 860, height: 56, radius: 999, blur: true };
  const base = { windowWidth: 1920, windowHeight: 1080, rects: [rect], notes: { x: 24, y: 1056 } };
  const ok = (patch) => sanitizePayload('glassRects', { ...base, ...patch });
  assert.deepEqual(ok({ extra: 1 }).payload, { ...base, rects: [{ ...rect, radius: 28 }] });
  assert.equal(ok({ rects: [{ ...rect, blur: 'yes' }] }).payload.rects[0].blur, false);
  assert.equal(ok({ rects: Array(32).fill(rect) }).ok, true);
  assert.equal(ok({ rects: [] }).ok, true);
  for (const bad of [
    { rects: Array(33).fill(rect) }, { rects: null }, { rects: [null] }, { rects: [{ ...rect, width: 0 }] }, { rects: [{ ...rect, height: -4 }] },
    { rects: [{ ...rect, x: NaN }] }, { rects: [{ ...rect, x: 1e9 }] }, { rects: [rect, { ...rect, y: '2' }] },
    { windowWidth: 0 }, { windowHeight: Infinity }, { notes: 'left' }, { notes: { x: 1 } },
  ]) assert.equal(ok(bad).ok, false, JSON.stringify(bad));
  assert.deepEqual(ok({ notes: { x: -5, y: 5000 } }).payload.notes, { x: 0, y: 1080 });
  assert.equal('notes' in ok({ notes: undefined }).payload, false);
});

test('cloudLook: a named look with its amount, heights only in range, or nothing at all', () => {
  const read = (p) => sanitizePayload('cloudLook', p);
  assert.deepEqual(read({}).payload, {});
  assert.deepEqual(read({ look: 'sea', amount: 0.333333, baseM: 6811.4, more: 1 }).payload, { look: 'sea', amount: 0.33, baseM: 6811 });
  for (const bad of [{ look: 'fog', amount: 0.5 }, { look: 'sea' }, { look: 'sea', amount: 1.2 }, { look: 'sea', amount: '1' }, { baseM: 5000 }, { look: 'sea', amount: 1, baseM: 20 }, { look: 'sea', amount: 1, depthM: NaN }]) assert.equal(read(bad).ok, false, JSON.stringify(bad));
});

test('weatherLook: the whole set, a hold, or nothing; refused whole when one value is wrong', () => {
  const read = (p) => sanitizePayload('weatherLook', p), good = { phase: 'storm', look: 'closed-in', amount: 0.7, snow: 0.8, wind: 0.6, windFromDeg: 270, grey: 0.9, overSeconds: 6 };
  assert.deepEqual(read({}).payload, {});
  assert.deepEqual(read({ hold: true }).payload, { hold: true });
  assert.deepEqual(read({ ...good, baseM: 6400.4, more: 1 }).payload, { ...good, baseM: 6400 });
  for (const bad of [{ hold: false }, { hold: true, snow: 1 }, { ...good, hold: true }, { phase: 'storm' }, { ...good, phase: 'hail' }, { ...good, look: 'fog' }, { ...good, snow: 1.1 }, { ...good, wind: -0.1 }, { ...good, grey: '1' }, { ...good, amount: NaN },
    { ...good, windFromDeg: 361 }, { ...good, overSeconds: 121 }, { ...good, overSeconds: -1 }, { ...good, baseM: 20 }, ...['amount', 'snow', 'wind', 'windFromDeg', 'grey', 'overSeconds', 'look'].map((k) => { const q = { ...good }; delete q[k]; return q; })]) assert.equal(read(bad).ok, false, JSON.stringify(bad));
});

test('glassRects: the newest one is kept and sent to a host that joins later', () => {
  const t = manualTransport();
  const bridge = createBridge({ store: createStore(START), transport: t, sourceId: 'ui-a', timers: fakeTimers() }).start();
  const at = (x) => ({ windowWidth: 800, windowHeight: 600, rects: [{ x, y: 0, width: 10, height: 10, radius: 0, blur: true }] });
  bridge.send('glassRects', at(1));
  bridge.send('glassRects', at(2));
  assert.equal(t.types().includes('glassRects'), false);
  t.receiveMsg('hello', { role: 'viewer', protocol: 1 }, { seq: 1 });
  t.receiveMsg('ready', {}, { seq: 2 });
  assert.deepEqual(t.sent.filter((m) => m.type === 'glassRects').map((m) => m.payload.rects[0].x), [2]);
  bridge.stop();
});

test('weatherLook: only the newest is kept for a host that joins later', () => {
  const t = manualTransport();
  const bridge = createBridge({ store: createStore(START), transport: t, sourceId: 'ui-a', timers: fakeTimers() }).start();
  const set = { phase: 'clear', look: 'clear', amount: 0.5, snow: 0, wind: 0.2, windFromDeg: 270, grey: 0, overSeconds: 12 };
  bridge.send('weatherLook', set);
  bridge.send('weatherLook', { ...set, phase: 'building', look: 'collar' });
  t.receiveMsg('hello', { role: 'viewer', protocol: 1 }, { seq: 1 });
  t.receiveMsg('ready', {}, { seq: 2 });
  assert.deepEqual(t.sent.filter((m) => m.type === 'weatherLook').map((m) => m.payload.look), ['collar']);
  bridge.stop();
});

test('a marker is treated as estimated unless the sender says it is measured', () => {
  const { payload } = sanitizePayload('markers', { markers: [
    { id: 'a', positionKm: [0, 0], altM: 1 },
    { id: 'b', positionKm: [0, 0], altM: 1, estimated: false },
  ] });
  assert.deepEqual(payload.markers.map((m) => m.estimated), [true, false]);
});

// ---- handshake ------------------------------------------------------------------------------

test('handshake: two peers exchange hello and ready and both become connected', () => {
  const net = createNet();
  const a = peer(net, 'ui-a', { capabilities: ['panels'] });
  const b = peer(net, 'viewer-b', { role: 'viewer', initial: {} });
  const statuses = [];
  a.bridge.on('status', (s) => statuses.push(s));
  a.bridge.start();
  assert.equal(a.bridge.status(), 'connecting');
  b.bridge.start();
  assert.equal(a.bridge.status(), 'connected');
  assert.equal(b.bridge.status(), 'connected');
  assert.deepEqual(statuses, ['connecting', 'connected']);
  const hello = net.of('hello').find((m) => m.source === 'ui-a');
  assert.deepEqual(hello.payload, { role: 'ui', capabilities: ['panels'], protocol: 1, reply: false, app: 'summit8000' });
  assert.equal(hello.v, 1);
  assert.equal(typeof hello.seq, 'number');
  assert.equal(typeof hello.time, 'number');
  assert.deepEqual(a.bridge.peers().map((p) => [p.source, p.role, p.ready]), [['viewer-b', 'viewer', true]]);
  assert.deepEqual(b.bridge.peers().map((p) => [p.source, p.role, p.ready]), [['ui-a', 'ui', true]]);
  // The viewer starts with nothing and receives the whole shared state from the ui.
  assert.equal(b.store.get().peakId, 'everest');
  assert.deepEqual(b.store.get().layers, { route: true, hazards: false });
  a.bridge.stop(); b.bridge.stop();
});

test('a hello that is a reply is not answered, so greetings do not loop', () => {
  const t = manualTransport();
  const bridge = createBridge({ store: createStore(START), transport: t, sourceId: 'ui-a', timers: fakeTimers() }).start();
  t.sent.length = 0;
  t.receiveMsg('hello', { role: 'viewer', capabilities: [], protocol: 1, reply: true }, { seq: 1 });
  assert.deepEqual(t.types(), []);
  t.receiveMsg('hello', { role: 'viewer', capabilities: [], protocol: 1, reply: false }, { seq: 2 });
  assert.deepEqual(t.types(), ['hello', 'ready']);
  assert.equal(t.sent[0].payload.reply, true);
  bridge.stop();
});

// ---- queue until ready ----------------------------------------------------------------------

test('outbound messages wait until a peer says ready, then are flushed once', () => {
  const t = manualTransport();
  const store = createStore(START);
  const bridge = createBridge({ store, transport: t, sourceId: 'ui-a', timers: fakeTimers() }).start();
  assert.deepEqual(t.types(), ['hello', 'ready']);

  store.set({ selectedMemberId: 'm2' });
  assert.equal(bridge.send('route', { routeId: 'old', polyline: [], waypoints: [] }), true);
  assert.equal(bridge.send('route', { routeId: 'everest-south-col', polyline: [[0, 0, 8849]], waypoints: [] }), true);
  assert.equal(bridge.send('error', { code: 'note', message: 'queued' }), true);
  assert.deepEqual(t.types(), ['hello', 'ready'], 'nothing else is sent before a peer is ready');
  assert.equal(bridge.stats().queued, 1);

  t.receiveMsg('hello', { role: 'viewer', capabilities: [], protocol: 1, reply: false }, { seq: 1 });
  assert.deepEqual(t.types(), ['hello', 'ready', 'hello', 'ready'], 'a hello alone does not release the queue');

  t.receiveMsg('ready', {}, { seq: 2 });
  assert.deepEqual(t.types().slice(4), ['state', 'route', 'error']);
  const state = t.sent[4];
  assert.equal(state.payload.snapshot, true);
  assert.equal(state.payload.patch.selectedMemberId, 'm2');
  assert.equal(state.payload.patch.peakId, 'everest');
  assert.equal(t.sent[5].payload.routeId, 'everest-south-col', 'only the newest route is kept');
  assert.equal(bridge.stats().queued, 0);

  t.receiveMsg('ready', {}, { seq: 3 });
  assert.equal(t.sent.length, 7, 'a second ready from the same peer does not flush again');

  store.set({ selectedMemberId: 'm3' });
  assert.deepEqual(t.sent.at(-1).payload, { patch: { selectedMemberId: 'm3' } });
  bridge.stop();
});

test('a peer that says hello again (restart) gets the snapshot and newest route again', () => {
  const t = manualTransport();
  const bridge = createBridge({ store: createStore(START), transport: t, sourceId: 'ui-a', timers: fakeTimers() }).start();
  bridge.send('route', { routeId: 'r1', polyline: [], waypoints: [] });
  t.receiveMsg('hello', { role: 'viewer', protocol: 1 }, { seq: 1 });
  t.receiveMsg('ready', {}, { seq: 2 });
  t.sent.length = 0;
  t.receiveMsg('hello', { role: 'viewer', protocol: 1 }, { seq: 1, time: 5000 }); // counting from 1 again
  t.receiveMsg('ready', {}, { seq: 2, time: 5000 });
  assert.deepEqual(t.types(), ['hello', 'ready', 'state', 'route']);
  t.receiveMsg('ready', {}, { seq: 2, time: 5000 }); // an exact duplicate is dropped
  assert.equal(t.sent.length, 4);
  bridge.stop();
});

test('the outbound queue is bounded and send rejects reserved types and bad payloads', () => {
  const t = manualTransport();
  const bridge = createBridge({ store: createStore(START), transport: t, sourceId: 'ui-a', timers: fakeTimers(), maxQueue: 3 }).start();
  const problems = [];
  bridge.on('problem', (p) => problems.push(p.code));
  for (let i = 0; i < 5; i += 1) bridge.send('error', { code: `n${i}`, message: '' });
  assert.equal(bridge.stats().queued, 3);
  assert.equal(bridge.stats().dropped, 2);
  assert.equal(bridge.send('state', { patch: {} }), false);
  assert.equal(bridge.send('pick', { positionKm: 'nowhere' }), false);
  assert.equal(bridge.send('not a type', {}), false);
  assert.deepEqual(problems, ['reserved-type', 'invalid-payload', 'bad-type']);
  bridge.stop();
});

// ---- state sync -----------------------------------------------------------------------------

test('state patches travel in both directions', () => {
  const net = createNet();
  const a = peer(net, 'ui-a');
  const b = peer(net, 'ui-b');
  a.bridge.start(); b.bridge.start();

  a.store.set({ selectedMemberId: 'm1', layers: { route: true, hazards: true } });
  assert.equal(b.store.get().selectedMemberId, 'm1');
  assert.deepEqual(b.store.get().layers, { route: true, hazards: true });

  b.store.set({ now: '2026-05-20T04:30:00.000Z', sun: { azimuthDeg: 95, elevationDeg: 12 }, weatherScenario: 'jet-return', camera });
  assert.equal(a.store.get().now, '2026-05-20T04:30:00.000Z');
  assert.deepEqual(a.store.get().sun, { azimuthDeg: 95, elevationDeg: 12 });
  assert.equal(a.store.get().weatherScenario, 'jet-return');
  assert.deepEqual(a.store.get().camera, camera);
  a.bridge.stop(); b.bridge.stop();
});

test('only the protocol keys are shared, and a store change outside them sends nothing', () => {
  const net = createNet();
  const a = peer(net, 'ui-a', { initial: { ...START, terrain: { big: true }, scenario: { secret: 1 } } });
  const b = peer(net, 'ui-b');
  a.bridge.start(); b.bridge.start();
  const before = net.log.length;
  a.store.set({ terrain: { big: false }, sampleData: false });
  assert.equal(net.log.length, before);
  assert.equal('terrain' in b.store.get(), false);
  for (const m of net.of('state')) for (const key of Object.keys(m.payload.patch)) assert.ok(SHARED_KEYS.includes(key), key);
  a.bridge.stop(); b.bridge.stop();
});

test('toShared and applyShared map a store that holds objects to the shared ids', () => {
  const net = createNet();
  const peaks = { everest: { id: 'everest' }, k2: { id: 'k2' } };
  const mapped = (name) => {
    const store = createStore({ peak: peaks.everest, layers: { route: true } });
    const bridge = createBridge({
      store, transport: net.transport(name), sourceId: name, timers: fakeTimers(),
      toShared: (s) => ({ peakId: s.peak?.id ?? null, layers: s.layers }),
      applyShared: (patch, st) => {
        const next = {};
        if ('peakId' in patch && peaks[patch.peakId]) next.peak = peaks[patch.peakId];
        if ('layers' in patch) next.layers = patch.layers;
        st.set(next);
      },
    });
    return { store, bridge };
  };
  const a = mapped('ui-a'), b = mapped('ui-b');
  a.bridge.start(); b.bridge.start();
  a.store.set({ peak: peaks.k2 });
  assert.equal(b.store.get().peak, peaks.k2);
  assert.equal(net.of('state').filter((m) => !m.payload.snapshot).length, 1);
  a.bridge.stop(); b.bridge.stop();
});

// ---- echo loops -----------------------------------------------------------------------------

test('no echo with two peers: one change is one state message', () => {
  const net = createNet();
  const a = peer(net, 'ui-a');
  const b = peer(net, 'ui-b');
  a.bridge.start(); b.bridge.start();
  const before = net.of('state').length;
  a.store.set({ selectedMemberId: 'm1' });
  const sent = net.of('state').slice(before);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].source, 'ui-a');
  assert.equal(b.store.get().selectedMemberId, 'm1');
  b.store.set({ selectedMemberId: 'm2' });
  assert.equal(net.of('state').length, before + 2);
  assert.equal(a.store.get().selectedMemberId, 'm2');
  a.bridge.stop(); b.bridge.stop();
});

test('no echo with three peers: nobody re-broadcasts a patch it received', () => {
  const net = createNet();
  const peers = ['ui-a', 'panel-b', 'viewer-c'].map((name) => peer(net, name));
  for (const p of peers) p.bridge.start();
  const before = net.log.length;
  peers[0].store.set({ selectedMemberId: 'm7', layers: { route: false, hazards: true } });
  const after = net.log.slice(before);
  assert.deepEqual(after.map((m) => [m.type, m.source]), [['state', 'ui-a']]);
  for (const p of peers) {
    assert.equal(p.store.get().selectedMemberId, 'm7');
    assert.deepEqual(p.store.get().layers, { route: false, hazards: true });
  }
  peers[2].store.set({ camera });
  assert.equal(net.log.length, before + 2);
  for (const p of peers) assert.deepEqual(p.store.get().camera, camera);
  for (const p of peers) p.bridge.stop();
});

test('a hub that relays everything (including back to the sender) causes no loop and no double apply', () => {
  // Star topology: each page talks only to the hub, as with one Unreal object bound to several
  // browser widgets. The hub passes every message to every page, the sender included.
  const pages = new Map();
  let relayed = 0;
  const hubTransport = (name) => ({
    name: 'hub',
    start(h) { pages.set(name, h); h.onStatus('open'); },
    send(text) {
      relayed += 1;
      assert.ok(relayed < 500, 'message storm');
      for (const h of pages.values()) { h.onMessage(text); h.onMessage(text); } // twice: duplicates
      return true;
    },
    stop() { pages.delete(name); },
  });
  const make = (name) => {
    const store = createStore(START);
    const applied = [];
    store.subscribe((s) => applied.push(s.selectedMemberId));
    const bridge = createBridge({ store, transport: hubTransport(name), sourceId: name, timers: fakeTimers() }).start();
    return { store, bridge, applied };
  };
  const a = make('panel-left'), b = make('panel-right'), c = make('panel-bottom');
  const before = relayed;
  a.store.set({ selectedMemberId: 'm4' });
  assert.equal(relayed, before + 1);
  assert.deepEqual(b.applied.filter((v) => v === 'm4').length, 1);
  assert.equal(c.store.get().selectedMemberId, 'm4');
  assert.ok(b.bridge.stats().ignored > 0, 'duplicates and own messages were ignored');
  a.bridge.stop(); b.bridge.stop(); c.bridge.stop();
});

// ---- last writer wins -----------------------------------------------------------------------

test('last writer wins: concurrent writes to one key converge on every peer', () => {
  const net = createNet({ auto: false });
  const peers = ['ui-a', 'ui-b', 'ui-c'].map((name) => peer(net, name));
  for (const p of peers) p.bridge.start();
  net.flush();
  // Both write before either has heard the other.
  peers[0].store.set({ selectedMemberId: 'from-a' });
  peers[1].store.set({ selectedMemberId: 'from-b' });
  net.flush();
  const values = peers.map((p) => p.store.get().selectedMemberId);
  assert.deepEqual(values, ['from-b', 'from-b', 'from-b'], 'equal seq: the greater source id wins everywhere');
  // A later write has a higher seq and wins whatever its source.
  peers[0].store.set({ selectedMemberId: 'later-a' });
  net.flush();
  assert.deepEqual(peers.map((p) => p.store.get().selectedMemberId), ['later-a', 'later-a', 'later-a']);
  // Different keys do not compete.
  peers[0].store.set({ weatherScenario: 'calm' });
  peers[1].store.set({ now: '2026-05-21T00:00:00.000Z' });
  net.flush();
  for (const p of peers) {
    assert.equal(p.store.get().weatherScenario, 'calm');
    assert.equal(p.store.get().now, '2026-05-21T00:00:00.000Z');
  }
  for (const p of peers) p.bridge.stop();
});

test('last writer wins: an older patch that arrives late is ignored', () => {
  const t = manualTransport();
  const store = createStore(START);
  const bridge = createBridge({ store, transport: t, sourceId: 'ui-a', timers: fakeTimers() }).start();
  t.receiveMsg('hello', { role: 'viewer', protocol: 1 }, { seq: 1 });
  t.receiveMsg('ready', {}, { seq: 2 });
  t.receiveMsg('state', { patch: { peakId: 'k2' } }, { seq: 20, source: 'peer-1' });
  assert.equal(store.get().peakId, 'k2');
  t.receiveMsg('state', { patch: { peakId: 'lhotse', routeId: 'lhotse-west-face' } }, { seq: 9, source: 'peer-2' });
  assert.equal(store.get().peakId, 'k2', 'seq 9 loses to seq 20');
  assert.equal(store.get().routeId, 'lhotse-west-face', 'but wins for a key still at its start value');
  assert.equal(bridge.stats().stale, 1);
  // A snapshot carries a stamp per key, so a relayed old value cannot overwrite a newer one.
  t.receiveMsg('state', { patch: { peakId: 'makalu' }, stamps: { peakId: [3, 'peer-9'] }, snapshot: true }, { seq: 40, source: 'peer-2' });
  assert.equal(store.get().peakId, 'k2');
  // A local write after seq 40 is stamped above it.
  store.set({ peakId: 'everest' });
  assert.ok(t.sent.at(-1).seq > 40);
  assert.deepEqual(t.sent.at(-1).payload, { patch: { peakId: 'everest' } });
  bridge.stop();
});

test('start values never overwrite a real change when a fresh peer joins', () => {
  const net = createNet();
  const a = peer(net, 'ui-a');
  const b = peer(net, 'ui-b');
  a.bridge.start(); b.bridge.start();
  a.store.set({ peakId: 'k2', routeId: 'k2-abruzzi' });
  const late = peer(net, 'ui-zzz'); // greatest source id, default start state
  late.bridge.start();
  for (const p of [a, b, late]) {
    assert.equal(p.store.get().peakId, 'k2');
    assert.equal(p.store.get().routeId, 'k2-abruzzi');
  }
  a.bridge.stop(); b.bridge.stop(); late.bridge.stop();
});

// ---- unknown, oversized, malformed ----------------------------------------------------------

test('unknown message types and unknown versions are ignored without throwing', () => {
  const t = manualTransport();
  const store = createStore(START);
  const bridge = createBridge({ store, transport: t, sourceId: 'ui-a', timers: fakeTimers() }).start();
  const ignored = [];
  bridge.on('ignored', (e) => ignored.push(e.reason));
  t.receiveMsg('hello', { role: 'viewer', protocol: 1 }, { seq: 1 });
  t.receiveMsg('ready', {}, { seq: 2 });
  t.sent.length = 0;

  assert.doesNotThrow(() => t.receiveMsg('terrainTileLoaded', { tile: [1, 2] }, { seq: 3 }));
  assert.deepEqual(ignored, ['unknown-type']);
  assert.deepEqual(t.types(), []);

  assert.doesNotThrow(() => t.receiveMsg('state', { patch: { peakId: 'k2' } }, { seq: 4, v: 2, source: 'peer-v2' }));
  assert.doesNotThrow(() => t.receiveMsg('state', { patch: { peakId: 'k2' } }, { seq: 5, v: 2, source: 'peer-v2' }));
  assert.doesNotThrow(() => t.receiveMsg('state', { patch: { peakId: 'k2' } }, { seq: 6, v: '1', source: 'peer-v2' }));
  assert.equal(store.get().peakId, 'everest', 'a message of another version changes nothing');
  assert.deepEqual(ignored, ['unknown-type', 'version', 'version', 'version']);
  assert.deepEqual(t.types(), ['error'], 'the other side is told once per source, not per message');
  assert.equal(t.sent[0].payload.code, 'unsupported-version');

  // Unknown keys inside a known message are dropped; the known keys still apply.
  t.receiveMsg('state', { patch: { routeId: 'k2-abruzzi', futureKey: 1 }, futureField: true }, { seq: 7 });
  assert.equal(store.get().routeId, 'k2-abruzzi');
  assert.equal('futureKey' in store.get(), false);
  bridge.stop();
});

test('oversized and malformed input is dropped and changes nothing', () => {
  const t = manualTransport();
  const store = createStore(START);
  const bridge = createBridge({ store, transport: t, sourceId: 'ui-a', timers: fakeTimers(), maxBytes: 2000 }).start();
  const reasons = [];
  bridge.on('ignored', (e) => reasons.push(e.reason));
  const before = store.get();
  const env = (over) => JSON.stringify({ v: 1, type: 'state', seq: 5, source: 'peer-1', time: 0, payload: { patch: { peakId: 'k2' } }, ...over });
  const inputs = [
    ['too-large', JSON.stringify({ v: 1, type: 'state', seq: 1, source: 'peer-1', time: 0, payload: { patch: { peakId: 'x'.repeat(3000) } } })],
    ['too-large', { v: 1, type: 'ping', seq: 1, source: 'peer-1', time: 0, payload: { pad: 'x'.repeat(3000) } }],
    ['malformed', '{not json'],
    ['malformed', ''],
    ['malformed', 'null'],
    ['malformed', '[1,2,3]'],
    ['malformed', '"just a string"'],
    ['malformed', 42],
    ['malformed', null],
    ['malformed', undefined],
    ['malformed', () => {}],
    ['invalid-envelope', env({ seq: -1 })],
    ['invalid-envelope', env({ seq: 1.5 })],
    ['invalid-envelope', env({ seq: 2 ** 60 })],
    ['invalid-envelope', env({ source: '' })],
    ['invalid-envelope', env({ source: 'a'.repeat(65) })],
    ['invalid-envelope', env({ source: { toString: 1 } })],
    ['invalid-envelope', env({ type: 'has space' })],
    ['invalid-envelope', env({ type: 7 })],
    ['invalid-envelope', env({ time: 'yesterday' })],
    ['invalid-payload', env({ payload: 'text' })],
    ['invalid-payload', env({ payload: [1] })],
    ['invalid-payload', env({ type: 'pick', payload: { positionKm: [1], altM: 2 } })],
    ['invalid-payload', env({ type: 'cameraChanged', payload: { positionKm: [0, 0], altM: 'high', targetKm: [0, 0], targetAltM: 1 } })],
    ['invalid-payload', env({ type: 'viewportRect', payload: { x: 0, y: 0, width: -4, height: 1, dpr: 1, windowWidth: 1, windowHeight: 1 } })],
  ];
  for (const [reason, input] of inputs) {
    reasons.length = 0;
    assert.doesNotThrow(() => t.receive(input));
    assert.deepEqual(reasons, [reason], `expected ${reason} for ${String(typeof input === 'string' ? input.slice(0, 60) : input)}`);
  }
  const cyclic = {}; cyclic.self = cyclic;
  assert.doesNotThrow(() => t.receive(cyclic));
  assert.equal(store.get(), before, 'the store was never touched');
  bridge.stop();
});

test('invalid values inside a state patch are rejected key by key and cannot pollute prototypes', () => {
  const t = manualTransport();
  const store = createStore(START);
  const bridge = createBridge({ store, transport: t, sourceId: 'ui-a', timers: fakeTimers() }).start();
  const text = `{"v":1,"type":"state","seq":3,"source":"peer-1","time":0,"payload":{"patch":{
    "__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},
    "peakId":{"id":"k2"},"now":"not a date","layers":{"__proto__":true,"route":false},
    "camera":{"positionKm":[0,0],"altM":1,"targetKm":[0,null],"targetAltM":1},
    "sun":{"azimuthDeg":10,"elevationDeg":400},"selectedMemberId":"m9"}}}`;
  assert.doesNotThrow(() => t.receive(text));
  assert.equal({}.polluted, undefined);
  assert.equal(Object.prototype.polluted, undefined);
  assert.equal(store.get().selectedMemberId, 'm9', 'the valid key is applied');
  assert.equal(store.get().peakId, 'everest');
  assert.deepEqual(store.get().layers, START.layers);
  assert.equal('camera' in store.get(), false);
  const { patch, rejected, unknown } = sanitizeStatePatch(JSON.parse('{"__proto__":1,"peakId":5,"routeId":"r","x":1}'));
  assert.deepEqual(patch, { routeId: 'r' });
  assert.deepEqual(rejected, ['peakId']);
  assert.deepEqual(unknown.sort(), ['__proto__', 'x']);
  bridge.stop();
});

test('an outbound message over the size limit is not sent', () => {
  const t = manualTransport();
  const bridge = createBridge({ store: createStore(START), transport: t, sourceId: 'ui-a', timers: fakeTimers(), maxBytes: 500 }).start();
  t.receiveMsg('hello', { role: 'viewer', protocol: 1 }, { seq: 1 });
  t.receiveMsg('ready', {}, { seq: 2 });
  const problems = [];
  bridge.on('problem', (p) => problems.push(p.code));
  const polyline = Array.from({ length: 200 }, (_, i) => [i, i, 5000 + i]);
  assert.equal(bridge.send('route', { routeId: 'r', polyline, waypoints: [] }), false);
  assert.deepEqual(problems, ['too-large']);
  assert.equal(t.types().includes('route'), false);
  bridge.stop();
});

// ---- messages from the host -----------------------------------------------------------------

test('pick and cameraChanged from the host reach listeners; the camera lands in the store without an echo', () => {
  const t = manualTransport();
  const store = createStore(START);
  const bridge = createBridge({ store, transport: t, sourceId: 'ui-a', timers: fakeTimers() }).start();
  const picks = [], cams = [];
  bridge.on('pick', (p, env) => picks.push([p, env.source]));
  bridge.on('cameraChanged', (p) => cams.push(p));
  t.receiveMsg('hello', { role: 'viewer', protocol: 1 }, { seq: 1, source: 'unreal' });
  t.receiveMsg('ready', {}, { seq: 2, source: 'unreal' });
  t.sent.length = 0;
  t.receiveMsg('pick', { positionKm: [-1.2, 0.8], altM: 6400, button: 0, junk: 'x' }, { seq: 3, source: 'unreal' });
  t.receiveMsg('cameraChanged', { ...camera, moving: true }, { seq: 4, source: 'unreal' });
  assert.deepEqual(picks, [[{ positionKm: [-1.2, 0.8], altM: 6400, button: 0 }, 'unreal']]);
  assert.deepEqual(cams, [{ ...camera, moving: true }]);
  assert.deepEqual(store.get().camera, camera);
  assert.deepEqual(t.types(), [], 'the camera the host reported is not sent back to it');
  // A camera the web tool sets itself does go out.
  store.set({ camera: { ...camera, altM: 7000 } });
  assert.deepEqual(t.sent.at(-1).payload, { patch: { camera: { ...camera, altM: 7000 } } });
  bridge.stop();
});

test('ping is answered with pong carrying the same id', () => {
  const t = manualTransport();
  const bridge = createBridge({ store: createStore(START), transport: t, sourceId: 'ui-a', timers: fakeTimers() }).start();
  t.sent.length = 0;
  t.receiveMsg('ping', { id: 12 }, { seq: 1 });
  const pong = t.sent.find((m) => m.type === 'pong');
  assert.deepEqual(pong.payload, { id: 12 });
  bridge.stop();
});

test('a listener that throws does not break the bridge', () => {
  const t = manualTransport();
  const store = createStore(START);
  const bridge = createBridge({ store, transport: t, sourceId: 'ui-a', timers: fakeTimers() }).start();
  const original = console.error;
  console.error = () => {};
  try {
    bridge.on('pick', () => { throw new Error('boom'); });
    assert.doesNotThrow(() => t.receiveMsg('pick', { positionKm: [0, 0], altM: 1 }, { seq: 1 }));
    t.receiveMsg('state', { patch: { peakId: 'k2' } }, { seq: 2 });
    assert.equal(store.get().peakId, 'k2');
  } finally { console.error = original; }
  bridge.stop();
});

// ---- standalone fallback and keepalive ------------------------------------------------------

test('standalone: no transport means standalone at once', () => {
  const store = createStore(START);
  const bridge = createBridge({ store, transport: null, sourceId: 'ui-a', timers: fakeTimers() });
  assert.equal(bridge.status(), 'idle');
  bridge.start();
  assert.equal(bridge.status(), 'standalone');
  assert.doesNotThrow(() => store.set({ selectedMemberId: 'm1' }));
  assert.equal(bridge.send('route', { routeId: null, polyline: [], waypoints: [] }), true);
  bridge.stop();
  assert.equal(bridge.status(), 'closed');
});

test('standalone fallback: no peer answers within the timeout, a late peer is still accepted', () => {
  const timers = fakeTimers();
  const t = manualTransport();
  const store = createStore(START);
  const bridge = createBridge({ store, transport: t, sourceId: 'ui-a', now: timers.now, timers, handshakeTimeoutMs: 3000, helloIntervalMs: 1000, pingIntervalMs: 5000 });
  const statuses = [];
  bridge.on('status', (s) => statuses.push(s));
  bridge.start();
  timers.advance(2999);
  assert.equal(bridge.status(), 'connecting');
  assert.equal(t.types().filter((x) => x === 'hello').length, 3, 'hello is repeated while waiting');
  timers.advance(1);
  assert.equal(bridge.status(), 'standalone');
  store.set({ selectedMemberId: 'm1' }); // works locally, nothing is sent
  assert.equal(t.types().includes('state'), false);
  const hellos = t.types().filter((x) => x === 'hello').length;
  timers.advance(10000);
  assert.equal(t.types().filter((x) => x === 'hello').length, hellos + 2, 'a slow hello continues so that a late host is found');

  t.receiveMsg('hello', { role: 'viewer', protocol: 1 }, { seq: 1 });
  t.receiveMsg('ready', {}, { seq: 2 });
  assert.deepEqual(statuses, ['connecting', 'standalone', 'connected']);
  assert.equal(t.sent.at(-1).type, 'state');
  assert.equal(t.sent.at(-1).payload.patch.selectedMemberId, 'm1');
  bridge.stop();
});

test('a peer that stops answering is dropped and the bridge returns to standalone', () => {
  const timers = fakeTimers();
  const t = manualTransport();
  const bridge = createBridge({ store: createStore(START), transport: t, sourceId: 'ui-a', now: timers.now, timers, pingIntervalMs: 5000, peerTimeoutMs: 16000 }).start();
  t.receiveMsg('hello', { role: 'viewer', protocol: 1 }, { seq: 1 });
  t.receiveMsg('ready', {}, { seq: 2 });
  assert.equal(bridge.status(), 'connected');
  timers.advance(5000);
  assert.equal(t.sent.at(-1).type, 'ping');
  t.receiveMsg('pong', { id: 1 }, { seq: 3 });
  timers.advance(15000);
  assert.equal(bridge.status(), 'connected', 'the pong at 5 s keeps the peer until 21 s');
  timers.advance(10000);
  assert.equal(bridge.status(), 'standalone');
  assert.deepEqual(bridge.peers(), []);
  bridge.stop();
  assert.deepEqual(timers.delays(), [], 'stop clears every timer');
});

test('an unavailable transport falls back to standalone without waiting', () => {
  const bridge = createBridge({
    store: createStore(START), sourceId: 'ui-a', timers: fakeTimers(),
    transport: createBroadcastTransport({ BroadcastChannel: null }),
  }).start();
  assert.equal(bridge.status(), 'standalone');
  bridge.stop();
});

// ---- websocket transport --------------------------------------------------------------------

function fakeWebSocketClass() {
  const sockets = [];
  class FakeWebSocket {
    constructor(url) { this.url = url; this.readyState = 0; this.sent = []; sockets.push(this); }
    send(text) { this.sent.push(text); }
    close() { if (this.readyState === 3) return; this.readyState = 3; this.onclose?.({}); }
    open() { this.readyState = 1; this.onopen?.({}); }
    fail() { this.onerror?.({}); }
    message(data) { this.onmessage?.({ data }); }
  }
  FakeWebSocket.sockets = sockets;
  return FakeWebSocket;
}

test('websocket transport: reconnects with exponential backoff and resets after a good connection', () => {
  const timers = fakeTimers();
  const WS = fakeWebSocketClass();
  const statuses = [], received = [];
  const transport = createWebSocketTransport({
    url: 'ws://127.0.0.1:8765/bridge', WebSocket: WS, timers, random: () => 0.5,
    backoff: { baseMs: 500, maxMs: 4000, factor: 2, jitter: 0.2 },
  });
  transport.start({ onStatus: (s) => statuses.push(s), onMessage: (m) => received.push(m) });
  assert.equal(WS.sockets.length, 1);
  assert.equal(transport.send('x'), false, 'not open yet');

  const seen = [];
  for (let i = 0; i < 5; i += 1) {
    WS.sockets.at(-1).fail(); // connection refused: error, then close
    const [delay] = timers.delays();
    seen.push(delay);
    timers.advance(delay - 1);
    assert.equal(WS.sockets.length, i + 1, 'no attempt before the delay has passed');
    timers.advance(1);
    assert.equal(WS.sockets.length, i + 2);
  }
  assert.deepEqual(seen, [500, 1000, 2000, 4000, 4000], 'doubling, capped at maxMs');
  assert.deepEqual(statuses, [], 'a connection that never opened reports nothing');

  WS.sockets.at(-1).open();
  assert.deepEqual(statuses, ['open']);
  assert.equal(transport.send('hello'), true);
  assert.deepEqual(WS.sockets.at(-1).sent, ['hello']);
  WS.sockets.at(-1).message('text in');
  WS.sockets.at(-1).message(new Uint8Array([1, 2])); // binary frames are ignored
  assert.deepEqual(received, ['text in']);

  timers.advance(10000); // the connection has now stayed open for stableMs
  WS.sockets.at(-1).close();
  assert.deepEqual(statuses, ['open', 'closed']);
  assert.deepEqual(timers.delays(), [500], 'backoff starts again from the base after a good connection');

  transport.stop();
  assert.deepEqual(timers.delays(), []);
  timers.advance(60000);
  assert.equal(WS.sockets.length, 6, 'no reconnect after stop');
});

test('websocket transport: jitter stays within bounds and the URL scheme is checked', () => {
  assert.equal(backoffDelay(0, { baseMs: 1000, jitter: 0.2 }, () => 0), 800);
  assert.equal(backoffDelay(0, { baseMs: 1000, jitter: 0.2 }, () => 1), 1200);
  assert.equal(backoffDelay(50, { baseMs: 1000, maxMs: 15000, jitter: 0 }), 15000);
  assert.throws(() => createWebSocketTransport({ url: 'http://example.test/' }), TypeError);
  assert.throws(() => createWebSocketTransport({ url: 'javascript:alert(1)' }), TypeError);
  assert.throws(() => createWebSocketTransport({}), TypeError);
});

test('bridge over websocket: says hello again after a reconnect and goes standalone if the relay stays away', () => {
  const timers = fakeTimers();
  const WS = fakeWebSocketClass();
  const transport = createWebSocketTransport({ url: 'ws://127.0.0.1:1/', WebSocket: WS, timers, random: () => 0.5, backoff: { baseMs: 500, maxMs: 4000 } });
  const store = createStore(START);
  const bridge = createBridge({ store, transport, sourceId: 'ui-a', now: timers.now, timers, pingIntervalMs: 0 }).start();
  const types = (ws) => ws.sent.map((s) => JSON.parse(s).type);
  const first = WS.sockets[0];
  first.open();
  assert.deepEqual(types(first), ['hello', 'ready']);
  first.message(JSON.stringify({ v: 1, type: 'hello', seq: 1, source: 'viewer', time: 0, payload: { role: 'viewer', protocol: 1 } }));
  first.message(JSON.stringify({ v: 1, type: 'ready', seq: 2, source: 'viewer', time: 0, payload: {} }));
  assert.equal(bridge.status(), 'connected');

  first.close();
  assert.equal(bridge.status(), 'connecting');
  assert.deepEqual(bridge.peers(), []);
  store.set({ selectedMemberId: 'while-down' });
  timers.advance(500);
  const second = WS.sockets[1];
  second.open();
  assert.deepEqual(types(second), ['hello', 'ready']);
  second.message(JSON.stringify({ v: 1, type: 'hello', seq: 1, source: 'viewer', time: 0, payload: { role: 'viewer', protocol: 1 } }));
  second.message(JSON.stringify({ v: 1, type: 'ready', seq: 2, source: 'viewer', time: 0, payload: {} }));
  assert.equal(bridge.status(), 'connected');
  const snapshot = second.sent.map((s) => JSON.parse(s)).find((m) => m.type === 'state');
  assert.equal(snapshot.payload.patch.selectedMemberId, 'while-down', 'the change made while disconnected is delivered');

  second.close();
  timers.advance(1000); // the second connection did not last, so the backoff went on to its next step
  WS.sockets[2].fail();
  timers.advance(3000);
  assert.equal(bridge.status(), 'standalone');
  bridge.stop();
});

// ---- ue transport ---------------------------------------------------------------------------

test('ue transport: calls window.ue with lower-case binding and function names', () => {
  const calls = [];
  const win = { ue: { summit8000: { postmessage(text) { calls.push([this === win.ue.summit8000, text]); } } } };
  const transport = createUeTransport({ window: win, bindingName: 'Summit8000', functionName: 'PostMessage', timers: fakeTimers() });
  const statuses = [];
  transport.start({ onStatus: (s) => statuses.push(s), onMessage: () => {} });
  assert.deepEqual(statuses, ['open']);
  assert.equal(transport.send('{"a":1}'), true);
  assert.deepEqual(calls, [[true, '{"a":1}']]);
  assert.equal(hasUeBinding(win), true);
  assert.equal(hasUeBinding(win, 'Summit8000', 'PostMessage'), true);
  // Only the lower-case names exist on the JavaScript side; a mixed-case object is not found.
  assert.equal(hasUeBinding({ ue: { Summit8000: { PostMessage() {} } } }), false);
  assert.equal(hasUeBinding({}), false);
  assert.equal(hasUeBinding(undefined), false);
  transport.stop();
});

test('ue transport: receives through the global function, as text or as an object', () => {
  const win = { ue: { summit8000: { postmessage() {} } } };
  const transport = createUeTransport({ window: win, timers: fakeTimers() });
  const got = [];
  transport.start({ onStatus: () => {}, onMessage: (m) => got.push(m) });
  assert.equal(typeof win[UE_RECEIVE_GLOBAL], 'function');
  assert.equal(UE_RECEIVE_GLOBAL, 'summit8000Receive');
  win.summit8000Receive('{"v":1}');
  win.summit8000Receive({ v: 1 });
  assert.deepEqual(got, ['{"v":1}', { v: 1 }]);
  transport.stop();
  assert.equal(UE_RECEIVE_GLOBAL in win, false, 'stop removes the global');
});

test('ue transport: waits for a binding that appears after the page has loaded', () => {
  const timers = fakeTimers();
  const win = {};
  const sentToUnreal = [];
  const store = createStore(START);
  const bridge = createBridge({ store, transport: createUeTransport({ window: win, timers, pollMs: 250 }), sourceId: 'ui-a', now: timers.now, timers, handshakeTimeoutMs: 3000 }).start();
  timers.advance(3000);
  assert.equal(bridge.status(), 'standalone');
  win.ue = { summit8000: { postmessage: (text) => { sentToUnreal.push(JSON.parse(text)); } } };
  timers.advance(250);
  assert.equal(bridge.status(), 'connecting');
  assert.deepEqual(sentToUnreal.map((m) => m.type), ['hello', 'ready']);
  win.summit8000Receive({ v: 1, type: 'hello', seq: 1, source: 'unreal', time: 0, payload: { role: 'viewer', protocol: 1, reply: true } });
  win.summit8000Receive({ v: 1, type: 'ready', seq: 2, source: 'unreal', time: 0, payload: {} });
  assert.equal(bridge.status(), 'connected');
  assert.equal(sentToUnreal.at(-1).type, 'state');
  bridge.stop();
});

test('ue transport: a bound function that throws or returns a rejecting promise does no harm', async () => {
  const win = { ue: { summit8000: { postmessage() { throw new Error('gone'); } } } };
  const transport = createUeTransport({ window: win, timers: fakeTimers() });
  transport.start({ onStatus: () => {}, onMessage: () => {} });
  assert.equal(transport.send('x'), false);
  win.ue.summit8000.postmessage = () => Promise.reject(new Error('rejected'));
  assert.equal(transport.send('x'), true);
  await new Promise((resolve) => setImmediate(resolve)); // an unhandled rejection would fail the run
  transport.stop();
});

// ---- broadcast and multi transports ---------------------------------------------------------

function fakeBroadcastChannelClass() {
  const channels = new Set();
  return class FakeBroadcastChannel {
    constructor(name) { this.name = name; this.onmessage = null; channels.add(this); }
    postMessage(data) { for (const c of channels) if (c !== this && c.name === this.name) c.onmessage?.({ data }); }
    close() { channels.delete(this); }
  };
}

test('broadcast transport: two bridges on one channel name sync, another channel name is separate', () => {
  const BC = fakeBroadcastChannelClass();
  const make = (name, channelName) => {
    const store = createStore(START);
    const bridge = createBridge({ store, sourceId: name, timers: fakeTimers(), transport: createBroadcastTransport({ BroadcastChannel: BC, channelName }) }).start();
    return { store, bridge };
  };
  const a = make('ui-a'), b = make('ui-b'), other = make('ui-c', 'another-channel');
  a.store.set({ weatherScenario: 'storm' });
  assert.equal(b.store.get().weatherScenario, 'storm');
  assert.equal(other.store.get().weatherScenario, undefined);
  assert.equal(other.bridge.status(), 'connecting');
  a.bridge.stop();
  b.store.set({ weatherScenario: 'calm' });
  assert.equal(a.store.get().weatherScenario, 'storm', 'a stopped bridge no longer listens');
  b.bridge.stop(); other.bridge.stop();
});

test('multi transport: sends on every open transport and reports open again when a second one opens', () => {
  const one = manualTransport(), two = manualTransport({ open: false });
  const multi = createMultiTransport([one, two, null]);
  const statuses = [], got = [];
  multi.start({ onStatus: (s) => statuses.push(s), onMessage: (m) => got.push(m) });
  assert.deepEqual(statuses, ['open']);
  multi.send('{"n":1}');
  assert.equal(one.sent.length, 1);
  assert.equal(two.sent.length, 0);
  two.status('open');
  assert.deepEqual(statuses, ['open', 'open']);
  multi.send('{"n":2}');
  assert.equal(two.sent.length, 1);
  two.receive('from two');
  assert.deepEqual(got, ['from two']);
  one.status('closed');
  assert.deepEqual(statuses, ['open', 'open']);
  two.status('closed');
  assert.deepEqual(statuses, ['open', 'open', 'closed']);
});

// ---- embed mode -----------------------------------------------------------------------------

test('readEmbedMode: standalone, overlay and panel layouts', () => {
  assert.deepEqual(readEmbedMode(''), { mode: 'standalone', embedded: false, panel: null, bridge: 'auto', wsUrl: null, createTerrainView: true, warnings: [] });
  assert.deepEqual(readEmbedMode(undefined).mode, 'standalone');
  const overlay = readEmbedMode('?embed=overlay');
  assert.equal(overlay.mode, 'overlay');
  assert.equal(overlay.embedded, true);
  assert.equal(overlay.createTerrainView, false);
  for (const panel of ['left', 'right', 'bottom', 'top']) {
    const m = readEmbedMode(`?embed=panel&panel=${panel}`);
    assert.deepEqual([m.mode, m.panel, m.embedded, m.createTerrainView], ['panel', panel, true, false]);
  }
  assert.equal(readEmbedMode('embed=PANEL&panel=Right').panel, 'right', 'no leading ? and any letter case');
});

test('readEmbedMode: bad values fall back and are reported', () => {
  const noPanel = readEmbedMode('?embed=panel');
  assert.equal(noPanel.panel, 'left');
  assert.equal(noPanel.warnings.length, 1);
  const badPanel = readEmbedMode('?embed=panel&panel=centre');
  assert.equal(badPanel.panel, 'left');
  const unknown = readEmbedMode('?embed=fullscreen<script>');
  assert.equal(unknown.mode, 'standalone');
  assert.equal(unknown.createTerrainView, true);
  assert.equal(unknown.warnings.length, 1);
  assert.equal(readEmbedMode('?bridge=telepathy').bridge, 'auto');
  assert.equal(readEmbedMode('?bridge=none').bridge, 'none');
  const ws = readEmbedMode('?bridge=websocket&ws=ws%3A%2F%2F127.0.0.1%3A8765%2Fb');
  assert.deepEqual([ws.bridge, ws.wsUrl], ['websocket', 'ws://127.0.0.1:8765/b']);
  const badWs = readEmbedMode('?bridge=websocket&ws=https://example.test/');
  assert.deepEqual([badWs.bridge, badWs.wsUrl], ['none', null]);
  assert.doesNotThrow(() => readEmbedMode(42));
  assert.doesNotThrow(() => readEmbedMode('?%E0%A4%A'));
});

test('createAutoTransport: ue when the binding exists or the page is embedded, nothing for a plain page', () => {
  const BC = fakeBroadcastChannelClass();
  const timers = fakeTimers();
  const plain = createAutoTransport({ window: { location: { search: '' } }, BroadcastChannel: BC, timers });
  assert.equal(plain, null, 'a plain browser page runs on its own');
  const bound = createAutoTransport({ window: { location: { search: '' }, ue: { summit8000: { postmessage() {} } } }, BroadcastChannel: BC, timers });
  assert.equal(bound.name, 'ue+broadcast');
  const embedded = createAutoTransport({ window: { location: { search: '?embed=panel&panel=left' } }, BroadcastChannel: BC, timers });
  assert.equal(embedded.name, 'ue+broadcast');
  assert.equal(createAutoTransport({ window: {}, search: '?embed=overlay&bridge=ue', timers }).name, 'ue');
  assert.equal(createAutoTransport({ window: {}, search: '?bridge=broadcast', BroadcastChannel: BC, timers }).name, 'broadcast');
  assert.equal(createAutoTransport({ window: {}, search: '?embed=overlay&bridge=none', timers }), null);
  const WS = fakeWebSocketClass();
  assert.equal(createAutoTransport({ window: {}, search: '?ws=ws://127.0.0.1:9/', WebSocket: WS, BroadcastChannel: BC, timers }).name, 'websocket');
});

test('observeViewportRect: reports the rectangle and device-pixel ratio, and only when they change', () => {
  const timers = fakeTimers();
  let box = { left: 320, top: 56, width: 1280.004, height: 800 };
  const element = { getBoundingClientRect: () => box };
  const listeners = {};
  const win = {
    devicePixelRatio: 1.5, innerWidth: 1920, innerHeight: 1080,
    addEventListener: (type, fn) => { listeners[type] = fn; },
    removeEventListener: (type) => { delete listeners[type]; },
  };
  let observed = null, disconnected = false;
  class RO { constructor(fn) { this.fn = fn; } observe(el) { observed = { el, fn: this.fn }; } disconnect() { disconnected = true; } }
  const sent = [];
  const stop = observeViewportRect(element, (r) => sent.push(r), { window: win, ResizeObserver: RO, timers, pollMs: 500 });
  assert.deepEqual(sent, [{ x: 320, y: 56, width: 1280, height: 800, dpr: 1.5, windowWidth: 1920, windowHeight: 1080, visible: true }]);
  assert.equal(observed.el, element);

  observed.fn(); listeners.resize(); timers.advance(2000);
  assert.equal(sent.length, 1, 'no change, no message');

  box = { left: 400, top: 56, width: 1200, height: 800 };
  observed.fn();
  assert.equal(sent.length, 2);
  assert.equal(sent[1].x, 400);

  win.devicePixelRatio = 2; // a move to another monitor: only the poll notices
  timers.advance(500);
  assert.equal(sent.length, 3);
  assert.equal(sent[2].dpr, 2);

  box = { left: 0, top: 0, width: 0, height: 0 };
  listeners.resize();
  assert.equal(sent[3].visible, false);

  stop();
  assert.equal(disconnected, true);
  assert.deepEqual(Object.keys(listeners), []);
  box = { left: 1, top: 1, width: 5, height: 5 };
  timers.advance(5000);
  assert.equal(sent.length, 4, 'nothing after stop');
  assert.deepEqual(timers.delays(), []);
  assert.throws(() => observeViewportRect(null, () => {}), TypeError);
});

test('viewportRect reported before the host is ready is delivered when it becomes ready', () => {
  const timers = fakeTimers();
  const t = manualTransport();
  const bridge = createBridge({ store: createStore(START), transport: t, sourceId: 'ui-a', timers }).start();
  const element = { getBoundingClientRect: () => ({ left: 10, top: 20, width: 300, height: 200 }) };
  const stop = observeViewportRect(element, (r) => bridge.send('viewportRect', r), { window: { devicePixelRatio: 1, innerWidth: 800, innerHeight: 600 }, ResizeObserver: null, timers });
  assert.equal(t.types().includes('viewportRect'), false);
  t.receiveMsg('hello', { role: 'viewer', protocol: 1 }, { seq: 1 });
  t.receiveMsg('ready', {}, { seq: 2 });
  const rect = t.sent.find((m) => m.type === 'viewportRect');
  assert.deepEqual(rect.payload, { x: 10, y: 20, width: 300, height: 200, dpr: 1, windowWidth: 800, windowHeight: 600, visible: true });
  stop(); bridge.stop();
});

// ---- the mock host (a minimal, independent implementation of the host side) -------------------

test('mock host: a hand-written host talks to the bridge through a fake window.ue binding', () => {
  const timers = fakeTimers();
  const win = {};
  const events = [];
  const host = createMockHost({
    send: (text) => win.summit8000Receive?.(text),
    onEvent: (e) => events.push(e.dir),
    now: timers.now,
  });
  win.ue = { summit8000: { postmessage: (text) => host.receive(text, 'overlay') } };
  const store = createStore(START);
  const bridge = createBridge({ store, transport: createUeTransport({ window: win, timers }), sourceId: 'ui-a', now: timers.now, timers }).start();
  assert.equal(bridge.status(), 'connected');
  assert.deepEqual([...host.model.peers], [['ui-a', { role: 'ui', ready: true }]]);
  assert.equal(host.model.state.peakId, 'everest', 'the host received the snapshot');

  bridge.send('route', { routeId: 'everest-south-col', polyline: [[0, 0, 8849]], waypoints: [] });
  bridge.send('viewportRect', { x: 320, y: 56, width: 1280, height: 800, dpr: 1, windowWidth: 1920, windowHeight: 1080 });
  store.set({ layers: { route: true, hazards: true } });
  assert.equal(host.model.route.routeId, 'everest-south-col');
  assert.equal(host.model.viewportRect.width, 1280);
  assert.deepEqual(host.model.state.layers, { route: true, hazards: true });

  const picks = [];
  bridge.on('pick', (p) => picks.push(p));
  host.sendPick(-1.2, 0.8, 6400);
  host.sendCameraChanged(camera);
  assert.deepEqual(picks, [{ positionKm: [-1.2, 0.8], altM: 6400, button: 0 }]);
  assert.deepEqual(store.get().camera, camera);

  // The web tool moves the camera afterwards: the host takes it because its seq is higher.
  store.set({ camera: { ...camera, altM: 7000 } });
  assert.equal(host.model.state.camera.altM, 7000);

  // Keepalive: the host answers ping, so it is never dropped.
  timers.advance(60000);
  assert.equal(bridge.status(), 'connected');

  assert.doesNotThrow(() => host.receive('{not json', 'overlay'));
  assert.doesNotThrow(() => host.receive(42, 'overlay'));
  assert.ok(events.includes('in') && events.includes('out') && events.includes('note'));
  bridge.stop();
});

test('mock host as a hub: two panel pages stay in sync through it', () => {
  const timers = fakeTimers();
  const wins = { left: {}, right: {} };
  const host = createMockHost({
    send: (text) => { for (const w of Object.values(wins)) w.summit8000Receive?.(text); },
    relay: (text, from) => { for (const [name, w] of Object.entries(wins)) if (name !== from) w.summit8000Receive?.(text); },
    now: timers.now,
  });
  const pages = Object.entries(wins).map(([name, win]) => {
    win.ue = { summit8000: { postmessage: (text) => host.receive(text, name) } };
    const store = createStore(START);
    const bridge = createBridge({ store, role: 'panel', transport: createUeTransport({ window: win, timers }), sourceId: `panel-${name}`, now: timers.now, timers }).start();
    return { store, bridge };
  });
  pages[0].store.set({ selectedMemberId: 'm5' });
  assert.equal(pages[1].store.get().selectedMemberId, 'm5');
  assert.equal(host.model.state.selectedMemberId, 'm5');
  pages[1].store.set({ now: '2026-05-20T06:00:00.000Z' });
  assert.equal(pages[0].store.get().now, '2026-05-20T06:00:00.000Z');
  assert.equal(pages[0].bridge.peers().length, 2, 'the left page knows the host and the right page');
  timers.advance(30000);
  for (const p of pages) { assert.equal(p.bridge.status(), 'connected'); p.bridge.stop(); }
});

// ---- defects found in review ------------------------------------------------------------------

const raw = (type, payload, { seq, source = 'peer-1', time = 0 } = {}) => JSON.stringify({ v: 1, type, seq, source, time, payload });

test('seq: one message with a huge seq is ignored, is not adopted, and sync carries on', () => {
  const net = createNet();
  const a = peer(net, 'ui-a'), b = peer(net, 'ui-b'), c = peer(net, 'ui-c');
  const ignored = [];
  for (const p of [a, b, c]) { p.bridge.on('ignored', (e) => ignored.push(e.reason)); p.bridge.start(); }
  a.store.set({ routeId: 'r2' });
  assert.equal(c.store.get().routeId, 'r2');

  for (const seq of [MAX_SEQ, 2 ** 40, a.bridge.stats().seq + MAX_SEQ_JUMP + 100]) {
    net.inject(raw('state', { patch: { routeId: 'EVIL' } }, { seq, source: 'evil' }));
  }
  for (const p of [a, b, c]) {
    assert.equal(p.store.get().routeId, 'r2', 'the patch is not applied');
    assert.ok(p.bridge.stats().seq < 1000, 'the number is not adopted');
    assert.equal(p.bridge.peers().some((x) => x.source === 'evil'), false);
  }
  assert.deepEqual(ignored, Array(9).fill('seq-jump'));

  a.store.set({ routeId: 'r3' });
  b.store.set({ selectedMemberId: 'm1' });
  for (const p of [a, b, c]) {
    assert.equal(p.store.get().routeId, 'r3');
    assert.equal(p.store.get().selectedMemberId, 'm1');
  }
  assert.deepEqual(ignored, Array(9).fill('seq-jump'), 'nothing was rejected afterwards');
  for (const p of [a, b, c]) p.bridge.stop();
});

test('seq: a page that joins a long-running session adopts its clock, up to the jump limit', () => {
  const t = manualTransport();
  const store = createStore(START);
  const bridge = createBridge({ store, transport: t, sourceId: 'ui-a', timers: fakeTimers() }).start();
  const base = bridge.stats().seq;
  t.receiveMsg('state', { patch: { peakId: 'k2' } }, { seq: base + MAX_SEQ_JUMP });
  assert.equal(store.get().peakId, 'k2');
  assert.ok(bridge.stats().seq >= base + MAX_SEQ_JUMP, 'the clock followed');
  store.set({ peakId: 'lhotse' });
  assert.ok(t.sent.at(-1).seq > base + MAX_SEQ_JUMP, 'so a local write afterwards wins');
  assert.equal(decodeMessage(JSON.stringify(t.sent.at(-1))).ok, true);
  bridge.stop();
});

test('seq: even when walked to the ceiling step by step, nothing is sent that a receiver rejects', () => {
  let last = null, sent = 0;
  const transport = { name: 'count', start(h) { this.h = h; h.onStatus('open'); }, send(text) { last = text; sent += 1; return true; }, stop() {} };
  const store = createStore(START);
  const bridge = createBridge({ store, transport, sourceId: 'ui-a', timers: fakeTimers() }).start();
  const problems = [];
  bridge.on('problem', (p) => problems.push(p.code));
  transport.h.onMessage(raw('hello', { role: 'viewer', reply: true }, { seq: 1 }));
  transport.h.onMessage(raw('ready', {}, { seq: 2 }));
  for (let seq = MAX_SEQ_JUMP; seq <= MAX_SEQ; seq += MAX_SEQ_JUMP) transport.h.onMessage(raw('futureType', {}, { seq, time: seq }));
  assert.equal(bridge.stats().seq, MAX_SEQ);
  for (const peakId of ['k2', 'lhotse', 'makalu']) {
    const before = sent;
    store.set({ peakId });
    assert.equal(sent, before + 1, 'the change is still sent');
    const decoded = decodeMessage(last);
    assert.equal(decoded.ok, true, 'and a receiver accepts it');
    assert.equal(decoded.message.seq, MAX_SEQ);
  }
  assert.deepEqual(problems, ['seq-exhausted'], 'reported once');
  bridge.stop();
});

test('hazardCells: a full grid of LIMITS.hazardCells cells fits in one message and reaches the host', () => {
  assert.equal(LIMITS.hazardCells, 24000);
  // The longest text a cell can have for positions within 1,000 km of the summit, given unrounded.
  const cells = Array.from({ length: LIMITS.hazardCells }, () => [-999.99949, -999.99949, 8848.86, 0.994, 'avalanche']);
  const clean = sanitizePayload('hazardCells', { kind: 'avalanche', cellSizeKm: 0.03, basis: 'x'.repeat(300), cells });
  assert.equal(clean.ok, true);
  assert.deepEqual(clean.payload.cells[0], [-999.999, -999.999, 8849, 0.99, 'avalanche'], 'cells are rounded to 1 m, 1 m and 0.01');
  assert.ok(JSON.stringify(clean.payload).length <= DEFAULT_MAX_BYTES - ENVELOPE_RESERVE);
  assert.equal(sanitizePayload('hazardCells', { cellSizeKm: 0.03, cells: [...cells, [0, 0, 0, 0]] }).ok, false, 'one cell more is refused');

  const timers = fakeTimers();
  const win = {};
  const host = createMockHost({ send: (text) => win.summit8000Receive?.(text), now: timers.now });
  const bridge = createBridge({ store: createStore(START), transport: createUeTransport({ window: win, timers }), sourceId: 'ui-a', now: timers.now, timers });
  const problems = [];
  bridge.on('problem', (p) => problems.push(p.code));
  bridge.start(); // no binding yet: nobody is ready
  assert.equal(bridge.send('hazardCells', { cellSizeKm: 0.03, cells }), true);
  win.ue = { summit8000: { postmessage: (text) => host.receive(text, 'overlay') } };
  timers.advance(300);
  assert.equal(host.model.hazardCells.cells.length, LIMITS.hazardCells);
  assert.deepEqual(problems, []);
  bridge.stop();
});

test('send refuses an oversized message at once, even before a peer is ready, and keeps the last good one', () => {
  const t = manualTransport();
  const bridge = createBridge({ store: createStore(START), transport: t, sourceId: 'ui-a', timers: fakeTimers(), maxBytes: 2000 }).start();
  const problems = [];
  bridge.on('problem', (p) => problems.push(p.code));
  const big = Array.from({ length: 200 }, (_, i) => [i, i, 5000 + i]);
  assert.equal(bridge.send('route', { routeId: 'good', polyline: [[0, 0, 8849]], waypoints: [] }), true);
  assert.equal(bridge.send('route', { routeId: 'too-big', polyline: big, waypoints: [] }), false);
  assert.equal(bridge.send('somethingCustom', { pad: 'x'.repeat(3000) }), false, 'queued types are checked too');
  assert.deepEqual(problems, ['too-large', 'too-large']);
  assert.equal(bridge.stats().queued, 0);
  assert.equal(bridge.stats().dropped, 2);
  const cyclic = {}; cyclic.self = cyclic;
  assert.equal(bridge.send('somethingCustom', cyclic), false);
  assert.equal(problems.at(-1), 'invalid-payload');

  // Exactly at the limit: accepted, and the message that goes out is within the receiver's limit.
  const exact = { pad: '' };
  exact.pad = 'x'.repeat(2000 - ENVELOPE_RESERVE - JSON.stringify(exact).length);
  assert.equal(bridge.send('somethingCustom', exact), true);

  t.receiveMsg('hello', { role: 'viewer', protocol: 1 }, { seq: 1 });
  t.receiveMsg('ready', {}, { seq: 2 });
  const routes = t.sent.filter((m) => m.type === 'route');
  assert.deepEqual(routes.map((m) => m.payload.routeId), ['good'], 'the earlier valid route is what the host gets');
  assert.equal(t.sent.filter((m) => m.type === 'somethingCustom').length, 1);
  assert.ok(JSON.stringify(t.sent.at(-1)).length <= 2000);
  bridge.stop();
});

test('websocket transport: a relay that accepts and then closes at once is still backed off', () => {
  const timers = fakeTimers();
  let made = 0;
  class FlakyWebSocket {
    constructor() {
      made += 1; this.readyState = 0;
      timers.setTimeout(() => { this.readyState = 1; this.onopen?.({}); timers.setTimeout(() => this.close(), 10); }, 10);
    }
    send() {}
    close() { if (this.readyState === 3) return; this.readyState = 3; this.onclose?.({}); }
  }
  const transport = createWebSocketTransport({ url: 'ws://127.0.0.1:1/', WebSocket: FlakyWebSocket, timers, random: () => 0.5 });
  const statuses = [];
  transport.start({ onStatus: (s) => statuses.push(s), onMessage() {} });
  timers.advance(600000);
  // 0.5 + 1 + 2 + 4 + 8 s, then one attempt every 15 s: about 44 in ten minutes (it was over 1,000).
  assert.ok(made >= 40 && made <= 50, `${made} sockets in ten minutes`);
  assert.equal(statuses.filter((s) => s === 'open').length, made);
  transport.stop();
});

test('now, time and fixTime must be ISO 8601 UTC in the toISOString form', () => {
  for (const good of ['2026-05-20T03:00:00.000Z', '2026-05-20T03:00:00Z', '2026-05-20T03:00:00.5Z', new Date(0).toISOString()]) {
    assert.deepEqual(sanitizeStatePatch({ now: good }), { patch: { now: good }, rejected: [], unknown: [] });
  }
  const bad = ['5', 'foo 2020', '<b>x</b> 2020', '<img src=x onerror=a()> 1', '\n2020', '2026-05-20', '1 1', 'Tuesday',
    '2026-05-20T03:00:00.000+05:45', '2026-05-20 03:00:00Z', '2026-13-45T99:99:99Z', '2026-05-20T03:00:00.000Z\n', ' 2026-05-20T03:00:00Z', 1798560000000, {}];
  for (const now of bad) assert.deepEqual(sanitizeStatePatch({ now }), { patch: {}, rejected: ['now'], unknown: [] }, JSON.stringify(now));
  const m = sanitizePayload('markers', { time: '<b>x</b> 2020', markers: [{ id: 'm1', positionKm: [0, 0], altM: 1, fixTime: '5' }] });
  assert.equal(m.ok, true);
  assert.equal('time' in m.payload, false);
  assert.equal('fixTime' in m.payload.markers[0], false);
});

test('layers must be an object: it is the one state key that cannot be null', () => {
  assert.deepEqual(sanitizeStatePatch({ layers: null, peakId: null, routeId: null, now: null, selectedMemberId: null, camera: null, sun: null, weatherScenario: null }),
    { patch: { peakId: null, routeId: null, now: null, selectedMemberId: null, camera: null, sun: null, weatherScenario: null }, rejected: ['layers'], unknown: [] });
});

test('a local value the protocol does not allow is reported once per key instead of silently not syncing', () => {
  const net = createNet();
  const a = peer(net, 'ui-a'), b = peer(net, 'ui-b');
  const problems = [];
  a.bridge.on('problem', (p) => problems.push(p));
  a.bridge.start(); b.bridge.start();
  a.store.set({ now: 1798560000000 });
  a.store.set({ layers: { avalanche_risk: true } });
  a.store.set({ routeId: 'x'.repeat(65) });
  a.store.set({ selectedMemberId: 'm4' }); // a valid key still syncs
  assert.equal(b.store.get().selectedMemberId, 'm4');
  assert.equal(b.store.get().now, START.now);
  assert.deepEqual(problems.map((p) => p.code), ['invalid-local-state', 'invalid-local-state', 'invalid-local-state']);
  assert.match(problems[0].message, /: now$/);
  assert.match(problems[1].message, /: layers$/);
  assert.match(problems[2].message, /: routeId$/);

  a.store.set({ now: '2026-05-20T04:00:00.000Z' }); // valid again: syncs, and a later bad value is reported again
  assert.equal(b.store.get().now, '2026-05-20T04:00:00.000Z');
  a.store.set({ now: 5 });
  assert.equal(problems.length, 4);
  assert.match(problems[3].message, /: now$/);
  a.bridge.stop(); b.bridge.stop();

  const early = [];
  const c = createBridge({ store: createStore({ ...START, now: 12 }), sourceId: 'ui-c' });
  c.on('problem', (p) => early.push(p.code));
  c.start();
  assert.deepEqual(early, ['invalid-local-state'], 'also for a start value');
  c.stop();
});

test('mock host: a source or state key named __proto__ cannot reach Object.prototype', () => {
  const notes = [];
  const host = createMockHost({ send() {}, onEvent: (e) => { if (e.dir === 'note') notes.push(e.text); } });
  try {
    host.receive(raw('ready', {}, { seq: 1, source: '__proto__' }));
    host.receive(raw('hello', { role: 'pwn', reply: true }, { seq: 2, source: '__proto__' }));
    host.receive(`{"v":1,"type":"state","seq":3,"source":"constructor","time":0,"payload":{"patch":{"__proto__":{"polluted":1},"peakId":"k2"},"stamps":{"__proto__":[1,"x"]}}}`);
    assert.equal({}.ready, undefined);
    assert.equal({}.role, undefined);
    assert.equal({}.polluted, undefined);
    assert.deepEqual([...host.model.peers.keys()], ['__proto__', 'constructor'], 'they are ordinary peers');
    assert.equal(Object.getPrototypeOf(host.model.state), null);
    assert.deepEqual(Object.keys(host.model.state), ['peakId']);
    host.receive(raw('ready', {}, { seq: 4, source: 'has space' }));
    host.receive(raw('state', { patch: { peakId: 'EVIL' } }, { seq: MAX_SEQ, source: 'evil' }));
    assert.equal(host.model.state.peakId, 'k2');
    assert.equal(host.model.peers.size, 2);
    assert.equal(notes.length, 2);
    let out = null;
    createMockHost({ send: (text) => { out = JSON.parse(text); } }).start();
    assert.ok(out.seq < 10, 'and the host did not adopt the huge seq');
  } finally {
    delete Object.prototype.ready; delete Object.prototype.role; delete Object.prototype.polluted;
  }
});

test('scene data is re-sent once per page to a joining host, and not at all to joining pages', () => {
  const net = createNet();
  const timers = fakeTimers();
  const cells = [[0, 0, 7000, 0.5]];
  const pages = ['left', 'right', 'bottom', 'top'].map((name) => {
    const p = peer(net, `panel-${name}`, { role: 'panel', timers });
    p.bridge.start();
    p.bridge.send('hazardCells', { cellSizeKm: 0.03, cells });
    p.bridge.send('route', { routeId: name, polyline: [[0, 0, 8849]], waypoints: [] });
    timers.advance(200);
    return p;
  });
  // The first page had nobody to send to and keeps its data; the others sent theirs once, live.
  assert.equal(net.of('hazardCells').length, 3, 'no page re-sent anything because another page joined');
  assert.equal(net.of('route').length, 3);
  net.log.length = 0;

  const routes = [];
  const host = peer(net, 'unreal', { role: 'viewer', timers, initial: {} });
  host.bridge.on('route', (r) => routes.push(r.routeId));
  host.bridge.start();
  timers.advance(2000);
  assert.equal(net.of('hazardCells').length, 4, 'one per page for the host');
  assert.equal(net.of('route').length, 4);
  assert.deepEqual(routes.sort(), ['bottom', 'left', 'right', 'top']);
  assert.equal(host.store.get().peakId, 'everest', 'the host got the state snapshot');

  // A fifth page joins: it sends its own data to the host once; nobody re-sends for the page.
  net.log.length = 0;
  const late = peer(net, 'panel-late', { role: 'panel', timers, initial: {} });
  late.bridge.start();
  late.bridge.send('route', { routeId: 'late', polyline: [], waypoints: [] });
  timers.advance(2000);
  assert.deepEqual(net.of('route').map((m) => m.from), ['panel-late']);
  assert.equal(net.of('hazardCells').length, 0);
  assert.equal(late.store.get().peakId, 'everest', 'the page still gets the state');
  assert.equal(routes.at(-1), 'late');
  for (const p of [...pages, host, late]) p.bridge.stop();
});

test('viewer presence is reported separately from status, so a lost host shows while sibling pages live', () => {
  const net = createNet();
  const timers = fakeTimers();
  const left = peer(net, 'panel-l', { role: 'panel', timers });
  const right = peer(net, 'panel-r', { role: 'panel', timers });
  const seen = [];
  left.bridge.on('viewer', (v) => seen.push(v));
  left.bridge.start(); right.bridge.start();
  timers.advance(1000);
  assert.equal(left.bridge.status(), 'connected');
  assert.equal(left.bridge.hasViewer(), false, 'connected to a sibling is not connected to the 3D host');
  assert.deepEqual(seen, []);

  const host = peer(net, 'unreal', { role: 'viewer', timers, initial: {} });
  host.bridge.start();
  assert.equal(left.bridge.hasViewer(), true);
  assert.equal(left.bridge.stats().viewer, true);
  assert.equal(host.bridge.hasViewer(), false, 'pages are not viewers');
  host.bridge.stop();
  timers.advance(60000);
  assert.equal(left.bridge.status(), 'connected');
  assert.deepEqual(left.bridge.peers().map((p) => p.source), ['panel-r']);
  assert.equal(left.bridge.hasViewer(), false);
  assert.deepEqual(seen, [true, false]);
  left.bridge.stop(); right.bridge.stop();
});

test('a full peer table never keeps the host out: the least recently heard non-viewer makes room', () => {
  const timers = fakeTimers();
  const t = manualTransport();
  const bridge = createBridge({ store: createStore(START), transport: t, sourceId: 'ui-a', now: timers.now, timers }).start();
  const picks = [], reasons = [], problems = [];
  bridge.on('pick', (p) => picks.push(p));
  bridge.on('ignored', (e) => reasons.push(e.reason));
  bridge.on('problem', (p) => problems.push(p.code));
  let seq = 1;
  const crowd = () => { for (let i = 0; i < LIMITS.peers; i += 1) t.receiveMsg('ping', {}, { seq: seq++, source: `z${i}`, time: timers.now() }); };
  crowd();
  assert.equal(bridge.peers().length, LIMITS.peers);
  for (let round = 0; round < 10; round += 1) {
    timers.advance(10000);
    crowd();
    t.receiveMsg('hello', { role: 'viewer' }, { seq: seq++, source: 'unreal', time: timers.now() });
    t.receiveMsg('pick', { positionKm: [0, 0], altM: 1 }, { seq: seq++, source: 'unreal', time: timers.now() });
    assert.equal(bridge.hasViewer(), true);
    assert.ok(bridge.peers().length <= LIMITS.peers);
  }
  assert.equal(picks.length, 10);
  assert.equal(reasons.includes('too-many-peers'), false);
  assert.ok(problems.length > 0 && problems.every((code) => code === 'peer-evicted'));
  assert.equal(bridge.stats().evicted, problems.length);
  assert.equal(bridge.peers().some((p) => p.source === 'unreal'), true, 'the viewer was never the one evicted');
  bridge.stop();
});

test('a stale remote write is reported with the stamps, a repeat of what is held is not', () => {
  const t = manualTransport();
  const store = createStore(START);
  const bridge = createBridge({ store, transport: t, sourceId: 'ui-a', timers: fakeTimers() }).start();
  const ignored = [];
  bridge.on('ignored', (e) => ignored.push(e));
  for (let i = 2; i <= 6; i += 1) store.set({ routeId: `r${i}` }); // local seq is now well above 3
  t.receiveMsg('hello', { role: 'viewer' }, { seq: 1, source: 'unreal' });
  t.receiveMsg('ready', {}, { seq: 2, source: 'unreal' });
  const held = t.sent.find((m) => m.type === 'state').payload.stamps.routeId;

  // A host that does not follow the seq rule: its write loses, and now says so.
  let accepted = null;
  bridge.on('state', (p) => { accepted = p.accepted; });
  t.receiveMsg('state', { patch: { routeId: 'picked-in-unreal', selectedMemberId: 'm7' } }, { seq: 3, source: 'unreal' });
  assert.equal(store.get().routeId, 'r6');
  assert.equal(store.get().selectedMemberId, 'm7', 'the key that is not stale still applies');
  assert.deepEqual(accepted, { selectedMemberId: 'm7' });
  assert.deepEqual(ignored, [{ reason: 'stale', source: 'unreal', keys: ['routeId'], held: { routeId: held }, offered: { routeId: [3, 'unreal'] } }]);
  assert.equal(bridge.stats().stale, 1);

  // The same for a camera that arrives with an old number.
  store.set({ camera });
  t.receiveMsg('cameraChanged', { ...camera, altM: 1 }, { seq: 4, source: 'unreal' });
  assert.equal(ignored.length, 2);
  assert.deepEqual(ignored[1].keys, ['camera']);

  // Snapshots: our own write coming back, and an older stamp on an equal value, are not news.
  ignored.length = 0;
  t.receiveMsg('state', { snapshot: true, patch: { routeId: 'r6', peakId: 'everest' }, stamps: { routeId: held, peakId: [0, 'a-peer'] } }, { seq: 50, source: 'peer-2' });
  assert.deepEqual(ignored, []);
  // A snapshot with an older stamp and a different value is.
  t.receiveMsg('state', { snapshot: true, patch: { routeId: 'old' }, stamps: { routeId: [1, 'peer-2'] } }, { seq: 51, source: 'peer-2' });
  assert.deepEqual(ignored.map((e) => [e.reason, e.keys]), [['stale', ['routeId']]]);
  bridge.stop();
});

test('a remote write that fails to apply is not recorded as applied and is tried again', () => {
  const net = createNet();
  const timers = fakeTimers();
  const a = peer(net, 'ui-a', { timers });
  let failing = true, calls = 0;
  const b = peer(net, 'ui-b', { timers, applyShared: (patch, store) => { calls += 1; if (failing) throw new Error('route not loaded yet'); store.set(patch); } });
  const problems = [];
  b.bridge.on('problem', (p) => problems.push(p.code));
  a.bridge.start(); b.bridge.start();
  a.store.set({ routeId: 'r2', selectedMemberId: 'm1' });
  assert.equal(b.store.get().routeId, START.routeId);
  assert.deepEqual(problems, ['apply-failed']);

  timers.advance(5000); // still failing: tried again, still pending
  assert.deepEqual(problems, ['apply-failed', 'apply-failed']);
  failing = false;
  timers.advance(5000);
  assert.equal(b.store.get().routeId, 'r2', 'B catches up without A changing anything');
  assert.equal(b.store.get().selectedMemberId, 'm1');
  const after = calls;
  timers.advance(20000);
  assert.equal(calls, after, 'and it is not applied again');
  assert.equal(net.of('state').filter((m) => m.from === 'ui-b' && !m.payload.snapshot).length, 0, 'B never echoed it');

  // A failed write does not block B's own later change to the same key, and is then forgotten.
  failing = true;
  a.store.set({ routeId: 'r3' });
  b.store.set({ routeId: 'r4' });
  assert.equal(a.store.get().routeId, 'r4');
  failing = false;
  timers.advance(10000);
  assert.equal(b.store.get().routeId, 'r4', 'the older failed write is not applied over the newer local one');
  a.bridge.stop(); b.bridge.stop();
});

// ---- hazard cells: status, and cells without their class for an older host -------------------

test('hazardCells: status and reason are optional and additive; an unknown status is left out', () => {
  const base = { cellSizeKm: 0.03, cells: [] };
  assert.equal(PROTOCOL_VERSION, 1);
  assert.deepEqual(sanitizePayload('hazardCells', base).payload, base, 'a message without them is as before');
  for (const status of ['working', 'ready', 'failed']) assert.equal(sanitizePayload('hazardCells', { ...base, status }).payload.status, status);
  for (const status of ['done', 1, null, '__proto__']) {
    const clean = sanitizePayload('hazardCells', { ...base, status });
    assert.equal(clean.ok, true);
    assert.equal('status' in clean.payload, false);
  }
  assert.equal(sanitizePayload('hazardCells', { ...base, status: 'failed', reason: 'x'.repeat(500) }).payload.reason.length, 200);
  assert.equal('reason' in sanitizePayload('hazardCells', { ...base, reason: 7 }).payload, false);
  // The largest set still fits with both.
  const cells = Array.from({ length: LIMITS.hazardCells }, () => [-999.999, -999.999, 8849, 0.99, 'avalanche']);
  assert.ok(JSON.stringify(sanitizePayload('hazardCells', { kind: 'terrain-geometry', cellSizeKm: 0.03125, basis: 'x'.repeat(300), cells, status: 'ready', reason: 'x'.repeat(200) }).payload).length <= DEFAULT_MAX_BYTES - ENVELOPE_RESERVE);
});

const CLASSED = { cellSizeKm: 0.03, status: 'ready', cells: [[0, 0, 7000, 1, 'avalanche'], [1, 0, 7000, 0.6, 'runout']] };
const widths = (messages) => messages.map((m) => m.payload.cells.map((c) => c.length).join());
function hazardNet() {
  const net = createNet(), timers = fakeTimers();
  const ui = peer(net, 'ui-a', { timers });
  ui.bridge.start();
  const host = (name, capabilities) => {
    const h = createMockHost({ capabilities, now: timers.now, sourceId: name, send: (text) => t.send(text) });
    const t = net.transport(name);
    t.start({ onMessage: (text) => h.receive(text), onStatus() {} });
    h.start();
    return Object.assign(h, { leave: () => t.stop() });
  };
  return { net, timers, ui, host };
}

test('hazardCells: a host that does not list hazardClass gets four-entry cells, one that does gets five', () => {
  const old = hazardNet();
  const oldHost = old.host('old', ['pick']);
  old.ui.bridge.send('hazardCells', CLASSED);
  assert.deepEqual(widths(old.net.of('hazardCells')), ['4,4']);
  assert.equal(oldHost.model.hazardCells.cells.length, 2, 'the older viewer keeps every cell');
  assert.equal(oldHost.model.hazardCells.status, 'ready');

  const fresh = hazardNet();
  const newHost = fresh.host('new', ['pick', 'hazardClass']);
  fresh.ui.bridge.send('hazardCells', CLASSED);
  assert.deepEqual(widths(fresh.net.of('hazardCells')), ['5,5']);
  assert.equal(newHost.model.hazardCells.cells[1][4], 'runout');
  for (const s of [old, fresh]) s.ui.bridge.stop();
});

test('hazardCells: the kept message is replayed to a late host in the form that host can read', () => {
  for (const [capabilities, form] of [[['pick'], '4,4'], [['hazardClass'], '5,5']]) {
    const { net, ui, host } = hazardNet();
    ui.bridge.send('hazardCells', CLASSED); // nobody there yet
    assert.equal(net.of('hazardCells').length, 0);
    const late = host('late', capabilities);
    assert.deepEqual(widths(net.of('hazardCells')), [form]);
    assert.equal(late.model.hazardCells.cells.length, 2);
    ui.bridge.stop();
  }
  // A host that says ready without ever having said hello has listed nothing.
  const t = manualTransport();
  const bridge = createBridge({ store: createStore(START), transport: t, sourceId: 'ui-a', timers: fakeTimers() }).start();
  bridge.send('hazardCells', CLASSED);
  t.receiveMsg('ready', {}, { seq: 1, source: 'silent' });
  assert.deepEqual(widths(t.sent.filter((m) => m.type === 'hazardCells')), ['4,4']);
  bridge.stop();
});

test('hazardCells: with an old and a new host together both get four entries; the classes come back when the old one has gone', () => {
  const { net, timers, ui, host } = hazardNet();
  const fresh = host('new', ['hazardClass']);
  ui.bridge.send('hazardCells', CLASSED);
  assert.equal(fresh.model.hazardCells.cells[0].length, 5);
  const old = host('old', []);
  assert.equal(net.of('hazardCells').at(-1).payload.cells[0].length, 4, 'sent again for the older host that joined');
  assert.equal(old.model.hazardCells.cells.length, 2);
  assert.equal(fresh.model.hazardCells.cells.length, 2);
  ui.bridge.send('hazardCells', CLASSED);
  assert.equal(net.of('hazardCells').at(-1).payload.cells[0].length, 4);
  old.leave();
  timers.advance(30000);
  assert.equal(ui.bridge.hasViewer(), true);
  assert.equal(net.of('hazardCells').at(-1).payload.cells[0].length, 5);
  assert.equal(fresh.model.hazardCells.cells[0][4], 'avalanche', 'the kept copy still had its classes');
  const n = net.of('hazardCells').length;
  timers.advance(30000);
  assert.equal(net.of('hazardCells').length, n, 'and it is sent once');
  ui.bridge.stop();
});

test('hostsReadHazardClass: sibling pages do not draw, so what they list does not matter', () => {
  const p = (role, capabilities, ready = true) => ({ role, capabilities, ready });
  assert.equal(hostsReadHazardClass([]), true);
  assert.equal(hostsReadHazardClass([p('panel', []), p('ui', [])]), true);
  assert.equal(hostsReadHazardClass([p('panel', []), p('viewer', ['hazardClass'])]), true);
  assert.equal(hostsReadHazardClass([p('viewer', ['hazardClass']), p('viewer', [])]), false);
  assert.equal(hostsReadHazardClass([p(null, [], false)]), true, 'not heard of yet');
  assert.equal(hostsReadHazardClass([p(null, [])]), false);
});

test('hazardNotes: the page may leave out its warning only while every host present shows its own', () => {
  const { timers, ui, host } = hazardNet();
  const byHost = () => hostsShowHazardNotes(ui.bridge.peers());
  assert.equal(byHost(), false, 'no host: the page keeps it');
  const a = host('a', ['hazardNotes']);
  assert.equal(byHost(), true, 'a host that joined late and lists it');
  const b = host('b', ['hazardClass']);
  assert.equal(byHost(), false, 'two hosts, one without it');
  b.leave();
  timers.advance(30000);
  assert.equal(byHost(), true, 'the one without it has gone');
  a.leave();
  timers.advance(30000);
  assert.equal(byHost(), false, 'the last host has gone');
  ui.bridge.stop();

  const p = (role, capabilities, ready = true) => ({ role, capabilities, ready });
  assert.equal(hostsShowHazardNotes([p('panel', ['hazardNotes'])]), false, 'a sibling page is no host');
  assert.equal(hostsShowHazardNotes([p('viewer', ['hazardNotes'], false)]), false, 'not ready: it does not know yet that the layer is on');
  assert.equal(hostsShowHazardNotes([p('viewer', ['hazardNotes']), p(null, [], false)]), false, 'a peer that has not said what it is');
  assert.equal(hostsShowHazardNotes([p('viewer', ['hazardNotes']), p('panel', [])]), true);
});
