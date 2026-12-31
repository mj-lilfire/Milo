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
import { openAlerts, isSos, isMention, isCalledOff, alertOrder, withholds, dropWords, oneReadingWords } from '../fit-alerts.js';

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
// ... and this close in height, to the listed height or the ground there.
export const REACHED_HEIGHT_M = 150;
export const MAP_ONLY = 'by map position only, no height from tracker';
/** What an arrival is said with where the height is not quite the route's. */
export const IF_ON_ROUTE = 'if on the route';
export const heightOffWords = (h) => `Tracker height ${Math.round(Math.abs(h.byM)).toLocaleString('en-GB')} m ${h.byM < 0 ? 'below' : 'above'} the drawn route here.${h.link ? ' The route here is a straight link, so this may be normal.' : ''}`;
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

// ---------- a track, read once ----------

// A two-week track has thousands of fixes, and the screen is redrawn with every step of the clock. What does not
// depend on the clock is worked out once for a file and kept with it; the rest looks at the end of the track only.
const TAIL_MS = 48 * HOUR_MS, TAIL_MIN = 300;
const prepared = new WeakMap(); // the fixes of a person -> { timed, untimed, seen, tracks, reports, arrival }
function prepOf(fixes) {
  let p = prepared.get(fixes);
  if (p) return p;
  const timed = [], untimed = [];
  for (const f of fixes) {
    if (!f) continue;
    const ms = f.time === null || f.time === undefined ? null : safeMs(f.time);
    if (ms === null) untimed.push(f); else timed.push({ ms, f });
  }
  timed.sort((a, b) => a.ms - b.ms);
  p = { timed, untimed, seen: null, tracks: [], reports: [], arrival: null, drops: null };
  prepared.set(fixes, p);
  return p;
}
/** How many of a list sorted by ms lie at or before a time. */
function countTo(list, ms) {
  let lo = 0, hi = list.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid].ms <= ms) lo = mid + 1; else hi = mid; }
  return lo;
}
/** The fixes at or before the clock that can still matter to it: all of a short track, the last two days of a long one. */
function seenOf(p, nowMs) {
  const n = countTo(p.timed, nowMs);
  if (p.seen?.n === n) return p.seen.list;
  let from = 0;
  if (n > TAIL_MIN) {
    let last = n - 1;
    while (last > 0 && p.timed[last].f.validGpsFix === false) last--;
    from = Math.min(n - TAIL_MIN, last, countTo(p.timed, p.timed[last].ms - TAIL_MS));
  }
  p.seen = { n, list: [...p.timed.slice(from, n).map((t) => t.f), ...p.untimed] };
  return p.seen.list;
}

/**
 * The latest drop, with how long the person has not moved up to now where that is 2 h or more: { restSince, restMinutes, restAtLeast }. What came
 * right after a drop says nothing about somebody who lies still now. The drops before it were followed by movement: they came to the next one.
 */
function withRest(list, fixes, nowMs) {
  const k = list.findLastIndex((d) => d.kind === 'drop');
  if (k < 0) return list;
  const s = tracking.noMovement(fixes, { now: nowMs });
  if (!(s?.minutes >= LONG_STILL_MINUTES) || plan.toMs(s.since) < plan.toMs(list[k].fromTime)) return list;
  return list.map((d, i) => (i === k ? { ...d, restSince: s.since, restMinutes: Math.round(s.minutes), restAtLeast: s.atLeast === true } : d));
}
/**
 * core/movement.js fastDrops for the fixes at or before the clock. The whole track is looked at once for every new fix,
 * and again with the clock only while one reading waits for the next.
 */
export function dropsOf(fixes, nowMs) {
  if (!fixes?.length) return NO_DROPS;
  const p = prepOf(fixes), n = countTo(p.timed, nowMs), kept = p.drops;
  if (kept && kept.n === n && (!kept.waits || kept.nowMs === nowMs)) return kept.list;
  const upTo = kept?.n === n ? kept.upTo : p.timed.slice(0, n).map((t) => t.f), list = withRest(tracking.fastDrops(upTo, { now: nowMs }), upTo, nowMs);
  p.drops = { n, nowMs, upTo, list, waits: list.some((d) => d.kind === 'one-reading') };
  return list;
}
const NO_DROPS = [];
/** The time of a person's newest fix at or before the clock, or null. */
export function newestFix(fixes, nowMs) {
  if (!fixes?.length) return null;
  const { timed } = prepOf(fixes);
  for (let i = countTo(timed, nowMs) - 1; i >= 0; i--) if (timed[i].f.validGpsFix !== false) return new Date(timed[i].ms).toISOString();
  return null;
}

/** The most a height may scatter before a change means nothing, from how far each reading lies off its neighbours: three times over. */
function scatterM(timed, to) {
  const h = [];
  for (let i = to - 1; i >= 0 && h.length < 41; i--) if (isNum(timed[i].f.elevM) && timed[i].f.validGpsFix !== false) h.push(timed[i].f.elevM);
  const off = h.slice(1, -1).map((v, i) => Math.abs(v - (h[i] + h[i + 2]) / 2) / 1.22).sort((a, b) => a - b);
  return off.length < 5 ? 0 : 3 * Math.SQRT2 * 1.48 * off[off.length >> 1];
}
/**
 * A change of height that is no alert but is stated: the largest within the last hour of fixes. Down from 100 m, at 10 m
 * a minute or more; up from core's heightJumpM. { changeM, minutes, fromTime, toTime } or null.
 */
function heightChange(prep, nowMs, drops) {
  const n = countTo(prep.timed, nowMs), all = [];
  for (let i = n - 1; i >= 0 && prep.timed[n - 1].ms - prep.timed[i].ms <= HOUR_MS + 30 * MIN_MS; i--) { const { ms, f } = prep.timed[i]; if (isNum(f.elevM) && f.validGpsFix !== false && f.sample !== true) all.unshift({ ms, h: f.elevM }); }
  if (all.length < 2) return null;
  const least = Math.max(HEIGHT_CHANGE_M, scatterM(prep.timed, n)), end = all[all.length - 1].ms, D = tracking.DEFAULTS;
  let best = null;
  for (let i = 1; i < all.length; i++) {
    const a = all[i - 1], b = all[i], min = (b.ms - a.ms) / MIN_MS, d = b.h - a.h;
    if (end - b.ms > HOUR_MS || !(min > 0) || min > D.heightJumpMinutes) continue;
    if (d < 0 ? !(-d >= least && -d >= 10 * min) : !(d >= D.heightJumpM)) continue;
    if (drops.some((q) => a.ms < plan.toMs(q.toTime) + 1 && plan.toMs(q.fromTime) < b.ms) || drops.some((q) => q.kind === 'odd-reading' && a.ms === plan.toMs(q.toTime))) continue; // said as what it is
    if (!best || Math.abs(d) > Math.abs(best.changeM)) best = { changeM: d, minutes: min, fromTime: new Date(a.ms).toISOString(), toTime: new Date(b.ms).toISOString() };
  }
  return best;
}
export const HEIGHT_CHANGE_M = 100;

/**
 * Valid, timed fixes snapped to the route chords, oldest first:
 * { ms, pos (fractional waypoint index), alongKm, crossKm, x, y }. Fixes farther than
 * OFF_ROUTE_KM from the line are left out: their snapped position says nothing about progress.
 */
export function trackOnRoute(route, fixes, origin, placement = null) {
  const list = fixes ?? [], p = prepOf(list), hit = p.tracks.find((t) => t.route === route && t.placement === placement && t.lat0 === origin?.lat0 && t.lon0 === origin?.lon0);
  if (hit) return hit.pts;
  const pts = snapTrack(route, list, origin, placement);
  p.tracks = [...p.tracks.slice(-2), { route, placement, lat0: origin?.lat0, lon0: origin?.lon0, pts }];
  return pts;
}
function snapTrack(route, fixes, origin, placement) {
  const poly = tracking.routePolylineKm(route, origin, { placement });
  const pts = [], timed = [];
  for (const f of fixes ?? []) {
    if (!f || f.validGpsFix === false || !isNum(f.lat) || !isNum(f.lon)) continue;
    const ms = safeMs(f.time);
    if (ms === null) continue;
    timed.push({ f, ms });
  }
  timed.sort((a, b) => a.ms - b.ms);
  for (const [i, { f, ms }] of timed.entries()) {
    const s = tracking.snapFix({ ...f, ms }, i ? { ...timed[i - 1].f, ms: timed[i - 1].ms } : null, poly, { offRouteThresholdKm: OFF_ROUTE_KM });
    // On a stretch with no placed line, or at a height the route does not have there, the snapped position says nothing about progress either.
    if (s.unavailable || s.offRoute || s.heightFit.status === 'misfit') continue;
    const here = tracking.toLocalKm(f.lat, f.lon, poly.origin);
    pts.push({ ms, pos: s.segmentIndex + s.t, alongKm: s.distanceAlongKm, crossKm: s.crossTrackKm, x: here.x, y: here.y, altM: s.fixAltM });
  }
  return pts;
}

/** Whether one fix can follow another: false where the change between them is faster than anybody climbs, walks or slides. */
function canFollow(a, b) {
  const h = (b.ms - a.ms) / HOUR_MS, km = Math.hypot(b.x - a.x, b.y - a.y), dh = isNum(a.altM) && isNum(b.altM) ? b.altM - a.altM : 0;
  if (!(h > 0)) return km <= 0.3 && Math.abs(dh) <= 150;
  return !(dh > 150 && dh / h > 1500) && !(dh < -300 && -dh / h > 4000) && !(km > 0.3 && km / h > (dh > 0 ? 8 : 20));
}
/** The track without single fixes that fit neither the one before nor the one after. */
function withoutStray(pts) {
  const inner = pts.filter((p, i) => i === 0 || i === pts.length - 1 || canFollow(pts[i - 1], p) || canFollow(p, pts[i + 1]));
  // At a point still at odds with a neighbour nothing is claimed.
  return inner.filter((p, i) => (i === 0 || canFollow(inner[i - 1], p)) && (i === inner.length - 1 || canFollow(p, inner[i + 1])));
}

/**
 * What the on-route fixes from the planned start on say about the plan target:
 * reached = { waypointId, time of the first fix there, lastTime of the latest one, distanceM of that }: a fix there lies
 *   within REACHED_TARGET_KM of the target on the map and within REACHED_HEIGHT_M of its height, and its
 *   neighbours do not contradict it;
 * near = the same for the latest fix that is near the target but not all of that: { lastTime, distanceM, heightOffM (null: no height) };
 * retreatKm = how far the latest fix lies below the highest point reached along the route.
 * Without a planned start every fix counts, and reached may be from an earlier day.
 */
export function routeHistory(thePlan, route, fixes, origin, placement = null, nowMs = Infinity) {
  const poly = tracking.routePolylineKm(route, origin, { placement });
  const startMs = thePlan.startTime ? plan.toMs(thePlan.startTime) : -Infinity;
  const pts = trackOnRoute(route, fixes, origin, placement).filter((p) => p.ms >= startMs && p.ms <= nowMs), sound = withoutStray(pts);
  const targetIndex = route.waypoints.findIndex((w) => w.id === thePlan.targetWaypointId), ends = targetIndex === route.waypoints.length - 1;
  // A target that is not placed on the terrain has no position to be near.
  const target = poly.points[targetIndex]?.placed === false ? null : poly.points[targetIndex] ?? null;
  const ground = target ? poly.groundAt?.(target.x, target.y) ?? null : null, hs = target ? [target.altMinM, target.altMaxM, ground].filter(isNum) : [];
  const heightOff = (p) => (!isNum(p.altM) || !hs.length ? null : p.altM < Math.min(...hs) ? p.altM - Math.min(...hs) : p.altM > Math.max(...hs) ? p.altM - Math.max(...hs) : 0);
  const iso = (ms) => new Date(ms).toISOString();
  let reached = null, near = null, highKm = -Infinity;
  for (const p of sound) {
    highKm = Math.max(highKm, p.alongKm);
    if (!target) continue;
    const km = Math.hypot(p.x - target.x, p.y - target.y), off = heightOff(p);
    if ((km <= REACHED_TARGET_KM && off !== null && Math.abs(off) <= REACHED_HEIGHT_M) || (!ends && p.pos > targetIndex + 1e-6 && km > REACHED_TARGET_KM && isNum(p.altM))) {
      reached = { waypointId: thePlan.targetWaypointId, time: reached?.time ?? iso(p.ms), lastTime: iso(p.ms), distanceM: km * 1000, past: km > REACHED_TARGET_KM };
    } else if (km <= REACHED_TARGET_KM || (p.pos >= targetIndex - 1e-6 && p.pos <= targetIndex + 1e-6)) near = { lastTime: iso(p.ms), distanceM: km * 1000, heightOffM: off };
  }
  const last = pts[pts.length - 1] ?? null;
  const retreatKm = last && highKm > -Infinity ? Math.max(0, highKm - last.alongKm) : 0;
  return { reached, near, retreatKm, movedDown: retreatKm > RETREAT_KM, onRouteFixCount: pts.length };
}

/**
 * The earlier fix core/plan measures a derived pace from, so that the pace does not rest on
 * the team having left at plan.startTime: the last on-route fix still at the first leg's
 * start (the latest moment the member can have left), otherwise the first on-route fix.
 * Null when there is no on-route fix or its position cannot be placed on the route.
 */
export function paceBaselineFor(thePlan, route, fixes, origin, placement = null, nowMs = Infinity) {
  // A track from days before the start says nothing about today's pace.
  const from = plan.toMs(thePlan.startTime) - 12 * HOUR_MS, pts = trackOnRoute(route, fixes, origin, placement).filter((p) => p.ms >= from && p.ms <= nowMs);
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
  const prog = tracking.progressFor(seenOf(prepOf(fixes), pick.ms), route, { now: pick.ms, origin, placement, offRouteThresholdKm: OFF_ROUTE_KM });
  if (!prog.hasFix || prog.progressUnavailable || prog.heightMisfit || isOffRoute(prog)) return null;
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
  if (progress.heightMisfit) return 'Position does not fit the route';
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
export const NOT_SAID_NOTE = 'This file does not say whether there is an emergency.';
export const NO_FLAG_NOTE = 'No SOS flag in this file. That does not mean no emergency.';
/** Behind the button of the row. */
export const NO_FLAG_WHY = 'A published source says that SOS-mode messages are left out of these feeds (unverified against Garmin\u2019s own documentation), so a file with no flag says nothing about an emergency.';
export const FLAG_FIELD_NOTE = 'The feed\u2019s "In Emergency" field is true on the latest fix. The field name was checked against Garmin MapShare KML exports from 2018; a current device has not been checked.';

/** What a file says about an emergency (core/tracking.js emergencyOf), or the same worked out from fixes alone. */
export function emergencyReport(fixes, report = null) {
  if (report) return report;
  const own = (fixes ?? []).filter((f) => f && f.sample !== true && (f.userSupplied || f.source === 'inreach-kml' || f.source === 'geojson'));
  return own.length ? tracking.emergencyOf(own.map((f) => ({ time: safeMs(f.time) === null ? null : new Date(safeMs(f.time)).toISOString(), flag: f.inEmergency ?? null, said: f.said ?? null, over: f.over ?? null, event: f.event ?? null, text: f.text ?? null, placed: f.validGpsFix !== false, lat: f.lat ?? null, lon: f.lon ?? null, read: safeMs(f.time) !== null }))) : null;
}

/** trackerReport for a clock, from the states of the file worked out once. */
function reportAt(prep, fixes, report, nowMs) {
  let r = prep.reports.find((q) => q.report === report);
  if (!r) {
    const iso = (ms) => new Date(ms).toISOString(), list = [...prep.timed, ...(report?.others ?? []).filter((o) => safeMs(o.time) !== null).map((f) => ({ ms: safeMs(f.time), f }))].sort((a, b) => a.ms - b.ms);
    let since = null, lastFlagged = null, message = null;
    const states = list.map(({ ms, f }) => {
      if (f.inEmergency === true) { since ??= ms; lastFlagged = ms; } else if (f.inEmergency === false) since = null;
      if ((typeof f.event === 'string' && f.event.trim()) || (typeof f.text === 'string' && f.text.trim())) message = { time: iso(ms), event: f.event?.trim() || null, text: f.text?.trim() || null };
      return { ms, since, lastFlagged, message };
    });
    r = { report, states, whole: trackerReport([], emergencyReport(fixes, report) ?? null) };
    prep.reports = [...prep.reports.slice(-2), r];
  }
  const n = countTo(r.states, nowMs), s = n ? r.states[n - 1] : { since: null, lastFlagged: null, message: null };
  return { ...r.whole, inEmergency: s.since !== null, emergencySince: s.since === null ? null : new Date(s.since).toISOString(), emergencyLastFlagged: s.lastFlagged === null ? null : new Date(s.lastFlagged).toISOString(), message: s.message };
}

/** fixes: those at or before the clock. report: what the whole file says, entries without a position included. */
export function trackerReport(fixes, report = null, nowMs = Infinity) {
  const timed = [], file = emergencyReport(fixes, report);
  for (const f of [...(fixes ?? []), ...(report?.others ?? []).filter((o) => safeMs(o.time) <= nowMs)]) {
    const ms = f ? safeMs(f.time) : null;
    if (ms !== null && f.time !== null && f.time !== undefined) timed.push({ f, ms });
  }
  timed.sort((a, b) => a.ms - b.ms);
  const iso = (ms) => new Date(ms).toISOString();
  let since = null, lastFlagged = null, message = null;
  for (const { f, ms } of timed) {
    if (f.inEmergency === true) { since ??= ms; lastFlagged = ms; } else if (f.inEmergency === false) since = null; // a missing field clears nothing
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
    // Said only of a file that was read whole, has the field in every entry and is clear; else the file does not say.
    noFlagNote: !file || file.flags.length ? null : file.clear ? NO_FLAG_NOTE : NOT_SAID_NOTE,
    unread: file?.unread ?? 0, entries: file?.entries ?? 0,
    // Every flag of the file, those with no position, no time or a time later than the clock included.
    file,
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
const NO_FIXES = [];
// Lying still for long. This project's own limits, none from a source.
export const LONG_STILL_MINUTES = 120, CAMP_KM = 0.5, CAMP_HEIGHT_M = 150, BASE_KM = 2, BASE_HEIGHT_M = 200, HIGH_M = 7000, HIGH_CAMP_MINUTES = 720;

/**
 * The camp or base camp of the route a fix is at, else null: 0.5 km on the map and 150 m in height, at base camp and
 * advanced base camp 2 km and 200 m, from the listed height or from the ground there. Where the camp is not placed on the terrain the two do not agree, so the map alone decides.
 */
const isBase = (w) => w.kind === 'basecamp' || /^advanced base camp/i.test(w.name ?? '');
/** The height of base camp, or null. */
export const baseCampM = (route) => route.waypoints.filter((w) => w.kind === 'basecamp').map(typicalM)[0] ?? null;
function campAt({ progress, route, origin, placement }) {
  const p = progress.position, h = progress.altitudeSource === 'fix' ? progress.altitudeM : null;
  if (!progress.hasFix || !isNum(p?.x)) return null;
  const within = (km, up, some) => route.waypoints.find((w) => {
    if (!some(w)) return false;
    if (!['camp', 'basecamp'].includes(w.kind) || !isNum(w.lat) || !isNum(w.lon)) return false;
    const q = tracking.toLocalKm(w.lat, w.lon, origin), highs = [typicalM(w), placement?.groundAt?.(q.x, q.y) ?? null].filter(isNum);
    return Math.hypot(p.x - q.x, p.y - q.y) <= km && ((km === CAMP_KM && placement?.notPlacedIds?.has(w.id)) || !isNum(h) || !highs.length || highs.some((high) => Math.abs(h - high) <= up));
  }) ?? null;
  return within(CAMP_KM, CAMP_HEIGHT_M, () => true) ?? within(BASE_KM, BASE_HEIGHT_M, isBase);
}
/** How far a fix is from the straight lines between all listed places of a route that has some not placed, as the drawn line leaves those out; else null. */
function listedLineKm({ progress, route, origin, placement }) {
  const p = progress.position;
  if (!placement?.notPlacedIds?.size || !isNum(p?.x)) return null;
  const pts = route.waypoints.filter((w) => isNum(w.lat) && isNum(w.lon)).map((w) => tracking.toLocalKm(w.lat, w.lon, origin));
  return Math.min(...pts.map((b, i) => {
    const a = pts[Math.max(0, i - 1)], dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
  }));
}
/**
 * Somebody who has not moved for hours: { since, last, minutes, sure, atLeast, gapMinutes }, else null. From 2 h anywhere but at a
 * camp or base camp of the route, or while holding; above 7,000 m from 12 h there too. Time before the planned start counts.
 */
function longStillOf({ progress, member, route, camp, everyMin }) {
  const s = progress.movement;
  if (!progress.hasFix || !s?.since || !(s.minutes >= LONG_STILL_MINUTES)) return null;
  const h = progress.altitudeSource === 'fix' ? progress.altitudeM : null;
  // Well below base camp: a town, or the way there.
  const base = baseCampM(route);
  if (isNum(h) && isNum(base) && h < base - 300) return null;
  if (camp || member.status === 'holding') {
    const high = h ?? (camp ? typicalM(camp) : null);
    if (!(high > HIGH_M && s.minutes >= HIGH_CAMP_MINUTES)) return null;
  }
  return Object.freeze({ since: s.since, last: progress.lastFixTime, minutes: s.minutes, sure: s.answer === 'still', atLeast: s.atLeast === true, gapMinutes: s.gapMinutes ?? 0, everyMin: everyMin(s.since), camp: camp ? { id: camp.id, name: shortName(camp.name) } : null });
}
/** The minutes between the fixes from a time on, where they come evenly and seldom, as from a tracker set to one an hour; else null. */
function everyMinutes(prep, nowMs, since) {
  const t = prep.timed.slice(countTo(prep.timed, plan.toMs(since) - 1), countTo(prep.timed, nowMs)).map((q) => q.ms), gaps = t.slice(1).map((ms, i) => (ms - t[i]) / MIN_MS).sort((a, b) => a - b), mid = gaps[gaps.length >> 1];
  return gaps.length >= 2 && mid > 30 && gaps.at(-1) <= 2.5 * mid ? mid : null;
}
const everyWords = (min) => { const h = Math.round(min / 60); return min < 50 ? `one fix every ${Math.round(min)} min` : h === 1 ? 'one fix an hour' : `one fix every ${h} h`; };
/** "Not moving since 13:05 (4 h)", and to which fix where that is not a fresh one. when(iso) gives a time. */
export function longStillWords(s, when, nowMs) {
  const old = nowMs - plan.toMs(s.last) > tracking.DEFAULTS.staleAfterMinutes * MIN_MS;
  return `${s.sure ? 'Not moving' : 'Little or no movement'} since ${s.atLeast ? 'at least ' : ''}${when(s.since)} (${hoursMinutes(s.minutes)}${s.everyMin ? `, ${everyWords(s.everyMin)}` : s.gapMinutes >= 1 ? `, of which ${hoursMinutes(s.gapMinutes)} without fixes` : ''}${old ? `, to the last fix at ${when(s.last)}` : ''})`;
}

/** "4.3 km off the route line: is this the right mountain?", with the nearest other summit where the fix is nearer to it and within OTHER_SUMMIT_KM; null on the route, and near a listed camp or stretch that the line leaves out because it is not placed. */
export const OTHER_SUMMIT_KM = 20;
export function offRouteQuestion(v, peak, peaks = []) {
  if (!v.otherPlace || !v.position) return null;
  const { lat, lon } = v.position, km = (p) => { const q = toLocalKm(p.lat, p.lon, lat, lon); return Math.hypot(q.x, q.y); };
  const own = km(peak), near = (peaks ?? []).filter((p) => p.id !== peak.id && isNum(p.lat) && isNum(p.lon)).map((p) => ({ name: p.name, km: km(p) })).sort((a, b) => a.km - b.km)[0];
  return `${offRouteText(v.otherPlace.km)} off the route line: is this the right mountain?${near && near.km < own && near.km <= OTHER_SUMMIT_KM ? ` Nearer to ${near.name} (${offRouteText(near.km)}) than to ${peak.name} (${offRouteText(own)}).` : ''}`;
}
export function memberView({ member, thePlan, route, peak, fixes, oxygenLog, nowMs, utcOffsetMinutes = 0, placement = null, noPlan = null, besideOwn = false, lookBack = true, report = null, label = null, target = null, alert = null }) {
  const origin = originOf(peak), alarm = alert && alarmWords(alert), grave = alert !== null && !isMention(alert);
  // A sample fix generated from the listed position of a waypoint that is not placed on the
  // terrain is not used: it would put a marker where the route data is known to be wrong.
  const withheld = withholdSampleFixes(fixes, route, placement);
  const track = withheld.fixes ?? NO_FIXES, prep = prepOf(track), seen = seenOf(prep, nowMs);
  const progress = tracking.progressFor(seen, route, { now: nowMs, origin, placement, utcOffsetMinutes, offRouteThresholdKm: OFF_ROUTE_KM });
  const camp = campAt({ progress, route, origin, placement }), listed = listedLineKm({ progress, route, origin, placement });
  const planMember = thePlan.team.find((m) => m.id === member.id) ?? { id: member.id, oxygen: null };
  const offRoute = isOffRoute(progress);
  const misfit = progress.heightMisfit ?? null, invented = track.some((f) => f?.sample === true); // the sample's own movement says nothing about anybody
  const still = invented ? NOT_STILL : stillFrom(progress, noPlan ? null : plan.toMs(thePlan.startTime)), drops = invented ? NO_DROPS : dropsOf(track, nowMs);
  const held = member.status === 'holding' && member.holdingAt ? route.waypoints.find((w) => w.id === member.holdingAt) ?? null : null;
  const heldNotPlaced = Boolean(held && placement?.notPlacedIds?.has(held.id));
  const out = {
    id: member.id, number: member.number, name: member.name,
    // The name, with the number on the map where two people have the same one.
    label: label ?? member.name,
    alarm, alert, // the gravest emergency or drop nobody has dismissed, in words and whole
    role: member.role, status: member.status, note: member.note ?? null,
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
    // False where the height is that of the route at the point, not one the fix gave.
    heightInFix: progress.altitudeSource === 'fix',
    altitudeNoiseM: progress.hasFix && progress.altitudeSource === 'fix' ? progress.noiseAllowance.verticalM : null,
    fixAgeMinutes: progress.timeSinceLastFixMinutes ?? null,
    stale: progress.stale === true,
    offRoute, offRouteThresholdKm: OFF_ROUTE_KM,
    // The height of the last fix is one the route does not have there: { byM, altM, section, loM, hiM }.
    misfit,
    // A section with no height behind it, and one that was chosen with the help of the height.
    byMapOnly: progress.hasFix && !offRoute && progress.heightStatus === 'no-height' && !progress.progressUnavailable,
    chosenByHeight: progress.heightStatus === 'chosen-by-height',
    // Heights: drops, readings that came back, silences with height lost, and a change that is none of these.
    drops, oneReading: drops.length && drops[drops.length - 1].kind === 'one-reading' ? drops[drops.length - 1] : null, heightChange: heightChange(prep, nowMs, drops),
    // A height between the quiet limit and the alarm: { byM, link }.
    heightOff: !offRoute ? progress.heightOff ?? null : null,
    // Not said of somebody who is meant to be holding.
    stillSince: member.status !== 'holding' ? still.since : null, stillSure: still.sure,
    stoppedSince: member.status !== 'holding' && still.stopped ? still.since : null, stoppedSure: still.sure, stoppedText: null, near: null, laterFixes: null,
    lastArrival: null, otherPlace: !camp && (offRoute ? !(listed <= OFF_ROUTE_KM && listed !== null) : progress.hasFix && !isNum(progress.crossTrackKm) && listed > OFF_ROUTE_KM) ? { km: progress.crossTrackKm ?? listed } : null, longStill: invented ? null : longStillOf({ progress, member, route, camp, everyMin: (since) => everyMinutes(prep, nowMs, since) }),
    // Plan says holding at a camp but the fixes are somewhere else.
    // Not judged against a camp that is not placed: its listed position is not used.
    holdingAway: Boolean(held && !heldNotPlaced && progress.hasFix && !offRoute && !misfit && !progress.progressUnavailable && progress.atWaypointId !== held.id && !atHeldWaypoint(progress, held, origin)),
    heldNotPlaced,
    heldName: held ? shortName(held.name) : null,
    tracker: reportAt(prep, track, report, nowMs),
    position: null, projection: null, paceBaseline: null, noProjection: null, reached: null,
    plannedArrival: null, planDeltaMinutes: null, planDeltaRange: null,
    oxygen: null, crossTrackKm: null,
  };

  const done = countTo(prep.timed, nowMs);
  if (done < prep.timed.length && prep.timed[done].f.sample !== true) out.laterFixes = { count: prep.timed.length - done, first: new Date(prep.timed[done].ms).toISOString() };
  if (out.byMapOnly && (progress.section || progress.atWaypointId)) out.words += `, ${MAP_ONLY}`;
  else if (out.chosenByHeight) out.words += ', section chosen by height too';

  if (progress.hasFix) {
    const est = tracking.estimateBetweenFixes(seen, nowMs);
    // Nothing is carried forward from a position that does not fit the route.
    const useEstimate = !misfit && est && est.method === 'dead-reckoned' && out.fixAgeMinutes > FRESH_FIX_MINUTES;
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
    } else if (misfit) {
      if (member.status === 'climbing') out.noProjection = { code: 'height', text: 'the position does not fit the route' };
    } else {
      // Projection and oxygen planning run from the last reported fix, not the estimate. The
      // progressFor result goes to core/plan with an earlier fix to measure the pace from.
      if (member.status === 'climbing' && noPlan) {
        out.noProjection = { code: 'no-plan', text: noPlan };
        // No planned start: the target may have been reached on an earlier day.
        if (target) { const h = routeHistory({ targetWaypointId: target, startTime: null }, route, track, origin, placement, nowMs); out.reached = h.reached && { ...h.reached, anyDay: true }; out.near = h.near; }
      }
      else if (member.status === 'climbing') {
        const history = routeHistory(thePlan, route, track, origin, placement, nowMs);
        out.reached = history.reached; out.near = history.near;
        try {
          if (out.stoppedSince && !history.reached) {
            // Before anything else: scatter alone can look like moving down.
            out.noProjection = { code: 'stopped', text: stoppedText(out, utcOffsetMinutes) };
          } else if (history.reached || history.movedDown) {
            // No ascent remains to project, whatever core's 30-minute state says.
            out.projection = plan.projectArrival(thePlan, { ...progress, ...(history.reached ? { reachedTarget: true } : { direction: 'down' }) }, nowMs, { utcOffsetMinutes });
          } else if (history.near && history.near.lastTime === progress.lastFixTime) {
            // At the end of the line as far as the map goes: no hours are left to project, and it is not said to be reached.
            out.noProjection = { code: 'near-target', text: nearText(history.near, shortName(route.waypoints.find((w) => w.id === thePlan.targetWaypointId)?.name ?? 'the target')) };
          } else if (out.stale) {
            out.noProjection = { code: 'stale', text: `the last fix is ${fmtAge(out.fixAgeMinutes)} old` };
          } else {
            out.paceBaseline = paceBaselineFor(thePlan, route, track, origin, placement, nowMs);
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

  // Hours without movement away from a camp say more than a pace of before, also before the planned start; a night at a camp does not.
  if (out.longStill && !out.longStill.camp && out.projection?.ascentProjection) {
    const local = (t) => plan.formatLocal(t, utcOffsetMinutes).slice(11, 16);
    out.projection = null; out.noProjection = { code: 'stopped', text: longStillWords(out.longStill, local, nowMs).replace(/^./, (c) => c.toLowerCase()) }; out.planDeltaMinutes = null; out.planDeltaRange = null;
  }
  // Whatever was reached before a flag or a drop comforts nobody now.
  if (grave) { out.reached = null; out.near = null; }
  // Beside an emergency or a drop nobody has dismissed no arrival is given, and none of before. Nor while one low reading waits for the next.
  if (!alarm && out.oneReading && member.status === 'climbing' && !out.reached && !out.noProjection) { out.projection = null; out.noProjection = { code: 'one-reading', text: oneReadingWords(out.oneReading).replace(/^N/, 'n').replace(/\.$/, '') }; out.planDeltaMinutes = null; out.planDeltaRange = null; }
  if (alarm && member.status === 'climbing') { out.projection = null; out.noProjection = { code: 'alarm', text: alarm }; out.planDeltaMinutes = null; out.planDeltaRange = null; }

  if (out.stoppedSince) out.stoppedText = stoppedText(out, utcOffsetMinutes);

  // An arrival that was known at an earlier fix is not forgotten because the later ones give none.
  if (lookBack && !noPlan && !alarm && !out.oneReading && member.status === 'climbing' && (out.noProjection || !progress.hasFix)) {
    // It changes only with a new fix, so it is worked out once for each.
    const kept = prep.arrival;
    if (kept && kept.done === done && kept.thePlan === thePlan && kept.placement === placement && kept.route === route) out.lastArrival = kept.value;
    else {
      const startMs = plan.toMs(thePlan.startTime), pts = trackOnRoute(route, track, origin, placement);
      // The latest fix that gives one. While somebody has stopped none does: the look back goes to the last fix before the stop.
      for (let i = countTo(pts, nowMs) - 1, tries = 0; i >= 0 && tries < 6 && pts[i].ms >= startMs - 12 * HOUR_MS; tries++) {
        const v = memberView({ member, thePlan, route, peak, fixes, oxygenLog, nowMs: pts[i].ms, utcOffsetMinutes, placement, noPlan, besideOwn, lookBack: false });
        const since = v.stoppedSince ?? v.stillSince;
        if (v.projection?.ascentProjection && !since) { out.lastArrival = { time: new Date(pts[i].ms).toISOString(), projection: v.projection }; break; }
        if ((v.projection && !v.projection.ascentProjection) || v.reached) break;
        const before = since ? countTo(pts, plan.toMs(since) - 1) - 1 : i - 1;
        i = Math.min(i - 1, before);
      }
      prep.arrival = { done, thePlan, placement, route, value: out.lastArrival };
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

/** Since when somebody has not moved, counted from the planned start: waiting for it at camp is no stop. */
const NOT_STILL = Object.freeze({ since: null, stopped: false, sure: false });
function stillFrom(progress, startMs) {
  const m = progress.movement;
  if (!m?.since) return NOT_STILL;
  const last = plan.toMs(progress.lastFixTime), raw = plan.toMs(m.since), from = startMs === null ? raw : Math.max(raw, startMs), min = (last - from) / MIN_MS;
  return min < tracking.MOVEMENT.minStillMinutes ? NOT_STILL : { since: new Date(from).toISOString(), stopped: min >= tracking.DEFAULTS.stoppedMinutes, sure: m.answer === 'still' };
}

/** "50 min", "1 h 50 min" */
export const hoursMinutes = (min) => { const m = Math.round(min); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; };
/** "Not moving since 09:45 (1 h 50 min)", to the last fix: what they did after it is not known. */
function stoppedText(v, off) {
  const local = (t) => plan.formatLocal(t, off).slice(11, 16);
  return `${v.stoppedSure ? 'not moving' : 'little or no movement'} since ${local(v.stoppedSince)} (${hoursMinutes((plan.toMs(v.progress.lastFixTime) - plan.toMs(v.stoppedSince)) / MIN_MS)}, to the last fix at ${local(v.progress.lastFixTime)})`;
}
const alarmWords = (a) => (isCalledOff(a) ? `the file says \u201c${a.ended.words}\u201d` : isMention(a) ? 'words of an emergency in the file' : isSos(a) ? (a.said ? 'SOS in the file' : 'emergency flag') : dropWords(a).replace(/^D/, 'd'));
/** "last fix near Summit, 240 m from it on the map, no height from tracker" */
export function nearText(near, name) {
  const d = Math.round(near.distanceM);
  return `last fix near ${name}, ${d} m from it on the map${near.heightOffM === null ? ', no height from tracker' : Math.abs(near.heightOffM) >= 1 ? `, ${Math.round(Math.abs(near.heightOffM))} m ${near.heightOffM < 0 ? 'below' : 'above'} its height` : ''}`;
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
  if (!count) return { fixes: fixes ?? [], note: null }; // the same list: what is kept with it is found again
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

const teams = new WeakMap(); // scenario -> the last teams worked out for it: several parts of the page ask for the same one
export function teamView({ scenario, route, peak, now, placement = null }) {
  const key = plan.toMs(now), kept = teams.get(scenario) ?? [], hit = kept.find((t) => t.key === key && t.route === route && t.placement === placement);
  if (hit) return hit.team;
  const team = teamOf({ scenario, route, peak, now, placement });
  teams.set(scenario, [...kept.slice(-1), { key, route, placement, team }]);
  return team;
}
function teamOf({ scenario, route, peak, now, placement }) {
  const nowMs = plan.toMs(now);
  // The user's own people are set against the user's own plan only, and sample people against the sample's.
  const mine = touched(scenario.own);
  const fixesOf = (m) => { const f = scenario.fixes?.[m.id] ?? []; return scenario.realClock && !m.entered ? f.filter((x) => x?.sample !== true) : f; };
  const names = new Map();
  for (const t of scenario.team) names.set(t.name.trim().toLowerCase(), (names.get(t.name.trim().toLowerCase()) ?? 0) + 1);
  const alarms = new Map(); // the gravest of each
  for (const a of openAlerts(scenario.own).filter(withholds).sort(alertOrder)) if (!alarms.has(a.member)) alarms.set(a.member, a);
  return scenario.team.map((member) => memberView({
    member, alert: alarms.get(member.id) ?? null, report: scenario.trackerFiles?.[member.id] ?? null, target: member.entered ? scenario.own?.push?.target ?? null : null, label: names.get(member.name.trim().toLowerCase()) > 1 ? `${member.name} (${member.number})` : null, thePlan: member.entered ? scenario.ownPlan ?? scenario.plan : scenario.plan, route, peak, nowMs, placement,
    noPlan: member.entered ? (scenario.ownPlan ? null : missingForProjection(scenario.own?.push)) : mine ? 'a sample person is not set against your own figures' : null,
    fixes: fixesOf(member), besideOwn: mine || scenario.realClock === true,
    oxygenLog: scenario.oxygenLog?.[member.id] ?? [],
    utcOffsetMinutes: scenario.localTime?.utcOffsetMinutes ?? 0,
  }));
}

/** Marker list for terrainView.setMarkers. Status is carried by kind (shape) and title text. */
export function markersFor(team) {
  return team.filter((m) => m.position).map((m) => {
    const kind = m.tracker?.inEmergency || m.tracker?.file?.flags.length || m.offRoute || m.misfit || m.oneReading || m.alarm || m.longStill || m.otherPlace ? 'alert' : m.stale ? 'stale'
      : m.status === 'holding' ? 'holding' : m.progress.state === 'stationary' ? 'stationary' : 'member';
    const bits = [m.name, m.words];
    if (m.tracker?.inEmergency) bits.push('tracker reports emergency');
    else if (m.tracker?.file?.flags.length) bits.push('emergency flag in the tracker file');
    if (m.longStill) bits.push(`${m.longStill.sure ? 'not moving' : 'little or no movement'} for ${hoursMinutes(m.longStill.minutes)}`);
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

/** Index of the series step nearest the clock, or -1 when the clock is outside the series or further than one step from any (a gap). */
export function stepIndexAt(timesMs, nowMs) {
  if (!Array.isArray(timesMs) || timesMs.length === 0 || !isNum(nowMs)) return -1;
  const n = timesMs.length;
  let step = Infinity;
  for (let i = 1; i < n; i++) if (timesMs[i] > timesMs[i - 1]) step = Math.min(step, timesMs[i] - timesMs[i - 1]);
  if (step === Infinity) step = HOUR_MS;
  if (nowMs < timesMs[0] - step / 2 || nowMs > timesMs[n - 1] + step / 2) return -1;
  let best = 0;
  for (let i = 1; i < n; i++) if (Math.abs(timesMs[i] - nowMs) < Math.abs(timesMs[best] - nowMs)) best = i;
  return Math.abs(timesMs[best] - nowMs) <= step ? best : -1;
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
 * Candidate windows at the summit for the wind limit, as bandChart periods. sample: the limit is the sample's, not one the user set. Called the
 * same way as the Weather view (same lead-time reference, single-step windows kept), so both
 * tabs list the same windows with the same agreement level. leadMeasuredFrom is core's wording.
 */
export function windowPeriods(series, altM, thresholdKmh, { sample = false } = {}) {
  if (!isNum(thresholdKmh) || thresholdKmh < 0) return { periods: [], result: null, leadMeasuredFrom: null };
  const result = weather.findWindows(weather.atAltitude(series, altM), { maxWindKmh: thresholdKmh, thresholdSource: sample ? 'sample value' : 'user input', ...leadReference(series) });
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
    title: `Model output fetched from the forecast service. How its answers are read was ${series.meta?.verifiedShape === true ? weather.SHAPE_CHECK : 'not checked against a real answer'}. It is not a professional forecast.`,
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
    entries: doc.entries.map((e) => ({ ...e, sample: e.enteredBy !== 'user' && e.enteredBy !== 'tool' && Boolean(scenarioIsSample) })),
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
/** The report of a file, and where the parser found no flag but the text holds a set one: that, with all else missing. */
function rawReport(report, body) {
  // Text that could not be taken apart: any words of an emergency in it are shown as they stand.
  const mention = report ? null : tracking.mentionInRawText(body), set = tracking.flagInRawText(body), said = set ? null : tracking.sosInRawText(body);
  if (report?.flags.length || (!set && !said && !mention)) return report ?? { flags: [], entries: 0, unread: 1, newest: null, clear: false, others: [] };
  const r = report ?? { flags: [], entries: 0, unread: 0, newest: null, clear: false, others: [] };
  return { ...r, flags: [{ time: null, lastTime: null, count: 1, event: null, text: null, says: [], placed: false, lat: null, lon: null, mention: set || said ? null : mention, ...(said ? { said, field: null } : {}) }], unread: r.unread + 1, clear: false };
}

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
      throw Object.assign(new Error(`The text is neither KML (it does not start with "<") nor valid JSON: ${e.message}`), { report: rawReport(null, body) });
    }
    format = 'GeoJSON';
    parsed = tracking.parseGeoJsonTrack(obj);
  }
  const fixes = parsed.fixes.map((f) => ({ ...f, userSupplied: true }));
  const timed = fixes.filter((f) => f.time !== null && safeMs(f.time) !== null);
  const report = parsed.emergency;
  if (timed.length === 0) {
    const why = fixes.length ? `${fixes.length} position(s) were read but none has a usable time` : 'no position fixes were found';
    throw Object.assign(new Error(`Nothing imported: ${why}.${parsed.warnings.length ? ` Parser: ${parsed.warnings.slice(0, 3).join('; ')}.` : ''}`), { report: rawReport(report, body) });
  }
  const times = timed.map((f) => plan.toMs(f.time));
  return {
    format, fixes,
    timedCount: timed.length, untimedCount: fixes.length - timed.length,
    firstMs: Math.min(...times), lastMs: Math.max(...times),
    warnings: parsed.warnings,
    note: parsed.note ?? null,
    report: rawReport(report, body),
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
export function withImportedFixes(scenario, memberId, fixes, report = null) {
  if (!scenario.team.some((m) => m.id === memberId)) throw new RangeError(`unknown team member "${memberId}"`);
  return {
    ...scenario,
    fixes: { ...scenario.fixes, [memberId]: fixes },
    fixSources: { ...(scenario.fixSources ?? {}), [memberId]: 'user' },
    // What the file says about an emergency, entries that gave no fix included.
    trackerFiles: { ...(scenario.trackerFiles ?? {}), [memberId]: emergencyReport(fixes, report) },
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
