// Terrain reader for the shared terrain contract (<peakId>.json + <peakId>.bin).
// Local frame: kilometres, x = east, y = north, origin at the summit position listed in
// data/peaks.json (meta.lat0/lon0; not the highest DEM cell); elevation in metres.
// Grid samples are treated as nodes: col 0 sits exactly on x0Km, the last col on x1Km,
// row 0 on y1Km (north edge), the last row on y0Km. The contract does not say node versus
// cell-centre; terrain/everest.json declares node registration. See FLAGS.

// Notes that hold for every terrain file. Wording that depends on the grid (its spacing, its
// source, gap filling) comes from flagsFor(terrain) and terrainWording(terrain), which read the
// file's own metadata; nothing here names one resolution for all peaks.
export const FLAGS = [
  'Grid registration assumed node-based (col 0 = x0Km, last col = x1Km), as terrain/everest.json declares. A terrain file built with cell centres would be read half a cell off (about 15 m on a 30 m grid).',
  'Grid spacing differs between terrain files: Copernicus GLO-30 files are about 30 m; a finer file states its own spacing and source. Slopes are averages over one to two grid cells and understate short steep steps.',
  'profileAlong ascent/descent sums are estimates from sampled terrain along straight polyline legs, not the climbed line. They grow with finer sampling, so sums from grids of different spacing are not comparable.',
  'profileAlong ascentRangeM/descentRangeM widen the sums by the elevation allowance. min is the least climb (or drop) of any line that stays within the allowance of every sample. max adds twice the allowance for each sustained climb (or drop) that survives the allowance, at least once: it assumes the DEM error changes slowly along the line, which is a modelling choice, not a measured property. Neither end is a confidence bound.',
  'Elevations are DEM estimates. On steep ground and sharp summits a 30 m radar surface model reads low, by 100 m or more in places (terrain_data_ue5.md: GLO-30 is a surface model with slope-dependent error). terrain.elevUncertainty and elevRangeAt carry the allowance; it comes from one unverified summit comparison per terrain file, not from a validated error model and not from a measured accuracy.',
  'lineOfSight is geometric only (terrain surface plus Earth curvature, no refraction, no diffraction); it is not a radio coverage prediction.',
  'Gap-fill blocks: where a terrain file carries gapFilledShareGrid, the share is per block of the grid (about 750 m on the Everest file), not per point. A point in a block with a share above zero may or may not sit on filled nodes. Because the file does not record which nodes are filled, every block with a share above zero is treated as filled terrain: it is marked, and heights in it carry the fill model\u2019s allowance.',
];

const KM_PER_DEG_LON = 111.32; // project coordinate convention
const KM_PER_DEG_LAT = 110.95;
const EARTH_RADIUS_KM = 6371; // general geodesy value, not from the research notes

// Allowance used when a terrain file carries no demError figure. Unsourced placeholder of
// the same order as the Everest summit comparison in terrain/everest.json.
const DEFAULT_ELEV_UNCERTAINTY_M = 150;

// Radius searched for the highest node around the summit position; the same 1.5 km that
// tools/build_terrain.py uses for demError.demMaxMinusTrueM.
const SUMMIT_SEARCH_KM = 1.5;

// A block of the gap map counts as filled terrain when ANY of its nodes come from the fill
// model (share above zero): it is marked in the views and takes the fill model's elevation
// allowance. The file gives a share per block, not a mask per node, so a point in such a block
// cannot be shown to sit on the finer data; filled patches meet the finer data at steps of tens
// to hundreds of metres, and one in six filled nodes lies in a block under 5%.
export const isFilledShare = (share) => share > 0;

// Share at or above which a block is described as heavily filled. Descriptive only: it adds a
// figure to the wording and decides nothing. A display threshold chosen for this tool.
export const GAP_SHARE_NOTABLE = 0.05;

// How far around a point the gap map is read, in grid cells: bilinear heights use the four
// nodes around the point, so a block edge within one cell can put a filled node under it.
const GAP_NEAR_CELLS = 1;

const ALLOWANCE_NOTE = 'Indicative allowance, not a confidence interval and not a measured accuracy. The DEM mostly reads low on steep ground and sharp summits (true height above elevM); on gentle valley ground the error is usually a few tens of metres. Individual points can be worse than the allowance.';

// Elevation uncertainty for a terrain file. The rule is the one tools/build_terrain.py writes
// into meta.demError: the grid value at the summit position minus the surveyed height, and the
// highest node within 1.5 km minus the surveyed height; the allowance is the larger of the
// two, rounded up. A file without demError (the finer hma/ files) gets the same two
// differences computed here from its own grid, when the caller supplies the listed summit
// height (opts.trueSummitElevM, from data/peaks.json).
function elevUncertaintyFrom(meta, computed = null) {
  const d = meta.demError?.demMinusTrueM;
  const d2 = meta.demError?.demMaxMinusTrueM;
  const seen = [d, d2].filter(Number.isFinite).map(Math.abs);
  if (seen.length > 0) {
    return {
      plusMinusM: Math.ceil(Math.max(...seen)),
      demMinusTrueAtSummitM: Number.isFinite(d) ? d : null,
      demMaxMinusTrueM: Number.isFinite(d2) ? d2 : null,
      rule: 'file',
      basis: 'largest DEM-minus-surveyed difference recorded in the terrain file (summit check, one point)',
      verified: false,
      note: ALLOWANCE_NOTE,
    };
  }
  if (computed) {
    return {
      plusMinusM: Math.ceil(Math.max(Math.abs(computed.atOriginM), Math.abs(computed.maxM))),
      demMinusTrueAtSummitM: computed.atOriginM,
      demMaxMinusTrueM: computed.maxM,
      rule: 'grid',
      basis: 'largest DEM-minus-listed difference at the summit, computed from this grid by the same rule as the 30 m files (summit check, one point); not a measured accuracy',
      verified: false,
      note: ALLOWANCE_NOTE,
    };
  }
  return {
    plusMinusM: DEFAULT_ELEV_UNCERTAINTY_M,
    demMinusTrueAtSummitM: null,
    demMaxMinusTrueM: null,
    rule: 'default',
    basis: 'no DEM error figure in the terrain file; unsourced default allowance',
    verified: false,
    note: ALLOWANCE_NOTE,
  };
}

// The same text can reach a file through a tool that read UTF-8 as Latin-1 ("Â©" for "©").
const fixText = (v) => (typeof v === 'string' ? v.replace(/\u00c2(?=[\u00a0-\u00bf])/g, '') : null);

// What the terrain file says about where its heights come from. sourceKind is read from the
// file's own source text; nothing is assumed for a file that names neither product.
function describeSource(meta) {
  const src = String(meta.source ?? '');
  const hma = /\bHMA\b|HMA_DEM|High Mountain Asia/i.test(src);
  const glo = /GLO-30/i.test(src);
  const sourceKind = hma ? (glo ? 'hma8m-glo30-fill' : 'hma8m') : (glo ? 'glo30' : 'unknown');
  const sourceLabel = {
    'hma8m-glo30-fill': 'NASA High Mountain Asia 8 m DEM, resampled, gaps filled from Copernicus GLO-30',
    hma8m: 'NASA High Mountain Asia 8 m DEM, resampled',
    glo30: 'Copernicus GLO-30',
    unknown: 'source not stated in a form this tool recognises',
  }[sourceKind];
  const credits = [];
  const citation = fixText(meta.citation), attribution = fixText(meta.attribution);
  if (citation) credits.push({ label: 'Citation', text: citation });
  if (attribution) credits.push({ label: 'Attribution', text: attribution });
  return { sourceKind, sourceLabel, credits, citation, attribution };
}

// 31.3 m GLO-30 grids are called "30 m", as the product is; any other spacing is rounded.
const nominalSpacingM = (spacingM) => (Math.abs(spacingM - 30) <= 6 ? 30 : Math.round(spacingM));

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

/**
 * opts.trueSummitElevM: listed summit height (data/peaks.json), used only when the file has no
 *   demError, to compute the allowance from the grid by the same rule.
 * opts.gapFillMeta: the terrain JSON of the model the gaps were filled from (its demError gives
 *   the allowance used in gap-filled blocks).
 * opts.elevUncertainty: taken as it is (coarsenTerrain passes its parent's).
 * opts.gapOverallShare: the filled share of the grid this one was made from (coarsenTerrain).
 */
export function createTerrain(meta, arrayBuffer, opts = {}) {
  const { cols, rows, x0Km, x1Km, y0Km, y1Km } = meta;
  if (!(Number.isInteger(cols) && Number.isInteger(rows) && cols >= 2 && rows >= 2)) {
    throw new RangeError('terrain meta needs integer cols and rows >= 2');
  }
  if (!(x1Km > x0Km && y1Km > y0Km)) throw new RangeError('terrain meta needs x1Km > x0Km and y1Km > y0Km');
  const elevScale = meta.elevScale ?? 4;
  const data = readUint16LE(arrayBuffer, cols * rows);
  const cellXKm = (x1Km - x0Km) / (cols - 1);
  const cellYKm = (y1Km - y0Km) / (rows - 1);
  const spacingM = (cellXKm + cellYKm) / 2 * 1000;
  const nominalM = nominalSpacingM(spacingM);
  const src = describeSource(meta);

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

  // Highest node within SUMMIT_SEARCH_KM of the origin (the listed summit position).
  function highestNear(radiusKm) {
    let best = -Infinity, bc = 0, br = 0;
    const c0 = Math.max(0, Math.floor((-radiusKm - x0Km) / cellXKm)), c1 = Math.min(cols - 1, Math.ceil((radiusKm - x0Km) / cellXKm));
    const r0 = Math.max(0, Math.floor((y1Km - radiusKm) / cellYKm)), r1 = Math.min(rows - 1, Math.ceil((y1Km + radiusKm) / cellYKm));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const x = x0Km + c * cellXKm, y = y1Km - r * cellYKm;
        if (x * x + y * y > radiusKm * radiusKm) continue;
        const v = data[r * cols + c];
        if (v > best) { best = v; bc = c; br = r; }
      }
    }
    if (best === -Infinity) return null;
    const p = gridToKm(bc, br);
    return { elevM: best / elevScale, xKm: p.x, yKm: p.y, offsetM: Math.hypot(p.x, p.y) * 1000 };
  }

  let computed = null;
  const trueM = opts.trueSummitElevM;
  if (!opts.elevUncertainty && !meta.demError && Number.isFinite(trueM) && inBounds(0, 0)) {
    const top = highestNear(SUMMIT_SEARCH_KM);
    computed = { atOriginM: elevationAt(0, 0) - trueM, maxM: (top ? top.elevM : elevationAt(0, 0)) - trueM, listedM: trueM };
  }
  const elevUncertainty = opts.elevUncertainty ?? elevUncertaintyFrom(meta, computed);

  // ---- gap filling (finer files only): share of each block's nodes taken from the fill model
  const g = meta.gapFilledShareGrid;
  const gapOk = g && Number.isInteger(g.size) && g.size > 0 && Array.isArray(g.values) && g.values.length === g.size
    && g.values.every((row) => Array.isArray(row) && row.length === g.size);
  let gapFill = null, blockOfCol = null, blockOfRow = null;
  if (gapOk) {
    // Blocks are runs of node indices, cut as the exporter cuts them (hma_web_export.py:
    // linspace(0, n, size + 1) truncated to integers); row 0 is north, as in the grid.
    const table = (n) => {
      const t = new Uint16Array(n);
      for (let j = 0; j < g.size; j++) {
        const a = Math.trunc(j * n / g.size), b = j === g.size - 1 ? n : Math.trunc((j + 1) * n / g.size);
        for (let i = a; i < b; i++) t[i] = j;
      }
      return t;
    };
    blockOfCol = table(cols); blockOfRow = table(rows);
    const fillU = opts.gapFillMeta ? elevUncertaintyFrom(opts.gapFillMeta) : null;
    const flat = g.values.flat();
    gapFill = {
      size: g.size,
      blockKm: (x1Km - x0Km) / g.size,
      // A grid made from another (coarsenTerrain) keeps its parent's share: the count in the
      // file is of the parent's nodes, not of this grid's.
      overallShare: Number.isFinite(opts.gapOverallShare) || opts.gapOverallShare === null ? opts.gapOverallShare
        : (Number.isFinite(meta.gapFilledCells) ? meta.gapFilledCells / (cols * rows)
          : (Number.isFinite(meta.hmaCoverageFraction) ? 1 - meta.hmaCoverageFraction : null)),
      maxShare: Math.max(...flat),
      // Blocks with any filled node: these are marked and take the fill allowance.
      filledBlocks: flat.filter(isFilledShare).length,
      notableShare: GAP_SHARE_NOTABLE,
      notableBlocks: flat.filter((v) => v >= GAP_SHARE_NOTABLE).length,
      fillSource: 'Copernicus GLO-30',
      // Allowance used in every block with a share above zero: the fill model's own figure, or
      // the unsourced default when its file was not supplied.
      fillAllowanceM: Math.max(elevUncertainty.plusMinusM, fillU ? fillU.plusMinusM : DEFAULT_ELEV_UNCERTAINTY_M),
      fillAllowanceBasis: fillU && fillU.rule === 'file'
        ? 'summit check recorded in the 30 m terrain file the gaps were filled from'
        : 'the 30 m file the gaps were filled from was not read; unsourced default allowance',
    };
  }

  // Share (0..1) of the nodes in the block around the point that come from the fill model;
  // 0 for a file with no gap map, NaN outside the terrain. Per block, not per point.
  function gapShareAt(xKm, yKm) {
    if (!inBounds(xKm, yKm)) return NaN;
    if (!gapFill) return 0;
    const c = Math.min(cols - 1, Math.max(0, Math.round((xKm - x0Km) / cellXKm)));
    const r = Math.min(rows - 1, Math.max(0, Math.round((y1Km - yKm) / cellYKm)));
    return g.values[blockOfRow[r]][blockOfCol[c]];
  }

  // Largest block share within marginKm of the point (the blocks under the corners of a square
  // around it). The margin is far smaller than a block, so the corners and the centre see every
  // block the square touches. 0 for a file with no gap map, NaN outside the terrain.
  function gapShareNear(xKm, yKm, marginKm = GAP_NEAR_CELLS * Math.max(cellXKm, cellYKm)) {
    if (!inBounds(xKm, yKm)) return NaN;
    if (!gapFill) return 0;
    let best = gapShareAt(xKm, yKm);
    for (const dx of [-marginKm, marginKm]) {
      for (const dy of [-marginKm, marginKm]) {
        const s = gapShareAt(Math.min(x1Km, Math.max(x0Km, xKm + dx)), Math.min(y1Km, Math.max(y0Km, yKm + dy)));
        if (s > best) best = s;
      }
    }
    return best;
  }

  // Allowance at a point: the terrain's own, or the fill model's wherever a block at or beside
  // the point holds any filled node (the file does not say which nodes those are).
  function elevAllowanceAt(xKm, yKm) {
    return gapFill && isFilledShare(gapShareNear(xKm, yKm)) ? gapFill.fillAllowanceM : elevUncertainty.plusMinusM;
  }

  // elevM with the allowance applied; null outside the terrain.
  function elevRangeAt(xKm, yKm) {
    const e = elevationAt(xKm, yKm);
    if (!Number.isFinite(e)) return null;
    const pm = elevAllowanceAt(xKm, yKm);
    return { min: e - pm, max: e + pm };
  }

  const verticalShift = Number.isFinite(meta.verticalOffsetAppliedM)
    ? { appliedM: meta.verticalOffsetAppliedM, method: fixText(meta.verticalOffsetMethod), datum: fixText(meta.verticalDatum) }
    : null;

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
    spacingM, nominalM, ...src, gapFill, verticalShift,
    // Set by coarsenTerrain on the grid it makes: the factor and the grid it was made from.
    coarsenedFrom: opts.coarsenedFrom ?? null,
    gapFillMeta: opts.gapFillMeta ?? null,
    inBounds, kmToGrid, gridToKm, elevationAtGrid, elevationAt, elevRangeAt, elevAllowanceAt, gapShareAt, gapShareNear, gradientAt,
    slopeDegAt, aspectDegAt, normalAt, latLonToKm, highestNear,
  };
}

/**
 * A grid of every factor-th node of the terrain, each the weighted mean of the nodes within one
 * coarse cell of it (tent weights, so the value is close to an area mean over the coarse cell).
 * Used so that slope on a fine grid is taken over the same baseline as on a 30 m grid. Returns
 * null when the grid does not divide evenly; factor 1 returns the terrain itself.
 */
export function coarsenTerrain(terrain, factor) {
  if (!(Number.isInteger(factor) && factor >= 1)) throw new RangeError('factor must be an integer >= 1');
  if (factor === 1) return terrain;
  const { cols, rows, data } = terrain;
  if ((cols - 1) % factor !== 0 || (rows - 1) % factor !== 0) return null;
  const mc = (cols - 1) / factor + 1, mr = (rows - 1) / factor + 1;
  // Separable tent filter: along rows of the fine grid first, then along columns.
  const tmp = new Float32Array(mc * rows);
  for (let r = 0; r < rows; r++) {
    for (let i = 0; i < mc; i++) {
      const c = i * factor;
      let sum = 0, w = 0;
      for (let k = -factor + 1; k < factor; k++) {
        const cc = c + k;
        if (cc < 0 || cc >= cols) continue;
        const wt = factor - Math.abs(k);
        sum += data[r * cols + cc] * wt; w += wt;
      }
      tmp[r * mc + i] = sum / w;
    }
  }
  const out = new Uint16Array(mc * mr);
  for (let j = 0; j < mr; j++) {
    const r = j * factor;
    for (let i = 0; i < mc; i++) {
      let sum = 0, w = 0;
      for (let k = -factor + 1; k < factor; k++) {
        const rr = r + k;
        if (rr < 0 || rr >= rows) continue;
        const wt = factor - Math.abs(k);
        sum += tmp[rr * mc + i] * wt; w += wt;
      }
      out[j * mc + i] = Math.round(sum / w);
    }
  }
  return createTerrain({ ...terrain.meta, cols: mc, rows: mr, elevScale: terrain.elevScale }, out, {
    elevUncertainty: terrain.elevUncertainty,
    gapFillMeta: terrain.gapFillMeta,
    ...(terrain.gapFill ? { gapOverallShare: terrain.gapFill.overallShare } : {}),
    coarsenedFrom: { factor, spacingM: terrain.spacingM, cols, rows },
  });
}

/** Mesh decimation step that keeps the triangle count near a 1152-node grid at the base step. */
export function meshStepFor(terrain, baseStep = 2, referenceNodes = 1152) {
  if (!(Number.isInteger(baseStep) && baseStep >= 1)) throw new RangeError('baseStep must be an integer >= 1');
  const n = Math.max(terrain.cols, terrain.rows);
  return Math.max(baseStep, Math.ceil(baseStep * (n - 1) / referenceNodes - 1e-9));
}

/**
 * One caption line for a 3D view that draws every step-th node: the drawn surface is coarser
 * than the grid, the computed figures are not. null when every node is drawn or step is unknown.
 */
export function meshSpacingNote(terrain, step) {
  if (!(Number.isInteger(step) && step > 1) || !Number.isFinite(terrain?.spacingM)) return null;
  const n = Number.isFinite(terrain.nominalM) ? terrain.nominalM : Math.round(terrain.spacingM);
  const ord = step === 2 ? '2nd' : (step === 3 ? '3rd' : `${step}th`);
  return `The surface in this picture is drawn from every ${ord} grid point, about ${Math.round(terrain.spacingM * step)} m apart, so its shape is coarser than the ${n} m grid. Heights, ranges, profiles, hazard figures and lines of sight are worked out on the full ${n} m grid, not on the drawn surface.`;
}

// Largest side of the texture a 3D view packs the grid's normals into. 2,048 is the smallest
// limit a WebGL 2 device may have, so a 2,305-node grid is resampled to it (0.89 of its detail)
// and is never refused by the GPU.
export const NORMAL_TEX_MAX = 2048;

/** Side of the normal texture for a grid: its own size up to the cap. */
export function normalTextureSize(nodes, cap = NORMAL_TEX_MAX) {
  return Math.max(2, Math.min(nodes, Math.floor(cap)));
}

/**
 * How a polyline (one or more points) sits on the gap-fill map: the largest block share met,
 * how much of the line lies in or beside blocks that hold any filled node (filledKm,
 * crossesFilled: these take the fill allowance and are marked), and how much lies in heavily
 * filled blocks (notableKm, crossesNotable: descriptive). Sampled every sixteenth of a block.
 * All zero for a file with no gap map.
 */
export function gapShareAlong(terrain, polylineKm) {
  const pts = polylineKm.map(toPoint);
  const out = { maxShare: 0, filledKm: 0, notableKm: 0, totalKm: 0, crossesFilled: false, crossesNotable: false };
  for (let i = 1; i < pts.length; i++) out.totalKm += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  if (!terrain?.gapFill || pts.length === 0) return out;
  const stepKm = terrain.gapFill.blockKm / 16;
  const near = (x, y) => (terrain.gapShareNear ? terrain.gapShareNear(x, y) : terrain.gapShareAt(x, y));
  const visit = (x, y, lenKm) => {
    const s = near(x, y);
    if (!Number.isFinite(s)) return;
    if (s > out.maxShare) out.maxShare = s;
    if (isFilledShare(s)) { out.filledKm += lenKm; out.crossesFilled = true; }
    if (s >= GAP_SHARE_NOTABLE) out.notableKm += lenKm;
  };
  // Leg ends are read as well as the stretches between them, so a short line is not missed.
  for (const p of pts) visit(p.x, p.y, 0);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const legKm = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.max(1, Math.ceil(legKm / stepKm));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      visit(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, legKm / n);
    }
  }
  out.crossesNotable = out.notableKm > 0 || out.maxShare >= GAP_SHARE_NOTABLE;
  return out;
}

// Whole per cent from 10% up; one decimal below, where a whole number would hide the figure.
const pct = (share) => (share >= 0.1 || share === 0 ? `${Math.round(share * 100)}%` : `${(share * 100).toFixed(1)}%`);
const m1 = (v) => (Math.round(v * 10) / 10).toLocaleString('en-GB');

// Checks recorded against a named terrain file (id and source kind). Measured 2026-12-30 on
// terrain/hma/everest.* against terrain/everest.*; tests/terrain-hma.test.js repeats the
// measurement, so the sentence cannot drift from the data.
const RECORDED_CHECKS = {
  'everest|hma8m-glo30-fill': 'Check against the 30 m model, away from the summit: in blocks with no filled nodes the two models differ by more than 19 m at about 1% of nodes on ground under 10 degrees, 4% between 10 and 40 degrees and 30% over 40 degrees (slope from the 30 m model). This does not show which model is wrong there; it shows that \u00b119 m is not a supported bound away from the summit, on steep ground least of all.',
};

// What a filled patch does to the figures around it. The sizes are from the Everest trial file:
// the patch 430 m south-east of the summit sits 77 m below the finer data beside it, and steps
// over 200 m between neighbouring nodes were measured in review (tests/terrain-hma.test.js).
export const SEAM_NOTE = 'A filled patch can meet the finer data at a step of tens of metres, in places over 200 m, between neighbouring nodes. Such a step is not on the mountain; it reads as a cliff or a pit, and slope, fall, runout and line-of-sight figures beside it can come from it.';

/**
 * "Up to 3.5% of the terrain nodes here are filled from the 30 m model ..." for any share above
 * zero (finer terrain files only); null when no node of the block is filled.
 */
export function gapNote(terrain, share, what = 'here') {
  if (!terrain?.gapFill || !isFilledShare(share)) return null;
  return `Up to ${pct(share)} of the terrain nodes ${what} are filled from the 30 m model (${terrain.gapFill.fillSource}), `
    + `where the finer data has gaps. The file does not record which nodes, so heights there carry the 30 m model\u2019s \u00b1${terrain.gapFill.fillAllowanceM} m allowance. ${SEAM_NOTE}`;
}

/**
 * The allowance a line-of-sight result is weighed against, and why.
 *   heightsM: the terrain's own allowance (what a single height is shown with).
 *   settleM:  a blockage or clearance smaller than this is reported as not settled.
 * On a 30 m file the two are the same. On a finer file whose allowance was computed from its
 * own grid at one point (rule 'grid'), a result is only called settled against the fill
 * model's larger allowance: one summit comparison, on data shifted by a constant, is not
 * enough to turn "not settled" into "blocked" or "not blocked". A cautious default for the
 * trial, to be revisited when the finer grid has an independent check.
 */
export function losAllowance(terrain, los = null) {
  const heightsM = terrain?.elevUncertainty?.plusMinusM ?? 0;
  const gf = terrain?.gapFill ?? null;
  const onePoint = terrain?.elevUncertainty?.rule === 'grid';
  const wide = gf ? gf.fillAllowanceM : DEFAULT_ELEV_UNCERTAINTY_M;
  const crossesFilled = Boolean(los?.gapFill?.crossesFilled);
  if (!onePoint && !crossesFilled) return { heightsM, settleM: heightsM, widened: false, crossesFilled: false, note: null };
  const settleM = Math.max(heightsM, wide);
  const parts = [];
  if (onePoint) parts.push(`the finer grid\u2019s \u00b1${heightsM} m comes from one summit comparison and is not a measured accuracy`);
  if (crossesFilled) parts.push(`the line crosses blocks that hold terrain filled from the 30 m model (most filled block ${pct(los.gapFill.maxShare)})`);
  return {
    heightsM, settleM, widened: settleM > heightsM, crossesFilled,
    note: `weighed against \u00b1${settleM} m, the 30 m model\u2019s allowance: ${parts.join(', and ')}`,
  };
}

/**
 * Plain-English wording for a terrain, all read from its own metadata. Every view that names
 * the terrain takes its words from here, so two grids side by side are each described truly.
 */
export function terrainWording(terrain) {
  const n = terrain.nominalM;
  const fine = terrain.sourceKind === 'hma8m' || terrain.sourceKind === 'hma8m-glo30-fill';
  const pm = terrain.elevUncertainty.plusMinusM;
  const gf = terrain.gapFill;
  const allowance = gf
    ? `\u00b1${pm} m allowance from one summit comparison, not a measured accuracy; \u00b1${gf.fillAllowanceM} m in every block of about ${Math.round(gf.blockKm * 1000)} m that holds nodes filled from the 30 m model`
    : `\u00b1${pm} m allowance`;
  const allowanceShort = fine
    ? `\u00b1${pm} m from one summit check, not a measured accuracy${gf ? `; \u00b1${gf.fillAllowanceM} m in blocks with filled gaps` : ''}`
    : `\u00b1${pm} m allowance`;
  const sourceShort = { glo30: 'Copernicus GLO-30', hma8m: 'NASA High Mountain Asia 8 m data', 'hma8m-glo30-fill': 'NASA High Mountain Asia 8 m data' }[terrain.sourceKind] ?? null;
  return {
    spacingM: terrain.spacingM,
    nominalM: n,
    grid: `${n} m`, // "30 m", "16 m"
    terrainShort: `${n} m terrain`,
    modelShort: `${n} m elevation model`,
    // One line for a caption: grid, source, how heights should be read.
    caption: `${n} m elevation model${sourceShort ? ` (${sourceShort}${gf ? ', gaps filled from the 30 m model' : ''})` : ''} \u00b7 heights are estimates (${allowanceShort})`,
    sourceShort,
    // Point slope is a central difference: one cell each side, so one to two cells of baseline.
    slopeBaseline: `${n}\u2013${2 * n} m`,
    allowance,
    fine,
  };
}

/**
 * Notes about one terrain file, read from its metadata: spacing, source, the single-constant
 * vertical shift, gap filling and the allowance. The general notes are in FLAGS.
 */
export function flagsFor(terrain) {
  const w = terrainWording(terrain);
  const u = terrain.elevUncertainty;
  const out = [];
  out.push(`Source DEM: ${terrain.sourceLabel}. Grid spacing ${m1(terrain.spacingM)} m. Slopes are averages over ${w.slopeBaseline} and understate short steep steps.`);
  if (terrain.sourceKind === 'hma8m' || terrain.sourceKind === 'hma8m-glo30-fill') {
    out.push(`The ${w.grid} grid is the 8 m data averaged down, not 8 m detail. Other peaks in this tool are on the 30 m model, so slopes, ascent sums and lines of sight on this peak are not directly comparable with theirs.`);
  }
  if (terrain.verticalShift) {
    out.push(`Vertical reference: every height from the finer data was shifted by one constant, ${terrain.verticalShift.appliedM >= 0 ? '+' : ''}${terrain.verticalShift.appliedM} m, to sit on the 30 m model\u2019s reference${terrain.verticalShift.method ? ` (${terrain.verticalShift.method})` : ''}. One constant for the whole area, not a geoid model; the shift itself has an error that was not measured.`);
  }
  if (terrain.gapFill) {
    const gf = terrain.gapFill;
    out.push(`Gap filling: ${gf.overallShare === null ? 'some' : pct(gf.overallShare)} of the grid nodes come from the 30 m model (${gf.fillSource}) where the finer data has gaps or was rejected, mostly on steep walls. The share is known per block of about ${Math.round(gf.blockKm * 1000)} m, not per node: ${gf.filledBlocks} of ${gf.size * gf.size} blocks hold filled nodes (${gf.notableBlocks} of them at or above ${Math.round(gf.notableShare * 100)}%, the most filled is ${pct(gf.maxShare)}). Because the file does not record which nodes are filled, every one of those blocks is marked as filled terrain and heights in it carry the 30 m allowance of \u00b1${gf.fillAllowanceM} m (${gf.fillAllowanceBasis}). ${SEAM_NOTE} The shares in the file are rounded to 0.1%, so a block shown as unfilled can still hold a single filled node.`);
  }
  const check = RECORDED_CHECKS[`${terrain.meta?.id}|${terrain.sourceKind}`];
  if (check && terrain.elevUncertainty.rule === 'grid') out.push(check);
  if (terrain.elevUncertainty.rule === 'grid') {
    const la = losAllowance(terrain);
    out.push(`Lines of sight: a result is called blocked or not blocked only when it clears \u00b1${la.settleM} m${la.widened ? ', the 30 m model\u2019s allowance, not the finer grid\u2019s \u00b1' + la.heightsM + ' m' : ''}. One summit comparison is not enough to settle a sight line elsewhere on the grid.`);
  }
  if (u.rule === 'grid') {
    out.push(`Elevation allowance \u00b1${u.plusMinusM} m: the listed summit height against this grid at the summit position (${m1(u.demMinusTrueAtSummitM)} m) and at the highest node within 1.5 km (${m1(u.demMaxMinusTrueM)} m), the same one-point rule as the 30 m files. It is not a measured accuracy of the grid: one point, on data that was shifted by a constant. Errors elsewhere, on steep ground above all, can be larger${terrain.gapFill ? '; filled nodes are the 30 m model\u2019s heights, which read low on steep ground and sharp summits, by 100 m or more in places' : ''}.`);
  } else if (u.rule === 'file') {
    out.push(`Elevation allowance \u00b1${u.plusMinusM} m: ${u.basis}. Not a measured accuracy. On steep ground and sharp summits the 30 m model reads low, by 100 m or more in places.`);
  } else {
    out.push(`Elevation allowance \u00b1${u.plusMinusM} m: ${u.basis}.`);
  }
  return out;
}

// Least ascent and descent of any elevation line that stays within +/- pm of every value in
// elevs, and how many separate climbs and drops such a line still has. The level is moved
// only when the band forces it; starting at the top of the band costs the least ascent and
// starting at the bottom the least descent.
// pms holds the allowance of each sample (it is larger in gap-filled blocks).
function withinAllowance(elevs, pms) {
  const pass = (startHigh) => {
    let c = elevs[0] + (startHigh ? pms[0] : -pms[0]);
    let up = 0, down = 0, runsUp = 0, runsDown = 0, dir = 0;
    for (let i = 0; i < elevs.length; i++) {
      const e = elevs[i], pm = pms[i];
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
  const pms = [];
  let elevPmMax = elevPm;
  const push = (x, y, vertexIndex) => {
    const e = terrain.elevationAt(x, y);
    const ok = Number.isFinite(e);
    const pm = ok && terrain.elevAllowanceAt ? terrain.elevAllowanceAt(x, y) : elevPm;
    pms.push(pm);
    if (ok && pm > elevPmMax) elevPmMax = pm;
    samples.push({
      distKm: dist, x, y,
      elevM: ok ? e : null,
      elevRangeM: ok ? { min: e - pm, max: e + pm } : null,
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
      const w = withinAllowance(samples.slice(i, j + 1).map((q) => q.elevM), pms.slice(i, j + 1));
      band ??= { minAscentM: 0, minDescentM: 0, climbs: 0, drops: 0 };
      for (const k of Object.keys(band)) band[k] += w[k];
    }
    i = j + 1;
  }
  const words = terrain.elevUncertainty && Number.isFinite(terrain.nominalM) ? terrainWording(terrain) : null;
  const gap = terrain.gapFill ? gapShareAlong(terrain, pts) : null;
  const allowanceText = elevPmMax > elevPm ? `+/- ${elevPm} m elevation allowance (+/- ${elevPmMax} m in blocks that hold gap-filled nodes)` : `+/- ${elevPm} m elevation allowance`;
  return {
    samples,
    totalDistKm: dist,
    surfaceDistKm: surfaceKm,
    ascentM, descentM,
    ascentRangeM: band && { min: Math.min(band.minAscentM, ascentM), max: ascentM + 2 * elevPmMax * Math.max(1, band.climbs) },
    descentRangeM: band && { min: Math.min(band.minDescentM, descentM), max: descentM + 2 * elevPmMax * Math.max(1, band.drops) },
    elevAllowanceM: elevPm,
    elevAllowanceMaxM: elevPmMax,
    rangeBasis: band && `${allowanceText} at every sample: min is the least a line inside that band can climb or drop; max adds twice the allowance per sustained climb (${band.climbs}) or drop (${band.drops}), at least once. Indicative, not a confidence bound.`,
    outOfBounds,
    stepKm,
    elevUncertainty: terrain.elevUncertainty ?? null,
    // Where the line crosses blocks that hold nodes filled from the 30 m model (finer files only; else null).
    gapFill: gap ? { ...gap, note: gapNote(terrain, gap.maxShare, 'in the most filled block this line crosses') } : null,
    uncertainty: `Estimate from about ${words ? words.terrainShort : '30 m terrain'} along straight polyline legs. Ascent and descent sums change with stepKm and with DEM noise, and gaps where samples fall outside the terrain are skipped. Treat totals as indicative. ${words?.fine ? `Sample elevations are DEM values with an allowance that is not a measured accuracy${gap ? '; where they are filled from the 30 m model they can be 100 m or more low on steep ground' : ''}` : 'Sample elevations are DEM values that can be 100 m or more low on steep ground'}; see elevRangeM and elevUncertainty.`,
  };
}

// Geometric line of sight between two points standing heightM above the surface.
// Terrain between them is lowered by the Earth-curvature bulge d1*d2/(2R); no refraction.
export function lineOfSight(terrain, a, b, opts = {}) {
  const A = toPoint(a), B = toPoint(b);
  const hA = opts.heightAM ?? A.heightM ?? 1.7;
  const hB = opts.heightBM ?? B.heightM ?? 1.7;
  const stepKm = opts.stepKm ?? Math.min(terrain.cellXKm, terrain.cellYKm) / 2;
  const basis = `geometric, about ${Number.isFinite(terrain.nominalM) ? terrain.nominalM : 30} m terrain surface, no refraction or diffraction`;
  const gap = terrain.gapFill ? gapShareAlong(terrain, [A, B]) : null;
  const gapFill = gap ? { ...gap, note: gapNote(terrain, gap.maxShare, 'in the most filled block this line crosses') } : null;
  const zA = terrain.elevationAt(A.x, A.y), zB = terrain.elevationAt(B.x, B.y);
  if (!Number.isFinite(zA) || !Number.isFinite(zB)) {
    return { visible: null, reason: 'endpoint outside terrain', blockedAt: null, minClearanceM: null, distKm: null, basis, ...(gapFill ? { gapFill } : {}) };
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
    // Finer files only: how much of the path lies over blocks filled from the 30 m model.
    ...(gapFill ? { gapFill } : {}),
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
