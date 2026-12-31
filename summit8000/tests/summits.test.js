// The summit positions: that a note claims no agreement the figures do not have, that the frame's
// zero point has not moved, and that "of the summit" is measured from the summit.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildSummits, AGREE_M, TERRAIN_AGAINST_M } from '../tools/build_summits.mjs';
import { toLocalKm, summitKm, routePlacement, validateDataset, validatePeaks, waypointStatusLine, waypointStatusText } from '../core/routes.js';
import { fromSummitText } from '../app/views/view3d-logic.js';
import { summitHeightNote } from '../app/ui.js';
import { routeNotes } from '../app/flyover-path.js';
import { captionWords } from '../app/capture.js';
import { routeScene } from '../app/embed.js';
import { sanitizePayload } from '../app/bridge.js';
import { groundKm, routeGpx } from '../app/gpx.js';
import { loadIndexedTerrain } from './helpers/terrain-files.js';

const text = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n'), read = (p) => JSON.parse(text(p));
const peaks = read('data/peaks.json'), sources = read('data/summit-sources.json');
const routes = peaks.flatMap((p) => p.routes.map((id) => ({ p, r: read(`data/routes/${id}.json`) })));
// Written out here, not read from the tool: metres between two places, by another formula than the tool's.
const apart = (a, b) => groundKm(a.lat, a.lon, b.lat, b.lon) * 1000;
const metres = (t) => Number(t.replace(/,/g, ''));

test('the summit data is what tools/build_summits.mjs writes from the sources', () => {
  for (const [f, t] of Object.entries(buildSummits())) assert.ok(text(f) === t, `${f} is out of date: run node tools/build_summits.mjs`);
});

test('no note claims an agreement the stored figures do not have', () => {
  const LIST = 'Wikipedia\u2019s list of highest mountains', ART = 'Wikipedia\u2019s article';
  // Every figure by the words a note may use for it. The longest words come first, so "Wikipedia's article and its list" is not read as the article.
  const named = (s) => [
    s.list && s.wikipedia && [`${ART} and its list of highest mountains`, s.list], ...(s.also ?? []).map((q) => [q.words, q]),
    [LIST, s.list], [ART, s.wikipedia], ['OpenStreetMap', s.osm],
  ].filter((q) => q && q[1]);
  const check = (id, note, s, marker) => {
    const near = (said, real, what) => assert.ok(Math.abs(metres(said) - real) <= 3, `${id}: ${what} is said to be ${said} m and is ${real.toFixed(0)} m`);
    for (const c of note.split(/(?<=[a-z\d\u2033][.\u201d]\.?) (?=[A-Z])/)) {
      if (!/\bagrees?\b|within [\d,]+ m of each other|\bconfirm|the same (point|place|figure)/i.test(c)) continue;
      const m = /^OpenStreetMap and (Wikipedia\u2019s (?:list of highest mountains|article)) agree within ([\d,]+) m/.exec(c);
      assert.ok(m, `${id}: claims agreement in words that cannot be checked: ${c}`);
      const other = m[1] === LIST ? s.list : s.wikipedia;
      assert.ok(other, `${id}: ${m[1]} gives no figure`);
      assert.ok(apart(s.osm, other) <= AGREE_M, `${id}: claims agreement, but ${m[1]} is ${apart(s.osm, other).toFixed(0)} m away`);
      near(m[2], apart(s.osm, other), m[1]);
    }
    // Every figure more than 60 m from the marker is in the note, at its true distance.
    let rest = note;
    for (const [words, q] of named(s)) {
      const at = apart(marker, q), found = new RegExp(`(?:^|[^a-z])${words}(?:, puts the summit| differs: its figure is)? ([\\d,]+) m away`, 'i').exec(rest);
      if (found) { near(found[1], at, words); rest = rest.replace(found[0], ' '); }
    }
  };
  for (const p of peaks) {
    const s = sources[p.id], top = [p.summit.lat, p.summit.lon], isOsm = p.summit.kind === 'osm-node';
    const t = loadIndexedTerrain(p.id), q = summitKm(p), high = t.highestNear(0.3, q.x, q.y).offsetM;
    assert.equal(p.coordsVerified, isOsm && Boolean(s.list) && apart(s.osm, s.list) <= AGREE_M && high <= TERRAIN_AGAINST_M, `${p.id}: marked ${p.coordsVerified}`);
    const far = [s.osm, s.wikipedia, s.list, ...(s.also ?? [])].filter((x) => x && apart(p.summit, x) > AGREE_M);
    for (const [where, note] of [['basis', p.coordsBasis], ['note', p.summit.note]]) {
      check(`${p.id} ${where}`, note, s, p.summit);
      if (!p.coordsVerified) assert.match(note, /not marked verified/, `${p.id} ${where}`);
      else assert.doesNotMatch(note, /not marked verified/, `${p.id} ${where}`);
    }
    // A figure that differs is not passed over: its distance is in the note.
    for (const x of far) if (!p.summit.dispute) assert.ok([...p.summit.note.matchAll(/([\d,]+) m away/g)].some((m) => Math.abs(metres(m[1]) - apart(p.summit, x)) <= 3), `${p.id}: nothing is said of the figure ${x.quote ?? x.osmId}`);
    for (const { r } of routes.filter((x) => x.p === p)) {
      assert.equal(r.waypoints.at(-1).positionCaveat, p.summit.note, r.id);
      assert.ok(r.flags.includes(`summit-marker: ${p.coordsBasis}`), r.id);
      for (const f of r.flags.filter((x) => /^summit-coords/.test(x))) assert.match(f, /\[superseded/, `${r.id}: an older note on the summit still stands`);
    }
    // The figures are quoted as the pages write them, and the sites that are not used are not named.
    for (const x of [s.wikipedia, s.list, ...(s.also ?? [])].filter(Boolean)) assert.ok(p.coordsBasis.includes(x.quote), `${p.id}: ${x.quote}`);
    assert.doesNotMatch(JSON.stringify([p.coordsBasis, p.summit, s]), /8000ers|himalayandatabase/i, p.id);
    assert.ok(top.every(Number.isFinite));
  }
  // The check itself: the note Broad Peak had until 30 December 2026, and wrong distances, are refused.
  const bp = peaks.find((p) => p.id === 'broad-peak'), s = sources['broad-peak'];
  assert.throws(() => check('old', 'read at source; Wikipedia agrees within one arc-second', s, bp.summit), /claims agreement/);
  assert.throws(() => check('old', `OpenStreetMap and ${LIST} agree within 27 m.`, s, bp.summit), /claims agreement, but/);
  assert.throws(() => check('old', `Another source, ${ART}, puts the summit 100 m away, so this position is not marked verified.`, s, bp.summit), /said to be 100 m/);
  assert.throws(() => check('old', 'OpenStreetMap and Wikipedia\u2019s article agree within 90 m.', s, bp.summit), /said to be 90 m/);
});

test('Broad Peak: the marker keeps its point, and everywhere it is shown the reader is told that the sources disagree', () => {
  const SAID = 'Sources disagree on which top is the main summit: two points 405 m apart.';
  const { p, r } = routes.find((x) => x.p.id === 'broad-peak'), t = loadIndexedTerrain('broad-peak'), pl = routePlacement(r, p, t), w = pl.waypoints.at(-1);
  assert.deepEqual([w.lat, w.lon, w.positionVerified, p.coordsVerified, p.summit.dispute], [35.8108, 76.5683, false, false, SAID]);
  assert.ok(Math.abs(apart(p.summit, sources['broad-peak'].osm) - 405) < 2);
  assert.match(p.summit.note, /\u201c35\u00b048\u203238\u2033N 76\u00b034\u203206\u2033E\u201d.*565159951.*\u201c35\u00b048\u203249\u2033N 76\u00b033\u203255\u2033E\u201d, 405 m to the north-west\. Our terrain does not settle it/);
  const bare = SAID.slice(0, -1), once = (text, where) => assert.equal(text.split(bare).length, 2, where);
  once(waypointStatusLine(w), 'waypoint list, Hazards list');
  once(waypointStatusText(w), 'a pick in Hazards');
  once(summitHeightNote(p, t), '3D view and terrain notes');
  assert.ok(routeNotes(pl).includes(SAID), 'every picture and video with the route has to say it');
  assert.ok(routeGpx({ peak: p, route: r, placement: pl }).includes(SAID), 'GPX');
  assert.equal(w.disputeShort, 'one of two points, 405 m apart', 'the label on the picture');
  // Nothing reads as if the line went to the col, whose position nobody could source.
  assert.doesNotMatch([...routeNotes(pl), pl.mapped.stops].join(' '), /\bCol\b/);
  assert.match(pl.mapped.stops, /stops 420 m from Camp 4/);
  // Shishapangma: one summit put in different places, not two tops. No other peak carries such a sentence.
  const WHERE = 'Sources disagree on where the main summit is: three points up to 381 m apart.', q = sources.shishapangma;
  assert.ok(Math.abs(Math.max(apart(q.osm, q.wikipedia), apart(q.osm, q.list), apart(q.wikipedia, q.list)) - 381) < 2);
  for (const x of routes) assert.equal(routePlacement(x.r, x.p, null).dispute, x.p === p ? SAID : x.p.id === 'shishapangma' ? WHERE : null, x.r.id);
  const sh = routes.find((x) => x.p.id === 'shishapangma'), spl = routePlacement(sh.r, sh.p, null);
  assert.ok(routeNotes(spl).includes(WHERE) && waypointStatusLine(spl.waypoints.at(-1)).includes(WHERE.slice(0, -1)) && summitHeightNote(sh.p, loadIndexedTerrain('shishapangma')).includes(WHERE));
  assert.equal(spl.waypoints.at(-1).disputeShort, 'one of three points, up to 381 m apart');
});

test('a marker is one of its sources, or the point it had; never a new point of our own', () => {
  for (const p of peaks) {
    const s = sources[p.id], at = [s.osm, s.wikipedia, s.list, s.kept].filter(Boolean).find((q) => q.kind === s.marker);
    assert.deepEqual([p.summit.lat, p.summit.lon, p.summit.kind], [at.lat, at.lon, s.marker], p.id);
  }
  assert.deepEqual(Object.fromEntries(Object.entries(sources).filter(([, s]) => s.marker !== 'osm-node').map(([id, s]) => [id, s.marker])), { makalu: 'wikipedia-infobox', 'cho-oyu': 'wikipedia-infobox', 'broad-peak': 'earlier-point', shishapangma: 'wikipedia-infobox' });
});

test('moving a marker is one line of summit-sources.json, and the notes follow', () => {
  const trial = structuredClone(sources);
  trial.dhaulagiri.marker = 'wikipedia-infobox';
  const out = buildSummits(trial), d = JSON.parse(out['data/peaks.json']).find((p) => p.id === 'dhaulagiri'), top = JSON.parse(out['data/routes/dhaulagiri-ne-ridge.json']).waypoints.at(-1);
  assert.deepEqual([top.lat, top.lon, top.positionSource.kind, top.positionCrossCheck.osmId, top.positionVerified], [28.69611, 83.49528, 'wikipedia-infobox', 'node/530579647', false]);
  assert.match(d.summit.note, /^Other sources put the summit elsewhere: OpenStreetMap 589 m away, Wikipedia\u2019s list of highest mountains 226 m away\. So this position is not marked verified\./);
  assert.deepEqual([d.lat, d.lon], [28.6983, 83.4875], 'the tile stays where it is');
});

test('the zero point of the local frame has not moved: it is still the centre of every terrain tile', () => {
  const origin = {
    everest: [27.98833, 86.92528], k2: [35.8825, 76.5133], kangchenjunga: [27.7025, 88.14667], lhotse: [27.9617, 86.9333], makalu: [27.88972, 87.08889],
    'cho-oyu': [28.0942, 86.6608], dhaulagiri: [28.6983, 83.4875], manaslu: [28.5497, 84.5597], 'nanga-parbat': [35.2372, 74.5892], 'annapurna-i': [28.5961, 83.8203],
    'gasherbrum-i': [35.7242, 76.6967], 'broad-peak': [35.8108, 76.5683], 'gasherbrum-ii': [35.7583, 76.6533], shishapangma: [28.3525, 85.7797],
  };
  assert.deepEqual(Object.fromEntries(peaks.map((p) => [p.id, [p.lat, p.lon]])), origin);
  const index = read('terrain/index.json').peaks;
  for (const p of peaks) for (const f of [index[p.id].file, index[p.id].fallback?.file].filter(Boolean)) { const m = read(`terrain/${f}`); assert.deepEqual([m.lat0, m.lon0], [p.lat, p.lon], f); }
});

test('a point picked on the summit marker reads zero from the summit, on every peak', () => {
  for (const { p, r } of routes) {
    const w = routePlacement(r, p, null).waypoints.at(-1);
    assert.equal(fromSummitText(w.x, w.y, summitKm(p)), '0.00 km E, 0.00 km N of the summit', r.id);
  }
  const s = summitKm(peaks.find((p) => p.id === 'dhaulagiri'));
  assert.equal(fromSummitText(0, 0, s), '0.19 km W, 0.08 km N of the summit', 'the tile\u2019s centre is not the summit');
  assert.deepEqual(summitKm({ lat: 1, lon: 1 }), { x: 0, y: 0 });
  // No view measures "of the summit" from the frame's zero point.
  for (const f of ['app/main.js', 'app/views/view3d.js', 'app/views/hazards.js']) assert.doesNotMatch(text(f), /offsetText\([^)]*\)\} of the summit|north of the summit position/, f);
});

test('the reader is told of a difference in both places the summit is described', () => {
  for (const { p, r } of routes) {
    const t = loadIndexedTerrain(p.id), w = routePlacement(r, p, t).waypoints.at(-1);
    assert.ok(w.basisText.endsWith(p.summit.note), r.id);
    assert.ok(summitHeightNote(p, t).endsWith(p.summit.note), p.id);
  }
  const note = (id) => peaks.find((p) => p.id === id).summit.note;
  assert.match(note('dhaulagiri'), /article 589 m away, .*list of highest mountains 364 m away/);
  assert.match(note('shishapangma'), /list of highest mountains 164 m away.*in our own terrain the top is a smooth surface made by hand across a gap, not measured.*8,012 m, a single 8 m reading at the edge of a gap in the data, 15 m under the published 8,027 m\. Nothing measured supports more\. At the marker it reads 7,970 m, at the list\u2019s point 7,964 m/);
  assert.match(note('annapurna-i'), /about 200 m low/);
});

test('the data check refuses a summit waypoint that is not at the peak\u2019s summit', () => {
  const all = routes.map((x) => structuredClone(x.r));
  assert.deepEqual(validateDataset(peaks, all), []);
  all.find((r) => r.id === 'broad-peak-west-face').waypoints.at(-1).lat += 0.001;
  assert.ok(validateDataset(peaks, all).some((e) => /not at the summit position of peak "broad-peak"/.test(e)));
  assert.ok(validatePeaks([{ ...peaks[0], summit: { lat: 1 } }]).length >= 2);
  const { x, y } = toLocalKm(peaks[0].summit.lat, peaks[0].summit.lon, peaks[0].lat, peaks[0].lon);
  assert.deepEqual(summitKm(peaks[0]), { x, y });
});

test('no disputed summit is called the true one, in the data, a message, a label, a picture or a file; the host gets the dispute in the name', () => {
  // The History pages quote sources on parties that reached the true summit or stopped short of it. Those are the
  // sources' words about the mountain, not about where a marker stands, and are left as they are.
  const names = {};
  for (const { p, r } of routes.filter((x) => x.p.summit.dispute)) {
    const pl = routePlacement(r, p, loadIndexedTerrain(p.id)), w = pl.waypoints.at(-1), out = sanitizePayload('route', routeScene(r, p, { placement: pl }));
    assert.equal(out.ok, true);
    names[p.id] = out.payload.waypoints.at(-1).name;
    const pictures = captionWords({ peak: p, route: r, terrain: loadIndexedTerrain(p.id), placement: pl, drawn: { light: 'L' } });
    for (const [where, t] of Object.entries({ data: JSON.stringify([p, r]), message: JSON.stringify(out.payload), list: waypointStatusLine(w), picture: JSON.stringify(pictures), gpx: routeGpx({ peak: p, route: r, placement: pl, withUnsourced: true }), sources: JSON.stringify(sources[p.id]) })) assert.doesNotMatch(t, /true[- ]summit/i, `${p.id}: ${where}`);
  }
  assert.deepEqual(names, { 'broad-peak': 'Main Summit (one of two points, 405 m apart)', shishapangma: 'Main Summit (one of three points, up to 381 m apart)' });
  const other = routes.find((x) => x.p.id === 'manaslu');
  assert.equal(routeScene(other.r, other.p, { terrain: loadIndexedTerrain('manaslu') }).waypoints.at(-1).name, other.r.waypoints.at(-1).name, 'any other summit keeps its name');
});
