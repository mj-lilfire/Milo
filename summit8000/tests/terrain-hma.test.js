// The finer terrain files (terrain/hma/<id>.*, NASA High Mountain Asia 8 m resampled to 15.6 m,
// gaps filled from Copernicus GLO-30, generator 2.0 with a per-node fill mask) beside the 30 m
// files: what each file says of itself, the mask rule and the older block rule it replaces, the
// allowance floor, the loader's path rule and fallbacks, cost bounds, slope taken over a
// comparable baseline, and 30 m results unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  createTerrain, coarsenTerrain, meshStepFor, normalTextureSize, NORMAL_TEX_MAX, gapShareAlong, fillAlong, gapNote, lineFillNote, seamNote,
  terrainWording, flagsFor, profileAlong, lineOfSight, toMeshData, GAP_SHARE_NOTABLE, FLAGS, FILL_CODES, JOIN_STEP_SPACINGS,
  isFilledShare, losAllowance, meshSpacingNote, SEAM_NOTE,
} from '../core/terrain.js';
import * as hazard from '../core/hazard.js';
import { routePolylineKm, summitKm, validatePeaks } from '../core/routes.js';
import { routeHazardCells, classesOf } from '../app/views/hazards-logic.js';
import { hazardScene } from '../app/embed.js';
import { sanitizePayload, LIMITS as BRIDGE_LIMITS, DEFAULT_MAX_BYTES, ENVELOPE_RESERVE } from '../app/bridge.js';
import { terrainFilePaths, fillMaskPath, createTerrainLoader } from '../app/terrainLoader.js';
import { summitHeightNote } from '../app/ui.js';
import { gapShareText, losSummary } from '../app/views/view3d-logic.js';
import { readJson, peaks, peakById, terrainIndex, loadIndexedTerrain, loadGlo30Terrain, loadTerrainFile } from './helpers/terrain-files.js';
import { terrainSnapshot } from './helpers/terrain-snapshot.js';

// Peaks on a finer file, with the allowances the documented rules give (measured terrain / filled
// terrain, metres), and the peaks left on the 30 m model because the 8 m data covers too little.
const SWITCHED = {
  everest: [110, 122], lhotse: [105, 169], 'cho-oyu': [83, 153], shishapangma: [60, 241], makalu: [87, 440], k2: [80, 93],
  'broad-peak': [131, 132], 'gasherbrum-ii': [83, 115], 'gasherbrum-i': [89, 125], 'nanga-parbat': [129, 129], manaslu: [140, 140],
};
const ON_30M = ['kangchenjunga', 'annapurna-i', 'dhaulagiri'];

const everest = peakById('everest'), k2peak = peakById('k2');
// The line the terrain figures in this file are measured along: the route files as they stood on
// 2026-12-29, when the figures were recorded (tests/fixtures/reference-lines/README.md). The
// live route data has had its waypoint positions re-researched since; these tests are about the
// terrain code, so their line stays fixed. tests/routes.test.js covers the live positions.
const refLine = (id) => readJson(`tests/fixtures/reference-lines/${id}.json`);
const southCol = refLine('everest-south-col');
const northCol = refLine('everest-north-col');
const hma = loadIndexedTerrain('everest');
// The same file without its mask: the older block rule, which is also the fallback.
const hmaBlocks = loadIndexedTerrain('everest', { noMask: true });
const glo = loadGlo30Terrain('everest');
// A 30 m peak (Dhaulagiri has no finer file) and the 30 m file K2 falls back to.
const dhaula = loadIndexedTerrain('dhaulagiri');
const k2glo = loadGlo30Terrain('k2');
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} vs ${b}`);

// ---------- the index and the loader ----------

test('index: eleven peaks point at a finer file and keep the 30 m file as fallback; three stay on the 30 m file', () => {
  assert.deepEqual(terrainIndex.peaks.everest, { file: 'hma/everest.json', cols: 2305, rows: 2305, halfWidthKm: 18, fallback: { file: 'everest.json', cols: 1152, rows: 1152 } });
  for (const id of Object.keys(SWITCHED)) {
    const e = terrainIndex.peaks[id];
    const meta = readJson(`terrain/hma/${id}.json`), g = readJson(`terrain/${id}.json`);
    assert.deepEqual(e, { file: `hma/${id}.json`, cols: meta.cols, rows: meta.rows, halfWidthKm: (meta.x1Km - meta.x0Km) / 2, fallback: { file: `${id}.json`, cols: g.cols, rows: g.rows } }, id);
    if (id !== 'everest') assert.deepEqual([e.cols, e.halfWidthKm, e.fallback.cols], [2049, 16, 1024], id);
    assert.ok(fs.existsSync(new URL(`../terrain/${id}.json`, import.meta.url)) && fs.existsSync(new URL(`../terrain/${id}.bin`, import.meta.url)), `${id}: the 30 m files stay in place`);
    // What the verification script checks before a peak is switched, repeated here in short.
    assert.equal(fs.statSync(new URL(`../terrain/hma/${id}.bin`, import.meta.url)).size, meta.cols * meta.rows * 2, id);
    assert.equal(fs.statSync(new URL(`../terrain/hma/${meta.fillMask.file}`, import.meta.url)).size, meta.cols * meta.rows, id);
    assert.deepEqual([meta.x0Km, meta.x1Km, meta.y0Km, meta.y1Km, meta.lat0, meta.lon0], [g.x0Km, g.x1Km, g.y0Km, g.y1Km, g.lat0, g.lon0], id);
    assert.equal(meta.generatorVersion, '2.0', id);
  }
  // Coverage too low to switch (47% and 37% measured), and no finer file at all for Dhaulagiri.
  for (const id of ON_30M) {
    const e = terrainIndex.peaks[id];
    assert.deepEqual(e, { file: `${id}.json`, cols: 1024, rows: 1024, halfWidthKm: 16 }, id);
  }
  assert.equal(readJson('terrain/hma/kangchenjunga.json').hmaCoverageFraction, 0.4706);
  assert.equal(readJson('terrain/hma/annapurna-i.json').hmaCoverageFraction, 0.3703);
  assert.equal(fs.existsSync(new URL('../terrain/hma/dhaulagiri.json', import.meta.url)), false);
  for (const [id, entry] of Object.entries(terrainIndex.peaks)) assert.ok(terrainFilePaths(entry.file), id);
  assert.equal(Object.keys(terrainIndex.peaks).length, 14);
  assert.equal(Object.keys(SWITCHED).length + ON_30M.length, 14);
});

test('loader path rule: a file name, or one folder of word characters and a file name; nothing else', () => {
  assert.deepEqual(terrainFilePaths('k2.json'), { json: 'k2.json', bin: 'k2.bin' });
  assert.deepEqual(terrainFilePaths('annapurna-i.json'), { json: 'annapurna-i.json', bin: 'annapurna-i.bin' });
  assert.deepEqual(terrainFilePaths('hma/everest.json'), { json: 'hma/everest.json', bin: 'hma/everest.bin' });
  for (const bad of [
    '../everest.json', '..', '../../data/peaks.json', 'hma/../everest.json', 'hma/../../secret.json', './everest.json',
    '/everest.json', '//host/everest.json', 'hma//everest.json', 'a/b/everest.json', 'hma\\everest.json', '..\\everest.json',
    'https://example.org/everest.json', 'hma/.json', '.json', '.hidden.json', 'hma/.hidden.json', 'h.ma/everest.json', 'h-ma/everest.json',
    'hma/everest.bin', 'everest', 'everest.json?x=1', 'everest.json#x', '%2e%2e/everest.json', 'hma/ev erest.json', 'hma/ever..est.json',
    '', null, undefined, 7, {}, ['hma/everest.json'], `${'a'.repeat(200)}.json`,
  ]) assert.equal(terrainFilePaths(bad), null, String(bad));
  // A fill mask is a plain .bin name beside the JSON that names it, and never the grid itself.
  assert.equal(fillMaskPath('hma/k2.json', 'k2.fill.bin'), 'hma/k2.fill.bin');
  assert.equal(fillMaskPath('k2.json', 'k2.fill.bin'), 'k2.fill.bin');
  for (const bad of ['../k2.fill.bin', 'hma/k2.fill.bin', '/k2.fill.bin', 'k2.fill.json', 'k2.bin', 'https://example.org/m.bin', '..', '', null, 7, 'a b.bin', '.fill.bin', `${'a'.repeat(100)}.bin`]) {
    assert.equal(fillMaskPath('hma/k2.json', bad), null, String(bad));
  }
  assert.equal(fillMaskPath('../k2.json', 'k2.fill.bin'), null);
});

// A fetch that serves terrain/ from disk and can be told to fail some paths.
function diskFetch({ fail = [] } = {}) {
  const asked = [];
  const fetch = async (url) => {
    const path = String(url).replace('http://test/terrain/', '');
    asked.push(path);
    const file = new URL(`../terrain/${path}`, import.meta.url);
    if (fail.some((re) => re.test(path)) || !fs.existsSync(file)) return { ok: false, status: 404 };
    const buf = fs.readFileSync(file);
    return {
      ok: true, status: 200,
      json: async () => JSON.parse(buf.toString('utf8')),
      arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
    };
  };
  return { fetch, asked };
}
const loaderWith = (net, index = terrainIndex, warnings = []) => createTerrainLoader({
  fetch: net.fetch, baseUrl: 'http://test/terrain/', createTerrain, index: () => index, peakById, warn: (m) => warnings.push(m),
});

test('loader: a finer peak loads its grid and its mask, with the 30 m description and without the 30 m data', async () => {
  const net = diskFetch();
  const loader = loaderWith(net);
  const t = await loader.load('everest');
  assert.equal(t.cols, 2305);
  assert.equal(t.sourceKind, 'hma8m-glo30-fill');
  assert.equal(t.loadNote, null);
  assert.equal(t.gapFill.mode, 'mask');
  assert.equal(t.gapFill.maskNote, null);
  assert.equal(t.fillMask.length, 2305 * 2305);
  assert.equal(t.elevUncertainty.plusMinusM, hma.elevUncertainty.plusMinusM);
  assert.equal(t.gapFill.fillAllowanceM, 122);
  // Only this peak's files: the grid, its description, its mask, and the 30 m description.
  assert.deepEqual([...net.asked].sort(), ['everest.json', 'hma/everest.bin', 'hma/everest.fill.bin', 'hma/everest.json']);
  // A second load asks for nothing: the grid and the mask are fetched once.
  assert.equal(await loader.load('everest'), t);
  assert.equal(net.asked.length, 4);
  const d = await loaderWith(diskFetch()).load('dhaulagiri');
  assert.equal(d.cols, 1024);
  assert.equal(d.sourceKind, 'glo30');
  assert.equal(d.loadNote, null);
  assert.equal(d.fillMask, null);
});

test('loader: every switched peak loads through the index with the caption its own file gives, asking for its own files only', async () => {
  for (const [id, [pm, fillPm]] of Object.entries(SWITCHED)) {
    const net = diskFetch();
    const t = await loaderWith(net).load(id);
    assert.ok(t, id);
    assert.deepEqual([...net.asked].sort(), [`${id}.json`, `hma/${id}.bin`, `hma/${id}.fill.bin`, `hma/${id}.json`].sort(), id);
    assert.equal(t.cols, terrainIndex.peaks[id].cols, id);
    assert.equal(t.loadNote, null, id);
    assert.equal(t.gapFill.mode, 'mask', id);
    // Spacing is worked out from each file's extent and node count, not written down anywhere.
    near(t.spacingM, (t.x1Km - t.x0Km) / (t.cols - 1) * 1000, 1e-9);
    assert.equal(t.spacingM, 15.625, id);
    assert.deepEqual([t.elevUncertainty.plusMinusM, t.gapFill.fillAllowanceM], [pm, fillPm], id);
    assert.equal(terrainWording(t).caption,
      `16 m elevation model (NASA High Mountain Asia 8 m data, gaps filled from the 30 m model) \u00b7 heights are estimates (\u00b1${pm} m on measured terrain${t.elevUncertainty.decidedBy === 'disagreement' ? ', how far two models differ, not a measured accuracy' : ', from one summit check, not a measured accuracy'}; \u00b1${fillPm} m on filled terrain)`, id);
    // The fill allowance is the 30 m model's own figure for this peak, never below the grid's.
    const g = loadGlo30Terrain(id);
    assert.equal(fillPm, Math.max(pm, g.elevUncertainty.plusMinusM), id);
    // Notes, attribution and hazard basis come from the file in hand.
    const meta = t.meta, f = flagsFor(t).join('\n');
    assert.match(f, /Grid spacing 15\.6 m/, id);
    assert.ok(f.includes(`shifted by one constant, +${meta.verticalOffsetAppliedM} m`), id);
    assert.ok(f.includes(`${(Math.round(meta.seamFeather.stepAcrossSeamM.max * 10) / 10).toLocaleString('en-GB')} m at most`), id);
    assert.ok(f.includes(`differs by ${(Math.round(meta.verticalOffsetBySquare.spreadM * 10) / 10)} m between the lowest and the highest square`), id);
    assert.deepEqual(t.credits.map((c) => c.label), ['Citation', 'Attribution'], id);
    assert.equal(t.credits[1].text, g.credits[0].text, id);
    assert.equal(hazard.basisFor(t), 'geometry-only, 16 m terrain averaged to 30 m cells (slope over 30-60 m as on the 30 m peaks; classes not directly comparable with theirs), not an avalanche forecast', id);
    const lim = hazard.limitsFor(t).other.join('\n');
    assert.ok(lim.includes(`${(Math.round(meta.seamFeather.stepAcrossSeamM.p99 * 10) / 10)} m at the 99th percentile`), id);
    // The mask holds what the file says it holds.
    const want = Object.fromEntries(Object.entries(meta.fillMask.counts).filter(([, v]) => v > 0).map(([k, v]) => [k, v]));
    assert.deepEqual(t.gapFill.nodeCounts, want, id);
    near(t.gapFill.measuredShare, meta.hmaCoverageFraction, 0.0001, id);
    assert.equal(summitHeightNote(peakById(id), t) !== null, true, id);
  }
  // The three peaks left on the 30 m model load as before.
  for (const id of ON_30M) {
    const net = diskFetch();
    const t = await loaderWith(net).load(id);
    assert.deepEqual([...net.asked].sort(), [`${id}.bin`, `${id}.json`], id);
    assert.equal(t.sourceKind, 'glo30', id);
    assert.equal(terrainWording(t).caption, `30 m elevation model (Copernicus GLO-30) \u00b7 heights are estimates (\u00b1${t.elevUncertainty.plusMinusM} m allowance)`, id);
  }
});

test('loader: when the finer file fails, the 30 m file is used and the terrain carries a note that says so', async () => {
  for (const fail of [[/^hma\/everest\.bin$/], [/^hma\/everest\.json$/], [/^hma\//]]) {
    const warnings = [];
    const t = await loaderWith(diskFetch({ fail }), terrainIndex, warnings).load('everest');
    assert.equal(t.cols, 1152);
    assert.equal(t.sourceKind, 'glo30');
    assert.equal(t.elevUncertainty.plusMinusM, 122);
    assert.match(t.loadNote, /finer terrain file for this peak could not be loaded/);
    assert.match(t.loadNote, /30 m model \(Copernicus GLO-30\) is shown instead/);
    assert.ok(warnings.some((w) => /hma\/everest\.json could not be loaded; using everest\.json/.test(w)));
    // The note for the summit height follows the terrain in hand.
    assert.match(summitHeightNote(everest, t), /reads 8,737 m \(112 m lower\)/);
  }
  // Both gone: no terrain, as for any peak whose file is missing.
  assert.equal(await loaderWith(diskFetch({ fail: [/everest/] })).load('everest'), null);
  // The same for a newly switched peak: K2 falls back to its 30 m file, with its 30 m summit figure.
  const k = await loaderWith(diskFetch({ fail: [/^hma\/k2\.bin$/] })).load('k2');
  assert.equal(k.cols, 1024);
  assert.equal(k.elevUncertainty.plusMinusM, 93);
  assert.match(k.loadNote, /finer terrain file for this peak could not be loaded/);
  assert.match(summitHeightNote(k2peak, k), /reads 8,571 m \(40 m lower\)/);
});

test('loader: when the fill mask is missing or the wrong size the finer grid still loads, by the block rule, and says so', async () => {
  const base = diskFetch();
  const short = new ArrayBuffer(2305 * 2305 - 1);
  const cases = [
    ['missing', diskFetch({ fail: [/fill\.bin$/] }), /the request for it failed \(HTTP 404\)/],
    ['wrong size', { asked: [], fetch: async (url) => (/fill\.bin$/.test(String(url)) ? { ok: true, status: 200, arrayBuffer: async () => short } : base.fetch(url)) }, /it holds 5,313,024 bytes where the grid has 5,313,025 nodes/],
    ['request throws', { asked: [], fetch: async (url) => { if (/fill\.bin$/.test(String(url))) throw new Error('network down'); return base.fetch(url); } }, /the request for it failed/],
  ];
  for (const [name, net, why] of cases) {
    const warnings = [];
    const t = await loaderWith(net, terrainIndex, warnings).load('everest');
    assert.equal(t.cols, 2305, name);
    assert.equal(t.loadNote, null, `${name}: this is the finer grid, not the 30 m fallback`);
    assert.equal(t.fillMask, null, name);
    assert.equal(t.gapFill.mode, 'blocks', name);
    assert.match(t.gapFill.maskNote, /per-node fill mask for this terrain file could not be used/, name);
    assert.match(t.gapFill.maskNote, why, name);
    assert.match(t.gapFill.maskNote, /older block rule: every block of about 750 m that holds any filled node is treated as filled/, name);
    assert.match(t.gapFill.maskNote, /asked for again the next time this peak is opened/, name);
    assert.ok(warnings.some((w) => /fill mask everest\.fill\.bin could not be used/.test(w)), name);
    // The block rule in force: the summit's block holds filled nodes, so the summit reads +/-122 m.
    assert.equal(t.elevAllowanceAt(0, 0), 122, name);
    assert.ok(flagsFor(t).includes(t.gapFill.maskNote), name);
    assert.match(terrainWording(t).caption, /\u00b1122 m in blocks with filled gaps/, name);
  }
  // Not kept: the next load asks again and gets the mask.
  let failing = true;
  const asked = [];
  const net = { fetch: async (url) => { asked.push(String(url)); return failing && /fill\.bin$/.test(String(url)) ? { ok: false, status: 503 } : base.fetch(url); } };
  const loader = loaderWith(net);
  assert.equal((await loader.load('everest')).gapFill.mode, 'blocks');
  failing = false;
  const again = await loader.load('everest');
  assert.equal(again.gapFill.mode, 'mask');
  const n = asked.length;
  assert.equal(await loader.load('everest'), again);
  assert.equal(asked.length, n, 'a good result is kept: the mask is fetched once');
  // A mask name outside the rule is never requested.
  const meta = { ...readJson('terrain/hma/everest.json'), fillMask: { file: '../everest.bin' } };
  const evil = { asked: [], fetch: async (url) => { evil.asked.push(String(url)); return /hma\/everest\.json$/.test(String(url)) ? { ok: true, status: 200, json: async () => meta } : base.fetch(url); } };
  const te = await loaderWith(evil).load('everest');
  assert.equal(te.gapFill.mode, 'blocks');
  assert.match(te.gapFill.maskNote, /file name it is given under is not allowed/);
  assert.ok(evil.asked.every((u) => !u.includes('..')), evil.asked.join(' '));
});

test('loader: a fallback is not kept, so the finer file is tried again the next time the peak is loaded', async () => {
  let failing = true;
  const base = diskFetch();
  const asked = [];
  const net = { asked, fetch: async (url) => { asked.push(String(url)); return failing && /hma\/everest\.bin$/.test(String(url)) ? { ok: false, status: 503 } : base.fetch(url); } };
  const loader = loaderWith(net);
  const first = await loader.load('everest');
  assert.equal(first.cols, 1152);
  assert.match(first.loadNote, /The finer file is tried again the next time this peak is opened/);
  failing = false; // the connection is back
  const second = await loader.load('everest');
  assert.equal(second.cols, 2305, 'one dropped connection does not pin the peak to the 30 m model');
  assert.equal(second.loadNote, null);
  const before = asked.length;
  assert.equal(await loader.load('everest'), second, 'a good result is kept');
  assert.equal(asked.length, before);
  // Two callers waiting on the same failing load share one attempt.
  failing = true;
  const l2 = loaderWith(net);
  const n0 = asked.length;
  const [a, b] = await Promise.all([l2.load('everest'), l2.load('everest')]);
  assert.equal(a, b);
  assert.equal(asked.filter((u, i) => i >= n0 && /hma\/everest\.bin$/.test(u)).length, 1);
});

test('loader: a .bin of the right size and the wrong content is refused; the 30 m file stands in', async () => {
  const base = diskFetch();
  const zeros = new ArrayBuffer(2305 * 2305 * 2);
  const warnings = [];
  const net = { fetch: async (url) => (/hma\/everest\.bin$/.test(String(url)) ? { ok: true, status: 200, arrayBuffer: async () => zeros } : base.fetch(url)) };
  const t = await loaderWith(net, terrainIndex, warnings).load('everest');
  assert.equal(t.cols, 1152, 'an all-zero grid of the right size used to load as the finer terrain with an allowance of 8,849 m');
  assert.equal(t.elevUncertainty.plusMinusM, 122);
  assert.match(t.loadNote, /finer terrain file for this peak could not be loaded/);
  assert.ok(warnings.some((w) => /hma\/everest\.json could not be loaded/.test(w)));
  // A 30 m file with wrong content and no fallback: no terrain, as for a missing file.
  const dzeros = new ArrayBuffer(1024 * 1024 * 2);
  const netD = { fetch: async (url) => (/dhaulagiri\.bin$/.test(String(url)) ? { ok: true, status: 200, arrayBuffer: async () => dzeros } : base.fetch(url)) };
  assert.equal(await loaderWith(netD).load('dhaulagiri'), null);
});

test('loader: the grid, its description and the 30 m description are asked for together; the mask as soon as the description is read', async () => {
  const base = diskFetch();
  const started = [];
  let release;
  const gate = new Promise((r) => { release = r; });
  const net = { fetch: async (url) => { started.push(String(url).replace('http://test/terrain/', '')); await gate; return base.fetch(url); } };
  const pending = loaderWith(net).load('everest');
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual([...started].sort(), ['everest.json', 'hma/everest.bin', 'hma/everest.json'], 'three requests are out before any has answered');
  release();
  const t = await pending;
  assert.equal(t.cols, 2305);
  assert.equal(t.gapFill.fillAllowanceM, 122);
  assert.deepEqual([...started].sort(), ['everest.json', 'hma/everest.bin', 'hma/everest.fill.bin', 'hma/everest.json']);
  // If the small 30 m description fails, the finer grid still loads, with the default allowance for filled terrain.
  const warnings = [];
  const t2 = await loaderWith(diskFetch({ fail: [/^everest\.json$/] }), terrainIndex, warnings).load('everest');
  assert.equal(t2.cols, 2305);
  assert.equal(t2.gapFill.fillAllowanceM, 150);
  assert.ok(warnings.some((w) => /30 m file's description could not be read/.test(w)));
});

test('loader: a file whose size does not match its description is refused; names outside the rule are never requested', async () => {
  const net = diskFetch();
  const index = { peaks: {
    everest: { file: 'hma/everest.json', fallback: { file: '../data/peaks.json' } },
    k2: { file: '../terrain/k2.json' },
    lhotse: { file: 'hma/../lhotse.json' },
    makalu: { file: 'unreal/everest_unreal.json' }, // allowed by name, but it is not a terrain grid
  } };
  const warnings = [];
  const loader = loaderWith(net, index, warnings);
  assert.equal(await loader.load('k2'), null);
  assert.equal(await loader.load('lhotse'), null);
  assert.equal(await loader.load('cho-oyu'), null); // not listed
  assert.equal(await loader.load('makalu'), null);
  assert.ok((await loader.load('everest')).cols === 2305);
  assert.ok(net.asked.every((p) => !p.includes('..')), net.asked.join(' '));
});

// ---------- what each file says of itself ----------

test('metadata: grid spacing, source, credits, vertical shift and gap filling come from the file', () => {
  assert.equal(hma.spacingM, 15.625);
  assert.equal(hma.nominalM, 16);
  assert.equal(hma.sourceKind, 'hma8m-glo30-fill');
  assert.match(hma.sourceLabel, /NASA High Mountain Asia 8 m DEM.*gaps filled from Copernicus GLO-30/);
  assert.deepEqual(hma.verticalShift.appliedM, 25.35);
  assert.match(hma.verticalShift.method, /median of \(GLO-30 minus HMA\)/);
  assert.deepEqual([hma.verticalShift.spreadM, hma.verticalShift.squareKm, hma.verticalShift.warning], [12.56, 9, null]);
  assert.equal(hma.gapFill.size, 48);
  near(hma.gapFill.blockKm, 0.75, 1e-12);
  // 70,342 of 5,313,025 nodes are not measured: 1.32%, counted from the mask itself.
  assert.deepEqual(hma.gapFill.nodeCounts, { 0: 5242683, 1: 326, 2: 300, 4: 69716 });
  near(hma.gapFill.overallShare, 70342 / (2305 * 2305), 1e-12);
  near(hma.gapFill.measuredShare, 0.9868, 0.0001);
  assert.equal(hma.coverageFraction, 0.9868);
  assert.deepEqual(hma.gapFill.seam, { widthM: 600, maxM: 263.9, p99M: 82.7, medianM: 12.3, method: hma.meta.seamFeather.method });
  assert.equal(hma.gapFill.fillAllowanceM, glo.elevUncertainty.plusMinusM);
  // Both credits, in the words the file carries.
  assert.deepEqual(hma.credits.map((c) => c.label), ['Citation', 'Attribution']);
  assert.match(hma.credits[0].text, /^Shean, D\. \(2017\)\. High Mountain Asia 8-meter DEM Mosaics.*doi:10\.5067\/KXOVQ9L172S2$/);
  assert.match(hma.credits[1].text, /^produced using Copernicus WorldDEM-30 \u00a9 DLR e\.V\. 2010-2014 and \u00a9 Airbus Defence and Space GmbH 2014-2018/);
  assert.doesNotMatch(hma.credits[1].text, /\u00c2/);
  assert.equal(hma.credits[1].text, glo.credits[0].text, 'the same attribution as the 30 m file');
  // A copyright sign that went through the wrong encoding (the first trial file) is still repaired.
  const broken = createTerrain({ ...hma.meta, attribution: 'produced using Copernicus WorldDEM-30 \u00c2\u00a9 DLR e.V.' }, hma.data, { noMask: true });
  assert.equal(broken.credits[1].text, 'produced using Copernicus WorldDEM-30 \u00a9 DLR e.V.');

  for (const t of [glo, dhaula, k2glo]) {
    near(t.spacingM, 31.28, 0.01);
    assert.equal(t.nominalM, 30);
    assert.equal(t.sourceKind, 'glo30');
    assert.equal(t.sourceLabel, 'Copernicus GLO-30');
    assert.equal(t.gapFill, null);
    assert.equal(t.fillMask, null);
    assert.equal(t.verticalShift, null);
    assert.deepEqual(t.credits.map((c) => c.label), ['Attribution']);
  }
  // Every terrain file names a source this tool recognises (read from the description alone).
  for (const p of peaks) {
    for (const file of [terrainIndex.peaks[p.id].file, terrainIndex.peaks[p.id].fallback?.file].filter(Boolean)) {
      const src = readJson(`terrain/${file}`).source;
      assert.match(src, file.startsWith('hma/') ? /HMA_DEM8m.*GLO-30/ : /GLO-30/, file);
    }
  }
  // A file that names neither product is not guessed at.
  const bare = createTerrain({ x0Km: 0, x1Km: 1, y0Km: 0, y1Km: 1, cols: 2, rows: 2 }, new Uint16Array(4).buffer);
  assert.equal(bare.sourceKind, 'unknown');
  assert.deepEqual(bare.credits, []);
});

test('wording: captions and notes name the grid and source of the terrain in hand', () => {
  const w = terrainWording(hma);
  assert.equal(w.grid, '16 m');
  assert.equal(w.caption, '16 m elevation model (NASA High Mountain Asia 8 m data, gaps filled from the 30 m model) \u00b7 heights are estimates (\u00b1110 m on measured terrain, how far two models differ, not a measured accuracy; \u00b1122 m on filled terrain)');
  assert.match(w.allowance, /\u00b1110 m on measured terrain: the two terrain models differ by up to this much at 95% of measured points within 5 km of the summit; not a measured accuracy; \u00b1122 m on terrain filled from the 30 m model or altered/);
  assert.equal(w.slopeBaseline, '16\u201332 m');
  // Without the mask the caption says blocks, as it did.
  assert.equal(terrainWording(hmaBlocks).caption, '16 m elevation model (NASA High Mountain Asia 8 m data, gaps filled from the 30 m model) \u00b7 heights are estimates (\u00b1110 m, how far two models differ, not a measured accuracy; \u00b1122 m in blocks with filled gaps)');
  assert.match(terrainWording(hmaBlocks).allowance, /\u00b1122 m in every block of about 750 m that holds nodes filled from the 30 m model/);
  const wd = terrainWording(dhaula);
  assert.equal(wd.caption, '30 m elevation model (Copernicus GLO-30) \u00b7 heights are estimates (\u00b149 m allowance)');
  assert.equal(wd.terrainShort, '30 m terrain');
  assert.equal(wd.slopeBaseline, '30\u201360 m');
  assert.equal(terrainWording(glo).caption, '30 m elevation model (Copernicus GLO-30) \u00b7 heights are estimates (\u00b1122 m allowance)');
  assert.equal(terrainWording(k2glo).caption, '30 m elevation model (Copernicus GLO-30) \u00b7 heights are estimates (\u00b193 m allowance)');

  const f = flagsFor(hma).join('\n');
  assert.match(f, /Grid spacing 15\.6 m/);
  assert.match(f, /shifted by one constant, \+25\.35 m/);
  assert.match(f, /not a geoid model/);
  assert.match(f, /Gap filling: 1\.3% of the grid nodes are not measured 8 m data \(1\.3% filled from the 30 m model and shifted to meet the measured data; 326 nodes filled from the 30 m model without a shift; 300 nodes where a rejected 8 m reading was replaced by the 30 m model\)/);
  assert.match(f, /The file records this node by node\. A height, a profile sample, a sight-line sample or a hazard cell is treated as measured only when every node it is worked out from is measured; otherwise it is marked as filled terrain and carries the 30 m allowance of \u00b1122 m/);
  // The join, in the file's own figures.
  assert.match(f, /12\.3 m in the middle of the range \(median\), 82\.7 m at the 99th percentile and 263\.9 m at most; these figures include the real slope over one 15\.6 m step/);
  assert.match(f, /the shift fades out 600 m into the gap/);
  assert.match(f, /Vertical shift, checked square by square: measured separately in each 9 km square of this tile, the same shift differs by 12\.6 m/);
  assert.match(f, /How 8 m readings were rejected, in the generator\u2019s words: an 8 m node is rejected if it is more than 250 m below or 600 m above GLO-30/);
  assert.match(f, /Lines of sight: a result is called blocked or not blocked only when it clears \u00b1122 m, the 30 m model\u2019s allowance: the larger of .*differ\. This holds even where every sample on the line is measured 8 m data: the summit comparison of the finer grid \(\u00b119 m at one point\) never settles a sight line/);
  assert.match(f, /read low on steep ground and sharp summits, by 100 m or more in places/);
  assert.match(f, /not directly comparable/);
  assert.match(f, /Elevation allowance \u00b1110 m on measured terrain: the two terrain models differ by up to this much at 95% of measured points within 5 km of the summit; not a measured accuracy/);
  assert.doesNotMatch(f, /undefined|NaN|null/);
  // The block-rule wording, when the mask is not in use.
  const fb = flagsFor(hmaBlocks).join('\n');
  assert.match(fb, /762 of 2304 blocks hold filled nodes \(138 of them at or above 5%, the most filled is 100%\)/);
  assert.match(fb, /Every one of those blocks is marked as filled terrain and heights in it carry the 30 m allowance of \u00b1122 m/);
  assert.match(fb, /Lines of sight: a result is called blocked or not blocked only when it clears \u00b1122 m, the 30 m model\u2019s allowance/);
  assert.match(fb, /per-node fill mask for this terrain file could not be used/);
  const fd = flagsFor(dhaula).join('\n');
  assert.match(fd, /Source DEM: Copernicus GLO-30\. Grid spacing 31\.3 m\. Slopes are averages over 30\u201360 m/);
  assert.doesNotMatch(fd, /Gap filling|shifted by one constant|16 m|Lines of sight:|Check against the 30 m model|square by square/);
  assert.match(fd, /Elevation allowance \u00b149 m/);
  // The general notes no longer claim one resolution for every peak, and describe the mask rule.
  assert.ok(!FLAGS.some((x) => /^Source DEM is about 30 m/.test(x)));
  assert.ok(FLAGS.some((x) => /counts as measured only when every grid node it is worked out from is measured data/.test(x)));
});

// ---------- elevation allowance ----------

test('allowance: the 30 m rule applied to the finer grid gives 19 m, the model disagreement raises it to 110 m, and it is said not to be a measured accuracy', () => {
  // Rule (tools/build_terrain.py demError): grid at the summit position minus the listed
  // height, and the highest node within 1.5 km minus the listed height; the larger, rounded up.
  const u = hma.elevUncertainty;
  near(hma.elevationAt(0, 0), 8830.5, 1e-9);
  near(u.demMinusTrueAtSummitM, 8830.5 - 8848.86, 1e-9);
  near(u.demMaxMinusTrueM, 8839.5 - 8848.86, 1e-9);
  assert.deepEqual([u.onePointM, u.disagreementM, u.plusMinusM, u.decidedBy], [19, 110, 110, 'disagreement']);
  assert.equal(u.rule, 'grid');
  assert.equal(u.verified, false);
  assert.match(u.basis, /^the two terrain models differ by up to this much at 95% of measured points/);
  assert.match(u.basis, /not a measured accuracy/);
  assert.match(u.note, /not a confidence interval and not a measured accuracy/);
  // The same rule, from its own demError, on the 30 m files: unchanged.
  assert.equal(glo.elevUncertainty.plusMinusM, 122);
  assert.equal(glo.elevUncertainty.rule, 'file');
  assert.equal(k2glo.elevUncertainty.plusMinusM, 93);
  assert.equal(dhaula.elevUncertainty.plusMinusM, 49);
  // The rule computed here reproduces what the 30 m file recorded for itself (to the rounding of its .bin).
  const meta = { ...readJson('terrain/everest.json') };
  delete meta.demError;
  const recomputed = createTerrain(meta, glo.data, { trueSummitElevM: everest.elevationM }).elevUncertainty;
  assert.equal(recomputed.plusMinusM, 122);
  near(recomputed.demMaxMinusTrueM, -111.1, 1);
  // Without the listed height nothing is derived: the unsourced default, said to be one.
  const bare = loadTerrainFile('hma/everest.json');
  assert.equal(bare.elevUncertainty.plusMinusM, 150);
  assert.match(bare.elevUncertainty.basis, /unsourced default/);
  assert.equal(bare.gapFill.fillAllowanceM, 150);
  assert.match(bare.gapFill.fillAllowanceBasis, /not read; unsourced default/);
  // The range at the summit still reaches the listed height.
  assert.ok(hma.elevRangeAt(0, 0).max >= everest.elevationM - 1);
});

test('allowance floor: on measured terrain it is never below the spread of the vertical shift between squares', () => {
  // On every switched peak the one-point rule gives more than the spread, so the floor does not
  // bind; the figures and the floor are both recorded.
  assert.deepEqual([hma.elevUncertainty.onePointM, hma.elevUncertainty.spreadM, hma.elevUncertainty.spreadFloorM, hma.elevUncertainty.raisedToSpread], [19, 12.56, 13, false]);
  for (const [id, [pm]] of Object.entries(SWITCHED)) {
    const meta = readJson(`terrain/hma/${id}.json`);
    assert.ok(pm >= Math.ceil(meta.verticalOffsetBySquare.spreadM), `${id}: \u00b1${pm} m against a spread of ${meta.verticalOffsetBySquare.spreadM} m`);
  }
  // Where it does bind. The same Everest grid with a listed height the grid matches to within
  // 10 m: the one-point rule alone would give 10 m, below the 12.56 m spread.
  const low = createTerrain(hma.meta, hma.data, { trueSummitElevM: 8830, fillMask: hma.fillMask, gapFillMeta: glo.meta });
  assert.deepEqual([low.elevUncertainty.onePointM, low.elevUncertainty.plusMinusM, low.elevUncertainty.raisedToSpread], [10, 13, true]);
  assert.match(low.elevUncertainty.basis, /raised to the 12\.56 m spread of the vertical shift between squares of the tile; not a measured accuracy/);
  assert.equal(low.elevAllowanceAt(0, 0), 13);
  assert.match(terrainWording(low).caption, /\u00b113 m on measured terrain/);
  assert.match(flagsFor(low).join('\n'), /the same one-point rule as the 30 m files, which gives \u00b110 m; raised to \u00b113 m because the vertical shift differs by 12\.6 m between squares of the tile/);
  assert.equal(losAllowance(low).heightsM, 13);
  // A larger spread: a file that says its squares differ by 29.25 m (Gasherbrum I's figure).
  const wide = createTerrain({ ...hma.meta, verticalOffsetBySquare: { ...hma.meta.verticalOffsetBySquare, spreadM: 29.25, warning: 'spread exceeds 15 m: one constant leaves a regional bias of this size' } }, hma.data, { trueSummitElevM: everest.elevationM, fillMask: hma.fillMask, gapFillMeta: glo.meta });
  assert.deepEqual([wide.elevUncertainty.onePointM, wide.elevUncertainty.plusMinusM], [19, 30]);
  assert.match(flagsFor(wide).join('\n'), /Warning carried by the file: spread exceeds 15 m: one constant leaves a regional bias of this size\./);
  // A file with no spread recorded: the one-point rule alone, as before.
  const { verticalOffsetBySquare: _drop, ...noSpread } = hma.meta;
  const plain = createTerrain(noSpread, hma.data, { trueSummitElevM: 8830, fillMask: hma.fillMask });
  assert.deepEqual([plain.elevUncertainty.plusMinusM, plain.elevUncertainty.spreadFloorM, plain.elevUncertainty.raisedToSpread], [10, null, false]);
  // A 30 m file is never floored: its allowance is its own demError.
  assert.equal(glo.elevUncertainty.spreadFloorM, undefined);
});

test('the five peaks whose file warns of a vertical spread over 15 m show the warning and the figure in their terrain notes', () => {
  const warned = { 'gasherbrum-i': 29.3, makalu: 25.6, 'broad-peak': 22.9, 'gasherbrum-ii': 19.5, 'nanga-parbat': 18.7 };
  for (const id of Object.keys(SWITCHED)) {
    const meta = readJson(`terrain/hma/${id}.json`);
    const t = createTerrain(meta, new Uint16Array(meta.cols * meta.rows), { elevUncertainty: { plusMinusM: 1, rule: 'grid', demMinusTrueAtSummitM: 0, demMaxMinusTrueM: 0 } });
    const note = flagsFor(t).find((x) => x.startsWith('Vertical shift, checked square by square'));
    assert.ok(note, id);
    if (id in warned) {
      assert.ok(note.includes(`differs by ${warned[id]} m between the lowest and the highest square. Warning carried by the file: spread exceeds 15 m: one constant leaves a regional bias of this size.`), `${id}: ${note}`);
    } else {
      assert.equal(meta.verticalOffsetBySquare.warning, null, id);
      assert.doesNotMatch(note, /Warning/, id);
    }
  }
  assert.deepEqual(Object.keys(SWITCHED).filter((id) => readJson(`terrain/hma/${id}.json`).verticalOffsetBySquare.warning).sort(), Object.keys(warned).sort());
});

test('peaks.json: each switched peak carries the finer grid\u2019s high point by the documented rule, keeps the 30 m figure, and says when the top is filled terrain', () => {
  const d = everest.demSummit;
  const top = hma.highestNear(0.3); // highest node within 300 m of the stored position
  assert.equal(d.elevM, Math.floor(top.elevM)); // 8,839.5 in the grid (quarter-metre steps), 8,839.4 before rounding
  assert.equal(d.offsetM, Math.round(top.offsetM));
  near(hma.meta.highestNode.elevM, 8839.43, 0.01);
  assert.deepEqual({ elevM: d.glo30.elevM, offsetM: d.glo30.offsetM }, { elevM: 8738, offsetM: 97 });
  assert.match(d.source, /not a measured accuracy/);
  assert.deepEqual(validatePeaks(peaks), []);
  assert.match(summitHeightNote(everest, hma), /reads 8,839 m \(10 m lower\)/);
  assert.match(summitHeightNote(everest, glo), /reads 8,737 m \(112 m lower\)/);
  assert.match(summitHeightNote(everest), /reads 8,839 m/);
  assert.equal(d.fill, undefined);

  // [finer high point m, metres from the listed position, is it filled terrain, 30 m figure, 30 m offset]
  const want = {
    lhotse: [8499, 66, false, 8416, 79], 'cho-oyu': [8188, 63, false, 8153, 309], shishapangma: [8004, 56, true, 7890, 168], makalu: [8464, 49, true, 8243, 187],
    k2: [8606, 109, false, 8571, 198], 'broad-peak': [7994, 154, true, 7979, 161], 'gasherbrum-ii': [8009, 99, true, 7961, 114], 'gasherbrum-i': [8013, 113, true, 7994, 172],
    'nanga-parbat': [8116, 157, false, 8104, 158], manaslu: [8037, 119, true, 8044, 136],
  };
  for (const [id, [elevM, offsetM, filled, gElev, gOff]] of Object.entries(want)) {
    const peak = peakById(id), ds = peak.demSummit;
    assert.deepEqual([ds.elevM, ds.offsetM, ds.glo30.elevM, ds.glo30.offsetM], [elevM, offsetM, gElev, gOff], id);
    assert.match(ds.source, new RegExp(`^terrain/hma/${id}\\.json \\(NASA High Mountain Asia 8 m DEM resampled to 15\\.6 m`), id);
    assert.match(ds.source, /highest local maximum within 300 m of the stored position/, id);
    assert.match(ds.glo30.source, /Copernicus GLO-30\), the fallback terrain/, id);
    // The figure against the grid itself: the highest node within 300 m that no neighbour tops.
    const t = loadIndexedTerrain(id);
    let best = null;
    for (let r = 1; r < t.rows - 1; r++) {
      for (let c = 1; c < t.cols - 1; c++) {
        const p = t.gridToKm(c, r);
        if (Math.hypot(p.x, p.y) > 0.3) continue;
        const v = t.data[r * t.cols + c];
        if (best && v <= best.v) continue;
        let isTop = true;
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (t.data[(r + dr) * t.cols + c + dc] > v) isTop = false;
        if (isTop) best = { v, x: p.x, y: p.y, code: t.fillMask[r * t.cols + c] };
      }
    }
    assert.deepEqual([Math.floor(best.v / 4), Math.round(Math.hypot(best.x, best.y) * 1000)], [elevM, offsetM], id);
    assert.equal(best.code !== 0, filled, `${id}: fill mask at the high point is ${best.code}`);
    assert.equal(t.filledAt(best.x, best.y), filled, id);
    // Said in the summit note when the top is filled terrain, and not said when it is measured.
    const note = summitHeightNote(peak, t);
    const fmt = (v) => v.toLocaleString('en-GB');
    // The note's figure is the highest point within 300 m of the summit's own position, not of the tile's centre.
    const s = summitKm(peak), near300 = t.highestNear(0.3, s.x, s.y);
    assert.ok(note.includes(`nearest high point reads ${fmt(Math.floor(near300.elevM))} m (`), `${id}: ${note}`);
    const onFill = t.filledAt(near300.xKm, near300.yKm);
    assert.equal(onFill, filled, `${id}: is the point the note speaks of filled terrain`);
    if (filled) {
      // Shishapangma's gap was put right by hand (mask 5); the others are 30 m data shifted to the edge of the gap.
      if (best.code === 5) assert.equal(ds.fill, 'In the finer terrain file the top of this peak is not measured 8 m data: it is a smooth surface made by hand between the measured heights beside a gap.', id);
      else assert.match(ds.fill, /^In the finer terrain file the top of this peak is not measured 8 m data: it is 30 m data \(Copernicus GLO-30\), shifted by about [+\u2212]\d+ m to meet the measured data at the edge of a gap\.$/, id);
      assert.equal(note.includes(ds.fill), onFill, id);
      assert.equal(t.elevUncertainty.summitCheckOnFill, true, id);
      assert.match(flagsFor(t).join('\n'), /the summit position or the high point beside it is filled terrain, so this check rests on the 30 m model\u2019s surface/, id);
    } else {
      assert.equal(ds.fill, undefined, id);
      assert.doesNotMatch(note, /30 m data/, id);
    }
    // On the 30 m fallback the note gives the 30 m figure and says nothing of the finer file's fill.
    const g = loadGlo30Terrain(id);
    const gNote = summitHeightNote(peak, g);
    assert.ok(gNote.includes(`nearest high point reads ${fmt(Math.floor(g.highestNear(0.3, s.x, s.y).elevM))} m (`), `${id}: ${gNote}`);
    assert.doesNotMatch(gNote, /finer terrain file/, id);
  }
  // Manaslu: its top is 30 m data, and the note says so in those words.
  assert.match(summitHeightNote(peakById('manaslu'), loadIndexedTerrain('manaslu')), /the top of this peak is not measured 8 m data: it is 30 m data \(Copernicus GLO-30\), shifted by about \u22128 m/);
  // The three peaks left on the 30 m model keep the figure they had.
  for (const id of ON_30M) assert.equal(peakById(id).demSummit.glo30, undefined, id);
  assert.deepEqual(ON_30M.map((id) => [peakById(id).demSummit.elevM, peakById(id).demSummit.offsetM]), [[8564, 87], [7919, 84], [8136, 192]]);
});

// ---------- the fill mask ----------

test('mask rule: a height is measured only when every node it is interpolated from is measured', () => {
  assert.deepEqual(Object.keys(FILL_CODES).map(Number), [0, 1, 2, 3, 4, 5]);
  // A known measured point: the summit position, which is the centre node of the 2,305-node grid.
  assert.equal(hma.filledAt(0, 0), false);
  assert.deepEqual(hma.fillStateAt(0, 0), { filled: false, code: 0, label: 'measured 8 m data' });
  assert.equal(hma.elevAllowanceAt(0, 0), 110);
  near(hma.elevRangeAt(0, 0).max - hma.elevRangeAt(0, 0).min, 220, 1e-9);
  assert.equal(gapShareText(hma, 0, 0), null);
  // A known filled point: a node of unshifted 30 m data on the wall 3.7 km south-east of the summit.
  const fx = 2.125, fy = -2.96875;
  assert.equal(hma.fillMask[1342 * 2305 + 1288], 1);
  assert.deepEqual(hma.gridToKm(1288, 1342), { x: fx, y: fy });
  assert.equal(hma.filledAt(fx, fy), true);
  assert.deepEqual(hma.fillStateAt(fx, fy), { filled: true, code: 1, label: 'filled from the 30 m model, not shifted' });
  assert.equal(hma.elevAllowanceAt(fx, fy), 122);
  near(hma.elevRangeAt(fx, fy).max - hma.elevRangeAt(fx, fy).min, 244, 1e-9);
  near(hma.elevationAt(fx, fy), glo.elevationAt(fx, fy), 4, 'unshifted fill is the 30 m model\u2019s height (cubic against linear reading of a wall)');
  assert.equal(gapShareText(hma, fx, fy), 'filled terrain: filled from the 30 m model, not shifted');
  // A known feathered point: the filled node nearest the summit, 110 m east of it.
  const ex = 0.109375, ey = -0.015625;
  assert.equal(hma.fillMask[1153 * 2305 + 1159], 4);
  assert.deepEqual(hma.fillStateAt(ex, ey), { filled: true, code: 4, label: 'filled from the 30 m model and shifted to meet the measured data at the edge of the gap' });
  assert.equal(hma.elevAllowanceAt(ex, ey), 122);
  assert.ok(Math.abs(hma.elevationAt(ex, ey) - glo.elevationAt(ex, ey)) > 20, 'feathered fill is the 30 m model moved to meet the measured data');
  assert.match(gapShareText(hma, ex, ey), /^filled terrain: filled from the 30 m model and shifted to meet the measured data/);
  // A rejected reading: named as such, before the fill around it.
  assert.equal(hma.fillStateAt(2.328125, -2.828125).code, 2);
  assert.match(hma.fillStateAt(2.328125, -2.828125).label, /rejected as a blunder and replaced by the 30 m model/);
  // Beside a filled node: a point is filled as soon as one of its four nodes is, and measured
  // again one cell further on. On a node exactly, only that node counts.
  const cell = hma.cellXKm;
  assert.equal(hma.fillMask[1153 * 2305 + 1158], 0, 'the node west of the feathered one is measured');
  assert.equal(hma.filledAt(ex - cell, ey), false, 'exactly on the measured node');
  assert.equal(hma.filledAt(ex - cell / 2, ey), true, 'between the measured node and the feathered one');
  assert.equal(hma.filledAt(ex - cell * 1.5, ey), false, 'between two measured nodes');
  assert.equal(hma.elevAllowanceAt(ex - cell / 2, ey), 122);
  // Outside the terrain, and on files without filling.
  assert.equal(hma.filledAt(99, 0), null);
  assert.equal(hma.fillStateAt(99, 0), null);
  assert.equal(dhaula.filledAt(0, 0), false);
  assert.equal(dhaula.fillStateAt(0, 0), null);
  assert.equal(dhaula.fillCountIn(0, 0, 0.1), null);
  assert.equal(dhaula.joinSteps(), null);
  assert.equal(gapShareText(dhaula, 0, 0), null);
  assert.equal(dhaula.elevAllowanceAt(0, 0), 49);
  // A mask value this tool does not know is treated as not measured.
  const odd = new Uint8Array(hma.fillMask); odd[1152 * 2305 + 1152] = 9;
  const t9 = createTerrain(hma.meta, hma.data, { fillMask: odd, trueSummitElevM: everest.elevationM });
  assert.equal(t9.filledAt(0, 0), true);
  assert.match(t9.fillStateAt(0, 0).label, /not measured data/);
  // A mask of the wrong size is not used.
  const short = createTerrain(hma.meta, hma.data, { fillMask: new Uint8Array(10), trueSummitElevM: everest.elevationM });
  assert.equal(short.gapFill.mode, 'blocks');
  assert.match(short.gapFill.maskNote, /it holds 10 bytes where the grid has 5,313,025 nodes/);
});

test('mask rule against the block rule on Everest: how much of the tile and of each route line is treated as measured', () => {
  // Tile: every cell (a height between four nodes). Mask: 98.1% measured. Block rule: 66.9%.
  let byMask = 0, byBlock = 0, n = 0, nb = 0;
  for (let r = 0; r < hma.rows - 1; r++) {
    for (let c = 0; c < hma.cols - 1; c++) {
      const x = hma.x0Km + (c + 0.5) * hma.cellXKm, y = hma.y1Km - (r + 0.5) * hma.cellYKm;
      n++;
      if (!hma.filledAt(x, y)) byMask++;
      if (r % 4 === 0 && c % 4 === 0) { nb++; if (!hmaBlocks.filledAt(x, y)) byBlock++; }
    }
  }
  near(byMask / n, 0.9815, 0.0002, 'tile share measured by the mask');
  near(byBlock / nb, 0.669, 0.003, 'tile share treated as measured by the block rule');
  assert.equal(hmaBlocks.gapFill.filledBlocks, 762);
  // Route lines, read every half cell: [km measured by the mask, by the block rule, of km].
  const want = { 'everest-south-col': [10.59, 9.77, 10.59], 'everest-north-col': [22.21, 15.63, 22.24] };
  for (const route of [southCol, northCol]) {
    const poly = routePolylineKm(route, everest);
    const a = fillAlong(hma, poly), b = fillAlong(hmaBlocks, poly);
    const [m, blk, total] = want[route.id];
    near(a.measuredKm, m, 0.006, `${route.id} by the mask`);
    near(b.measuredKm, blk, 0.03, `${route.id} by the block rule`);
    near(a.totalKm, total, 0.006);
    near(a.measuredKm + a.filledKm, a.totalKm, 1e-9);
    assert.deepEqual([a.mode, b.mode], ['mask', 'blocks']);
  }
  // The South Col line is measured from end to end; the North Col line crosses 39 m of feathered fill.
  const sc = fillAlong(hma, routePolylineKm(southCol, everest));
  assert.deepEqual([sc.crossesFilled, sc.allMeasured, sc.filledKm], [false, true, 0]);
  const nc = fillAlong(hma, routePolylineKm(northCol, everest));
  assert.equal(nc.crossesFilled, true);
  near(nc.filledKm, 0.039, 0.002);
  assert.deepEqual(Object.keys(nc.byCodeKm), ['feathered']);
  assert.equal(gapShareAlong, fillAlong, 'the older name still works');
});

test('profiles and route sections carry the mark and the allowance sample by sample', () => {
  const sc = profileAlong(hma, routePolylineKm(southCol, everest));
  assert.equal(sc.gapFill.mode, 'mask');
  assert.equal(sc.gapFill.crossesFilled, false);
  assert.equal(sc.gapFill.note, null);
  assert.equal(sc.elevAllowanceMaxM, 110);
  assert.ok(sc.samples.every((s) => s.filled === false && Math.abs(s.elevRangeM.max - s.elevRangeM.min - 220) < 1e-9));
  assert.match(sc.rangeBasis, /^\+\/- 110 m elevation allowance at every sample/);
  // Under the block rule the same line had 0.82 km at +/-122 m, and its ascent range was far wider.
  const scB = profileAlong(hmaBlocks, routePolylineKm(southCol, everest));
  assert.equal(scB.elevAllowanceMaxM, 122);
  assert.ok(scB.ascentRangeM.max - scB.ascentRangeM.min > sc.ascentRangeM.max - sc.ascentRangeM.min, `${JSON.stringify(scB.ascentRangeM)} against ${JSON.stringify(sc.ascentRangeM)}`);
  assert.match(scB.gapFill.note, /The fill mask is not in use, so which nodes are filled is not known and heights there carry the 30 m model\u2019s \u00b1122 m allowance/);

  // A line from the summit across the filled wall to the south-east.
  const across = [[0, 0], [3, -3]];
  const prof = profileAlong(hma, across);
  assert.equal(prof.gapFill.crossesFilled, true);
  near(prof.gapFill.filledKm, 1.62, 0.01);
  assert.match(prof.gapFill.note, /^1\.62 km of this 4\.24 km line is on terrain that is not measured 8 m data \(1\.25 km filled from the 30 m model and shifted to meet the measured data; 0\.19 km rejected 8 m readings replaced by the 30 m model; 0\.18 km filled from the 30 m model, not shifted\)\. Heights there carry the 30 m model\u2019s \u00b1122 m allowance\./);
  assert.ok(prof.gapFill.note.endsWith(seamNote(hma)));
  assert.equal(prof.gapFill.note, lineFillNote(hma, prof.gapFill));
  assert.equal(prof.elevAllowanceM, 110);
  assert.equal(prof.elevAllowanceMaxM, 122);
  assert.match(prof.rangeBasis, /\+\/- 110 m elevation allowance \(\+\/- 122 m on filled or altered terrain\)/);
  assert.match(prof.uncertainty, /about 16 m terrain/);
  const filled = prof.samples.filter((s) => s.filled);
  assert.ok(filled.length > 90 && filled.length < prof.samples.length / 2);
  for (const s of prof.samples) near(s.elevRangeM.max - s.elevRangeM.min, s.filled ? 244 : 220, 1e-9);
  // The seam note is the file's own figures; the generic one is for a file that gives none.
  assert.match(seamNote(hma), /12\.3 m .* 82\.7 m .* 263\.9 m at most/);
  assert.equal(seamNote(dhaula), SEAM_NOTE);
  assert.equal(gapNote(dhaula, 0.5), null);
  assert.equal(lineFillNote(dhaula, { crossesFilled: true }), null);

  // 30 m files: none of this appears, and their output keeps its shape.
  const pk = profileAlong(dhaula, [[0, 0], [1, 1]]);
  assert.equal(pk.gapFill, null);
  assert.equal(pk.elevAllowanceMaxM, 49);
  assert.equal('filled' in pk.samples[0], false);
  assert.equal('gapFill' in lineOfSight(dhaula, [0, 0], [1, 1]), false);
  assert.equal(lineOfSight(dhaula, [0, 0], [1, 1]).basis, 'geometric, about 30 m terrain surface, no refraction or diffraction');
  const hk = hazard.terrainHazardAt(dhaula, 0.3, 0.3);
  assert.equal('gapFill' in hk, false);
  assert.equal('slopeGrid' in hk, false);
});

test('block rule (no mask): gapShareAt reads the block around a point, cut as the exporter cuts the blocks', () => {
  const g = hma.meta.gapFilledShareGrid;
  assert.equal(g.rowZero, 'north');
  // Exporter: edges = linspace(0, n, size + 1) truncated; block j holds node indices [edges[j], edges[j+1]).
  const edges = Array.from({ length: g.size + 1 }, (_, j) => Math.trunc(j * hma.cols / g.size));
  const blockOf = (i) => { let j = 0; while (j < g.size - 1 && i >= edges[j + 1]) j++; return j; };
  for (const [c, r] of [[0, 0], [2304, 2304], [48, 48], [47, 48], [1152, 1152], [1151, 1152], [1296, 1296], [1297, 1344], [2256, 10], [2257, 10]]) {
    const p = hma.gridToKm(c, r);
    assert.equal(hmaBlocks.gapShareAt(p.x, p.y), g.values[blockOf(r)][blockOf(c)], `node ${c},${r}`);
    // The file's count for the block is what the mask holds in it.
    let k = 0;
    for (let rr = edges[blockOf(r)]; rr < edges[blockOf(r) + 1]; rr++) for (let cc = edges[blockOf(c)]; cc < edges[blockOf(c) + 1]; cc++) if (hma.fillMask[rr * hma.cols + cc] !== 0) k++;
    assert.equal(k, g.counts[blockOf(r)][blockOf(c)], `block of node ${c},${r}`);
  }
  // The summit's block is 2.8% filled; under the block rule that makes the summit filled terrain.
  assert.equal(hmaBlocks.gapShareAt(0, 0), 0.02821);
  assert.equal(isFilledShare(0.001), true);
  assert.equal(isFilledShare(0), false);
  assert.equal(GAP_SHARE_NOTABLE, 0.05);
  assert.equal(hmaBlocks.filledAt(0, 0), true);
  assert.equal(hmaBlocks.elevAllowanceAt(0, 0), 122);
  assert.deepEqual(hmaBlocks.fillStateAt(0, 0), { filled: true, code: null, label: 'in or beside a block that holds terrain filled from the 30 m model' });
  assert.match(gapShareText(hmaBlocks, 0, 0), /^filled terrain: about 2\.8% of this 750 m block is filled from the 30 m model; the fill mask is not in use, so which nodes is not known$/);
  assert.equal(hmaBlocks.fillCountIn(0, 0, 0.1), null);
  assert.equal(hmaBlocks.joinSteps(), null);
  assert.ok(Number.isNaN(hmaBlocks.gapShareAt(99, 0)));
  // A 30 m file has no gap map: the share is 0 everywhere inside it.
  assert.equal(dhaula.gapShareAt(0, 0), 0);
  assert.ok(Number.isNaN(dhaula.gapShareAt(99, 0)));
  // The map's mean is the file's overall share.
  near(g.values.flat().reduce((a, b) => a + b, 0) / (g.size * g.size), hma.gapFill.overallShare, 0.0005);
  // Hazard points and sections under the block rule keep the old marks.
  const at = hazard.terrainHazardAt(hmaBlocks, 0, 0);
  assert.deepEqual([at.gapFill.mode, at.gapFill.filledNearby, at.gapFill.join], ['blocks', true, false]);
  assert.match(at.gapFill.note, /Up to 2\.8% of the terrain nodes in the most filled block within 91 m of this point are filled from the 30 m model/);
  assert.ok(hazard.limitsFor(hmaBlocks).other.some((l) => /The fill mask for this file is not in use, so joins cannot be left out of the figures/.test(l)));
});

// ---------- joins between measured and filled terrain ----------

test('join steps: the largest step in the file is found, kept out of hazard figures and left untinted', () => {
  assert.equal(JOIN_STEP_SPACINGS, 2);
  const js = hma.joinSteps();
  assert.deepEqual([js.pairs, js.flaggedPairs, js.thresholdM], [51209, 6457, 31.25]);
  assert.equal(hma.joinSteps(), js, 'made once');
  // The 264 m step the file reports as its largest: a measured node above a feathered one, 5 km west of the summit.
  const c = 829, r = 1278;
  assert.deepEqual([hma.fillMask[r * 2305 + c], hma.fillMask[(r + 1) * 2305 + c]], [0, 4]);
  assert.equal(hma.elevationAtGrid(c, r) - hma.elevationAtGrid(c, r + 1), 264);
  near(hma.meta.seamFeather.stepAcrossSeamM.max, 264, 0.15);
  assert.deepEqual([js.flagged[r * 2305 + c], js.flagged[(r + 1) * 2305 + c]], [1, 1]);
  const p = hma.gridToKm(c, r);
  assert.ok(Math.abs(glo.elevationAt(p.x, p.y) - glo.elevationAt(p.x, p.y - hma.cellYKm)) < 40, 'the 30 m model has no such step there');
  const h = hazard.terrainHazardAt(hma, p.x, p.y, { windFromDeg: 270 });
  assert.ok(h.slopeDeg > 70, 'the step reads as a slope of over 70 degrees on the averaged grid');
  assert.equal(h.fallConsequence.class, 'very-high');
  assert.deepEqual([h.gapFill.mode, h.gapFill.join, h.gapFill.filledNearby, h.gapFill.measured, h.gapFill.heightFilled], ['mask', true, true, false, false]);
  assert.match(h.gapFill.note, /^Measured and filled terrain meet within 91 m of this point at a height step that the slope on either side does not explain\. The slope, fall and runout figures here may come from that step and not from the mountain, so this point is left out of the section figures and is not tinted\./);
  assert.deepEqual(classesOf(h), { avalanche: false, runout: false, fall: 0, lee: false }, 'no tint from a join step');
  // A section drawn across it: the samples at the join are counted and left out of every figure.
  const res = hazard.hazardAlongRoute(hma, [[p.x - 0.4, p.y], [p.x + 0.4, p.y]], { windFromDeg: 270 });
  const s = res.sections[0];
  assert.equal(s.fillSamples.mode, 'mask');
  assert.ok(s.fillSamples.leftOutAtJoins >= 3, JSON.stringify(s.fillSamples));
  assert.equal(s.fillSamples.counted + s.fillSamples.leftOutAtJoins, s.fillSamples.sampled);
  assert.equal(s.samples, s.fillSamples.sampled);
  assert.ok(s.slopeDeg.max < h.slopeDeg, `the section maximum (${s.slopeDeg.max.toFixed(1)}) does not include the step (${h.slopeDeg.toFixed(1)})`);
  // No runout trace starts from a slope-band cell whose slope is taken across a join step.
  const ro = hazard.computeRunout(hma);
  assert.equal(ro.releaseCellsAtJoins, 4112);
  assert.equal(ro.releaseCells, 379872);
  assert.equal(hazard.computeRunout(hmaBlocks).releaseCellsAtJoins, undefined);
  assert.equal(hazard.computeRunout(hmaBlocks).releaseCells, 379872 + 4112, 'without the mask nothing can be left out');
  assert.equal('releaseCellsAtJoins' in hazard.computeRunout(dhaula), false);

  // Measured terrain away from any fill: marked measured, every figure kept.
  const clean = hazard.terrainHazardAt(hma, 0.4, 1.2);
  assert.deepEqual([clean.gapFill.measured, clean.gapFill.filledNearby, clean.gapFill.join, clean.gapFill.filledNodes, clean.gapFill.note], [true, false, false, 0, null]);
  near(clean.elevRangeM.max - clean.elevRangeM.min, 220, 1e-9);
  // Wholly inside a filled patch: marked filled, figures kept (the 30 m model's surface).
  const inside = hazard.terrainHazardAt(hma, 2.125, -2.96875);
  assert.deepEqual([inside.gapFill.filledNearby, inside.gapFill.join, inside.gapFill.filledNodes === inside.gapFill.nodes, inside.gapFill.heightFilled], [true, false, true, true]);
  assert.match(inside.gapFill.note, /^Every grid node within 91 m of this point is filled terrain, not measured 8 m data/);
  near(inside.elevRangeM.max - inside.elevRangeM.min, 244, 1e-9);

  // What the limits say is exactly this.
  const lim = hazard.limitsFor(hma).other.join('\n');
  assert.match(lim, /A join is a pair of neighbouring grid nodes of which one is measured and the other is not/);
  assert.match(lim, /more than two grid spacings \(31 m, a threshold chosen for this tool, not a figure from the data\) it is treated as a step that is not on the mountain: 6,457 of this file\u2019s 51,209 joins/);
  assert.match(lim, /A sampled point with such a join within 91 m, the reach of its slope and of the start of its fall trace, is marked \u201cJoin step\u201d\. It is left out of each section\u2019s slope range and mean, slope-band share, runout share, fall class, drop and lee share/);
  assert.match(lim, /No runout trace is started from a slope-band cell whose slope is taken across such a join/);
  assert.match(lim, /What this does not do: a runout or fall trace that starts on clean ground can still run across a join step further down/);
  assert.match(lim, /12\.3 m in the middle of the range \(median\), 82\.7 m at the 99th percentile and 263\.9 m at most/);
});

test('a section whose every sample sits at a join step gives no figures and says how many were left out (Makalu, French Couloir to summit)', () => {
  const makalu = loadIndexedTerrain('makalu'), route = refLine('makalu-nw-ridge');
  const res = hazard.hazardAlongRoute(makalu, routePolylineKm(route, peakById('makalu')), { sections: route.sections, windFromDeg: 270 });
  const s = res.sections.find((x) => x.sectionId === 'french-couloir-to-summit');
  assert.deepEqual(s.fillSamples, { mode: 'mask', sampled: 26, counted: 0, filledNearby: 26, leftOutAtJoins: 26 });
  assert.equal(s.slopeDeg, null);
  assert.equal(s.fallConsequence, null);
  assert.equal(s.avalancheSlope.fractionInReleaseBand, null);
  assert.equal(s.gapFill.crossesFilled, true);
  near(s.gapFill.filledKm, 0.44, 0.01);
  assert.ok(s.ascentM > 300, 'ascent is still summed on the grid');
  // Every other section of the route has figures.
  for (const x of res.sections) if (x !== s) assert.ok(x.slopeDeg && x.fallConsequence && x.fillSamples.counted > 0, x.sectionId);
  // The merged table carries it through unchanged, with no score.
  const merged = hazard.mergeWithRouteHazards(res, route.sections);
  assert.equal(merged.combinedScore, null);
  assert.equal(merged.sections.at(-1).terrainDerived.slopeDeg, null);
});

// ---------- lines of sight ----------

test('line of sight on the finer grid: never settled on the summit check, whether or not every sample is measured, and the result says what was used', () => {
  // All measured: Camp 1 to Camp 2 on the South Col route. 344 samples, none on a filled node.
  const poly = routePolylineKm(southCol, everest);
  const c1 = poly.find((w) => w.id === 'c1'), c2 = poly.find((w) => w.id === 'c2');
  const fine = lineOfSight(hma, c1, c2), coarse = lineOfSight(glo, c1, c2);
  near(fine.minClearanceM, -25.1, 0.1);
  near(coarse.minClearanceM, -22.9, 0.1);
  assert.deepEqual([fine.gapFill.mode, fine.gapFill.samples, fine.gapFill.filledSamples, fine.gapFill.allMeasured, fine.gapFill.crossesFilled], ['mask', 344, 0, true, false]);
  const laF = losAllowance(hma, fine);
  assert.deepEqual([laF.heightsM, laF.settleM, laF.widened, laF.crossesFilled, laF.applied], [110, 122, true, false, 'fill']);
  assert.equal(laF.note, 'weighed against \u00b1122 m, the 30 m model\u2019s allowance: every sample on this line is measured 8 m data, but one summit comparison does not show how good the finer grid is along it; the two terrain models differ by up to 110 m at 95% of measured points near the summit, and the larger figure is used');
  const sumF = losSummary(fine, laF.settleM, { allowanceNote: laF.note });
  assert.equal(sumF.state, 'unsettled', 'a 25 m obstruction was called blocked on \u00b119 m from the summit check');
  assert.equal(sumF.facts.find((f) => f.label === 'Lowest clearance').note, laF.note);
  // The same line on the 30 m file, and on the finer file without its mask: not settled.
  const laC = losAllowance(glo, coarse);
  assert.deepEqual(laC, { heightsM: 122, settleM: 122, widened: false, crossesFilled: false, applied: 'own', note: null });
  assert.equal(losSummary(coarse, laC.settleM, { allowanceNote: laC.note }).state, 'unsettled');
  const blk = lineOfSight(hmaBlocks, c1, c2), laB = losAllowance(hmaBlocks, blk);
  assert.deepEqual([laB.settleM, laB.applied, laB.widened], [122, 'fill', true]);
  assert.match(laB.note, /weighed against \u00b1122 m, the 30 m model\u2019s allowance: the fill mask is not in use/);
  assert.equal(losSummary(blk, laB.settleM, { allowanceNote: laB.note }).state, 'unsettled');

  // Not all measured: from the summit across the filled wall to the south-east.
  const los = lineOfSight(hma, [0, 0], [3, -3]);
  assert.deepEqual([los.gapFill.allMeasured, los.gapFill.crossesFilled, los.gapFill.filledSamples, los.gapFill.samples], [false, true, 210, 545]);
  near(los.gapFill.filledKm, 1.62, 0.01);
  near(los.minClearanceM, 2.1, 0.1);
  assert.equal(los.basis, 'geometric, about 16 m terrain surface, no refraction or diffraction');
  const la = losAllowance(hma, los);
  assert.deepEqual([la.heightsM, la.settleM, la.widened, la.crossesFilled, la.applied], [110, 122, true, true, 'fill']);
  assert.equal(la.note, 'weighed against \u00b1122 m, the 30 m model\u2019s allowance: 1.62 km of this line is on terrain that is filled from the 30 m model or altered, not measured 8 m data; the two terrain models differ by up to 110 m at 95% of measured points near the summit, and the larger figure is used');
  const sum = losSummary(los, la.settleM, { allowanceNote: la.note });
  assert.equal(sum.state, 'unsettled');
  assert.equal(sum.tag, 'Not settled');
  assert.match(sum.headline, /clears the terrain by 2 m, less than the \u00b1122 m elevation allowance/);
  assert.equal(sum.facts.find((f) => f.label === 'Lowest clearance').note, la.note);
  assert.match(los.gapFill.note, /^1\.62 km of this 4\.24 km line is on terrain that is not measured 8 m data/);

  // One filled sample is enough. A short line that ends on the feathered node east of the summit.
  const short = lineOfSight(hma, [0, 0], [0.109375, -0.015625]);
  assert.equal(short.gapFill.allMeasured, false);
  assert.ok(short.gapFill.filledSamples >= 1);
  assert.equal(losAllowance(hma, short).settleM, 122);
  // A made result: 50 m of obstruction is not settled on any line, all measured or not; 150 m is.
  const made = { visible: false, reason: 'terrain obstructs', blockedAt: { x: 1, y: -1, distKm: 1.4, terrainM: 8000, rayM: 7950 }, minClearanceM: -50, distKm: 4 };
  assert.equal(losSummary(made, losAllowance(hma, { ...made, gapFill: { allMeasured: true, crossesFilled: false } }).settleM).state, 'unsettled');
  assert.equal(losSummary({ ...made, minClearanceM: -150 }, losAllowance(hma, made).settleM).state, 'blocked');
  assert.equal(losSummary(made, losAllowance(hma, { ...made, gapFill: { allMeasured: false, crossesFilled: true, filledKm: 0.2 } }).settleM).state, 'unsettled');
  // No line in hand (the notes), or a line partly outside the terrain: the wider figure.
  const none = losAllowance(hma);
  assert.deepEqual([none.settleM, none.applied], [122, 'fill']);
  assert.match(none.note, /the two terrain models differ by up to 110 m/);
  const out = lineOfSight(hma, [0, 0], [30, 0]);
  assert.equal(out.visible, null);
  assert.equal(losAllowance(hma, out).settleM, 122);
  // 30 m files: the terrain's own allowance and the plain note, as before.
  assert.deepEqual(losAllowance(dhaula, lineOfSight(dhaula, [0, 0], [1, 1])), { heightsM: 49, settleM: 49, widened: false, crossesFilled: false, applied: 'own', note: null });
  assert.equal(losSummary(coarse, 122).facts.find((f) => f.label === 'Lowest clearance').note, 'terrain heights are \u00b1122 m');
});

test('the finer grid against the 30 m model away from the summit: the recorded check is what the data gives', () => {
  // Every third node of measured terrain with no filled node within 100 m; slope classes from the 30 m model.
  const cls = { gentle: [0, 0], mid: [0, 0], steep: [0, 0] };
  for (let r = 8; r < hma.rows - 8; r += 3) {
    for (let c = 8; c < hma.cols - 8; c += 3) {
      const p = hma.gridToKm(c, r);
      if (hma.fillCountIn(p.x, p.y, 0.1).filled > 0) continue;
      const s = glo.slopeDegAt(p.x, p.y);
      const k = s < 10 ? 'gentle' : (s > 40 ? 'steep' : 'mid');
      cls[k][0]++;
      if (Math.abs(hma.elevationAtGrid(c, r) - glo.elevationAt(p.x, p.y)) > 19) cls[k][1]++;
    }
  }
  const share = (k) => cls[k][1] / cls[k][0];
  near(share('gentle'), 0.017, 0.003);
  near(share('mid'), 0.071, 0.004);
  near(share('steep'), 0.39, 0.01);
  const f = flagsFor(hma).find((x) => x.startsWith('Check against the 30 m model'));
  // The sentence carries the figures of data/peaks.json; tests/review-fixes.test.js measures them again.
  assert.match(f, /at the 306,727 measured nodes within 5 km of the summit the two terrain models differ by 109\.3 m or less at 95% of them.*Over the whole tile, valleys included, the figure is 53\.3 m/);
  assert.match(f, /7\.3 m under 10 degrees, 93\.2 m from 10 to 40 degrees and 128 m over 40 degrees, so on the steepest ground more than 5% of points differ by more than the allowance/);
  assert.match(f, /does not show which model is wrong/);
  // Every finer file carries its own; a 30 m file does not.
  assert.ok(!flagsFor(glo).some((x) => x.startsWith('Check against')));
  assert.match(flagsFor(loadIndexedTerrain('lhotse')).find((x) => x.startsWith('Check against')), /differ by 104\.3 m or less/);
});

// ---------- cost: nothing grows with the node count ----------

test('mesh step: chosen from the grid size so the triangle count stays where it is for 1,152 nodes', () => {
  assert.equal(meshStepFor(glo), 2);
  assert.equal(meshStepFor(dhaula), 2);
  assert.equal(meshStepFor(hma), 4);
  assert.equal(meshStepFor(glo, 3), 3); // software WebGL
  assert.equal(meshStepFor(dhaula, 3), 3);
  assert.equal(meshStepFor(hma, 3), 6);
  const size = (n) => ({ cols: n, rows: n });
  assert.equal(meshStepFor(size(1153)), 2);
  assert.equal(meshStepFor(size(1154)), 3);
  assert.equal(meshStepFor(size(4609)), 8);
  assert.equal(meshStepFor(size(2)), 2);
  assert.throws(() => meshStepFor(hma, 0), RangeError);
  const fine = toMeshData(hma, { step: meshStepFor(hma) });
  const coarse = toMeshData(glo, { step: meshStepFor(glo) });
  assert.equal(coarse.indices.length / 3, 663552);
  assert.equal(fine.indices.length / 3, 663552, 'the finer grid is drawn with as many triangles as today');
  assert.equal(fine.cols, 577);
  // The 2,049-node files of the other switched peaks: step 4 as well, and fewer triangles than that.
  const k2fine = loadIndexedTerrain('k2');
  assert.deepEqual([k2fine.cols, meshStepFor(k2fine), meshStepFor(k2fine, 3)], [2049, 4, 6]);
  const k2mesh = toMeshData(k2fine, { step: meshStepFor(k2fine) });
  assert.equal(k2mesh.indices.length / 3, 524288);
  assert.ok(k2mesh.indices.length / 3 <= coarse.indices.length / 3);
  assert.equal(normalTextureSize(2049), 2048);
  // Normal texture: one texel a node up to the cap; the finer grid is resampled to the cap.
  assert.equal(NORMAL_TEX_MAX, 2048);
  assert.equal(normalTextureSize(1024), 1024);
  assert.equal(normalTextureSize(1152), 1152);
  assert.equal(normalTextureSize(2305), 2048);
  assert.equal(normalTextureSize(2305, 1024), 1024);
  assert.equal(normalTextureSize(2305, 16384), 2305);
});

test('hazard cost: runout, route sampling and the cells sent to a 3D host are no larger than on the 30 m grid', () => {
  const poly = routePolylineKm(southCol, everest);
  const ro = hazard.computeRunout(hma);
  assert.equal(ro.cols, 1153);
  assert.equal(ro.rows, 1153);
  assert.equal(ro.pathCount.length, 1153 * 1153);
  const a = hazard.hazardAlongRoute(hma, poly, { sections: southCol.sections, windFromDeg: 270 });
  const b = hazard.hazardAlongRoute(glo, poly, { sections: southCol.sections, windFromDeg: 270 });
  assert.deepEqual(a.sections.map((s) => s.samples), b.sections.map((s) => s.samples));
  const cells = routeHazardCells(hazard, hma, poly);
  const cellsGlo = routeHazardCells(hazard, glo, poly);
  assert.equal(cells.sampled, cellsGlo.sampled);
  assert.equal(cells.cellKm, cellsGlo.cellKm);
  const payload = hazardScene(cells.cells, { cellKm: cells.cellKm, terrain: hma });
  const clean = sanitizePayload('hazardCells', payload);
  assert.equal(clean.ok, true);
  assert.ok(clean.payload.cells.length < BRIDGE_LIMITS.hazardCells / 10);
  assert.ok(JSON.stringify(clean.payload).length < (DEFAULT_MAX_BYTES - ENVELOPE_RESERVE) / 10);
  assert.equal(clean.payload.basis, 'geometry-only, 16 m terrain averaged to 30 m cells (slope over 30-60 m as on the 30 m peaks; classes not directly comparable with theirs), not an avalanche forecast');
  assert.ok(clean.payload.basis.length < 300);
  // A 2,049-node peak: runout on 1,025 x 1,025 cells, one more a side than its 30 m file, and
  // the same samples and cells as on that file.
  const k2fine = loadIndexedTerrain('k2'), k2route = refLine('k2-abruzzi'), k2poly = routePolylineKm(k2route, k2peak);
  const roK2 = hazard.computeRunout(k2fine);
  assert.deepEqual([roK2.cols, roK2.rows], [1025, 1025]);
  assert.ok(roK2.cols * roK2.rows <= 1.01 * k2glo.cols * k2glo.rows);
  const ka = hazard.hazardAlongRoute(k2fine, k2poly, { sections: k2route.sections, windFromDeg: 270 });
  const kb = hazard.hazardAlongRoute(k2glo, k2poly, { sections: k2route.sections, windFromDeg: 270 });
  for (let i = 0; i < ka.sections.length; i++) assert.ok(Math.abs(ka.sections[i].samples - kb.sections[i].samples) <= 1, ka.sections[i].sectionId);
  assert.equal(routeHazardCells(hazard, k2fine, k2poly).sampled, routeHazardCells(hazard, k2glo, k2poly).sampled);
  // The join map is made once per terrain and the mask is not copied.
  assert.equal(k2fine.joinSteps(), k2fine.joinSteps());
  // The profile keeps the finer grid: twice the samples of the 30 m one, bounded by the route length.
  const pf = profileAlong(hma, poly), pg = profileAlong(glo, poly);
  near(pf.stepKm, 0.015625, 1e-12);
  assert.ok(pf.samples.length > 1.9 * pg.samples.length && pf.samples.length < 2.1 * pg.samples.length);
});

// ---------- slope over a comparable baseline ----------

function synthGrid(fn, { n = 129, sizeKm = 2, source = 'synthetic' } = {}) {
  const meta = { id: 'synth', lat0: 28, lon0: 87, x0Km: -sizeKm / 2, x1Km: sizeKm / 2, y0Km: -sizeKm / 2, y1Km: sizeKm / 2, cols: n, rows: n, elevScale: 4, source };
  const data = new Uint16Array(n * n);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) data[r * n + c] = Math.round(fn(-sizeKm / 2 + c * sizeKm / (n - 1), sizeKm / 2 - r * sizeKm / (n - 1)) * 4);
  return createTerrain(meta, data.buffer);
}

test('coarsenTerrain: every second node, each an average of the nodes around it; a plane keeps its slope', () => {
  const plane = synthGrid((x, y) => 5000 + x * 1000 * Math.tan(35 * Math.PI / 180) + y * 50);
  const c = coarsenTerrain(plane, 2);
  assert.equal(c.cols, 65);
  near(c.spacingM, 2 * plane.spacingM, 1e-9);
  assert.deepEqual([c.x0Km, c.x1Km, c.y0Km, c.y1Km], [plane.x0Km, plane.x1Km, plane.y0Km, plane.y1Km]);
  near(c.slopeDegAt(0.1, 0.1), plane.slopeDegAt(0.1, 0.1), 0.05);
  near(c.elevationAt(0.2, -0.3), plane.elevationAt(0.2, -0.3), 0.3);
  assert.equal(c.elevUncertainty, plane.elevUncertainty);
  assert.deepEqual(c.coarsenedFrom, { factor: 2, spacingM: plane.spacingM, cols: 129, rows: 129 });
  assert.equal(coarsenTerrain(plane, 1), plane);
  assert.equal(coarsenTerrain(synthGrid(() => 5000, { n: 130 }), 2), null, 'a grid that does not divide evenly is not coarsened');
  assert.throws(() => coarsenTerrain(plane, 0), RangeError);
  // A one-node spike is spread over the cell, not sampled or skipped.
  const spike = synthGrid((x, y) => (Math.abs(x) < 1e-9 && Math.abs(y) < 1e-9 ? 5160 : 5000));
  near(coarsenTerrain(spike, 2).elevationAt(0, 0), 5040, 0.3); // centre weight 4/16 of 160 m
});

test('slope grid: a 15.6 m grid is averaged to 31 m cells for hazard classes; 30 m grids are used as they are', () => {
  for (const t of [glo, dhaula, k2glo]) {
    const sg = hazard.slopeGridFor(t);
    assert.equal(sg.grid, t);
    assert.deepEqual([sg.factor, sg.averaged, sg.baselineMatches], [1, false, true]);
    assert.equal(hazard.basisFor(t), hazard.BASIS);
    assert.equal(hazard.limitsFor(t), hazard.LIMITS);
  }
  const sg = hazard.slopeGridFor(hma);
  assert.deepEqual([sg.factor, sg.averaged, sg.baselineMatches], [2, true, true]);
  // The averaged grid keeps its parent's filled share, and has a mask of its own: a coarse node
  // is measured only when every node it was averaged from is measured.
  near(sg.grid.gapFill.overallShare, 0.0132, 0.0001);
  assert.equal(sg.grid.gapFill.overallShare, hma.gapFill.overallShare);
  assert.match(flagsFor(sg.grid).join(' '), /Gap filling: 1\.3% of the grid nodes/);
  assert.equal(sg.grid.gapFill.mode, 'mask');
  assert.equal(sg.grid.fillMask.length, 1153 * 1153);
  assert.equal(sg.grid.filledAt(0.109375, -0.015625), true);
  assert.equal(sg.grid.filledAt(0.4, 1.2), false);
  assert.equal(sg.grid.cols, 1153);
  near(sg.grid.spacingM, 31.25, 1e-9);
  near(sg.grid.spacingM, glo.spacingM, 0.05, 'the same baseline as the 30 m Everest grid');
  assert.equal(hazard.slopeGridFor(hma), sg, 'made once for a terrain');
  assert.equal(hazard.basisFor(hma), 'geometry-only, 16 m terrain averaged to 30 m cells (slope over 30-60 m as on the 30 m peaks; classes not directly comparable with theirs), not an avalanche forecast');
  const lim = hazard.limitsFor(hma);
  assert.equal(lim.cannotSee, hazard.LIMITS.cannotSee);
  assert.ok(lim.other.some((l) => /averaged to 30 m cells/.test(l) && /Only that baseline is matched: the classes are not the 30 m model\u2019s, and are not directly comparable with peaks on 30 m terrain/.test(l)));
  assert.ok(!lim.other.some((l) => /thresholds mean the same thing|close to, not identical with|still sharper than the 30 m model/.test(l)), 'the withdrawn wording is gone');
  assert.ok(lim.other.some((l) => /What this layer does at the joins, using the file\u2019s node-by-node fill mask/.test(l)));
  assert.ok(lim.other.some((l) => /^Elevations are DEM values with an allowance/.test(l) && /can be 100 m or more low on steep ground/.test(l)));
  assert.ok(lim.other.some((l) => /filled from the 30 m model \(1\.3% of the grid is not measured 8 m data\)/.test(l)));
  assert.ok(lim.other.some((l) => /one constant \(\+25\.35 m\)/.test(l)));
  // Native slope on the finer grid is available for comparison only, and is said not to be comparable.
  assert.match(hazard.basisFor(hma, { nativeSlope: true }), /at its own spacing \(classes not comparable with peaks on 30 m terrain\)/);
});

test('a rough surface reads steeper at 15.6 m than over 31 m; the hazard layer uses the 31 m reading', () => {
  // 20 degree plane with a 6 m cross-slope ripple of 62.5 m wavelength: 15.6 m spacing sees the ripple, 31 m cells do not.
  const rough = synthGrid((x, y) => 5000 + x * 1000 * Math.tan(20 * Math.PI / 180) + 6 * Math.sin(2 * Math.PI * y * 1000 / 62.5), { sizeKm: 2, n: 129, source: 'synthetic HMA_DEM8m' });
  assert.equal(rough.spacingM, 15.625);
  const mean = (opts) => {
    let sum = 0, n = 0;
    for (let y = -0.5; y <= 0.5; y += 0.0137) { sum += hazard.terrainHazardAt(rough, 0.1, y, opts).slopeDeg; n++; }
    return sum / n;
  };
  const averaged = mean({}), native = mean({ nativeSlope: true });
  assert.ok(native > averaged + 2, `native ${native.toFixed(1)} vs averaged ${averaged.toFixed(1)}`);
  near(averaged, 20, 2.5, 'the averaged grid reads close to the underlying 20 degree slope');
  const h = hazard.terrainHazardAt(rough, 0.1, 0);
  assert.deepEqual(h.slopeGrid, { spacingM: 31.25, averaged: true, baselineMatches30m: true, words: '16 m terrain averaged to 30 m cells' });
  // Height still comes from the finer grid.
  assert.equal(h.elevM, rough.elevationAt(0.1, 0));
});

test('Everest: tile-wide and whole-route slope figures on the averaged grid are nearer the 30 m model\u2019s than native 15.6 m slopes (not a per-section claim)', () => {
  const roGlo = hazard.computeRunout(glo), roHma = hazard.computeRunout(hma);
  // Share of the tile in the 30-45 degree band: within a twentieth of the 30 m model's.
  const shareGlo = roGlo.releaseCells / (glo.cols * glo.rows), shareHma = roHma.releaseCells / (roHma.cols * roHma.rows);
  near(shareHma / shareGlo, 1, 0.05, 'release-band share, averaged grid against 30 m');
  assert.equal(roGlo.releaseCells, 398602);
  assert.equal(roHma.releaseCells + roHma.releaseCellsAtJoins, 383984);
  assert.equal(roHma.releaseCells, 379872, 'the 4,112 slope-band cells at join steps start no trace');
  // Mean slope over the tile, sampled on a common lattice.
  const meanSlope = (t) => { let s = 0, n = 0; for (let x = -17; x <= 17; x += 0.25) for (let y = -17; y <= 17; y += 0.25) { s += t.slopeDegAt(x, y); n++; } return s / n; };
  const mGlo = meanSlope(glo), mAvg = meanSlope(hazard.slopeGridFor(hma).grid), mNative = meanSlope(hma);
  assert.ok(Math.abs(mAvg - mGlo) < Math.abs(mNative - mGlo), `30 m ${mGlo.toFixed(2)}, averaged ${mAvg.toFixed(2)}, native ${mNative.toFixed(2)}`);
  assert.ok(mNative > mAvg, 'the finer grid reads steeper');

  const poly = routePolylineKm(southCol, everest);
  const opts = { sections: southCol.sections, windFromDeg: 270 };
  const res = hazard.hazardAlongRoute(hma, poly, opts);
  assert.equal(res.basis, hazard.basisFor(hma));
  assert.deepEqual(res.limits, hazard.limitsFor(hma));
  assert.deepEqual(res.slopeGrid, { spacingM: 31.25, averaged: true, baselineMatches30m: true, words: '16 m terrain averaged to 30 m cells' });
  for (const s of res.sections) {
    assert.equal(s.basis, res.basis);
    assert.match(s.uncertainty, /on 16 m terrain averaged to 30 m cells/);
    assert.equal(s.gapFill.crossesFilled, false, 'no part of the South Col line is on a filled node');
  }
  assert.equal('comparableWith30m' in res.slopeGrid, false);
  const merged = hazard.mergeWithRouteHazards(res, southCol.sections);
  assert.equal(merged.basis, res.basis);
  assert.equal(merged.limits, res.limits);
  assert.equal(merged.combinedScore, null);
  // Ascent is summed on the finer grid at its own spacing, not on the averaged one.
  near(res.sections.reduce((a, s) => a + s.ascentM, 0), profileAlong(hma, poly).ascentM, 1e-6);
  // The whole-route figures, old terrain against new (recorded 2026-12-29; see the task report).
  // Weighted by the samples each mean was taken over (samples at join steps are left out).
  const total = (r, f) => { let k = 0, n = 0; for (const s of r.sections) { const m = s.fillSamples?.counted ?? s.samples; k += f(s) * m; n += m; } return k / n; };
  const old = hazard.hazardAlongRoute(glo, poly, opts);
  near(total(old, (s) => s.slopeDeg.mean), 21.0, 0.05);
  near(total(res, (s) => s.slopeDeg.mean), 21.45, 0.05);
  near(total(hazard.hazardAlongRoute(hma, poly, { ...opts, nativeSlope: true }), (s) => s.slopeDeg.mean), 21.93, 0.05);
});

test('Everest, section by section: mean slope on the averaged grid against the 30 m model, and the limits say what this shows', () => {
  // Recorded 2026-12-30 on the generator 2.0 file with its mask:
  // [section, 30 m model, finer grid averaged, samples with filled terrain in reach, samples left out at join steps, samples].
  const table = {
    'everest-south-col': [
      ['khumbu-icefall', 17.5, 17.7, 0, 0, 93], ['western-cwm', 11.3, 11.4, 0, 0, 87], ['lhotse-face-lower', 19.6, 19.7, 0, 0, 65],
      ['lhotse-face-upper', 32.4, 35.1, 0, 0, 48], ['south-col-to-balcony', 28.7, 28.0, 0, 0, 26], ['balcony-to-south-summit', 34.5, 43.8, 6, 0, 19],
      ['south-summit-to-hillary-step', 38.4, 48.6, 4, 4, 7], ['hillary-step-to-summit', 42.5, 21.3, 5, 5, 6],
    ],
    'everest-north-col': [
      ['bc-to-interim', 24.3, 24.6, 4, 0, 332], ['interim-to-abc', 18.5, 19.2, 11, 0, 190], ['abc-to-north-col', 13.3, 14.2, 0, 0, 77],
      ['north-col-to-c2', 33.4, 35.7, 0, 0, 44], ['c2-to-c3', 36.9, 37.3, 0, 0, 28], ['c3-to-first-step', 35.5, 36.5, 0, 0, 26],
      ['first-to-second-step', 22.6, 30.6, 0, 0, 12], ['second-to-third-step', 28.2, 42.2, 0, 0, 10], ['third-step-to-summit', 21.6, 31.1, 1, 0, 7],
    ],
  };
  const big = [], small = [], thin = [];
  for (const route of [southCol, northCol]) {
    const poly = routePolylineKm(route, everest);
    const opts = { sections: route.sections, windFromDeg: 270 };
    const fine = hazard.hazardAlongRoute(hma, poly, opts), coarse = hazard.hazardAlongRoute(glo, poly, opts);
    assert.deepEqual(fine.sections.map((s) => s.sectionId), table[route.id].map((t) => t[0]));
    fine.sections.forEach((s, i) => {
      const [id, g, f, nearFill, leftOut, sampled] = table[route.id][i];
      near(coarse.sections[i].slopeDeg.mean, g, 0.06, `${id} on the 30 m model`);
      near(s.slopeDeg.mean, f, 0.06, `${id} on the averaged finer grid`);
      assert.deepEqual([s.fillSamples.filledNearby, s.fillSamples.leftOutAtJoins, s.fillSamples.sampled], [nearFill, leftOut, sampled], `${id} fill samples`);
      assert.equal(s.samples, coarse.sections[i].samples, `${id}: as many samples as on the 30 m file`);
      const d = s.slopeDeg.mean - coarse.sections[i].slopeDeg.mean;
      // A mean over one sample is not a comparison.
      if (s.fillSamples.counted < 2) thin.push({ id, counted: s.fillSamples.counted, leftOut });
      else (Math.abs(d) >= 5 ? big : small).push({ id, d });
    });
  }
  // What the limits text says, tied to the table: five sections 8 to 14 degrees steeper, one
  // section resting on a single sample, every other section within 3 degrees.
  assert.deepEqual(big.map((b) => b.id), ['balcony-to-south-summit', 'south-summit-to-hillary-step', 'first-to-second-step', 'second-to-third-step', 'third-step-to-summit']);
  for (const b of big) assert.ok(b.d >= 7.95 && b.d <= 14.05, `${b.id} ${b.d.toFixed(2)}`);
  assert.deepEqual(thin, [{ id: 'hillary-step-to-summit', counted: 1, leftOut: 5 }]);
  for (const x of small) assert.ok(Math.abs(x.d) < 3, `${x.id} ${x.d.toFixed(2)}`);
  const text = hazard.limitsFor(hma).other.find((l) => /Only that baseline is matched/.test(l));
  assert.match(text, /five sections above about 8,300 m read 8 to 14 degrees steeper in mean slope than on the 30 m model/);
  assert.match(text, /Hillary Step to summit, five of the six samples sit at join steps beside a filled patch and are left out, so its mean rests on one sample and is not a comparison/);
  assert.match(text, /Every other section is within 3 degrees/);
  for (const route of [southCol, northCol]) {
    for (const [id] of table[route.id].filter((t) => Math.abs(t[2] - t[1]) >= 5)) {
      const from = route.waypoints.find((w) => w.id === route.sections.find((s) => s.id === id).from);
      assert.ok((from.altM?.typical ?? from.altM) > 8300, `${id} starts above 8,300 m`);
    }
  }
  // The sentence was measured with the mask in use; without it, it is not shown.
  assert.ok(!hazard.limitsFor(hmaBlocks).other.some((l) => /Measured on this peak/.test(l)));
  // A synthetic finer grid carries no measured sentence: nothing was measured on it.
  const synth = synthGrid((x) => 5000 + x * 300, { source: 'synthetic HMA_DEM8m' });
  assert.ok(!hazard.limitsFor(synth).other.some((l) => /Measured on this peak/.test(l)));
});

test('the 3D caption says how coarse the drawn surface is, for either grid', () => {
  assert.equal(meshSpacingNote(hma, 4), 'The surface in this picture is drawn from every 4th grid point, about 63 m apart, so its shape is coarser than the 16 m grid. Heights, ranges, profiles, hazard figures and lines of sight are worked out on the full 16 m grid, not on the drawn surface.');
  assert.match(meshSpacingNote(hma, 6), /every 6th grid point, about 94 m apart/);
  assert.match(meshSpacingNote(dhaula, 2), /every 2nd grid point, about 63 m apart, so its shape is coarser than the 30 m grid/);
  assert.match(meshSpacingNote(glo, 3), /every 3rd grid point, about 94 m apart/);
  assert.equal(meshSpacingNote(hma, 1), null);
  assert.equal(meshSpacingNote(hma, null), null);
});

// ---------- 30 m peaks: unchanged ----------

test('the three peaks left on the 30 m model: every recorded output is what it was before eleven peaks moved to finer files', () => {
  for (const id of ON_30M) {
    const fixture = readJson(`tests/fixtures/${id}-glo30-baseline.json`);
    const t = loadIndexedTerrain(id);
    assert.equal(t.sourceKind, 'glo30', id);
    const now = terrainSnapshot(t, refLine(fixture.routeId), peakById(id));
    assert.ok(Object.keys(now).length >= 8, id);
    for (const key of Object.keys(now)) assert.deepEqual(now[key], fixture[key], `${id}: ${key}`);
    assert.equal(now.point.basis, 'geometry-only, 30 m terrain, not an avalanche forecast', id);
    assert.equal(now.lineOfSight.basis, 'geometric, about 30 m terrain surface, no refraction or diffraction', id);
    assert.equal(hazard.limitsFor(t), hazard.LIMITS, id);
  }
});

test('K2 fallback (its 30 m file): every recorded output is what it was before any finer grid was added', () => {
  const fixture = readJson('tests/fixtures/k2-glo30-baseline.json');
  const now = terrainSnapshot(k2glo, refLine('k2-abruzzi'), k2peak);
  for (const key of Object.keys(now)) assert.deepEqual(now[key], fixture[key], key);
  assert.equal(now.point.basis, 'geometry-only, 30 m terrain, not an avalanche forecast');
  assert.equal(now.lineOfSight.basis, 'geometric, about 30 m terrain surface, no refraction or diffraction');
});

test('Everest fallback (30 m file): its outputs are also unchanged', () => {
  const fixture = readJson('tests/fixtures/everest-glo30-baseline.json');
  const now = terrainSnapshot(glo, southCol, everest);
  for (const key of Object.keys(now)) assert.deepEqual(now[key], fixture[key], key);
});

test('the finer Everest file obeys the terrain contract and covers the same square as the 30 m file', () => {
  const meta = readJson('terrain/hma/everest.json');
  assert.equal(meta.id, 'everest');
  assert.equal(meta.elevScale, 4);
  assert.equal(fs.statSync(new URL('../terrain/hma/everest.bin', import.meta.url)).size, 2305 * 2305 * 2);
  assert.deepEqual([meta.lat0, meta.lon0], [everest.lat, everest.lon]);
  assert.deepEqual([hma.x0Km, hma.x1Km, hma.y0Km, hma.y1Km], [glo.x0Km, glo.x1Km, glo.y0Km, glo.y1Km]);
  let lo = Infinity, hi = -Infinity;
  for (const v of hma.data) { if (v < lo) lo = v; if (v > hi) hi = v; }
  assert.equal(lo / 4, meta.minElevM);
  assert.equal(hi / 4, meta.maxElevM);
  assert.equal(meta.maxElevM, 8839.5);
  assert.equal(glo.meta.maxElevM, 8737);
  assert.equal(meta.syntheticDetail, false);
  // On gentle ground the two models agree to within a few metres once the constant is applied
  // (that is how the constant was measured); the finer one is higher on the summit.
  let sum = 0, n = 0;
  for (let x = -17; x <= 17; x += 0.5) for (let y = -17; y <= 17; y += 0.5) if (glo.slopeDegAt(x, y) < 10) { sum += hma.elevationAt(x, y) - glo.elevationAt(x, y); n++; }
  assert.ok(n > 100 && Math.abs(sum / n) < 5, `mean difference on gentle ground ${(sum / n).toFixed(2)} m over ${n} points`);
  assert.ok(hma.elevationAt(0, 0) - glo.elevationAt(0, 0) > 90);
});
