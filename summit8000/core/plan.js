// Expedition plan, schedule, arrival projection, oxygen arithmetic and decision log.
// Planning/briefing/debrief aid only: every output is a number, a time or a boolean
// comparison. Nothing here returns advice or a go/no-go verdict.

export const NEPAL_UTC_OFFSET_MIN = 345; // UTC+5:45

// Status of the constants and assumptions used in this module, carried as data.
export const FLAGS = Object.freeze([
  'Oxygen figures are ideal arithmetic (litres / flow). Unusable residual pressure, cold, leaks and regulator error are not modelled and no sourced correction was found, so real endurance is lower by an unquantified amount (physiology_models.md section 5, "[my calculation] Cylinder endurance").',
  'REFERENCE_CYLINDER_LITRES (1200 L for a 4 L / 300 bar cylinder) is a manufacturer figure taken from a search-result extract, unverified at source (physiology_models.md section 5).',
  'The arrival band is expected +/- bandK x pace standard deviation. bandK = 2, the fallback relative sd of 0.25 (used when fewer than two pace samples exist) and its use as a floor on the observed sd while fewer than 5 samples exist are conventions chosen for this tool, not sourced values.',
  'An ascent projection is only given for a member moving up-route. For a descending member (memberProgress.state "descending", direction "down", reachedTarget, or from above to) the arrival fields are null and the remaining planned descent hours are reported instead.',
  'Before plan.startTime a member still at the first leg start is projected from startTime, not from now (notStarted:true).',
  'Position inside a leg is converted to time assuming planned hours are spread evenly across the waypoint intervals of that leg.',
  'A tracking.progressFor result can be passed as memberProgress: its section {from, to, fraction} is used when no top-level from/to is given. fraction there is by horizontal distance along the section; where a section spans several waypoints it is spread evenly across them, which is approximate.',
  'When no observedPace is supplied, projectArrival derives one sample from progress: planned hours covered divided into the time taken, measured to lastFixTime when given, otherwise now. With memberProgress.paceBaseline (an earlier fix: time and position) both are measured from that fix; without it they are measured from plan.startTime, which assumes departure at startTime. Stops count as pace either way. uncertainty.paceSource says which applied.',
  'A derived pace is not used, and planned pace (ratio 1) stands in with the reason stated, when the measured time is not positive or under minElapsedHoursForDerivedPace (default 0.5 h), when under minPlannedHoursForDerivedPace (default 0.5 h) of plan was covered, or when the ratio falls outside plausiblePaceRatio (default 0.5 to 3): such a ratio more likely means the team did not leave at the assumed time than that it moves at that pace. A rejected slow ratio still moves the late end of the band out to the top of the plausible range. The band of a derived pace always includes the planned-pace arrival. All of these limits are tool conventions, not sourced values.',
  'Oxygen ranges (litresRemainingRange, hoursRemainingRange) deduct a 5-10 % reserve/non-ideal allowance of the supplied capacity from the ideal figure. The allowance is the note author\'s suggestion (physiology_models.md section 5, the same factor core/physiology.js uses), not a measured value: the low end is not a guaranteed floor.',
  'Turnaround times are operator convention, not regulation; no sourced default exists for most peaks, so turnaroundTime is always user-supplied (routes_nepal_tibet.md section 2, routes_pakistan.md Q2).',
]);

// physiology_models.md section 5 (Summit Oxygen spec, unverified at source).
export const REFERENCE_CYLINDER_LITRES = Object.freeze({ value: 1200, verified: false });

// Same 5-10 % allowance as physiology CONSTANTS.BOTTLE_RESERVE_FRACTION (notes section 5 inference, unverified).
export const OXYGEN_RESERVE_FRACTION = Object.freeze({ low: 0.05, high: 0.10, verified: false });
const DEFAULT_MIN_PLANNED_HOURS_FOR_DERIVED_PACE = 0.5; // unsourced convention, see FLAGS
const DEFAULT_MIN_ELAPSED_HOURS_FOR_DERIVED_PACE = 0.5; // unsourced convention, see FLAGS
const DEFAULT_PLAUSIBLE_PACE_RATIO = Object.freeze({ min: 0.5, max: 3 }); // unsourced convention, see FLAGS

const DEFAULT_BAND_K = 2; // unsourced convention, see FLAGS
const DEFAULT_FALLBACK_REL_SD = 0.25; // unsourced convention, see FLAGS
const MIN_PACE_RATIO = 0.1; // keeps the "earliest" bound from collapsing to zero
const MIN_SAMPLES_FOR_OBSERVED_SD = 5; // unsourced convention, see FLAGS
// Bare numbers must be epoch milliseconds in 2000-01-01 .. 2200-01-01, which rejects epoch seconds.
const EPOCH_MS_MIN = Date.UTC(2000, 0, 1);
const EPOCH_MS_MAX = Date.UTC(2200, 0, 1);

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-](\d{2}):(\d{2}))$/;
const HOUR_MS = 3600000;
const MIN_MS = 60000;

// ---------- time ----------

// Date.parse rolls 02-30 forward to March; a mistyped date must be an error instead.
function parseIsoStrict(t) {
  const m = ISO_RE.exec(t);
  if (!m) return NaN;
  const [y, mo, d, h, mi, sec, oh, om] = m.slice(1).map((v) => (v === undefined ? 0 : Number(v)));
  if (mo < 1 || mo > 12 || d < 1 || h > 23 || mi > 59 || sec > 59 || oh > 14 || om > 59) return NaN;
  const cal = new Date(Date.UTC(y, mo - 1, d));
  if (cal.getUTCFullYear() !== y || cal.getUTCMonth() !== mo - 1 || cal.getUTCDate() !== d) return NaN;
  return Date.parse(t);
}

/**
 * Epoch ms from an ISO string with explicit zone, a Date, or epoch ms.
 * Throws on anything else, on impossible calendar dates and on numbers outside
 * 2000..2200 (epoch seconds passed as milliseconds land in 1970).
 */
export function toMs(t) {
  let ms = NaN;
  if (typeof t === 'number') ms = t >= EPOCH_MS_MIN && t <= EPOCH_MS_MAX ? t : NaN;
  else if (t instanceof Date) ms = t.getTime();
  else if (typeof t === 'string') ms = parseIsoStrict(t);
  if (!Number.isFinite(ms)) {
    throw new TypeError(`invalid time ${JSON.stringify(t)}: need a real calendar date as an ISO 8601 string with Z or an explicit offset, or epoch milliseconds`);
  }
  return ms;
}

export function toIso(t) {
  return new Date(toMs(t)).toISOString();
}

/** Display form of a UTC instant at a fixed offset, e.g. 2027-05-20T03:45:00+05:45. */
export function formatLocal(t, utcOffsetMinutes = 0) {
  if (!Number.isFinite(utcOffsetMinutes)) throw new TypeError('utcOffsetMinutes must be a number');
  const shifted = new Date(toMs(t) + utcOffsetMinutes * MIN_MS).toISOString().slice(0, 19);
  const sign = utcOffsetMinutes < 0 ? '-' : '+';
  const a = Math.abs(utcOffsetMinutes);
  const pad = (n) => String(n).padStart(2, '0');
  return `${shifted}${sign}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
}

// ---------- plan ----------

function deepFreeze(o) {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o)) deepFreeze(v);
  }
  return o;
}

function waypointIndex(route) {
  const idx = new Map();
  route.waypoints.forEach((w, i) => idx.set(w.id, i));
  return idx;
}

function isNonNegNumber(v) {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0;
}

function validateOxygen(o, where, errors) {
  if (o === null || o === undefined) return null; // climbing without supplemental oxygen
  if (typeof o !== 'object') {
    errors.push(`${where}.oxygen must be an object or null`);
    return null;
  }
  if (!Array.isArray(o.bottles)) errors.push(`${where}.oxygen.bottles must be an array`);
  else {
    o.bottles.forEach((b, i) => {
      if (!b || !(typeof b.litres === 'number' && Number.isFinite(b.litres) && b.litres > 0)) {
        errors.push(`${where}.oxygen.bottles[${i}].litres must be a positive number (litres of gas)`);
      }
    });
  }
  for (const k of ['flowLpmClimb', 'flowLpmSleep']) {
    if (!isNonNegNumber(o[k])) errors.push(`${where}.oxygen.${k} must be a number >= 0`);
  }
  return o;
}

/**
 * Validates and freezes a plan. Legs must be contiguous and run up-route
 * (waypoint order in the route is base camp -> summit). A leg may carry an
 * optional plannedHoursDown for the same stretch in descent.
 * Throws an Error whose .errors lists every problem found.
 */
export function createPlan({ route, startTime, legs, turnaroundTime, team = [] } = {}) {
  const errors = [];
  if (!route || !Array.isArray(route.waypoints) || route.waypoints.length < 2) {
    const e = new Error('invalid plan: route with at least two waypoints is required');
    e.errors = [e.message];
    throw e;
  }
  const idx = waypointIndex(route);
  if (idx.size !== route.waypoints.length) errors.push('route has duplicate waypoint ids');

  let startMs = null;
  let turnMs = null;
  try { startMs = toMs(startTime); } catch (e) { errors.push(`startTime: ${e.message}`); }
  try { turnMs = toMs(turnaroundTime); } catch (e) { errors.push(`turnaroundTime: ${e.message}`); }
  if (startMs !== null && turnMs !== null && turnMs <= startMs) errors.push('turnaroundTime must be after startTime');

  const outLegs = [];
  if (!Array.isArray(legs) || legs.length === 0) errors.push('legs must be a non-empty array');
  else {
    legs.forEach((leg, i) => {
      const a = idx.get(leg?.from);
      const b = idx.get(leg?.to);
      if (a === undefined) errors.push(`legs[${i}].from "${leg?.from}" is not a waypoint of route ${route.id}`);
      if (b === undefined) errors.push(`legs[${i}].to "${leg?.to}" is not a waypoint of route ${route.id}`);
      if (a !== undefined && b !== undefined && b <= a) errors.push(`legs[${i}] must run up-route (from before to)`);
      if (!(typeof leg?.plannedHours === 'number' && Number.isFinite(leg.plannedHours) && leg.plannedHours > 0)) {
        errors.push(`legs[${i}].plannedHours must be a positive number`);
      }
      const down = leg?.plannedHoursDown;
      if (down !== undefined && down !== null && !(typeof down === 'number' && Number.isFinite(down) && down > 0)) {
        errors.push(`legs[${i}].plannedHoursDown must be a positive number when given`);
      }
      if (i > 0 && legs[i - 1]?.to !== leg?.from) errors.push(`legs[${i}].from must equal legs[${i - 1}].to`);
      outLegs.push({
        from: leg?.from, to: leg?.to, plannedHours: leg?.plannedHours,
        plannedHoursDown: down ?? null, fromIndex: a, toIndex: b,
      });
    });
  }

  const outTeam = [];
  if (!Array.isArray(team)) errors.push('team must be an array');
  else {
    const seen = new Set();
    team.forEach((m, i) => {
      if (!m || typeof m.id !== 'string' || m.id === '') errors.push(`team[${i}].id is required`);
      else if (seen.has(m.id)) errors.push(`team[${i}].id "${m.id}" is duplicated`);
      else seen.add(m.id);
      const oxygen = validateOxygen(m?.oxygen, `team[${i}]`, errors);
      outTeam.push({
        id: m?.id, name: m?.name ?? null, role: m?.role ?? null,
        oxygen: oxygen ? {
          bottles: (Array.isArray(oxygen.bottles) ? oxygen.bottles : []).map((b) => ({ litres: b?.litres })),
          flowLpmClimb: oxygen.flowLpmClimb, flowLpmSleep: oxygen.flowLpmSleep,
        } : null,
      });
    });
  }

  if (errors.length) {
    const e = new Error(`invalid plan: ${errors.join('; ')}`);
    e.errors = errors;
    throw e;
  }

  return deepFreeze({
    routeId: route.id ?? null,
    peakId: route.peakId ?? null,
    waypoints: route.waypoints.map((w) => ({ id: w.id, name: w.name ?? w.id, kind: w.kind ?? null })),
    sections: (route.sections ?? []).map((s) => ({
      id: s.id, from: s.from, to: s.to,
      hoursDown: s.hoursDown ? { min: s.hoursDown.min, max: s.hoursDown.max } : null,
    })),
    startTime: new Date(startMs).toISOString(),
    turnaroundTime: new Date(turnMs).toISOString(),
    legs: outLegs,
    targetWaypointId: outLegs[outLegs.length - 1].to,
    targetIsSummit: route.waypoints[outLegs[outLegs.length - 1].toIndex].kind === 'summit',
    team: outTeam,
  });
}

/**
 * Planned arrival at each waypoint that starts or ends a leg.
 * Times are UTC ISO; arrivalLocal is the same instant at utcOffsetMinutes.
 */
export function scheduleFor(plan, { utcOffsetMinutes = 0 } = {}) {
  const name = new Map(plan.waypoints.map((w) => [w.id, w.name]));
  let ms = toMs(plan.startTime);
  let cum = 0;
  const row = (id) => ({
    waypointId: id,
    name: name.get(id),
    arrival: new Date(ms).toISOString(),
    arrivalLocal: formatLocal(ms, utcOffsetMinutes),
    cumulativeHours: cum,
  });
  const out = [row(plan.legs[0].from)];
  for (const leg of plan.legs) {
    ms += leg.plannedHours * HOUR_MS;
    cum += leg.plannedHours;
    out.push(row(leg.to));
  }
  return out;
}

// ---------- progress and projection ----------

// Position as a fractional waypoint index.
function routePos(plan, progress) {
  const idx = new Map(plan.waypoints.map((w, i) => [w.id, i]));
  const need = (id, label) => {
    const i = idx.get(id);
    if (i === undefined) throw new RangeError(`memberProgress.${label} "${id}" is not a waypoint of the plan's route`);
    return i;
  };
  if (!progress || typeof progress !== 'object') throw new TypeError('memberProgress is required');
  if (progress.atWaypointId !== undefined && progress.atWaypointId !== null) return need(progress.atWaypointId, 'atWaypointId');
  const at = between(progress);
  const a = need(at.from, `${at.path}from`);
  const b = need(at.to, `${at.path}to`);
  const f = at.fraction ?? 0;
  if (!(typeof f === 'number' && f >= 0 && f <= 1)) throw new RangeError(`memberProgress.${at.path}fraction must be between 0 and 1`);
  return a + f * (b - a);
}

// from/to/fraction of a position between waypoints: flat fields win; otherwise the nested
// .section that tracking.progressFor returns.
function between(progress) {
  const flat = progress.from !== undefined || progress.to !== undefined;
  if (!flat && progress.section && typeof progress.section === 'object') {
    return { from: progress.section.from, to: progress.section.to, fraction: progress.section.fraction, path: 'section.' };
  }
  if (!flat && (progress.hasFix === false || progress.section === null)) {
    throw new RangeError('memberProgress has no position: no usable fix, or the fix is not inside a route section');
  }
  return { from: progress.from, to: progress.to, fraction: progress.fraction, path: '' };
}

// Why a member is not treated as moving up-route, or null when they are.
// state is the field tracking.progressFor returns, so its output can be passed straight in.
function descendingReason(plan, progress) {
  if (progress.reachedTarget === true) return 'memberProgress.reachedTarget is true';
  if (progress.state === 'descending') return 'memberProgress.state is "descending"';
  if (progress.direction === 'down' || progress.direction === 'descending') return `memberProgress.direction is "${progress.direction}"`;
  if (progress.atWaypointId === undefined || progress.atWaypointId === null) {
    const idx = new Map(plan.waypoints.map((w, i) => [w.id, i]));
    const at = between(progress);
    if (idx.get(at.from) > idx.get(at.to)) return `memberProgress.${at.path}from is above memberProgress.${at.path}to`;
  }
  return null;
}

// Hours to descend from fractional waypoint index pos to lo, from pieces
// [{a, b, min, max}] that tile lo..hi; time is spread evenly inside a piece.
function descentBelow(pieces, pos) {
  let min = 0;
  let max = 0;
  for (const s of pieces) {
    const part = pos >= s.b ? 1 : pos <= s.a ? 0 : (pos - s.a) / (s.b - s.a);
    min += s.min * part;
    max += s.max * part;
  }
  return { min, max };
}

/**
 * Planned hours still ahead of a position: up to the plan target, and back down
 * from the target to the first leg's start. Descent uses legs[].plannedHoursDown
 * when every leg has one, otherwise the route sections' hoursDown ranges when they
 * tile the planned stretch exactly, otherwise null (no sourced or planned value).
 * descentHours is the whole descent from the target; descentHoursFromPosition is
 * the part below the member's present position. For a descending member
 * (see descendingReason) climbHours is null: no ascent remains to be planned.
 */
export function plannedRemainingHours(plan, memberProgress) {
  const pos = routePos(plan, memberProgress);
  const notAscending = descendingReason(plan, memberProgress);
  let climbHours = 0;
  for (const leg of plan.legs) {
    if (pos >= leg.toIndex) continue;
    const done = pos <= leg.fromIndex ? 0 : (pos - leg.fromIndex) / (leg.toIndex - leg.fromIndex);
    climbHours += leg.plannedHours * (1 - done);
  }

  let descentHours = null;
  let descentSource = null;
  let pieces = null;
  if (plan.legs.every((l) => l.plannedHoursDown !== null)) {
    const total = plan.legs.reduce((s, l) => s + l.plannedHoursDown, 0);
    descentHours = { min: total, max: total };
    descentSource = 'plan.legs.plannedHoursDown';
    pieces = plan.legs.map((l) => ({ a: l.fromIndex, b: l.toIndex, min: l.plannedHoursDown, max: l.plannedHoursDown }));
  } else {
    const idx = new Map(plan.waypoints.map((w, i) => [w.id, i]));
    const lo = plan.legs[0].fromIndex;
    const hi = plan.legs[plan.legs.length - 1].toIndex;
    const inside = plan.sections
      .map((s) => ({ a: idx.get(s.from), b: idx.get(s.to), h: s.hoursDown }))
      .filter((s) => s.a !== undefined && s.b !== undefined && s.a >= lo && s.b <= hi)
      .sort((p, q) => p.a - q.a);
    let cursor = lo;
    let min = 0;
    let max = 0;
    let ok = inside.length > 0;
    for (const s of inside) {
      if (s.a !== cursor || !s.h) { ok = false; break; }
      min += s.h.min; max += s.h.max; cursor = s.b;
    }
    if (ok && cursor === hi) {
      descentHours = { min, max };
      descentSource = 'route.sections.hoursDown';
      pieces = inside.map((s) => ({ a: s.a, b: s.b, min: s.h.min, max: s.h.max }));
    }
  }
  return {
    direction: notAscending ? 'descending' : 'ascending',
    directionReason: notAscending,
    climbHours: notAscending ? null : climbHours,
    descentHours,
    descentHoursFromPosition: pieces ? descentBelow(pieces, pos) : null,
    descentSource,
    targetWaypointId: plan.targetWaypointId,
  };
}

function paceStats(observedPace, fallbackRelSd) {
  const assumptions = [];
  let used = true; // false when the planned pace (ratio 1) stands in for an observation
  let ratio = 1;
  let sd = null;
  let n = 0;
  const p = observedPace ?? {};
  let floorSd = false;
  if (Array.isArray(p.samples) && p.samples.length) {
    const s = p.samples.filter((x) => x && x.plannedHours > 0 && x.actualHours > 0);
    n = s.length;
    floorSd = n < MIN_SAMPLES_FOR_OBSERVED_SD;
    if (n === 0) {
      used = false;
      assumptions.push('no usable pace samples (each needs plannedHours > 0 and actualHours > 0); planned pace (ratio 1) used');
    }
    if (n) {
      ratio = s.reduce((a, x) => a + x.actualHours, 0) / s.reduce((a, x) => a + x.plannedHours, 0);
      if (n >= 2) {
        const r = s.map((x) => x.actualHours / x.plannedHours);
        const m = r.reduce((a, x) => a + x, 0) / n;
        sd = Math.sqrt(r.reduce((a, x) => a + (x - m) ** 2, 0) / (n - 1));
      }
    }
  } else if (typeof p.ratio === 'number' && p.ratio > 0) {
    ratio = p.ratio;
    n = p.sampleCount ?? null;
    if (typeof p.ratioSd === 'number' && p.ratioSd >= 0) sd = p.ratioSd;
    // A caller's sd is taken as given unless it claims no uncertainty or rests on few samples.
    floorSd = sd === 0 || (n !== null && n < MIN_SAMPLES_FOR_OBSERVED_SD);
  } else {
    used = false;
    assumptions.push('no observed pace supplied; planned pace (ratio 1) used');
  }
  let sdSource = 'observed';
  if (sd === null) {
    sd = ratio * fallbackRelSd;
    sdSource = 'fallback';
    assumptions.push(`pace variance not observable from fewer than two samples; unsourced fallback relative sd ${fallbackRelSd} used`);
  } else if (floorSd && sd < ratio * fallbackRelSd) {
    // Two samples that happen to agree would otherwise give a zero-width band.
    sd = ratio * fallbackRelSd;
    sdSource = 'observed-floored';
    assumptions.push(`observed pace sd is below the unsourced fallback (relative sd ${fallbackRelSd}) and rests on fewer than ${MIN_SAMPLES_FOR_OBSERVED_SD} samples or is zero; the fallback is used as a floor`);
  }
  return { ratio, sd, sdSource, sampleCount: n, assumptions, used };
}

/**
 * Projects arrival at the plan target (normally the summit).
 * memberProgress: { atWaypointId } or { from, to, fraction }, or a tracking.progressFor
 *   result as it is (position read from .section, state and lastFixTime used), plus
 *   observedPace: { samples:[{plannedHours, actualHours}] } or { ratio, ratioSd }
 *   where ratio = actual time / planned time (1.2 = 20 % slower than plan).
 *   and optionally state ('descending', as returned by tracking.progressFor),
 *   direction ('down') or reachedTarget (true).
 *   paceBaseline: { time, atWaypointId | from/to/fraction | section }, an earlier fix of
 *   the same member to measure a derived pace from (the last fix before leaving, or the
 *   first fix on the route); without it the pace is measured from plan.startTime.
 * Without observedPace one sample is derived from progress (see FLAGS) unless
 *   opts.derivePace is false; uncertainty.paceSource is 'supplied', 'derived-from-progress'
 *   or 'none' (planned pace used; assumptions[0] says why, paceRejected holds a ratio
 *   that was measured but fell outside opts.plausiblePaceRatio).
 * Returns times and a factual comparison with turnaroundTime. marginMinutes is
 * turnaround minus expected arrival: positive = expected before turnaround,
 * negative = expected after it.
 * Descending member: ascentProjection is false, every arrival and margin field is
 * null, and descent carries the planned hours still to go down.
 * Before startTime with the member at or below the first leg start, the
 * projection runs from startTime (notStarted:true, projectedFrom = startTime).
 */
export function projectArrival(plan, memberProgress, now, opts = {}) {
  const bandK = opts.bandK ?? DEFAULT_BAND_K;
  const fallbackRelSd = opts.fallbackRelSd ?? DEFAULT_FALLBACK_REL_SD;
  const nowMs = toMs(now);
  const remaining = plannedRemainingHours(plan, memberProgress);
  const off = opts.utcOffsetMinutes;
  const turnMs = toMs(plan.turnaroundTime);
  if (remaining.direction === 'descending') {
    const result = {
      targetWaypointId: plan.targetWaypointId,
      targetIsSummit: plan.targetIsSummit,
      asOf: new Date(nowMs).toISOString(),
      ascentProjection: false,
      noProjectionReason: `no ascent projection: ${remaining.directionReason}`,
      notStarted: false,
      projectedFrom: null,
      plannedHoursRemaining: null,
      earliest: null, expected: null, latest: null,
      turnaroundTime: plan.turnaroundTime,
      projectedAfterTurnaround: null,
      marginMinutes: null,
      marginMinutesRange: null,
      earliestAfterTurnaround: null,
      latestAfterTurnaround: null,
      descent: {
        plannedHoursRemaining: remaining.descentHoursFromPosition,
        source: remaining.descentSource,
        note: remaining.descentHoursFromPosition === null
          ? 'no planned or sourced descent hours cover the planned stretch'
          : 'planned hours from the present position down to the first leg start, not adjusted for observed pace',
      },
      uncertainty: { method: 'none: member is not moving up-route', verified: false },
    };
    if (Number.isFinite(off)) result.local = { utcOffsetMinutes: off, earliest: null, expected: null, latest: null, turnaroundTime: formatLocal(turnMs, off) };
    return result;
  }
  const { climbHours } = remaining;
  // In a pre-departure briefing the clock that matters starts at startTime.
  const startMs = toMs(plan.startTime);
  const notStarted = nowMs < startMs && routePos(plan, memberProgress) <= plan.legs[0].fromIndex;

  const supplied = memberProgress.observedPace;
  let paceInput = supplied;
  let paceSource = 'supplied';
  let paceDerivation = null;
  let paceRejected = null;
  let paceNote = null;
  let baselineNote = null;
  if (supplied === undefined || supplied === null) {
    paceInput = null;
    paceSource = 'none';
    const minPlanned = opts.minPlannedHoursForDerivedPace ?? DEFAULT_MIN_PLANNED_HOURS_FOR_DERIVED_PACE;
    const minElapsed = opts.minElapsedHoursForDerivedPace ?? DEFAULT_MIN_ELAPSED_HOURS_FOR_DERIVED_PACE;
    const plausible = opts.plausiblePaceRatio ?? DEFAULT_PLAUSIBLE_PACE_RATIO;
    const totalHours = plan.legs.reduce((sum, l) => sum + l.plannedHours, 0);
    // Measured from an earlier fix when the caller has one, otherwise from the planned start.
    let fromMs = startMs;
    let fromHours = totalHours;
    let fromLabel = 'plan.startTime';
    let fromSource = 'plan.startTime';
    const baseline = memberProgress.paceBaseline;
    if (baseline && typeof baseline === 'object') {
      try {
        const b = plannedRemainingHours(plan, { ...baseline, state: undefined, direction: undefined, reachedTarget: undefined });
        fromMs = toMs(baseline.time);
        fromHours = b.climbHours;
        fromLabel = `the baseline fix at ${new Date(fromMs).toISOString()}`;
        fromSource = 'memberProgress.paceBaseline';
      } catch {
        fromMs = startMs; fromHours = totalHours;
        baselineNote = 'memberProgress.paceBaseline could not be read (it needs a time and a position on the plan\'s route); measured from plan.startTime instead';
      }
    }
    const covered = fromHours - climbHours;
    let fixMs = null;
    if (memberProgress.lastFixTime !== undefined && memberProgress.lastFixTime !== null) {
      try { fixMs = toMs(memberProgress.lastFixTime); } catch { fixMs = null; }
    }
    // The position was true at the fix, not at `now`; a fix time in the future is ignored.
    const measuredToMs = fixMs !== null && fixMs <= nowMs ? fixMs : nowMs;
    const elapsed = (measuredToMs - fromMs) / HOUR_MS;
    const ratio = covered > 0 && elapsed > 0 ? elapsed / covered : null;
    const none = 'no observed pace supplied and none derived';
    if (opts.derivePace === false) paceNote = 'no observed pace supplied and deriving one was turned off (derivePace:false)';
    else if (elapsed <= 0) paceNote = `${none}: the position is not later than ${fromLabel}`;
    else if (!(covered >= minPlanned)) paceNote = `${none}: less than ${minPlanned} planned hours of the plan have been covered since ${fromLabel}`;
    else if (elapsed < minElapsed) paceNote = `${none}: only ${round2(elapsed)} h have passed since ${fromLabel} (under ${minElapsed} h), too short to measure a pace`;
    else if (ratio < plausible.min || ratio > plausible.max) {
      paceRejected = { ratio, plausible: { min: plausible.min, max: plausible.max }, plannedHoursCovered: covered, elapsedHours: elapsed, measuredFromSource: fromSource };
      paceNote = `${none}: ${round2(covered)} planned hours covered in ${round2(elapsed)} h since ${fromLabel} gives ${round2(ratio)} x planned time, outside ${plausible.min} to ${plausible.max}; `
        + (ratio < plausible.min
          ? 'more likely the team left before that time than that it moves this fast'
          : `more likely a late departure or a long stop than a steady pace, so the late end of the range is taken out to ${plausible.max} x planned time`);
    } else {
      paceInput = { samples: [{ plannedHours: covered, actualHours: elapsed }] };
      paceSource = 'derived-from-progress';
      paceDerivation = {
        plannedHoursCovered: covered, elapsedHours: elapsed,
        measuredFrom: new Date(fromMs).toISOString(), measuredFromSource: fromSource,
        measuredTo: new Date(measuredToMs).toISOString(),
        measuredToSource: measuredToMs === fixMs ? 'memberProgress.lastFixTime' : 'now',
      };
      paceNote = `pace derived from progress: ${round2(covered)} planned hours covered in ${round2(elapsed)} h since ${fromLabel}; `
        + (fromSource === 'plan.startTime' ? 'assumes departure at startTime and counts stops as pace' : 'counts stops as pace');
    }
  }
  const pace = paceStats(paceInput, fallbackRelSd);
  if (paceSource === 'supplied' && !pace.used) paceSource = 'none';
  if (paceNote) {
    // Replaces the generic "none supplied" line so the reason is stated once.
    const generic = pace.assumptions.findIndex((a) => a.startsWith('no observed pace supplied'));
    if (generic >= 0) pace.assumptions.splice(generic, 1);
    pace.assumptions.unshift(paceSource === 'none' ? `${paceNote}; planned pace (ratio 1) used` : paceNote);
  }
  const baseMs = notStarted ? startMs : nowMs;

  if (baselineNote) pace.assumptions.push(baselineNote);
  let lowRatio = Math.max(MIN_PACE_RATIO, pace.ratio - bandK * pace.sd);
  let highRatio = pace.ratio + bandK * pace.sd;
  if (paceSource === 'derived-from-progress') {
    // One sample from an assumed departure is a guess: it may move the range, never exclude the plan.
    lowRatio = Math.min(lowRatio, 1);
    highRatio = Math.max(highRatio, 1);
  }
  if (paceRejected && paceRejected.ratio > paceRejected.plausible.max) highRatio = Math.max(highRatio, paceRejected.plausible.max);
  const at = (ratio) => baseMs + climbHours * ratio * HOUR_MS;
  const earliestMs = at(lowRatio);
  const expectedMs = at(pace.ratio);
  const latestMs = at(highRatio);
  const margin = (ms) => (turnMs - ms) / MIN_MS;

  const result = {
    targetWaypointId: plan.targetWaypointId,
    targetIsSummit: plan.targetIsSummit,
    asOf: new Date(nowMs).toISOString(),
    ascentProjection: true,
    noProjectionReason: null,
    notStarted,
    projectedFrom: new Date(baseMs).toISOString(),
    plannedHoursRemaining: climbHours,
    earliest: new Date(earliestMs).toISOString(),
    expected: new Date(expectedMs).toISOString(),
    latest: new Date(latestMs).toISOString(),
    turnaroundTime: plan.turnaroundTime,
    projectedAfterTurnaround: expectedMs > turnMs,
    marginMinutes: margin(expectedMs),
    marginMinutesRange: { min: margin(latestMs), max: margin(earliestMs) },
    earliestAfterTurnaround: earliestMs > turnMs,
    latestAfterTurnaround: latestMs > turnMs,
    uncertainty: {
      method: 'remaining planned hours x observed pace ratio; band = ratio +/- bandK x sd, widened to include planned pace when the ratio is derived',
      paceSource,
      observedPaceUsed: paceSource !== 'none',
      paceDerivation,
      paceRejected,
      paceBandRatio: { low: lowRatio, high: highRatio },
      paceRatio: pace.ratio,
      paceRatioSd: pace.sd,
      paceSdSource: pace.sdSource,
      paceSampleCount: pace.sampleCount,
      bandK,
      assumptions: pace.assumptions,
      verified: false,
    },
  };
  if (Number.isFinite(off)) {
    result.local = {
      utcOffsetMinutes: off,
      earliest: formatLocal(earliestMs, off),
      expected: formatLocal(expectedMs, off),
      latest: formatLocal(latestMs, off),
      turnaroundTime: formatLocal(turnMs, off),
    };
  }
  return result;
}

const round2 = (v) => Math.round(v * 100) / 100;

// ---------- oxygen ----------

function reserveFraction(opts) {
  const r = opts?.reserveFraction ?? OXYGEN_RESERVE_FRACTION;
  const ok = (v) => typeof v === 'number' && v >= 0 && v < 1;
  if (!r || !ok(r.low) || !ok(r.high) || r.high < r.low) throw new TypeError('reserveFraction must be {low, high} with 0 <= low <= high < 1');
  return { low: r.low, high: r.high };
}

function asRange(v, label) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number' && Number.isFinite(v) && v >= 0) return { min: v, max: v };
  if (typeof v === 'object' && isNonNegNumber(v.min) && isNonNegNumber(v.max) && v.max >= v.min) return { min: v.min, max: v.max };
  throw new TypeError(`${label} must be a number >= 0 or {min,max}`);
}

/**
 * Oxygen supply arithmetic for one team member.
 * usageLog: chronological events, each { time, flowLpm } (regulator set to that
 *   flow from then on; 0 = off) and/or { time, litresDelta } (bottle added,
 *   cached, lost or vented). Events after `now` are ignored and counted.
 * planned (optional): { climbHours, descentHours, sleepHours }, each a number or
 *   {min,max}; null/omitted climbHours or descentHours means "not known", not zero,
 *   and is left out of litresRequired (climbIncluded / descentIncluded:false). An optional
 *   flowLpmDescent overrides the climb flow for the descent hours.
 * All litres are gas volume as stated on the plan; see FLAGS for what is ignored.
 * litresRemaining and hoursRemaining are the ideal single figures. litresRemainingRange and
 * hoursRemainingRange give { low, high, ideal }: the ideal figure less 10 % (low) and 5 % (high)
 * of the capacity supplied so far (opts.reserveFraction {low, high} overrides; see FLAGS).
 */
export function oxygenRemaining(member, usageLog, now, planned = null, opts = {}) {
  const nowMs = toMs(now);
  const ox = member?.oxygen;
  const reserve = reserveFraction(opts);
  if (!ox) {
    return {
      memberId: member?.id ?? null, asOf: new Date(nowMs).toISOString(), usesOxygen: false,
      litresStart: 0, litresUsed: 0, litresRemaining: 0, hoursRemaining: { atClimbFlow: null, atSleepFlow: null },
      litresRemainingRange: { low: 0, high: 0, ideal: 0 }, hoursRemainingRange: { atClimbFlow: null, atSleepFlow: null },
      currentFlowLpm: 0, depletedAt: null, litresRemovedBeyondSupply: 0, ignoredFutureEvents: 0, planned: null,
      uncertainty: { note: 'no oxygen configured for this member', verified: false },
    };
  }
  const events = (usageLog ?? []).map((e, i) => {
    const hasFlow = e.flowLpm !== undefined && e.flowLpm !== null;
    const hasDelta = e.litresDelta !== undefined && e.litresDelta !== null;
    if (!hasFlow && !hasDelta) throw new TypeError(`usageLog[${i}] needs flowLpm or litresDelta`);
    if (hasFlow && !isNonNegNumber(e.flowLpm)) throw new TypeError(`usageLog[${i}].flowLpm must be >= 0`);
    if (hasDelta && !Number.isFinite(e.litresDelta)) throw new TypeError(`usageLog[${i}].litresDelta must be a number`);
    return { ms: toMs(e.time), flowLpm: hasFlow ? e.flowLpm : null, litresDelta: hasDelta ? e.litresDelta : 0 };
  });
  for (let i = 1; i < events.length; i++) {
    if (events[i].ms < events[i - 1].ms) throw new RangeError('usageLog must be in chronological order');
  }

  const litresStart = ox.bottles.reduce((s, b) => s + b.litres, 0);
  let litres = litresStart;
  let capacity = litresStart; // everything supplied so far; the allowance is a share of this
  let used = 0;
  let flow = 0;
  let lastMs = null;
  let depletedAtMs = null;
  let ignored = 0;
  let clamped = 0; // litres a removal asked for beyond what was left

  const burn = (toMsValue) => {
    if (lastMs === null || flow <= 0 || litres <= 0) return;
    const want = flow * (toMsValue - lastMs) / MIN_MS;
    if (want >= litres) {
      depletedAtMs = lastMs + (litres / flow) * MIN_MS;
      used += litres;
      litres = 0;
    } else {
      used += want;
      litres -= want;
    }
  };

  for (const e of events) {
    if (e.ms > nowMs) { ignored++; continue; }
    burn(e.ms);
    lastMs = e.ms;
    if (e.litresDelta) {
      if (e.litresDelta > 0) capacity += e.litresDelta;
      const next = litres + e.litresDelta;
      if (next <= 0) {
        clamped += -next;
        if (litres > 0) depletedAtMs = e.ms; // lost or vented: empty from this event
        litres = 0;
      } else {
        litres = next;
        depletedAtMs = null;
      }
    }
    if (e.flowLpm !== null) flow = e.flowLpm;
  }
  burn(nowMs);

  const hoursAt = (f) => (f > 0 ? litres / f / 60 : null);
  // Unusable gas is a fixed amount per cylinder, so it is taken off the remainder, not scaled with it.
  const litresRange = {
    low: Math.max(0, litres - reserve.high * capacity),
    high: Math.max(0, litres - reserve.low * capacity),
    ideal: litres,
  };
  const hoursRangeAt = (f) => (f > 0 ? { low: litresRange.low / f / 60, high: litresRange.high / f / 60, ideal: litres / f / 60 } : null);
  const result = {
    memberId: member.id ?? null,
    asOf: new Date(nowMs).toISOString(),
    usesOxygen: true,
    litresStart,
    litresUsed: used,
    litresRemaining: litres,
    hoursRemaining: { atClimbFlow: hoursAt(ox.flowLpmClimb), atSleepFlow: hoursAt(ox.flowLpmSleep) },
    litresRemainingRange: litresRange,
    hoursRemainingRange: { atClimbFlow: hoursRangeAt(ox.flowLpmClimb), atSleepFlow: hoursRangeAt(ox.flowLpmSleep) },
    litresSupplied: capacity,
    currentFlowLpm: flow,
    depletedAt: depletedAtMs === null ? null : new Date(depletedAtMs).toISOString(),
    litresRemovedBeyondSupply: clamped,
    ignoredFutureEvents: ignored,
    planned: null,
    uncertainty: {
      note: 'ideal arithmetic from logged flow settings; residual pressure, cold, leaks and regulator error not modelled, so treat litres and hours as upper bounds',
      isUpperBound: true,
      rangeBasis: `low/high = ideal less ${reserve.high * 100} % / ${reserve.low * 100} % of the litres supplied so far (reserve/non-ideal allowance, a suggestion in the notes, not a measurement); the low end is not a guaranteed floor`,
      reserveFraction: reserve,
      lowIsGuaranteedFloor: false,
      verified: false,
    },
  };

  if (planned) {
    const climb = asRange(planned.climbHours, 'planned.climbHours');
    const descent = asRange(planned.descentHours, 'planned.descentHours');
    const sleep = asRange(planned.sleepHours, 'planned.sleepHours') ?? { min: 0, max: 0 };
    const flowDown = planned.flowLpmDescent ?? ox.flowLpmClimb;
    if (!isNonNegNumber(flowDown)) throw new TypeError('planned.flowLpmDescent must be >= 0');
    const need = (k) => 60 * ((climb ? climb[k] * ox.flowLpmClimb : 0) + (descent ? descent[k] * flowDown : 0) + sleep[k] * ox.flowLpmSleep);
    const req = { min: need('min'), max: need('max') };
    result.planned = {
      hours: { climb, descent, sleep },
      climbIncluded: climb !== null,
      descentIncluded: descent !== null,
      litresRequired: req,
      // margin = remaining minus required; negative means planned use exceeds supply
      litresMargin: { min: litres - req.max, max: litres - req.min },
      exceedsSupply: { atMin: req.min > litres, atMax: req.max > litres },
      // Same comparison against the low/high supply range: low = most required vs least usable.
      litresMarginRange: { low: litresRange.low - req.max, high: litresRange.high - req.min },
      exceedsSupplyRange: { atLow: req.max > litresRange.low, atHigh: req.min > litresRange.high },
    };
  }
  return result;
}

// ---------- decision log ----------

export function createLog() {
  return Object.freeze([]);
}

const CLOCK_SOURCE_MAX = 80;

/**
 * Returns a new frozen log with the entry appended; the input log is not modified.
 * Optional: clockSource, a short label for the clock the time came from (e.g. 'device',
 * 'simulated', 'entered by hand'), and sample:true for entries that belong to sample or
 * rehearsal data. Both are stored only when given.
 */
export function appendLog(log, { time, author, text, clockSource, sample } = {}) {
  if (!Array.isArray(log)) throw new TypeError('log must be an array');
  if (typeof author !== 'string' || author.trim() === '') throw new TypeError('log entry author is required');
  if (typeof text !== 'string' || text.trim() === '') throw new TypeError('log entry text is required');
  const extra = {};
  if (clockSource !== undefined && clockSource !== null) {
    if (typeof clockSource !== 'string' || clockSource.trim() === '' || clockSource.length > CLOCK_SOURCE_MAX) {
      throw new TypeError(`log entry clockSource must be a non-empty string of at most ${CLOCK_SOURCE_MAX} characters when given`);
    }
    extra.clockSource = clockSource.trim();
  }
  if (sample !== undefined && sample !== null) {
    if (typeof sample !== 'boolean') throw new TypeError('log entry sample must be true or false when given');
    extra.sample = sample;
  }
  const entry = Object.freeze({ seq: log.length + 1, time: toIso(time), author, text, ...extra });
  return Object.freeze([...log, entry]);
}

/**
 * JSON string of the log. utcOffsetMinutes, when given, adds a display time per entry.
 * clockSource and sample are exported on the entries that carry them; sampleEntryCount
 * counts entries marked sample:true.
 */
export function exportLog(log, { utcOffsetMinutes } = {}) {
  const local = Number.isFinite(utcOffsetMinutes);
  return JSON.stringify({
    schema: 'summit8000.decision-log.v1',
    timezone: 'UTC',
    displayUtcOffsetMinutes: local ? utcOffsetMinutes : null,
    entryCount: log.length,
    sampleEntryCount: log.filter((e) => e.sample === true).length,
    entries: log.map((e) => (local ? { ...e, timeLocal: formatLocal(e.time, utcOffsetMinutes) } : { ...e })),
  }, null, 2);
}
