// Terrain reader for the shared terrain contract (<peakId>.json + <peakId>.bin).
// Local frame: kilometres, x = east, y = north, origin at the peak's lat and lon (near the
// summit, not at it: core/routes.js summitKm gives the summit) listed in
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
  'Elevations are DEM estimates. On steep ground and sharp summits a 30 m radar surface model reads low, by 100 m or more in places (terrain_data_ue5.md: GLO-30 is a surface model with slope-dependent error). terrain.elevUncertainty and elevRangeAt carry the allowance; on the 30 m files it comes from one unverified summit comparison; on a finer file it is never below the difference between the finer model and the 30 m model at 95% of measured points. Neither is a validated error model or a measured accuracy.',
  'lineOfSight is geometric only (terrain surface plus Earth curvature, no refraction, no diffraction); it is not a radio coverage prediction.',
  'Filled terrain on a finer file: where the file carries a per-node fill mask, a height, profile sample, sight-line sample or hazard cell counts as measured only when every grid node it is worked out from is measured data; otherwise it is marked as filled terrain and carries the fill model\u2019s allowance. Where the mask is missing or does not fit the grid, the older block rule is used and the page says so: every block of the gap map (about 750 m) that holds any filled node is treated as filled.',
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

// Block rule (used only when a finer file has no usable per-node fill mask): a block of the gap
// map counts as filled terrain when ANY of its nodes come from the fill model (share above
// zero). It is marked in the views and takes the fill model's elevation allowance.
export const isFilledShare = (share) => share > 0;

// Per-node fill mask (generator 2.0, <id>.fill.bin: one byte a node, row 0 north). Only 0 is
// measured data; every other value, known or not, is treated as filled or altered.
export const FILL_CODES = Object.freeze({
  0: { key: 'measured', label: 'measured 8 m data' },
  1: { key: 'fill', label: 'filled from the 30 m model, not shifted' },
  2: { key: 'rejected', label: 'an 8 m reading rejected as a blunder and replaced by the 30 m model' },
  3: { key: 'despiked', label: 'a needle tower removed and replaced by the surrounding surface' },
  4: { key: 'feathered', label: 'filled from the 30 m model and shifted to meet the measured data at the edge of the gap' },
  5: { key: 'byHand', label: 'a gap put right by hand: a smooth surface between the measured heights beside it' },
});
// A join between measured and filled terrain is treated as a step that is not on the mountain
// when its height step differs from the mean of the steps one node further out on each side by
// more than this many grid spacings (2: about 31 m on a 15.6 m grid). A design choice of this
// tool, not a figure from the files. Measured on the generator 2.0 files: at this size joins are
// about as rough as the inside of the filled patches (1 to 5% of pairs on most tiles, 14%
// against 8% on Everest) and far rougher than measured terrain (under 0.1%).
export const JOIN_STEP_SPACINGS = 2;

// Which code names a point that rests on several: the least trustworthy first.
const FILL_CODE_ORDER = [2, 3, 5, 1, 4];

// Share at or above which a block is described as heavily filled. Descriptive only: it adds a
// figure to the wording and decides nothing. A display threshold chosen for this tool.
export const GAP_SHARE_NOTABLE = 0.05;

// How far around a point the gap map is read, in grid cells: bilinear heights use the four
// nodes around the point, so a block edge within one cell can put a filled node under it.
const GAP_NEAR_CELLS = 1;

const ALLOWANCE_NOTE = 'Indicative allowance, not a confidence interval and not a measured accuracy. The DEM mostly reads low on steep ground and sharp summits (true height above elevM); on gentle valley ground the error is usually a few tens of metres. Individual points can be worse than the allowance.';

/** What the allowance on measured terrain of a finer file is, when it is the model disagreement. */
export const DISAGREEMENT_WORDS = 'the two terrain models differ by up to this much at 95% of measured points within 5 km of the summit; not a measured accuracy';

// Elevation uncertainty for a terrain file. The rule is the one tools/build_terrain.py writes
// into meta.demError: the grid value at the summit position minus the surveyed height, and the
// highest node within 1.5 km minus the surveyed height; the allowance is the larger of the
// two, rounded up. A file without demError (the finer hma/ files) gets the same two
// differences computed here from its own grid, when the caller supplies the listed summit
// height (opts.trueSummitElevM, from data/peaks.json).
function elevUncertaintyFrom(meta, computed = null, check = null) {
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
    // The one-point rule, then two floors: how far the file's single vertical constant varies
    // between squares of the tile (verticalOffsetBySquare.spreadM), and how far the finer and
    // the 30 m model differ at 95% of measured nodes (terrainCheck.p95M, made by
    // tools/terrain_disagreement.mjs). The largest of the three is used. None is a measured accuracy.
    const onePointM = Math.ceil(Math.max(Math.abs(computed.atOriginM), Math.abs(computed.maxM)));
    const spread = meta.verticalOffsetBySquare?.spreadM;
    const spreadFloorM = Number.isFinite(spread) && spread > 0 ? Math.ceil(spread) : null;
    const disagreementM = check ? Math.ceil(check.p95M) : null;
    const plusMinusM = Math.max(onePointM, spreadFloorM ?? 0, disagreementM ?? 0);
    const decidedBy = plusMinusM === disagreementM ? 'disagreement' : plusMinusM === onePointM ? 'summit' : 'spread';
    const raised = decidedBy === 'spread';
    return {
      plusMinusM,
      // Which of the three figures the allowance is: 'disagreement' | 'summit' | 'spread'.
      decidedBy,
      disagreementM,
      demMinusTrueAtSummitM: computed.atOriginM,
      demMaxMinusTrueM: computed.maxM,
      onePointM,
      spreadM: Number.isFinite(spread) ? spread : null,
      spreadFloorM,
      raisedToSpread: raised,
      // True when the summit position or the high point near it is not measured data, so the
      // one-point check compared the listed height with filled terrain.
      summitCheckOnFill: computed.onFill ?? null,
      rule: 'grid',
      basis: decidedBy === 'disagreement'
        ? DISAGREEMENT_WORDS
        : `largest DEM-minus-listed difference at the summit, computed from this grid by the same rule as the 30 m files (summit check, one point)${raised ? `, raised to the ${spread} m spread of the vertical shift between squares of the tile` : ''}; not a measured accuracy${check ? '. It is more than the two terrain models differ by at 95% of measured points' : '. How far the two terrain models differ elsewhere is not recorded for this file'}`,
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
 * opts.terrainCheck: { p95M, medianM, nodes, bySlope } from data/peaks.json: how far the peak's finer
 *   file and its 30 m file differ on measured nodes. The allowance on measured terrain of a finer
 *   file, and the figure a sight line is settled against, are never below p95M.
 * opts.gapFillMeta: the terrain JSON of the model the gaps were filled from (its demError gives
 *   the allowance used in gap-filled blocks).
 * opts.fillMask: the per-node fill mask the file names (meta.fillMask): ArrayBuffer or Uint8Array,
 *   cols * rows bytes, row 0 north. Missing or of the wrong size: the block rule is used
 *   instead and terrain.gapFill.maskNote says why (opts.fillMaskProblem gives the loader's reason).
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

  // Highest node within radiusKm of a point (the origin, the centre of the tile, by default);
  // offsetM is its distance from that point.
  function highestNear(radiusKm, atX = 0, atY = 0) {
    let best = -Infinity, bc = 0, br = 0;
    const c0 = Math.max(0, Math.floor((atX - radiusKm - x0Km) / cellXKm)), c1 = Math.min(cols - 1, Math.ceil((atX + radiusKm - x0Km) / cellXKm));
    const r0 = Math.max(0, Math.floor((y1Km - atY - radiusKm) / cellYKm)), r1 = Math.min(rows - 1, Math.ceil((y1Km - atY + radiusKm) / cellYKm));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const x = x0Km + c * cellXKm - atX, y = y1Km - r * cellYKm - atY;
        if (x * x + y * y > radiusKm * radiusKm) continue;
        const v = data[r * cols + c];
        if (v > best) { best = v; bc = c; br = r; }
      }
    }
    if (best === -Infinity) return null;
    const p = gridToKm(bc, br);
    return { elevM: best / elevScale, xKm: p.x, yKm: p.y, offsetM: Math.hypot(p.x - atX, p.y - atY) * 1000 };
  }

  // ---- per-node fill mask (finer files, generator 2.0)
  let mask = null, maskProblem = null;
  if (meta.fillMask) {
    const src = opts.fillMask;
    const bytes = src instanceof ArrayBuffer ? new Uint8Array(src) : (ArrayBuffer.isView(src) ? new Uint8Array(src.buffer, src.byteOffset, src.byteLength) : null);
    if (bytes && bytes.length === cols * rows) mask = bytes;
    else if (bytes) maskProblem = `it holds ${bytes.length.toLocaleString('en-GB')} bytes where the grid has ${(cols * rows).toLocaleString('en-GB')} nodes`;
    else maskProblem = opts.fillMaskProblem ?? 'it was not supplied';
  }

  // True when every node the height at the point is interpolated from is measured (mask 0).
  // A point exactly on a node rests on that node alone; on a grid line, on its two nodes.
  function maskCodesAt(xKm, yKm) {
    const gc = (xKm - x0Km) / cellXKm, gr = (y1Km - yKm) / cellYKm;
    const c0 = Math.min(Math.floor(gc), cols - 2), r0 = Math.min(Math.floor(gr), rows - 2);
    const fc = gc - c0, fr = gr - r0;
    const out = [];
    for (let dr = 0; dr <= 1; dr++) {
      if ((dr === 0 ? 1 - fr : fr) <= 0) continue;
      for (let dc = 0; dc <= 1; dc++) {
        if ((dc === 0 ? 1 - fc : fc) <= 0) continue;
        out.push(mask[(r0 + dr) * cols + c0 + dc]);
      }
    }
    return out;
  }

  // Joins between measured and filled terrain whose height step slope does not explain.
  // A join is a pair of neighbouring nodes (along a row or a column), one measured and one not.
  // Its step is compared with the mean of the two steps one node further out on either side,
  // along the same line; when it differs from that by more than JOIN_STEP_SPACINGS grid spacings
  // both nodes are flagged. Mask only (null without it); made once.
  let joinCache = null;
  function joinSteps() {
    if (!mask) return null;
    if (joinCache) return joinCache;
    const flagged = new Uint8Array(cols * rows);
    const limit = JOIN_STEP_SPACINGS * spacingM * elevScale; // stored units
    let pairs = 0, flaggedPairs = 0;
    const test = (i, j, before, after) => {
      let sum = 0, k = 0;
      if (before >= 0) { sum += data[i] - data[before]; k++; }
      if (after >= 0) { sum += data[after] - data[j]; k++; }
      if (k && Math.abs(data[j] - data[i] - sum / k) > limit) { flagged[i] = 1; flagged[j] = 1; flaggedPairs++; }
    };
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c, here = mask[i] === 0;
        if (c + 1 < cols && here !== (mask[i + 1] === 0)) { pairs++; test(i, i + 1, c > 0 ? i - 1 : -1, c + 2 < cols ? i + 2 : -1); }
        if (r + 1 < rows && here !== (mask[i + cols] === 0)) { pairs++; test(i, i + cols, r > 0 ? i - cols : -1, r + 2 < rows ? i + 2 * cols : -1); }
      }
    }
    joinCache = { flagged, pairs, flaggedPairs, thresholdM: JOIN_STEP_SPACINGS * spacingM };
    return joinCache;
  }

  let computed = null;
  const trueM = opts.trueSummitElevM;
  if (!opts.elevUncertainty && !meta.demError && Number.isFinite(trueM) && inBounds(0, 0)) {
    const top = highestNear(SUMMIT_SEARCH_KM);
    computed = { atOriginM: elevationAt(0, 0) - trueM, maxM: (top ? top.elevM : elevationAt(0, 0)) - trueM, listedM: trueM };
    if (mask) computed.onFill = maskCodesAt(0, 0).some((v) => v !== 0) || Boolean(top && maskCodesAt(top.xKm, top.yKm).some((v) => v !== 0));
  }
  const terrainCheck = Number.isFinite(opts.terrainCheck?.p95M) && opts.terrainCheck.p95M >= 0 ? opts.terrainCheck : null;
  const elevUncertainty = opts.elevUncertainty ?? elevUncertaintyFrom(meta, computed, terrainCheck);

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
    // What the mask holds, counted here and not taken from the file's own tally.
    let nodeCounts = null, filledNodes = null;
    if (mask) {
      const k = new Array(256).fill(0);
      for (let i = 0; i < mask.length; i++) k[mask[i]]++;
      nodeCounts = {};
      k.forEach((v, code) => { if (v) nodeCounts[code] = v; });
      filledNodes = mask.length - k[0];
    }
    const sf = meta.seamFeather, st = sf?.stepAcrossSeamM;
    gapFill = {
      // 'mask': filled terrain is known node by node. 'blocks': only per block of the gap map.
      mode: mask ? 'mask' : 'blocks',
      // Why the block rule is in use on a file that names a mask; null otherwise.
      maskNote: !mask && meta.fillMask
        ? `The per-node fill mask for this terrain file could not be used (${maskProblem}), so filled terrain is marked by the older block rule: every block of about ${Math.round((x1Km - x0Km) / g.size * 1000)} m that holds any filled node is treated as filled, and lines of sight are weighed against the 30 m model\u2019s allowance throughout.${opts.fillMaskProblem ? ' The mask is asked for again the next time this peak is opened.' : ''}`
        : null,
      nodeCounts,
      measuredShare: mask ? (mask.length - filledNodes) / mask.length : null,
      // The join between filled and measured terrain, as the file describes it.
      seam: sf && st && Number.isFinite(st.max) ? { widthM: Number.isFinite(sf.widthM) ? sf.widthM : null, maxM: st.max, p99M: Number.isFinite(st.p99) ? st.p99 : null, medianM: Number.isFinite(st.median) ? st.median : null, method: fixText(sf.method) } : null,
      size: g.size,
      blockKm: (x1Km - x0Km) / g.size,
      // A grid made from another (coarsenTerrain) keeps its parent's share: the count in the
      // file is of the parent's nodes, not of this grid's.
      overallShare: Number.isFinite(opts.gapOverallShare) || opts.gapOverallShare === null ? opts.gapOverallShare
        : (mask ? filledNodes / mask.length : Number.isFinite(meta.gapFilledCells) ? meta.gapFilledCells / (cols * rows)
          : (Number.isFinite(meta.hmaCoverageFraction) ? 1 - meta.hmaCoverageFraction : null)),
      maxShare: Math.max(...flat),
      // Blocks with any filled node: these are marked and take the fill allowance.
      filledBlocks: flat.filter(isFilledShare).length,
      notableShare: GAP_SHARE_NOTABLE,
      notableBlocks: flat.filter((v) => v >= GAP_SHARE_NOTABLE).length,
      fillSource: 'Copernicus GLO-30',
      // Allowance used on filled terrain: the fill model's own figure for this peak, or the
      // unsourced default when its file was not supplied. Never below the grid's own figure.
      fillOwnM: fillU ? fillU.plusMinusM : DEFAULT_ELEV_UNCERTAINTY_M, // the fill model's figure alone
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

  // Is the height at the point filled or altered terrain? With the mask: any node the height is
  // interpolated from is not measured. Without it (block rule): a block at or beside the point
  // holds any filled node. false on a file with no gap filling, null outside the terrain.
  function filledAt(xKm, yKm) {
    if (!inBounds(xKm, yKm)) return null;
    if (!gapFill) return false;
    if (!mask) return isFilledShare(gapShareNear(xKm, yKm));
    const codes = maskCodesAt(xKm, yKm);
    for (let i = 0; i < codes.length; i++) if (codes[i] !== 0) return true;
    return false;
  }

  // What the point rests on, for a readout: { filled, code, label }. code is the mask value that
  // names it (the least trustworthy of the nodes used), null under the block rule. null where
  // the file has no gap filling or the point is outside the terrain.
  function fillStateAt(xKm, yKm) {
    if (!gapFill || !inBounds(xKm, yKm)) return null;
    if (!mask) {
      const filled = isFilledShare(gapShareNear(xKm, yKm));
      return { filled, code: null, label: filled ? 'in or beside a block that holds terrain filled from the 30 m model' : 'in a block with no filled terrain' };
    }
    const codes = maskCodesAt(xKm, yKm);
    if (codes.every((v) => v === 0)) return { filled: false, code: 0, label: FILL_CODES[0].label };
    const code = FILL_CODE_ORDER.find((k) => codes.includes(k)) ?? codes.find((v) => v !== 0);
    return { filled: true, code, label: FILL_CODES[code]?.label ?? 'not measured data (a mask value this tool does not know)' };
  }

  // Nodes within reachKm of the point (a square of nodes, clipped to the grid), how many of
  // them are not measured (filled), and how many sit on a join whose step slope does not explain
  // (stepNodes, see joinSteps). Mask only: null under the block rule or on a file without filling.
  function fillCountIn(xKm, yKm, reachKm) {
    if (!mask || !inBounds(xKm, yKm)) return null;
    const c0 = Math.max(0, Math.ceil((xKm - reachKm - x0Km) / cellXKm - 1e-9)), c1 = Math.min(cols - 1, Math.floor((xKm + reachKm - x0Km) / cellXKm + 1e-9));
    const r0 = Math.max(0, Math.ceil((y1Km - yKm - reachKm) / cellYKm - 1e-9)), r1 = Math.min(rows - 1, Math.floor((y1Km - yKm + reachKm) / cellYKm + 1e-9));
    const flagged = joinSteps().flagged;
    let filled = 0, stepNodes = 0;
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { if (mask[r * cols + c] !== 0) filled++; if (flagged[r * cols + c]) stepNodes++; }
    const nodes = Math.max(0, r1 - r0 + 1) * Math.max(0, c1 - c0 + 1);
    // A reach smaller than the grid can hold no node: the nodes the height rests on count then.
    if (nodes === 0) { const own = maskCodesAt(xKm, yKm); return { nodes: own.length, filled: own.filter((v) => v !== 0).length, stepNodes: 0 }; }
    return { nodes, filled, stepNodes };
  }

  // Allowance at a point: the terrain's own on measured terrain, the fill model's on filled terrain.
  function elevAllowanceAt(xKm, yKm) {
    return filledAt(xKm, yKm) ? gapFill.fillAllowanceM : elevUncertainty.plusMinusM;
  }

  // elevM with the allowance applied; null outside the terrain.
  function elevRangeAt(xKm, yKm) {
    const e = elevationAt(xKm, yKm);
    if (!Number.isFinite(e)) return null;
    const pm = elevAllowanceAt(xKm, yKm);
    return { min: e - pm, max: e + pm };
  }

  const bySq = meta.verticalOffsetBySquare;
  const verticalShift = Number.isFinite(meta.verticalOffsetAppliedM)
    ? {
      appliedM: meta.verticalOffsetAppliedM, method: fixText(meta.verticalOffsetMethod), datum: fixText(meta.verticalDatum),
      // The same constant measured square by square: a check the file carries, not a correction.
      spreadM: Number.isFinite(bySq?.spreadM) ? bySq.spreadM : null,
      squareKm: Number.isFinite(bySq?.squareKm) ? bySq.squareKm : null,
      warning: fixText(bySq?.warning),
    }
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

  // Does the slope at the point use any height that is filled or altered? The slope is taken from
  // the heights one cell to each side, so it can rest on filled terrain where the height does not.
  // false on a file with no gap filling, null outside the terrain.
  function slopeFilledAt(xKm, yKm) {
    if (!inBounds(xKm, yKm)) return null;
    if (!gapFill) return false;
    return filledAt(Math.max(x0Km, xKm - cellXKm), yKm) || filledAt(Math.min(x1Km, xKm + cellXKm), yKm)
      || filledAt(xKm, Math.max(y0Km, yKm - cellYKm)) || filledAt(xKm, Math.min(y1Km, yKm + cellYKm));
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
    // How far the finer and the 30 m model of this peak differ on measured nodes, or null.
    terrainCheck,
    spacingM, nominalM, ...src, gapFill, verticalShift,
    // The per-node fill mask in use (Uint8Array, row 0 north), or null.
    fillMask: mask,
    coverageFraction: Number.isFinite(meta.hmaCoverageFraction) ? meta.hmaCoverageFraction : null,
    // Set by coarsenTerrain on the grid it makes: the factor and the grid it was made from.
    coarsenedFrom: opts.coarsenedFrom ?? null,
    gapFillMeta: opts.gapFillMeta ?? null,
    inBounds, kmToGrid, gridToKm, elevationAtGrid, elevationAt, elevRangeAt, elevAllowanceAt, gapShareAt, gapShareNear, filledAt, fillStateAt, fillCountIn, joinSteps, gradientAt,
    slopeDegAt, slopeFilledAt, aspectDegAt, normalAt, latLonToKm, highestNear,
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
  // The mask of the coarse grid: a coarse node is measured only when every node it was
  // averaged from is measured; otherwise it takes the largest code among them.
  let coarseMask = null;
  if (terrain.fillMask) {
    const fm = terrain.fillMask;
    coarseMask = new Uint8Array(mc * mr);
    for (let j = 0; j < mr; j++) {
      for (let i = 0; i < mc; i++) {
        let worst = 0;
        for (let rr = Math.max(0, j * factor - factor + 1); rr <= Math.min(rows - 1, j * factor + factor - 1); rr++) {
          for (let cc = Math.max(0, i * factor - factor + 1); cc <= Math.min(cols - 1, i * factor + factor - 1); cc++) {
            const v = fm[rr * cols + cc];
            if (v > worst) worst = v;
          }
        }
        coarseMask[j * mc + i] = worst;
      }
    }
  }
  return createTerrain({ ...terrain.meta, cols: mc, rows: mr, elevScale: terrain.elevScale }, out, {
    ...(coarseMask ? { fillMask: coarseMask } : {}),
    elevUncertainty: terrain.elevUncertainty,
    terrainCheck: terrain.terrainCheck,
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
 * How a polyline (one or more points) sits on filled terrain.
 *   With the per-node mask (mode 'mask'): the line is read every half grid cell, and a stretch
 *   counts as filled when any node the height there is interpolated from is not measured.
 *   filledKm / measuredKm are lengths of the line; byCodeKm splits filledKm by what the fill is.
 *   Without it (mode 'blocks'): a stretch counts as filled when a block of the gap map at or
 *   beside it holds any filled node; sampled every sixteenth of a block.
 * maxShare, notableKm and crossesNotable describe the blocks crossed and decide nothing.
 * All zero, mode null, for a file with no gap filling.
 */
export function fillAlong(terrain, polylineKm) {
  const pts = polylineKm.map(toPoint);
  const out = { mode: terrain?.gapFill?.mode ?? null, maxShare: 0, filledKm: 0, measuredKm: 0, notableKm: 0, totalKm: 0, crossesFilled: false, crossesNotable: false, allMeasured: null, byCodeKm: null };
  for (let i = 1; i < pts.length; i++) out.totalKm += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  if (!terrain?.gapFill || pts.length === 0) return out;
  const byMask = terrain.gapFill.mode === 'mask' && typeof terrain.fillStateAt === 'function';
  const stepKm = byMask ? Math.min(terrain.cellXKm, terrain.cellYKm) / 2 : terrain.gapFill.blockKm / 16;
  const near = (x, y) => (terrain.gapShareNear ? terrain.gapShareNear(x, y) : terrain.gapShareAt(x, y));
  if (byMask) out.byCodeKm = {};
  let seen = 0;
  const visit = (x, y, lenKm) => {
    const s = near(x, y);
    if (!Number.isFinite(s)) return;
    seen++;
    if (s > out.maxShare) out.maxShare = s;
    if (s >= GAP_SHARE_NOTABLE) out.notableKm += lenKm;
    if (byMask) {
      const st = terrain.fillStateAt(x, y);
      if (st?.filled) {
        out.filledKm += lenKm; out.crossesFilled = true;
        const key = FILL_CODES[st.code]?.key ?? 'other';
        out.byCodeKm[key] = (out.byCodeKm[key] ?? 0) + lenKm;
      } else out.measuredKm += lenKm;
    } else if (isFilledShare(s)) { out.filledKm += lenKm; out.crossesFilled = true; } else out.measuredKm += lenKm;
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
  out.allMeasured = seen > 0 && !out.crossesFilled;
  return out;
}

/** The older name of fillAlong, kept for callers written against the block rule. */
export const gapShareAlong = fillAlong;

// Whole per cent from 10% up; one decimal below, where a whole number would hide the figure.
const pct = (share) => (share >= 0.1 || share === 0 ? `${Math.round(share * 100)}%` : `${(share * 100).toFixed(1)}%`);
const m1 = (v) => (Math.round(v * 10) / 10).toLocaleString('en-GB');
const km2 = (v) => (v < 0.005 && v > 0 ? 'under 0.01' : v.toFixed(2));

// "The finer and the 30 m model differ ..." with the figures of data/peaks.json terrainCheck.
function checkNote(terrain) {
  const k = terrain.terrainCheck, b = k?.bySlope;
  if (!k) return null;
  const at = (key) => (Number.isFinite(b?.[key]?.p95M) ? m1(b[key].p95M) : null);
  const slopes = at('under10') && at('10to40') && at('over40')
    ? ` By slope of the 30 m model the same figure is ${at('under10')} m under 10 degrees, ${at('10to40')} m from 10 to 40 degrees and ${at('over40')} m over 40 degrees${b.over40.p95M > terrain.elevUncertainty.plusMinusM ? ', so on the steepest ground more than 5% of points differ by more than the allowance' : ''}.` : '';
  const count = (v) => (Number.isFinite(v) ? `${v.toLocaleString('en-GB')} ` : '');
  return `Check against the 30 m model, away from the summit point: at the ${count(k.nodes)}measured nodes within ${k.radiusKm ?? 5} km of the summit the two terrain models differ by ${m1(k.p95M)} m or less at 95% of them${Number.isFinite(k.medianM) ? ` (half of them by ${m1(k.medianM)} m or less)` : ''}.${Number.isFinite(k.tileP95M) ? ` Over the whole tile, valleys included, the figure is ${m1(k.tileP95M)} m.` : ''}${slopes} This does not show which model is wrong, and it is not a measured accuracy.`;
}

// What a filled patch can do to the figures around it, when the file says nothing more exact.
export const SEAM_NOTE = 'Where filled terrain meets the finer data there can be a step between neighbouring nodes that is not on the mountain; it reads as a cliff or a pit, and slope, fall, runout and line-of-sight figures beside it can come from it.';

/**
 * The join between filled and measured terrain in the words of the file's own figures
 * (seamFeather.stepAcrossSeamM); SEAM_NOTE where the file gives none.
 */
export function seamNote(terrain) {
  const sm = terrain?.gapFill?.seam;
  if (!sm) return SEAM_NOTE;
  return `Where filled terrain meets measured data, the file records the height difference between neighbouring nodes as ${m1(sm.medianM ?? NaN)} m in the middle of the range (median), ${m1(sm.p99M ?? NaN)} m at the 99th percentile and ${m1(sm.maxM)} m at most; these figures include the real slope over one ${m1(terrain.spacingM)} m step.`
    + `${sm.widthM ? ` The fill is shifted to meet the measured data at the edge of each gap and the shift fades out ${Math.round(sm.widthM)} m into the gap, so most joins have no artificial step, but the largest ones are not explained by slope alone.` : ''}`
    + ' A step that is not on the mountain reads as a cliff or a pit.';
}

/**
 * Block rule only: "Up to 3.5% of the terrain nodes here are filled from the 30 m model ..." for
 * any share above zero; null when no node of the block is filled or the terrain has no gap map.
 */
export function gapNote(terrain, share, what = 'here') {
  if (!terrain?.gapFill || !isFilledShare(share)) return null;
  return `Up to ${pct(share)} of the terrain nodes ${what} are filled from the 30 m model (${terrain.gapFill.fillSource}), `
    + `where the finer data has gaps. The fill mask is not in use, so which nodes are filled is not known and heights there carry the 30 m model\u2019s \u00b1${terrain.gapFill.fillAllowanceM} m allowance. ${seamNote(terrain)}`;
}

const CODE_WORDS = { fill: 'filled from the 30 m model, not shifted', feathered: 'filled from the 30 m model and shifted to meet the measured data', rejected: 'rejected 8 m readings replaced by the 30 m model', despiked: 'needle towers removed', other: 'not measured data' };

/**
 * One sentence for a line (a profile, a route section, a sight line) from its fillAlong result:
 * how much of it is filled terrain and what allowance that carries. null when none of it is.
 */
export function lineFillNote(terrain, g) {
  if (!terrain?.gapFill || !g?.crossesFilled) return null;
  if (g.mode !== 'mask') return gapNote(terrain, g.maxShare, 'in the most filled block this line crosses');
  const parts = Object.entries(g.byCodeKm ?? {}).filter(([, v]) => v > 0).map(([k, v]) => `${km2(v)} km ${CODE_WORDS[k] ?? CODE_WORDS.other}`);
  return `${km2(g.filledKm)} km of this ${km2(g.totalKm)} km line is on terrain that is not measured 8 m data${parts.length ? ` (${parts.join('; ')})` : ''}. `
    + `Heights there carry the 30 m model\u2019s \u00b1${terrain.gapFill.fillAllowanceM} m allowance. ${seamNote(terrain)}`;
}

/** What a sight line was weighed against, by losAllowance().applied. */
export const SETTLE_WORDS = Object.freeze({
  own: 'the 30 m model\u2019s allowance',
  fill: 'the 30 m model\u2019s allowance',
  disagreement: 'how far the two terrain models differ at 95% of measured points near the summit',
  heights: 'the allowance this grid\u2019s heights are shown with, which is more than the 30 m model\u2019s',
});

/**
 * The allowance a line-of-sight result is weighed against, and why.
 *   heightsM: the terrain's own allowance (what a single measured height is shown with).
 *   settleM:  a blockage or clearance smaller than this is reported as not settled.
 *   applied:  'own' (a 30 m file), 'fill' (the 30 m model's allowance) or 'disagreement' (how far
 *             the two terrain models differ at 95% of measured points, where that is larger), or
 *             'heights' (the finer grid's own allowance for heights, where that is larger still).
 * A finer file's own one-summit figure never settles a sight line, whether or not every sample on
 * the line is measured: the larger of the 30 m model's allowance and the disagreement is used.
 */
export function losAllowance(terrain, los = null) {
  const heightsM = terrain?.elevUncertainty?.plusMinusM ?? 0;
  const gf = terrain?.gapFill ?? null;
  const fine = terrain?.elevUncertainty?.rule === 'grid' || gf !== null;
  const lg = los?.gapFill ?? null;
  const crossesFilled = Boolean(lg?.crossesFilled);
  const differM = Number.isFinite(terrain?.terrainCheck?.p95M) ? Math.ceil(terrain.terrainCheck.p95M) : 0;
  if (!fine && differM <= heightsM) return { heightsM, settleM: heightsM, widened: false, crossesFilled: false, applied: 'own', note: null };
  const wide = fine ? (gf ? gf.fillOwnM : DEFAULT_ELEV_UNCERTAINTY_M) : heightsM;
  const settleM = Math.max(heightsM, wide, differM);
  const applied = settleM === wide ? 'fill' : settleM === differM ? 'disagreement' : 'heights';
  const parts = [];
  if (gf?.mode === 'mask') {
    if (crossesFilled) parts.push(`${km2(lg.filledKm)} km of this line is on terrain that is filled from the 30 m model or altered, not measured 8 m data`);
    else if (lg?.allMeasured === true) parts.push('every sample on this line is measured 8 m data, but one summit comparison does not show how good the finer grid is along it');
  } else if (gf) {
    if (gf.maskNote) parts.push('the fill mask is not in use, so it is not known which parts of the line are measured');
    if (crossesFilled) parts.push(`the line crosses blocks that hold terrain filled from the 30 m model (most filled block ${pct(lg.maxShare)})`);
  }
  if (differM && applied === 'fill') parts.push(`the two terrain models differ by up to ${differM} m at 95% of measured points near the summit, and the larger figure is used`);
  return {
    heightsM, settleM, widened: settleM > heightsM, crossesFilled, applied,
    note: `weighed against \u00b1${settleM} m, ${SETTLE_WORDS[applied]}${parts.length ? `: ${parts.join('; ')}` : ''}`,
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
  const byMask = gf?.mode === 'mask';
  const where = byMask ? 'on terrain filled from the 30 m model or altered' : `in every block of about ${gf ? Math.round(gf.blockKm * 1000) : 0} m that holds nodes filled from the 30 m model`;
  // What the figure on measured terrain is: the model disagreement, or the summit check.
  const differs = terrain.elevUncertainty.decidedBy === 'disagreement';
  const why = differs ? `: ${DISAGREEMENT_WORDS}` : `${byMask ? ', ' : ' '}from one summit check, not a measured accuracy`;
  const allowance = gf
    ? `\u00b1${pm} m ${byMask ? 'on measured terrain' : 'allowance'}${why.replace('check', 'comparison')}; \u00b1${gf.fillAllowanceM} m ${where}`
    : `\u00b1${pm} m allowance`;
  // Short, because the caption stands over the picture; the notes under it say it in full.
  const allowanceShort = fine
    ? `\u00b1${pm} m${byMask ? ' on measured terrain' : ''}${differs ? ', how far two models differ, not a measured accuracy' : why}${gf ? `; \u00b1${gf.fillAllowanceM} m ${byMask ? 'on filled terrain' : 'in blocks with filled gaps'}` : ''}`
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
    // For a note beside one height on measured terrain of a finer file; null on a 30 m file.
    heightNote: fine ? `\u00b1${pm} m: ${terrain.elevUncertainty.basis}` : null,
    fine,
  };
}

/**
 * Notes about one terrain file, read from its metadata: spacing, source, the single-constant
 * vertical shift and its spread, gap filling, the join, and the allowance. The general notes
 * are in FLAGS.
 */
export function flagsFor(terrain) {
  const w = terrainWording(terrain);
  const u = terrain.elevUncertainty;
  const out = [];
  out.push(`Source DEM: ${terrain.sourceLabel}. Grid spacing ${m1(terrain.spacingM)} m. Slopes are averages over ${w.slopeBaseline} and understate short steep steps.`);
  if (terrain.sourceKind === 'hma8m' || terrain.sourceKind === 'hma8m-glo30-fill') {
    out.push(`The ${w.grid} grid is the 8 m data averaged down, not 8 m detail. Some peaks in this tool are on the 30 m model, so slopes, ascent sums and lines of sight on this peak are not directly comparable with theirs.`);
  }
  if (terrain.verticalShift) {
    const vs = terrain.verticalShift;
    out.push(`Vertical reference: every height from the finer data was shifted by one constant, ${vs.appliedM >= 0 ? '+' : ''}${vs.appliedM} m, to sit on the 30 m model\u2019s reference${vs.method ? ` (${vs.method})` : ''}. One constant for the whole area, not a geoid model; the shift itself has an error that was not measured.`);
    if (vs.spreadM !== null) {
      out.push(`Vertical shift, checked square by square: measured separately in each ${vs.squareKm ? `${m1(vs.squareKm)} km ` : ''}square of this tile, the same shift differs by ${m1(vs.spreadM)} m between the lowest and the highest square.${vs.warning ? ` Warning carried by the file: ${vs.warning}.` : ''} Only the single constant was applied, so heights in some parts of the tile sit too high or too low by an amount of this order. The allowance on measured terrain is never set below this spread.`);
    }
  }
  if (terrain.gapFill) {
    const gf = terrain.gapFill;
    if (gf.mode === 'mask') {
      const k = gf.nodeCounts ?? {};
      const total = Object.values(k).reduce((a, b) => a + b, 0) || 1;
      // A share too small to show as a percentage is given as a count of nodes.
      const part = (code, words) => (k[code] ? (k[code] / total < 0.0005 ? `${k[code].toLocaleString('en-GB')} nodes ${words}` : `${pct(k[code] / total)} ${words}`) : null);
      const parts = [part(4, 'filled from the 30 m model and shifted to meet the measured data'), part(1, 'filled from the 30 m model without a shift'),
        k[2] ? `${k[2].toLocaleString('en-GB')} nodes where a rejected 8 m reading was replaced by the 30 m model` : null,
        k[3] ? `${k[3].toLocaleString('en-GB')} nodes where a needle tower was removed` : null].filter(Boolean);
      out.push(`Gap filling: ${pct(gf.overallShare ?? 0)} of the grid nodes are not measured 8 m data${parts.length ? ` (${parts.join('; ')})` : ''}, mostly on steep walls and where the 8 m data has no coverage. The file records this node by node. A height, a profile sample, a sight-line sample or a hazard cell is treated as measured only when every node it is worked out from is measured; otherwise it is marked as filled terrain and carries the 30 m allowance of \u00b1${gf.fillAllowanceM} m (${gf.fillAllowanceBasis}). ${seamNote(terrain)}`);
    } else {
      if (gf.maskNote) out.push(gf.maskNote);
      out.push(`Gap filling: ${gf.overallShare === null ? 'some' : pct(gf.overallShare)} of the grid nodes come from the 30 m model (${gf.fillSource}) where the finer data has gaps or was rejected, mostly on steep walls. The share is known per block of about ${Math.round(gf.blockKm * 1000)} m: ${gf.filledBlocks} of ${gf.size * gf.size} blocks hold filled nodes (${gf.notableBlocks} of them at or above ${Math.round(gf.notableShare * 100)}%, the most filled is ${pct(gf.maxShare)}). Every one of those blocks is marked as filled terrain and heights in it carry the 30 m allowance of \u00b1${gf.fillAllowanceM} m (${gf.fillAllowanceBasis}). ${seamNote(terrain)}`);
    }
  }
  if (typeof terrain.meta?.blunderRejection === 'string') out.push(`How 8 m readings were rejected, in the generator\u2019s words: ${fixText(terrain.meta.blunderRejection)}`);
  if (u.rule === 'grid') {
    const note = checkNote(terrain);
    if (note) out.push(note);
    const la = losAllowance(terrain);
    out.push(`Lines of sight: a result is called blocked or not blocked only when it clears \u00b1${la.settleM} m, ${SETTLE_WORDS[la.applied]}: the larger of the 30 m model\u2019s allowance and how far the two terrain models differ. This holds even where every sample on the line is measured 8 m data: the summit comparison of the finer grid (\u00b1${u.onePointM ?? la.heightsM} m at one point) never settles a sight line.`);
  }
  if (u.rule === 'grid') {
    out.push(`Elevation allowance \u00b1${u.plusMinusM} m on measured terrain: ${u.decidedBy === 'disagreement' ? `${DISAGREEMENT_WORDS}. It is used because it is more than the summit check gives` : 'the summit check'}. Summit check: the listed summit height against this grid at the summit position (${m1(u.demMinusTrueAtSummitM)} m) and at the highest node within 1.5 km (${m1(u.demMaxMinusTrueM)} m), the same one-point rule as the 30 m files, which gives \u00b1${u.onePointM} m${u.raisedToSpread ? `; raised to \u00b1${u.plusMinusM} m because the vertical shift differs by ${m1(u.spreadM)} m between squares of the tile` : ''}.${u.summitCheckOnFill ? ' On this peak the summit position or the high point beside it is filled terrain, so this check rests on the 30 m model\u2019s surface (shifted to meet the measured data), not on measured 8 m data alone.' : ''} The allowance is not a measured accuracy of the grid. Errors on steep ground above all can be larger${terrain.gapFill ? '; filled nodes are the 30 m model\u2019s heights, which read low on steep ground and sharp summits, by 100 m or more in places' : ''}.`);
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

// fillAlong reads a line every half cell; the line's own samples can meet a filled node between
// those readings. The line counts as all measured only when neither found one, so a summary never
// says "all measured" over a sample marked filled. With the mask only; block-rule results pass through.
function withSampleFill(terrain, gap, { samples, filledSamples, distKm, unknown }) {
  if (gap.mode !== 'mask') return gap;
  const any = filledSamples > 0 || gap.crossesFilled;
  const out = { ...gap, samples, filledSamples, crossesFilled: any, allMeasured: !any && !unknown };
  if (any && !gap.crossesFilled) {
    // Only the line's own samples met a filled node: its length is taken from their count.
    out.filledKm = filledSamples * distKm / Math.max(1, samples - 1);
    out.measuredKm = Math.max(0, distKm - out.filledKm);
  }
  return out;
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
      // Finer files only: true where the height rests on any node that is not measured data.
      ...(terrain.gapFill && terrain.filledAt ? { filled: ok ? terrain.filledAt(x, y) : null } : {}),
      elevM: ok ? e : null,
      elevRangeM: ok ? { min: e - pm, max: e + pm } : null,
      terrainSlopeDeg: ok ? terrain.slopeDegAt(x, y) : null,
      // Finer files only: true where the slope is taken from any height that is filled, even
      // when the height at the sample itself is measured.
      ...(terrain.gapFill && terrain.slopeFilledAt ? { slopeFilled: ok ? terrain.slopeFilledAt(x, y) : null } : {}),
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
  const inB = samples.filter((q) => q.elevM !== null);
  const gap = terrain.gapFill ? withSampleFill(terrain, fillAlong(terrain, pts), {
    samples: samples.length, filledSamples: inB.filter((q) => q.filled).length, distKm: dist, unknown: outOfBounds > 0,
  }) : null;
  if (gap) gap.slopeFilledSamples = inB.filter((q) => q.slopeFilled).length;
  const allowanceText = elevPmMax > elevPm ? `+/- ${elevPm} m elevation allowance (+/- ${elevPmMax} m ${terrain.gapFill?.mode === 'mask' ? 'on filled or altered terrain' : 'in blocks that hold gap-filled nodes'})` : `+/- ${elevPm} m elevation allowance`;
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
    // How much of the line is filled terrain (finer files only; else null).
    gapFill: gap ? { ...gap, note: lineFillNote(terrain, gap) } : null,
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
  const byMask = terrain.gapFill?.mode === 'mask' && typeof terrain.filledAt === 'function';
  const gap = terrain.gapFill ? fillAlong(terrain, [A, B]) : null;
  let gapFill = gap ? { ...gap, note: lineFillNote(terrain, gap) } : null;
  const zA = terrain.elevationAt(A.x, A.y), zB = terrain.elevationAt(B.x, B.y);
  if (!Number.isFinite(zA) || !Number.isFinite(zB)) {
    return { visible: null, reason: 'endpoint outside terrain', blockedAt: null, minClearanceM: null, distKm: null, basis, ...(gapFill ? { gapFill } : {}) };
  }
  const distKm = Math.hypot(B.x - A.x, B.y - A.y);
  const eyeA = zA + hA, eyeB = zB + hB;
  const n = Math.max(1, Math.ceil(distKm / stepKm));
  let minClearanceM = Infinity, blockedAt = null, unknown = false;
  // With the mask: every sample of this line, both ends included, is looked up node by node.
  let filledSamples = byMask ? (terrain.filledAt(A.x, A.y) ? 1 : 0) + (terrain.filledAt(B.x, B.y) ? 1 : 0) : 0;
  for (let k = 1; k < n; k++) {
    const t = k / n;
    const x = A.x + (B.x - A.x) * t, y = A.y + (B.y - A.y) * t;
    const ground = terrain.elevationAt(x, y);
    if (!Number.isFinite(ground)) { unknown = true; continue; }
    if (byMask && terrain.filledAt(x, y)) filledSamples++;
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
  if (byMask) {
    const both = withSampleFill(terrain, gap, { samples: n + 1, filledSamples, distKm, unknown });
    gapFill = { ...both, note: lineFillNote(terrain, both) };
  }
  return {
    // blockedAt is the worst obstruction (lowest clearance), not necessarily the first one.
    visible: blockedAt ? false : (unknown ? null : true),
    reason: blockedAt ? 'terrain obstructs' : (unknown ? 'part of the path is outside the terrain' : null),
    blockedAt, minClearanceM, distKm, basis,
    // Finer files only: how much of the path is filled terrain, and whether all of it is measured.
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
