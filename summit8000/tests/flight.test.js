// Flyovers in a 3D host (unreal/EMBED.md, section 11): the messages, the check every path gets before it is
// sent, the page's side of a flight against the mock host's, and the mock host against the C++ itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { routePlacement } from '../core/routes.js';
import { peaks, readJson, loadIndexedTerrain } from './helpers/terrain-files.js';
import { followParts, followPath, circlePath } from '../app/flyover-path.js';
import * as F from '../app/flight.js';
import { createBridge, hostsFly, sanitizePayload } from '../app/bridge.js';
import { createStore } from '../app/store.js';
import { MockFlight } from '../app/embed/mock-flight.js';
import { createMockHost } from '../app/embed/mock-host.js';
import { buildHost, startHost } from '../unreal/Tests/embed/host.mjs';

const EXAMPLE = readJson('app/embed/flight-example.json').payload;
const terrains = new Map(peaks.map((p) => [p.id, loadIndexedTerrain(p.id)]));
const all = peaks.flatMap((peak) => peak.routes.map((id) => { const route = readJson(`data/routes/${id}.json`), terrain = terrains.get(peak.id); return { id, peak, route, terrain, placement: routePlacement(route, peak, terrain) }; }));
const FRAMES = [{ insets: { left: 0, right: 0, top: 0.09, bottom: 0.3 }, aspect: 1.78, fovDeg: 38 }, { insets: { left: 0, right: 0, top: 0, bottom: 0 }, aspect: 0.6, fovDeg: 38 }];

test('the agreed example is a flight, and comes through the bridge unchanged', () => {
  assert.deepEqual(F.cleanFlight(EXAMPLE), EXAMPLE);
  assert.deepEqual(sanitizePayload('flight', { ...EXAMPLE, fov: 38, extra: 1 }), { ok: true, payload: { ...EXAMPLE, fov: 38 } });
  assert.deepEqual(F.cleanFlight({ id: 'a', action: 'pause', fromT: 3 }), { id: 'a', action: 'pause', fromT: 3 });
});

test('a bad flight is refused whole, and so is a bad report', () => {
  const few = EXAMPLE.poses.slice(0, 4), bad = (x) => F.cleanFlight({ ...EXAMPLE, poses: few, ...x });
  assert.ok(bad({}));
  for (const x of [{ id: '' }, { id: 'x'.repeat(65) }, { id: undefined }, { action: 'fly' }, { action: undefined }, { speed: 0 }, { speed: 11 }, { speed: NaN }, { fov: 5 }, { fov: 91 }, { fromT: -1 }, { closed: 1 }, { peakId: '' }, { peakId: undefined },
    { poses: [] }, { poses: few.slice(0, 1) }, { poses: Array(401).fill(few[0]) }, { poses: [few[1], few[2]] }, { poses: [few[0], few[2], few[1]] }, { poses: [few[0], few[0]] }, { poses: [few[0], { t: 1 }] }, { poses: [few[0], { ...few[1], altM: 'high' }] },
    { poses: [few[0], { ...few[1], t: 3601 }] }, { poses: [few[0], { ...few[1], positionKm: [1, 2, 3] }] }, { poses: [few[0], null] }]) assert.equal(bad(x), null, JSON.stringify(x).slice(0, 80));
  for (const x of [{}, { id: 'a', t: 1 }, { id: 'a', t: -1, state: 'playing' }, { id: 'a', t: 'x', state: 'playing' }, { id: 'a', t: 1, state: 'lost' }]) assert.equal(F.cleanFlightAt(x), null);
  assert.deepEqual(F.cleanFlightAt({ id: 'a', t: 1, state: 'stopped', reason: `a\u0007${'b'.repeat(300)}`, more: 1 }).reason.length, 120);
});

test('every flight of every route passes its check, in a wide and a tall window: count, times, ground, line', () => {
  let most = 0;
  for (const { id, peak, terrain, placement } of all) for (const frame of FRAMES) {
    const paths = [...followParts(placement).map((p) => followPath(p, terrain, { closer: frame.aspect < 1 ? 1.6 : 1 })), circlePath({ x: 0, y: 0, altM: peak.elevationM }, terrain, { fromDeg: 37 })];
    for (const path of paths) {
      const poses = F.posesOf(path, frame);
      assert.equal(F.flightProblem(path, frame, poses, terrain), '', `${id} ${path.kind}`);
      assert.ok(poses.length <= 60 && poses.at(-1).t === path.seconds);
      if (path.closed) assert.deepEqual({ ...poses[0], t: 0 }, { ...poses.at(-1), t: 0 }, 'a round ends where it began, so the host adds no step');
      assert.ok(F.cleanFlight({ id: 'x', peakId: peak.id, action: 'play', closed: path.closed, poses }));
      // How far the host's curve is from the path between two poses.
      const host = new MockFlight();
      host.receive({ id: 'x', peakId: peak.id, action: 'play', closed: path.closed, poses });
      for (let t = 0; t < path.seconds; t += 0.31) {
        const a = host.at(t), b = F.curveAt(poses, t, path.closed), want = path.at(F.wayAt(path, t / path.seconds)).eye;
        a.forEach((v, k) => assert.ok(Math.abs(v - b[k]) < 1e-6, 'the page checks the curve the host flies'));
        most = Math.max(most, Math.hypot(a[0] - want.xKm, a[1] - want.yKm, (a[2] - want.altM) / 1000) * 1000);
      }
    }
  }
  assert.ok(most < 60, `the curve leaves the path by up to ${most.toFixed(0)} m`);
});

test('a piece of the line is flown by itself: no flight looks across the gap', () => {
  const { terrain, placement } = all.find((r) => r.id === 'everest-north-col'), [one, two] = followParts(placement).map((p) => followPath(p, terrain));
  // Flown with the other piece's line, or with both strung together, the check refuses it.
  assert.match(F.flightProblem({ ...one, part: two.part }, FRAMES[0], F.posesOf(one, FRAMES[0]), terrain), /leave the mapped line/);
});

test('the check refuses what must not be sent', () => {
  const { terrain, placement } = all.find((r) => r.id === 'manaslu-ne-face'), path = followPath(followParts(placement)[0], terrain), poses = F.posesOf(path, FRAMES[0]);
  const change = (i, patch) => poses.map((p, k) => (k === i ? { ...p, ...patch } : p));
  assert.match(F.flightProblem(path, FRAMES[0], change(9, { altM: poses[9].altM - 1500 }), terrain), /of the ground|leave its path/);
  assert.match(F.flightProblem({ ...path, at: (u) => { const q = path.at(u); return { ...q, eye: { ...q.eye, altM: terrain.elevationAt(q.eye.xKm, q.eye.yKm) + 20 } }; } }, FRAMES[0], poses.map((p) => ({ ...p, altM: terrain.elevationAt(...p.positionKm) + 20 })), terrain), /ground/);
  assert.match(F.flightProblem(path, FRAMES[0], change(9, { positionKm: [poses[9].positionKm[0] + 1, poses[9].positionKm[1]] }), terrain), /leave its path/);
  assert.match(F.flightProblem(path, FRAMES[0], change(9, { t: poses[8].t }), terrain), /rise from 0/);
  assert.match(F.flightProblem(path, FRAMES[0], poses, null), /no terrain/);
});

test('a flight goes out only where every 3D host flies by itself', () => {
  const host = (...c) => ({ role: 'viewer', ready: true, capabilities: c }), page = { role: 'ui', ready: true, capabilities: [] };
  assert.equal(hostsFly([page]), false);
  assert.equal(hostsFly([page, host('flight')]), true);
  assert.equal(hostsFly([host('flight'), host('pick')]), false);
  assert.equal(hostsFly([host('flight'), host('flight', 'pick')]), true);
});

// ---------- the page's side against the mock host's ----------

function pair({ hosts = 1, open = true } = {}) {
  let clock = 0;
  const level = new Map(), held = []; // what a host has said of its level; what the page was told to keep back
  const all1 = Array.from({ length: hosts }, () => new MockFlight()), sent = [], said = [];
  const page = F.createHostFlight({ token: 'abc', now: () => clock, hosts: () => all1.map((h, i) => ({ source: `h${i}`, level: level.get(h) ?? 'ready' })), holds: (on) => held.push(on), send: (p) => { const q = F.cleanFlight(p); assert.ok(q, `valid: ${JSON.stringify(p).slice(0, 120)}`); sent.push(q); for (const h of all1) { h.receive(q); if (h.hasCamera && (!open || (level.get(h) ?? 'ready') === 'no')) h.stop('its mountain is not open'); } return true; } });
  const news = () => all1.forEach((h, i) => { if (h.takeNews()) { const m = h.said(); said.push(m); page.receive(F.cleanFlightAt(m), `h${i}`); } });
  const run = (s, { deaf = false } = {}) => { for (let k = 0; k < s * 20; k++) { clock += 50; for (const h of all1) h.advance(0.05); if (!deaf) news(); page.watch(); } };
  const begin = (x = {}) => { page.start({ name: 'follow-k2', peakId: 'k2', peakName: 'K2', closed: false, poses: EXAMPLE.poses, ...x }); news(); };
  return { page, level, held, hosts: all1, sent, said, run, news, begin };
}
const close = (a, b, by = 0.3) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);

test('play, pause, speed and place go out under one id, and the poses once', () => {
  const t = pair(), [h] = t.hosts;
  t.begin(); t.run(5);
  assert.equal(t.page.state, 'playing'); close(t.page.time, 5);
  t.page.pause(); t.news(); t.run(1); assert.equal(h.state, 'paused'); close(t.page.time, 5); close(h.t, t.page.time);
  t.page.play(); t.page.speed(2); t.run(2); close(t.page.time, 9, 0.5); assert.equal(h.speed, 2);
  t.page.seek(30); assert.equal(t.page.time, 30); t.run(1); assert.equal(h.t, 30); assert.equal(t.page.state, 'paused');
  t.page.play(); t.run(1); close(t.page.time, 32, 0.4);
  t.run(20); assert.equal(t.page.state, 'ended'); assert.equal(t.page.time, 57);
  t.page.play(); t.run(1); assert.equal(t.page.state, 'playing'); close(t.page.time, 2, 0.4);
  t.page.seek(57); t.run(0.3); assert.ok(t.page.ended); assert.equal(h.state, 'paused');
  t.page.play(); t.run(1); assert.equal(t.page.state, 'playing', 'put at the end by hand, Play begins again'); close(t.page.time, 2, 0.5);
  t.page.stop(); assert.equal(h.state, 'stopped'); assert.equal(t.page.active, false);
  assert.equal(new Set(t.sent.map((m) => m.id)).size, 1);
  assert.deepEqual(t.sent.map((m) => Boolean(m.poses)), t.sent.map((_, i) => i === 0));
  assert.equal(t.sent[0].fov, 38);
});

test('between two reports the page goes on by itself, and never far', () => {
  const t = pair(); t.begin(); t.run(3);
  const a = t.page.time; t.run(0.2, { deaf: true }); close(t.page.time, a + 0.2, 0.06);
  t.run(2.5, { deaf: true }); assert.ok(t.page.time <= a + 1.3, 'it does not fly on alone');
  t.run(1.2, { deaf: true }); assert.equal(t.page.words, F.HOST_WORDS.silent);
  t.run(0.5); assert.equal(t.page.words, ''); assert.equal(t.page.state, 'playing'); close(t.page.time, t.hosts[0].t);
});

test('a report already on its way does not undo what was just asked for', () => {
  const t = pair(), [h] = t.hosts; t.begin(); t.run(4);
  const late = { id: h.id, t: h.t, state: 'playing' };
  t.page.pause(); t.page.receive(late, 'h0'); assert.equal(t.page.state, 'paused');
  t.page.seek(40); t.page.receive({ ...late, state: 'paused' }, 'h0'); assert.equal(t.page.time, 40);
  t.page.receive({ id: 'other', t: 3, state: 'ended' }, 'h0'); assert.equal(t.page.state, 'paused', 'of another flight');
});

test('the mountain is clicked: it stops there, says so, and Play goes on under the same id', () => {
  const t = pair(), [h] = t.hosts; t.begin(); t.run(6);
  h.stop('user'); t.news();
  assert.equal(t.page.state, 'stopped'); assert.match(t.page.words, /moved in the 3D host.*Play goes on from this place/); close(t.page.time, 6);
  t.page.play(); t.run(1); assert.equal(t.page.state, 'playing'); assert.equal(t.page.words, ''); close(t.page.time, 7);
  assert.equal(new Set(t.sent.map((m) => m.id)).size, 1);
});

test('a refusal is said with its reason, and the next try is a new flight', () => {
  const t = pair({ open: false }); t.begin();
  assert.equal(t.page.state, 'stopped'); assert.match(t.page.words, /does not have K2 open yet/);
  t.page.play(); assert.equal(new Set(t.sent.map((m) => m.id)).size, 2); assert.ok(t.sent.at(-1).poses);
  assert.match(F.stopWords('a pose could not be read', 'K2'), /did not fly this: a pose could not be read/);
  assert.match(F.stopWords('another mountain was chosen', 'K2'), /Another mountain was opened.*K2 ended/);
  assert.match(F.stopWords('another view was chosen', 'K2'), /Another view was chosen/);
});

test('a round goes on until it is stopped', () => {
  const t = pair(), few = EXAMPLE.poses.slice(0, 4), poses = [...few, { ...few[0], t: 6 }];
  t.begin({ closed: true, poses }); t.run(20);
  assert.equal(t.page.state, 'playing'); close(t.page.time, 2, 0.4);
  t.page.stop(); assert.equal(t.hosts[0].state, 'stopped');
});

test('the host goes: said, nothing sent to it, and Play sends the whole flight again from the same place', () => {
  const t = pair(); t.begin(); t.run(10);
  const n = t.sent.length;
  t.page.end(F.HOST_WORDS.gone, { tellHost: false });
  assert.equal(t.sent.length, n); assert.equal(t.page.words, F.HOST_WORDS.gone); assert.equal(t.page.state, 'stopped');
  t.hosts[0] = new MockFlight(); t.page.play(); t.run(1);
  assert.ok(t.sent.at(-1).poses && t.sent.at(-1).fromT > 9.5); close(t.page.time, 11, 0.4);
});

test('a host that joins in mid-flight gets nothing until its level is ready for this peak, and stops nobody', () => {
  const t = pair(); t.begin(); t.run(10);
  const n = t.sent.length, late = new MockFlight();
  t.hosts.push(late); t.level.set(late, 'no'); t.page.joined('h1');
  t.run(2); assert.equal(t.sent.length, n, 'hello alone brings it nothing');
  // What the page sends the other host meanwhile reaches it too, and it refuses: nobody stops for that.
  t.page.pause(); t.run(1); t.page.play(); t.run(1);
  assert.deepEqual([late.state, late.reason], ['stopped', 'this flight is not known and came without poses']);
  assert.equal(t.page.state, 'playing'); assert.equal(t.hosts[0].state, 'playing'); assert.equal(t.page.words, '');
  t.page.level('h1'); assert.ok(t.sent.at(-1).action !== 'stop', 'ready for another peak, or still opening, is not ready');
  t.level.set(late, 'ready'); t.page.level('h1'); t.run(1);
  assert.deepEqual(t.sent.slice(-2).map((m) => [m.action, Boolean(m.poses)]), [['stop', false], ['play', true]]);
  assert.notEqual(t.sent[0].id, t.sent.at(-1).id);
  for (const h of t.hosts) { assert.equal(h.state, 'playing'); close(h.t, t.page.time, 0.3); }
  t.page.level('h1'); assert.equal(t.sent.at(-1).action, 'play', 'said twice, it is sent once');
});

test('the one host starts anew: the flight waits for its level, and goes on from its place', () => {
  const t = pair(); t.begin(); t.run(10);
  t.hosts[0] = new MockFlight(); t.level.set(t.hosts[0], 'no'); t.page.joined('h0');
  const n = t.sent.length; t.run(4); assert.equal(t.sent.length, n); assert.equal(t.page.words, F.HOST_WORDS.silent);
  t.level.set(t.hosts[0], 'ready'); t.page.level('h0'); t.run(0.5);
  assert.equal(t.page.state, 'playing'); assert.equal(t.page.words, ''); assert.equal(t.hosts[0].state, 'playing'); assert.ok(t.hosts[0].t >= 10 && t.hosts[0].t < 12.5);
});

test('an answer to the page\u2019s own hello is no new start', () => {
  const t = pair(); t.begin(); t.run(3); const n = t.sent.length;
  t.page.joined('h0', { again: true }); t.page.level('h0'); t.run(1);
  assert.equal(t.sent.length, n); assert.equal(t.page.state, 'playing'); close(t.page.time, 4);
});

test('a host that never says where it stands is not tried in mid-flight: it stops, is said, and Play sends it to all', () => {
  const t = pair(); t.begin(); t.run(5);
  t.hosts.push(new MockFlight()); t.level.set(t.hosts[1], 'unsaid'); t.page.joined('h1');
  assert.equal(t.page.state, 'stopped'); assert.equal(t.page.words, F.HOST_WORDS.unsaid); assert.equal(t.hosts[0].state, 'stopped'); assert.equal(t.hosts[1].id, t.sent.at(-1).id);
  t.page.play(); t.run(1); assert.deepEqual(t.hosts.map((h) => h.state), ['playing', 'playing']);
});

test('a host that came while the flight was paused by a stop or at its end is sent the poses with the next Play', () => {
  const t = pair(); t.begin(); t.run(5); t.hosts[0].stop('user'); t.news();
  t.hosts.push(new MockFlight()); t.page.joined('h1'); t.page.play(); t.run(1);
  assert.deepEqual(t.hosts.map((h) => h.state), ['playing', 'playing']); assert.ok(t.sent.at(-1).poses); close(t.page.time, 6);
});

test('Play with one host ready and one not leaves the other out; with none ready the refusal is said', () => {
  const t = pair({ hosts: 2 }); t.level.set(t.hosts[1], 'no'); t.begin(); t.run(1);
  assert.equal(t.hosts[0].state, 'playing'); assert.equal(t.page.state, 'playing');
  const u = pair(); u.level.set(u.hosts[0], 'no'); u.begin();
  assert.equal(u.page.state, 'stopped'); assert.match(u.page.words, /does not have K2 open yet/);
});

test('the camera is kept back for just as long as a host has it', () => {
  const t = pair(), now = () => t.held.at(-1);
  t.begin(); assert.equal(now(), true); assert.equal(t.held[0], true); t.run(1); assert.equal(now(), true);
  t.page.pause(); t.run(1); assert.equal(now(), true, 'a paused flight stops for a camera too');
  t.page.play(); t.run(1); t.hosts[0].stop('user'); t.news(); assert.equal(now(), false);
  t.page.play(); t.run(1); assert.equal(now(), true); t.page.seek(56); t.page.play(); t.run(3); assert.equal(t.page.state, 'ended'); assert.equal(now(), false);
  t.page.play(); assert.equal(now(), true); t.page.stop(); assert.equal(now(), false);
});

test('while a flight has the camera the bridge sends none, neither as a change nor to a host that joins', () => {
  const out = [], store = createStore({ peakId: 'k2', camera: null }); let give = null, on = false, n = 0;
  const bridge = createBridge({ store, sourceId: 'page', withhold: () => (on ? ['camera'] : []), transport: { name: 't', start(h) { give = h; h.onStatus('open'); }, send(x) { out.push(JSON.parse(x)); return true; }, stop() {} } });
  const from = (source, type, payload) => give.onMessage(JSON.stringify({ v: 1, type, seq: 1000 + (n += 1), source, time: n, payload })), states = () => out.filter((m) => m.type === 'state').map((m) => m.payload.patch);
  const cam = (x) => ({ positionKm: [x, 0], altM: 9000, targetKm: [0, 0], targetAltM: 8000 });
  bridge.start(); from('h0', 'hello', { role: 'viewer', capabilities: ['flight', 'level'], protocol: 1, reply: false }); from('h0', 'ready', {});
  store.set({ camera: cam(1) }); assert.deepEqual(states().at(-1).camera, cam(1));
  on = true; out.length = 0;
  store.set({ camera: cam(2) }); store.set({ peakId: 'k2', now: '2027-05-20T00:00:00Z' });
  from('h0', 'cameraChanged', { ...cam(3), moving: true });
  from('h1', 'hello', { role: 'viewer', capabilities: ['flight', 'level'], protocol: 1, reply: false }); from('h1', 'ready', {});
  assert.ok(states().length >= 2 && states().every((p) => !('camera' in p)), JSON.stringify(states()));
  on = false; store.set({ camera: cam(4) }); assert.deepEqual(states().at(-1).camera, cam(4));
  bridge.stop();
});

test('two hosts: one gives the time, and a stop at either stops both', () => {
  const t = pair({ hosts: 2 }); t.begin(); t.run(5);
  t.hosts[1].t = 20; t.run(1); close(t.page.time, 6);
  t.hosts[1].stop('user'); t.run(0.3);
  assert.deepEqual(t.hosts.map((h) => h.state), ['stopped', 'stopped']);
  assert.match(t.page.words, /moved in the 3D host/); assert.equal(t.page.state, 'stopped');
  t.page.play(); t.run(1); assert.deepEqual(t.hosts.map((h) => h.state), ['playing', 'playing']);
  t.page.left(['h1']); t.hosts.shift(); t.run(1); assert.equal(t.page.state, 'playing');
});

test('ids stay within the 64 characters that count, letters and number whole, for every route and piece; no two pages share one', () => {
  for (const { id, placement } of all) for (const kind of ['circle', 'follow']) for (const part of ['', '-2']) {
    if (part && (placement.mapped?.pieces.length ?? 0) < 2) continue;
    const sent = [], name = `${kind}-${id}${part}`, page = F.createHostFlight({ send: (p) => sent.push(p) }), other = F.createHostFlight({ send: (p) => sent.push(p) });
    const go = (q) => q.start({ name, peakId: 'a', peakName: 'A', closed: false, poses: EXAMPLE.poses });
    for (let k = 0; k < 120; k++) go(page);
    go(other);
    const ids = sent.filter((m) => m.poses).map((m) => m.id);
    assert.equal(new Set(ids.map((x) => x.slice(0, 64))).size, 121, name);
    for (const x of ids) { assert.ok(x.length <= 64); assert.match(x, /-[a-z0-9]{5}-\d+$/); assert.ok(x.startsWith(name), `${x} keeps the whole name`); }
  }
  const sent = []; F.createHostFlight({ send: (p) => sent.push(p) }).start({ name: 'x'.repeat(90), peakId: 'a', peakName: 'A', closed: false, poses: EXAMPLE.poses });
  assert.ok(sent[0].id.length === 64 && /-[a-z0-9]{5}-1$/.test(sent[0].id), 'a longer name gives way, not the letters');
});

test('the mock host as a peer: capability, its mountain not open, another chosen, another view, silence while a level opens', async () => {
  const out = [], h = createMockHost({ level: 'k2', saysLevel: true, loadMs: 5, send: (x) => out.push(JSON.parse(x)) });
  let seq = 10;
  const page = (type, payload) => h.receive(JSON.stringify({ v: 1, type, seq: seq += 100, source: 'page', time: 1, payload })), last = () => out.filter((m) => m.type === 'flightAt').at(-1)?.payload;
  page('hello', { role: 'ui', capabilities: [] });
  assert.ok(out.find((m) => m.type === 'hello').payload.capabilities.includes('flight'));
  page('flight', { ...EXAMPLE, id: 'a' }); h.advance(0.05);
  assert.deepEqual([last().state, last().reason], ['stopped', 'its mountain is not open']);
  page('flight', { ...EXAMPLE, id: 'b', peakId: 'k2' }); h.advance(0.3); assert.equal(last().state, 'playing');
  assert.ok(out.some((m) => m.type === 'cameraChanged' && m.payload.moving));
  page('state', { patch: { camera: { positionKm: [1, 1], altM: 9000, targetKm: [0, 0], targetAltM: 8000 } } }); h.advance(0.05);
  assert.deepEqual([last().state, last().reason], ['stopped', 'another view was chosen']);
  page('flight', { id: 'b', action: 'play' }); h.advance(0.3); assert.equal(last().state, 'playing');
  const n = out.length; page('state', { patch: { peakId: 'manaslu' } }); const opening = out.length; h.advance(1);
  assert.equal(out.length, opening); assert.ok(opening - n <= 1);
  await new Promise((r) => setTimeout(r, 20)); h.advance(0.05);
  assert.deepEqual([last().state, last().reason], ['stopped', 'another mountain was chosen']);
  const old = createMockHost({ capabilities: ['pick'], send: (x) => out.push(JSON.parse(x)) }), m = out.length;
  old.receive(JSON.stringify({ v: 1, type: 'flight', seq: 1, source: 'page', time: 1, payload: EXAMPLE })); old.advance(1);
  assert.equal(out.length, m, 'a host from before says nothing');
});

test('the mock host refuses just after its hello, as the C++ does, until it has said that its level is ready', async () => {
  const out = [], h = createMockHost({ level: 'everest', saysLevel: true, send: (x) => out.push(JSON.parse(x)) }), last = () => out.at(-1);
  h.leave(); h.comeBack({ readyMs: 20 });
  assert.equal(out.findLast((m) => m.type === 'level').payload.status, 'opening');
  h.receive(JSON.stringify({ v: 1, type: 'flight', seq: 50, source: 'page', time: 1, payload: EXAMPLE })); h.advance(0.05);
  assert.deepEqual([last().payload.state, last().payload.reason], ['stopped', 'its mountain is not open']);
  await new Promise((r) => setTimeout(r, 40));
  assert.deepEqual(out.findLast((m) => m.type === 'level').payload, { peakId: 'everest', status: 'ready' });
  h.receive(JSON.stringify({ v: 1, type: 'flight', seq: 90, source: 'page', time: 2, payload: { ...EXAMPLE, id: 'b' } })); h.advance(0.3);
  assert.equal(out.findLast((m) => m.type === 'flightAt').payload.state, 'playing');
});

const compiler = (() => { try { execFileSync(process.env.CXX ?? 'g++', ['--version'], { stdio: 'ignore' }); return true; } catch { return false; } })();
test('the mock host flies as the C++ does, message for message', { skip: !compiler && 'no C++ compiler here' }, async () => {
  const host = startHost(buildHost(), []), js = new MockFlight(), few = EXAMPLE.poses.slice(0, 5);
  const F1 = async (words) => (await host.command(`F ${words}`))[0].slice(2);
  const same = async (what) => {
    for (const [i, t] of [0, 0.7, 3.1, 5.99, 8, 40].entries()) { const a = (await F1(`at ${t}`)).trim().split(' ').map(Number), b = js.at(t); b.forEach((v, k) => assert.ok(Math.abs(v - a[k]) < 1e-3, `${what}: pose ${i}, ${v} ${a[k]}`)); }
  };
  try {
    const both = async (m) => {
      const [state, reason, t, , length] = (await F1(`msg ${JSON.stringify(m)}`)).split('|');
      js.receive(m);
      assert.deepEqual([js.state, js.reason], [state, reason], JSON.stringify(m).slice(0, 90));
      assert.ok(Math.abs(js.t - Number(t)) < 1e-3 && Math.abs(js.length - Number(length)) < 1e-3, `${js.t} ${t} ${js.length} ${length}`);
    };
    const run = async (n, s) => { const [state, , t] = (await F1(`run ${n} ${s}`)).split('|'); for (let i = 0; i < n; i++) js.advance(s); assert.equal(js.state, state); assert.ok(Math.abs(js.t - Number(t)) < 1e-2, `${js.t} ${t}`); };
    await both(EXAMPLE); await same('example'); await run(200, 0.02);
    for (const m of [{ action: 'pause' }, { action: 'play', speed: 3 }, { action: 'play', speed: 99 }, { action: 'pause', fromT: 500 }, { action: 'play', fromT: 55 }]) await both({ id: EXAMPLE.id, ...m });
    await run(400, 0.02); await both({ id: EXAMPLE.id, action: 'play' }); await both({ id: EXAMPLE.id, action: 'stop' }); await both({ id: EXAMPLE.id, action: 'play' });
    await both({ ...EXAMPLE, id: 'loop', closed: true, poses: few }); await same('closed'); await run(500, 0.02);
    await both({ ...EXAMPLE, id: 'ring', closed: true, poses: [...few, { ...few[0], t: 7.5 }] }); await same('ring'); await run(700, 0.02);
    let n = 0;
    for (const x of [{ poses: undefined }, { poses: [] }, { poses: few.slice(0, 1) }, { poses: Array(401).fill(few[0]) }, { poses: [few[1], few[2]] }, { poses: [few[0], few[2], few[1]] }, { poses: [few[0], { t: 1 }] }, { poses: [few[0], { ...few[1], t: 4000 }] }, { poses: 'x' }, { fov: 200 }, { speed: -1 }, { action: 'fly' }, { closed: 'yes' }]) { await both({ ...EXAMPLE, poses: few, id: `bad-${n += 1}`, ...x }); await both({ id: `bad-${n}`, action: 'play' }); }
    await both({ action: 'play' });
  } finally { host.stop(); }
});
