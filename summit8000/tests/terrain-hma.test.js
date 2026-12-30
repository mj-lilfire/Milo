// The finer Everest terrain (terrain/hma/everest.*, NASA High Mountain Asia 8 m resampled to
// 15.6 m with gaps filled from Copernicus GLO-30) beside the 30 m files of the other peaks:
// what each file says of itself, the gap-share lookup, the loader's path rule and fallback,
// mesh step selection, slope taken over a comparable baseline, and 30 m results unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  createTerrain, coarsenTerrain, meshStepFor, normalTextureSize, NORMAL_TEX_MAX, gapShareAlong, gapNote,
  terrainWording, flagsFor, profileAlong, lineOfSight, toMeshData, GAP_SHARE_NOTABLE, FLAGS,
  isFilledShare, losAllowance, meshSpacingNote, SEAM_NOTE,
} from '../core/terrain.js';
import * as hazard from '../core/hazard.js';
import { routePolylineKm, validatePeaks } from '../core/routes.js';
import { routeHazardCells } from '../app/views/hazards-logic.js';
import { hazardScene } from '../app/embed.js';
import { sanitizePayload, LIMITS as BRIDGE_LIMITS, DEFAULT_MAX_BYTES, ENVELOPE_RESERVE } from '../app/bridge.js';
import { terrainFilePaths, createTerrainLoader } from '../app/terrainLoader.js';
import { summitHeightNote } from '../app/ui.js';
import { gapShareText, losSummary } from '../app/views/view3d-logic.js';
import { readJson, peaks, peakById, terrainIndex, loadIndexedTerrain, loadGlo30Terrain, loadTerrainFile } from './helpers/terrain-files.js';
import { terrainSnapshot } from './helpers/terrain-snapshot.js';

const everest = peakById('everest'), k2peak = peakById('k2');
const southCol = readJson('data/routes/everest-south-col.json');
const northCol = readJson('data/routes/everest-north-col.json');
const hma = loadIndexedTerrain('everest');
const glo = loadGlo30Terrain('everest');
const k2 = loadIndexedTerrain('k2');
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} vs ${b}`);

// ---------- the index and the loader ----------

test('index: Everest points at the finer file and keeps the 30 m file as its fallback; no other peak is in a subfolder', () => {
  const e = terrainIndex.peaks.everest;
  assert.deepEqual(e, { file: 'hma/everest.json', cols: 2305, rows: 2305, halfWidthKm: 18, fallback: { file: 'everest.json', cols: 1152, rows: 1152 } });
  assert.ok(fs.existsSync(new URL('../terrain/everest.json', import.meta.url)) && fs.existsSync(new URL('../terrain/everest.bin', import.meta.url)), 'the 30 m Everest files stay in place');
  for (const [id, entry] of Object.entries(terrainIndex.peaks)) {
    if (id !== 'everest') { assert.ok(!entry.file.includes('/'), id); assert.equal(entry.fallback, undefined, id); }
    assert.ok(terrainFilePaths(entry.file), id);
  }
  assert.equal(Object.keys(terrainIndex.peaks).length, 14);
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

test('loader: Everest loads the finer grid, with the 30 m description for gap-filled blocks and without the 30 m data', async () => {
  const net = diskFetch();
  const t = await loaderWith(net).load('everest');
  assert.equal(t.cols, 2305);
  assert.equal(t.sourceKind, 'hma8m-glo30-fill');
  assert.equal(t.loadNote, null);
  assert.equal(t.elevUncertainty.plusMinusM, hma.elevUncertainty.plusMinusM);
  assert.equal(t.gapFill.fillAllowanceM, 122);
  assert.deepEqual([...net.asked].sort(), ['everest.json', 'hma/everest.bin', 'hma/everest.json']);
  const k = await loaderWith(diskFetch()).load('k2');
  assert.equal(k.cols, 1024);
  assert.equal(k.sourceKind, 'glo30');
  assert.equal(k.loadNote, null);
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
    assert.match(summitHeightNote(everest, t), /reads 8,738 m, 97 m from/);
  }
  // Both gone: no terrain, as for any peak whose file is missing.
  assert.equal(await loaderWith(diskFetch({ fail: [/everest/] })).load('everest'), null);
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
  const k2zeros = new ArrayBuffer(1024 * 1024 * 2);
  const netK2 = { fetch: async (url) => (/k2\.bin$/.test(String(url)) ? { ok: true, status: 200, arrayBuffer: async () => k2zeros } : base.fetch(url)) };
  assert.equal(await loaderWith(netK2).load('k2'), null);
  // Every file in the index passes the check as it stands on disk.
  const loader = loaderWith(diskFetch());
  for (const p of peaks) {
    const ok = await loader.load(p.id);
    assert.ok(ok && ok.loadNote === null, p.id);
    assert.equal(ok.cols, terrainIndex.peaks[p.id].cols, p.id);
  }
});

test('loader: the 30 m description is asked for at the same time as the finer files, not before them', async () => {
  const base = diskFetch();
  const started = [];
  let release;
  const gate = new Promise((r) => { release = r; });
  const net = { fetch: async (url) => { started.push(String(url).replace('http://test/terrain/', '')); await gate; return base.fetch(url); } };
  const pending = loaderWith(net).load('everest');
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual([...started].sort(), ['everest.json', 'hma/everest.bin', 'hma/everest.json'], 'all three requests are out before any has answered');
  release();
  const t = await pending;
  assert.equal(t.cols, 2305);
  assert.equal(t.gapFill.fillAllowanceM, 122);
  // If that small file fails, the finer grid still loads, with the default allowance for filled blocks.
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
  assert.equal(hma.gapFill.size, 48);
  near(hma.gapFill.blockKm, 0.75, 1e-12);
  near(hma.gapFill.overallShare, 88906 / (2305 * 2305), 1e-12);
  near(hma.gapFill.overallShare, 0.0167, 0.0001, 'the 1.67% in the task');
  assert.equal(hma.gapFill.fillAllowanceM, glo.elevUncertainty.plusMinusM);
  // Both credits, in the words the file carries, with the copyright sign repaired.
  assert.deepEqual(hma.credits.map((c) => c.label), ['Citation', 'Attribution']);
  assert.match(hma.credits[0].text, /^Shean, D\. \(2017\)\. High Mountain Asia 8-meter DEM Mosaics.*doi:10\.5067\/KXOVQ9L172S2$/);
  assert.match(hma.credits[1].text, /^produced using Copernicus WorldDEM-30 \u00a9 DLR e\.V\. 2010-2014 and \u00a9 Airbus Defence and Space GmbH 2014-2018/);
  assert.doesNotMatch(hma.credits[1].text, /\u00c2/);
  assert.equal(hma.credits[1].text, glo.credits[0].text, 'the same attribution as the 30 m file');

  for (const t of [glo, k2]) {
    near(t.spacingM, 31.28, 0.01);
    assert.equal(t.nominalM, 30);
    assert.equal(t.sourceKind, 'glo30');
    assert.equal(t.sourceLabel, 'Copernicus GLO-30');
    assert.equal(t.gapFill, null);
    assert.equal(t.verticalShift, null);
    assert.deepEqual(t.credits.map((c) => c.label), ['Attribution']);
  }
  // Every terrain file in the index names a source this tool recognises.
  for (const p of peaks) assert.notEqual(loadTerrainFile(terrainIndex.peaks[p.id].file).sourceKind, 'unknown', p.id);
  // A file that names neither product is not guessed at.
  const bare = createTerrain({ x0Km: 0, x1Km: 1, y0Km: 0, y1Km: 1, cols: 2, rows: 2 }, new Uint16Array(4).buffer);
  assert.equal(bare.sourceKind, 'unknown');
  assert.deepEqual(bare.credits, []);
});

test('wording: captions and notes name the grid and source of the terrain in hand', () => {
  const w = terrainWording(hma);
  assert.equal(w.grid, '16 m');
  assert.equal(w.caption, '16 m elevation model (NASA High Mountain Asia 8 m data, gaps filled from the 30 m model) \u00b7 heights are estimates (\u00b119 m from one summit check, not a measured accuracy; \u00b1122 m in blocks with filled gaps)');
  assert.match(w.allowance, /\u00b1122 m in every block of about 750 m that holds nodes filled from the 30 m model/);
  assert.equal(w.slopeBaseline, '16\u201332 m');
  const wk = terrainWording(k2);
  assert.equal(wk.caption, '30 m elevation model (Copernicus GLO-30) \u00b7 heights are estimates (\u00b193 m allowance)');
  assert.equal(wk.terrainShort, '30 m terrain');
  assert.equal(wk.slopeBaseline, '30\u201360 m');
  assert.equal(terrainWording(glo).caption, '30 m elevation model (Copernicus GLO-30) \u00b7 heights are estimates (\u00b1122 m allowance)');

  const f = flagsFor(hma).join('\n');
  assert.match(f, /Grid spacing 15\.6 m/);
  assert.match(f, /shifted by one constant, \+25\.35 m/);
  assert.match(f, /not a geoid model/);
  assert.match(f, /Gap filling: 1\.7% of the grid nodes come from the 30 m model/);
  assert.match(f, /\u00b1122 m/);
  assert.match(f, /752 of 2304 blocks hold filled nodes \(153 of them at or above 5%, the most filled is 100%\)/);
  assert.match(f, /every one of those blocks is marked as filled terrain and heights in it carry the 30 m allowance of \u00b1122 m/);
  assert.match(f, /rounded to 0\.1%, so a block shown as unfilled can still hold a single filled node/);
  assert.match(f, /Lines of sight: a result is called blocked or not blocked only when it clears \u00b1122 m, the 30 m model\u2019s allowance, not the finer grid\u2019s \u00b119 m/);
  assert.match(f, /read low on steep ground and sharp summits, by 100 m or more in places/);
  assert.match(f, /not directly comparable/);
  assert.match(f, /Elevation allowance \u00b119 m: .*not a measured accuracy/);
  const fk = flagsFor(k2).join('\n');
  assert.match(fk, /Source DEM: Copernicus GLO-30\. Grid spacing 31\.3 m\. Slopes are averages over 30\u201360 m/);
  assert.doesNotMatch(fk, /Gap filling|shifted by one constant|16 m|Lines of sight:|Check against the 30 m model/);
  assert.match(fk, /Elevation allowance \u00b193 m/);
  // The general notes no longer claim one resolution for every peak.
  assert.ok(!FLAGS.some((x) => /^Source DEM is about 30 m/.test(x)));
});

// ---------- elevation allowance ----------

test('allowance: the 30 m rule applied to the finer grid gives 19 m, and it is said not to be a measured accuracy', () => {
  // Rule (tools/build_terrain.py demError): grid at the summit position minus the listed
  // height, and the highest node within 1.5 km minus the listed height; the larger, rounded up.
  const u = hma.elevUncertainty;
  near(hma.elevationAt(0, 0), 8830.5, 1e-9);
  near(u.demMinusTrueAtSummitM, 8830.5 - 8848.86, 1e-9);
  near(u.demMaxMinusTrueM, 8839.5 - 8848.86, 1e-9);
  assert.equal(u.plusMinusM, 19);
  assert.equal(u.rule, 'grid');
  assert.equal(u.verified, false);
  assert.match(u.basis, /same rule as the 30 m files/);
  assert.match(u.basis, /not a measured accuracy/);
  assert.match(u.note, /not a confidence interval and not a measured accuracy/);
  // The same rule, from its own demError, on the 30 m file: unchanged.
  assert.equal(glo.elevUncertainty.plusMinusM, 122);
  assert.equal(glo.elevUncertainty.rule, 'file');
  assert.equal(k2.elevUncertainty.plusMinusM, 93);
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

test('peaks.json: the Everest terrain high point is the finer grid\u2019s by the documented rule, and the 30 m figure is kept', () => {
  const d = everest.demSummit;
  const top = hma.highestNear(0.3); // highest node within 300 m of the stored position
  assert.equal(d.elevM, Math.round(top.elevM - 0.5)); // 8,839.5 in the grid (quarter-metre steps), 8,839.4 before rounding
  assert.equal(d.offsetM, Math.round(top.offsetM));
  near(hma.meta.highestNode.elevM, 8839.43, 0.01);
  assert.deepEqual({ elevM: d.glo30.elevM, offsetM: d.glo30.offsetM }, { elevM: 8738, offsetM: 97 });
  assert.match(d.source, /not a measured accuracy/);
  assert.deepEqual(validatePeaks(peaks), []);
  assert.match(summitHeightNote(everest, hma), /reads 8,839 m, 35 m from the listed position \(10 m lower\)/);
  assert.match(summitHeightNote(everest, glo), /reads 8,738 m, 97 m from the listed position \(111 m lower\)/);
  assert.match(summitHeightNote(everest), /reads 8,839 m/);
  // Only Everest changed.
  for (const p of peaks) if (p.id !== 'everest' && p.demSummit) assert.equal(p.demSummit.glo30, undefined, p.id);
});

// ---------- gap-share lookup ----------

test('gapShareAt: the share of the block around a point, cut as the exporter cuts the blocks', () => {
  const g = hma.meta.gapFilledShareGrid;
  assert.equal(g.rowZero, 'north');
  // Exporter: edges = linspace(0, n, size + 1) truncated; block j holds node indices [edges[j], edges[j+1]).
  const edges = Array.from({ length: g.size + 1 }, (_, j) => Math.trunc(j * hma.cols / g.size));
  const blockOf = (i) => { let j = 0; while (j < g.size - 1 && i >= edges[j + 1]) j++; return j; };
  for (const [c, r] of [[0, 0], [2304, 2304], [48, 48], [47, 48], [1152, 1152], [1151, 1152], [1296, 1296], [1297, 1344], [2256, 10], [2257, 10]]) {
    const p = hma.gridToKm(c, r);
    assert.equal(hma.gapShareAt(p.x, p.y), g.values[blockOf(r)][blockOf(c)], `node ${c},${r}`);
  }
  // Known blocks: the summit's is 3.5% filled; the wall 2.4 km south-east is wholly filled.
  assert.equal(hma.gapShareAt(0, 0), 0.035);
  assert.equal(g.values[27][27], 1);
  assert.equal(hma.gapShareAt(2.4, -2.4), 1);
  assert.ok(Number.isNaN(hma.gapShareAt(99, 0)));
  // A 30 m file has no gap map: the share is 0 everywhere inside it.
  assert.equal(k2.gapShareAt(0, 0), 0);
  assert.ok(Number.isNaN(k2.gapShareAt(99, 0)));
  // The map's mean is the file's overall share.
  near(g.values.flat().reduce((a, b) => a + b, 0) / (g.size * g.size), hma.gapFill.overallShare, 0.0005);
});

test('every block that holds filled nodes carries the 30 m allowance and is marked: points, profiles and sight lines', () => {
  // 5% only describes a block as heavily filled; it decides nothing. Any share above zero counts.
  assert.equal(GAP_SHARE_NOTABLE, 0.05);
  assert.equal(isFilledShare(0.001), true);
  assert.equal(isFilledShare(0), false);
  assert.equal(hma.gapFill.filledBlocks, 752);
  assert.equal(hma.gapFill.notableBlocks, 153);
  // The summit's block is 3.5% filled: under the old threshold it read +/-19 m and was not marked.
  assert.equal(hma.gapShareAt(0, 0), 0.035);
  assert.equal(hma.elevAllowanceAt(0, 0), 122);
  assert.equal(hma.elevAllowanceAt(2.4, -2.4), 122);
  const r = hma.elevRangeAt(2.4, -2.4);
  near(r.max - r.min, 244, 1e-9);
  // A block with no filled node, away from any that has: the finer grid's own figure.
  assert.equal(hma.gapShareAt(0.4, 1.2), 0);
  assert.equal(hma.gapShareNear(0.4, 1.2, 0.1), 0);
  assert.equal(hma.elevAllowanceAt(0.4, 1.2), 19);
  assert.equal(gapShareText(hma, 0.4, 1.2), null);
  assert.equal(k2.elevAllowanceAt(0, 0), 93);
  // One cell inside a clean block, beside a filled one: bilinear heights there can use a filled node.
  {
    const g = hma.meta.gapFilledShareGrid.values;
    let found = null;
    for (let br = 1; br < 47 && !found; br++) for (let bc = 1; bc < 47 && !found; bc++) if (g[br][bc] === 0 && g[br][bc + 1] > 0) found = { br, bc };
    assert.ok(found, 'a clean block with a filled block to its east');
    const lastCol = Math.trunc((found.bc + 1) * hma.cols / 48) - 1, row = Math.trunc((found.br + 0.5) * hma.rows / 48);
    const edge = hma.gridToKm(lastCol, row), inside = hma.gridToKm(lastCol - 3, row);
    assert.equal(hma.gapShareAt(edge.x, edge.y), 0);
    assert.ok(hma.gapShareNear(edge.x, edge.y) > 0);
    assert.equal(hma.elevAllowanceAt(edge.x + hma.cellXKm / 2, edge.y), 122);
    assert.equal(hma.gapShareNear(inside.x, inside.y), 0);
  }

  // A line from the summit across the filled wall.
  const across = [[0, 0], [3, -3]];
  const g = gapShareAlong(hma, across);
  assert.equal(g.maxShare, 1);
  assert.equal(g.crossesFilled, true);
  assert.equal(g.crossesNotable, true);
  assert.ok(g.notableKm > 1 && g.notableKm < g.totalKm);
  assert.ok(g.filledKm >= g.notableKm && g.filledKm <= g.totalKm + 1e-9);
  const prof = profileAlong(hma, across);
  assert.equal(prof.gapFill.crossesFilled, true);
  assert.match(prof.gapFill.note, /Up to 100% of the terrain nodes .* are filled from the 30 m model \(Copernicus GLO-30\)/);
  assert.equal(prof.elevAllowanceM, 19);
  assert.equal(prof.elevAllowanceMaxM, 122);
  assert.match(prof.rangeBasis, /\+\/- 19 m elevation allowance \(\+\/- 122 m in blocks that hold gap-filled nodes\)/);
  assert.match(prof.uncertainty, /about 16 m terrain/);
  assert.match(prof.uncertainty, /filled from the 30 m model they can be 100 m or more low on steep ground/);

  const los = lineOfSight(hma, across[0], across[1]);
  assert.equal(los.gapFill.crossesFilled, true);
  assert.equal(los.basis, 'geometric, about 16 m terrain surface, no refraction or diffraction');
  assert.match(gapShareText(hma, 2.4, -2.4), /about 100% of this 750 m block is filled from the 30 m model/);
  assert.match(gapShareText(hma, 0, 0), /^filled terrain: about 3\.5% of this 750 m block is filled from the 30 m model, which nodes is not recorded$/);
  assert.equal(gapShareText(k2, 0, 0), null);
  const at = hazard.terrainHazardAt(hma, 2.4, -2.4);
  assert.equal(at.gapFill.share, 1);
  assert.match(at.gapFill.note, /filled from the 30 m model/);
  near(at.elevRangeM.max - at.elevRangeM.min, 244, 1e-9);

  // The South Col line: its most filled block is the summit's, 3.5%. That used to read "not
  // notable": no note, +/-19 m throughout. It is now marked, with the length and the wider range.
  const poly = routePolylineKm(southCol, everest);
  const sc = profileAlong(hma, poly);
  assert.equal(sc.gapFill.crossesNotable, false);
  assert.equal(sc.gapFill.crossesFilled, true);
  assert.equal(sc.gapFill.maxShare, 0.035);
  near(sc.gapFill.filledKm, 1.38, 0.05);
  assert.match(sc.gapFill.note, /Up to 3\.5% of the terrain nodes in the most filled block this line crosses are filled from the 30 m model/);
  assert.match(sc.gapFill.note, /does not record which nodes, so heights there carry the 30 m model\u2019s \u00b1122 m allowance/);
  assert.ok(sc.gapFill.note.endsWith(SEAM_NOTE));
  assert.equal(sc.elevAllowanceMaxM, 122);
  const wide = sc.samples.filter((s) => s.elevRangeM.max - s.elevRangeM.min > 200).length;
  assert.ok(wide > 80 && wide < sc.samples.length / 4, `only the samples in blocks with filled nodes get the wide range: ${wide} of ${sc.samples.length}`);
  // The ascent range no longer rests on +/-19 m alone (it had narrowed to 3,478-3,582 m).
  assert.ok(sc.ascentRangeM.max - sc.ascentRangeM.min > 300, JSON.stringify(sc.ascentRangeM));
  assert.match(gapNote(hma, 0.035), /Up to 3\.5%/);
  assert.equal(gapNote(hma, 0), null);
  assert.equal(gapNote(k2, 0.5), null);
  // The three top sections of the South Col route run through such blocks, and say so.
  const res = hazard.hazardAlongRoute(hma, poly, { sections: southCol.sections, windFromDeg: 270 });
  for (const id of ['balcony-to-south-summit', 'south-summit-to-hillary-step', 'hillary-step-to-summit']) {
    const s = res.sections.find((x) => x.sectionId === id);
    assert.equal(s.gapFill.crossesFilled, true, id);
    assert.ok(s.gapFill.filledKm > 0.1, id);
    assert.match(s.gapFill.note, /step of tens of metres, in places over 200 m/, id);
  }
  assert.equal(res.sections.find((x) => x.sectionId === 'lhotse-face-lower').gapFill.crossesFilled, false);

  // 30 m files: none of this appears, and their output keeps its shape.
  const pk = profileAlong(k2, [[0, 0], [1, 1]]);
  assert.equal(pk.gapFill, null);
  assert.equal(pk.elevAllowanceMaxM, 93);
  assert.equal('gapFill' in lineOfSight(k2, [0, 0], [1, 1]), false);
  assert.equal(lineOfSight(k2, [0, 0], [1, 1]).basis, 'geometric, about 30 m terrain surface, no refraction or diffraction');
  const hk = hazard.terrainHazardAt(k2, 0.3, 0.3);
  assert.equal('gapFill' in hk, false);
  assert.equal('slopeGrid' in hk, false);
});

test('a filled patch in a lightly filled block is marked and gets the wider range: the pit 430 m south-east of the summit', () => {
  // Going north to south along x = 0.281 km in 15.6 m steps: the finer data, then a patch equal
  // to the 30 m model about 77 m lower, then the finer data again.
  const x = 0.28125;
  const col = (y) => hma.elevationAt(x, y);
  near(col(-0.3125), 8477, 0.01);
  near(col(-0.328125), 8400, 0.01);
  near(col(-0.375), 8403, 0.01);
  near(col(-0.390625), 8464.25, 0.01);
  for (const y of [-0.328125, -0.34375, -0.359375, -0.375]) near(col(y), glo.elevationAt(x, y), 0.3, `the patch is the 30 m model at y=${y}`);
  assert.ok(col(-0.3125) - col(-0.328125) > 75, 'a step of over 75 m between neighbouring nodes');
  // Its block is the summit's: 3.5% filled, under the 5% that used to decide the mark.
  assert.equal(hma.gapShareAt(0.281, -0.328), 0.035);
  const h = hazard.terrainHazardAt(hma, 0.281, -0.328);
  near(h.elevM, 8400.85, 0.01);
  near(h.elevRangeM.max - h.elevRangeM.min, 244, 1e-9); // was 8,381-8,419 m
  assert.equal(h.gapFill.share, 0.035);
  assert.equal(h.gapFill.filledNearby, true);
  assert.match(h.gapFill.note, /Up to 3\.5% of the terrain nodes in the most filled block within 91 m of this point are filled from the 30 m model/); // was null
  assert.match(h.gapFill.note, /Such a step is not on the mountain; it reads as a cliff or a pit/);
  assert.match(gapShareText(hma, 0.281, -0.328), /filled terrain: about 3\.5%/); // the 3D cursor text; was null
  // A 150 m sight line across the pit: the terrain "blocks" it, and that is not called settled.
  const los = lineOfSight(hma, [0.28125, -0.36], [0.28125, -0.21]);
  assert.equal(los.visible, false);
  near(los.minClearanceM, -43.1, 0.1);
  assert.equal(losSummary(los, 19).state, 'blocked', 'the defect: the pit wall settled the line at +/-19 m');
  assert.equal(los.gapFill.crossesFilled, true);
  const la = losAllowance(hma, los);
  assert.equal(la.settleM, 122);
  assert.notEqual(losSummary(los, la.settleM, { allowanceNote: la.note }).state, 'blocked');
});

test('a 264 m step between neighbouring nodes at a filled patch sits in a block under 5% and is marked', () => {
  // x = 3.000 km, y = 0.953 km: one node on the finer data, the next 15.6 m east on a filled patch.
  const c = 1344, r = 1091;
  const p = hma.gridToKm(c, r), q = hma.gridToKm(c + 1, r);
  near(p.x, 3, 1e-9); near(p.y, 0.953125, 1e-9);
  assert.equal(hma.elevationAtGrid(c, r) - hma.elevationAtGrid(c + 1, r), 264.25);
  assert.ok(Math.abs(glo.elevationAt(p.x, p.y) - glo.elevationAt(q.x, q.y)) < 20, 'the 30 m model has no such step there');
  const share = hma.gapShareAt(3, 0.953);
  assert.ok(share > 0 && share < GAP_SHARE_NOTABLE, String(share));
  const h = hazard.terrainHazardAt(hma, 3, 0.953);
  assert.ok(h.slopeDeg > 70, 'the step reads as a 70 degree slope on the averaged grid');
  assert.equal(h.fallConsequence.class, 'very-high');
  assert.equal(h.gapFill.filledNearby, true); // was: note null
  assert.ok(h.gapFill.note);
  near(h.elevRangeM.max - h.elevRangeM.min, 244, 1e-9); // was +/-19 m
  assert.match(SEAM_NOTE, /tens of metres, in places over 200 m/);
});

test('line of sight on the finer grid: a result is settled only against the 30 m allowance, and the note says why', () => {
  const made = { visible: false, reason: 'terrain obstructs', blockedAt: { x: 1, y: -1, distKm: 1.4, terrainM: 8000, rayM: 7950 }, minClearanceM: -50, distKm: 4 };
  assert.equal(losSummary(made, hma.elevUncertainty.plusMinusM).state, 'blocked');
  assert.equal(losSummary(made, losAllowance(hma, made).settleM).state, 'unsettled');

  // The reviewed case: the obstruction is a filled patch, and the most filled block on the line is 4.6%.
  const los = lineOfSight(hma, [2.701, 0.700], [3.450, 1.104]);
  near(los.minClearanceM, -94.2, 0.1);
  assert.equal(los.gapFill.maxShare, 0.046);
  assert.equal(los.gapFill.crossesNotable, false);
  assert.equal(los.gapFill.crossesFilled, true);
  assert.equal(losSummary(los, 19).state, 'blocked', 'what the +/-19 m figure alone would say');
  const la = losAllowance(hma, los);
  assert.deepEqual([la.heightsM, la.settleM, la.widened, la.crossesFilled], [19, 122, true, true]);
  const sum = losSummary(los, la.settleM, { allowanceNote: la.note });
  assert.equal(sum.state, 'unsettled');
  assert.equal(sum.tag, 'Not settled');
  assert.match(sum.headline, /crosses the straight line by 94 m, less than the \u00b1122 m elevation allowance/);
  const note = sum.facts.find((f) => f.label === 'Lowest clearance').note;
  assert.equal(note, 'weighed against \u00b1122 m, the 30 m model\u2019s allowance: the finer grid\u2019s \u00b119 m comes from one summit comparison and is not a measured accuracy, and the line crosses blocks that hold terrain filled from the 30 m model (most filled block 4.6%)');
  assert.doesNotMatch(note, /^terrain heights are/);

  // Camp 1 to Camp 2: the two grids differ by about 2 m at the obstruction. The one-point figure
  // alone had turned "Not settled" (30 m file) into "Blocked" (finer file).
  const poly = routePolylineKm(southCol, everest);
  const c1 = poly.find((w) => w.id === 'c1'), c2 = poly.find((w) => w.id === 'c2');
  const fine = lineOfSight(hma, c1, c2), coarse = lineOfSight(glo, c1, c2);
  near(fine.minClearanceM, -25.1, 0.1);
  near(coarse.minClearanceM, -22.9, 0.1);
  assert.equal(losSummary(fine, 19).state, 'blocked', 'the defect: settled on the one-point figure');
  const laF = losAllowance(hma, fine), laC = losAllowance(glo, coarse);
  assert.equal(losSummary(fine, laF.settleM, { allowanceNote: laF.note }).state, 'unsettled');
  assert.equal(losSummary(coarse, laC.settleM, { allowanceNote: laC.note }).state, 'unsettled');
  // A line over no filled block is still weighed against the wider figure, for the first reason only.
  const clean = losAllowance(hma, { gapFill: { crossesFilled: false, maxShare: 0 } });
  assert.equal(clean.settleM, 122);
  assert.equal(clean.note, 'weighed against \u00b1122 m, the 30 m model\u2019s allowance: the finer grid\u2019s \u00b119 m comes from one summit comparison and is not a measured accuracy');
  // 30 m files: the terrain's own allowance and the plain note, as before.
  assert.deepEqual(laC, { heightsM: 122, settleM: 122, widened: false, crossesFilled: false, note: null });
  assert.deepEqual(losAllowance(k2, lineOfSight(k2, [0, 0], [1, 1])), { heightsM: 93, settleM: 93, widened: false, crossesFilled: false, note: null });
  assert.equal(losSummary(coarse, 122).facts.find((f) => f.label === 'Lowest clearance').note, 'terrain heights are \u00b1122 m');
});

test('the finer grid against the 30 m model away from the summit: the recorded check is what the data gives', () => {
  // Every third node in blocks with no filled node within 100 m; slope classes from the 30 m model.
  const cls = { gentle: [0, 0], mid: [0, 0], steep: [0, 0] };
  for (let r = 4; r < hma.rows - 4; r += 3) {
    for (let c = 4; c < hma.cols - 4; c += 3) {
      const p = hma.gridToKm(c, r);
      if (hma.gapShareNear(p.x, p.y, 0.1) > 0) continue;
      const s = glo.slopeDegAt(p.x, p.y);
      const k = s < 10 ? 'gentle' : (s > 40 ? 'steep' : 'mid');
      cls[k][0]++;
      if (Math.abs(hma.elevationAtGrid(c, r) - glo.elevationAt(p.x, p.y)) > 19) cls[k][1]++;
    }
  }
  const share = (k) => cls[k][1] / cls[k][0];
  near(share('gentle'), 0.013, 0.003);
  near(share('mid'), 0.042, 0.004);
  near(share('steep'), 0.305, 0.01);
  const f = flagsFor(hma).find((x) => x.startsWith('Check against the 30 m model'));
  assert.match(f, /more than 19 m at about 1% of nodes on ground under 10 degrees, 4% between 10 and 40 degrees and 30% over 40 degrees/);
  assert.match(f, /does not show which model is wrong/);
  assert.match(f, /\u00b119 m is not a supported bound away from the summit/);
  // Only the file it was measured on carries the sentence.
  assert.ok(!flagsFor(glo).some((x) => x.startsWith('Check against')));
});

// ---------- cost: nothing grows with the node count ----------

test('mesh step: chosen from the grid size so the triangle count stays where it is for 1,152 nodes', () => {
  assert.equal(meshStepFor(glo), 2);
  assert.equal(meshStepFor(k2), 2);
  assert.equal(meshStepFor(hma), 4);
  assert.equal(meshStepFor(glo, 3), 3); // software WebGL
  assert.equal(meshStepFor(k2, 3), 3);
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
  for (const t of [glo, k2]) {
    const sg = hazard.slopeGridFor(t);
    assert.equal(sg.grid, t);
    assert.deepEqual([sg.factor, sg.averaged, sg.baselineMatches], [1, false, true]);
    assert.equal(hazard.basisFor(t), hazard.BASIS);
    assert.equal(hazard.limitsFor(t), hazard.LIMITS);
  }
  const sg = hazard.slopeGridFor(hma);
  assert.deepEqual([sg.factor, sg.averaged, sg.baselineMatches], [2, true, true]);
  // The averaged grid keeps its parent's filled share (it used to divide the parent's count by its own nodes: 6.7%).
  near(sg.grid.gapFill.overallShare, 0.0167, 0.0001);
  assert.equal(sg.grid.gapFill.overallShare, hma.gapFill.overallShare);
  assert.match(flagsFor(sg.grid).join(' '), /Gap filling: 1\.7% of the grid nodes/);
  assert.equal(sg.grid.cols, 1153);
  near(sg.grid.spacingM, 31.25, 1e-9);
  near(sg.grid.spacingM, glo.spacingM, 0.05, 'the same baseline as the 30 m Everest grid');
  assert.equal(hazard.slopeGridFor(hma), sg, 'made once for a terrain');
  assert.equal(hazard.basisFor(hma), 'geometry-only, 16 m terrain averaged to 30 m cells (slope over 30-60 m as on the 30 m peaks; classes not directly comparable with theirs), not an avalanche forecast');
  const lim = hazard.limitsFor(hma);
  assert.equal(lim.cannotSee, hazard.LIMITS.cannotSee);
  assert.ok(lim.other.some((l) => /averaged to 30 m cells/.test(l) && /Only that baseline is matched: the classes are not the 30 m model\u2019s, and are not directly comparable with peaks on 30 m terrain/.test(l)));
  assert.ok(!lim.other.some((l) => /thresholds mean the same thing|close to, not identical with|still sharper than the 30 m model/.test(l)), 'the withdrawn wording is gone');
  assert.ok(lim.other.some((l) => /every section and point in or beside a block that holds filled nodes is marked/.test(l) && /steps cannot be left out of the figures/.test(l)));
  assert.ok(lim.other.some((l) => /^Elevations are DEM values with an allowance/.test(l) && /can be 100 m or more low on steep ground/.test(l)));
  assert.ok(lim.other.some((l) => /filled from the 30 m model \(1\.7% of the grid\)/.test(l)));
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
  assert.equal(roHma.releaseCells, 385558);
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
    assert.equal(s.gapFill.crossesNotable, false);
  }
  assert.equal('comparableWith30m' in res.slopeGrid, false);
  const merged = hazard.mergeWithRouteHazards(res, southCol.sections);
  assert.equal(merged.basis, res.basis);
  assert.equal(merged.limits, res.limits);
  assert.equal(merged.combinedScore, null);
  // Ascent is summed on the finer grid at its own spacing, not on the averaged one.
  near(res.sections.reduce((a, s) => a + s.ascentM, 0), profileAlong(hma, poly).ascentM, 1e-6);
  // The whole-route figures, old terrain against new (recorded 2026-12-29; see the task report).
  const total = (r, f) => { let k = 0, n = 0; for (const s of r.sections) { k += f(s) * s.samples; n += s.samples; } return k / n; };
  const old = hazard.hazardAlongRoute(glo, poly, opts);
  near(total(old, (s) => s.slopeDeg.mean), 21.0, 0.05);
  near(total(res, (s) => s.slopeDeg.mean), 22.1, 0.05);
  near(total(hazard.hazardAlongRoute(hma, poly, { ...opts, nativeSlope: true }), (s) => s.slopeDeg.mean), 22.6, 0.05);
});

test('Everest, section by section: mean slope on the averaged grid against the 30 m model, and the limits say what this shows', () => {
  // Recorded 2026-12-30: [section, 30 m model, finer grid averaged, marked as filled terrain].
  const table = {
    'everest-south-col': [
      ['khumbu-icefall', 17.5, 17.7, true], ['western-cwm', 11.3, 11.4, true], ['lhotse-face-lower', 19.6, 19.7, false],
      ['lhotse-face-upper', 32.4, 35.1, false], ['south-col-to-balcony', 28.7, 28.0, false], ['balcony-to-south-summit', 34.5, 43.8, true],
      ['south-summit-to-hillary-step', 38.4, 50.4, true], ['hillary-step-to-summit', 42.5, 42.2, true],
    ],
    'everest-north-col': [
      ['bc-to-interim', 24.3, 24.6, true], ['interim-to-abc', 18.5, 19.2, true], ['abc-to-north-col', 13.3, 14.2, true],
      ['north-col-to-c2', 33.4, 35.7, true], ['c2-to-c3', 36.9, 37.3, true], ['c3-to-first-step', 35.5, 36.5, true],
      ['first-to-second-step', 22.6, 30.6, false], ['second-to-third-step', 28.2, 42.2, false], ['third-step-to-summit', 21.6, 31.1, true],
    ],
  };
  const big = [], small = [];
  for (const route of [southCol, northCol]) {
    const poly = routePolylineKm(route, everest);
    const opts = { sections: route.sections, windFromDeg: 270 };
    const fine = hazard.hazardAlongRoute(hma, poly, opts), coarse = hazard.hazardAlongRoute(glo, poly, opts);
    assert.deepEqual(fine.sections.map((s) => s.sectionId), table[route.id].map((t) => t[0]));
    fine.sections.forEach((s, i) => {
      const [id, g, f, filled] = table[route.id][i];
      near(coarse.sections[i].slopeDeg.mean, g, 0.06, `${id} on the 30 m model`);
      near(s.slopeDeg.mean, f, 0.06, `${id} on the averaged finer grid`);
      assert.equal(s.gapFill.crossesFilled, filled, `${id} marked as filled terrain`);
      const d = s.slopeDeg.mean - coarse.sections[i].slopeDeg.mean;
      (Math.abs(d) >= 5 ? big : small).push({ id, d, filled });
    });
  }
  // What the limits text says, tied to the table: five sections 8 to 14 degrees steeper, three of
  // them marked as filled terrain, every other section within 3 degrees.
  assert.deepEqual(big.map((b) => b.id), ['balcony-to-south-summit', 'south-summit-to-hillary-step', 'first-to-second-step', 'second-to-third-step', 'third-step-to-summit']);
  for (const b of big) assert.ok(b.d >= 7.95 && b.d <= 14.05, `${b.id} ${b.d.toFixed(2)}`);
  assert.equal(big.filter((b) => b.filled).length, 3);
  for (const x of small) assert.ok(Math.abs(x.d) < 3, `${x.id} ${x.d.toFixed(2)}`);
  const text = hazard.limitsFor(hma).other.find((l) => /Only that baseline is matched/.test(l));
  assert.match(text, /five sections above about 8,300 m read 8 to 14 degrees steeper in mean slope than on the 30 m model/);
  assert.match(text, /Three of the five are marked as filled terrain, so part of the difference there may be steps at filled patches rather than sharper data/);
  assert.match(text, /Every other section is within 3 degrees/);
  for (const route of [southCol, northCol]) {
    for (const [id] of table[route.id].filter((t) => Math.abs(t[2] - t[1]) >= 5)) {
      const from = route.waypoints.find((w) => w.id === route.sections.find((s) => s.id === id).from);
      assert.ok((from.altM?.typical ?? from.altM) > 8300, `${id} starts above 8,300 m`);
    }
  }
  // A synthetic finer grid carries no measured sentence: nothing was measured on it.
  const synth = synthGrid((x) => 5000 + x * 300, { source: 'synthetic HMA_DEM8m' });
  assert.ok(!hazard.limitsFor(synth).other.some((l) => /Measured on this peak/.test(l)));
});

test('the 3D caption says how coarse the drawn surface is, for either grid', () => {
  assert.equal(meshSpacingNote(hma, 4), 'The surface in this picture is drawn from every 4th grid point, about 63 m apart, so its shape is coarser than the 16 m grid. Heights, ranges, profiles, hazard figures and lines of sight are worked out on the full 16 m grid, not on the drawn surface.');
  assert.match(meshSpacingNote(hma, 6), /every 6th grid point, about 94 m apart/);
  assert.match(meshSpacingNote(k2, 2), /every 2nd grid point, about 63 m apart, so its shape is coarser than the 30 m grid/);
  assert.match(meshSpacingNote(glo, 3), /every 3rd grid point, about 94 m apart/);
  assert.equal(meshSpacingNote(hma, 1), null);
  assert.equal(meshSpacingNote(hma, null), null);
});

// ---------- 30 m peaks: unchanged ----------

test('K2 (30 m): every recorded output is what it was before the finer Everest grid was added', () => {
  const fixture = readJson('tests/fixtures/k2-glo30-baseline.json');
  const now = terrainSnapshot(k2, readJson('data/routes/k2-abruzzi.json'), k2peak);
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
