// How far a peak's finer terrain file and its 30 m file disagree on measured ground.
//
//   node tools/terrain_disagreement.mjs            print the figures
//   node tools/terrain_disagreement.mjs --write    write them to data/peaks.json (terrainCheck)
//
// For every node of terrain/hma/<id>.bin that the fill mask marks as measured (code 0) and that
// has a height in terrain/<id>.bin, the absolute difference |finer - 30 m| is taken, with the 30 m
// height read bilinearly at the node. The 95th percentile (nearest rank) is recorded for the nodes
// within RADIUS_KM of the listed summit, over all of them and by slope class (slope of the 30 m
// model: a central difference over two cells), and beside it for the whole tile. The app's allowance
// uses the near sample: that is the ground the routes are on, it is steeper than the valleys that
// make up most of a tile, and the two models differ there by up to twice as much.
// The finer heights are used as the app uses them, vertical shift included. This compares two models
// with each other. It says nothing about which is right and it is not a measured accuracy.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createTerrain } from '../core/terrain.js';

const ROOT = new URL('../', import.meta.url);
const buf = (rel) => { const b = fs.readFileSync(new URL(rel, ROOT)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const json = (rel) => JSON.parse(fs.readFileSync(new URL(rel, ROOT), 'utf8'));

export const SLOPE_CLASSES = Object.freeze([
  { key: 'under10', from: 0, to: 10 }, { key: '10to40', from: 10, to: 40 }, { key: 'over40', from: 40, to: 91 },
]);

export const RADIUS_KM = 5;

/** { p95M, nodes, tileP95M, tileNodes, overShare(limitM), bySlope } for one peak; null when it has no finer file with a mask. */
export function disagreementFor(id) {
  if (!fs.existsSync(new URL(`terrain/hma/${id}.json`, ROOT)) || !fs.existsSync(new URL(`terrain/hma/${id}.fill.bin`, ROOT))) return null;
  const fineMeta = json(`terrain/hma/${id}.json`);
  const fine = createTerrain(fineMeta, buf(`terrain/hma/${id}.bin`));
  const mask = new Uint8Array(buf(`terrain/hma/${id}.fill.bin`));
  const coarse = createTerrain(json(`terrain/${id}.json`), buf(`terrain/${id}.bin`));
  // Counted in 0.1 m bins: the grids store quarter metres, so nothing is lost that is reported.
  const BINS = 20000;
  const make = () => ({ n: 0, h: new Uint32Array(BINS) });
  const tile = make(), all = make(), by = SLOPE_CLASSES.map(make);
  for (let r = 0; r < fine.rows; r++) {
    for (let c = 0; c < fine.cols; c++) {
      if (mask[r * fine.cols + c] !== 0) continue;
      const p = fine.gridToKm(c, r);
      const z = coarse.elevationAt(p.x, p.y);
      if (!Number.isFinite(z)) continue;
      const bin = Math.min(BINS - 1, Math.round(Math.abs(fine.elevationAtGrid(c, r) - z) * 10));
      tile.n++; tile.h[bin]++;
      if (Math.hypot(p.x, p.y) > RADIUS_KM) continue;
      const s = coarse.slopeDegAt(p.x, p.y);
      all.n++; all.h[bin]++;
      const k = by[SLOPE_CLASSES.findIndex((q) => s >= q.from && s < q.to)];
      k.n++; k.h[bin]++;
    }
  }
  const pick = (d, q) => {
    if (!d.n) return null;
    const rank = Math.ceil(q * d.n);
    let seen = 0;
    for (let i = 0; i < BINS; i++) { seen += d.h[i]; if (seen >= rank) return i / 10; }
    return null;
  };
  return {
    p95M: pick(all, 0.95), medianM: pick(all, 0.5), nodes: all.n, radiusKm: RADIUS_KM, tileP95M: pick(tile, 0.95), tileNodes: tile.n,
    overShare: (m) => all.h.reduce((a, v, i) => a + (i / 10 > m ? v : 0), 0) / all.n,
    bySlope: Object.fromEntries(SLOPE_CLASSES.map((q, i) => [q.key, { p95M: pick(by[i], 0.95), nodes: by[i].n }])),
  };
}

const BASIS = (id) => `95th percentile of |finer - 30 m| over every measured node (fill mask 0) of terrain/hma/${id}.bin against terrain/${id}.bin within ${RADIUS_KM} km of the listed summit (tileP95M: the same over the whole tile); slope classes by the slope of the 30 m model, in degrees. Two terrain models compared with each other: not a measured accuracy. Made by tools/terrain_disagreement.mjs.`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = new URL('data/peaks.json', ROOT);
  const text = fs.readFileSync(file, 'utf8');
  const peaks = JSON.parse(text);
  for (const p of peaks) {
    const d = disagreementFor(p.id);
    if (!d) { console.log(`${p.id}: no finer file with a mask`); continue; }
    console.log(`${p.id}: p95 ${d.p95M} m within ${RADIUS_KM} km (tile ${d.tileP95M} m), median ${d.medianM} m, ${d.nodes} nodes, over 4 m ${(d.overShare(4) * 100).toFixed(1)}%, over 20 m ${(d.overShare(20) * 100).toFixed(1)}%; ${JSON.stringify(d.bySlope)}`);
    p.terrainCheck = { p95M: d.p95M, medianM: d.medianM, nodes: d.nodes, radiusKm: d.radiusKm, tileP95M: d.tileP95M, tileNodes: d.tileNodes, bySlope: d.bySlope, basis: BASIS(p.id), checkedOn: '2026-12-30' };
  }
  if (process.argv.includes('--write')) fs.writeFileSync(file, `${JSON.stringify(peaks, null, 2)}\n`);
}
