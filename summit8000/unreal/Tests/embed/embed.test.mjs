// Runs the Unreal host's protocol code (compiled with stand-in Unreal types) against the web
// tool's real bridge.js.   node --test summit8000/unreal/Tests/embed/embed.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBridge, createUeTransport } from '../../../app/bridge.js';
import { routeScene } from '../../../app/embed.js';
import { createStore } from '../../../app/store.js';
import { solarPosition } from '../../../app/solar.js';
import { toLocalKm } from '../../../core/routes.js';
import { readdirSync, readFileSync } from 'node:fs';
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

// The page's own code makes the messages where it can, so a change of format there shows here.
test('hazard areas: sections not checked, or checked beside a guessed line, are always owned up to', async () => {
  const t = setup(1);
  try {
    const ask = async (extra, { wanted = 1, laid = 1 } = {}) => {
      const payload = { cellSizeKm: 0.03, status: 'ready', cells: [[0, 0, 8000, 1, 'avalanche']], ...extra };
      return (await t.host.command(`H ${wanted} 1 1 ${laid} 0 ${JSON.stringify(payload)}`))[0].slice(2).split('|').slice(3);
    };
    const say = async (extra, how) => (await ask(extra, how))[0];
    const END = 'This does not mean there is no hazard.';
    const three = ['Camp 2 to Camp 3', 'Camp 3 to Camp 4', 'Camp 4 to summit'], none = { notChecked: [], estimated: [], straight: [] };
    for (const wanted of [0, 1]) for (const laid of [0, 1]) { // the layer, and the page's Hazards tab
      assert.equal(await say({ ...none, notChecked: three, estimated: ['a', 'b'], sections: 6 }, { wanted, laid }), `Not checked: 3 of 6 sections. Estimated line: 2. ${END}`);
      assert.equal(await say({}, { wanted, laid }), 'Some sections may not have been checked.'); // an older page
    }
    assert.equal(await say({ ...none, sections: 6 }), ''); // the only case in which nothing is said
    assert.equal(await say({ notChecked: three, estimated: ['a'], straight: ['b'], sections: 7 }), `Not checked: 3 of 7 sections. Estimated line: 1. Straight line between camps: 1. ${END}`);
    assert.equal(await say({ ...none, estimated: ['a', 'b', 'c', 'd', 'e'], sections: 5 }), `Estimated line: 5 of 5 sections. ${END}`); // Nanga Parbat
    assert.equal(await say({ ...none, straight: ['a'] }), `Straight line between camps: 1 section. ${END}`);
    // Lists left out are never taken for empty ones.
    assert.equal(await say({ notChecked: three, sections: 6 }), `Not checked: 3 of 6 sections. ${END} Some sections may follow an estimated line.`);
    assert.equal(await say({ notChecked: [] }), 'Some sections may follow an estimated line.');
    assert.equal(await say({ notChecked: [], estimated: [] }), 'Some sections may follow a straight line between camps.');
    assert.equal(await say({ estimated: ['a'], straight: [] }), `Some sections may not have been checked. Estimated line: 1 section. ${END}`);
    assert.equal(await say({ ...none, notChecked: 'none' }), 'Some sections may not have been checked.');
    // Entries without a usable name still count; a total that cannot be true is not used.
    assert.equal(await say({ ...none, notChecked: [7, null, ''] }), `Not checked: 3 sections. ${END}`);
    assert.equal(await say({ ...none, notChecked: three, estimated: ['a'], sections: 3 }), `Not checked: 3 sections. Estimated line: 1. ${END}`);
    // Beside "no ground qualifies" too: there it matters most.
    assert.equal(await say({ ...none, cells: [], notChecked: three, sections: 6 }), `Not checked: 3 of 6 sections. ${END}`);
    // Failed and waiting have messages of their own; switched off says nothing.
    assert.equal(await say({ cells: [], status: 'failed', notChecked: three }), '');
    assert.equal(await say({ cells: [], status: 'working', notChecked: three }), '');
    assert.equal(await say({ cells: [], status: 'working' }, { wanted: 0 }), '');
    assert.equal((await ask({ ...none, notChecked: three }))[1], 'Not checked: Camp 2 to Camp 3; Camp 3 to Camp 4; Camp 4 to summit.');
  } finally { t.stop(); }
});

test('hazard areas: colour is called a scale only when areas without a class are drawn', async () => {
  const t = setup(1);
  try {
    const scale = async (cells, extra = {}) => (await t.host.command(`H 1 1 1 1 0 ${JSON.stringify({ cellSizeKm: 0.03, cells, ...extra })}`))[0].split('|').at(-1);
    assert.equal(await scale([[0, 0, 8000, 1, 'avalanche']]), '');
    assert.equal(await scale([[0, 0, 8000, 1]]), 'scale');
    assert.equal(await scale([[0, 0, 8000, 1, 'avalanche'], [0.03, 0, 8000, 1]]), 'scale'); // all are then drawn on the scale
    for (const extra of [{}, { status: 'working' }, { status: 'ready' }, { status: 'failed' }]) assert.equal(await scale([], extra), ''); // nothing drawn
  } finally { t.stop(); }
});

test('hazard areas: what is said when there is nothing, or not everything, to see', async () => {
  const t = setup(1);
  try {
    const ask = async (payload, { wanted = 1, heard = 1, waited = 1, laid = 1, off = 0 } = {}) => {
      const [line] = await t.host.command(`H ${wanted} ${heard} ${waited} ${laid} ${off} ${JSON.stringify(payload)}`);
      const [say, error, classes] = line.slice(2).split('|');
      return { say, error, classes };
    };
    const good = { cellSizeKm: 0.03, cells: [[0, 0, 8000, 1, 'avalanche'], [0.03, 0, 8000, 0.6, 'runout']] };
    const empty = { cellSizeKm: 0.03, cells: [] };

    assert.deepEqual(await ask(good), { say: 'nothing', error: '', classes: 'classes' });
    assert.equal((await ask(good, { wanted: 0 })).say, 'nothing');          // from the Hazards tab
    assert.equal((await ask(good, { laid: 0 })).say, 'drawing');
    assert.equal((await ask({ cellSizeKm: 0.03, cells: [[0, 0, 8000, 1]] })).classes, '');

    // The page's status.
    assert.equal((await ask({ ...empty, status: 'ready' })).say, 'none');
    assert.equal((await ask({ ...empty, status: 'working' }, { waited: 90 })).say, 'waiting');
    assert.deepEqual(await ask({ ...empty, status: 'failed', reason: 'no terrain' }), { say: 'failed', error: '', classes: '' });
    assert.equal((await ask({ ...empty, status: 'failed' }, { wanted: 0 })).say, 'failed'); // from the Hazards tab
    // An answer from before the layer was switched on does not count; no status gets 20 seconds.
    assert.equal((await ask({ ...empty, status: 'ready' }, { heard: 0 })).say, 'waiting');
    assert.equal((await ask(empty)).say, 'waiting');
    assert.equal((await ask(empty, { waited: 21 })).say, 'failed');

    // Switched off: the page sends an empty set with status "working". Nothing is said, ever.
    const off = { ...empty, status: 'working', reason: 'the Hazards layer is switched off' };
    for (const waited of [0, 90]) for (const heard of [0, 1]) assert.deepEqual(await ask(off, { wanted: 0, heard, waited }), { say: 'nothing', error: '', classes: '' });

    // Refused or partly read: said on screen, and the page is told in words it recognises.
    const { createHazardRefusals } = await import('../../../app/embed.js');
    const refused = [
      [{ cellSizeKm: 0.03 }, 'failed'], [{ cells: good.cells }, 'failed'], [{ cellSizeKm: 5, cells: good.cells }, 'failed'],
      [{ cellSizeKm: 0.03, cells: [['a', 0, 0, 1], 7, [0]] }, 'failed'],
      [{ cellSizeKm: 0.03, cells: [...good.cells, ['a', 0, 0, 1]] }, 'partly'],
    ];
    for (const [payload, say] of refused) for (const wanted of [0, 1]) {
      const got = await ask(payload, { wanted });
      assert.equal(got.say, say, JSON.stringify(payload));
      let heard = null;
      const page = createHazardRefusals((text) => { heard = text; });
      assert.equal(page.error({ code: 'hazard-cells', message: got.error }, 'unreal', 'viewer'), true, got.error);
      assert.equal(heard, got.error);
    }
    assert.match((await ask(good, { off: 1 })).error, /1 of 2 cells have no ground/);
    assert.equal((await ask(good, { off: 1 })).say, 'partly');
    assert.equal((await ask(good, { off: 2 })).say, 'failed');
  } finally { t.stop(); }
});

test('page addresses: on the mountain when one was named, on the opening screen when not', async () => {
  const t = setup(1);
  try {
    const url = async (edge, live) => (await t.host.command(`U http://127.0.0.1:8000/run-1/summit8000/ ${edge} ${live}`))[0].slice(2);
    const base = 'http://127.0.0.1:8000/run-1/summit8000/index.html';
    assert.equal(await url('overlay', 0), `${base}?embed=overlay`);
    assert.equal(await url('overlay', 1), `${base}?embed=overlay&start=live`);
    assert.equal(await url('top', 0), `${base}?embed=panel&panel=top`);
    assert.equal(await url('top', 1), `${base}?embed=panel&panel=top&start=live`);
    // The bridge reads the rest of the address as before.
    const { readEmbedMode } = await import('../../../app/bridge.js');
    for (const edge of ['overlay', 'top']) {
      const [plain, live] = await Promise.all([url(edge, 0), url(edge, 1)]);
      assert.deepEqual(readEmbedMode(new URL(live).search), readEmbedMode(new URL(plain).search));
      assert.deepEqual(readEmbedMode(new URL(live).search).warnings, []);
    }
  } finally { t.stop(); }
});

test('level: "ready" only when the new mountain is drawn, and after the cover has gone', async () => {
  const t = setup(1);
  try {
    const w = async (words) => (await t.host.command(`W ${words}`))[0].slice(2).split('|');
    // Another level: covered at once, and through the load.
    assert.deepEqual(await w('choose 1'), ['opening+cover', 'Opening K2', 'The picture stops while it loads.']);
    await w('asked');
    assert.deepEqual((await w('frames 100 0.007 0')).slice(0, 2), ['', 'Opening K2']);
    await w('up');
    assert.equal((await w('frames 50 0.4 0'))[1], 'Opening K2');      // slow frames: not finished
    assert.equal((await w('up'))[0], '');
    assert.equal((await w('frames 60 0.007 1'))[1], 'Opening K2');    // still compiling
    assert.deepEqual((await w('frames 19 0.007 0')).slice(0, 2), ['', 'Opening K2']);
    assert.deepEqual((await w('frames 1 0.007 0')).slice(0, 2), ['', '']); // the cover goes first ...
    assert.equal((await w('frames 2 0.007 0'))[0], '');
    assert.equal((await w('frames 1 0.007 0'))[0], 'ready');               // ... then the page hears
    assert.equal((await w('frames 500 0.007 0'))[0], '');                  // once
    assert.equal((await w('repeat'))[0], 'ready');                         // a page that connects later
    // A picture that never gets quick is shown after 20 seconds.
    await w('choose 1'); await w('asked'); await w('up');
    assert.equal((await w('frames 39 0.5 0'))[0], '');
    assert.equal((await w('frames 5 0.5 0'))[0], 'ready');
    // The level is already open, as for Lhotse from Everest: no cover, but still an answer.
    assert.deepEqual((await w('choose 0')).slice(0, 2), ['opening', '']);
    assert.equal((await w('frames 8 0.007 0'))[0], 'ready');
    // It never comes, or was never built: covered, because the picture is of another mountain.
    await w('choose 1'); await w('asked');
    assert.deepEqual(await w('frames 301 0.007 0'), ['failed+cover', 'No 3D view of K2', 'Because its 3D level could not be opened. Choose another mountain.']);
    assert.deepEqual(await w('fail'), ['failed+cover', 'No 3D view of K2', 'Because it is not built. Choose another mountain.']);
    // Back on the globe there is nothing to say.
    assert.deepEqual((await w('clear')).slice(0, 2), ['', '']);
    assert.equal((await w('repeat'))[0], '');
  } finally { t.stop(); }
});

test('level: a page is told when it connects, and one that does not know the message ignores it', async () => {
  const t = setup(1);
  try {
    const { bridge, seen, store } = t.page(0, { peakId: 'everest' });
    const ignored = [];
    bridge.on('ignored', (x) => ignored.push(x));
    bridge.start();
    await t.settle();
    assert.ok(t.host.log.connected > 0);
    assert.ok(bridge.peers().find((p) => p.role === 'viewer').capabilities.includes('level'));
    for (const status of ['opening', 'ready', 'failed']) {
      t.wins[0].summit8000Receive(JSON.stringify({ v: 1, type: 'level', seq: 50 + status.length, source: 'unreal', time: 1, payload: { peakId: 'k2', status, reason: 'x' } }));
    }
    assert.deepEqual(ignored.filter((x) => x.reason !== 'unknown-type'), []);
    assert.equal(store.get().peakId, 'everest');
    assert.deepEqual(seen.filter(([k]) => k === 'problem'), []);
  } finally { t.stop(); }
});

test('none chosen: null for the peak or the route reaches the host as null', async () => {
  const t = setup(1);
  try {
    const { store, bridge } = t.page(0, { peakId: 'everest', routeId: 'everest-south-col' });
    bridge.start();
    await t.settle();
    store.set({ routeId: null, peakId: null });
    await t.settle();
    assert.deepEqual([t.host.log.values.routeId, t.host.log.values.peakId], ['null', 'null']);
  } finally { t.stop(); }
});

test('flight: the web tool\'s own example, its controls, and what is refused', async () => {
  const t = setup(1);
  try {
    const { payload } = JSON.parse(readFileSync(new URL('../../../app/embed/flight-example.json', import.meta.url), 'utf8'));
    const f = async (words) => (await t.host.command(`F ${words}`))[0].slice(2);
    const msg = async (extra) => (await f(`msg ${JSON.stringify(extra)}`)).split('|');
    const at = async (time) => (await f(`at ${time}`)).trim().split(' ').map(Number);
    const flat = (p) => [...p.positionKm, p.altM, ...p.targetKm, p.targetAltM];
    const near = (a, b, by) => a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) <= by, `${x} ${b[i]}`));

    assert.deepEqual(await msg(payload), ['playing', '', '0', '1', '57']);
    for (const p of payload.poses) near(await at(p.t), flat(p), 1e-6);          // through every pose
    // Smooth: the speed never jumps from one tenth of a second to the next.
    let last = null, before = null;
    for (let i = 0; i <= 570; i += 1) {
      const q = await at(i / 10);
      if (last) {
        const v = q.slice(0, 3).map((x, k) => (x - last[k]) * (k < 2 ? 1000 : 1) * 10);
        if (before) assert.ok(Math.hypot(...v.map((x, k) => x - before[k])) < 60, `jump at ${i / 10} s`);
        before = v;
      }
      last = q;
    }
    // Four reports a second, and one at the end.
    let r = (await f('run 100 0.01')).split('|');
    assert.deepEqual([r[0], Number(r[2]).toFixed(2), r[3]], ['playing', '1.00', '4']);
    const id = payload.id;
    assert.deepEqual((await msg({ id, action: 'pause' })).slice(0, 2), ['paused', '']);
    assert.equal((await f('run 100 0.01')).split('|')[3], '0');                 // paused: it stays, and says nothing more
    await msg({ id, action: 'play', speed: 2, fromT: 50 });
    r = (await f('run 100 0.01')).split('|');
    assert.equal(Number(r[2]).toFixed(2), '52.00');
    r = (await f('run 400 0.01')).split('|');
    assert.deepEqual([r[0], r[2]], ['ended', '57']);
    assert.deepEqual((await msg({ id, action: 'play' })).slice(0, 3), ['playing', '', '0']);  // again from the start
    assert.deepEqual((await f('stop user')).split('|').slice(0, 2), ['stopped', 'user']);
    assert.deepEqual((await msg({ id, action: 'stop' })).slice(0, 2), ['stopped', 'page']);

    const few = payload.poses.slice(0, 4), bad = async (extra) => (await msg({ ...payload, ...extra }));
    let n = 0;
    for (const [extra, why] of [
      [{ poses: undefined }, /without poses/], [{ poses: few.slice(0, 1) }, /2 to 400/], [{ poses: Array(401).fill(few[0]) }, /2 to 400/],
      [{ poses: [few[1], few[2]] }, /rise from 0/], [{ poses: [few[0], few[2], few[1]] }, /rise from 0/], [{ poses: [few[0], { t: 1 }] }, /could not be read/],
    ]) {
      const got = await bad({ id: `bad-${n += 1}`, ...extra });
      assert.equal(got[0], 'stopped'); assert.match(got[1], why); assert.equal(got[3], '1');
    }
    assert.match((await bad({ id: undefined }))[1], /no id/);

    // Closed: round and round, with an average step back to the start, or none when the ends meet.
    assert.deepEqual((await bad({ id: 'loop', closed: true, poses: few })).slice(0, 5), ['playing', '', '0', '1', '6']);
    near(await at(6), flat(few[0]), 1e-6);
    r = (await f('run 700 0.01')).split('|');
    assert.deepEqual([r[0], Number(r[2]).toFixed(2)], ['playing', '1.00']);
    assert.equal((await bad({ id: 'ring', closed: true, poses: [...few, { ...few[0], t: 6 }] }))[4], '6');
    near(await at(5.999), flat(few[0]), 2);
  } finally { t.stop(); }
});

test('flight: the lift over the ground is always enough and comes on gently', async () => {
  const t = setup(1);
  try {
    const lift = async (need, loop = 0) => (await t.host.command(`F lift ${loop} ${need.join(' ')}`))[0].slice(2).trim().split(' ').map(Number);
    const need = Array(40).fill(0); need[12] = 100; need[13] = 80; need[30] = 40; need[0] = 20;
    for (const loop of [0, 1]) {
      const got = await lift(need, loop);
      need.forEach((x, i) => assert.ok(got[i] >= x - 1e-9));
      assert.ok(Math.max(...got) <= 100 + 1e-9);
      for (let i = 1; i < got.length; i += 1) assert.ok(Math.abs(got[i] - got[i - 1]) < 45, `step at ${i}`);
    }
    assert.ok((await lift(need, 1)).at(-1) > 0 && (await lift(need, 0)).at(-1) === 0);
    assert.deepEqual(await lift(Array(5).fill(0)), [0, 0, 0, 0, 0]);
  } finally { t.stop(); }
});

test('flight: what section 11 says about reloaded pages, the very end, and a flight sent anew', async () => {
  const t = setup(1);
  try {
    const { payload } = JSON.parse(readFileSync(new URL('../../../app/embed/flight-example.json', import.meta.url), 'utf8'));
    const f = async (words) => (await t.host.command(`F ${words}`))[0].slice(2).trim();
    const msg = async (extra) => (await f(`msg ${JSON.stringify(extra)}`)).split('|');
    const few = payload.poses.slice(0, 3);
    await msg({ ...payload, id: 'a' });
    assert.equal((await msg({ ...payload, id: 'a', poses: few }))[4], '57');     // 1: a known id keeps its old path ...
    assert.equal((await msg({ ...payload, id: 'b', poses: few }))[4], '3');      //    ... a new one does not
    await msg({ id: 'b', action: 'pause', fromT: 3 });                           // 2: placed at the very end
    await msg({ id: 'b', action: 'play' });
    assert.equal((await f('run 1 0.01')).split('|')[0], 'ended');
    await msg({ id: 'b', action: 'pause', fromT: 3 });
    await msg({ id: 'b', action: 'play', fromT: 0 });
    assert.equal((await f('run 1 0.01')).split('|')[0], 'playing');
    assert.deepEqual((await msg({ ...payload, id: 'c', fromT: 20 })).slice(0, 3), ['playing', '', '20']); // 3: joins in mid-flight
  } finally { t.stop(); }
});

test('summit: every route sends its summit as sourced, at the summit position and not at the origin of the ground', () => {
  // The host draws the summit where the route message puts it and reads no summit position itself.
  const data = (name) => new URL(`../../../data/${name}`, import.meta.url);
  const list = JSON.parse(readFileSync(data('peaks.json'), 'utf8'));
  const peaks = Array.isArray(list) ? list : list.peaks;
  const files = readdirSync(data('routes/')).filter((f) => f.endsWith('.json'));
  assert.ok(files.length >= 15);
  for (const file of files) {
    const route = JSON.parse(readFileSync(data(`routes/${file}`), 'utf8'));
    const peak = peaks.find((p) => p.id === route.peakId);
    const alt = route.waypoints.find((w) => w.kind === 'summit').altM.typical;
    const sent = routeScene(route, peak, { terrain: { elevationAt: () => alt - 50 } }).waypoints.find((w) => w.kind === 'summit');
    assert.ok(sent, `${file}: no summit is sent`);
    assert.equal(sent.placement, 'sourced', file);
    if (peak.summit) { // data from before the field has only the waypoint
      const at = toLocalKm(peak.summit.lat, peak.summit.lon, peak.lat, peak.lon);
      assert.ok(Math.hypot(at.x - sent.positionKm[0], at.y - sent.positionKm[1]) < 0.002, `${file}: the waypoint is not at the summit`);
    }
  }
});
