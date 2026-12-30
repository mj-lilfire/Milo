// Terrain-derived hazard indicators. Everything here is computed from surface geometry only.
// These are indicative classes for planning, briefing and debrief; they are not an avalanche
// forecast and never a go/no-go output. Documented route hazards are kept beside these
// indicators (mergeWithRouteHazards) and are never combined with them into one score.

import { profileAlong, toPoint, coarsenTerrain, gapNote, terrainWording, isFilledShare, seamNote } from './terrain.js';

// Wording for a 30 m grid (the peaks that are not on a finer terrain file). basisFor(terrain) and
// limitsFor(terrain) give the wording for the terrain in hand; on a 30 m grid they return these.
export const BASIS = 'geometry-only, 30 m terrain, not an avalanche forecast';

export const LIMITS = {
  basis: BASIS,
  cannotSee: [
    { feature: 'crevasses', why: 'Metres wide and often snow-bridged; far below 30 m sampling, and they move with the glacier.' },
    { feature: 'seracs', why: 'Ice cliffs and towers are smaller than a 30 m cell and change between seasons; serac fall can load slopes this layer shows as gentle.' },
    { feature: 'snowpack', why: 'No information on layering, weak layers, recent loading, temperature or stability. Slope angle says where a release is geometrically possible, not whether it is likely.' },
    { feature: 'cornices', why: 'Overhanging ridge-line snow is not represented in a height field at all.' },
  ],
  other: [
    'Slopes are averaged over roughly 30-60 m, so short steep steps (rock bands, bergschrunds, ice bulges) are smoothed out and steepness is understated.',
    'The DEM is a past snapshot; glaciers and icefalls have moved since acquisition.',
    'Route lines are straight legs between waypoints whose positions may be unverified; the sampled ground may not be the ground that is climbed.',
    'Fall consequence looks only about 60 m around the point (fallSearchKm). A flat bench or broad crest further than that from an edge is classed "not-indicated" however large the drop beyond it, and on ridge crests and summits the point slope reads near zero even when both flanks are steep. "not-indicated" means this layer found no steep ground nearby; it is not a statement that a fall there is harmless.',
    'Elevations are DEM values and can be 100 m or more low on steep ground; see elevRangeM and elevUncertainty on each output.',
    'Runout is a single steepest-descent trace per release cell with a fixed alpha-angle cut-off. It has no flow dynamics, no spreading, no powder cloud and no size estimate.',
    'Wind loading uses one wind direction and the local aspect. It ignores terrain channelling, cross-loading in gullies and snow availability.',
  ],
  // statistics_and_safety_practice.md, section on existing tools and decision frameworks (Takeaway).
  bulletin: {
    quote: 'avalanche bulletins and the snowpack data they depend on do not exist for the high Himalaya',
    source: 'research_notes: statistics_and_safety_practice.md (Takeaway of the tools and decision-frameworks section)',
    verified: false,
    caveat: 'The same note records under Gaps that no source was found explicitly stating that no avalanche bulletin is issued for the 8000 m peaks; it is strongly implied but unconfirmed.',
  },
  use: 'Planning, briefing, rehearsal, logging and debrief only. Does not replace on-site assessment, training or judgement.',
};

// Every threshold below is a design parameter. None comes from the research notes.
export const PARAMS = {
  // General avalanche-science knowledge (classic slab release band), not from the research notes.
  releaseMinDeg: 30,
  releaseMaxDeg: 45,
  // General knowledge: alpha (release-to-toe) angles for long runouts are commonly quoted
  // near 18-25 degrees. Unverified here; 20 is an indicative middle value.
  alphaMinDeg: 20,
  fallSlopeMinDeg: 25,
  fallDropSteepDeg: 40,
  fallDropEasedDeg: 30,
  fallDropClassM: { moderate: 50, high: 300 },
  fallTraceMaxKm: 3,
  // Radius searched for steep ground next to the point (about two 30 m cells), so crests,
  // summits and cliff-top benches are not classed from their own near-zero gradient.
  fallSearchKm: 0.06,
  leeHalfWidthDeg: 45,
  windMinSlopeDeg: 10,
};

export const FLAGS = [
  'The 30-45 degree release band is general avalanche-science knowledge, not taken from the research notes, and unverified at source.',
  'The alpha-angle runout cut-off (default 20 degrees) is general knowledge and an indicative choice, not a sourced or calibrated value for Himalayan terrain.',
  'Fall-consequence thresholds (slope and drop classes), the 60 m search radius for adjacent steep ground and the lee-slope sector width are unsourced heuristics chosen for display only.',
  'The lowest fall-consequence class is "not-indicated": no steep ground was found within the search radius on smoothed 30 m terrain. It does not assert that the ground is safe.',
  'Outputs are indicative geometric classes. They carry no probability and must not be read as a forecast or a verdict.',
  `Unconfirmed in the research notes: "${LIMITS.bulletin.quote}" (strongly implied, no explicit source).`,
];

// Thresholds and notes here were written for slopes taken over 30-60 m. A finer grid reads
// steeper for the same ground, so hazard classes are not computed on it directly: the grid is
// first averaged to cells of about this size (slopeGridFor). Profiles and lines of sight keep
// the finer grid.
export const SLOPE_GRID_TARGET_M = 30;
const SLOPE_GRID_MAX_M = 32;

const slopeGridCache = new WeakMap();

/**
 * The grid hazard slopes are taken on, and how to say so.
 *   grid: the terrain itself on a 30 m grid; on a finer one, the same ground averaged to cells
 *         of about 30 m (core/terrain.js coarsenTerrain).
 *   baselineMatches: slope is taken over the same 30-60 m as on a 30 m grid; false only when
 *         a finer grid could not be averaged evenly and is used as it is. A matched baseline
 *         does not make the classes the same as the 30 m model's: see limitsFor.
 * opts.nativeSlope:true skips the averaging (for comparison and tests, never the default).
 */
export function slopeGridFor(terrain, opts = {}) {
  // The largest whole number of cells that does not pass the 30 m grids' own spacing (about
  // 31.3 m): 15.6 m cells are averaged in twos; a 20 m grid cannot be and is used as it is.
  const factor = Math.max(1, Math.floor(SLOPE_GRID_MAX_M / (terrain.spacingM ?? SLOPE_GRID_MAX_M)));
  if (factor === 1) return { grid: terrain, factor: 1, averaged: false, baselineMatches: !isFine(terrain) };
  if (opts.nativeSlope === true) return { grid: terrain, factor: 1, averaged: false, baselineMatches: false };
  let hit = slopeGridCache.get(terrain);
  if (hit === undefined) {
    const grid = coarsenTerrain(terrain, factor);
    hit = grid ? { grid, factor, averaged: true, baselineMatches: true } : { grid: terrain, factor: 1, averaged: false, baselineMatches: false };
    slopeGridCache.set(terrain, hit);
  }
  return hit;
}

const isFine = (terrain) => Number.isFinite(terrain.nominalM) && terrain.nominalM < 25;

/** Words for the grid the classes are computed on: "30 m terrain", "16 m terrain averaged to 30 m cells". */
function gridWords(terrain, sg) {
  if (!Number.isFinite(terrain.nominalM)) return { terrain: '30 m terrain', cell: '30 m', baseline: '30-60 m' };
  const n = sg.grid.nominalM;
  if (sg.averaged) return { terrain: `${terrain.nominalM} m terrain averaged to ${n} m cells`, cell: `${n} m`, baseline: `${n}-${2 * n} m` };
  return { terrain: `${n} m terrain`, cell: `${n} m`, baseline: `${n}-${2 * n} m` };
}

/** The basis line for hazard output on this terrain. On a 30 m grid it is BASIS, unchanged. */
export function basisFor(terrain, opts = {}) {
  const sg = slopeGridFor(terrain, opts);
  if (!isFine(terrain)) return BASIS;
  const w = gridWords(terrain, sg);
  return sg.averaged
    ? `geometry-only, ${w.terrain} (slope over ${w.baseline} as on the 30 m peaks; classes not directly comparable with theirs), not an avalanche forecast`
    : `geometry-only, ${w.terrain} at its own spacing (classes not comparable with peaks on 30 m terrain), not an avalanche forecast`;
}

// Section mean slopes measured on a named terrain file against the 30 m model, said in the
// limits so "same baseline" is not read as "same classes". Measured 2026-12-30 with
// hazardAlongRoute on both Everest routes (generator 2.0 file, fill mask in use); tests/terrain-hma.test.js repeats the measurement
// section by section and fails if the sentence stops covering it.
const SECTION_SLOPE_CHECKS = {
  'everest|hma8m-glo30-fill': 'Measured on this peak\u2019s two routes: five sections above about 8,300 m read 8 to 14 degrees steeper in mean slope than on the 30 m model (South Col route: Balcony to South Summit and South Summit to Hillary Step; North Col route: the three sections from the First Step to the summit). On the last section of the South Col route, Hillary Step to summit, five of the six samples sit at join steps beside a filled patch and are left out, so its mean rests on one sample and is not a comparison. Every other section is within 3 degrees.',
};

/** LIMITS for this terrain: the same object on a 30 m grid, with added notes on a finer one. */
export function limitsFor(terrain, opts = {}) {
  if (!isFine(terrain)) return LIMITS;
  const sg = slopeGridFor(terrain, opts);
  const tw = terrainWording(terrain);
  const w = gridWords(terrain, sg);
  const extra = [];
  const measured = terrain.gapFill?.mode === 'mask' ? SECTION_SLOPE_CHECKS[`${terrain.meta?.id}|${terrain.sourceKind}`] : null;
  extra.push(sg.averaged
    ? `This peak\u2019s terrain is a ${tw.grid} grid (${terrain.sourceLabel}). For these classes it is averaged to ${w.cell} cells, so that slope is taken over the same ${w.baseline} as on the peaks that use the 30 m model. Only that baseline is matched: the classes are not the 30 m model\u2019s, and are not directly comparable with peaks on 30 m terrain.${measured ? ` ${measured}` : ''} The profile and lines of sight use the ${tw.grid} grid.`
    : `This peak\u2019s terrain is a ${tw.grid} grid (${terrain.sourceLabel}) and slope is taken at that spacing, over ${tw.slopeBaseline}. Slopes read steeper than on the 30 m model for the same ground, so classes here are not comparable with peaks on 30 m terrain.`);
  if (terrain.gapFill) {
    const gf = terrain.gapFill;
    const share = gf.overallShare === null ? 'some' : `${(gf.overallShare * 100).toFixed(1)}%`;
    if (gf.mode === 'mask') {
      const reachM = Math.round(fillReachKm(PARAMS, sg.grid) * 1000);
      extra.push(`Where the finer data has gaps, mostly on steep walls, nodes are filled from the 30 m model (${share} of the grid is not measured 8 m data). ${seamNote(terrain)}`);
      const js = typeof terrain.joinSteps === 'function' ? terrain.joinSteps() : null;
      extra.push(`What this layer does at the joins, using the file\u2019s node-by-node fill mask. A join is a pair of neighbouring grid nodes of which one is measured and the other is not. Its height step is compared with the steps one node further out on each side; where it differs from their mean by more than two grid spacings (${js ? Math.round(js.thresholdM) : 31} m, a threshold chosen for this tool, not a figure from the data) it is treated as a step that is not on the mountain${js ? `: ${js.flaggedPairs.toLocaleString('en-GB')} of this file\u2019s ${js.pairs.toLocaleString('en-GB')} joins` : ''}. (1) A sampled point with such a join within ${reachM} m, the reach of its slope and of the start of its fall trace, is marked \u201cJoin step\u201d. It is left out of each section\u2019s slope range and mean, slope-band share, runout share, fall class, drop and lee share (the number left out is shown), and it gets no tint on the map. Clicking it still shows its own figures, labelled. (2) No runout trace is started from a slope-band cell whose slope is taken across such a join. (3) Every other point with filled nodes within that reach is marked \u201cFilled terrain\u201d and keeps its figures; part or all of them comes from the 30 m model\u2019s surface. What this does not do: a runout or fall trace that starts on clean ground can still run across a join step further down, and its drop then includes that step; and a join whose step is within the threshold is kept even if it is not real.`);
    } else {
      extra.push(`Where the finer data has gaps, mostly on steep walls, nodes are filled from the 30 m model (${share} of the grid). ${seamNote(terrain)} ${gf.maskNote ? 'The fill mask for this file is not in use, so' : 'The file records the filled share of each block, not which nodes are filled, so'} joins cannot be left out of the figures: every section and point in or beside a block of about ${Math.round(gf.blockKm * 1000)} m that holds filled nodes is marked \u201cFilled terrain\u201d, and its slope, fall and runout figures may include a step at a join. Fall and runout traces can also start or pass through filled terrain further away than the mark reaches.`);
    }
  }
  if (terrain.verticalShift) extra.push(`Heights from the finer data were shifted by one constant (${terrain.verticalShift.appliedM >= 0 ? '+' : ''}${terrain.verticalShift.appliedM} m) onto the 30 m model\u2019s vertical reference. Slopes are not affected; absolute heights carry that unmeasured error.`);
  return {
    ...LIMITS,
    basis: basisFor(terrain, opts),
    other: [
      ...LIMITS.other.map((t) => (t.startsWith('Elevations are DEM values')
        ? `Elevations are DEM values with an allowance (${tw.allowance})${terrain.gapFill ? '. Filled nodes are the 30 m model\u2019s heights, which can be 100 m or more low on steep ground' : ''}; see elevRangeM and elevUncertainty on each output.` : t)),
      ...extra,
    ],
  };
}

const DEG = 180 / Math.PI;

// How far from a point its slope and the start of its fall trace reach: the fall search radius
// plus one cell of the slope grid. Nodes of the terrain within this distance decide whether the
// point is on measured terrain, on filled terrain, or at a join between the two.
const fillReachKm = (p, slopeGrid) => p.fallSearchKm + Math.max(slopeGrid.cellXKm, slopeGrid.cellYKm);

// Per node of the slope grid: 1 where the terrain nodes its slope is taken from (one slope cell
// each side plus the averaging footprint) include a join between measured and filled terrain
// whose step slope does not explain (core/terrain.js joinSteps). Needs the per-node fill mask;
// null without it. Made once per terrain.
const joinMapCache = new WeakMap();
function joinMapFor(sourceTerrain, sg) {
  if (sourceTerrain.gapFill?.mode !== 'mask' || typeof sourceTerrain.joinSteps !== 'function') return null;
  let hit = joinMapCache.get(sg.grid);
  if (hit) return hit;
  const js = sourceTerrain.joinSteps();
  const flagged = js.flagged;
  const f = sg.factor, half = 2 * f - 1;
  const { cols, rows } = sourceTerrain, mc = sg.grid.cols, mr = sg.grid.rows;
  // Flagged nodes in each window of 2*half+1 along a row, then down the columns.
  const tmp = new Uint8Array(mc * rows);
  for (let r = 0; r < rows; r++) {
    for (let i = 0; i < mc; i++) {
      let k = 0;
      for (let c = Math.max(0, i * f - half), c1 = Math.min(cols - 1, i * f + half); c <= c1; c++) k += flagged[r * cols + c];
      tmp[r * mc + i] = k;
    }
  }
  const join = new Uint8Array(mc * mr);
  let joins = 0;
  for (let j = 0; j < mr; j++) {
    const r0 = Math.max(0, j * f - half), r1 = Math.min(rows - 1, j * f + half);
    for (let i = 0; i < mc; i++) {
      let k = 0;
      for (let r = r0; r <= r1 && k === 0; r++) k += tmp[r * mc + i];
      if (k > 0) { join[j * mc + i] = 1; joins++; }
    }
  }
  hit = { join, joins, pairs: js.pairs, flaggedPairs: js.flaggedPairs, thresholdM: js.thresholdM };
  joinMapCache.set(sg.grid, hit);
  return hit;
}

const NB = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]]; // [dCol, dRow]

const runoutCache = new WeakMap();

function resolveParams(opts = {}) {
  const p = { ...PARAMS };
  for (const k of Object.keys(PARAMS)) if (opts[k] !== undefined) p[k] = opts[k];
  return p;
}

// Runout grid: from every release cell follow the steepest-descent neighbour (D8). On flat
// ground keep the previous heading. Stop when the angle from the release point down to the
// current cell drops below alphaMinDeg, at a rise, or at the terrain edge.
export function computeRunout(sourceTerrain, opts = {}) {
  const p = resolveParams(opts);
  // Traced on the grid hazard slopes are taken on (the terrain itself on a 30 m grid), which
  // also keeps the cost the same for a finer file: cols and rows below are that grid's.
  const sgRun = slopeGridFor(sourceTerrain, opts);
  const terrain = sgRun.grid;
  const basis = basisFor(sourceTerrain, opts);
  // With the fill mask: no trace is started where the release cell's slope is taken across a
  // join between measured and filled terrain.
  const jm = joinMapFor(sourceTerrain, sgRun);
  const key = `${p.releaseMinDeg}|${p.releaseMaxDeg}|${p.alphaMinDeg}`;
  let perTerrain = runoutCache.get(terrain);
  if (!perTerrain) runoutCache.set(terrain, (perTerrain = new Map()));
  if (perTerrain.has(key)) return perTerrain.get(key);

  const { cols, rows, cellXKm, cellYKm } = terrain;
  const n = cols * rows;
  const z = new Float32Array(n);
  const release = new Uint8Array(n);
  let releaseCells = 0, releaseCellsAtJoins = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      z[i] = terrain.elevationAtGrid(c, r);
      const pt = terrain.gridToKm(c, r);
      const s = terrain.slopeDegAt(pt.x, pt.y);
      if (s >= p.releaseMinDeg && s <= p.releaseMaxDeg) {
        if (jm && jm.join[i]) releaseCellsAtJoins++;
        else { release[i] = 1; releaseCells++; }
      }
    }
  }
  const nbDistM = NB.map(([dc, dr]) => Math.hypot(dc * cellXKm, dr * cellYKm) * 1000);
  const tanAlpha = Math.tan(p.alphaMinDeg / DEG);
  const pathCount = new Uint16Array(n); // release traces passing through, own cell excluded
  const maxDropM = new Float32Array(n); // largest drop from a release cell that reaches here
  const maxSteps = (cols + rows) * 2;

  for (let start = 0; start < n; start++) {
    if (!release[start]) continue;
    let c = start % cols, r = (start - c) / cols;
    let horizM = 0, heading = -1;
    for (let step = 0; step < maxSteps; step++) {
      const here = r * cols + c;
      let best = -1, bestGrad = 0;
      for (let k = 0; k < 8; k++) {
        const nc = c + NB[k][0], nr = r + NB[k][1];
        if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
        const grad = (z[here] - z[nr * cols + nc]) / nbDistM[k];
        if (grad > bestGrad) { bestGrad = grad; best = k; }
      }
      if (best < 0) {
        if (heading < 0) break;
        const nc = c + NB[heading][0], nr = r + NB[heading][1];
        if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) break;
        if (z[nr * cols + nc] > z[here]) break;
        best = heading;
      }
      heading = best;
      c += NB[best][0]; r += NB[best][1];
      horizM += nbDistM[best];
      const i = r * cols + c;
      const drop = z[start] - z[i];
      if (drop / horizM < tanAlpha) break;
      if (pathCount[i] < 65535) pathCount[i]++;
      if (drop > maxDropM[i]) maxDropM[i] = drop;
    }
  }
  const result = { basis, cols, rows, release, pathCount, maxDropM, releaseCells, params: p };
  // Finer terrain with a fill mask only: cells in the slope band left out because they sit on a join.
  if (jm) result.releaseCellsAtJoins = releaseCellsAtJoins;
  perTerrain.set(key, result);
  return result;
}

function nearestCell(terrain, xKm, yKm) {
  const g = terrain.kmToGrid(xKm, yKm);
  const col = Math.min(terrain.cols - 1, Math.max(0, Math.round(g.col)));
  const row = Math.min(terrain.rows - 1, Math.max(0, Math.round(g.row)));
  return row * terrain.cols + col;
}

// Spread of slope across the surrounding cell: a geometric range, not a measurement error.
function slopeRange(terrain, xKm, yKm, centre) {
  let min = centre, max = centre;
  const hx = terrain.cellXKm / 2, hy = terrain.cellYKm / 2;
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const s = terrain.slopeDegAt(xKm + sx * hx, yKm + sy * hy);
    if (!Number.isFinite(s)) continue;
    if (s < min) min = s;
    if (s > max) max = s;
  }
  return { min, max };
}

// Follow the fall line downhill and record how far the ground drops before it eases below
// two thresholds. min = drop while it stays >= fallDropSteepDeg, max = while >= fallDropEasedDeg.
// z0 is the elevation the drop is measured from; it differs from the trace start when the
// trace begins on adjacent steep ground below a crest or bench.
function dropBelow(terrain, xKm, yKm, p, z0 = terrain.elevationAt(xKm, yKm)) {
  const stepKm = Math.min(terrain.cellXKm, terrain.cellYKm) / 2;
  let x = xKm, y = yKm, min = null, max = null, last = 0, truncated = false;
  for (let d = 0; ; d += stepKm) {
    const g = terrain.gradientAt(x, y);
    if (!g) { truncated = true; break; }
    const mag = Math.hypot(g.dzdx, g.dzdy);
    const slope = Math.atan(mag) * DEG;
    last = Math.max(last, z0 - terrain.elevationAt(x, y));
    if (min === null && slope < p.fallDropSteepDeg) min = last;
    if (slope < p.fallDropEasedDeg) { max = last; break; }
    if (d >= p.fallTraceMaxKm) { truncated = true; break; }
    x -= (g.dzdx / mag) * stepKm;
    y -= (g.dzdy / mag) * stepKm;
  }
  if (max === null) max = last;
  if (min === null) min = last;
  return { min, max, truncated };
}

// Steepest one-sided descent from the point to ground within fallSearchKm, in the 8 compass
// directions. A central difference cancels on a symmetric crest; this does not.
function steepestDescent(terrain, xKm, yKm, p) {
  const z0 = terrain.elevationAt(xKm, yKm);
  const best = { deg: 0, x: xKm, y: yKm };
  const ringKm = Math.min(terrain.cellXKm, terrain.cellYKm);
  const rings = Math.max(1, Math.round(p.fallSearchKm / ringKm));
  for (let k = 1; k <= rings; k++) {
    for (const [dx, dy] of NB) {
      const x = xKm + dx * k * ringKm, y = yKm + dy * k * ringKm;
      const z = terrain.elevationAt(x, y);
      if (!Number.isFinite(z)) continue;
      const deg = Math.atan2(z0 - z, Math.hypot(dx, dy) * k * ringKm * 1000) * DEG;
      if (deg > best.deg) { best.deg = deg; best.x = x; best.y = y; }
    }
  }
  return best;
}

function angleDiff(a, b) {
  return Math.abs(((a - b + 540) % 360) - 180);
}

// 'not-indicated' = no steep ground found nearby by this layer; it is not a "safe" class.
const FALL_ORDER = ['not-indicated', 'moderate', 'high', 'very-high'];

export function terrainHazardAt(sourceTerrain, xKm, yKm, opts = {}) {
  const p = resolveParams(opts);
  // Slope, aspect, runout and fall figures come from the slope grid; heights from the terrain.
  const sg = slopeGridFor(sourceTerrain, opts);
  const terrain = sg.grid;
  const gw = gridWords(sourceTerrain, sg);
  const base = { basis: basisFor(sourceTerrain, opts), x: xKm, y: yKm };
  if (!terrain.inBounds(xKm, yKm)) {
    return {
      ...base, inBounds: false, elevM: null, elevRangeM: null, elevUncertainty: sourceTerrain.elevUncertainty ?? null, slopeDeg: null, slopeDegRange: null, aspectDeg: null,
      avalancheSlope: null, runout: null, fallConsequence: null, windLoading: null,
      note: 'Point is outside the terrain; no indicators computed.',
    };
  }
  const slopeDeg = terrain.slopeDegAt(xKm, yKm);
  const aspectDeg = terrain.aspectDegAt(xKm, yKm);
  const range = slopeRange(terrain, xKm, yKm, slopeDeg);

  const inBand = slopeDeg >= p.releaseMinDeg && slopeDeg <= p.releaseMaxDeg;
  const avalancheSlope = {
    class: inBand ? 'in-release-band' : (slopeDeg < p.releaseMinDeg ? 'below-band' : 'above-band'),
    inReleaseBand: inBand,
    // The range may straddle a band edge even when the point value does not.
    rangeTouchesBand: range.max >= p.releaseMinDeg && range.min <= p.releaseMaxDeg,
    bandDeg: { min: p.releaseMinDeg, max: p.releaseMaxDeg },
    note: 'Slope-angle band only. Below-band ground can still be hit from above (see runout); above-band ground sheds snow often and can still release.',
  };

  const ro = computeRunout(sourceTerrain, { ...p, nativeSlope: opts.nativeSlope });
  const cell = nearestCell(terrain, xKm, yKm);
  const count = ro.pathCount[cell];
  const runout = {
    class: count > 0 ? 'beneath-release-slope' : 'no-trace-reaches',
    exposed: count > 0,
    releaseTracesThrough: count,
    maxReleaseDropM: count > 0 ? ro.maxDropM[cell] : null,
    alphaMinDeg: p.alphaMinDeg,
    uncertainty: 'Single-path trace with a fixed alpha-angle cut-off. "no-trace-reaches" does not mean out of reach: real flows spread, and serac-triggered or very large avalanches run further.',
  };

  // Gate on the steeper of the point slope and the steepest descent to nearby ground, and
  // trace the drop from whichever start gives the larger result.
  const near = steepestDescent(terrain, xKm, yKm, p);
  const fallSlopeDeg = Math.max(slopeDeg, near.deg);
  const z0 = terrain.elevationAt(xKm, yKm);
  let drop = { min: 0, max: 0, truncated: false };
  let traceFrom = null;
  if (slopeDeg >= p.fallDropEasedDeg) { drop = dropBelow(terrain, xKm, yKm, p); traceFrom = 'point'; }
  if (near.deg >= p.fallSlopeMinDeg && near.deg > slopeDeg) {
    const d = dropBelow(terrain, near.x, near.y, p, z0);
    if (traceFrom === null || d.max > drop.max) { drop = d; traceFrom = 'adjacent-ground'; }
  }
  let fallClass = FALL_ORDER[0];
  if (fallSlopeDeg >= p.fallSlopeMinDeg) {
    fallClass = drop.max >= p.fallDropClassM.high ? 'very-high' : (drop.max >= p.fallDropClassM.moderate ? 'high' : 'moderate');
  }
  const fallConsequence = {
    class: fallClass,
    // Slope the class is gated on: max of the point slope and steepestDescentDeg.
    fallSlopeDeg,
    steepestDescentDeg: near.deg,
    searchRadiusKm: p.fallSearchKm,
    traceFrom,
    dropBelowM: { min: drop.min, max: drop.max },
    dropTruncated: drop.truncated,
    uncertainty: `Drop is how far the fall line descends before the ground eases below ${p.fallDropSteepDeg} degrees (min) and ${p.fallDropEasedDeg} degrees (max) on ${gw.terrain}, traced from the point or from the steepest ground within ${Math.round(p.fallSearchKm * 1000)} m of it. Blind spots: a ridge crest, summit or cliff-top bench whose steep ground starts further away than that is classed "not-indicated", which means nothing steep was found nearby, not that a fall is harmless. Short cliffs are smoothed out, surface (ice, snow, rock) and fixed ropes are not considered, and class thresholds are unsourced.`,
  };

  let windLoading;
  const windFromDeg = opts.windFromDeg;
  if (!Number.isFinite(windFromDeg)) {
    windLoading = { class: 'unknown', windFromDeg: null, angleFromLeeDeg: null, note: 'No wind direction given.' };
  } else if (aspectDeg === null || slopeDeg < p.windMinSlopeDeg) {
    windLoading = { class: 'not-applicable-gentle', windFromDeg, angleFromLeeDeg: null, note: 'Ground too gentle for an aspect-based lee/windward class.' };
  } else {
    const angle = angleDiff(aspectDeg, (windFromDeg + 180) % 360);
    windLoading = {
      class: angle <= p.leeHalfWidthDeg ? 'lee' : (angle >= 180 - p.leeHalfWidthDeg ? 'windward' : 'cross'),
      windFromDeg,
      angleFromLeeDeg: angle,
      note: 'Aspect versus one wind direction. Says where drifted snow tends to deposit, not how much snow moved or whether a slab formed.',
    };
  }

  const out = {
    ...base, inBounds: true,
    // Height from the terrain itself (the finer grid where there is one), with its allowance.
    elevM: sg.averaged ? sourceTerrain.elevationAt(xKm, yKm) : z0,
    elevRangeM: sourceTerrain.elevRangeAt ? sourceTerrain.elevRangeAt(xKm, yKm) : null,
    elevUncertainty: sourceTerrain.elevUncertainty ?? null,
    slopeDeg, slopeDegRange: range, aspectDeg,
    avalancheSlope, runout, fallConsequence, windLoading,
  };
  if (isFine(sourceTerrain)) {
    // Finer terrain only, so output on a 30 m grid keeps its shape.
    out.slopeGrid = { spacingM: terrain.spacingM, averaged: sg.averaged, baselineMatches30m: sg.baselineMatches, words: gw.terrain };
    const share = sourceTerrain.gapShareAt ? sourceTerrain.gapShareAt(xKm, yKm) : 0;
    const reachKm = fillReachKm(p, terrain);
    const reachM = Math.round(reachKm * 1000);
    const count = sourceTerrain.fillCountIn ? sourceTerrain.fillCountIn(xKm, yKm, reachKm) : null;
    if (count) {
      // Per-node fill mask: the terrain's nodes within reach of this point's figures.
      //   measured: none of them is filled. filledNearby: some are. join: one of them is on a
      //   join between measured and filled terrain whose step slope does not explain.
      const join = count.stepNodes > 0, filledNearby = count.filled > 0 || join;
      const state = sourceTerrain.fillStateAt(xKm, yKm);
      out.gapFill = {
        mode: 'mask', share, nearShare: count.filled / count.nodes, nodes: count.nodes, filledNodes: count.filled,
        measured: !filledNearby, filledNearby, join, heightFilled: Boolean(state?.filled), heightLabel: state?.label ?? null, reachKm,
        note: join
          ? `Measured and filled terrain meet within ${reachM} m of this point at a height step that the slope on either side does not explain. The slope, fall and runout figures here may come from that step and not from the mountain, so this point is left out of the section figures and is not tinted. ${seamNote(sourceTerrain)}`
          : !filledNearby ? null
            : count.filled === count.nodes
              ? `Every grid node within ${reachM} m of this point is filled terrain, not measured 8 m data. The figures here come from the 30 m model\u2019s surface.`
              : `${count.filled} of the ${count.nodes} grid nodes within ${reachM} m of this point are filled terrain, not measured 8 m data. Where they meet the measured data here the step is no larger than the slope beside it explains, so the figures are kept; part of them comes from the 30 m model\u2019s surface.`,
      };
    } else {
      // Block rule: share is the block the point is in, nearShare the most filled block within
      // reach. Any share above zero is marked, because it is not known which nodes are filled.
      const nearShare = sourceTerrain.gapShareNear ? sourceTerrain.gapShareNear(xKm, yKm, reachKm) : share;
      const filledNearby = isFilledShare(nearShare);
      out.gapFill = { mode: sourceTerrain.gapFill ? 'blocks' : null, share, nearShare, measured: !filledNearby, filledNearby, join: false, reachKm, note: gapNote(sourceTerrain, nearShare, `in the most filled block within ${reachM} m of this point`) };
    }
  }
  return out;
}

function resolveSections(points, sections) {
  if (!sections) {
    return points.slice(1).map((pt, i) => ({
      sectionId: `leg-${i + 1}`, name: null,
      from: points[i].id ?? null, to: pt.id ?? null, fromIndex: i, toIndex: i + 1,
    }));
  }
  return sections.map((s) => {
    let fromIndex = Number.isInteger(s.fromIndex) ? s.fromIndex : points.findIndex((pt) => pt.id === s.from);
    let toIndex = Number.isInteger(s.toIndex) ? s.toIndex : points.findIndex((pt) => pt.id === s.to);
    const resolved = fromIndex >= 0 && toIndex >= 0 && fromIndex !== toIndex;
    if (resolved && fromIndex > toIndex) [fromIndex, toIndex] = [toIndex, fromIndex];
    return { sectionId: s.id ?? null, name: s.name ?? null, from: s.from ?? null, to: s.to ?? null, fromIndex, toIndex, resolved };
  });
}

// Per-section aggregation of the point indicators. opts.sections may be route.sections
// (matched to polyline points by waypoint id, so points need an id) or objects with
// fromIndex/toIndex. Without sections, each polyline leg is its own section.
// Fractions are shares of in-bounds samples, i.e. roughly shares of map distance.
// opts.placement (core/routes.js routePlacement) limits the sampling to what is placed on the
// terrain: a section is sampled along the mapped line where the
// route has one and a straight line between waypoints otherwise, and a section that runs to or through a waypoint
// that is not placed is not computed and says which waypoint.
const LINE_KIND_WORDS = Object.freeze({
  straight: 'straight lines between waypoints, which are not the route,',
  mapped: 'the mapped route line (OpenStreetMap), which is community-mapped and not surveyed,',
  mixed: 'the mapped route line (OpenStreetMap, community-mapped and not surveyed) and, where nothing is mapped, straight lines between waypoints, which are not the route,',
});
export function hazardAlongRoute(terrain, routePolylineKm, opts = {}) {
  const points = routePolylineKm.map(toPoint);
  const placement = opts.placement ?? null;
  const runs = placement ? placement.runs.map((r) => r.points.map(toPoint)) : null;
  const sg = slopeGridFor(terrain, opts);
  const gw = gridWords(terrain, sg);
  const basis = basisFor(terrain, opts);
  // Classes are sampled at the slope grid's spacing, so a finer file is sampled as densely as
  // a 30 m one; ascent and descent are summed on the terrain itself at its own spacing.
  const stepKm = opts.stepKm ?? Math.min(sg.grid.cellXKm, sg.grid.cellYKm);
  const out = [];
  for (const sec of resolveSections(points, opts.sections)) {
    const head = { basis, sectionId: sec.sectionId, name: sec.name, from: sec.from, to: sec.to };
    if (sec.resolved === false) {
      out.push({ ...head, resolved: false, samples: 0, note: 'Section waypoints not found on the polyline; nothing computed.' });
      continue;
    }
    let secPts = points.slice(sec.fromIndex, sec.toIndex + 1);
    let line = 'straight', lineJoins = null;
    if (runs) {
      const ids = secPts.map((pt) => pt.id);
      let found = null;
      for (const run of runs) {
        const a = run.findIndex((pt) => pt.id === ids[0]), b = run.findIndex((pt) => pt.id === ids[ids.length - 1]);
        if (a >= 0 && b >= 0 && a !== b) { found = run.slice(Math.min(a, b), Math.max(a, b) + 1); break; }
      }
      if (!found) {
        const missing = placement.waypoints.filter((w) => ids.includes(w.id) && !w.placed);
        const names = missing.map((w) => String(w.name ?? w.id).replace(/\s*\(.*\)\s*$/, ''));
        out.push({
          ...head, resolved: false, samples: 0, notPlaced: missing.map((w) => w.id),
          note: names.length
            ? `Not computed: ${names.join(' and ')} ${names.length > 1 ? 'are' : 'is'} not placed on the terrain (${missing.map((w) => w.noHeight ? 'no height given' : w.reason.replace(/^not placed on the terrain: its listed position does not match the ground \(|\)$/g, '')).join('; ')}), so this section is not sampled.`
            : 'Not computed: this section has nothing placed on the terrain to sample along.',
        });
        continue;
      }
      secPts = found;
      const secLegs = placement.legs.slice(sec.fromIndex, sec.toIndex);
      const kinds = new Set(secLegs.map((l) => l.kind));
      // A mapped leg can start or end with a straight join to a waypoint off the line.
      lineJoins = secLegs.map((l) => l.joinText).filter(Boolean).join('; ') || null;
      line = kinds.has('mapped') ? (kinds.has('chord') ? 'mixed' : 'mapped') : 'straight';
    }
    const prof = profileAlong(sg.grid, secPts, stepKm);
    const sums = sg.averaged ? profileAlong(terrain, secPts) : prof;
    let n = 0, inBounds = 0, atJoins = 0, filledNear = 0, band = 0, runout = 0, lee = 0, windward = 0, cross = 0, sum = 0;
    let sMin = Infinity, sMax = -Infinity, fallIdx = -1, dropMin = 0, dropMax = 0, truncated = false, descentMax = 0;
    const fallCounts = Object.fromEntries(FALL_ORDER.map((k) => [k, 0]));
    for (const s of prof.samples) {
      if (s.elevM === null) continue;
      const h = terrainHazardAt(terrain, s.x, s.y, opts);
      inBounds++;
      if (h.gapFill?.filledNearby) filledNear++;
      // A sample at a join between measured and filled terrain is counted and left out of
      // every figure below: its slope may be the step at the join, not the mountain.
      if (h.gapFill?.join) { atJoins++; continue; }
      n++;
      sum += h.slopeDeg;
      sMin = Math.min(sMin, h.slopeDeg); sMax = Math.max(sMax, h.slopeDeg);
      if (h.avalancheSlope.inReleaseBand) band++;
      if (h.runout.exposed) runout++;
      if (h.windLoading.class === 'lee') lee++;
      else if (h.windLoading.class === 'windward') windward++;
      else if (h.windLoading.class === 'cross') cross++;
      fallCounts[h.fallConsequence.class]++;
      fallIdx = Math.max(fallIdx, FALL_ORDER.indexOf(h.fallConsequence.class));
      descentMax = Math.max(descentMax, h.fallConsequence.steepestDescentDeg);
      dropMin = Math.max(dropMin, h.fallConsequence.dropBelowM.min);
      dropMax = Math.max(dropMax, h.fallConsequence.dropBelowM.max);
      truncated = truncated || h.fallConsequence.dropTruncated;
    }
    const frac = (k) => (n ? k / n : null);
    const windGiven = Number.isFinite(opts.windFromDeg);
    out.push({
      ...head, resolved: true,
      distanceKm: prof.totalDistKm,
      samples: inBounds,
      outOfBounds: prof.outOfBounds,
      ascentM: sums.ascentM, descentM: sums.descentM,
      // Finer terrain only. gapFill: how much of the line itself is filled terrain. fillSamples:
      // of the samples above, how many have filled terrain within reach of their figures, and
      // how many of those sit at a join and were left out of the figures below (mask only).
      ...(terrain.gapFill ? { gapFill: sums.gapFill, fillSamples: { mode: terrain.gapFill.mode, sampled: inBounds, counted: n, filledNearby: filledNear, leftOutAtJoins: atJoins } } : {}),
      elevUncertainty: terrain.elevUncertainty ?? null,
      slopeDeg: n ? { min: sMin, max: sMax, mean: sum / n } : null,
      avalancheSlope: { fractionInReleaseBand: frac(band) },
      runout: { fractionExposed: frac(runout) },
      fallConsequence: n ? {
        worstClass: FALL_ORDER[fallIdx],
        classCounts: fallCounts,
        // Largest one-sided descent to ground beside the line; slopeDeg above is the point
        // (central-difference) slope and reads near zero along a crest.
        steepestDescentDeg: descentMax,
        largestDropBelowM: { min: dropMin, max: dropMax },
        dropTruncated: truncated,
      } : null,
      windLoading: windGiven
        ? { windFromDeg: opts.windFromDeg, fractionLee: frac(lee), fractionCross: frac(cross), fractionWindward: frac(windward) }
        : { windFromDeg: null, fractionLee: null, fractionCross: null, fractionWindward: null },
      line, // 'mapped' | 'mixed' | 'straight'
      lineJoins, // 'includes a straight join, not mapped, of 0.62 km at ...', or null
      uncertainty: `Sampled along ${LINE_KIND_WORDS[line]}${lineJoins ? ` (${lineJoins})` : ''} on ${gw.terrain}; the climbed line can differ by hundreds of metres. Indicators are kept separate on purpose and are not a rating of the section.`,
    });
  }
  const result = { basis, stepKm, limits: limitsFor(terrain, opts), sections: out };
  if (isFine(terrain)) result.slopeGrid = { spacingM: sg.grid.spacingM, averaged: sg.averaged, baselineMatches30m: sg.baselineMatches, words: gw.terrain };
  return result;
}

const GEOMETRY_BLIND = new Set(['crevasse', 'serac', 'icefall', 'cold', 'altitude', 'crowding', 'rockfall']);

// Places documented route hazards and geometry-derived indicators side by side, one entry
// per route section. Deliberately produces no combined score, rank or verdict.
export function mergeWithRouteHazards(terrainDerived, sections) {
  const derived = Array.isArray(terrainDerived) ? terrainDerived : (terrainDerived?.sections ?? []);
  const byId = new Map(derived.map((d) => [d.sectionId, d]));
  // The wording travels with the derived figures: it names the grid they were computed on.
  const BASIS_HERE = (Array.isArray(terrainDerived) ? derived[0]?.basis : terrainDerived?.basis) ?? BASIS;
  const LIMITS_HERE = (Array.isArray(terrainDerived) ? null : terrainDerived?.limits) ?? LIMITS;
  return {
    basis: BASIS_HERE,
    combinedScore: null,
    note: 'Documented hazards and terrain-derived indicators are shown side by side and are not combined. An empty side means no information, not no hazard.',
    limits: LIMITS_HERE,
    sections: (sections ?? []).map((s) => {
      const hazards = s.hazards ?? [];
      return {
        basis: BASIS_HERE,
        sectionId: s.id, name: s.name ?? null, from: s.from ?? null, to: s.to ?? null,
        documented: {
          origin: 'route data file (from research notes; unverified at source)',
          hazards,
          fixedRope: s.fixedRope ?? null,
          // Documented hazard types this geometry layer has no way to show.
          notVisibleInTerrain: [...new Set(hazards.map((h) => h.type).filter((t) => GEOMETRY_BLIND.has(t)))],
        },
        terrainDerived: byId.get(s.id) ?? null,
      };
    }),
  };
}
