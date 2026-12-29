// Terrain reader for the shared terrain contract (<peakId>.json + <peakId>.bin).
// Local frame: kilometres, x = east, y = north, origin at the summit position listed in
// data/peaks.json (meta.lat0/lon0; not the highest DEM cell); elevation in metres.
// Grid samples are treated as nodes: col 0 sits exactly on x0Km, the last col on x1Km,
// row 0 on y1Km (north edge), the last row on y0Km. The contract does not say node versus
// cell-centre; terrain/everest.json declares node registration. See FLAGS.

export const FLAGS = [
  'Grid registration assumed node-based (col 0 = x0Km, last col = x1Km), as terrain/everest.json declares. A terrain file built with cell centres would be read half a cell (about 15 m) off.',
  'Source DEM is about 30 m (terrain_data_ue5.md, global DEM section; figures unverified at source). Slopes are averages over 30-60 m and understate short steep steps.',
  'profileAlong ascent/descent sums are estimates from sampled 30 m terrain along straight polyline legs, not the climbed line.',
  'profileAlong ascentRangeM/descentRangeM widen the sums by the elevation allowance. min is the least climb (or drop) of any line that stays within the allowance of every sample. max adds twice the allowance for each sustained climb (or drop) that survives the allowance, at least once: it assumes the DEM error changes slowly along the line, which is a modelling choice, not a measured property. Neither end is a confidence bound.',
  'Elevations are DEM estimates. On steep ground and sharp summits the DEM reads low, by 100 m or more in places (terrain_data_ue5.md: GLO-30 is a surface model with slope-dependent error). terrain.elevUncertainty and elevRangeAt carry the allowance; it comes from one unverified summit comparison per terrain file, not from a validated error model.',
  'lineOfSight is geometric only (terrain surface plus Earth curvature, no refraction, no diffraction); it is not a radio coverage prediction.',
];

const KM_PER_DEG_LON = 111.32; // project coordinate convention
const KM_PER_DEG_LAT = 110.95;
const EARTH_RADIUS_KM = 6371; // general geodesy value, not from the research notes

// Allowance used when a terrain file carries no demError figure. Unsourced placeholder of
// the same order as the Everest summit comparison in terrain/everest.json.
const DEFAULT_ELEV_UNCERTAINTY_M = 150;

// Elevation uncertainty for a terrain file, from meta.demError (written by
// tools/build_terrain.py: DEM value at the summit position minus the surveyed height).
function elevUncertaintyFrom(meta) {
  const d = meta.demError?.demMinusTrueM;
  const d2 = meta.demError?.demMaxMinusTrueM;
  const seen = [d, d2].filter(Number.isFinite).map(Math.abs);
  const fromFile = seen.length > 0;
  const plusMinusM = fromFile ? Math.ceil(Math.max(...seen)) : DEFAULT_ELEV_UNCERTAINTY_M;
  return {
    plusMinusM,
    demMinusTrueAtSummitM: Number.isFinite(d) ? d : null,
    basis: fromFile
      ? 'largest DEM-minus-surveyed difference recorded in the terrain file (summit check, one point)'
      : 'no DEM error figure in the terrain file; unsourced default allowance',
    verified: false,
    note: 'Indicative allowance, not a confidence interval. The DEM mostly reads low on steep ground and sharp summits (true height above elevM); on gentle valley ground the error is usually a few tens of metres. Individual points can be worse than the allowance.',
  };
}

const PLATFORM_LE = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;

function readUint16LE(source, count) {
  let buffer, byteOffset, byteLength;
  if (source instanceof ArrayBuffer) {
    buffer = source; byteOffset = 0; byteLength = source.byteLength;
  } else if (ArrayBuffer.isView(source)) {
    ({ buffer, byteOffset, byteLength } = source);
  } else {
    throw new TypeError('terrain data must be an ArrayBuffer or a typed-array view');
  }
  if (byteLength !== count * 2) {
    throw new RangeError(`terrain data is ${byteLength} bytes, expected ${count * 2} (cols*rows*2)`);
  }
  // Zero-copy only when the platform is little-endian and the view is 2-byte aligned.
  if (PLATFORM_LE && byteOffset % 2 === 0) return new Uint16Array(buffer, byteOffset, count);
  const view = new DataView(buffer, byteOffset, byteLength);
  const out = new Uint16Array(count);
  for (let i = 0; i < count; i++) out[i] = view.getUint16(i * 2, true);
  return out;
}

export function toPoint(p) {
  if (Array.isArray(p)) return { x: p[0], y: p[1] };
  if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) return p;
  if (p && Number.isFinite(p.xKm) && Number.isFinite(p.yKm)) return { ...p, x: p.xKm, y: p.yKm };
  throw new TypeError('point must be [xKm, yKm], {x, y} or {xKm, yKm}');
}

export function createTerrain(meta, arrayBuffer) {
  const { cols, rows, x0Km, x1Km, y0Km, y1Km } = meta;
  if (!(Number.isInteger(cols) && Number.isInteger(rows) && cols >= 2 && rows >= 2)) {
    throw new RangeError('terrain meta needs integer cols and rows >= 2');
  }
  if (!(x1Km > x0Km && y1Km > y0Km)) throw new RangeError('terrain meta needs x1Km > x0Km and y1Km > y0Km');
  const elevScale = meta.elevScale ?? 4;
  const data = readUint16LE(arrayBuffer, cols * rows);
  const cellXKm = (x1Km - x0Km) / (cols - 1);
  const cellYKm = (y1Km - y0Km) / (rows - 1);
  const elevUncertainty = elevUncertaintyFrom(meta);

  const inBounds = (xKm, yKm) => xKm >= x0Km && xKm <= x1Km && yKm >= y0Km && yKm <= y1Km;
  const kmToGrid = (xKm, yKm) => ({ col: (xKm - x0Km) / cellXKm, row: (y1Km - yKm) / cellYKm });
  const gridToKm = (col, row) => ({ x: x0Km + col * cellXKm, y: y1Km - row * cellYKm });
  const elevationAtGrid = (col, row) => data[row * cols + col] / elevScale;

  function elevationAt(xKm, yKm) {
    if (!inBounds(xKm, yKm)) return NaN;
    const gc = (xKm - x0Km) / cellXKm;
    const gr = (y1Km - yKm) / cellYKm;
    const c0 = Math.min(Math.floor(gc), cols - 2);
    const r0 = Math.min(Math.floor(gr), rows - 2);
    const fc = gc - c0;
    const fr = gr - r0;
    const i = r0 * cols + c0;
    const top = data[i] * (1 - fc) + data[i + 1] * fc;
    const bottom = data[i + cols] * (1 - fc) + data[i + cols + 1] * fc;
    return (top * (1 - fr) + bottom * fr) / elevScale;
  }

  // elevM with the terrain-wide allowance applied; null outside the terrain.
  function elevRangeAt(xKm, yKm) {
    const e = elevationAt(xKm, yKm);
    if (!Number.isFinite(e)) return null;
    return { min: e - elevUncertainty.plusMinusM, max: e + elevUncertainty.plusMinusM };
  }

  // Central difference over one cell each side, one-sided at the edges. Returns dz/dx and
  // dz/dy as dimensionless rise over run (metres per metre).
  function gradientAt(xKm, yKm) {
    if (!inBounds(xKm, yKm)) return null;
    const xa = Math.max(x0Km, xKm - cellXKm), xb = Math.min(x1Km, xKm + cellXKm);
    const ya = Math.max(y0Km, yKm - cellYKm), yb = Math.min(y1Km, yKm + cellYKm);
    return {
      dzdx: (elevationAt(xb, yKm) - elevationAt(xa, yKm)) / ((xb - xa) * 1000),
      dzdy: (elevationAt(xKm, yb) - elevationAt(xKm, ya)) / ((yb - ya) * 1000),
    };
  }

  function slopeDegAt(xKm, yKm) {
    const g = gradientAt(xKm, yKm);
    return g ? Math.atan(Math.hypot(g.dzdx, g.dzdy)) * 180 / Math.PI : NaN;
  }

  // Compass bearing the slope faces (downhill direction): 0 = north, 90 = east.
  // null on flat ground, NaN out of bounds.
  function aspectDegAt(xKm, yKm) {
    const g = gradientAt(xKm, yKm);
    if (!g) return NaN;
    if (Math.hypot(g.dzdx, g.dzdy) < 1e-9) return null;
    return (Math.atan2(-g.dzdx, -g.dzdy) * 180 / Math.PI + 360) % 360;
  }

  // Unit surface normal as { x: east, y: north, z: up }.
  function normalAt(xKm, yKm) {
    const g = gradientAt(xKm, yKm);
    if (!g) return null;
    const len = Math.hypot(g.dzdx, g.dzdy, 1);
    return { x: -g.dzdx / len, y: -g.dzdy / len, z: 1 / len };
  }

  function latLonToKm(lat, lon) {
    return {
      x: (lon - meta.lon0) * Math.cos(meta.lat0 * Math.PI / 180) * KM_PER_DEG_LON,
      y: (lat - meta.lat0) * KM_PER_DEG_LAT,
    };
  }

  return {
    meta, cols, rows, x0Km, x1Km, y0Km, y1Km, cellXKm, cellYKm, elevScale, data,
    elevUncertainty,
    inBounds, kmToGrid, gridToKm, elevationAtGrid, elevationAt, elevRangeAt, gradientAt,
    slopeDegAt, aspectDegAt, normalAt, latLonToKm,
  };
}

// Least ascent and descent of any elevation line that stays within +/- pm of every value in
// elevs, and how many separate climbs and drops such a line still has. The level is moved
// only when the band forces it; starting at the top of the band costs the least ascent and
// starting at the bottom the least descent.
function withinAllowance(elevs, pm) {
  const pass = (startHigh) => {
    let c = elevs[0] + (startHigh ? pm : -pm);
    let up = 0, down = 0, runsUp = 0, runsDown = 0, dir = 0;
    for (const e of elevs) {
      if (c < e - pm) { up += e - pm - c; c = e - pm; if (dir !== 1) { runsUp++; dir = 1; } }
      else if (c > e + pm) { down += c - (e + pm); c = e + pm; if (dir !== -1) { runsDown++; dir = -1; } }
    }
    return { up, down, runsUp, runsDown };
  };
  const hi = pass(true), lo = pass(false);
  return { minAscentM: hi.up, climbs: hi.runsUp, minDescentM: lo.down, drops: lo.runsDown };
}

// Samples the polyline every stepKm (leg ends are always sampled). gradeDeg is the signed
// along-track angle to the next sample (positive = uphill in travel direction);
// terrainSlopeDeg is the steepness of the ground itself regardless of travel direction.
// ascentM/descentM are the plain DEM sums; ascentRangeM/descentRangeM ({min, max}, null when
// no two neighbouring samples have data) show what the elevation allowance does to them.
export function profileAlong(terrain, polylineKm, stepKm = Math.min(terrain.cellXKm, terrain.cellYKm)) {
  if (!(stepKm > 0)) throw new RangeError('stepKm must be > 0');
  const pts = polylineKm.map(toPoint);
  const samples = [];
  let dist = 0;
  const elevPm = terrain.elevUncertainty?.plusMinusM ?? DEFAULT_ELEV_UNCERTAINTY_M;
  const push = (x, y, vertexIndex) => {
    const e = terrain.elevationAt(x, y);
    const ok = Number.isFinite(e);
    samples.push({
      distKm: dist, x, y,
      elevM: ok ? e : null,
      elevRangeM: ok ? { min: e - elevPm, max: e + elevPm } : null,
      terrainSlopeDeg: ok ? terrain.slopeDegAt(x, y) : null,
      gradeDeg: null,
      vertexIndex,
    });
  };
  if (pts.length) push(pts[0].x, pts[0].y, 0);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const legKm = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.max(1, Math.ceil(legKm / stepKm - 1e-9));
    const start = dist;
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      dist = start + legKm * t;
      push(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, k === n ? i : null);
    }
  }
  let ascentM = 0, descentM = 0, surfaceKm = 0, outOfBounds = 0;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i], next = samples[i + 1];
    if (s.elevM === null) outOfBounds++;
    if (!next || s.elevM === null || next.elevM === null) continue;
    const dz = next.elevM - s.elevM;
    const run = (next.distKm - s.distKm) * 1000;
    if (run > 0) s.gradeDeg = Math.atan2(dz, run) * 180 / Math.PI;
    if (dz > 0) ascentM += dz; else descentM -= dz;
    surfaceKm += Math.hypot(run, dz) / 1000;
  }
  // Each unbroken stretch of in-bounds samples is treated on its own, as the sums above do.
  let band = null;
  for (let i = 0; i < samples.length;) {
    if (samples[i].elevM === null) { i++; continue; }
    let j = i;
    while (j + 1 < samples.length && samples[j + 1].elevM !== null) j++;
    if (j > i) {
      const w = withinAllowance(samples.slice(i, j + 1).map((q) => q.elevM), elevPm);
      band ??= { minAscentM: 0, minDescentM: 0, climbs: 0, drops: 0 };
      for (const k of Object.keys(band)) band[k] += w[k];
    }
    i = j + 1;
  }
  return {
    samples,
    totalDistKm: dist,
    surfaceDistKm: surfaceKm,
    ascentM, descentM,
    ascentRangeM: band && { min: Math.min(band.minAscentM, ascentM), max: ascentM + 2 * elevPm * Math.max(1, band.climbs) },
    descentRangeM: band && { min: Math.min(band.minDescentM, descentM), max: descentM + 2 * elevPm * Math.max(1, band.drops) },
    elevAllowanceM: elevPm,
    rangeBasis: band && `+/- ${elevPm} m elevation allowance at every sample: min is the least a line inside that band can climb or drop; max adds twice the allowance per sustained climb (${band.climbs}) or drop (${band.drops}), at least once. Indicative, not a confidence bound.`,
    outOfBounds,
    stepKm,
    elevUncertainty: terrain.elevUncertainty ?? null,
    uncertainty: 'Estimate from about 30 m terrain along straight polyline legs. Ascent and descent sums change with stepKm and with DEM noise, and gaps where samples fall outside the terrain are skipped. Treat totals as indicative. Sample elevations are DEM values that can be 100 m or more low on steep ground; see elevRangeM and elevUncertainty.',
  };
}

// Geometric line of sight between two points standing heightM above the surface.
// Terrain between them is lowered by the Earth-curvature bulge d1*d2/(2R); no refraction.
export function lineOfSight(terrain, a, b, opts = {}) {
  const A = toPoint(a), B = toPoint(b);
  const hA = opts.heightAM ?? A.heightM ?? 1.7;
  const hB = opts.heightBM ?? B.heightM ?? 1.7;
  const stepKm = opts.stepKm ?? Math.min(terrain.cellXKm, terrain.cellYKm) / 2;
  const basis = 'geometric, about 30 m terrain surface, no refraction or diffraction';
  const zA = terrain.elevationAt(A.x, A.y), zB = terrain.elevationAt(B.x, B.y);
  if (!Number.isFinite(zA) || !Number.isFinite(zB)) {
    return { visible: null, reason: 'endpoint outside terrain', blockedAt: null, minClearanceM: null, distKm: null, basis };
  }
  const distKm = Math.hypot(B.x - A.x, B.y - A.y);
  const eyeA = zA + hA, eyeB = zB + hB;
  const n = Math.max(1, Math.ceil(distKm / stepKm));
  let minClearanceM = Infinity, blockedAt = null, unknown = false;
  for (let k = 1; k < n; k++) {
    const t = k / n;
    const x = A.x + (B.x - A.x) * t, y = A.y + (B.y - A.y) * t;
    const ground = terrain.elevationAt(x, y);
    if (!Number.isFinite(ground)) { unknown = true; continue; }
    const d1 = distKm * t, d2 = distKm - d1;
    const bulgeM = (d1 * d2) / (2 * EARTH_RADIUS_KM) * 1000;
    const rayM = eyeA + (eyeB - eyeA) * t;
    const clearance = rayM - (ground + bulgeM);
    if (clearance < minClearanceM) {
      minClearanceM = clearance;
      if (clearance < 0) blockedAt = { x, y, distKm: d1, terrainM: ground, rayM };
    }
  }
  if (minClearanceM === Infinity) minClearanceM = null;
  return {
    // blockedAt is the worst obstruction (lowest clearance), not necessarily the first one.
    visible: blockedAt ? false : (unknown ? null : true),
    reason: blockedAt ? 'terrain obstructs' : (unknown ? 'part of the path is outside the terrain' : null),
    blockedAt, minClearanceM, distKm, basis,
  };
}

// Mesh arrays for three.js (BufferGeometry: position, normal, uv, index) without importing it.
// Output frame is three's y-up: X = east km, Y = elevation km * verticalExaggeration,
// Z = -north km. Triangles wind counter-clockwise seen from above.
export function toMeshData(terrain, { step = 1, verticalExaggeration = 1 } = {}) {
  if (!(Number.isInteger(step) && step >= 1)) throw new RangeError('step must be an integer >= 1');
  const { cols, rows } = terrain;
  const colIdx = [], rowIdx = [];
  for (let c = 0; c < cols - 1; c += step) colIdx.push(c);
  colIdx.push(cols - 1); // always keep the far edge so the mesh spans the full extent
  for (let r = 0; r < rows - 1; r += step) rowIdx.push(r);
  rowIdx.push(rows - 1);
  const mc = colIdx.length, mr = rowIdx.length;
  const positions = new Float32Array(mc * mr * 3);
  const normals = new Float32Array(mc * mr * 3);
  const uvs = new Float32Array(mc * mr * 2);
  for (let j = 0; j < mr; j++) {
    for (let i = 0; i < mc; i++) {
      const p = terrain.gridToKm(colIdx[i], rowIdx[j]);
      const k = j * mc + i;
      positions[k * 3] = p.x;
      positions[k * 3 + 1] = terrain.elevationAtGrid(colIdx[i], rowIdx[j]) / 1000 * verticalExaggeration;
      positions[k * 3 + 2] = -p.y;
      const g = terrain.gradientAt(p.x, p.y);
      const nx = -g.dzdx * verticalExaggeration, nz = g.dzdy * verticalExaggeration;
      const len = Math.hypot(nx, 1, nz);
      normals[k * 3] = nx / len;
      normals[k * 3 + 1] = 1 / len;
      normals[k * 3 + 2] = nz / len;
      uvs[k * 2] = colIdx[i] / (cols - 1);
      uvs[k * 2 + 1] = 1 - rowIdx[j] / (rows - 1);
    }
  }
  const indices = new Uint32Array((mc - 1) * (mr - 1) * 6);
  let n = 0;
  for (let j = 0; j < mr - 1; j++) {
    for (let i = 0; i < mc - 1; i++) {
      const nw = j * mc + i, ne = nw + 1, sw = nw + mc, se = sw + 1;
      indices[n++] = nw; indices[n++] = sw; indices[n++] = ne;
      indices[n++] = ne; indices[n++] = sw; indices[n++] = se;
    }
  }
  return { positions, indices, normals, uvs, cols: mc, rows: mr, units: 'km', verticalExaggeration };
}
