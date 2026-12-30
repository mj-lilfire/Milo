// Pure logic for the Live view: joins core/tracking, core/plan, core/weather and
// core/physiology into the rows the view draws. No DOM. Every output is a measurement,
// an estimate with its range, a time or a boolean comparison; nothing here is advice.

import * as tracking from '../../core/tracking.js';
import * as plan from '../../core/plan.js';
import * as weather from '../../core/weather.js';
import * as physiology from '../../core/physiology.js';
import { toLocalKm } from '../../core/routes.js';
import { hasHeight, typicalM } from '../../core/height.js';
import { leadReference, dataAttribution } from './weather-model.js';
import { touched, missingForProjection, supplyOf, litresOf } from '../own-team.js';

export { leadReference, dataAttribution };

const MIN_MS = 60000;
const HOUR_MS = 3600000;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

// Fix this recent is drawn where it was reported; older ones are dead-reckoned by core/tracking.
export const FRESH_FIX_MINUTES = 1;
// Cross-track distance above which the row states how far the fix lies from the route line.
export const CROSS_TRACK_NOTE_KM = 0.2;
// Tool conventions, not sourced values. Beyond OFF_ROUTE_KM from the chord line a fix is not
// treated as progress along the route (the chords themselves join unverified waypoints).
export const OFF_ROUTE_KM = 1;
// A holding member is named "at" the camp only when the fix itself is this close to it.
export const HOLD_AT_WAYPOINT_KM = 0.05;
// Twice the per-fix horizontal noise allowance of core/tracking: a fix this close to the plan
// target counts as reaching it, and a drop this far below the high point as moving down.
export const REACHED_TARGET_KM = 2 * tracking.DEFAULTS.horizontalNoiseKm;
export const RETREAT_KM = 2 * tracking.DEFAULTS.horizontalNoiseKm;

export const shortName = (name) => String(name ?? '').replace(/\s*\(.*\)\s*$/, '');

const safeMs = (t) => { try { return plan.toMs(t); } catch { return null; } };

/** Fixes reported at or before the scenario clock. Untimed fixes are kept for core to count. */
export function fixesUpTo(fixes, nowMs) {
  return (fixes ?? []).filter((f) => {
    if (!f || f.time === null || f.time === undefined) return true;
    const ms = safeMs(f.time);
    return ms === null || ms <= nowMs;
  });
}

export function originOf(peak) {
  return { lat0: peak.lat, lon0: peak.lon };
}

/**
 * Valid, timed fixes snapped to the route chords, oldest first:
 * { ms, pos (fractional waypoint index), alongKm, crossKm, x, y }. Fixes farther than
 * OFF_ROUTE_KM from the line are left out: their snapped position says nothing about progress.
 */
export function trackOnRoute(route, fixes, origin, placement = null) {
  const poly = tracking.routePolylineKm(route, origin, { placement });
  const pts = [];
  for (const f of fixes ?? []) {
    if (!f || f.validGpsFix === false || !isNum(f.lat) || !isNum(f.lon)) continue;
    const ms = safeMs(f.time);
    if (ms === null) continue;
    const s = tracking.snapToRoute(f, poly);
    // On a stretch with no placed line the snapped position says nothing about progress either.
    if (s.unavailable || s.crossTrackKm > OFF_ROUTE_KM) continue;
    const here = tracking.toLocalKm(f.lat, f.lon, poly.origin);
    pts.push({ ms, pos: s.segmentIndex + s.t, alongKm: s.distanceAlongKm, crossKm: s.crossTrackKm, x: here.x, y: here.y });
  }
  pts.sort((a, b) => a.ms - b.ms);
  return pts;
}

/**
 * What the on-route fixes say about the plan target, independent of core's 30-minute state:
 * reached = the first fix within REACHED_TARGET_KM of the target waypoint (or past it);
 * retreatKm = how far the latest fix lies below the highest point reached along the route.
 */
export function routeHistory(thePlan, route, fixes, origin, placement = null) {
  const poly = tracking.routePolylineKm(route, origin, { placement });
  const pts = trackOnRoute(route, fixes, origin, placement);
  const targetIndex = route.waypoints.findIndex((w) => w.id === thePlan.targetWaypointId);
  // A target that is not placed on the terrain has no position to be near.
  const target = poly.points[targetIndex]?.placed === false ? null : poly.points[targetIndex] ?? null;
  let reached = null;
  let highKm = -Infinity;
  for (const p of pts) {
    highKm = Math.max(highKm, p.alongKm);
    if (!reached && target && (p.pos >= targetIndex || Math.hypot(p.x - target.x, p.y - target.y) <= REACHED_TARGET_KM)) {
      reached = { waypointId: thePlan.targetWaypointId, time: new Date(p.ms).toISOString() };
    }
  }
  const last = pts[pts.length - 1] ?? null;
  const retreatKm = last ? highKm - last.alongKm : 0;
  return { reached, retreatKm, movedDown: retreatKm > RETREAT_KM, onRouteFixCount: pts.length };
}

/**
 * The earlier fix core/plan measures a derived pace from, so that the pace does not rest on
 * the team having left at plan.startTime: the last on-route fix still at the first leg's
 * start (the latest moment the member can have left), otherwise the first on-route fix.
 * Null when there is no on-route fix or its position cannot be placed on the route.
 */
export function paceBaselineFor(thePlan, route, fixes, origin, placement = null) {
  const pts = trackOnRoute(route, fixes, origin, placement);
  if (!pts.length) return null;
  const startIndex = thePlan.legs[0].fromIndex;
  const startPoint = tracking.routePolylineKm(route, origin, { placement }).points[startIndex] ?? null;
  const start = startPoint?.placed === false ? null : startPoint;
  const atStart = (p) => p.pos <= startIndex || (start && Math.hypot(p.x - start.x, p.y - start.y) <= HOLD_AT_WAYPOINT_KM);
  let leftAt = null;
  for (const p of pts) if (atStart(p)) leftAt = p;
  const pick = leftAt ?? pts[0];
  const basis = leftAt ? 'last-fix-at-start' : 'first-fix';
  const time = new Date(pick.ms).toISOString();
  if (pick.pos <= startIndex) return { time, atWaypointId: thePlan.legs[0].from, basis };
  // Its own position, so the stretch already covered at that fix is not counted as progress.
  const prog = tracking.progressFor(fixesUpTo(fixes, pick.ms), route, { now: pick.ms, origin, placement, offRouteThresholdKm: OFF_ROUTE_KM });
  if (!prog.hasFix || prog.progressUnavailable || isOffRoute(prog)) return null;
  if (prog.atWaypointId) return { time, atWaypointId: prog.atWaypointId, basis };
  return prog.section ? { time, section: { from: prog.section.from, to: prog.section.to, fraction: prog.section.fraction }, basis } : null;
}

/**
 * "South Col to Balcony" style description of where a member is. A fix beyond OFF_ROUTE_KM
 * from the line is described as off it and given no section. A holding member is named at
 * the held camp only when the fix itself is within HOLD_AT_WAYPOINT_KM of that camp.
 */
export function positionWords({ route, progress, member, origin = null, placement = null }) {
  if (!progress?.hasFix) return 'No position fix';
  if (progress.progressUnavailable) {
    return progress.progressUnavailable.code === 'missing-stretch'
      ? `Progress unavailable: on the stretch ${progress.progressUnavailable.where}, where a waypoint is not placed on the terrain`
      : 'Progress unavailable: no two consecutive waypoints of this route are placed on the terrain';
  }
  if (isOffRoute(progress)) return `Off the route line by ${offRouteText(progress.crossTrackKm)}`;
  const wp = progress.atWaypointId ? route.waypoints.find((w) => w.id === progress.atWaypointId) : null;
  if (wp) return `At ${shortName(wp.name)}`;
  if (member?.status === 'holding' && member.holdingAt) {
    const held = route.waypoints.find((w) => w.id === member.holdingAt);
    if (held && !placement?.notPlacedIds?.has(held.id) && atHeldWaypoint(progress, held, origin)) return `At ${shortName(held.name)}`;
  }
  return progress.section ? shortName(progress.section.name) : 'Between waypoints';
}

export const isOffRoute = (progress) => Boolean(progress?.hasFix && isNum(progress.crossTrackKm) && progress.crossTrackKm > OFF_ROUTE_KM);
const offRouteText = (km) => `${km >= 100 ? Math.round(km).toLocaleString('en-GB') : km.toFixed(1)} km`;

// Horizontal distance from the last fix to the camp; distance to the route line is not enough.
export function atHeldWaypoint(progress, wp, origin) {
  const p = progress?.position;
  if (!origin || !p || !isNum(p.x) || !isNum(p.y) || !isNum(wp.lat) || !isNum(wp.lon)) return false;
  const w = tracking.toLocalKm(wp.lat, wp.lon, origin);
  return Math.hypot(p.x - w.x, p.y - w.y) <= HOLD_AT_WAYPOINT_KM;
}

/**
 * Emergency flag and message carried by the tracker feed, from fixes at or before the clock
 * (invalid-position fixes included: a message still counts). Field names are unverified.
 */
/** Beside a tracked member whose feed shows no emergency flag: the absence says nothing. */
export const NO_FLAG_NOTE = 'No emergency flag on these fixes. That must never be read as \u201cno emergency\u201d: a published source says SOS-mode messages are left out of these feeds (unverified against Garmin\u2019s own documentation).';
export const FLAG_FIELD_NOTE = 'The feed\u2019s "In Emergency" field is true on the latest fix. The field name was checked against Garmin MapShare KML exports from 2018; a current device has not been checked.';

export function trackerReport(fixes) {
  const timed = [];
  for (const f of fixes ?? []) {
    const ms = f ? safeMs(f.time) : null;
    if (ms !== null && f.time !== null && f.time !== undefined) timed.push({ f, ms });
  }
  timed.sort((a, b) => a.ms - b.ms);
  const iso = (ms) => new Date(ms).toISOString();
  let since = null, lastFlagged = null, message = null;
  for (const { f, ms } of timed) {
    if (f.inEmergency === true) { since ??= ms; lastFlagged = ms; } else since = null;
    if ((typeof f.event === 'string' && f.event.trim()) || (typeof f.text === 'string' && f.text.trim())) {
      message = { time: iso(ms), event: f.event?.trim() || null, text: f.text?.trim() || null };
    }
  }
  return {
    inEmergency: since !== null,
    emergencySince: since === null ? null : iso(since),
    emergencyLastFlagged: lastFlagged === null ? null : iso(lastFlagged),
    message,
    fieldNamesVerified: false,
    // Set for fixes read from an inReach feed: there a missing flag could be taken for "all well".
    noFlagNote: since === null && timed.some(({ f }) => f.source === 'inreach-kml') ? NO_FLAG_NOTE : null,
  };
}

// The projection runs from the clock as if the member were still at the last fix. They may
// have kept moving since, so the early end of every range is moved earlier by the fix age.
function widenForFixAge(pr, ageMinutes) {
  if (!pr?.ascentProjection || !(ageMinutes > 0)) return pr;
  const floorMs = plan.toMs(pr.projectedFrom);
  const earliestMs = Math.max(floorMs, plan.toMs(pr.earliest) - ageMinutes * MIN_MS);
  const moved = (plan.toMs(pr.earliest) - earliestMs) / MIN_MS;
  const turnMs = plan.toMs(pr.turnaroundTime);
  return {
    ...pr,
    earliest: new Date(earliestMs).toISOString(),
    marginMinutesRange: { min: pr.marginMinutesRange.min, max: pr.marginMinutesRange.max + moved },
    earliestAfterTurnaround: earliestMs > turnMs,
    fixAgeAllowanceMinutes: moved,
  };
}

/**
 * Everything the team rail and the terrain marker need for one member at the scenario clock.
 * Fixes later than the clock are not used, so scrubbing back replays the day.
 */
export function memberView({ member, thePlan, route, peak, fixes, oxygenLog, nowMs, utcOffsetMinutes = 0, placement = null, noPlan = null, besideOwn = false }) {
  const origin = originOf(peak);
  // A sample fix generated from the listed position of a waypoint that is not placed on the
  // terrain is not used: it would put a marker where the route data is known to be wrong.
  const withheld = withholdSampleFixes(fixes, route, placement);
  const seen = fixesUpTo(withheld.fixes, nowMs);
  const progress = tracking.progressFor(seen, route, { now: nowMs, origin, placement, utcOffsetMinutes, offRouteThresholdKm: OFF_ROUTE_KM });
  const planMember = thePlan.team.find((m) => m.id === member.id) ?? { id: member.id, oxygen: null };
  const offRoute = isOffRoute(progress);
  const held = member.status === 'holding' && member.holdingAt ? route.waypoints.find((w) => w.id === member.holdingAt) ?? null : null;
  const heldNotPlaced = Boolean(held && placement?.notPlacedIds?.has(held.id));
  const out = {
    id: member.id, number: member.number, name: member.name, role: member.role, status: member.status, note: member.note ?? null,
    // A person the user entered is never sample; neither is one whose fixes the user imported. Beside the
    // user's own people (besideOwn) a sample person is called so even where no position is shown.
    entered: member.entered === true,
    sample: (fixes ?? []).some((f) => f && f.sample === true) || (besideOwn && member.sample === true && !(fixes ?? []).length),
    fixSource: (fixes ?? []).find((f) => f && f.source)?.source ?? null,
    progress,
    words: withheld.note && !progress.hasFix ? 'Sample position not shown'
      : member.entered && !progress.hasFix ? statusWords(member, route) : positionWords({ route, progress, member, origin, placement }),
    // Sample fixes left out because they rest on a waypoint that is not placed: { count, text }.
    sampleWithheld: withheld.note,
    progressUnavailable: progress.progressUnavailable ?? null,
    // Whether the distance to the line is to a mapped line or to a straight one between waypoints.
    onMappedLine: progress.lineKind === 'mapped',
    altitudeM: progress.altitudeM ?? null,
    altitudeNoiseM: progress.hasFix && progress.altitudeSource === 'fix' ? progress.noiseAllowance.verticalM : null,
    fixAgeMinutes: progress.timeSinceLastFixMinutes ?? null,
    stale: progress.stale === true,
    offRoute, offRouteThresholdKm: OFF_ROUTE_KM,
    // Plan says holding at a camp but the fixes are somewhere else.
    // Not judged against a camp that is not placed: its listed position is not used.
    holdingAway: Boolean(held && !heldNotPlaced && progress.hasFix && !offRoute && !progress.progressUnavailable && progress.atWaypointId !== held.id && !atHeldWaypoint(progress, held, origin)),
    heldNotPlaced,
    heldName: held ? shortName(held.name) : null,
    tracker: trackerReport(seen),
    position: null, projection: null, paceBaseline: null, noProjection: null, reached: null,
    plannedArrival: null, planDeltaMinutes: null, planDeltaRange: null,
    oxygen: null, crossTrackKm: null,
  };

  if (progress.hasFix) {
    const est = tracking.estimateBetweenFixes(seen, nowMs);
    const useEstimate = est && est.method === 'dead-reckoned' && out.fixAgeMinutes > FRESH_FIX_MINUTES;
    const lat = useEstimate ? est.lat : progress.position.lat;
    const lon = useEstimate ? est.lon : progress.position.lon;
    const km = toLocalKm(lat, lon, peak.lat, peak.lon);
    out.position = {
      lat, lon, xKm: km.x, yKm: km.y, altM: out.altitudeM,
      estimated: Boolean(useEstimate),
      method: est?.method ?? 'last-fix',
      heldReason: est?.heldReason ?? null,
      note: est?.note ?? null,
      uncertaintyKm: useEstimate ? est.uncertaintyKm : null,
      capped: Boolean(useEstimate && est.capped),
      extrapolationMinutes: useEstimate ? est.extrapolationMinutes : 0,
      // A sample fix generated from the position of a waypoint nobody could source. The host is
      // sent it as estimated (app/embed.js markersScene).
      restsOnUnverified: restsOnUnverified(seen, progress.lastFixTime, placement),
    };
    out.crossTrackKm = progress.crossTrackKm;

    if (member.status === 'climbing' && !noPlan) {
      const sched = plan.scheduleFor(thePlan, { utcOffsetMinutes });
      out.plannedArrival = sched[sched.length - 1].arrival;
    }
    if (progress.progressUnavailable) {
      if (member.status === 'climbing') out.noProjection = { code: progress.progressUnavailable.code, text: progress.progressUnavailable.text };
    } else if (offRoute) {
      if (member.status === 'climbing') out.noProjection = { code: 'off-route', text: `the last fix is ${offRouteText(progress.crossTrackKm)} from the route line` };
    } else {
      // Projection and oxygen planning run from the last reported fix, not the estimate. The
      // progressFor result goes to core/plan with an earlier fix to measure the pace from.
      if (member.status === 'climbing' && noPlan) out.noProjection = { code: 'no-plan', text: noPlan };
      else if (member.status === 'climbing') {
        const history = routeHistory(thePlan, route, seen, origin, placement);
        out.reached = history.reached;
        try {
          if (history.reached || history.movedDown) {
            // No ascent remains to project, whatever core's 30-minute state says.
            out.projection = plan.projectArrival(thePlan, { ...progress, ...(history.reached ? { reachedTarget: true } : { direction: 'down' }) }, nowMs, { utcOffsetMinutes });
          } else if (out.stale) {
            out.noProjection = { code: 'stale', text: `the last fix is ${fmtAge(out.fixAgeMinutes)} old` };
          } else {
            out.paceBaseline = paceBaselineFor(thePlan, route, seen, origin, placement);
            const input = out.paceBaseline ? { ...progress, paceBaseline: out.paceBaseline } : progress;
            out.projection = widenForFixAge(plan.projectArrival(thePlan, input, nowMs, { utcOffsetMinutes }), out.fixAgeMinutes);
            if (out.projection.ascentProjection) {
              const planned = plan.toMs(out.plannedArrival);
              const delta = (t) => (plan.toMs(t) - planned) / MIN_MS;
              out.planDeltaMinutes = delta(out.projection.expected);
              out.planDeltaRange = { min: delta(out.projection.earliest), max: delta(out.projection.latest) };
            }
          }
        } catch (err) {
          if (!(err instanceof RangeError)) throw err;
          out.noProjection = { code: 'no-route-position', text: 'the last fix does not give a position inside a route section' };
        }
      }
    }
  }

  if (planMember.oxygen || member.entered) {
    let planned = null;
    const pr = out.projection;
    if (pr?.ascentProjection) {
      const rem = plan.plannedRemainingHours(thePlan, progress);
      const base = plan.toMs(pr.projectedFrom);
      planned = {
        climbHours: { min: Math.max(0, (plan.toMs(pr.earliest) - base) / HOUR_MS), max: (plan.toMs(pr.latest) - base) / HOUR_MS },
        descentHours: rem.descentHours,
      };
    } else if (pr && pr.descent?.plannedHoursRemaining) {
      planned = { climbHours: 0, descentHours: pr.descent.plannedHoursRemaining };
    }
    if (member.entered) { out.oxygen = ownOxygen(member, nowMs, planned); return out; }
    const log = (oxygenLog ?? []).slice().sort((a, b) => (safeMs(a.time) ?? 0) - (safeMs(b.time) ?? 0));
    const ox = plan.oxygenRemaining(planMember, log, nowMs, planned);
    out.oxygen = {
      ...ox,
      // Share of the starting supply: the ideal figure, and the low-to-high range core gives.
      fraction: ox.litresStart > 0 ? ox.litresRemaining / ox.litresStart : null,
      fractionRange: ox.litresStart > 0
        ? { low: ox.litresRemainingRange.low / ox.litresStart, high: ox.litresRemainingRange.high / ox.litresStart } : null,
      flowLpmClimb: planMember.oxygen.flowLpmClimb,
      flowLpmSleep: planMember.oxygen.flowLpmSleep,
      sample: (oxygenLog ?? []).some((e) => e && e.sample === true) || member.sample === true,
    };
  }
  return out;
}

/** What an entered person is doing, in the user's own word: no position comes from it. */
function statusWords(member, route) {
  const held = member.holdingAt ? shortName(route.waypoints.find((w) => w.id === member.holdingAt)?.name ?? member.holdingAt) : null;
  return `${member.status === 'holding' ? `Holding at ${held}` : member.status === 'down' ? 'Going down' : 'Climbing'}, as entered. No fix, so no place is shown`;
}

/**
 * Oxygen of a person the user entered, from the user's figures alone. It runs from the latest reading at or
 * before the clock, or from the time it was turned on with full bottles. Without a flow, or without either
 * of those, nothing is worked out: figure is null and missing says what was not entered.
 * null: nothing was entered about oxygen.
 */
export function ownOxygen(member, nowMs, planned = null) {
  const o = member.oxygen;
  if (!o) return null;
  if (o.none) return { usesOxygen: false, entered: true, sample: false };
  const supply = supplyOf(o);
  const used = o.readings.filter((r) => plan.toMs(r.time) <= nowMs), last = used.at(-1) ?? null, lastLitres = last ? litresOf(last, o) : null;
  // The latest reading counts. Where it cannot be turned into litres an earlier one does not stand in for it.
  const base = last ? (lastLitres === null ? null : { litres: lastLitres, time: last.time }) : o.startedAt && supply !== null ? { litres: supply, time: o.startedAt } : null;
  const facts = { usesOxygen: true, entered: true, sample: false, unit: o.unit, supply, bottles: o.bottles, sizeL: o.sizeL, fullBar: o.fullBar, lastReading: last && { ...last, asLitres: lastLitres }, laterReadings: o.readings.length - used.length };
  const each = o.unit === 'bar' ? [o.sizeL === null && 'size of the bottle', o.fullBar === null && 'full pressure'].filter(Boolean) : [];
  const lacks = [o.flowLpm === null && 'flow',
    ...(last && lastLitres === null ? [o.sizeL === null && 'size of the bottle', last.fullLeft > 0 && o.fullBar === null && 'full pressure'] : !base ? (supply !== null ? ['reading or time it was turned on'] : o.unit === 'bar' ? [...each, o.bottles === null && 'reading, or number of bottles'] : ['reading, or number and size of bottles']) : [])].filter(Boolean);
  if (lacks.length) return { ...facts, figure: false, missing: `no ${lacks.join(', no ')} entered` };
  // The allowance for gas that cannot be used is a share of the full bottles, not of what a reading found left.
  const full = Math.max(supply ?? 0, base.litres), share = (f) => Math.min(0.99, base.litres > 0 ? f * full / base.litres : f);
  // With a bottle got on the way the supply entered is not the whole of it, so no share of it is given.
  const of = supply !== null && !used.some((r) => r.added) && base.litres <= supply ? supply : null;
  const ox = plan.oxygenRemaining({ id: member.id, oxygen: { bottles: [{ litres: base.litres }], flowLpmClimb: o.flowLpm, flowLpmSleep: 0 } }, [{ time: base.time, flowLpm: o.flowLpm }], nowMs, planned,
    { reserveFraction: { low: share(plan.OXYGEN_RESERVE_FRACTION.low), high: share(plan.OXYGEN_RESERVE_FRACTION.high) } });
  return {
    ...ox, ...facts, figure: true, missing: null, basis: last ? 'reading' : 'start', basisTime: base.time, basisLitres: base.litres, litresStart: of,
    fraction: of ? ox.litresRemaining / of : null,
    fractionRange: of ? { low: ox.litresRemainingRange.low / of, high: ox.litresRemainingRange.high / of } : null,
    flowLpmClimb: o.flowLpm, flowLpmSleep: null,
  };
}

// True when the fix a member is drawn at is a sample one made from an unverified waypoint.
function restsOnUnverified(fixes, lastFixTime, placement) {
  const at = safeMs(lastFixTime);
  const bad = new Set((placement?.waypoints ?? []).filter((w) => w.sourcing === 'unverified').map((w) => w.id));
  return fixes.some((f) => f.sample === true && safeMs(f.time) === at && (f.basisWaypointIds ?? []).some((id) => bad.has(id)));
}

/**
 * Sample fixes carry basisWaypointIds: the waypoints whose listed positions they were generated
 * from (app/scenario.js). Those resting on a waypoint that is not placed on the terrain are
 * removed. Imported fixes carry no basis and are never removed.
 */
export function withholdSampleFixes(fixes, route, placement) {
  const bad = placement?.notPlacedIds;
  if (!bad || !bad.size) return { fixes: fixes ?? [], note: null };
  const kept = [];
  const because = new Set();
  let count = 0;
  for (const f of fixes ?? []) {
    const hit = f && f.sample === true && Array.isArray(f.basisWaypointIds) ? f.basisWaypointIds.filter((id) => bad.has(id)) : [];
    if (!hit.length) { kept.push(f); continue; }
    count++;
    for (const id of hit) because.add(id);
  }
  if (!count) return { fixes: kept, note: null };
  const names = [...because].map((id) => shortName(route.waypoints.find((w) => w.id === id)?.name ?? id));
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
  return {
    fixes: kept,
    note: {
      count, waypointIds: [...because],
      text: `${count} sample ${count === 1 ? 'position is' : 'positions are'} not shown: the sample places this member from the listed position of ${list}, which ${names.length > 1 ? 'are' : 'is'} not placed on the terrain.`,
    },
  };
}

/** "42 min" below 90 minutes, otherwise "5.0 h" or "141 days". */
export function fmtAge(minutes) {
  if (!isNum(minutes)) return 'an unknown time';
  if (minutes < 90) return `${Math.round(minutes)} min`;
  if (minutes < 48 * 60) return `${(minutes / 60).toFixed(1)} h`;
  return `${Math.round(minutes / 1440).toLocaleString('en-GB')} days`;
}

export function teamView({ scenario, route, peak, now, placement = null }) {
  const nowMs = plan.toMs(now);
  // The user's own people are set against the user's own plan only, and sample people against the sample's.
  const mine = touched(scenario.own);
  const fixesOf = (m) => { const f = scenario.fixes?.[m.id] ?? []; return scenario.realClock && !m.entered ? f.filter((x) => x?.sample !== true) : f; };
  return scenario.team.map((member) => memberView({
    member, thePlan: member.entered ? scenario.ownPlan ?? scenario.plan : scenario.plan, route, peak, nowMs, placement,
    noPlan: member.entered ? (scenario.ownPlan ? null : missingForProjection(scenario.own?.push)) : mine ? 'a sample person is not set against your own figures' : null,
    fixes: fixesOf(member), besideOwn: mine || scenario.realClock === true,
    oxygenLog: scenario.oxygenLog?.[member.id] ?? [],
    utcOffsetMinutes: scenario.localTime?.utcOffsetMinutes ?? 0,
  }));
}

/** Marker list for terrainView.setMarkers. Status is carried by kind (shape) and title text. */
export function markersFor(team) {
  return team.filter((m) => m.position).map((m) => {
    const kind = m.tracker?.inEmergency || m.offRoute ? 'alert' : m.stale ? 'stale'
      : m.status === 'holding' ? 'holding' : m.progress.state === 'stationary' ? 'stationary' : 'member';
    const bits = [m.name, m.words];
    if (m.tracker?.inEmergency) bits.push('tracker reports emergency');
    if (m.stale) bits.push(`stale fix, ${fmtAge(m.fixAgeMinutes)} old`);
    return {
      id: m.id, xKm: m.position.xKm, yKm: m.position.yKm, altM: m.position.altM, label: String(m.number ?? ''),
      kind, estimated: m.position.estimated, title: bits.join(' \u00b7 '),
    };
  });
}

/** Minutes from the clock to the turnaround time; negative once it has passed. */
export function turnaroundCountdown(thePlan, now) {
  const minutes = (plan.toMs(thePlan.turnaroundTime) - plan.toMs(now)) / MIN_MS;
  return { minutes, passed: minutes < 0, turnaroundTime: thePlan.turnaroundTime };
}

// ---------- forecast ----------

function circularMeanDeg(values) {
  const v = values.filter(isNum);
  if (!v.length) return null;
  const s = v.reduce((a, d) => a + Math.sin(d * Math.PI / 180), 0);
  const c = v.reduce((a, d) => a + Math.cos(d * Math.PI / 180), 0);
  if (Math.hypot(s, c) < 1e-9) return null;
  return (Math.atan2(s, c) * 180 / Math.PI + 360) % 360;
}

/** Index of the series step nearest the clock, or -1 when the clock is outside the series. */
export function stepIndexAt(timesMs, nowMs) {
  if (!Array.isArray(timesMs) || timesMs.length === 0 || !isNum(nowMs)) return -1;
  const n = timesMs.length;
  const step = n > 1 ? timesMs[1] - timesMs[0] : HOUR_MS;
  if (nowMs < timesMs[0] - step / 2 || nowMs > timesMs[n - 1] + step / 2) return -1;
  let best = 0;
  for (let i = 1; i < n; i++) if (Math.abs(timesMs[i] - nowMs) < Math.abs(timesMs[best] - nowMs)) best = i;
  return best;
}

/**
 * Wind and temperature across models at one altitude for the whole series:
 * median, min and max per step (core/weather ensembleStats on atAltitude values).
 */
export function altitudeBand(series, altM) {
  const at = weather.atAltitude(series, altM);
  const pick = (k) => Object.fromEntries(Object.entries(at.models).map(([name, m]) => [name, m[k]]));
  return {
    altM, timesMs: at.timesMs,
    wind: weather.ensembleStats(pick('windKmh')),
    temp: weather.ensembleStats(pick('tempC')),
    dirByModel: Object.values(at.models).map((m) => m.windDirDeg),
    modelCount: Object.keys(at.models).length,
    anyExtrapolated: Object.values(at.models).some((m) => m.anyExtrapolated),
    flags: at.flags,
  };
}

/** Summit first, then the route's camps from the highest down. altM is null for a camp with no height given. */
export function forecastPlaces(route) {
  const wps = route.waypoints;
  const summit = wps.find((w) => w.kind === 'summit') ?? wps[wps.length - 1];
  const camps = wps.filter((w) => w.kind === 'camp').reverse(); // route order from the top down, kept where a height is missing
  if (camps.every(hasHeight)) camps.sort((a, b) => b.altM.typical - a.altM.typical);
  return [summit, ...camps].map((w) => ({ id: w.id, name: shortName(w.name), altM: typicalM(w) }));
}

/**
 * One table row at the clock: wind, temperature and wind chill as median with range.
 * The chill range pairs the coldest temperature with the strongest wind and the reverse.
 * Values are null when the clock is outside the series or no model covers the altitude.
 */
export function forecastRow(band, nowMs) {
  const i = stepIndexAt(band.timesMs, nowMs);
  const none = { index: i, models: 0, wind: null, temp: null, chill: null, fromDeg: null, stepMs: null };
  if (i < 0 || !band.wind.count[i]) return none;
  const wind = { median: band.wind.median[i], min: band.wind.min[i], max: band.wind.max[i] };
  const temp = band.temp.count[i] ? { median: band.temp.median[i], min: band.temp.min[i], max: band.temp.max[i] } : null;
  let chill = null;
  if (temp) {
    chill = {
      median: physiology.windChillC(temp.median, wind.median),
      min: physiology.windChillC(temp.min, wind.max),
      max: physiology.windChillC(temp.max, wind.min),
    };
  }
  return {
    index: i, models: band.wind.count[i], wind, temp, chill,
    fromDeg: circularMeanDeg(band.dirByModel.map((a) => a?.[i])),
    stepMs: band.timesMs[i],
  };
}

/**
 * Candidate windows at the summit for the user's threshold, as bandChart periods. Called the
 * same way as the Weather view (same lead-time reference, single-step windows kept), so both
 * tabs list the same windows with the same agreement level. leadMeasuredFrom is core's wording.
 */
export function windowPeriods(series, altM, thresholdKmh) {
  if (!isNum(thresholdKmh) || thresholdKmh < 0) return { periods: [], result: null, leadMeasuredFrom: null };
  const result = weather.findWindows(weather.atAltitude(series, altM), { maxWindKmh: thresholdKmh, ...leadReference(series) });
  const periods = result.windows.map((w) => ({
    startMs: plan.toMs(w.start), endMs: plan.toMs(w.end), hours: w.hours, singleStep: w.hours === 0,
    label: w.hours >= 10 ? 'candidate' : null, agreement: w.modelAgreement.level,
  }));
  const leadMeasuredFrom = result.windows.find((w) => w.modelAgreement.components?.leadMeasuredFrom)?.modelAgreement.components.leadMeasuredFrom ?? null;
  return { periods, result, leadMeasuredFrom };
}

/** "5 days" / "23 hours" for a series, from its first and last step. */
export function seriesSpanText(timesMs) {
  if (!Array.isArray(timesMs) || timesMs.length < 2) return 'no time span';
  const hours = Math.round((timesMs[timesMs.length - 1] - timesMs[0]) / HOUR_MS);
  // Hourly series of N whole days end one step short of the last midnight.
  const days = Math.round(hours / 24);
  if (days >= 2 && Math.abs(hours - days * 24) <= 1) return `${days} days`;
  return `${hours} hour${hours === 1 ? '' : 's'}`;
}

/** Where a forecast series came from, for the chip beside every figure drawn from it. */
export function forecastProvenance(series) {
  if (!series) return { sample: false, label: 'No forecast loaded', title: null };
  if (series.sample === true || series.meta?.sample === true) return { sample: true, label: 'Sample data', title: null };
  if (series.meta?.kind === 'reanalysis') {
    return { sample: false, label: 'Reanalysis replay', title: 'A reconstruction of past conditions, not a forecast and not observations.' };
  }
  return {
    sample: false,
    label: `Loaded forecast${series.meta?.verifiedShape === true ? '' : ' \u00b7 unverified shape'}`,
    title: 'Model output fetched from the forecast service. The response shape and model identifiers are unverified; it is not a professional forecast.',
  };
}

// ---------- plan comparison ----------

const hm = (min) => {
  const m = Math.round(Math.abs(min));
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
};
const side = (min) => (Math.abs(min) < 1 ? 'on plan time' : `${hm(min)} ${min < 0 ? 'ahead' : 'behind'}`);

/**
 * Projected arrival against the planned arrival, always with its range. tone is 'ahead' or
 * 'behind' only when the whole range lies on that side of the plan; otherwise 'muted'.
 */
export function planDeltaText(v) {
  const d = v.planDeltaMinutes, r = v.planDeltaRange;
  if (!isNum(d) || !r) return null;
  const straddles = r.min < 0 && r.max > 0;
  return {
    text: Math.abs(d) < 1 ? 'on plan time' : `${side(d)} of plan`,
    rangeText: `range ${side(r.min)} to ${side(r.max)}`,
    straddles,
    tone: straddles || Math.abs(d) < 1 ? 'muted' : d < 0 ? 'ahead' : 'behind',
  };
}

// ---------- decision log ----------

/**
 * Appends a user entry. The entry time is the scenario clock (that is what the rest of the
 * screen is showing); the real time it was typed is kept beside it.
 */
export function appendUserLogEntry(log, { time, author, text, wallClockTime, clockIsSample, clockReal = false }) {
  const next = plan.appendLog(log, { time, author, text });
  const last = next[next.length - 1];
  const stamped = Object.freeze({
    ...last, enteredBy: 'user',
    clockKind: clockReal ? 'real' : 'scenario',
    clockSource: clockReal ? 'real time' : clockIsSample ? 'scenario clock (sample scenario)' : 'scenario clock',
    wallClockTime: wallClockTime ?? null,
  });
  return Object.freeze([...next.slice(0, -1), stamped]);
}

/** core/plan exportLog plus what the times mean and which entries are sample data. */
export function exportDecisionLog(log, { utcOffsetMinutes, scenarioIsSample, exportedAt = null } = {}) {
  const doc = JSON.parse(plan.exportLog(log, { utcOffsetMinutes }));
  const real = log.filter((e) => e.clockKind === 'real').length;
  return JSON.stringify({
    ...doc,
    clockSource: real && real === log.length ? 'real time' : real ? 'mixed: see "clockKind" of each entry' : scenarioIsSample ? 'scenario (sample)' : 'scenario',
    clockNote: real ? 'Where "clockKind" is "real", "time" is the real time. Elsewhere it is the scenario clock shown on screen, not the real time. "wallClockTime" is the real time a user entry was typed.' : 'Entry "time" is the scenario clock shown on screen when the entry was added, not the real time. "wallClockTime" is the real time a user entry was typed.',
    exportedAtWallClock: exportedAt,
    entries: doc.entries.map((e) => ({ ...e, sample: e.enteredBy !== 'user' && Boolean(scenarioIsSample) })),
  }, null, 2);
}

// ---------- scenario clock ----------

/**
 * Range of the clock scrubber. While the clock is inside the forecast series the slider is
 * the series, so it lines up with the wind band. When the clock is outside it (an imported
 * track or a forecast from another date) the slider covers six hours either side of the clock
 * and any fixes within a week of it; jumping between dates is done with the "Set clock to"
 * buttons, not by dragging across months.
 */
export const CLOCK_NEAR_MS = 7 * 24 * HOUR_MS;
export function clockRange({ seriesTimesMs, nowMs, fixTimesMs = [], stepMinutes = 10 }) {
  const step = stepMinutes * MIN_MS;
  const hasSeries = Array.isArray(seriesTimesMs) && seriesTimesMs.length > 0;
  let min, max;
  const aligned = hasSeries && nowMs >= seriesTimesMs[0] && nowMs <= seriesTimesMs[seriesTimesMs.length - 1];
  if (aligned) {
    min = seriesTimesMs[0];
    max = seriesTimesMs[seriesTimesMs.length - 1];
  } else {
    const near = fixTimesMs.filter((t) => isNum(t) && Math.abs(t - nowMs) <= CLOCK_NEAR_MS);
    min = Math.min(nowMs - 6 * HOUR_MS, ...near.map((t) => t - HOUR_MS));
    max = Math.max(nowMs + 6 * HOUR_MS, ...near.map((t) => t + HOUR_MS));
  }
  return { minMs: Math.floor(min / step) * step, maxMs: Math.ceil(max / step) * step, stepMs: step, alignedWithSeries: aligned };
}

export function clampClock(ms, range) {
  return Math.min(range.maxMs, Math.max(range.minMs, ms));
}

// ---------- tracker import ----------

/**
 * Parses pasted or uploaded tracker text with core/tracking: KML when it looks like XML,
 * otherwise GeoJSON. Returned fixes carry userSupplied:true and never sample:true.
 * Throws an Error with a plain message when nothing usable is found.
 */
export function parseTrackerText(text) {
  if (typeof text !== 'string' || text.trim() === '') throw new Error('Nothing to import: paste KML or GeoJSON text, or choose a file.');
  const body = text.trim();
  let format, parsed;
  if (body.startsWith('<')) {
    format = 'inReach KML';
    parsed = tracking.parseInReachKml(body);
  } else {
    let obj;
    try { obj = JSON.parse(body); } catch (e) {
      throw new Error(`The text is neither KML (it does not start with "<") nor valid JSON: ${e.message}`);
    }
    format = 'GeoJSON';
    parsed = tracking.parseGeoJsonTrack(obj);
  }
  const fixes = parsed.fixes.map((f) => ({ ...f, userSupplied: true }));
  const timed = fixes.filter((f) => f.time !== null && safeMs(f.time) !== null);
  if (timed.length === 0) {
    const why = fixes.length ? `${fixes.length} position(s) were read but none has a usable time` : 'no position fixes were found';
    throw new Error(`Nothing imported: ${why}.${parsed.warnings.length ? ` Parser: ${parsed.warnings.slice(0, 3).join('; ')}.` : ''}`);
  }
  const times = timed.map((f) => plan.toMs(f.time));
  return {
    format, fixes,
    timedCount: timed.length, untimedCount: fixes.length - timed.length,
    firstMs: Math.min(...times), lastMs: Math.max(...times),
    warnings: parsed.warnings,
    note: parsed.note ?? null,
    emergencyNote: parsed.emergencyNote ?? null,
    fieldNamesVerified: parsed.fieldNamesVerified ?? null,
  };
}

/** Fetches a tracker feed with an injected fetch and parses it like pasted text. */
export async function fetchTrackerFeed(url, { fetch } = {}) {
  if (typeof fetch !== 'function') throw new TypeError('fetchTrackerFeed: pass { fetch } explicitly');
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url.trim())) throw new Error('Enter a feed address starting with http:// or https://');
  let res;
  try { res = await fetch(url.trim()); } catch (e) {
    throw new Error(`The feed could not be reached (${e?.message ?? e}). The host may be offline or may not allow requests from a web page; download the file and upload it instead.`);
  }
  if (!res || !res.ok) throw new Error(`The feed answered HTTP ${res ? res.status : 'no response'}.`);
  return parseTrackerText(await res.text());
}

/**
 * Scenario with one member's fixes replaced by imported ones. The sample oxygen log of that
 * member is kept (it is not tracker data) and stays flagged as sample.
 */
export function withImportedFixes(scenario, memberId, fixes) {
  if (!scenario.team.some((m) => m.id === memberId)) throw new RangeError(`unknown team member "${memberId}"`);
  return {
    ...scenario,
    fixes: { ...scenario.fixes, [memberId]: fixes },
    fixSources: { ...(scenario.fixSources ?? {}), [memberId]: 'user' },
  };
}

/** What on screen is still sample data, by part. The top-bar chip stays while any part is. */
export function sampleParts(scenario, weatherSeries) {
  const mine = touched(scenario.own), samplePlan = !mine && scenario.plan?.sample === true;
  const members = scenario.team.filter((m) => !m.entered && (mine || (scenario.fixes?.[m.id] ?? []).some((f) => f && f.sample === true))).map((m) => m.id);
  return {
    plan: samplePlan,
    forecast: Boolean(weatherSeries && (weatherSeries.sample === true || weatherSeries.meta?.sample === true)),
    trackerMembers: members,
    any: samplePlan || members.length > 0
      || Boolean(weatherSeries && (weatherSeries.sample === true || weatherSeries.meta?.sample === true)),
  };
}
