// GPX both ways (app/gpx.js), and the label a picture with an imported track carries.
import test from 'node:test';
import assert from 'node:assert/strict';
import { routePlacement } from '../core/routes.js';
import { peaks, readJson, loadIndexedTerrain } from './helpers/terrain-files.js';
import { routeNotes } from '../app/flyover-path.js';
import * as C from '../app/capture.js';
import * as G from '../app/gpx.js';
import { shareHash } from '../app/share.js';

const terrains = new Map(peaks.map((p) => [p.id, loadIndexedTerrain(p.id)]));
const all = peaks.flatMap((peak) => peak.routes.map((id) => { const route = readJson(`data/routes/${id}.json`), terrain = terrains.get(peak.id); return { id, peak, route, terrain, placement: routePlacement(route, peak, terrain) }; }));
const of = (id) => all.find((r) => r.id === id);
const LIGHT = 'Light drawn for 05:49 PKT, 20 May';
const captionWords = (o) => C.captionWords({ ...o, drawn: { light: LIGHT, ...o.drawn } });
const drawFrame = (c, o) => C.drawFrame(c, { ...o, drawn: { light: LIGHT, ...o.drawn } });
const doc = (inner, head = '') => `<?xml version="1.0"?>${head}<gpx version="1.1">${inner}</gpx>`;
const trk = (pts, name = 'Walk') => `<trk><name>${name}</name><trkseg>${pts.map(([a, b]) => `<trkpt lat="${a}" lon="${b}"/>`).join('')}</trkseg></trk>`;
test('an imported track is in a picture only with its label', () => {
  const r = of('manaslu-ne-face'), draw = (drawn) => drawFrame(null, { shot: { draw() { throw new Error('drawn'); } }, cap: { u: 1 }, words: captionWords({ ...r, drawn }), drawn: { imported: true }, placement: r.placement, w: 9, h: 9, scene: {} });
  assert.throws(() => draw({}), /would not say .Imported track: not checked/);
  assert.throws(() => draw({ imported: true }), /^Error: drawn/);
});

test('export: every unbroken piece is its own segment, in the coordinates of the route file', () => {
  for (const { id, peak, route, placement } of all) {
    const file = G.routeGpx({ peak, route, placement });
    const segs = file.split('<trkseg>').slice(1).map((s) => [...s.matchAll(/<trkpt lat="([^"]+)" lon="([^"]+)"\/>/g)].map((m) => [Number(m[1]), Number(m[2])]));
    assert.equal(segs.length, placement.mapped?.pieces.length ?? 0, id);
    if (!segs.length) { assert.ok(!file.includes('<trk>') && file.includes('No mapped line for this route')); continue; }
    const stored = route.routeLine.points, flat = segs.flat();
    assert.equal(flat.length, stored.length, `${id}: no vertex added or lost`);
    assert.deepEqual(placement.mapped.reversed ? flat.reverse() : flat, stored.map(([a, b]) => [a, b]));
    assert.equal(G.parseGpx(file).segments.length, segs.length, 'our own reader takes it');
  }
  assert.equal(G.mappedSegments(of('everest-north-col').route, of('everest-north-col').placement).length, 2);
});

test('export: each waypoint says where it comes from; those with no source are left out unless asked for, and named', () => {
  for (const { id, peak, route, placement } of all) {
    const plain = G.routeGpx({ peak, route, placement }), full = G.routeGpx({ peak, route, placement, withUnsourced: true });
    const { noSource, notPlaced } = G.exportWaypoints(placement);
    const count = (f) => (f.match(/<wpt /g) ?? []).length, meta = (f) => f.match(/<metadata>.*<\/metadata>/s)[0];
    assert.equal(count(plain), placement.placed.length - noSource.length, id);
    assert.equal(count(full), placement.placed.length, id);
    assert.equal((full.match(/\(no source\)<\/name>/g) ?? []).length, noSource.length, id);
    assert.ok(!plain.includes('(no source)'));
    for (const d of full.matchAll(/<wpt .*?<desc>(.*?)<\/desc>/g)) assert.match(d[1], /sourced|derived|no source/);
    for (const w of [...noSource, ...notPlaced]) assert.ok(meta(plain).includes(w.name.replace(/\s*\(.*\)\s*$/, '').replace(/&/g, '&amp;')), `${id}: ${w.name} is listed as left out`);
    for (const n of routeNotes(placement)) assert.ok(meta(plain).includes(n), `${id}: ${n}`);
    assert.match(meta(plain), /NOT FOR NAVIGATION.*approximate/);
    if (placement.mapped) assert.match(meta(plain), /© OpenStreetMap contributors.*Open Database Licence \(ODbL\).*<copyright author="OpenStreetMap contributors"><license>https:\/\/opendatacommons\.org/);
    assert.ok(!/undefined|NaN|null/.test(full), id);
    // Well formed: every tag closed in order.
    const stack = [];
    for (const [, close, name, alone] of full.replace(/<\?.*?\?>|<!--.*?-->/gs, '').matchAll(/<(\/?)([\w:]+)[^>]*?(\/?)>/g)) { if (close) assert.equal(stack.pop(), name); else if (!alone) stack.push(name); }
    assert.equal(stack.length, 0);
  }
});

test('import: tracks and routes are read; times, heights and waypoints are not taken', () => {
  const t = G.parseGpx(`\uFEFF${doc(`<metadata><name>Not this</name></metadata><wpt lat="1" lon="2"><name>Nor this</name></wpt>${trk([[28.55, 84.56], [28.551, 84.561]], 'My &amp; walk')}<rte><rtept lat='28.5' lon='84.5'></rtept><rtept lon="84.51" lat="28.51"><ele>5000</ele><time>2020-01-01T00:00:00Z</time></rtept></rte>`)}`);
  assert.equal(t.name, 'My & walk');
  assert.deepEqual(t.segments, [[[28.55, 84.56], [28.551, 84.561]], [[28.5, 84.5], [28.51, 84.51]]]);
  assert.deepEqual([t.points, t.waypoints, t.bad], [4, 1, 0]);
  assert.ok(!JSON.stringify(t).includes('2020'));
  assert.equal(G.parseGpx('<x:gpx xmlns:x="a"><x:trk><x:trkpt lat="1" lon="1"/><x:trkpt lat="1" lon="2"/></x:trk></x:gpx>').segments.length, 1);
});

test('import: a hostile file is refused or made harmless', () => {
  const bomb = `<!DOCTYPE lolz [<!ENTITY a "lol"><!ENTITY b "&a;&a;&a;&a;">]>`;
  assert.throws(() => G.parseGpx(doc(trk([[1, 1], [1, 2]], '&b;'), bomb)), /document type/);
  assert.throws(() => G.parseGpx(doc(trk([[1, 1], [1, 2]]), '<!DOCTYPE gpx [<!ENTITY x SYSTEM "file:///etc/passwd">]>')), /document type/);
  assert.throws(() => G.parseGpx(doc('<!ENTITY x "y">')), /document type/);
  assert.equal(G.parseGpx(doc(trk([[1, 1], [1, 2]], '&xxe;'))).name, '&xxe;', 'an entity it does not know stays as it is written');
  assert.equal(G.parseGpx(doc(trk([[1, 1], [1, 2]], '<![CDATA[<img src=x onerror=alert(1)>]]>Hi'))).name, 'Hi');
  const odd = G.parseGpx(doc(trk([[1, 1], [1, 2]], '&lt;script&gt;\u202Eevil\u0007 &#0;&#xD800;&#x202E;x'))).name;
  assert.ok(!/[\p{C}]/u.test(odd), JSON.stringify(odd));
  assert.ok([...G.parseGpx(doc(trk([[1, 1], [1, 2]], 'n'.repeat(100000)))).name].length <= G.GPX_LIMITS.name);
  for (const bad of ['', 'hello', '<html></html>', '<kml><gpx/></kml>', '\0\0\0', '{"a":1}']) assert.throws(() => G.parseGpx(bad), /not a GPX file/, bad);
  for (const cut of ['<gpx', '<gpx><trk><trkpt lat="1', '<gpx><!-- ', `<gpx a="${'x'.repeat(9000)}">`]) assert.throws(() => G.parseGpx(cut), /cut short or damaged/);
  assert.throws(() => G.parseGpx(doc('')), /no track/);
  assert.throws(() => G.parseGpx(doc('<wpt lat="1" lon="1"/>')), /waypoints but no track/);
});

test('import: size and point limits, and no input that takes long', () => {
  assert.throws(() => G.parseGpx(' '.repeat(G.GPX_LIMITS.bytes + 1)), /larger than 10 MB/);
  const pt = '<trkpt lat="1" lon="1"/>';
  assert.throws(() => G.parseGpx(doc(`<trk>${pt.repeat(G.GPX_LIMITS.points + 1)}</trk>`)), /more than 200,000 points/);
  for (const evil of ['<gpx>'.repeat(1e6), `<gpx>${'<!---->'.repeat(1e6)}`, `<gpx>${'<name>'.repeat(1e6)}`, `<gpx><trk><name>${'<'.repeat(3000)}`, `<gpx>${"<a b='".repeat(1e6)}`, `<gpx><trk>${'<name>&'.repeat(1e6)}`]) {
    const t0 = performance.now();
    try { G.parseGpx(evil); } catch { /* refused is fine */ }
    assert.ok(performance.now() - t0 < 4000, evil.slice(0, 20));
  }
});

test('import: bad coordinates cut the line and are counted', () => {
  const bad = [['91', '1'], ['x', '1'], ['', '1'], ['1e2', '1'], ['NaN', '1'], ['Infinity', '1'], ['1', '181'], ['0x10', '1']].map(([a, b]) => `<trkpt lat="${a}" lon="${b}"/>`).join('');
  const t = G.parseGpx(doc(`<trk><trkseg><trkpt lat="1" lon="1"/><trkpt lat="1" lon="1.1"/>${bad}<trkpt/><trkpt lat="2" lon="1"/><trkpt lat="2" lon="1.1"/></trkseg></trk>`));
  assert.deepEqual([t.segments.length, t.bad], [2, 9], 'not carried across the bad points');
  assert.throws(() => G.parseGpx(doc(`<trk>${bad}</trk>`)), /None of the 8 points/);
});

test('import: a track that is somewhere else is said to be, with the peak it is at; one partly off the terrain is cut', () => {
  const { peak, terrain } = of('manaslu-ne-face'), at = (list) => G.placeTrack(G.parseGpx(doc(trk(list))), { peak, terrain, peaks });
  const alps = at([[45.83, 6.86], [45.84, 6.87]]);
  assert.ok(!alps.shown && !alps.segments.length);
  assert.match(alps.said.join(' '), /^This track is not at Manaslu: its nearest point is [67],\d{3} km from the summit, so it is not drawn\.$/);
  assert.match(at([[27.98, 86.92], [27.99, 86.93]]).said.join(' '), /not at Manaslu.*It comes within .* of (Everest|Lhotse)\. Open that peak/);
  // The first point is the centre of the terrain tile, which is not the summit: 32 m from it.
  const near = at([[peak.lat, peak.lon], [peak.lat + 0.01, peak.lon], [peak.lat + 1, peak.lon], [peak.lat + 0.02, peak.lon], [peak.lat + 0.03, peak.lon]]);
  assert.ok(near.shown && near.segments.length === 2, 'not drawn across the stretch outside');
  assert.match(near.said.join(' '), /nearest point is 30 m from the summit\. 20 % of it lies outside/);
  const long = at(Array.from({ length: 50000 }, (_, i) => [peak.lat + Math.sin(i / 900) * 0.02, peak.lon + i / 1e6]));
  assert.ok(long.segments.flat().length <= G.GPX_LIMITS.drawn + 2);
  assert.match(long.said.join(' '), /one point in 13 of 50,000/);
});

test('import: kept in this browser until removed, checked again when read back, and never in a link', () => {
  const store = new Map(), box = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  const { peak, terrain } = of('k2-abruzzi'), p = G.placeTrack(G.parseGpx(doc(trk([[peak.lat, peak.lon], [peak.lat, peak.lon + 0.01]], 'Ada'))), { peak, terrain });
  assert.equal(G.keepTrack(box, 'k2', { name: 'Ada', ...p }), true);
  assert.deepEqual(G.keptTrack(box, 'k2').segments, p.kept);
  assert.equal(G.keptTrack(box, 'everest'), null, 'it belongs to the peak it was opened on');
  for (const evil of ['{', '{"v":1,"kept":"x"}', '{"v":1,"kept":[[[1,2],["<b>",4]]]}', '{"v":1,"kept":[[[999,2],[3,4]]]}', `{"v":1,"kept":[${'[[1,2],[1,2]],'.repeat(1e5)}[]]}`]) { store.set('summit8000.importedTrack.k2', evil); assert.equal(G.keptTrack(box, 'k2'), null, evil.slice(0, 40)); }
  G.dropTrack(box, 'k2');
  assert.equal(store.size, 0);
  assert.equal(G.keepTrack({ setItem() { throw new Error('no'); } }, 'k2', { name: '', ...p }), false);
  assert.ok(!/Ada|track|35\.8/i.test(shareHash({ peakId: 'k2', routeId: 'k2-abruzzi', importedTrack: p, name: 'Ada' })));
});
