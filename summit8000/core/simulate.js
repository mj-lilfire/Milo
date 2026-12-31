// Expedition simulator for Summit 8000: plays a whole ascent plan forward and reports what follows
// from it as ranges and plain facts. Pure and deterministic: no clock, no randomness, no I/O.
//
// Every formula lives in the modules imported below; this file only arranges a plan into a timeline
// and feeds it to them. What it adds of its own is a set of tool conventions (how a day is laid
// out, what "expected" means, how prior acclimatisation is represented). They are listed in
// CONVENTIONS / FLAGS / TIERS and repeated in every result. Nothing here returns a verdict.

import {
  validateRoute, routeUtcOffsetMinutes, sectionForWaypointPair, waypointSourcing, UTC_OFFSET_MINUTES_RANGE, FLAGS as ROUTE_FLAGS,
} from './routes.js';
import { NO_HEIGHT, hasHeight, typicalM } from './height.js';
import {
  FLAGS as PHYS_FLAGS, TIERS as PHYS_TIERS, CONSTANTS as PHYS,
  createAcclimatisationState, step, acclimatisationSummary, checkAscentProfile, amsRiskBand,
  vo2maxFraction, effectiveAltitudeOnOxygen, windChillDetail, frostbiteTimeBand,
} from './physiology.js';
import { oxygenRemaining, formatLocal, FLAGS as PLAN_FLAGS } from './plan.js';
import { atAltitude, ensembleStats, findWindows, valueIndexAt, coverageOver, FLAGS as WEATHER_FLAGS } from './weather.js';
// Pure module (no DOM, no browser globals), so it is reused rather than copied.
import { sunDayLandmarks, LIMITS as SOLAR_LIMITS } from '../app/solar.js';

const HOUR_MS = 3600000;
const MIN_MS = 60000;
const DAY_MS = 86400000;

export const PRIOR_ACCLIMATISATION = Object.freeze(['none', 'partial', 'recent']);
export const TEMPLATE_PLACEHOLDER_START_DATE = '2027-01-01';

// Tool conventions. None is a sourced value; each is tier 3 and shown in the result.
export const CONVENTIONS = Object.freeze({
  SLEEP_HOURS: 8,
  SLEEP_START_LOCAL_HOUR: 16, // schematic: each day ends with the sleep block
  PRIOR_ACCLIMATISATION_DAYS: Object.freeze({ none: 0, partial: 7, recent: 21 }),
  EXPECTED: 'midpoint of the range',
  MAX_NIGHTS: 366,
  TEMPLATE_REST_NIGHTS_PER_ROTATION: 1,
});

export const FLAGS = Object.freeze({
  UNVALIDATED_ABOVE_5500:
    'The physiology chain used here (acclimatisation, deterioration, VO2max decline, oxygen benefit) is unvalidated above about 5,500 m. Every camp above base camp on these routes is above that. Treat the figures as structured assumptions for discussion, not measurements.',
  POPULATION_LEVEL:
    'All physiology figures are population-level: they describe groups in published cohorts. They are not a prediction for any team member, named or not.',
  NOT_A_VERDICT:
    'This is a rehearsal of a plan: ranges, times and comparisons. It gives no go/no-go verdict and does not say that any plan is safe or advisable.',
  DAY_MODEL:
    'Day layout is a tool convention: each day runs local midnight to midnight, moves come first (prior sleeping point, up to the day\'s high point, down to the sleeping point), then time in camp, then an 8-hour sleep block from 16:00. Clock placement inside a day is schematic, except the summit push, which starts at the time entered. Only durations feed the hour counters.',
  SCHEMATIC_MOVE_HOURS:
    'Where a move has no sourced duration, the altitude-exposure counters share the remaining waking hours of that day equally between each such leg and the stay in camp. That split is a placeholder for exposure only; it is never used for clock times or oxygen use, which stay "no sourced value". Hours above 5,500 m and 8,000 m then include that placeholder share, so they move when only the push start time changes; where no waking hours are left, such a leg adds nothing to them.',
  SINGLE_FIGURE:
    'Where the route data lists one figure for a leg (its minimum equals its maximum) the spread is not known. Times that rest on such a leg are single listed figures, not ranges, and a total that includes one understates the spread.',
  EXPECTED_MIDPOINT:
    'The "expected" value of a duration is the midpoint of its sourced range. The sources give ranges, not distributions, so the midpoint is a convention and carries no more weight than either end.',
  SCENARIO_ENVELOPE:
    'Ranges for hours above 5,500 m and 8,000 m, acclimatised altitude and oxygen come from three runs: shortest durations with the lowest listed altitudes, midpoints with typical altitudes, longest durations with the highest listed altitudes. They are an envelope of the listed figures, not a statistical interval.',
  PRIOR_ACCLIMATISATION:
    'Prior acclimatisation is represented crudely: "none" starts the model at the residence altitude; "partial" and "recent" add 7 and 21 days already spent at the altitude of the plan\'s first night. The day counts are a tool convention with no source, and that prior exposure is included in the haemoglobin, body-mass and deterioration figures. Hour counters above 5,500 m and 8,000 m count this plan only.',
  APPROACH_NOT_MODELLED:
    'The approach to the first sleeping point is not modelled: the plan starts with the team already there. For "none" the first night is checked against the residence altitude as if reached in one day; for "partial" and "recent" the first night cannot be checked and is listed as unchecked.',
  ASCENT_RULE_TYPICAL:
    'Ascent-rule findings use the typical listed altitude of each sleeping point. Listed altitudes vary by tens to hundreds of metres between sources, so a gain close to a limit can fall either side of it.',
  OXYGEN_USE_CONVENTION:
    'Oxygen use is counted at the sleep flow for each sleep block, and at the climb flow for each move with a sourced duration, whenever both ends are at or above the chosen starting waypoint in route order. Waking time in camp is counted as no use. Real use can be higher.',
  OXYGEN_UNKNOWN_LEGS:
    'Where a move on oxygen has no sourced duration its use cannot be computed. From that point on only an upper bound on the litres remaining is given; the lower and expected figures are "no sourced value".',
  NO_SOURCED_VALUE:
    'null means the route data holds no sourced value. It is never treated as zero: a total that depends on a missing figure is itself null and lists what is missing.',
  ASSUMED_VERTICAL_RATE:
    'Missing leg durations were filled from a vertical rate entered by the user (metres per hour). This ignores horizontal distance and terrain and is an assumption of the user, not a sourced figure. Filled legs are marked.',
  PACE_SCALING:
    'Pace scaling is on: leg durations were multiplied by factors entered by the user. No sourced relationship between pace and altitude or acclimatisation is used; the factors are an assumption of the user.',
  TURNAROUND_CONVENTION:
    'The turnaround time is the user\'s own. It is read as the first occurrence of that local clock time after the push starts. No sourced turnaround exists for most peaks.',
  NO_TIME_AT_SUMMIT:
    'Return times add the descent directly to the summit arrival: no time at the summit, no queues and no rests are included, so they are early-side estimates.',
  DESCENT_FROM_ROUND_TRIP:
    'Where leg-by-leg descent hours are not sourced, the route\'s round-trip range minus the ascent range is shown as an implied descent range. The route data does not state which camp its round-trip figure starts from; the subtraction assumes the highest camp and is wide by construction.',
  DAYLIGHT:
    'Sunrise and sunset are for the peak position with a flat, sea-level horizon. In the mountains the sun reaches or leaves a given spot earlier or later than this.',
  CAMP_POSITIONS:
    'Camp positions and altitudes are approximate. Listed altitudes are shown as ranges.',
  NO_HEIGHT_GIVEN:
    'No height is given for a camp in this plan, and none is assumed. A night there cannot be judged, nor can the gain to the night after it. Modelled acclimatisation, and hours above 5,500 m and 8,000 m counted from the start, are not given from the first move to or night at such a camp onwards.',
  WEATHER_OVER_PUSH:
    'Summit weather is free-air model output at the summit altitude between the push start and the stated end of the interval. Wind chill uses the sea-level index, which overstates heat loss at altitude. Overlap with a candidate window is a statement about two time intervals, nothing more.',
  NO_OFFSET_STATED:
    'Neither the plan nor the route states a UTC offset; clock times were computed as UTC+00:00. That is an assumption. Sunrise, sunset and the comparisons with them are withheld, because without an offset the local day they belong to is not known. Enter a UTC offset in the plan to get them.',
  TEMPLATE:
    'Template itinerary: built mechanically from the route\'s own camps, one camp higher per rotation, with a return to the lowest waypoint and one rest night between rotations. That pattern is a tool convention for filling in the form, not a schedule drawn from any source and not a recommendation.',
  COMPARE_NO_WINNER:
    'The comparison lists both ranges side by side. It ranks nothing and names no better plan; where ranges overlap, the listed figures do not separate the two plans. Counts and single listed figures are shown as they are; nothing is said about overlap for them.',
});

export const TIERS = Object.freeze({
  dayModel: { tier: 3, basis: 'tool convention for laying out a day; not sourced', flags: ['DAY_MODEL', 'SCHEMATIC_MOVE_HOURS'] },
  expectedValue: { tier: 3, basis: 'midpoint of a sourced range; convention', flags: ['EXPECTED_MIDPOINT'] },
  scenarioEnvelope: { tier: 3, basis: 'three runs over listed minimum, typical and maximum figures', flags: ['SCENARIO_ENVELOPE'] },
  priorAcclimatisation: { tier: 3, basis: 'coarse mapping of a three-way choice onto the acclimatisation model', flags: ['PRIOR_ACCLIMATISATION', 'APPROACH_NOT_MODELLED'] },
  legHours: { tier: 2, basis: 'hoursUp / hoursDown ranges from the route data (web-search extracts unless the route carries a verification record)', flags: ['NO_SOURCED_VALUE'] },
  assumedVerticalRate: { tier: 3, basis: 'user-entered vertical rate; optional, off by default', flags: ['ASSUMED_VERTICAL_RATE'] },
  paceScaling: { tier: 3, basis: 'user-entered multipliers; optional, off by default', flags: ['PACE_SCALING'] },
  oxygenUse: { tier: 3, basis: 'ideal litres / flow arithmetic (core/plan.js) on a use convention chosen for this tool', flags: ['OXYGEN_USE_CONVENTION', 'OXYGEN_UNKNOWN_LEGS'] },
  impliedDescent: { tier: 3, basis: 'interval subtraction of two sourced ranges whose start points may differ', flags: ['DESCENT_FROM_ROUND_TRIP'] },
  daylight: { tier: 1, basis: 'low-precision solar position (app/solar.js), flat horizon', flags: ['DAYLIGHT'] },
  summitWeather: { tier: 2, basis: 'free-air model output interpolated to summit altitude (core/weather.js)', flags: ['WEATHER_OVER_PUSH'] },
});

export const LIMITS = Object.freeze([
  FLAGS.UNVALIDATED_ABOVE_5500, FLAGS.POPULATION_LEVEL, FLAGS.NOT_A_VERDICT,
  'Weather, snow conditions, route state, crowding, illness, equipment failure and individual variation are not simulated. A plan that runs cleanly here has only been shown to be arithmetically consistent with the listed figures.',
  'Durations come from a handful of sourced ranges per route; many legs have none. Totals that would need a missing figure are left empty.',
]);

// ---------------------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------------------

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isStr = (v) => typeof v === 'string' && v.length > 0;
const HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseDate(s) {
  const m = typeof s === 'string' ? DATE_RE.exec(s) : null;
  if (!m) return null;
  const [y, mo, d] = m.slice(1).map(Number);
  const ms = Date.UTC(y, mo - 1, d);
  const c = new Date(ms);
  // plan.js accepts epoch milliseconds for 2000..2200 only.
  if (c.getUTCFullYear() !== y || c.getUTCMonth() !== mo - 1 || c.getUTCDate() !== d || y < 2000 || y > 2198) return null;
  return ms;
}
const hhmmToMin = (s) => { const m = HHMM_RE.exec(s); return Number(m[1]) * 60 + Number(m[2]); };
const minToHhmm = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const range = (min, expected, max) => ({ min, expected, max });
const span3 = (a, b, c) => range(Math.min(a, b, c), b, Math.max(a, b, c));
const altRange = (w) => (!hasHeight(w) ? null : { min: w.altM.min, typical: w.altM.typical, max: w.altM.max });
const SCENARIOS = Object.freeze(['min', 'expected', 'max']);
const ALT_KEY = Object.freeze({ min: 'min', expected: 'typical', max: 'max' });

const OXYGEN_RANGE_BASIS = 'min: longest durations, less the 10 % reserve/non-ideal allowance of core/plan.js; expected: midpoint durations, ideal litres / flow arithmetic; max: shortest durations, ideal arithmetic. Ideal figures are upper bounds: real cylinders deliver less.';

const PHYS_FLAG_KEY = new Map(Object.entries(PHYS_FLAGS).map(([k, t]) => [t, k]));

// Collects every flag that applied, once, so results stay small and the UI can list them in one place.
function flagRegistry() {
  const seen = new Map();
  const add = (id, source, text) => { if (!seen.has(id)) seen.set(id, { id, source, text }); return id; };
  return {
    sim: (key) => add(key, 'simulate', FLAGS[key]),
    add,
    // Replaces a physiology result's flag texts with their keys.
    strip(res) {
      if (!isObj(res)) return res;
      const { flags, ...rest } = res;
      const flagIds = (flags || []).map((t) => add(PHYS_FLAG_KEY.get(t) ?? `physiology:${t.slice(0, 24)}`, 'physiology', t));
      return { ...rest, flagIds };
    },
    list: () => [...seen.values()],
  };
}

function resolveRoute(plan, route) {
  if (isObj(route)) return route;
  return isObj(plan?.route) ? plan.route : null;
}
function resolvePeak(plan, peak) {
  if (isObj(peak)) return peak;
  return isObj(plan?.peak) ? plan.peak : null;
}

function checkFactor(v, path, problems) {
  if (v === undefined || v === null) return;
  if (!isObj(v) || !isNum(v.min) || !isNum(v.max) || v.min <= 0 || v.max < v.min) problems.push({ path, message: 'expected {min, max} with 0 < min <= max' });
}

// ---------------------------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------------------------

/**
 * Lists every problem that stops a plan from being simulated, as { path, message }. Empty = usable.
 * route: the route object; if omitted, plan.route must be the route object itself.
 *
 * Plan shape (JSON-safe):
 *   route              route object, or its id when the route object is passed separately
 *   peak               peak object or id (optional; position falls back to the summit waypoint)
 *   startDate          "YYYY-MM-DD", the local date of itinerary[0]
 *   utcOffsetMinutes   integer; optional, falls back to the route's own, then to 0 (flagged)
 *   itinerary[]        one entry per night: { sleepWaypointId, highWaypointId?, note? }
 *   summitPush         null or { fromWaypointId, startTimeLocal "HH:MM", turnaroundTimeLocal "HH:MM"|null, dayIndex }
 *                      dayIndex is the itinerary day on which the push starts. The summit day is that
 *                      day when its highWaypointId is the summit, otherwise the next day (an evening start).
 *   team[]             { id, label?, residenceAltM, priorAcclimatisation: none|partial|recent,
 *                        oxygen: null | { bottles:[{litres}], flowLpmClimb, flowLpmSleep, startAtWaypointId } }
 *   weatherSeries      optional parsed core/weather.js series
 *   thresholdKmh       optional wind threshold of the user's own; thresholdIsSample true when it is the sample's instead
 *   options            optional { assumedVerticalRateMPerHour: { up:{min,max}, down:{min,max} },
 *                                 paceScaling: { ascentFactor:{min,max}, descentFactor:{min,max} } }
 */
export function validatePlan(plan, route) {
  const problems = [];
  const bad = (path, message) => problems.push({ path, message });
  if (!isObj(plan)) return [{ path: 'plan', message: 'expected an object' }];
  const r = resolveRoute(plan, route);
  if (!r) return [{ path: 'route', message: 'no route object: pass the route, or put the route object in plan.route' }];
  const routeErrors = validateRoute(r);
  if (routeErrors.length) return routeErrors.map((e) => ({ path: 'route', message: e }));
  if (typeof plan.route === 'string' && plan.route !== r.id) bad('route', `plan is for route "${plan.route}" but route "${r.id}" was supplied`);
  const peakId = typeof plan.peak === 'string' ? plan.peak : isObj(plan.peak) ? plan.peak.id : null;
  if (peakId !== null && peakId !== undefined && peakId !== r.peakId) bad('peak', `peak "${peakId}" does not match the route's peak "${r.peakId}"`);
  if (plan.peak !== undefined && plan.peak !== null && typeof plan.peak !== 'string' && !isObj(plan.peak)) bad('peak', 'expected a peak object, a peak id or nothing');

  const idx = new Map(r.waypoints.map((w, i) => [w.id, i]));
  const summitIdx = r.waypoints.length - 1;

  if (parseDate(plan.startDate) === null) bad('startDate', 'expected a real calendar date as "YYYY-MM-DD" (years 2000 to 2198)');
  const off = plan.utcOffsetMinutes;
  if (off !== undefined && off !== null && !(Number.isInteger(off) && off >= UTC_OFFSET_MINUTES_RANGE.min && off <= UTC_OFFSET_MINUTES_RANGE.max)) {
    bad('utcOffsetMinutes', `expected an integer between ${UTC_OFFSET_MINUTES_RANGE.min} and ${UTC_OFFSET_MINUTES_RANGE.max}, or nothing`);
  }

  const it = plan.itinerary;
  let itineraryOk = Array.isArray(it) && it.length > 0;
  if (!itineraryOk) bad('itinerary', 'expected a list with one entry per night (at least one)');
  else if (it.length > CONVENTIONS.MAX_NIGHTS) { bad('itinerary', `at most ${CONVENTIONS.MAX_NIGHTS} nights`); itineraryOk = false; }
  else {
    it.forEach((e, i) => {
      const p = `itinerary[${i}]`;
      if (!isObj(e)) { bad(p, 'expected an object'); itineraryOk = false; return; }
      if (!idx.has(e.sleepWaypointId)) { bad(`${p}.sleepWaypointId`, `unknown waypoint "${e.sleepWaypointId}" on route ${r.id}`); itineraryOk = false; return; }
      if (idx.get(e.sleepWaypointId) === summitIdx) bad(`${p}.sleepWaypointId`, 'the summit is not accepted as a sleeping point');
      if (e.highWaypointId !== undefined && e.highWaypointId !== null) {
        if (!idx.has(e.highWaypointId)) { bad(`${p}.highWaypointId`, `unknown waypoint "${e.highWaypointId}" on route ${r.id}`); itineraryOk = false; }
        else if (idx.get(e.highWaypointId) < idx.get(e.sleepWaypointId)) bad(`${p}.highWaypointId`, 'the high point comes before the sleeping point in route order; leave it empty to use the sleeping point');
      }
      if (e.note !== undefined && e.note !== null && typeof e.note !== 'string') bad(`${p}.note`, 'expected text');
    });
  }

  const sp = plan.summitPush;
  if (sp !== undefined && sp !== null) {
    if (!isObj(sp)) bad('summitPush', 'expected an object or null');
    else {
      const fromOk = idx.has(sp.fromWaypointId) && idx.get(sp.fromWaypointId) !== summitIdx;
      if (!fromOk) bad('summitPush.fromWaypointId', `expected a waypoint below the summit on route ${r.id}`);
      if (typeof sp.startTimeLocal !== 'string' || !HHMM_RE.test(sp.startTimeLocal)) bad('summitPush.startTimeLocal', 'expected local time as "HH:MM"');
      if (sp.turnaroundTimeLocal !== null && sp.turnaroundTimeLocal !== undefined && !(typeof sp.turnaroundTimeLocal === 'string' && HHMM_RE.test(sp.turnaroundTimeLocal))) {
        bad('summitPush.turnaroundTimeLocal', 'expected local time as "HH:MM", or null when no turnaround is set');
      }
      const dayOk = Number.isInteger(sp.dayIndex) && itineraryOk && sp.dayIndex >= 0 && sp.dayIndex < it.length;
      if (!dayOk) bad('summitPush.dayIndex', 'expected the index of an itinerary day');
      if (dayOk && fromOk) {
        const s = summitDayIndex(it, sp.dayIndex, idx, summitIdx);
        if (s === null) bad('summitPush.dayIndex', `neither itinerary[${sp.dayIndex}] nor the day after has the summit as its high point`);
        else {
          const prev = it[Math.max(0, s - 1)].sleepWaypointId;
          if (prev !== sp.fromWaypointId) bad('summitPush.fromWaypointId', `the push starts from "${sp.fromWaypointId}" but the itinerary has the team sleeping at "${prev}" before the summit day (itinerary[${Math.max(0, s - 1)}])`);
        }
      }
    }
  }

  const team = plan.team;
  if (!Array.isArray(team) || team.length === 0) bad('team', 'expected a list with at least one member');
  else {
    const ids = new Set();
    team.forEach((m, i) => {
      const p = `team[${i}]`;
      if (!isObj(m)) { bad(p, 'expected an object'); return; }
      if (!isStr(m.id)) bad(`${p}.id`, 'expected a non-empty id');
      else if (ids.has(m.id)) bad(`${p}.id`, `duplicate id "${m.id}"`);
      else ids.add(m.id);
      if (m.label !== undefined && m.label !== null && typeof m.label !== 'string') bad(`${p}.label`, 'expected text');
      if (!isNum(m.residenceAltM) || m.residenceAltM < 0 || m.residenceAltM > 6000) bad(`${p}.residenceAltM`, 'expected metres between 0 and 6000');
      if (!PRIOR_ACCLIMATISATION.includes(m.priorAcclimatisation)) bad(`${p}.priorAcclimatisation`, `expected one of ${PRIOR_ACCLIMATISATION.join(', ')}`);
      const o = m.oxygen;
      if (o === undefined || o === null) return;
      if (!isObj(o)) { bad(`${p}.oxygen`, 'expected an object or null'); return; }
      if (!Array.isArray(o.bottles) || o.bottles.length === 0) bad(`${p}.oxygen.bottles`, 'expected a list of at least one { litres }');
      else o.bottles.forEach((b, j) => { if (!isObj(b) || !isNum(b.litres) || b.litres <= 0) bad(`${p}.oxygen.bottles[${j}].litres`, 'expected litres of gas, above 0'); });
      for (const k of ['flowLpmClimb', 'flowLpmSleep']) if (!isNum(o[k]) || o[k] < 0) bad(`${p}.oxygen.${k}`, 'expected litres per minute, 0 or more');
      if (!idx.has(o.startAtWaypointId)) bad(`${p}.oxygen.startAtWaypointId`, `expected a waypoint on route ${r.id}`);
    });
  }

  const ws = plan.weatherSeries;
  if (ws !== undefined && ws !== null && !(isObj(ws) && Array.isArray(ws.times) && isObj(ws.models))) bad('weatherSeries', 'expected a parsed series with times[] and models{}');
  if (plan.thresholdKmh !== undefined && plan.thresholdKmh !== null && !(isNum(plan.thresholdKmh) && plan.thresholdKmh >= 0)) bad('thresholdKmh', 'expected km/h, 0 or more');

  const opt = plan.options;
  if (opt !== undefined && opt !== null) {
    if (!isObj(opt)) bad('options', 'expected an object');
    else {
      const rate = opt.assumedVerticalRateMPerHour;
      if (rate !== undefined && rate !== null) {
        if (!isObj(rate)) bad('options.assumedVerticalRateMPerHour', 'expected { up:{min,max}, down:{min,max} }');
        else for (const k of ['up', 'down']) {
          if (rate[k] === undefined || rate[k] === null) bad(`options.assumedVerticalRateMPerHour.${k}`, 'expected {min, max} metres per hour');
          else checkFactor(rate[k], `options.assumedVerticalRateMPerHour.${k}`, problems);
        }
      }
      const ps = opt.paceScaling;
      if (ps !== undefined && ps !== null) {
        if (!isObj(ps) || (ps.ascentFactor == null && ps.descentFactor == null)) bad('options.paceScaling', 'expected { ascentFactor:{min,max} and/or descentFactor:{min,max} }');
        else { checkFactor(ps.ascentFactor, 'options.paceScaling.ascentFactor', problems); checkFactor(ps.descentFactor, 'options.paceScaling.descentFactor', problems); }
      }
    }
  }
  return problems;
}

// The summit day for a push starting on day d: d itself when that day tops out, else d + 1.
function summitDayIndex(itinerary, d, idx, summitIdx) {
  const tops = (i) => i < itinerary.length && idx.get(itinerary[i].highWaypointId) === summitIdx;
  return tops(d) ? d : tops(d + 1) ? d + 1 : null;
}

// ---------------------------------------------------------------------------------------------
// Legs and timelines
// ---------------------------------------------------------------------------------------------

function legBetween(route, fromIdx, toIdx, opts) {
  const a = route.waypoints[fromIdx];
  const b = route.waypoints[toIdx];
  const direction = toIdx > fromIdx ? 'up' : 'down';
  const section = sectionForWaypointPair(route, a.id, b.id)?.section ?? null;
  const raw = section ? (direction === 'up' ? section.hoursUp : section.hoursDown) : null;
  let hours = null;
  let source = null;
  if (raw) { hours = { min: raw.min, max: raw.max }; source = 'route'; }
  else if (opts.rate && hasHeight(a) && hasHeight(b)) {
    const dz = Math.abs(b.altM.typical - a.altM.typical);
    hours = { min: dz / opts.rate[direction].max, max: dz / opts.rate[direction].min };
    source = 'assumed-vertical-rate';
  }
  const f = hours && opts.pace ? opts.pace[direction === 'up' ? 'ascentFactor' : 'descentFactor'] : null;
  if (f) hours = { min: hours.min * f.min, max: hours.max * f.max };
  return {
    fromIdx, toIdx, direction,
    fromWaypointId: a.id, toWaypointId: b.id, sectionId: section?.id ?? null,
    hours: hours ? range(hours.min, (hours.min + hours.max) / 2, hours.max) : null,
    hoursSource: source, paceScaled: Boolean(f),
    noSourcedValue: source !== 'route',
    // One listed figure: the source gives no spread, which is not the same as a spread of zero.
    singleFigure: Boolean(hours) && hours.min === hours.max,
  };
}

function legsAlong(route, fromIdx, toIdx, opts) {
  const out = [];
  const stepBy = toIdx >= fromIdx ? 1 : -1;
  for (let k = fromIdx; k !== toIdx; k += stepBy) out.push(legBetween(route, k, k + stepBy, opts));
  return out;
}

// Sums leg hour ranges. Any missing leg makes the total null: a gap is not a zero.
function sumHours(legs) {
  if (legs.some((l) => !l.hours)) return null;
  return legs.reduce((s, l) => range(s.min + l.hours.min, s.expected + l.hours.expected, s.max + l.hours.max), range(0, 0, 0));
}

function buildDays(n, route) {
  const idx = new Map(route.waypoints.map((w, i) => [w.id, i]));
  return n.itinerary.map((e, i) => {
    const sleepIdx = idx.get(e.sleepWaypointId);
    const prevIdx = i === 0 ? sleepIdx : idx.get(n.itinerary[i - 1].sleepWaypointId);
    const highGiven = e.highWaypointId !== undefined && e.highWaypointId !== null;
    const topIdx = Math.max(prevIdx, sleepIdx, highGiven ? idx.get(e.highWaypointId) : sleepIdx);
    return {
      index: i, prevIdx, sleepIdx, topIdx, highGiven,
      legs: [...legsAlong(route, prevIdx, topIdx, n.legOpts), ...legsAlong(route, topIdx, sleepIdx, n.legOpts)],
    };
  });
}

// One chronological list of segments for a scenario. kind: 'move' | 'camp' | 'sleep'.
function buildTimeline(n, route, days, scenario) {
  const alt = (i) => route.waypoints[i].altM?.[ALT_KEY[scenario]] ?? null;
  const dayStart = (i) => n.startMs + i * DAY_MS;
  const moveStart = days.map((d) => (n.push && d.index === n.push.summitDay ? n.push.startMs : dayStart(d.index)));
  const segs = [];
  const overruns = [];
  // Every leg without a duration, even where its placeholder share is zero and it leaves no segment.
  const unknownMoves = [];
  let cursor = dayStart(0);
  const push = (seg) => { if (seg.t1 > seg.t0) segs.push(seg); cursor = Math.max(cursor, seg.t1); };
  days.forEach((d, i) => {
    const sleepStart = dayStart(i) + CONVENTIONS.SLEEP_START_LOCAL_HOUR * HOUR_MS;
    if (d.legs.length) {
      const start = Math.max(cursor, moveStart[i]);
      if (cursor < start) push({ t0: cursor, t1: start, kind: 'camp', a0: alt(d.prevIdx), a1: alt(d.prevIdx), wpIdx: d.prevIdx });
      const known = d.legs.reduce((s, l) => s + (l.hours ? l.hours[scenario] : 0), 0);
      const unknown = d.legs.filter((l) => !l.hours).length;
      const share = unknown ? Math.max(0, (sleepStart - start) / HOUR_MS - known) / (unknown + 1) : 0;
      for (const l of d.legs) {
        const h = l.hours ? l.hours[scenario] : share;
        if (!l.hours) unknownMoves.push({ t0: cursor, lowIdx: Math.min(l.fromIdx, l.toIdx) });
        push({
          t0: cursor, t1: cursor + h * HOUR_MS, kind: 'move', a0: alt(l.fromIdx), a1: alt(l.toIdx),
          lowIdx: Math.min(l.fromIdx, l.toIdx), hoursKnown: Boolean(l.hours), dayIndex: i,
        });
      }
    }
    // An evening push start on the next day ends this day's camp and sleep blocks early.
    const nextStart = i + 1 < days.length ? moveStart[i + 1] : Infinity;
    const campEnd = Math.min(sleepStart, nextStart);
    if (cursor < campEnd) push({ t0: cursor, t1: campEnd, kind: 'camp', a0: alt(d.sleepIdx), a1: alt(d.sleepIdx), wpIdx: d.sleepIdx });
    const sleepEnd = Math.min(dayStart(i + 1), nextStart);
    if (cursor < sleepEnd) push({ t0: cursor, t1: sleepEnd, kind: 'sleep', a0: alt(d.sleepIdx), a1: alt(d.sleepIdx), wpIdx: d.sleepIdx });
    if (cursor > dayStart(i + 1)) overruns.push(i);
  });
  return { segs, overruns, unknownMoves };
}

const SPLIT_ALTS = [PHYS.EXPOSURE_ONSET_M, PHYS.HB_ONSET_M, PHYS.DETERIORATION_M, PHYS.VENT_CEILING_M, PHYS.DEATH_ZONE_M];

// Advances a physiology state across part of a segment. A move is cut where it crosses the altitudes
// the physiology counters switch at, so hours above 5,500 m and 8,000 m are exact for a linear climb.
// null in, or a segment with no height at an end: the state is not known from there on.
function advance(state, seg, tA, tB) {
  if (tB <= tA) return state;
  if (state === null || seg.a0 === null || seg.a1 === null) return null;
  if (seg.kind !== 'move' || seg.a0 === seg.a1) return step(state, { altM: seg.a0, hours: (tB - tA) / HOUR_MS, sleeping: seg.kind === 'sleep' });
  const at = (t) => seg.a0 + (seg.a1 - seg.a0) * (t - seg.t0) / (seg.t1 - seg.t0);
  const zA = at(tA);
  const zB = at(tB);
  const cuts = [zA, ...SPLIT_ALTS.filter((z) => z > Math.min(zA, zB) && z < Math.max(zA, zB)).sort((p, q) => (zB > zA ? p - q : q - p)), zB];
  let s = state;
  for (let k = 0; k + 1 < cuts.length; k++) {
    const hours = ((tB - tA) / HOUR_MS) * Math.abs(cuts[k + 1] - cuts[k]) / Math.abs(zB - zA);
    s = step(s, { altM: (cuts[k] + cuts[k + 1]) / 2, hours });
  }
  return s;
}

// State at each boundary time (ascending), starting from `initial` at the first segment.
function statesAt(segs, initial, boundaries) {
  const out = [];
  let state = initial;
  let b = 0;
  for (const seg of segs) {
    let t = seg.t0;
    while (b < boundaries.length && boundaries[b] <= seg.t1) {
      const cut = Math.max(t, boundaries[b]);
      state = advance(state, seg, t, cut);
      t = cut;
      out.push(state);
      b++;
    }
    state = advance(state, seg, t, seg.t1);
  }
  while (b++ < boundaries.length) out.push(state);
  return out;
}

// Hours above z counted inside one stretch of time, for a day whose own heights are all given although an earlier
// one has none. The counters of the model itself, started afresh.
function hoursWithin(segs, tA, tB, field) {
  let s = createAcclimatisationState({});
  for (const seg of segs) if (seg.t1 > tA && seg.t0 < tB) s = advance(s, seg, Math.max(tA, seg.t0), Math.min(tB, seg.t1));
  return s === null ? null : s[field];
}

function initialState(member, firstNightAltM) {
  const days = CONVENTIONS.PRIOR_ACCLIMATISATION_DAYS[member.priorAcclimatisation];
  const s = createAcclimatisationState({ residenceAltM: member.residenceAltM });
  if (days > 0 && firstNightAltM === null) return null;
  return days > 0 ? step(s, { altM: firstNightAltM, hours: days * 24 }) : s;
}

// Regulator events for core/plan.js oxygenRemaining, plus the first time use became unknowable.
// Unknown use is decided from the legs themselves, not from the segments that survive layout.
function oxygenLog({ segs, unknownMoves }, oxygen, startIdx) {
  const events = [];
  let flow = 0;
  for (const seg of segs) {
    let f = 0;
    if (seg.kind === 'sleep' && seg.wpIdx >= startIdx) f = oxygen.flowLpmSleep;
    else if (seg.kind === 'move' && seg.lowIdx >= startIdx && seg.hoursKnown) f = oxygen.flowLpmClimb;
    if (f !== flow) { events.push({ time: seg.t0, flowLpm: f }); flow = f; }
  }
  const onOxygen = oxygen.flowLpmClimb > 0 ? unknownMoves.filter((u) => u.lowIdx >= startIdx) : [];
  return { events, unknownFromMs: onOxygen.length ? Math.min(...onOxygen.map((u) => u.t0)) : null };
}

// ---------------------------------------------------------------------------------------------
// Normalisation
// ---------------------------------------------------------------------------------------------

function normalise(plan, route, ctxOptions) {
  const idx = new Map(route.waypoints.map((w, i) => [w.id, i]));
  const summitIdx = route.waypoints.length - 1;
  const routeOff = routeUtcOffsetMinutes(route);
  const planOff = Number.isInteger(plan.utcOffsetMinutes) ? plan.utcOffsetMinutes : null;
  const utcOffsetMinutes = planOff ?? routeOff ?? 0;
  const utcOffsetSource = planOff !== null ? 'plan' : routeOff !== null ? 'route' : 'assumed-utc';
  const startMs = parseDate(plan.startDate) - utcOffsetMinutes * MIN_MS;
  const options = { ...(plan.options || {}), ...(ctxOptions || {}) };
  const one = Object.freeze({ min: 1, max: 1 });
  const ps = options.paceScaling || null;
  const n = {
    idx, summitIdx, utcOffsetMinutes, utcOffsetSource, startMs,
    itinerary: plan.itinerary.map((e) => ({ sleepWaypointId: e.sleepWaypointId, highWaypointId: e.highWaypointId ?? null, note: e.note ?? null })),
    team: plan.team.map((m) => ({
      id: m.id, label: m.label ?? null, residenceAltM: m.residenceAltM, priorAcclimatisation: m.priorAcclimatisation,
      oxygen: m.oxygen ? {
        bottles: m.oxygen.bottles.map((b) => ({ litres: b.litres })), flowLpmClimb: m.oxygen.flowLpmClimb,
        flowLpmSleep: m.oxygen.flowLpmSleep, startAtWaypointId: m.oxygen.startAtWaypointId,
      } : null,
    })),
    legOpts: {
      rate: options.assumedVerticalRateMPerHour || null,
      pace: ps ? { ascentFactor: ps.ascentFactor || one, descentFactor: ps.descentFactor || one } : null,
    },
    push: null,
  };
  const sp = plan.summitPush;
  if (sp) {
    const s = summitDayIndex(plan.itinerary, sp.dayIndex, idx, summitIdx);
    const pushStartMs = startMs + sp.dayIndex * DAY_MS + hhmmToMin(sp.startTimeLocal) * MIN_MS;
    let turnaroundMs = null;
    if (sp.turnaroundTimeLocal) {
      turnaroundMs = startMs + sp.dayIndex * DAY_MS + hhmmToMin(sp.turnaroundTimeLocal) * MIN_MS;
      while (turnaroundMs <= pushStartMs) turnaroundMs += DAY_MS;
    }
    n.push = {
      fromWaypointId: sp.fromWaypointId, fromIdx: idx.get(sp.fromWaypointId), startTimeLocal: sp.startTimeLocal,
      turnaroundTimeLocal: sp.turnaroundTimeLocal ?? null, dayIndex: sp.dayIndex, summitDay: s, startMs: pushStartMs, turnaroundMs,
    };
  }
  return n;
}

// ---------------------------------------------------------------------------------------------
// Summit day
// ---------------------------------------------------------------------------------------------

/** "wind for 2 of 13 hours; the rest is not known": hours is { knownHours, totalHours }. */
export function hoursKnownText(what, { knownHours, totalHours }) {
  const all = Math.max(1, Math.round(totalHours)), some = Math.min(Math.round(knownHours), all - 1);
  return some < 1 ? `${what} for less than an hour of ${all} hours; the rest is not known` : `${what} for ${some} of ${all} hours; the rest is not known`;
}

// Lead times count from the time of the fetch where the series records one, as on the Weather and Live tabs.
function fetchedLead(series) {
  const ms = Date.parse(series?.meta?.fetchedAt ?? '');
  return isNum(ms) ? { referenceTimeMs: ms, referenceLabel: 'the time the forecast was fetched' } : {};
}

/**
 * How a turnaround time is read against a push start, both as minutes of the day: the first time the clock shows it
 * after the start. ask: the reading is so long after the start that it may not be what was meant (tool convention:
 * any roll into the next day for a push that starts on the summit day, more than 20 hours for one that starts the evening before).
 */
export function turnaroundReading(startMin, turnMin, eveningStart = false) {
  const nextDay = turnMin <= startMin, hoursAfterStart = (turnMin - startMin + (nextDay ? 1440 : 0)) / 60;
  return { nextDay, hoursAfterStart, ask: nextDay && (!eveningStart || hoursAfterStart > 20) };
}

function summitWeather(series, thresholdKmh, thresholdIsSample, altM, t0, t1, intervalBasis, expectedArrivalMs, n, reg) {
  const at = atAltitude(series, altM);
  const stamp = (ms) => ({ utc: new Date(ms).toISOString(), local: formatLocal(ms, n.utcOffsetMinutes) });
  const names = Object.keys(at.models);
  const inside = at.timesMs.map((t, i) => (isNum(t) && t >= t0 && t <= t1 ? i : -1)).filter((i) => i >= 0);
  const wind = ensembleStats(Object.fromEntries(names.map((k) => [k, at.models[k].windKmh])));
  const temp = ensembleStats(Object.fromEntries(names.map((k) => [k, at.models[k].tempC])));
  const band = (stats, ids) => {
    const lo = ids.map((i) => stats.min[i]).filter(isNum);
    const hi = ids.map((i) => stats.max[i]).filter(isNum);
    const med = ids.map((i) => stats.median[i]).filter(isNum);
    return lo.length ? { min: Math.min(...lo), max: Math.max(...hi), medianMin: Math.min(...med), medianMax: Math.max(...med) } : null;
  };
  const chill = (ids) => {
    const v = [];
    for (const i of ids) for (const k of names) {
      const w = at.models[k].windKmh[i];
      const t = at.models[k].tempC[i];
      if (isNum(w) && isNum(t)) v.push(windChillDetail(t, w, { altM }).valueC);
    }
    return v.length ? { min: Math.min(...v), max: Math.max(...v) } : null;
  };
  const windChillC = chill(inside);
  const hasWind = (i) => wind.count[i] > 0, hasTemp = (i) => temp.count[i] > 0;
  const cover = coverageOver(at.timesMs, hasWind, t0, t1), tempCover = coverageOver(at.timesMs, hasTemp, t0, t1);
  const spans = (c) => ({ totalHours: c.totalHours, knownHours: c.knownHours, known: c.known.map((k) => ({ from: stamp(k.fromMs), to: stamp(k.toMs) })) });
  let atExpectedArrival = null, noArrivalFigure = null;
  if (expectedArrivalMs !== null) {
    const i = valueIndexAt(at.timesMs, hasWind, expectedArrivalMs), dataMs = at.timesMs.filter((t, k) => isNum(t) && hasWind(k));
    if (i < 0) {
      noArrivalFigure = !dataMs.length ? 'the forecast has no wind' : expectedArrivalMs > Math.max(...dataMs) ? 'the forecast ends before the expected arrival'
        : expectedArrivalMs < Math.min(...dataMs) ? 'the forecast starts after the expected arrival' : 'the forecast has no data around the expected arrival';
    } else atExpectedArrival = { seriesTime: stamp(at.timesMs[i]), windKmh: band(wind, [i]), tempC: band(temp, [i]), windChillC: chill([i]), missingModels: names.filter((k) => !isNum(at.models[k].windKmh[i])), modelTotal: names.length };
  }
  let windows = null;
  if (isNum(thresholdKmh)) {
    const found = findWindows(at, { maxWindKmh: thresholdKmh, thresholdSource: thresholdIsSample ? 'sample value' : 'user input', ...fetchedLead(series) });
    windows = {
      label: found.label, thresholdKmh, thresholdSource: found.thresholdSource, dropouts: found.dropouts.map((d) => ({ ...d, from: stamp(d.fromMs), to: stamp(d.toMs), lastValueAt: d.lastValueMs === null ? null : stamp(d.lastValueMs) })), absentModels: found.absentModels, criterion: found.criterion, caveats: found.caveats,
      windows: found.windows.map((w) => {
        const a = at.timesMs[w.startIndex];
        const b = at.timesMs[w.endIndex];
        return {
          label: w.label, start: stamp(a), end: stamp(b), hours: w.hours,
          touchesSeriesStart: w.touchesSeriesStart, touchesSeriesEnd: w.touchesSeriesEnd,
          windKmh: w.windKmh, modelAgreement: w.modelAgreement,
          overlapsPush: b >= t0 && a <= t1,
          overlapHours: Math.max(0, Math.min(b, t1) - Math.max(a, t0)) / HOUR_MS,
          coversWholeInterval: a <= t0 && b >= t1,
          containsExpectedSummitArrival: expectedArrivalMs === null ? null : a <= expectedArrivalMs && expectedArrivalMs <= b,
        };
      }),
    };
    windows.anyOverlap = windows.windows.some((w) => w.overlapsPush);
  }
  for (const [i, text] of WEATHER_FLAGS.entries()) reg.add(`weather:${i}`, 'weather', text);
  (at.flags || []).forEach((text, i) => reg.add(`weather-series:${i}`, 'weather series', text));
  return {
    altM, interval: { start: stamp(t0), end: stamp(t1), basis: intervalBasis },
    models: names, stepsInInterval: inside.length,
    // By the steps that hold a wind figure, over the whole interval and not at its ends only.
    coverage: cover.coverage, windHours: spans(cover), temperatureHours: spans(tempCover), stepsWithWind: inside.filter(hasWind).length,
    // Models without a wind figure in some hour where another has one: the range there rests on the others alone.
    modelsWithGaps: names.filter((k) => inside.some((i) => hasWind(i) && !isNum(at.models[k].windKmh[i]))),
    modelsWithTempGaps: names.filter((k) => inside.some((i) => hasTemp(i) && !isNum(at.models[k].tempC[i]))),
    windKmh: band(wind, inside), tempC: band(temp, inside), windChillC,
    frostbiteTimeBand: windChillC ? { atColdest: reg.strip(frostbiteTimeBand(windChillC.min)), atMildest: reg.strip(frostbiteTimeBand(windChillC.max)) } : null,
    atExpectedArrival, noArrivalFigure,
    candidateWindows: windows,
    candidateWindowsNote: windows ? 'Overlap is a fact about two time intervals. It is not a statement about whether to climb.' : 'No wind threshold was entered, so no candidate windows were looked for. No authoritative threshold exists.',
    tier: TIERS.summitWeather.tier, flagIds: [reg.sim('WEATHER_OVER_PUSH')],
  };
}

function buildSummitDay(n, route, days, position, dayLight, memberRuns, weatherSeries, thresholdKmh, thresholdIsSample, reg) {
  const p = n.push;
  const stamp = (ms) => ({ utc: new Date(ms).toISOString(), local: formatLocal(ms, n.utcOffsetMinutes) });
  const stamps = (base, h) => ({ earliest: stamp(base + h.min * HOUR_MS), expected: stamp(base + h.expected * HOUR_MS), latest: stamp(base + h.max * HOUR_MS) });
  const day = days[p.summitDay];
  const up = day.legs.filter((l) => l.direction === 'up');
  const down = day.legs.filter((l) => l.direction === 'down');
  const publicLeg = ({ fromIdx, toIdx, ...rest }) => rest;

  let run = range(0, 0, 0);
  const ascentLegs = up.map((l) => {
    run = run && l.hours ? range(run.min + l.hours.min, run.expected + l.hours.expected, run.max + l.hours.max) : null;
    return { ...publicLeg(l), arrival: run ? stamps(p.startMs, run) : null };
  });
  const ascentTotal = sumHours(up);
  const descentTotal = sumHours(down);
  const roundTotal = ascentTotal && descentTotal
    ? range(ascentTotal.min + descentTotal.min, ascentTotal.expected + descentTotal.expected, ascentTotal.max + descentTotal.max) : null;
  const missing = (legs) => legs.filter((l) => !l.hours).map((l) => `${l.fromWaypointId} to ${l.toWaypointId}`);
  const single = (legs) => legs.filter((l) => l.singleFigure).map((l) => `${l.fromWaypointId} to ${l.toWaypointId}`);
  // A total made only of single listed figures is one figure with no known spread, not an exact time.
  const point = (legs, total) => Boolean(total) && legs.length > 0 && legs.every((l) => l.singleFigure);
  if (single(up).length || single(down).length) reg.sim('SINGLE_FIGURE');

  let margin = null;
  let afterTurnaround = null;
  if (p.turnaroundMs !== null && ascentTotal) {
    const m = (h) => (p.turnaroundMs - (p.startMs + h * HOUR_MS)) / MIN_MS;
    margin = range(m(ascentTotal.max), m(ascentTotal.expected), m(ascentTotal.min));
    afterTurnaround = { atEarliest: margin.max < 0, atExpected: margin.expected < 0, atLatest: margin.min < 0 };
  }

  // Implied descent from the round-trip figure, only where the push starts at the highest camp.
  const rt = route.summitDay.hoursRoundTrip;
  const highestCampIdx = route.waypoints.reduce((best, w, i) => (w.kind === 'camp' || w.kind === 'basecamp' ? i : best), 0);
  const implied = !descentTotal && rt && ascentTotal && up.every((l) => l.hoursSource === 'route') && p.fromIdx === highestCampIdx
    ? { min: Math.max(0, rt.min - ascentTotal.max), expected: null, max: Math.max(0, rt.max - ascentTotal.min), tier: TIERS.impliedDescent.tier, flagIds: [reg.sim('DESCENT_FROM_ROUND_TRIP')] }
    : null;

  const sun = dayLight(p.summitDay);
  const rel = (sunMs, h) => (sunMs === null || !h ? null : range((sunMs - (p.startMs + h.max * HOUR_MS)) / MIN_MS, (sunMs - (p.startMs + h.expected * HOUR_MS)) / MIN_MS, (sunMs - (p.startMs + h.min * HOUR_MS)) / MIN_MS));
  const backBeforeSunset = rel(sun.sunsetMs, roundTotal);

  const summitAlt = route.waypoints[n.summitIdx].altM;
  let weather = null;
  if (weatherSeries) {
    const end = roundTotal ? [p.startMs + roundTotal.max * HOUR_MS, 'push start to the latest return']
      : ascentTotal ? [p.startMs + ascentTotal.max * HOUR_MS, 'push start to the latest summit arrival (no sourced descent time)']
        : p.turnaroundMs !== null ? [p.turnaroundMs, 'push start to the turnaround time (no sourced ascent time)']
          : [n.startMs + (p.summitDay + 1) * DAY_MS, 'push start to the end of the summit day (no sourced ascent time and no turnaround)'];
    weather = summitWeather(weatherSeries, thresholdKmh, thresholdIsSample, summitAlt.typical, p.startMs, end[0], end[1], ascentTotal ? p.startMs + ascentTotal.expected * HOUR_MS : null, n, reg);
  }

  const members = memberRuns.map(({ member, logs, startIdx }) => {
    const v = (k) => vo2maxFraction(summitAlt[k]);
    const out = {
      memberId: member.id,
      vo2maxFractionAtSummit: { ...range(v('max').low, v('typical').mid, v('min').high), basis: 'without supplemental oxygen', tier: v('typical').tier },
      oxygen: null, effectiveAltitudeAtSummitM: null,
    };
    reg.strip(v('typical'));
    if (!member.oxygen) return out;
    const onO2 = (l) => Math.min(l.fromIdx, l.toIdx) >= startIdx;
    const upO2 = up.filter(onO2);
    const downO2 = down.filter(onO2);
    const upH = sumHours(upO2);
    const downH = sumHours(downO2);
    const mm = (h) => (h ? { min: h.min, max: h.max } : null);
    const at = Object.fromEntries(SCENARIOS.map((s) => [s, oxygenRemaining(member, logs[s].events, p.startMs, { climbHours: mm(upH), descentHours: mm(downH) })]));
    // Longest earlier moves leave the least gas, so the low end comes from the 'max' run. Only the low
    // end deducts the allowance; expected and max are ideal arithmetic, which is an upper bound in kind.
    const known = SCENARIOS.every((s) => logs[s].unknownFromMs === null || logs[s].unknownFromMs >= p.startMs);
    const supply = range(known ? at.max.litresRemainingRange.low : null, known ? at.expected.litresRemaining : null, at.min.litresRemaining);
    const flow = member.oxygen.flowLpmClimb;
    const litres = (h) => (h ? range(h.min * flow * 60, h.expected * flow * 60, h.max * flow * 60) : null);
    const reqUp = litres(upH);
    const reqDown = litres(downH);
    const req = reqUp && reqDown ? range(reqUp.min + reqDown.min, reqUp.expected + reqDown.expected, reqUp.max + reqDown.max) : null;
    const marginOf = (r) => (r ? range(supply.min === null ? null : supply.min - r.max, supply.expected === null ? null : supply.expected - r.expected, supply.max - r.min) : null);
    const hoursAt = flow > 0 ? range(supply.min === null ? null : supply.min / flow / 60, supply.expected === null ? null : supply.expected / flow / 60, supply.max / flow / 60) : null;
    out.oxygen = {
      litresAtPushStart: supply,
      litresAtPushStartBasis: OXYGEN_RANGE_BASIS,
      supplyComplete: known,
      hoursOfSupplyAtClimbFlow: hoursAt,
      flowLpmClimb: flow,
      hoursOnOxygen: { ascent: upH, descent: downH },
      litresRequired: { ascent: reqUp, descent: reqDown, roundTrip: req },
      litresMargin: { ascentOnly: marginOf(reqUp), roundTrip: marginOf(req) },
      // Booleans straight from the comparison: required against available, at each end.
      requiredExceedsSupply: {
        ascentOnly: reqUp ? { leastRequiredVsMostSupply: reqUp.min > supply.max, mostRequiredVsLeastSupply: supply.min === null ? null : reqUp.max > supply.min } : null,
        roundTrip: req ? { leastRequiredVsMostSupply: req.min > supply.max, mostRequiredVsLeastSupply: supply.min === null ? null : req.max > supply.min } : null,
      },
      missingLegs: { ascent: missing(upO2), descent: missing(downO2) },
      note: req ? null : 'A round-trip requirement needs a duration for every leg on oxygen; legs without a sourced value are listed and nothing is assumed for them.',
      tier: TIERS.oxygenUse.tier,
      flagIds: [reg.sim('OXYGEN_USE_CONVENTION'), ...(known && req ? [] : [reg.sim('OXYGEN_UNKNOWN_LEGS')]), reg.sim('NO_SOURCED_VALUE')],
    };
    if (startIdx <= n.summitIdx && flow > 0) {
      const e = (k) => effectiveAltitudeOnOxygen(summitAlt[k], flow, { activity: 'climbing' });
      const typical = reg.strip(e('typical'));
      out.effectiveAltitudeAtSummitM = {
        ...range(e('min').low, null, e('max').high),
        expectedNote: 'no central value: the regulator-litre calibration is unresolved, so only the range is given',
        withoutOxygenM: typical.withoutOxygenM, flowLpm: flow, tier: typical.tier, flagIds: typical.flagIds,
      };
    }
    return out;
  });

  return {
    dayIndex: p.summitDay, pushStartDayIndex: p.dayIndex, eveningStart: p.summitDay !== p.dayIndex,
    fromWaypointId: p.fromWaypointId, summitWaypointId: route.waypoints[n.summitIdx].id,
    returnWaypointId: route.waypoints[day.sleepIdx].id,
    start: stamp(p.startMs),
    turnaround: p.turnaroundMs === null ? null : { ...stamp(p.turnaroundMs), source: 'user input', ...turnaroundReading(hhmmToMin(p.startTimeLocal), hhmmToMin(p.turnaroundTimeLocal), p.summitDay !== p.dayIndex), flagIds: [reg.sim('TURNAROUND_CONVENTION')] },
    routeText: { typicalStart: route.summitDay.typicalStart, turnaround: route.summitDay.turnaround, hoursRoundTrip: rt },
    ascent: {
      legs: ascentLegs, totalHours: ascentTotal, complete: Boolean(ascentTotal), missingLegs: missing(up),
      singleFigureLegs: single(up), singleFigureOnly: point(up, ascentTotal),
      note: ascentTotal ? null : 'No arrival time is given: at least one leg has no sourced duration, and a missing figure is not treated as zero.',
    },
    arrival: ascentTotal ? stamps(p.startMs, ascentTotal) : null,
    turnaroundMarginMinutes: margin,
    turnaroundMarginNote: margin ? 'turnaround minus arrival; negative means the arrival is after the turnaround time' : p.turnaroundMs === null ? 'no turnaround time entered' : 'no sourced ascent duration, so no margin',
    arrivalAfterTurnaround: afterTurnaround,
    descent: {
      toWaypointId: route.waypoints[day.sleepIdx].id,
      legs: down.map(publicLeg), totalHours: descentTotal, complete: Boolean(descentTotal), missingLegs: missing(down),
      singleFigureLegs: single(down), singleFigureOnly: point(down, descentTotal),
      back: roundTotal ? stamps(p.startMs, roundTotal) : null,
      impliedByRoundTripHours: implied,
      flagIds: [reg.sim('NO_TIME_AT_SUMMIT'), reg.sim('NO_SOURCED_VALUE')],
    },
    daylight: {
      ...sun.public,
      startBeforeSunriseMinutes: sun.sunriseMs === null ? null : (sun.sunriseMs - p.startMs) / MIN_MS,
      summitArrivalBeforeSunsetMinutes: rel(sun.sunsetMs, ascentTotal),
      backBeforeSunsetMinutes: backBeforeSunset,
      backAfterSunset: backBeforeSunset ? { atEarliest: backBeforeSunset.max < 0, atExpected: backBeforeSunset.expected < 0, atLatest: backBeforeSunset.min < 0 } : null,
      note: 'minutes are sunset (or sunrise) minus the event on the summit day; negative means after it',
    },
    weather,
    weatherNote: weather ? null : 'no weather series supplied',
    members,
    flagIds: [reg.sim('EXPECTED_MIDPOINT'), reg.sim('NO_SOURCED_VALUE')],
  };
}

// ---------------------------------------------------------------------------------------------
// Simulation
// ---------------------------------------------------------------------------------------------

/**
 * Plays a plan forward. Throws an Error with .problems (the validatePlan list) when the plan is not usable.
 * ctx: { route, peak, options } — route/peak objects when the plan carries only ids; options override plan.options.
 * Every range is { min, expected, max }; a null member means "no sourced value" or "no central value", never zero.
 */
export function simulatePlan(plan, ctx = {}) {
  const route = resolveRoute(plan, ctx.route);
  const problems = validatePlan({ ...(isObj(plan) ? plan : {}), options: isObj(plan) ? { ...(plan.options || {}), ...(ctx.options || {}) } : undefined }, route);
  if (!isObj(plan)) problems.splice(0, problems.length, { path: 'plan', message: 'expected an object' });
  if (problems.length) {
    const err = new Error(`plan cannot be simulated: ${problems.map((p) => `${p.path}: ${p.message}`).join('; ')}`);
    err.problems = problems;
    throw err;
  }
  const peak = resolvePeak(plan, ctx.peak);
  const n = normalise(plan, route, ctx.options);
  const reg = flagRegistry();
  for (const k of ['UNVALIDATED_ABOVE_5500', 'POPULATION_LEVEL', 'NOT_A_VERDICT', 'DAY_MODEL', 'EXPECTED_MIDPOINT', 'SCENARIO_ENVELOPE', 'APPROACH_NOT_MODELLED', 'ASCENT_RULE_TYPICAL', 'NO_SOURCED_VALUE', 'CAMP_POSITIONS', 'DAYLIGHT']) reg.sim(k);
  if (n.utcOffsetSource === 'assumed-utc') reg.sim('NO_OFFSET_STATED');
  if (n.legOpts.rate) reg.sim('ASSUMED_VERTICAL_RATE');
  if (n.legOpts.pace) reg.sim('PACE_SCALING');

  const summitWp = route.waypoints[n.summitIdx];
  // The summit's own position where the peak has one; its lat and lon are the terrain tile's centre.
  const place = peak?.summit ?? peak;
  const position = place && isNum(place.lat) && isNum(place.lon)
    ? { lat: place.lat, lon: place.lon, source: 'peak', verified: peak.coordsVerified === true }
    : { lat: summitWp.lat, lon: summitWp.lon, source: 'summit waypoint', verified: summitWp.positionVerified === true };

  const days = buildDays(n, route);
  if (days.some((d) => d.legs.some((l) => !l.hours))) reg.sim('SCHEMATIC_MOVE_HOURS');
  const timelines = Object.fromEntries(SCENARIOS.map((s) => [s, buildTimeline(n, route, days, s)]));
  const boundaries = days.map((d) => n.startMs + (d.index + 1) * DAY_MS);
  const localDate = (i) => new Date(parseDate(plan.startDate) + i * DAY_MS).toISOString().slice(0, 10);

  const lightCache = new Map();
  const dayLight = (i) => {
    if (!lightCache.has(i)) {
      const t0 = n.startMs + i * DAY_MS;
      // Without an offset the local day is not known, so no sunrise or sunset is given for it.
      const withheld = n.utcOffsetSource === 'assumed-utc';
      const l = withheld ? { sunriseMin: null, sunsetMin: null } : sunDayLandmarks(t0, position.lat, position.lon);
      const has = l.sunriseMin !== null && l.sunsetMin !== null;
      lightCache.set(i, {
        sunriseMs: l.sunriseMin === null ? null : t0 + l.sunriseMin * MIN_MS,
        sunsetMs: l.sunsetMin === null ? null : t0 + l.sunsetMin * MIN_MS,
        public: {
          sunriseLocal: l.sunriseMin === null ? null : minToHhmm(l.sunriseMin),
          sunsetLocal: l.sunsetMin === null ? null : minToHhmm(l.sunsetMin),
          dayLengthHours: has ? (l.sunsetMin - l.sunriseMin) / 60 : null,
          withheld,
          withheldReason: withheld ? 'neither the plan nor the route states a UTC offset, so the local day is not known' : null,
          position: position.source, flatHorizon: true, tier: TIERS.daylight.tier, flagIds: ['DAYLIGHT'],
        },
      });
    }
    return lightCache.get(i);
  };

  const nightAlts = days.map((d) => typicalM(route.waypoints[d.sleepIdx]));
  // What cannot be judged for want of a height, night by night. since: the first day from which the running figures are unknown.
  const bare = (i) => !hasHeight(route.waypoints[i]);
  const touches = (d) => bare(d.sleepIdx) || bare(d.prevIdx) || d.legs.some((l) => bare(l.fromIdx) || bare(l.toIdx));
  const since = days.findIndex(touches);
  if (since >= 0) reg.sim('NO_HEIGHT_GIVEN');
  const bareNames = (d) => [...new Set([d.prevIdx, ...d.legs.flatMap((l) => [l.fromIdx, l.toIdx]), d.sleepIdx].filter(bare))].map((i) => route.waypoints[i].name);
  const NO_STATE = since < 0 ? null : `not worked out from day ${since + 1} on: no height is given for ${bareNames(days[since]).join(' and ')}`;

  const memberRuns = n.team.map((member) => {
    const init = Object.fromEntries(SCENARIOS.map((s) => [s, initialState(member, route.waypoints[days[0].sleepIdx].altM?.[ALT_KEY[s]] ?? null)]));
    const states = Object.fromEntries(SCENARIOS.map((s) => [s, statesAt(timelines[s].segs, init[s], boundaries)]));
    const startIdx = member.oxygen ? n.idx.get(member.oxygen.startAtWaypointId) : null;
    const logs = member.oxygen ? Object.fromEntries(SCENARIOS.map((s) => [s, oxygenLog(timelines[s], member.oxygen, startIdx)])) : null;
    const ascent = checkAscentProfile(nightAlts, { startAltM: member.priorAcclimatisation === 'none' ? member.residenceAltM : null });
    if (member.priorAcclimatisation !== 'none') reg.sim('PRIOR_ACCLIMATISATION');
    if (member.oxygen) { reg.sim('OXYGEN_USE_CONVENTION'); PLAN_FLAGS.forEach((t, i) => { if (/oxygen|cylinder/i.test(t)) reg.add(`plan:${i}`, 'plan', t); }); }
    return { member, init, states, startIdx, logs, ascent };
  });

  const notJudged = (d) => {
    if (bare(d.sleepIdx)) return `This night cannot be judged: no height is given for ${route.waypoints[d.sleepIdx].name}.`;
    if (d.index > 0 && bare(d.prevIdx)) return `The gain this night cannot be judged: no height is given for ${route.waypoints[d.prevIdx].name}, the sleeping place of the night before.`;
    return null;
  };

  const resultDays = days.map((d) => {
    const i = d.index;
    const sleepWp = route.waypoints[d.sleepIdx];
    const highWp = route.waypoints[d.topIdx];
    const isSummitDay = d.topIdx === n.summitIdx;
    const members = memberRuns.map(({ member, init, states, startIdx, logs, ascent }) => {
      const known = SCENARIOS.every((s) => states[s][i] !== null && init[s] !== null);
      const cum = (field) => (!known ? null : span3(...SCENARIOS.map((s) => states[s][i][field] - init[s][field])));
      const prev = (field) => SCENARIOS.map((s) => (i === 0 ? 0 : states[s][i - 1][field] - init[s][field]));
      const today = (field) => {
        if (known) return span3(...SCENARIOS.map((s, k) => states[s][i][field] - init[s][field] - prev(field)[k]));
        const own = SCENARIOS.map((s) => hoursWithin(timelines[s].segs, boundaries[i] - DAY_MS, boundaries[i], field));
        return own.some((h) => h === null) ? null : span3(...own);
      };
      const summary = known ? reg.strip(acclimatisationSummary(states.expected[i])) : null;
      const lo = known ? acclimatisationSummary(states.min[i]) : null;
      const hi = known ? acclimatisationSummary(states.max[i]) : null;
      const ams = !hasHeight(sleepWp) ? null
        : reg.strip(amsRiskBand(sleepWp.altM.typical, { gainLast24hM: ascent.nights[i].gainM, acclimatisedAltM: summary?.acclimatisedAltM.mid ?? null }));
      const v = (w, k) => vo2maxFraction(w.altM[k]);
      const vo2 = (w) => (!hasHeight(w) ? null : { ...range(v(w, 'max').low, v(w, 'typical').mid, v(w, 'min').high), extrapolated: v(w, 'max').extrapolated, tier: v(w, 'max').tier, basis: 'fraction of sea-level VO2max without supplemental oxygen' });
      if (hasHeight(highWp)) reg.strip(v(highWp, 'typical'));

      let oxygen = null;
      if (member.oxygen) {
        const end = boundaries[i];
        const r = Object.fromEntries(SCENARIOS.map((s) => [s, oxygenRemaining(member, logs[s].events, end)]));
        const known = SCENARIOS.every((s) => logs[s].unknownFromMs === null || logs[s].unknownFromMs >= end); // durations, not heights
        // The earliest depletion uses the same low supply as the low end of the litres: longest durations, less the allowance.
        const keep = 1 - r.max.uncertainty.reserveFraction.high;
        const lean = { ...member, oxygen: { ...member.oxygen, bottles: member.oxygen.bottles.map((b) => ({ litres: b.litres * keep })) } };
        const earliestDepleted = oxygenRemaining(lean, logs.max.events, end).depletedAt;
        const eff = (w, flow, activity) => {
          if (!(flow > 0) || !hasHeight(w)) return null;
          const e = (k) => effectiveAltitudeOnOxygen(w.altM[k], flow, { activity });
          const typical = reg.strip(e('typical'));
          return { ...range(e('min').low, null, e('max').high), expectedNote: 'no central value: calibration unresolved', withoutOxygenM: typical.withoutOxygenM, flowLpm: flow, tier: typical.tier, flagIds: typical.flagIds };
        };
        oxygen = {
          litresStart: r.expected.litresStart,
          litresRemaining: range(known ? r.max.litresRemainingRange.low : null, known ? r.expected.litresRemaining : null, r.min.litresRemaining),
          expectedLessAllowance: known ? { low: r.expected.litresRemainingRange.low, high: r.expected.litresRemainingRange.high } : null,
          complete: known,
          upperBoundOnly: !known,
          depletedAt: { earliest: earliestDepleted, expected: r.expected.depletedAt, latest: r.min.depletedAt },
          depletedAtBasis: 'earliest: longest durations and the supply less the 10 % allowance; expected: midpoint durations, ideal arithmetic; latest: shortest durations, ideal arithmetic',
          rangeBasis: OXYGEN_RANGE_BASIS,
          inUse: { sleeping: d.sleepIdx >= startIdx, atHighPoint: d.topIdx >= startIdx },
          effectiveAltitudeM: {
            sleeping: d.sleepIdx >= startIdx ? eff(sleepWp, member.oxygen.flowLpmSleep, 'sleep') : null,
            atHighPoint: d.topIdx >= startIdx ? eff(highWp, member.oxygen.flowLpmClimb, 'climbing') : null,
          },
          tier: TIERS.oxygenUse.tier,
          flagIds: [reg.sim('OXYGEN_USE_CONVENTION'), ...(known ? [] : [reg.sim('OXYGEN_UNKNOWN_LEGS')])],
        };
      }
      return {
        memberId: member.id,
        acclimatisation: !known ? {
          acclimatisedAltM: null, altitudeDeficitAtSleepM: null, summary: null, notKnownReason: NO_STATE,
          unvalidatedAbove5500M: true, tier: TIERS.scenarioEnvelope.tier, flagIds: ['UNVALIDATED_ABOVE_5500', 'NO_HEIGHT_GIVEN'],
        } : {
          acclimatisedAltM: range(lo.acclimatisedAltM.low, summary.acclimatisedAltM.mid, hi.acclimatisedAltM.high),
          altitudeDeficitAtSleepM: range(lo.altitudeDeficitM.low, null, hi.altitudeDeficitM.high),
          summary,
          summaryBasis: 'typical listed altitudes and midpoint durations; low/high inside it are the slow and fast responder assumptions of the model',
          unvalidatedAbove5500M: true, tier: summary.tier, flagIds: ['UNVALIDATED_ABOVE_5500', ...summary.flagIds],
        },
        ascentRule: {
          night: ascent.nights[i],
          findings: ascent.breaches.filter((b) => b.index === i),
          unchecked: ascent.unchecked.filter((u) => u.index === i),
          basis: 'typical listed sleeping altitudes', tier: ascent.tier, flagIds: ['ASCENT_RULE_TYPICAL'],
        },
        ams,
        hoursAbove8000M: { cumulative: cum('hoursAbove8000'), thisDay: today('hoursAbove8000') },
        hoursAbove5500M: { cumulative: cum('hoursAbove5500'), thisDay: today('hoursAbove5500') },
        vo2maxFraction: { sleeping: vo2(sleepWp), atHighPoint: vo2(highWp) },
        oxygen,
      };
    });
    return {
      index: i, date: localDate(i),
      sleepWaypointId: sleepWp.id, sleepWaypointName: sleepWp.name, sleepAltM: altRange(sleepWp),
      highWaypointId: highWp.id, highWaypointName: highWp.name, highAltM: altRange(highWp),
      // Not entered, or entered lower than where the day starts: the day's real high point is used.
      highPointSource: !d.highGiven ? (d.topIdx === d.sleepIdx ? 'defaulted to the sleeping point' : 'previous sleeping point (the day starts higher than it ends)')
        : n.idx.get(n.itinerary[i].highWaypointId) === d.topIdx ? 'entered' : 'previous sleeping point (higher than the entered high point)',
      positionsVerified: sleepWp.positionVerified === true && highWp.positionVerified === true,
      note: n.itinerary[i].note,
      // null when the night can be judged; otherwise what cannot, in words.
      notJudged: notJudged(d),
      isSummitDay,
      moves: d.legs.map(({ fromIdx, toIdx, ...rest }) => rest),
      exposureBasis: d.legs.some((l) => !l.hours) ? 'schematic split for legs with no sourced duration' : 'route durations and the day convention',
      overrunsDay: { atShortest: timelines.min.overruns.includes(i), atExpected: timelines.expected.overruns.includes(i), atLongest: timelines.max.overruns.includes(i) },
      daylight: dayLight(i).public,
      members,
    };
  });

  const summitDay = n.push ? buildSummitDay(n, route, days, position, dayLight, memberRuns, plan.weatherSeries || null, plan.thresholdKmh ?? null, plan.thresholdIsSample === true, reg) : null;

  const team = memberRuns.map(({ member, ascent }) => {
    const a = reg.strip(ascent);
    return {
      memberId: member.id, label: member.label, residenceAltM: member.residenceAltM,
      populationLevel: true,
      priorAcclimatisation: {
        input: member.priorAcclimatisation,
        mappedTo: {
          startingAcclimatisedAltM: Math.min(member.residenceAltM, PHYS.VENT_CEILING_M),
          assumedDaysAtFirstNightAltitude: CONVENTIONS.PRIOR_ACCLIMATISATION_DAYS[member.priorAcclimatisation],
          firstNightAltM: altRange(route.waypoints[days[0].sleepIdx]),
        },
        tier: TIERS.priorAcclimatisation.tier, basis: TIERS.priorAcclimatisation.basis,
        flagIds: ['APPROACH_NOT_MODELLED', ...(member.priorAcclimatisation === 'none' ? [] : ['PRIOR_ACCLIMATISATION'])],
      },
      ascentProfile: {
        breaches: a.breaches, unchecked: a.unchecked, firstNightChecked: a.firstNightChecked, startAltM: a.startAltM,
        breachCount: a.breaches.length, wmsBreachCount: a.wmsBreachCount, averageGainPerNightAbove3000M: a.averageGainPerNightAbove3000M,
        note: 'Breaches are prompts for review, not verdicts. Camps on 8,000 m routes are often more than 500 m apart.',
        tier: a.tier, flagIds: [...a.flagIds, 'ASCENT_RULE_TYPICAL'],
      },
      oxygen: member.oxygen ? { ...member.oxygen, litresTotal: member.oxygen.bottles.reduce((s, b) => s + b.litres, 0) } : null,
    };
  });

  const last = resultDays[resultDays.length - 1];
  const highestSleep = days.reduce((best, d) => (d.sleepIdx > best ? d.sleepIdx : best), 0);
  const noDuration = days.reduce((c, d) => c + d.legs.filter((l) => !l.hours).length, 0);
  if (days.some((d) => d.legs.some((l) => l.singleFigure))) reg.sim('SINGLE_FIGURE');
  const summary = {
    nights: days.length,
    // Legs whose exposure hours are a placeholder share (FLAGS.SCHEMATIC_MOVE_HOURS).
    exposure: {
      legsWithoutSourcedDuration: noDuration,
      placeholder: noDuration > 0,
      note: noDuration > 0 ? `includes a placeholder share of waking hours for ${noDuration} leg${noDuration === 1 ? '' : 's'} with no sourced duration; that share moves with the push start time` : null,
    },
    daylightWithheld: n.utcOffsetSource === 'assumed-utc',
    // null when no height is given for the highest camp slept at.
    highestSleepAltM: hasHeight(route.waypoints[highestSleep]) ? (({ min, typical, max }) => range(min, typical, max))(altRange(route.waypoints[highestSleep])) : null,
    // The nights that cannot be judged for want of a height, and from which day the running figures are not given.
    nightsNotJudged: resultDays.filter((d) => d.notJudged).map((d) => ({ index: d.index, date: d.date, sleepWaypointId: d.sleepWaypointId, text: d.notJudged })),
    runningFiguresNote: NO_STATE,
    summit: summitDay ? {
      ascentHours: summitDay.ascent.totalHours, descentHours: summitDay.descent.totalHours,
      turnaroundMarginMinutes: summitDay.turnaroundMarginMinutes,
      backBeforeSunsetMinutes: summitDay.daylight.backBeforeSunsetMinutes,
      turnaroundEntered: summitDay.turnaround !== null,
      weatherSupplied: summitDay.weather !== null,
      weatherCoverage: summitDay.weather?.coverage ?? null,
      windModels: summitDay.weather ? { total: summitDay.weather.models.length, gaps: summitDay.weather.modelsWithGaps, chillGaps: [...new Set([...summitDay.weather.modelsWithGaps, ...summitDay.weather.modelsWithTempGaps])] } : null,
      windHours: summitDay.weather?.windHours ?? null, temperatureHours: summitDay.weather?.temperatureHours ?? null,
      singleFigureOnly: { ascent: summitDay.ascent.singleFigureOnly, descent: summitDay.descent.singleFigureOnly },
      windKmhOverPush: summitDay.weather?.windKmh ? range(summitDay.weather.windKmh.min, null, summitDay.weather.windKmh.max) : null,
      windChillCOverPush: summitDay.weather?.windChillC ? range(summitDay.weather.windChillC.min, null, summitDay.weather.windChillC.max) : null,
    } : null,
    members: last.members.map((m, k) => ({
      memberId: m.memberId,
      usesOxygen: Boolean(m.oxygen),
      hoursAbove8000M: m.hoursAbove8000M.cumulative,
      hoursAbove5500M: m.hoursAbove5500M.cumulative,
      ascentRuleBreachCount: team[k].ascentProfile.breachCount,
      wmsBreachCount: team[k].ascentProfile.wmsBreachCount,
      acclimatisedAltAtEndM: m.acclimatisation.acclimatisedAltM,
      // A flow of 0 everywhere is oxygen that is never used, not an amount that is left.
      oxygenFlowEntered: !m.oxygen || n.team[k].oxygen.flowLpmClimb > 0 || n.team[k].oxygen.flowLpmSleep > 0,
      oxygenLitresRemainingAtEnd: m.oxygen && (n.team[k].oxygen.flowLpmClimb > 0 || n.team[k].oxygen.flowLpmSleep > 0) ? m.oxygen.litresRemaining : null,
      oxygenRoundTripMarginLitres: n.team[k].oxygen?.flowLpmClimb > 0 ? summitDay?.members[k].oxygen?.litresMargin.roundTrip ?? null : null,
    })),
  };

  ROUTE_FLAGS.forEach((t, i) => reg.add(`routes:${i}`, 'route dataset', t));
  (route.flags || []).forEach((t, i) => reg.add(`route:${route.id}:${i}`, 'route', t));
  SOLAR_LIMITS.forEach((t, i) => reg.add(`solar:${i}`, 'solar', t));
  const usedPhys = ['step', 'acclimatisationSummary', 'checkAscentProfile', 'amsRiskBand', 'vo2maxFraction',
    ...(n.team.some((m) => m.oxygen) ? ['effectiveAltitudeOnOxygen'] : []),
    ...(summitDay?.weather ? ['windChillC', 'frostbiteTimeBand'] : [])];
  const tiers = [
    ...Object.entries(TIERS)
      .filter(([k]) => (k !== 'assumedVerticalRate' || n.legOpts.rate) && (k !== 'paceScaling' || n.legOpts.pace)
        && (k !== 'oxygenUse' || n.team.some((m) => m.oxygen)) && (k !== 'summitWeather' || summitDay?.weather)
        && (k !== 'impliedDescent' || summitDay?.descent.impliedByRoundTripHours))
      .map(([item, t]) => ({ item, source: 'simulate', tier: t.tier, basis: t.basis, flagIds: t.flags })),
    ...usedPhys.map((item) => ({ item, source: 'physiology', tier: PHYS_TIERS[item].tier, basis: PHYS_TIERS[item].basis, verified: PHYS_TIERS[item].verified, flagIds: PHYS_TIERS[item].flags })),
  ];
  for (const t of tiers) for (const id of t.flagIds) { if (FLAGS[id]) reg.sim(id); else if (PHYS_FLAGS[id]) reg.add(id, 'physiology', PHYS_FLAGS[id]); }

  return {
    kind: 'summit8000-simulation', version: 1,
    label: 'Plan rehearsal: ranges and facts that follow from the plan and the listed figures. Not a forecast, not a verdict.',
    statements: {
      unvalidatedAbove5500M: FLAGS.UNVALIDATED_ABOVE_5500,
      populationLevel: FLAGS.POPULATION_LEVEL,
      notAVerdict: FLAGS.NOT_A_VERDICT,
    },
    route: {
      id: route.id, peakId: route.peakId, name: route.name,
      sourceVerified: isObj(route.verification),
      verification: isObj(route.verification) ? { date: route.verification.date ?? null, stillUnverified: route.verification.stillUnverified ?? [] } : null,
      sourceNote: isObj(route.verification) ? 'route carries a verification record; items it lists as still unverified remain so' : 'route figures are web-search extracts not checked at source',
      allWaypointPositionsSourced: route.waypoints.every((w) => waypointSourcing(w) === 'sourced'),
      allWaypointPositionsVerified: route.waypoints.every((w) => w.positionVerified === true),
    },
    position,
    startDate: plan.startDate,
    utcOffsetMinutes: n.utcOffsetMinutes, utcOffsetSource: n.utcOffsetSource,
    isTemplate: isObj(plan.template) && plan.template.isTemplate === true,
    conventions: {
      sleepHours: CONVENTIONS.SLEEP_HOURS, sleepStartLocalHour: CONVENTIONS.SLEEP_START_LOCAL_HOUR,
      expected: CONVENTIONS.EXPECTED, priorAcclimatisationDays: CONVENTIONS.PRIOR_ACCLIMATISATION_DAYS, tier: 3,
    },
    paceScaling: n.legOpts.pace
      ? { applied: true, ascentFactor: n.legOpts.pace.ascentFactor, descentFactor: n.legOpts.pace.descentFactor, tier: 3, basis: TIERS.paceScaling.basis, flagIds: ['PACE_SCALING'] }
      : { applied: false, note: 'Leg durations are the route\'s listed ranges, not adjusted for altitude, acclimatisation, load or fitness.' },
    assumedVerticalRate: n.legOpts.rate
      ? { applied: true, metresPerHour: n.legOpts.rate, tier: 3, basis: TIERS.assumedVerticalRate.basis, flagIds: ['ASSUMED_VERTICAL_RATE'] }
      : { applied: false, note: 'Legs without a sourced duration are left as "no sourced value".' },
    team,
    days: resultDays,
    summitDay,
    summitDayNote: summitDay ? null : 'no summit push entered',
    summary,
    tiers,
    flags: reg.list(),
    limits: LIMITS,
  };
}

// ---------------------------------------------------------------------------------------------
// Comparison
// ---------------------------------------------------------------------------------------------

const overlap = (a, b) => (a && b && isNum(a.min) && isNum(a.max) && isNum(b.min) && isNum(b.max) ? a.min <= b.max && b.min <= a.max : null);

/**
 * Side-by-side rows for two simulatePlan results. Each row carries both ranges and whether they overlap.
 * Nothing is ranked and no row says which plan is better. Members are matched by id.
 */
export function comparePlans(resultA, resultB) {
  for (const [name, r] of [['resultA', resultA], ['resultB', resultB]]) {
    if (!isObj(r) || r.kind !== 'summit8000-simulation') throw new TypeError(`comparePlans: ${name} is not a simulatePlan result`);
  }
  const rows = [];
  const A = resultA.summary;
  const B = resultB.summary;
  const NONE = 'no sourced value';
  const bare = (x) => (x.runningFiguresNote ? NO_HEIGHT : null);
  // opts.why(summary, member) names why a side has no figure; opts.single(summary) is true where the
  // figure is one listed figure with no known spread; opts.note(summary) is a qualifier for the row.
  const row = (metric, label, unit, a, b, memberId = null, opts = {}) => {
    const missing = { a: a === null || a === undefined, b: b === null || b === undefined };
    const ma = memberId === null ? null : A.members.find((m) => m.memberId === memberId) || null;
    const mb = memberId === null ? null : B.members.find((m) => m.memberId === memberId) || null;
    const why = (gone, summary, member) => (!gone ? null
      : memberId !== null && !member ? 'this member is not in this variant'
        : (opts.why && opts.why(summary, member)) || NONE);
    const count = unit === 'count' || unit === 'nights';
    const single = { a: !missing.a && Boolean(opts.single?.(A)), b: !missing.b && Boolean(opts.single?.(B)) };
    const comparable = !missing.a && !missing.b && !count && !single.a && !single.b;
    rows.push({
      metric, label, unit, memberId, a: a ?? null, b: b ?? null,
      kind: count ? 'count' : 'range',
      // Counts and single listed figures are not ranges, so nothing is said about overlap for them.
      rangesOverlap: comparable ? overlap(a, b) : null,
      notComparableReason: comparable ? (overlap(a, b) === null ? 'only one end of a range is known' : null)
        : missing.a || missing.b ? 'a figure is missing' : count ? 'counts, not ranges' : 'single listed figure, spread not known',
      countsEqual: count && !missing.a && !missing.b ? a.min === b.min : null,
      singleFigure: single,
      missing,
      missingReason: { a: why(missing.a, A, ma), b: why(missing.b, B, mb) },
      note: { a: missing.a ? null : opts.note?.(A) ?? null, b: missing.b ? null : opts.note?.(B) ?? null },
    });
  };
  const exact = (v) => (isNum(v) ? range(v, v, v) : null);
  row('nights', 'Nights in the plan', 'nights', exact(A.nights), exact(B.nights));
  row('highestSleepAltM', 'Highest sleeping altitude (listed range)', 'm', A.highestSleepAltM, B.highestSleepAltM, null, { why: () => NO_HEIGHT });
  const s = (x, k) => (x.summit ? x.summit[k] : null);
  const noPush = (x) => (x.summit ? null : 'no summit push entered');
  const sunset = (x) => noPush(x) ?? (x.daylightWithheld ? 'withheld: no UTC offset is stated' : null);
  const one = (...parts) => (x) => Boolean(x.summit?.singleFigureOnly) && parts.every((p) => x.summit.singleFigureOnly[p]);
  row('summitAscentHours', 'Summit-day ascent time', 'h', s(A, 'ascentHours'), s(B, 'ascentHours'), null, { why: noPush, single: one('ascent') });
  row('summitDescentHours', 'Summit-day descent time', 'h', s(A, 'descentHours'), s(B, 'descentHours'), null, { why: noPush, single: one('descent') });
  row('turnaroundMarginMinutes', 'Turnaround time minus summit arrival', 'min', s(A, 'turnaroundMarginMinutes'), s(B, 'turnaroundMarginMinutes'), null,
    { why: (x) => noPush(x) ?? (x.summit.turnaroundEntered ? null : 'no turnaround time entered'), single: one('ascent') });
  row('backBeforeSunsetMinutes', 'Sunset minus return to the sleeping point', 'min', s(A, 'backBeforeSunsetMinutes'), s(B, 'backBeforeSunsetMinutes'), null,
    { why: sunset, single: one('ascent', 'descent') });
  const partOf = (key) => (x) => [x.summit?.weatherCoverage === 'partial' && hoursKnownText('wind', x.summit.windHours),
    x.summit?.windModels?.[key].length > 0 && `not from every model for every hour: missing for some or all of it ${x.summit.windModels[key].join(', ')}`].filter(Boolean).join('; ') || null;
  const partWind = partOf('gaps'), partChill = partOf('chillGaps');
  const noWind = (x) => noPush(x) ?? (!x.summit.weatherSupplied ? 'no forecast loaded' : x.summit.weatherCoverage === 'none' ? 'the loaded forecast has no step over the push' : null);
  row('windKmhOverPush', 'Model wind at summit altitude over the push', 'km/h', s(A, 'windKmhOverPush'), s(B, 'windKmhOverPush'), null, { why: noWind, note: partWind });
  row('windChillCOverPush', 'Wind chill at summit altitude over the push (sea-level index)', 'C', s(A, 'windChillCOverPush'), s(B, 'windChillCOverPush'), null, { why: noWind, note: partChill });
  const ids = [...new Set([...A.members, ...B.members].map((m) => m.memberId))].sort();
  const placeholder = (x) => x.exposure?.note ?? null;
  const noOxygen = (x, m) => (m && !m.usesOxygen ? 'no oxygen entered for this member' : m && !m.oxygenFlowEntered ? 'no oxygen flow entered for this member' : null);
  for (const id of ids) {
    const ma = A.members.find((m) => m.memberId === id) || null;
    const mb = B.members.find((m) => m.memberId === id) || null;
    const g = (m, k) => (m ? m[k] : null);
    row('hoursAbove8000M', 'Hours above 8,000 m in the plan', 'h', g(ma, 'hoursAbove8000M'), g(mb, 'hoursAbove8000M'), id, { note: placeholder, why: bare });
    row('hoursAbove5500M', 'Hours above 5,500 m in the plan', 'h', g(ma, 'hoursAbove5500M'), g(mb, 'hoursAbove5500M'), id, { note: placeholder, why: bare });
    row('ascentRuleBreachCount', 'Ascent-rule findings (prompts for review)', 'count', exact(g(ma, 'ascentRuleBreachCount')), exact(g(mb, 'ascentRuleBreachCount')), id);
    row('acclimatisedAltAtEndM', 'Modelled acclimatised altitude at the end (unvalidated above about 5,500 m)', 'm', g(ma, 'acclimatisedAltAtEndM'), g(mb, 'acclimatisedAltAtEndM'), id, { why: bare });
    row('oxygenLitresRemainingAtEnd', 'Oxygen remaining at the end of the plan', 'L', g(ma, 'oxygenLitresRemainingAtEnd'), g(mb, 'oxygenLitresRemainingAtEnd'), id, { why: noOxygen });
    row('oxygenRoundTripMarginLitres', 'Oxygen at push start minus round-trip requirement', 'L', g(ma, 'oxygenRoundTripMarginLitres'), g(mb, 'oxygenRoundTripMarginLitres'), id,
      { why: (x, m) => noOxygen(x, m) ?? noPush(x) });
  }
  const side = (r) => ({ routeId: r.route.id, startDate: r.startDate, isTemplate: r.isTemplate });
  return {
    kind: 'summit8000-plan-comparison',
    label: 'Two plans side by side. No ranking.',
    a: side(resultA), b: side(resultB),
    rows,
    note: FLAGS.COMPARE_NO_WINNER,
    statements: resultA.statements,
  };
}

// ---------------------------------------------------------------------------------------------
// Template
// ---------------------------------------------------------------------------------------------

/**
 * A starting itinerary to edit, built from the route's own camps (see FLAGS.TEMPLATE). It is labelled a
 * template, carries placeholders for everything the route data cannot supply, and recommends nothing.
 * opts.startDate: "YYYY-MM-DD"; without it a placeholder date is used and listed in template.placeholders.
 */
export function templatePlan(route, peak = null, opts = {}) {
  const errors = validateRoute(route);
  if (errors.length) throw new TypeError(`templatePlan: invalid route: ${errors.join('; ')}`);
  const wps = route.waypoints;
  const summitIdx = wps.length - 1;
  const base = wps[0].id;
  const camps = wps.filter((w, i) => i > 0 && i < summitIdx && (w.kind === 'camp' || w.kind === 'basecamp')).map((w) => w.id);
  const itinerary = [];
  const night = (id, note, high) => itinerary.push({ sleepWaypointId: id, ...(high ? { highWaypointId: high } : {}), note: `template: ${note}` });
  night(base, 'first night at the lowest waypoint');
  for (let k = 1; k < camps.length; k++) {
    for (let j = 0; j < k; j++) night(camps[j], `rotation ${k}, night at ${camps[j]}`);
    night(base, `rotation ${k}, return to the lowest waypoint`);
    for (let r = 0; r < CONVENTIONS.TEMPLATE_REST_NIGHTS_PER_ROTATION; r++) night(base, `rest night after rotation ${k} (tool convention)`);
  }
  for (const id of camps) night(id, `summit rotation, night at ${id}`);
  const top = camps.length ? camps[camps.length - 1] : base;
  const summitDayIndex = itinerary.length;
  night(top, 'summit day, return to the highest camp', wps[summitIdx].id);
  if (top !== base) night(base, 'descent to the lowest waypoint');
  const placeholders = ['summitPush.startTimeLocal (00:00 is a form placeholder, not a sourced start time)', 'summitPush.turnaroundTimeLocal (empty: the turnaround is the user\'s own)', 'team (one member with no oxygen, residence at sea level)'];
  if (!opts.startDate) placeholders.push(`startDate (${TEMPLATE_PLACEHOLDER_START_DATE} is a placeholder, not a season)`);
  const off = routeUtcOffsetMinutes(route);
  return {
    route: route.id,
    peak: peak?.id ?? route.peakId,
    startDate: opts.startDate ?? TEMPLATE_PLACEHOLDER_START_DATE,
    ...(off === null ? {} : { utcOffsetMinutes: off }),
    itinerary,
    summitPush: { fromWaypointId: top, startTimeLocal: '00:00', turnaroundTimeLocal: null, dayIndex: summitDayIndex },
    team: [{ id: 'member-1', label: 'Member 1 (template)', residenceAltM: 0, priorAcclimatisation: 'none', oxygen: null }],
    template: {
      isTemplate: true,
      label: 'Template itinerary. A starting point to edit, not a recommendation.',
      convention: FLAGS.TEMPLATE,
      restNightsPerRotation: CONVENTIONS.TEMPLATE_REST_NIGHTS_PER_ROTATION,
      campsUsed: [base, ...camps],
      placeholders,
      routeText: { typicalStart: route.summitDay.typicalStart, turnaround: route.summitDay.turnaround, season: route.season.main },
    },
  };
}
