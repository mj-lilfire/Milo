import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore, store, DEFAULT_LAYERS } from '../app/store.js';

test('get returns the initial state and set merges a patch', () => {
  const s = createStore({ a: 1, b: 2 });
  assert.deepEqual(s.get(), { a: 1, b: 2 });
  s.set({ b: 3, c: 4 });
  assert.deepEqual(s.get(), { a: 1, b: 3, c: 4 });
});

test('set replaces the state object instead of mutating it', () => {
  const s = createStore({ a: 1 });
  const before = s.get();
  s.set({ a: 2 });
  assert.equal(before.a, 1);
  assert.notEqual(s.get(), before);
});

test('subscribers get the new and previous state, and unsubscribe stops calls', () => {
  const s = createStore({ a: 1 });
  const calls = [];
  const off = s.subscribe((next, prev) => calls.push([next.a, prev.a]));
  s.set({ a: 2 });
  assert.equal(typeof off, 'function');
  off();
  s.set({ a: 3 });
  assert.deepEqual(calls, [[2, 1]]);
});

test('a patch that changes nothing does not notify', () => {
  const s = createStore({ a: 1 });
  let n = 0;
  s.subscribe(() => n++);
  s.set({ a: 1 });
  s.set({});
  s.set(null);
  assert.equal(n, 0);
});

test('set accepts an updater function', () => {
  const s = createStore({ layers: { route: true, wind: false } });
  s.set((st) => ({ layers: { ...st.layers, wind: true } }));
  assert.deepEqual(s.get().layers, { route: true, wind: true });
});

test('a throwing subscriber does not stop the others', (t) => {
  t.mock.method(console, 'error', () => {});
  const s = createStore({ a: 1 });
  let seen = 0;
  s.subscribe(() => { throw new Error('boom'); });
  s.subscribe(() => seen++);
  s.set({ a: 2 });
  assert.equal(seen, 1);
  assert.equal(s.get().a, 2);
});

test('a subscriber may unsubscribe another during notification', () => {
  const s = createStore({ a: 1 });
  let second = 0;
  let off2 = null;
  s.subscribe(() => off2());
  off2 = s.subscribe(() => second++);
  s.set({ a: 2 });
  assert.equal(second, 0);
});

test('subscribe rejects a non-function', () => {
  assert.throws(() => createStore().subscribe(null), TypeError);
});

test('the app store starts with the contract fields', () => {
  const st = store.get();
  for (const k of ['peaks', 'peak', 'route', 'terrain', 'scenario', 'now', 'selectedMemberId', 'layers', 'weatherSeries', 'thresholdKmh', 'sampleData']) {
    assert.ok(k in st, `missing ${k}`);
  }
  assert.deepEqual(Object.keys(st.layers).sort(), ['camps', 'hazards', 'route', 'tracks', 'wind']);
  assert.deepEqual(st.layers, { ...DEFAULT_LAYERS });
  assert.equal(st.sampleData, true);
});

// ---------- route sessions ----------

test('routePatch keeps the user threshold and restores a route\'s log, fixes, clock and forecast', async () => {
  const { routePatch, routeSessionOf } = await import('../app/store.js');
  const sample = (id) => ({ routeId: id, now: '2027-05-20T01:05:00.000Z', log: ['s1'], forecast: { id: `${id}-fc` }, thresholdKmh: 50 });
  const everest = { id: 'everest-south-col' }, k2 = { id: 'k2-abruzzi' };
  let builds = 0;
  const open = (state, route) => ({ ...state, ...routePatch(state, { route, peak: { id: 'p' }, terrain: null, buildScenario: () => { builds++; return sample(route.id); } }) });

  let st = open({ thresholdKmh: null, routeSessions: {} }, everest);
  assert.equal(st.thresholdKmh, 50, 'first load takes the sample starting value');
  assert.equal(st.restoredSession, false);
  // The user works on Everest: own limit, a log entry, a later clock, a loaded forecast.
  const liveSeries = { id: 'live' };
  st = { ...st, thresholdKmh: 35, thresholdIsSample: false, now: '2027-05-20T02:05:00.000Z', scenario: { ...st.scenario, log: ['s1', 'mine'] }, weatherSeries: liveSeries, sampleData: true };
  assert.deepEqual(routeSessionOf(st).scenario.log, ['s1', 'mine']);

  st = open(st, k2);
  assert.equal(st.route.id, 'k2-abruzzi');
  assert.equal(st.thresholdKmh, 35, 'the limit is the user\'s figure and is not reset by a route change');
  assert.equal(st.scenario.routeId, 'k2-abruzzi');
  assert.deepEqual(st.scenario.log, ['s1']);
  assert.equal(st.weatherSeries.id, 'k2-abruzzi-fc');

  st = open(st, everest);
  assert.equal(st.restoredSession, true);
  assert.deepEqual(st.scenario.log, ['s1', 'mine']);
  assert.equal(st.now, '2027-05-20T02:05:00.000Z');
  assert.equal(st.weatherSeries, liveSeries);
  assert.equal(st.thresholdKmh, 35);
  assert.equal(st.selectedMemberId, null);
  assert.equal(builds, 2, 'a restored route does not rebuild its sample');
  assert.equal(routeSessionOf({ route: null }), null);
});
