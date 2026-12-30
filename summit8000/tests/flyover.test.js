// The flyover's paths (app/flyover-path.js), the links (app/share.js) and the words burned into
// pictures (app/capture.js), on the real terrain tiles and routes.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createTerrain } from '../core/terrain.js';
import { routePlacement } from '../core/routes.js';
import { hazardCoverage } from '../core/coverage.js';
import { projectToFrame } from '../app/camera.js';
import * as F from '../app/flyover-path.js';
import * as S from '../app/share.js';
import * as C from '../app/capture.js';
import { poorLight } from '../app/views/view3d-logic.js';
import { DEFAULT_LAYERS } from '../app/store.js';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(fs.readFileSync(new URL(p, root), 'utf8'));
const peaks = read('data/peaks.json').peaks ?? read('data/peaks.json');
const index = read('terrain/index.json');
const terrains = new Map();
const terrainFor = (id) => {
  if (!terrains.has(id)) {
    const { file } = index.peaks[id];
    const buf = fs.readFileSync(new URL(`terrain/${file.replace(/\.json$/, '.bin')}`, root));
    terrains.set(id, createTerrain(read(`terrain/${file}`), buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)));
  }
  return terrains.get(id);
};
const all = peaks.flatMap((peak) => peak.routes.map((id) => { const route = read(`data/routes/${id}.json`), terrain = terrainFor(peak.id); return { id, peak, route, terrain, placement: routePlacement(route, peak, terrain) }; }));
const of = (id) => all.find((r) => r.id === id);
const MAPPED = ['everest-south-col', 'everest-north-col', 'lhotse-west-face', 'manaslu-ne-face', 'k2-abruzzi', 'broad-peak-west-face', 'annapurna-north-face', 'gasherbrum-i-japanese-couloir', 'gasherbrum-ii-sw-ridge'];
const DEG = Math.PI / 180;
const LIGHT = 'Light drawn for 05:49 PKT, 20 May';
const captionWords = (o) => C.captionWords({ ...o, drawn: { light: LIGHT, ...o.drawn } });
const drawFrame = (c, o) => C.drawFrame(c, { ...o, drawn: { light: LIGHT, ...o.drawn } });

test('only routes with a mapped line can be followed, and each piece is its own flight', () => {
  assert.deepEqual(all.filter((r) => F.followParts(r.placement).length).map((r) => r.id).sort(), [...MAPPED].sort());
  for (const id of MAPPED) assert.equal(F.followParts(of(id).placement).length, of(id).placement.mapped.pieces.length, id);
  assert.equal(F.followParts(of('everest-north-col').placement).length, 2);
  assert.deepEqual(F.followParts(null), []);
});

test('the followed point is on the stored line from its first vertex to its last, and never in a gap', () => {
  for (const id of MAPPED) {
    const { placement } = of(id), m = placement.mapped;
    for (const [k, part] of F.followParts(placement).entries()) {
      const pc = m.pieces[k];
      assert.deepEqual(part.points, m.points.slice(pc.from, pc.to + 1).map((p) => ({ x: p.x, y: p.y })), id);
      assert.deepEqual(F.pointAlong(part, 0), part.points[0]);
      const end = part.points.at(-1);
      for (const s of [part.lengthKm, part.lengthKm + 5]) { const p = F.pointAlong(part, s); assert.ok(Math.hypot(p.x - end.x, p.y - end.y) < 1e-9, `${id}: stops at the last vertex`); }
      for (let i = 0; i <= 200; i++) {
        const p = F.pointAlong(part, part.lengthKm * i / 200);
        let d = Infinity;
        for (let j = 0; j < part.points.length - 1; j++) {
          const a = part.points[j], b = part.points[j + 1], l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2, t = l2 ? Math.min(1, Math.max(0, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2)) : 0;
          d = Math.min(d, Math.hypot(a.x + (b.x - a.x) * t - p.x, a.y + (b.y - a.y) * t - p.y));
        }
        assert.ok(d < 1e-6, `${id}: ${d} km off the line`);
      }
    }
  }
});

test('where the line stops or breaks is said in words, from the data', () => {
  const texts = (id) => F.followParts(of(id).placement).map((p) => p.endText);
  assert.deepEqual(texts('everest-south-col'), ['The mapped line ends at the summit.']);
  assert.match(texts('k2-abruzzi')[0], /^The mapped line ends 80 m \w+ Camp 1\. Nothing is mapped above that\.$/);
  assert.match(texts('lhotse-west-face')[0], /^The mapped line ends 580 m beyond Camp 3\. Nothing is mapped above that\.$/);
  assert.match(texts('annapurna-north-face')[0], /ends 650 m beyond Camp 2/);
  const [first, second] = texts('everest-north-col');
  assert.match(first, /breaks here.*120 m away, and nothing is drawn or flown between them/);
  assert.equal(second, 'The mapped line ends at the summit.');
  for (const id of MAPPED) for (const p of F.followParts(of(id).placement)) {
    const top = of(id).placement.waypoints.at(-1), end = p.points.at(-1);
    assert.equal(p.reachesSummit, Math.hypot(end.x - top.x, end.y - top.y) <= 0.15, id);
    assert.ok(!/undefined|NaN/.test(p.startText + p.endText), id);
  }
});

test('camps are named as passed only near the line, with how their position stands', () => {
  for (const id of MAPPED) for (const part of F.followParts(of(id).placement)) for (const p of part.passes) {
    const w = of(id).placement.waypoints.find((q) => q.id === p.id);
    assert.ok(w.placed && p.offKm <= F.FLY.passKm, `${id} ${p.name}`);
    assert.equal(p.status, F.STATUS_WORDS[w.mark]);
  }
  const k2 = F.followParts(of('k2-abruzzi').placement)[0].passes.map((p) => p.name);
  assert.deepEqual(k2, ['Base Camp', 'Camp 1'], 'camps above the end of the line are not passed');
  assert.match(F.followParts(of('manaslu-ne-face').placement)[0].passes.find((p) => p.name === 'Camp 2').status, /derived/);
  const passes = F.followParts(of('everest-south-col').placement)[0].passes, c2 = passes.find((p) => p.name === 'Camp 2');
  assert.equal(F.passingAt(passes, c2.sKm)?.name, 'Camp 2');
  assert.equal(F.passingAt(passes, c2.sKm + 1), null);
});

// Every path, sampled far finer than it was built: steady, clear of the ground, and looking at its subject.
function checkPath(name, path, terrain, { follow, closer = 1 }) {
  const N = 1200, dt = path.seconds / N;
  let before = null, turnBefore = null;
  for (let i = 0; i <= N; i++) {
    const at = path.at(i / N), { eye, focus } = at, a = F.aim(at);
    const g = terrain.elevationAt(eye.xKm, eye.yKm);
    if (Number.isFinite(g)) assert.ok(eye.altM - g > 120, `${name}: ${Math.round(eye.altM - g)} m over the ground at ${(i / N).toFixed(3)}`);
    if (follow) assert.ok(F.sightClearanceM(terrain, { x: eye.xKm, y: eye.yKm, altM: eye.altM }, { x: focus.xKm, y: focus.yKm, altM: focus.altM + 60 }) > -15, `${name}: ground hides the point followed at ${(i / N).toFixed(3)}`);
    const yaw = Math.atan2(a.target.xKm - eye.xKm, a.target.yKm - eye.yKm) / DEG;
    if (before) {
      const turn = ((yaw - before.yaw + 540) % 360 - 180) / dt;
      assert.ok(Math.abs(turn) < 12, `${name}: turns ${turn.toFixed(1)} degrees a second`);
      if (turnBefore !== null) assert.ok(Math.abs(turn - turnBefore) < 1.2, `${name}: a jolt of ${(turn - turnBefore).toFixed(2)} degrees a second at ${(i / N).toFixed(3)}`);
      turnBefore = turn;
      const step = Math.hypot(eye.xKm - before.eye.xKm, eye.yKm - before.eye.yKm, (eye.altM - before.eye.altM) / 1000);
      assert.ok(step < path.lengthKm / N * 3.6 * Math.max(1, closer) + 0.003, `${name}: the camera leaps ${(step * 1000).toFixed(0)} m`);
    }
    before = { yaw, eye };
  }
}

test('follow: every path is smooth, clear of the ground and keeps the line in sight, near or far', () => {
  for (const id of MAPPED) for (const part of F.followParts(of(id).placement)) for (const closer of [0.7, 1, 1.8]) {
    checkPath(`${id} ${part.index + 1} x${closer}`, F.followPath(part, of(id).terrain, { closer }), of(id).terrain, { follow: true, closer });
  }
});

test('circle: one full turn for every peak, smooth, clear of the ground, ending where it began', () => {
  for (const { id, peak, terrain } of all) for (const closer of [0.7, 1, 1.8]) {
    const path = F.circlePath({ x: 0, y: 0, altM: peak.elevationM }, terrain, { closer, fromDeg: 37 });
    checkPath(`${id} circle x${closer}`, path, terrain, { follow: false });
    const a = path.at(0).eye, b = path.at(1).eye;
    assert.ok(Math.hypot(a.xKm - b.xKm, a.yKm - b.yKm, (a.altM - b.altM) / 1000) < 1e-6, id);
    assert.ok(Math.abs(Math.atan2(a.xKm, a.yKm) / DEG - 37) < 0.01, 'starts on the bearing asked for');
  }
});

test('time along a path starts and ends at rest and never runs backwards', () => {
  for (const s of [15, 30, 57, 120]) {
    assert.equal(F.easeAlong(0, s), 0);
    assert.ok(Math.abs(F.easeAlong(1, s) - 1) < 1e-12);
    let last = 0, most = 0;
    for (let i = 1; i <= 2000; i++) { const u = F.easeAlong(i / 2000, s); assert.ok(u >= last); most = Math.max(most, (u - last) * 2000); last = u; }
    assert.ok(F.easeAlong(0.001, s) < 1e-4 && most < 1.9, `${s} s: fastest ${most}`);
    for (const u of [0.1, 0.5, 0.93]) assert.ok(Math.abs(F.easeAlong(F.timeAlong(u, s), s) - u) < 1e-6);
  }
});

test('the subject is aimed at the clear part of the picture, whatever lies over it', () => {
  const eye = { xKm: 1, yKm: -4, altM: 7000 }, focus = { xKm: 2, yKm: 1, altM: 6000 };
  for (const aspect of [16 / 9, 1, 9 / 16]) for (const insets of [{ left: 0, right: 0, top: 0, bottom: 0.3 }, { left: 0.3, right: 0, top: 0.1, bottom: 0 }]) for (const lift of [0, -0.22]) {
    const pose = F.aim({ eye, focus, lift }, { insets, aspect, fovDeg: 38 });
    const p = projectToFrame(pose, focus, { aspect, fovDeg: 38 });
    assert.ok(Math.abs(p.h - (insets.left - insets.right)) < 1e-6, `h ${p.h}`);
    assert.ok(Math.abs(p.v - (insets.bottom - insets.top + lift * (1 - insets.top - insets.bottom))) < 1e-6, `v ${p.v}`);
  }
});

test('the way to a path from anywhere is over the ground, not through it', () => {
  const { terrain, placement } = of('everest-south-col'), path = F.followPath(F.followParts(placement)[0], terrain);
  const to = F.aim(path.at(0.4)), from = { position: { xKm: 7, yKm: 4, altM: 7600 }, target: { xKm: 0, yKm: 0, altM: 8000 } };
  const way = F.approach(from, to, terrain);
  for (const [k, p] of [[0, from], [1, to]]) for (const q of ['xKm', 'yKm', 'altM']) assert.ok(Math.abs(way(k).position[q] - p.position[q]) < 1e-6);
  for (let i = 4; i <= 36; i++) { const p = way(i / 40).position; assert.ok(p.altM > terrain.elevationAt(p.xKm, p.yKm), `under the ground at ${i / 40}`); }
});

// ---------- links ----------

const DATA = { peaks: peaks.map((p) => ({ id: p.id, routes: p.routes })), viewIds: ['live', 'hazards', 'weather', 'view3d', 'plan', 'history', 'replay', 'references'] };
const VIEW = { mode: 'orbit', position: { xKm: -3.21, yKm: 4.5, altM: 9600 }, target: { xKm: 0.125, yKm: 0, altM: 8000 } };

test('a link comes back as what went into it', () => {
  const layers = { ...DEFAULT_LAYERS, hazards: true, route: false };
  const hash = S.shareHash({ peakId: 'k2', routeId: 'k2-abruzzi', view: VIEW, layers, minutes: 397, weather: 'storm', cloud: { look: 'sea', amount: 0.55, baseM: 6200 } });
  assert.deepEqual(S.readShare(hash, DATA), { viewId: 'view3d', peakId: 'k2', routeId: 'k2-abruzzi', camera: { position: VIEW.position, target: VIEW.target }, stand: null, layers, minutes: 397, weather: 'storm', cloud: { look: 'sea', amount: 0.55, baseM: 6200 } });
  const look = S.readShare(S.shareHash({ peakId: 'k2', routeId: 'k2-abruzzi', view: { mode: 'look', yawDeg: -20, pitchDeg: 4.5, fovDeg: 55 }, standId: 'c1' }), DATA);
  assert.deepEqual(look.stand, { waypointId: 'c1', bearingDeg: 340, pitchDeg: 4.5, fovDeg: 55 });
  assert.deepEqual([look.camera, look.layers, look.minutes, look.weather, look.cloud], [null, null, null, null, null]);
});

test('the short form is one plain name and keeps peak, route and view', () => {
  for (const { id, peak } of all) {
    const h = S.shortHash({ routeId: id });
    assert.match(h, /^#[a-z0-9-]+$/);
    const r = S.readShare(h, DATA);
    assert.deepEqual([r.viewId, r.peakId, r.routeId, r.camera, r.minutes], ['view3d', peak.id, id, null, null]);
  }
  assert.match(S.SHORT_LOSES, /does not keep the camera/);
});

test('ordinary addresses are not links, and still name their view', () => {
  for (const h of ['', '#', '#/live', '#/view3d', '#/peaks', '#/nothing', '#view', '#/view3d/x']) assert.equal(S.readShare(h, DATA), null, h);
  assert.equal(S.viewIdOf('#/view3d', DATA.viewIds), 'view3d');
  assert.equal(S.viewIdOf('#/nothing', DATA.viewIds), null);
  assert.equal(S.viewIdOf('#view', DATA.viewIds), null); // the skip link
});

test('bad values in a link are ignored one by one, and nothing in it survives as text', () => {
  const ok = '#/view3d?p=k2&r=k2-abruzzi';
  const none = (extra, key) => assert.equal(S.readShare(`${ok}&${extra}`, DATA)?.[key], null, extra);
  for (const v of ['1,2,3', '1,2,3,4,5,6,7', 'a,b,c,d,e,f', '999,0,9000,0,0,8000', '0,0,99999,0,0,8000', '0,0,8000,0,0,8000', 'Infinity,0,9000,0,0,8000', '1e3,0,9000,0,0,8000', '%3Cb%3E,0,1,0,0,0']) none(`cam=${v}`, 'camera');
  for (const v of ['c1,400,0,55', 'c1,0,89,55', 'c1,0,0,5', '<b>,0,0,55']) none(`at=${v}`, 'stand');
  for (const v of ['1440', '-5', '12.5', 'noon', '']) none(`t=${v}`, 'minutes');
  for (const v of ['tornado', 'CLEAR', '<script>']) none(`w=${v}`, 'weather');
  for (const v of ['sea,150', 'sea,-1', 'fog,50', 'sea', 'sea,50,99999', 'constructor,50']) none(`c=${v}`, 'cloud');
  for (const v of ['route,evil', '__proto__', '<img>']) none(`l=${v}`, 'layers');
  for (const h of ['#/view3d?r=no-such-route', '#/view3d?p=__proto__', '#/view3d?p=%3Cimg%20onerror%3D1%3E', '#view3d-no-such', `${ok}&t=1${'x'.repeat(600)}`, '#/evil?p=k2']) assert.equal(S.readShare(h, DATA), null, h);
  // A route of another peak gives way to the named peak's own.
  assert.equal(S.readShare('#/view3d?p=k2&r=manaslu-ne-face', DATA).routeId, 'k2-abruzzi');
  const wild = JSON.stringify(S.readShare(`${ok}&cam=<b>&at=x&t=<i>&w="><script>&c=<u>,1&name=Ada&l=route`, DATA));
  assert.ok(!/[<>]|script|Ada/.test(wild), wild);
});

test('nothing but the view goes into a link, even when it is handed everything', () => {
  const secret = { team: [{ name: 'Ada Lovelace' }], log: ['turn back at noon'], tracker: 'https://share.garmin.com/ada', plan: { note: 'solo' }, fixes: [[27.98, 86.92]], names: true };
  const hash = S.shareHash({ peakId: 'k2', routeId: 'k2-abruzzi', view: { ...VIEW, ...secret }, layers: { ...DEFAULT_LAYERS, ...secret, 'Ada Lovelace': true }, minutes: 397, weather: 'Ada Lovelace', cloud: { look: 'sea', amount: 0.5, note: 'solo' }, ...secret });
  assert.equal(hash, '#/view3d?p=k2&r=k2-abruzzi&cam=-3.21,4.5,9600,0.125,0,8000&l=route,tracks,camps&t=397&c=sea,50');
  assert.equal(S.shareHash({ peakId: 'k2', routeId: 'k2-abruzzi', cloud: { look: 'Ada' } }), '#/view3d?p=k2&r=k2-abruzzi');
});

test('whether a file can be saved is told from where the page stands', () => {
  const can = (o) => S.canSave({ top: false, origin: 'https://x.org', ...o });
  assert.equal(can({ top: true }), 'yes');
  assert.equal(can({ frameSandbox: 'allow-scripts allow-same-origin' }), 'no');
  assert.equal(can({ frameSandbox: 'allow-scripts allow-downloads' }), 'yes');
  assert.equal(can({ frameSandbox: null }), 'yes');
  assert.equal(can({ origin: 'null' }), 'no');
  assert.equal(can({}), 'unsure');
  assert.equal(can({ hosts: ['abc.claudeusercontent.com'] }), 'no');
  assert.equal(can({ hosts: ['claude.ai.evil.org'] }), 'unsure');
});

// ---------- the words in a picture ----------

test('a picture says what it is, and credits its data word for word', () => {
  for (const { peak, route, terrain, placement, id } of all) {
    const w = captionWords({ peak, route, terrain, placement });
    assert.deepEqual([w.notes[0], w.notes[1], w.notes.at(-1)], ['Drawn from elevation data, not a photograph', 'Snow drawn from slope, not observed', 'Not for navigation'], id);
    for (const c of terrain.credits) assert.ok(w.credits.includes(c.text), `${id}: ${c.label}`);
    assert.match(w.credits, terrain.sourceKind === 'glo30' ? /Copernicus GLO-30/ : /NASA High Mountain Asia/);
    assert.equal(w.credits.includes('Route line mapped in OpenStreetMap, \u00a9 OpenStreetMap contributors.'), Boolean(placement.mapped), id);
    assert.match(w.credits, /Positions approximate, not surveyed: \d/);
    assert.doesNotThrow(() => C.assertSaid(w, { light: LIGHT, route: true }, placement));
    const bare = captionWords({ peak, route, terrain, placement, withRoute: false });
    assert.ok(!/OpenStreetMap|Positions/.test(bare.credits) && bare.route === null, 'no line, no camps: nothing of theirs to credit');
  }
});

test('all 15 routes: a picture with the route says how far the mapped line goes, and is refused without it', () => {
  const notes = Object.fromEntries(all.map((r) => [r.id, F.routeNotes(r.placement)]));
  const none = ['No mapped route. Camps only.'], start = 'Route line starts 660 m from Everest Base Camp.';
  assert.deepEqual(notes, {
    'everest-south-col': [start],
    'everest-north-col': ['Route line has a gap near Interim Camp: two mapped pieces, 120 m apart, are not joined.'],
    'k2-abruzzi': ['Mapped route ends 80 m beyond Camp 1. Upper route not shown.'],
    'kangchenjunga-sw-face': none,
    'lhotse-west-face': [start, 'Mapped route ends 580 m beyond Camp 3. Upper route not shown.'],
    'makalu-nw-ridge': none, 'cho-oyu-nw-ridge': none, 'dhaulagiri-ne-ridge': none,
    'manaslu-ne-face': [],
    'nanga-parbat-kinshofer': none,
    'annapurna-north-face': ['Mapped route ends 650 m beyond Camp 2. Upper route not shown.'],
    'gasherbrum-i-japanese-couloir': ['Mapped route ends 200 m beyond Camp 1. Upper route not shown.'],
    'broad-peak-west-face': ['Route line starts 210 m from Base Camp.', 'Mapped route ends 420 m beyond Camp 4 / summit camp. Upper route not shown.', 'Sources disagree on which top is the main summit: two points 405 m apart.'],
    'gasherbrum-ii-sw-ridge': ['Mapped route ends 200 m beyond Camp 1. Upper route not shown.'],
    'shishapangma-north': [...none, 'Sources disagree on where the main summit is: three points up to 381 m apart.'],
  });
  for (const { id, peak, route, terrain, placement } of all) {
    // The same, worked out again from the stored line: whether it reaches the summit, in how many pieces.
    const m = placement.mapped, top = placement.waypoints.at(-1), end = m?.points.at(-1), text = notes[id].join(' ');
    assert.equal(/Upper route not shown/.test(text), Boolean(m) && Math.hypot(end.x - top.x, end.y - top.y) > 0.15, id);
    assert.equal(/has a gap/.test(text), (m?.pieces.length ?? 0) > 1, id);
    const draw = (words, drawn = {}) => drawFrame(null, { shot: { draw() { throw new Error('drawn'); } }, cap: { u: 1 }, words, drawn, placement, w: 9, h: 9, scene: {} });
    const words = captionWords({ peak, route, terrain, placement });
    assert.throws(() => draw(words), /^Error: drawn/, id);
    for (const n of notes[id]) assert.throws(() => draw({ ...words, notes: words.notes.filter((t) => t !== n) }), /would not say/, `${id}: ${n}`);
    // A dashed line, if one is ever drawn, is said to be one.
    assert.throws(() => draw(words, { dashed: true }), /would not say .Dashed: approximate, not mapped\./, id);
    assert.throws(() => draw(captionWords({ peak, route, terrain, placement, drawn: { dashed: true } }), { dashed: true }), /^Error: drawn/);
    assert.deepEqual(captionWords({ peak, route, terrain, placement, withRoute: false }).notes, ['Drawn from elevation data, not a photograph', 'Snow drawn from slope, not observed', LIGHT, 'Not for navigation'], 'no route drawn, nothing to say of it');
  }
  assert.throws(() => C.requiredNotes({ light: LIGHT, route: true }, null), /not drawn in a picture without the words/);
});

test('the light a picture is drawn in is always said, and no picture is made without it', () => {
  const r = of('k2-abruzzi'), words = captionWords(r);
  assert.ok(words.notes.includes(LIGHT));
  assert.throws(() => C.captionWords(r), /without saying what light/);
  const draw = (w, drawn) => C.drawFrame(null, { shot: { draw() { throw new Error('drawn'); } }, cap: { u: 1 }, words: w, drawn, placement: r.placement, w: 9, h: 9, scene: {} });
  assert.throws(() => draw(words, {}), /without saying what light/);
  assert.throws(() => draw({ ...words, notes: words.notes.filter((n) => n !== LIGHT) }, { light: LIGHT }), /would not say .Light drawn/);
  assert.throws(() => draw(words, { light: 'Light drawn for 12:00 PKT, 20 May' }), /would not say/, 'words written for another light do not do');
  assert.throws(() => draw(words, { light: LIGHT }), /^Error: drawn/);
});

test('poor light is said from the sun figure alone', () => {
  const say = (elevationDeg, minutes, noonMin = 720) => poorLight({ elevationDeg, minutes, noonMin });
  assert.equal(say(-4, 300), 'Before sunrise at 05:00: the picture will be flat and grey.');
  assert.equal(say(-20, 0), 'Before sunrise at 00:00: the picture will be flat and grey.');
  assert.equal(say(-0.1, 1150), 'After sunset at 19:10: the picture will be flat and grey.');
  assert.equal(say(0.4, 300), 'The sun is only just above the horizon at 05:00: the picture will be dim and flat.');
  assert.equal(say(1.2, 300), 'The sun is only 1\u00b0 above the horizon at 05:00: the picture will be dim and flat.');
  for (const e of [3, 8, 60]) assert.equal(say(e, 340), null);
  assert.equal(poorLight({ elevationDeg: -5 }), 'The sun is below the horizon: the picture will be flat and grey.');
  assert.equal(poorLight({ elevationDeg: undefined, minutes: 300 }), null);
});

test('a gap between two camps is named by them', () => {
  const w = (id, name, x) => ({ id, name, x, y: 0, kind: 'camp', mark: 'sourced', placed: true, altMinM: 1, altMaxM: 1 });
  const camps = [w('a', 'Camp 1', 0), w('b', 'Camp 2', 2), w('c', 'Summit', 4)], points = [0, 1, 1.9, 3.9, 4].map((x) => ({ x, y: 0 }));
  points[2].x = 1.2; points[3].x = 1.9;
  const placement = { waypoints: camps, placed: camps, mapped: { points, pieces: [{ from: 0, to: 1 }, { from: 3, to: 4 }], breaks: new Set([1]) } };
  placement.mapped.points[1].x = 0.3;
  assert.deepEqual(F.routeNotes(placement), ['Route line has a gap: nothing is mapped between Camp 1 and Camp 2.']);
});

test('sample data, a chosen cloud look and hazard areas bring their own words, or no picture is made', () => {
  const { peak, route, terrain, placement } = of('k2-abruzzi');
  const make = (drawn) => captionWords({ peak, route, terrain, placement, drawn });
  assert.ok(make({ sample: true }).notes.includes('SAMPLE DATA'));
  const low = 'Terrain model is low at the summit: 8,032 m, listed 8,163 m';
  assert.ok(make({ warnings: [low] }).notes.includes(low), 'what the view keeps on screen about its own model goes along');
  assert.ok(make({ look: true }).notes.some((n) => /illustrative, not a forecast/.test(n)));
  const hz = make({ hazards: true }).notes, line = hazardCoverage(placement).count;
  assert.match(line, /^Not checked: \d of \d sections\./);
  for (const t of ['Hazard areas from slope shape only. Not an avalanche forecast.', 'Colour: type of ground. Outline: how serious, not how likely.', line]) assert.ok(hz.includes(t), t);
  // drawFrame is the only way to a picture or a video frame: it refuses before it draws.
  let drew = 0;
  const frame = (words, drawn, pl = placement) => drawFrame(null, { shot: { draw() { drew += 1; throw new Error('drawn'); } }, cap: { u: 1 }, words, drawn, placement: pl, w: 10, h: 10, scene: {} });
  for (const drawn of [{ hazards: true }, { sample: true }, { look: true }, { warnings: [low] }]) assert.throws(() => frame(make({}), drawn), /would not say/);
  for (const t of hz.slice(3, 6)) assert.throws(() => frame({ ...make({ hazards: true }), notes: hz.filter((n) => n !== t) }, { hazards: true }), /would not say/);
  assert.throws(() => frame(make({ hazards: true }), { hazards: true }, null), /not drawn in a picture without the words/);
  assert.throws(() => frame({ ...make({}), credits: '' }, {}), /credits/);
  assert.equal(drew, 0);
  assert.throws(() => frame(make({ hazards: true }), { hazards: true }), /drawn/);
  assert.equal(drew, 1);
});

test('a size at which the words could not be read is not offered', () => {
  // A stand-in for the canvas: letters 0.55 of the type size wide.
  const ctx = { font: '', measureText(t) { return { width: t.length * parseFloat(this.font.match(/([\d.]+)px/)[1]) * 0.55 }; } };
  const { peak, route, terrain, placement } = of('k2-abruzzi');
  const plain = captionWords({ peak, route, terrain, placement }), full = captionWords({ peak, route, terrain, placement, drawn: { hazards: true, sample: true, look: true } });
  for (const shape of C.SHAPES) for (const kind of ['picture', 'video']) for (const words of [plain, full]) {
    const sizes = C.sizesFor(ctx, shape, kind, words);
    for (const [w, h] of sizes) {
      const cap = C.layoutCaption(ctx, w, h, words);
      assert.ok(cap.minPx >= C.MIN_TEXT_PX && cap.share <= C.MAX_BAND_SHARE);
      assert.ok(Math.abs(w / h - shape.aspect) < 0.01);
      for (const it of cap.items) { ctx.font = it.font; assert.ok(it.x >= 0 && it.x + ctx.measureText(it.text).width <= w && it.y <= h && it.y > cap.top, `${shape.id} ${w}: "${it.text}" is inside the band`); }
    }
    assert.ok(sizes.length > 0 || words === full, `${shape.id} ${kind}`);
    assert.equal(C.sizesFor(ctx, { ...shape, [kind]: shape[kind].map((v) => v / 4) }, kind, plain).filter(([w, h]) => Math.min(w, h) < 660).length, 0, 'small sizes are not offered');
  }
});

test('the picture shows all of what was in view, above the band, in every shape', () => {
  const win = { left: -0.2, right: 0.3, bottom: -0.15, top: 0.25 };
  for (const s of C.SHAPES) {
    const band = 0.25, w = C.windowFor(win, s.aspect, band);
    assert.ok(Math.abs((w.right - w.left) / (w.top - w.bottom) - s.aspect) < 1e-9);
    assert.ok(w.left <= win.left + 1e-9 && w.right >= win.right - 1e-9 && w.top >= win.top - 1e-9 && w.bottom + band * (w.top - w.bottom) <= win.bottom + 1e-9, s.id);
  }
});

test('video formats: the most widely played first, named in words, none where the browser cannot record', () => {
  assert.deepEqual(C.recordTypes({}), []);
  const canvas = function () {}; canvas.prototype.captureStream = () => {};
  const win = { MediaRecorder: Object.assign(function () {}, { isTypeSupported: (t) => /webm/.test(t) }), HTMLCanvasElement: canvas };
  assert.equal(C.formatName(C.recordTypes(win)[0]), 'WebM (VP9)');
  assert.equal(C.formatName('video/mp4;codecs=avc1.640028'), 'MP4 (H.264)');
  assert.equal(C.extensionOf('video/mp4'), 'mp4');
});
