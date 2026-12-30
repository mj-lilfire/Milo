// Where a camp that is not mapped is put on the mapped line of its route: the first point, going up, where the
// 30 m terrain (GLO-30) reaches its typical height. An estimate, never a mapped or surveyed position.
//   node tools/derive_positions.mjs                          every "first reaches" point against the stored one
//   node tools/derive_positions.mjs <route> <camp> <typical> the point for another height, e.g. annapurna-north-face c1 5000
// It prints and writes nothing. Change a typical height in data/routes and the camp's lat, lon and positionDerived with it.
import { fileURLToPath } from 'node:url';
import { peaks, readJson, loadGlo30Terrain } from '../tests/helpers/terrain-files.js';
import { toLocalKm, KM_PER_DEG_LAT, KM_PER_DEG_LON_EQ } from '../core/routes.js';

/** { lat, lon, groundM, stretchM, toLowM, toHighM, ends } or null when the line never reaches the height. */
export function deriveOnLine(route, peak, terrain, altM, stepKm = 0.01) {
  let line = route.routeLine.points.map(([lat, lon]) => toLocalKm(lat, lon, peak.lat, peak.lon));
  if (Math.hypot(line[0].x, line[0].y) < Math.hypot(line.at(-1).x, line.at(-1).y)) line = line.reverse(); // lowest end first
  const at = [];
  let s = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], d = Math.hypot(b.x - a.x, b.y - a.y);
    for (let q = Math.ceil(s / stepKm - 1e-9) * stepKm; q < s + d; q += stepKm) { const t = d > 0 ? (q - s) / d : 0, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t; at.push({ s: q, x, y, z: terrain.elevationAt(x, y) }); }
    s += d;
  }
  const k = at.findIndex((p) => p.z >= altM.typical);
  if (k < 0) return null;
  const inside = (p) => p.z >= altM.min && p.z <= altM.max;
  // The point can stand a step outside a range that ends at the typical figure.
  let lo = k, hi = k;
  while (lo > 0 && inside(at[lo - 1])) lo--;
  while (hi < at.length - 1 && inside(at[hi + 1])) hi++;
  const ll = (p) => [peak.lat + p.y / KM_PER_DEG_LAT, peak.lon + p.x / (Math.cos((peak.lat * Math.PI) / 180) * KM_PER_DEG_LON_EQ)].map((v) => Number(v.toFixed(6)));
  const m = (a, b) => Math.round((at[b].s - at[a].s) * 1000);
  const [lat, lon] = ll(at[k]);
  return { lat, lon, groundM: at[k].z, stretchM: m(lo, hi), toLowM: m(lo, k), toHighM: m(k, hi), ends: [ll(at[lo]), ll(at[hi])] };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [only, camp, typical] = process.argv.slice(2);
  for (const peak of peaks) for (const id of peak.routes) {
    if (only && only !== id) continue;
    const route = readJson(`data/routes/${id}.json`), terrain = loadGlo30Terrain(peak.id);
    for (const w of route.waypoints) {
      if (!/first reaches|first point/.test(w.positionDerived?.method ?? '') || (camp && camp !== w.id)) continue;
      const altM = { ...w.altM, ...(typical ? { typical: Number(typical) } : {}) };
      const p = deriveOnLine(route, peak, terrain, altM);
      const q = p && toLocalKm(p.lat, p.lon, w.lat, w.lon);
      console.log(id, w.id, `${altM.typical} m`, JSON.stringify(p), p ? `${Math.round(Math.hypot(q.x, q.y) * 1000)} m from the stored point` : 'not reached');
    }
  }
}
