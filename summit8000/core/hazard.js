// Terrain-derived hazard indicators. Everything here is computed from surface geometry only.
// These are indicative classes for planning, briefing and debrief; they are not an avalanche
// forecast and never a go/no-go output. Documented route hazards are kept beside these
// indicators (mergeWithRouteHazards) and are never combined with them into one score.

import { profileAlong, toPoint } from './terrain.js';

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
  leeHalfWidthDeg: 45,
  windMinSlopeDeg: 10,
};

export const FLAGS = [
  'The 30-45 degree release band is general avalanche-science knowledge, not taken from the research notes, and unverified at source.',
  'The alpha-angle runout cut-off (default 20 degrees) is general knowledge and an indicative choice, not a sourced or calibrated value for Himalayan terrain.',
  'Fall-consequence thresholds (slope and drop classes) and the lee-slope sector width are unsourced heuristics chosen for display only.',
  'Outputs are indicative geometric classes. They carry no probability and must not be read as a forecast or a verdict.',
  `Unconfirmed in the research notes: "${LIMITS.bulletin.quote}" (strongly implied, no explicit source).`,
];

const DEG = 180 / Math.PI;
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
export function computeRunout(terrain, opts = {}) {
  const p = resolveParams(opts);
  const key = `${p.releaseMinDeg}|${p.releaseMaxDeg}|${p.alphaMinDeg}`;
  let perTerrain = runoutCache.get(terrain);
  if (!perTerrain) runoutCache.set(terrain, (perTerrain = new Map()));
  if (perTerrain.has(key)) return perTerrain.get(key);

  const { cols, rows, cellXKm, cellYKm } = terrain;
  const n = cols * rows;
  const z = new Float32Array(n);
  const release = new Uint8Array(n);
  let releaseCells = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      z[i] = terrain.elevationAtGrid(c, r);
      const pt = terrain.gridToKm(c, r);
      const s = terrain.slopeDegAt(pt.x, pt.y);
      if (s >= p.releaseMinDeg && s <= p.releaseMaxDeg) { release[i] = 1; releaseCells++; }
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
  const result = { basis: BASIS, cols, rows, release, pathCount, maxDropM, releaseCells, params: p };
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
function dropBelow(terrain, xKm, yKm, p) {
  const z0 = terrain.elevationAt(xKm, yKm);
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

function angleDiff(a, b) {
  return Math.abs(((a - b + 540) % 360) - 180);
}

const FALL_ORDER = ['low', 'moderate', 'high', 'very-high'];

export function terrainHazardAt(terrain, xKm, yKm, opts = {}) {
  const p = resolveParams(opts);
  const base = { basis: BASIS, x: xKm, y: yKm };
  if (!terrain.inBounds(xKm, yKm)) {
    return {
      ...base, inBounds: false, elevM: null, slopeDeg: null, slopeDegRange: null, aspectDeg: null,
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

  const ro = computeRunout(terrain, p);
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

  const drop = slopeDeg >= p.fallDropEasedDeg ? dropBelow(terrain, xKm, yKm, p) : { min: 0, max: 0, truncated: false };
  let fallClass = 'low';
  if (slopeDeg >= p.fallSlopeMinDeg) {
    fallClass = drop.max >= p.fallDropClassM.high ? 'very-high' : (drop.max >= p.fallDropClassM.moderate ? 'high' : 'moderate');
  }
  const fallConsequence = {
    class: fallClass,
    dropBelowM: { min: drop.min, max: drop.max },
    dropTruncated: drop.truncated,
    uncertainty: `Drop is how far the fall line descends before the ground eases below ${p.fallDropSteepDeg} degrees (min) and ${p.fallDropEasedDeg} degrees (max) on 30 m terrain. Short cliffs are smoothed out, surface (ice, snow, rock) and fixed ropes are not considered, and class thresholds are unsourced.`,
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

  return {
    ...base, inBounds: true,
    elevM: terrain.elevationAt(xKm, yKm),
    slopeDeg, slopeDegRange: range, aspectDeg,
    avalancheSlope, runout, fallConsequence, windLoading,
  };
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
export function hazardAlongRoute(terrain, routePolylineKm, opts = {}) {
  const points = routePolylineKm.map(toPoint);
  const stepKm = opts.stepKm ?? Math.min(terrain.cellXKm, terrain.cellYKm);
  const out = [];
  for (const sec of resolveSections(points, opts.sections)) {
    const head = { basis: BASIS, sectionId: sec.sectionId, name: sec.name, from: sec.from, to: sec.to };
    if (sec.resolved === false) {
      out.push({ ...head, resolved: false, samples: 0, note: 'Section waypoints not found on the polyline; nothing computed.' });
      continue;
    }
    const prof = profileAlong(terrain, points.slice(sec.fromIndex, sec.toIndex + 1), stepKm);
    let n = 0, band = 0, runout = 0, lee = 0, windward = 0, cross = 0, sum = 0;
    let sMin = Infinity, sMax = -Infinity, fallIdx = -1, dropMin = 0, dropMax = 0, truncated = false;
    const fallCounts = Object.fromEntries(FALL_ORDER.map((k) => [k, 0]));
    for (const s of prof.samples) {
      if (s.elevM === null) continue;
      const h = terrainHazardAt(terrain, s.x, s.y, opts);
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
      dropMin = Math.max(dropMin, h.fallConsequence.dropBelowM.min);
      dropMax = Math.max(dropMax, h.fallConsequence.dropBelowM.max);
      truncated = truncated || h.fallConsequence.dropTruncated;
    }
    const frac = (k) => (n ? k / n : null);
    const windGiven = Number.isFinite(opts.windFromDeg);
    out.push({
      ...head, resolved: true,
      distanceKm: prof.totalDistKm,
      samples: n,
      outOfBounds: prof.outOfBounds,
      ascentM: prof.ascentM, descentM: prof.descentM,
      slopeDeg: n ? { min: sMin, max: sMax, mean: sum / n } : null,
      avalancheSlope: { fractionInReleaseBand: frac(band) },
      runout: { fractionExposed: frac(runout) },
      fallConsequence: n ? {
        worstClass: FALL_ORDER[fallIdx],
        classCounts: fallCounts,
        largestDropBelowM: { min: dropMin, max: dropMax },
        dropTruncated: truncated,
      } : null,
      windLoading: windGiven
        ? { windFromDeg: opts.windFromDeg, fractionLee: frac(lee), fractionCross: frac(cross), fractionWindward: frac(windward) }
        : { windFromDeg: null, fractionLee: null, fractionCross: null, fractionWindward: null },
      uncertainty: 'Sampled along straight legs between waypoints on 30 m terrain; the climbed line can differ by hundreds of metres. Indicators are kept separate on purpose and are not a rating of the section.',
    });
  }
  return { basis: BASIS, stepKm, limits: LIMITS, sections: out };
}

const GEOMETRY_BLIND = new Set(['crevasse', 'serac', 'icefall', 'cold', 'altitude', 'crowding', 'rockfall']);

// Places documented route hazards and geometry-derived indicators side by side, one entry
// per route section. Deliberately produces no combined score, rank or verdict.
export function mergeWithRouteHazards(terrainDerived, sections) {
  const derived = Array.isArray(terrainDerived) ? terrainDerived : (terrainDerived?.sections ?? []);
  const byId = new Map(derived.map((d) => [d.sectionId, d]));
  return {
    basis: BASIS,
    combinedScore: null,
    note: 'Documented hazards and terrain-derived indicators are shown side by side and are not combined. An empty side means no information, not no hazard.',
    limits: LIMITS,
    sections: (sections ?? []).map((s) => {
      const hazards = s.hazards ?? [];
      return {
        basis: BASIS,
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
