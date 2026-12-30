// Pure helpers for the Hazard review view: text for documented values, the overlay sampling
// grid around the route, camera poses per section and the profile chart geometry.
// No DOM and no hazard maths of its own: classes come from core/hazard.js results.

import { hasHeight } from '../../core/height.js';

export const NO_SOURCED_VALUE = 'no sourced value';

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const DASH = '\u2013';

// Overlay classes in drawing priority: where two apply to one cell the map shows the first
// that is switched on (the overlay holds one colour per cell). Cyan is kept for people and no
// class is green: green would read as a statement that the ground is fine.
export const OVERLAY_CLASSES = Object.freeze([
  { id: 'avalanche', label: 'Avalanche slope band', short: 'Slope band', color: '#FF7A5C', mark: 'A' },
  { id: 'runout', label: 'Runout exposure', short: 'Runout', color: '#FFD166', mark: 'R' },
  { id: 'fall', label: 'Fall consequence', short: 'Fall', color: '#FF9CF0', mark: 'F' },
  { id: 'lee', label: 'Lee loading', short: 'Lee', color: '#B9A8FF', mark: 'L' },
]);

// How serious a type of ground each class is, 0 to 1. The same number goes to a 3D host.
const CLASS_LEVEL = Object.freeze({ avalanche: 1, runout: 0.6, lee: 0.4 });
const FALL_LEVELS = Object.freeze([0, 0.33, 0.67, 1]); // by FALL_LEVEL: moderate, high, very high
export function classLevel(id, value = 1) {
  return id === 'fall' ? (FALL_LEVELS[value] ?? 1) : (CLASS_LEVEL[id] ?? 0.5);
}

// Outline of an area by level, and the two lines said with it: the same limits and the same words
// as the Unreal viewer (S8KEmbedSubsystem.cpp, ReadHazards and GetCaptions). A test compares them.
export const OUTLINE_LEVELS = Object.freeze({ solid: 0.8, dashed: 0.5 });
export const outlineFor = (level) => (level >= OUTLINE_LEVELS.solid ? 'solid' : level >= OUTLINE_LEVELS.dashed ? 'dashed' : 'dotted');
/**
 * How far the documented hazards of a route were checked at their sources, from the words of the route file itself.
 * No record of a check, or one that does not say so of the hazards, never reads as checked. Severity is
 * an editorial reading on every route, so the label says that wherever the notes were read.
 * { level: 'none' | 'part' | 'notes', label, text, open: [what the file lists as not checked] }
 */
export function hazardSourcing(route) {
  const v = route?.verification, flag = (route?.flags ?? []).find((f) => /^unverified-at-source/.test(f)) ?? '';
  const open = Array.isArray(v?.stillUnverified) ? v.stillUnverified.filter((t) => typeof t === 'string' && !t.startsWith('[superseded')) : [];
  if (!v || typeof v !== 'object' || !v.date) return { level: 'none', label: 'Unverified at source', text: 'The route file records no check of these hazards at their sources.', open };
  const on = String(v.date), severity = 'Severity 1 to 3 is an editorial reading, not a sourced figure.';
  if (/ hazard notes were read at source/.test(flag) && !/remaining hazard notes/.test(flag)) return { level: 'notes', label: 'Notes read, severity not sourced', text: `The hazard notes were read on their source pages on ${on}. ${severity}`, open };
  if (/reworded hazard notes were read|reworded hazard notes/.test(flag)) return { level: 'part', label: 'Partly checked', text: `Some hazard notes were read on their source pages on ${on}; the remaining hazard notes were not. ${severity}`, open };
  return { level: 'part', label: 'Not all checked', text: `Values of this route were read on source pages on ${on}. The route file does not say of each hazard whether it was, so take none of them as checked. ${severity}`, open };
}

export const HAZARD_NOTE = 'Hazard areas from slope shape only. Not an avalanche forecast.';
export const HAZARD_COLOUR = 'Colour: type of ground. Outline: how serious, not how likely.';
// What is said when the layer is on and there is nothing, or not yet anything, to see. Shared with
// the Unreal viewer (S8KEmbedSubsystem.cpp): ground without colour must never read as "no hazard".
export const HAZARD_SAY = Object.freeze({
  failed: 'Hazard areas could not be shown. This does not mean there is no hazard.',
  none: 'No ground here meets the slope limits. This does not mean there is no hazard.',
  working: 'Hazard areas are not shown yet.',
});

/**
 * Which HAZARD_SAY sentence applies inside a 3D host, and why: { say, why }, say null when the
 * cells are at the host and nothing is known to be wrong. own: what the page or the open view knows
 * of the set, { status, reason, sent }; without it nothing has been heard yet.
 */
export function hostHazardState({ own = null, refused = null, viewer = false, layerOn = true } = {}) {
  if (own?.status === 'failed') return { say: 'failed', why: own.reason ?? '' };
  if (refused) return { say: 'failed', why: `The 3D host refused the hazard cells: ${refused}` };
  if (!viewer) return { say: 'working', why: 'No 3D host is connected, so nothing is drawn' };
  if (!layerOn) return { say: 'working', why: 'The Hazards layer is switched off, so the 3D host does not draw them. Switch it on in the Live tab' };
  if (own?.status !== 'ready') return { say: 'working', why: '' };
  return { say: own.sent === 0 ? 'none' : null, why: '' };
}
/**
 * Marks for stretches that were not checked, one label each, where both ends are on the map. A label with the
 * names of its ends and no line: nothing here may be taken for the route. It stands midway between the ends.
 */
export function uncheckedMarks(coverage, placement, terrain = null) {
  const out = [], q = coverage.sections, wps = placement.waypoints, name = (w) => String(w.name).replace(/\s*\(.*\)\s*$/, '');
  for (let i = 0; i < q.length; i++) {
    if (q[i].group !== 'notChecked') continue;
    let j = i;
    while (q[j + 1]?.group === 'notChecked') j++;
    const a = wps[i], b = wps[j + 1];
    if (a.placed && b.placed && !q[i].part) {
      const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, ground = terrain ? terrain.elevationAt(x, y) : NaN;
      const label = `Not checked: ${name(a)} to ${name(b)}`;
      out.push({ id: `gap:${i}`, xKm: x, yKm: y, altM: Number.isFinite(ground) ? ground : (a.altM + b.altM) / 2, label, title: `${label}. This label is not a place on the route`, kind: 'unchecked' });
    }
    i = j;
  }
  return out;
}

/** The sentence with its reason after it. */
export const hazardWords = ({ say, why }) => (say ? `${HAZARD_SAY[say]}${why ? ` ${why.charAt(0).toUpperCase()}${why.slice(1).replace(/\.$/, '')}.` : ''}` : '');

export const HAZARD_KEY = 'Outline: solid most serious, dashed middle, dotted least.';

export const FALL_LEVEL = Object.freeze({ 'not-indicated': 0, moderate: 1, high: 2, 'very-high': 3 });

const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];

export function normaliseDeg(deg) {
  return ((Number(deg) % 360) + 360) % 360;
}

/** 270 -> "W". */
export function compassPoint(deg) {
  if (!isNum(deg)) return '';
  return COMPASS[Math.round(normaliseDeg(deg) / 22.5) % 16];
}

/** {min,max} hours -> "4–8 h"; null -> "no sourced value". */
export function hoursText(range) {
  if (!range || !isNum(range.min) || !isNum(range.max)) return NO_SOURCED_VALUE;
  return range.min === range.max ? `${range.min} h` : `${range.min}${DASH}${range.max} h`;
}

export function fixedRopeText(v) {
  if (v === true) return 'yes';
  if (v === false) return 'no';
  return NO_SOURCED_VALUE;
}

export function severityText(n) {
  return [1, 2, 3].includes(n) ? `severity ${n} of 3` : 'severity not given';
}

/** Listed altitude span of a section from its two waypoints (route data, not terrain). null when either has no height given. */
export function sectionAltRange(route, section) {
  const byId = new Map((route?.waypoints ?? []).map((w) => [w.id, w]));
  const ends = [byId.get(section.from), byId.get(section.to)].filter((w) => w && hasHeight(w));
  if (ends.length < 2) return null;
  return {
    min: Math.min(...ends.map((w) => w.altM.min)),
    max: Math.max(...ends.map((w) => w.altM.max)),
    fromM: ends[0].altM.typical,
    toM: ends[1].altM.typical,
  };
}

/** Share 0..1 -> "28%"; null -> em dash. */
export function shareText(f) {
  return isNum(f) ? `${Math.round(f * 100)}%` : '\u2014';
}

/** Polyline index span of a section, low index first, or null when a waypoint is missing. */
export function sectionSpan(polyline, section) {
  const a = polyline.findIndex((p) => p.id === section.from);
  const b = polyline.findIndex((p) => p.id === section.to);
  if (a < 0 || b < 0 || a === b) return null;
  return { fromIndex: Math.min(a, b), toIndex: Math.max(a, b) };
}

/** Midpoint (by chord distance) of a section's part of the polyline. */
export function sectionMidpoint(polyline, section) {
  const span = sectionSpan(polyline, section);
  if (!span) return null;
  const pts = polyline.slice(span.fromIndex, span.toIndex + 1);
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  let left = total / 2;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    if (left <= d || i === pts.length - 1) {
      const t = d > 0 ? Math.min(1, left / d) : 0;
      return {
        x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t,
        y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t,
        altM: isNum(pts[i].altM) && isNum(pts[i - 1].altM) ? pts[i - 1].altM + (pts[i].altM - pts[i - 1].altM) * t : null,
        lengthKm: total,
      };
    }
    left -= d;
  }
  return null;
}

/**
 * Camera pose that frames one section: stood back down the line of travel and raised, so
 * the section runs away from the viewer and higher ground is behind it, not in front.
 */
export function sectionPose(polyline, section) {
  const span = sectionSpan(polyline, section);
  const mid = sectionMidpoint(polyline, section);
  if (!span || !mid || mid.altM === null) return null;
  const a = polyline[span.fromIndex], b = polyline[span.toIndex];
  let vx = b.x - a.x, vy = b.y - a.y;
  const len = Math.hypot(vx, vy);
  if (len > 1e-6) { vx /= len; vy /= len; } else { vx = 0; vy = 1; }
  const dist = Math.min(9, Math.max(1.6, mid.lengthKm * 1.5 + 0.9));
  return {
    target: { xKm: mid.x, yKm: mid.y, altM: mid.altM },
    position: { xKm: mid.x - vx * dist * 0.85, yKm: mid.y - vy * dist * 0.85, altM: mid.altM + dist * 520 },
  };
}

/**
 * Sample points around the route on a square grid of cellKm, aligned to the origin given
 * (the terrain's south-west corner) so each point is the centre of one overlay cell.
 * Returns unique {x, y} within halfWidthKm of any leg and inside bounds.
 * polyline may be an array of polylines: the stretches of a route that has gaps.
 */
export function corridorPoints(polyline, { halfWidthKm = 0.4, cellKm = 0.0625, bounds = null, originX = 0, originY = 0 } = {}) {
  if (!(cellKm > 0)) throw new RangeError('cellKm must be > 0');
  const seen = new Set();
  const out = [];
  const idx = (v, o) => Math.floor((v - o) / cellKm);
  // One polyline, or several (a route with gaps is several stretches); nothing joins two of them.
  const lines = Array.isArray(polyline[0]) ? polyline : [polyline];
  for (const line of lines) for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i];
    const i0 = idx(Math.min(a.x, b.x) - halfWidthKm, originX), i1 = idx(Math.max(a.x, b.x) + halfWidthKm, originX);
    const j0 = idx(Math.min(a.y, b.y) - halfWidthKm, originY), j1 = idx(Math.max(a.y, b.y) + halfWidthKm, originY);
    const dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy;
    for (let j = j0; j <= j1; j++) {
      for (let k = i0; k <= i1; k++) {
        const x = originX + (k + 0.5) * cellKm, y = originY + (j + 0.5) * cellKm;
        const t = len2 > 0 ? Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy) / len2)) : 0;
        if (Math.hypot(x - (a.x + dx * t), y - (a.y + dy * t)) > halfWidthKm) continue;
        if (bounds && (x < bounds.x0 || x > bounds.x1 || y < bounds.y0 || y > bounds.y1)) continue;
        const key = `${k},${j}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ x, y });
      }
    }
  }
  return out;
}

/** Which overlay classes a core terrainHazardAt result falls in. fall carries its level 1..3. */
export function classesOf(h) {
  // A point at a join step between measured and filled terrain (finer files with a fill mask)
  // is in no class: its figures may come from the step, not from the mountain.
  if (!h || h.inBounds === false || h.gapFill?.join) return { avalanche: false, runout: false, fall: 0, lee: false };
  return {
    avalanche: Boolean(h.avalancheSlope?.inReleaseBand),
    runout: Boolean(h.runout?.exposed),
    fall: FALL_LEVEL[h.fallConsequence?.class] ?? 0,
    lee: h.windLoading?.class === 'lee',
  };
}

/**
 * Cells for terrainView.setHazardCells from sampled points [{x, y, classes}].
 * One cell per point: the first enabled class in OVERLAY_CLASSES order that applies.
 * Classes stay separate; nothing is added up.
 */
export function overlayCells(samples, enabled, cellKm) {
  const cells = [];
  const counts = Object.fromEntries(OVERLAY_CLASSES.map((c) => [c.id, 0]));
  for (const s of samples) {
    let drawn = false;
    for (const c of OVERLAY_CLASSES) {
      const v = s.classes[c.id];
      if (!enabled[c.id] || !v) continue;
      counts[c.id]++;
      if (drawn) continue;
      drawn = true;
      cells.push({
        x: s.x, y: s.y, sizeKm: cellKm, kind: c.id, color: c.color,
        level: classLevel(c.id, Number(v)), // decides the outline; the fill is flat
      });
    }
  }
  return { cells, counts, sampled: samples.length };
}

/**
 * Distance span of each section along a core profileAlong result, matched through the
 * samples' vertexIndex (set where a sample sits on a polyline vertex).
 */
export function sectionMarks(samples, polyline, sections) {
  const distAtVertex = new Map();
  for (const s of samples) if (Number.isInteger(s.vertexIndex)) distAtVertex.set(s.vertexIndex, s.distKm);
  return sections.map((sec, i) => {
    const span = sectionSpan(polyline, sec);
    const startKm = span ? distAtVertex.get(span.fromIndex) : undefined;
    const endKm = span ? distAtVertex.get(span.toIndex) : undefined;
    const ok = isNum(startKm) && isNum(endKm);
    return { id: sec.id, name: sec.name ?? sec.id, number: i + 1, startKm: ok ? startKm : null, endKm: ok ? endKm : null };
  });
}

/**
 * A section's stretch of the line figures are measured along: the points between its two waypoints on one
 * unbroken stretch (core/routes.js routePlacement().runs), or null when the section runs to or
 * through a waypoint that is not placed on the terrain.
 */
export function sectionPath(placement, section) {
  for (const run of placement?.runs ?? []) {
    const a = run.points.findIndex((p) => p.id === section.from), b = run.points.findIndex((p) => p.id === section.to);
    if (a >= 0 && b >= 0 && a !== b) return run.points.slice(Math.min(a, b), Math.max(a, b) + 1);
  }
  return null;
}

/** The upper part of a route, for a map with no room for all of it: the placed waypoints in the top 40 % of its height, two at least. */
export function upperRoute(placement) {
  const pts = [...(placement?.placed ?? [])].sort((a, b) => a.altM - b.altM);
  if (pts.length < 3) return pts;
  const lo = pts[0].altM, hi = pts[pts.length - 1].altM;
  const top = pts.filter((p) => p.altM >= hi - 0.4 * (hi - lo));
  return top.length > 1 ? top : pts.slice(-2);
}

/**
 * One profile over a route that may have gaps: each unbroken stretch is profiled on its own
 * (profileAlong is core/terrain.js profileAlong) and the stretches are laid end to end with a
 * break between them. Nothing is sampled across a gap. Returns the fields the profile panel
 * reads from a single profile, plus:
 *   polyline: the points the samples' vertexIndex refers to (all stretches, in order)
 *   stretches: [{ fromId, toId, fromName, toName, startKm, endKm, lengthKm }]
 *   breaksKm: where one stretch ends and the next begins on the distance axis
 */
export function profileOverRuns(profileAlong, terrain, placement, { gapShare = 0.04 } = {}) {
  const runs = (placement?.runs ?? []).filter((r) => r.points.length > 1);
  const parts = runs.map((r) => profileAlong(terrain, r.points));
  const lengthKm = parts.reduce((sum, p) => sum + p.totalDistKm, 0);
  const gapKm = parts.length > 1 ? Math.max(0.05, lengthKm * gapShare) : 0;
  const samples = [], polyline = [], stretches = [], breaksKm = [];
  let dist = 0, outOfBounds = 0;
  const sumRange = (key) => (parts.length && parts.every((p) => p[key]) ? { min: parts.reduce((a, p) => a + p[key].min, 0), max: parts.reduce((a, p) => a + p[key].max, 0) } : null);
  parts.forEach((p, k) => {
    if (k > 0) {
      // A break: the chart's lines stop here and start again after the gap.
      samples.push({ distKm: dist - gapKm / 2, x: null, y: null, elevM: null, elevRangeM: null, terrainSlopeDeg: null, gradeDeg: null, vertexIndex: null, gap: true });
      breaksKm.push(dist - gapKm / 2);
    }
    const base = polyline.length;
    for (const sm of p.samples) samples.push({ ...sm, distKm: sm.distKm + dist, vertexIndex: Number.isInteger(sm.vertexIndex) ? sm.vertexIndex + base : null });
    polyline.push(...runs[k].points);
    const first = runs[k].points[0], last = runs[k].points[runs[k].points.length - 1];
    stretches.push({ fromId: first.id, toId: last.id, fromName: first.name, toName: last.name, startKm: dist, endKm: dist + p.totalDistKm, lengthKm: p.totalDistKm });
    outOfBounds += p.outOfBounds;
    dist += p.totalDistKm + (k < parts.length - 1 ? gapKm : 0);
  });
  const fills = parts.map((p) => p.gapFill).filter(Boolean);
  const sum = (key) => fills.reduce((a, g) => a + (g[key] ?? 0), 0);
  return {
    samples, polyline, stretches, breaksKm,
    totalDistKm: lengthKm, axisKm: dist, stepKm: parts[0]?.stepKm ?? null, outOfBounds,
    elevUncertainty: parts[0]?.elevUncertainty ?? terrain.elevUncertainty ?? null,
    elevAllowanceMaxM: parts.length ? Math.max(...parts.map((p) => p.elevAllowanceMaxM)) : null,
    ascentRangeM: sumRange('ascentRangeM'), descentRangeM: sumRange('descentRangeM'),
    gapFill: fills.length ? {
      mode: fills[0].mode, crossesFilled: fills.some((g) => g.crossesFilled), crossesNotable: fills.some((g) => g.crossesNotable),
      filledKm: sum('filledKm'), measuredKm: sum('measuredKm'), notableKm: sum('notableKm'), totalKm: sum('totalKm'),
      maxShare: Math.max(...fills.map((g) => g.maxShare ?? 0)), slopeFilledSamples: sum('slopeFilledSamples'),
    } : null,
    missing: (placement?.gaps ?? []).map((g) => g.text),
    usesMappedLine: (placement?.legs ?? []).some((l) => l.kind === 'mapped'),
  };
}

/**
 * Listed altitudes for the profile chart: the waypoints that lie on the profiled stretches, at
 * their distance on the profile's axis. A waypoint that is not placed has no distance and is
 * not in this list; the panel names it in words instead.
 */
export function listedOnProfile(profile) {
  const at = new Map();
  for (const s of profile.samples) if (Number.isInteger(s.vertexIndex)) at.set(s.vertexIndex, s.distKm);
  return profile.polyline.map((p, i) => (p.id && at.has(i)
    ? { id: p.id, name: p.name, distKm: at.get(i), altM: p.altM, altMinM: p.altMinM ?? p.altM, altMaxM: p.altMaxM ?? p.altM } : null)).filter(Boolean);
}

/** Listed waypoint altitudes against cumulative chord distance; used when there is no terrain. */
export function listedProfile(polyline) {
  let dist = 0;
  return polyline.map((p, i) => {
    if (i > 0) dist += Math.hypot(p.x - polyline[i - 1].x, p.y - polyline[i - 1].y);
    return { id: p.id, name: p.name, distKm: dist, altM: p.altM, altMinM: p.altMinM ?? p.altM, altMaxM: p.altMaxM ?? p.altM };
  });
}

function niceStep(span, target) {
  const raw = span / Math.max(1, target);
  const pow = 10 ** Math.floor(Math.log10(raw));
  const f = raw / pow;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * pow;
}

export function ticks(min, max, target = 4) {
  if (!isNum(min) || !isNum(max) || !(max > min)) return [];
  const step = niceStep(max - min, target);
  const out = [];
  for (let v = Math.ceil(min / step - 1e-9) * step; v <= max + step * 1e-9; v += step) out.push(Number(v.toFixed(6)));
  return out;
}

// Path through the points, broken where a value is missing (samples outside the terrain).
function linePath(xs, ys) {
  let d = '', pen = false;
  for (let i = 0; i < xs.length; i++) {
    if (!isNum(ys[i])) { pen = false; continue; }
    d += `${pen ? 'L' : 'M'}${xs[i].toFixed(1)},${ys[i].toFixed(1)} `;
    pen = true;
  }
  return d.trim();
}

function bandPath(xs, upper, lower) {
  let d = '', run = [];
  const flush = () => {
    if (run.length > 1) {
      d += 'M' + run.map((i) => `${xs[i].toFixed(1)},${upper[i].toFixed(1)}`).join(' L')
        + ' L' + run.slice().reverse().map((i) => `${xs[i].toFixed(1)},${lower[i].toFixed(1)}`).join(' L') + ' Z ';
    }
    run = [];
  };
  for (let i = 0; i < xs.length; i++) {
    if (isNum(upper[i]) && isNum(lower[i])) run.push(i); else flush();
  }
  flush();
  return d.trim();
}

function slopeFilledSpans(samples, xs) {
  const out = [];
  let from = -1;
  for (let i = 0; i <= samples.length; i++) {
    if (samples[i]?.slopeFilled === true) { if (from < 0) from = i; continue; }
    if (from >= 0) out.push([xs[from], Math.max(xs[i - 1], xs[from] + 1.5)]);
    from = -1;
  }
  return out;
}

/**
 * Geometry of the two stacked charts: elevation (line plus its range band) above terrain
 * slope, sharing the distance axis. Plain numbers in, SVG path strings and scales out.
 *   samples: core profileAlong samples; listed: listedProfile() points (route altitudes)
 */
export function profileGeometry({
  samples = [], listed = [], width = 1000, elevH = 180, slopeH = 80, gap = 26,
  padL = 54, padR = 12, padT = 18, slopeMaxDeg = 70,
} = {}) {
  const dists = [...samples.map((s) => s.distKm), ...listed.map((p) => p.distKm)].filter(isNum);
  const totalKm = dists.length ? Math.max(...dists) : 0;
  const elevs = [
    ...samples.flatMap((s) => (s.elevRangeM ? [s.elevRangeM.min, s.elevRangeM.max] : [])),
    ...listed.flatMap((p) => [p.altMinM, p.altMaxM]),
  ].filter(isNum);
  const lo = elevs.length ? Math.min(...elevs) : 0, hi = elevs.length ? Math.max(...elevs) : 1;
  const pad = Math.max(50, (hi - lo) * 0.05);
  const elevMin = Math.floor((lo - pad) / 100) * 100, elevMax = Math.ceil((hi + pad) / 100) * 100;
  const plotW = Math.max(10, width - padL - padR);
  const x = (km) => padL + (totalKm > 0 ? (km / totalKm) * plotW : 0);
  const yElev = (m) => padT + (1 - (m - elevMin) / (elevMax - elevMin)) * elevH;
  const slopeTop = padT + elevH + gap;
  const ySlope = (deg) => slopeTop + (1 - Math.min(slopeMaxDeg, Math.max(0, deg)) / slopeMaxDeg) * slopeH;
  const xs = samples.map((s) => x(s.distKm));
  const hasSlope = samples.some((s) => isNum(s.terrainSlopeDeg));
  return {
    x, yElev, ySlope, totalKm, elevMin, elevMax, slopeMaxDeg, padL, padR, padT, plotW, elevH, slopeH, slopeTop, hasSlope,
    height: hasSlope ? slopeTop + slopeH + 22 : padT + elevH + 22,
    elevPath: linePath(xs, samples.map((s) => (isNum(s.elevM) ? yElev(s.elevM) : null))),
    elevBandPath: bandPath(xs,
      samples.map((s) => (s.elevRangeM ? yElev(s.elevRangeM.max) : null)),
      samples.map((s) => (s.elevRangeM ? yElev(s.elevRangeM.min) : null))),
    // [x0, x1] stretches where the slope rests on filled terrain (core profileAlong slopeFilled).
    slopeFilledSpans: slopeFilledSpans(samples, xs),
    slopePath: linePath(xs, samples.map((s) => (isNum(s.terrainSlopeDeg) ? ySlope(s.terrainSlopeDeg) : null))),
    listedPath: linePath(listed.map((p) => x(p.distKm)), listed.map((p) => (isNum(p.altM) ? yElev(p.altM) : null))),
    elevTicks: ticks(elevMin, elevMax, 4),
    distTicks: ticks(0, totalKm, width < 520 ? 4 : 8),
  };
}

// The Live view's Hazards layer and the cells sent to a 3D host: the same geometry-derived
// classes as this tab's defaults, within a corridor along the mapped line or a straight line between placed waypoints.
export const ROUTE_HAZARD_LAYER = Object.freeze({
  halfWidthKm: 0.45, grid: 512, windFromDeg: 270,
  enabled: Object.freeze({ avalanche: true, runout: true, fall: false, lee: false }),
});

/**
 * Overlay cells along a route for ROUTE_HAZARD_LAYER: { cells, counts, sampled, cellKm }.
 * hazard is core/hazard.js; poly is the route polyline in local kilometres, or the list of
 * stretches of a route with gaps (core/routes.js routeLines): no cell is sampled along a gap.
 */
export function routeHazardCells(hazard, terrain, poly, layer = ROUTE_HAZARD_LAYER) {
  const cellKm = (terrain.x1Km - terrain.x0Km) / layer.grid;
  const pts = corridorPoints(poly, {
    halfWidthKm: layer.halfWidthKm, cellKm, originX: terrain.x0Km, originY: terrain.y0Km,
    bounds: { x0: terrain.x0Km, x1: terrain.x1Km, y0: terrain.y0Km, y1: terrain.y1Km },
  });
  const samples = pts.map((p) => ({ x: p.x, y: p.y, classes: classesOf(hazard.terrainHazardAt(terrain, p.x, p.y, { windFromDeg: layer.windFromDeg })) }));
  return { ...overlayCells(samples, layer.enabled, cellKm), cellKm };
}
