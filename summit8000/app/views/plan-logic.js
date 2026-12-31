// Plan view logic: plan editing, validation wording, storage, file format, and the shapes the view
// draws from a simulatePlan result. Pure: no DOM, no clock, no storage of its own.
// Nothing here ranks plans or returns a verdict; a missing figure stays "no sourced value".

import {
  templatePlan, validatePlan, simulatePlan, comparePlans, turnaroundReading, PRIOR_ACCLIMATISATION, TEMPLATE_PLACEHOLDER_START_DATE,
} from '../../core/simulate.js';
import { routePolylineKm, routeUtcOffsetMinutes, pointOnLeg } from '../../core/routes.js';
import { atAltitude, ensembleStats, coverageOver } from '../../core/weather.js';
import { NO_HEIGHT, typicalM } from '../../core/height.js';
import { modelName } from './wind-words.js';
import { localTimeFor } from '../scenario.js';
import { placeholderStart, placeholderText, seasonOf } from '../season.js';
import { fmtNum, DASH, NO_VALUE as DASH_LONG } from '../ui.js';

export const STORAGE_KEY = 'summit8000.plans.v1';
export const MAX_VARIANTS = 3;
export const NAME_MAX = 60;
export const NO_SOURCED = 'no sourced value';
/** A running figure that cannot be worked out because a camp in the plan has no height given. */
export const NOT_WORKED_OUT = 'not worked out';
export const SINGLE_FIGURE = 'single listed figure; spread not known';
export const STORAGE_NOTE = 'Plans on this screen are kept in this browser\u2019s local storage, on this device only. They are not sent anywhere and are not shared with other browsers or people.';
export const PLANNED_NOTE = 'Planned positions, not tracked: each marker is where the plan\u2019s listed durations put the team at the clock time, placed on the mapped route line where there is one and otherwise on a straight link between two waypoints, which is not the route.';
export const PRIOR_LABELS = Object.freeze({
  none: 'None: arrives from the residence altitude',
  partial: 'Partial: counted as 7 days already at the first night\u2019s altitude',
  recent: 'Recent: counted as 21 days already at the first night\u2019s altitude',
});

const HOUR_MS = 3600000;
const MIN_MS = 60000;
const DAY_MS = 86400000;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const shortName = (name) => String(name ?? '').replace(/\s*\(.*\)\s*$/, '');

// ---------------------------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------------------------

/** "2027-01-18" -> "18 Jan 2027" (or "18 Jan" without the year). Anything else is returned as given. */
export function fmtDateText(iso, { year = true } = {}) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''));
  if (!m) return String(iso ?? '');
  const mon = MONTHS[Number(m[2]) - 1] ?? m[2];
  return `${Number(m[3])} ${mon}${year ? ` ${m[1]}` : ''}`;
}

/** Local date of itinerary day i for a plan start date; null when the start date is not a date. */
export function dayDate(startDate, i) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(startDate ?? ''));
  if (!m) return null;
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (!Number.isFinite(ms)) return null;
  return new Date(ms + i * DAY_MS).toISOString().slice(0, 10);
}

/** A simulator stamp { utc, local } as "03:00 on 18 Jan". */
export function fmtStamp(stamp) {
  if (!stamp || typeof stamp.local !== 'string') return NO_SOURCED;
  return `${stamp.local.slice(11, 16)} on ${fmtDateText(stamp.local, { year: false })}`;
}

export function fmtOffset(utcOffsetMinutes) {
  if (!isNum(utcOffsetMinutes)) return 'UTC';
  const a = Math.abs(utcOffsetMinutes);
  return `UTC${utcOffsetMinutes < 0 ? '\u2212' : '+'}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
}

/** "+05:45", "5:45", "-3" or "UTC+8" as minutes east of UTC; null when it is not an offset. */
export function parseOffset(text) {
  const m = /^\s*(?:UTC)?\s*([+\u2212-])?\s*(\d{1,2})(?::?([0-5]\d))?\s*$/i.exec(String(text ?? ''));
  if (!m) return null;
  const min = Number(m[2]) * 60 + Number(m[3] ?? 0);
  const v = m[1] && m[1] !== '+' ? -min : min;
  return v >= -720 && v <= 840 ? v : null;
}

/**
 * Which UTC offset a plan's local times use and where it comes from. Where the route data states
 * none, `convention` is the offset the top-bar clock uses for the peak: a tool convention, offered
 * as a starting value and labelled as one.
 */
export function offsetInfo(plan, route, peak = null) {
  const stated = routeUtcOffsetMinutes(route);
  const own = Number.isInteger(plan?.utcOffsetMinutes) ? plan.utcOffsetMinutes : null;
  const tz = stated === null ? localTimeFor(route, peak) : null;
  const convention = tz ? { minutes: tz.utcOffsetMinutes, label: tz.label, name: tz.name } : null;
  const minutes = own ?? stated;
  const source = own !== null ? 'plan' : stated !== null ? 'route' : 'none';
  const text = source === 'none'
    ? 'No UTC offset is stated by the route data or the plan. Clock times are computed as UTC+00:00, which is not local time, and sunrise and sunset are withheld until an offset is entered.'
    : source === 'route' ? `Local times are ${fmtOffset(minutes)}, from the route data.`
      : stated !== null ? `Local times are ${fmtOffset(minutes)}, as entered in the plan${own === stated ? ' (the same as the route data)' : `; the route data states ${fmtOffset(stated)}`}.`
        : `Local times are ${fmtOffset(minutes)}, as entered in the plan. The route data states no offset${convention && convention.minutes === own ? `; ${fmtOffset(own)} is this app\u2019s clock convention for the peak (${convention.name}), the one the top bar uses, not a sourced figure` : ''}.`;
  return { minutes, source, routeStated: stated, convention, text };
}

/**
 * A simulator range { min, expected, max } as text. Every figure keeps its range:
 *   both ends known      "3.0–6.0 h (expected 4.5)"
 *   only the top known   "at most 2,400 L (upper bound only)"
 *   nothing known        "no sourced value"
 */
export function rangeText(r, { unit = '', digits = 0, expected = true } = {}) {
  const u = unit ? ` ${unit}` : '';
  if (!r || (!isNum(r.min) && !isNum(r.max))) return NO_SOURCED;
  if (!isNum(r.min)) return `at most ${fmtNum(r.max, digits)}${u} (upper bound only)`;
  if (!isNum(r.max)) return `at least ${fmtNum(r.min, digits)}${u}`;
  const a = fmtNum(r.min, digits);
  const b = fmtNum(r.max, digits);
  // A dash between negative figures reads as a double minus, so those ranges use "to".
  const body = a === b ? `${a}${u}` : r.min < 0 || r.max < 0 ? `${a} to ${b}${u}` : `${a}${DASH}${b}${u}`;
  return expected && isNum(r.expected) && a !== b ? `${body} (expected ${fmtNum(r.expected, digits)})` : body;
}

/** One end of a range for a table cell. */
export const cellText = (v, digits = 0) => (isNum(v) ? fmtNum(v, digits) : NO_SOURCED);

/** Minutes as "3 h 20 min", signed in words for margins ("2 h 10 min before", "0 h 35 min after"). */
export function fmtMinutes(min) {
  if (!isNum(min)) return NO_SOURCED;
  const m = Math.round(Math.abs(min));
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
}
export function marginWords(min, { before = 'before', after = 'after' } = {}) {
  if (!isNum(min)) return NO_SOURCED;
  return `${fmtMinutes(min)} ${min < 0 ? after : before}`;
}

// ---------------------------------------------------------------------------------------------
// Plans
// ---------------------------------------------------------------------------------------------

/**
 * The template of a route as a new plan. seasonYear: the start date is set so that the summit day
 * falls in the middle of the route's listed main season of that year. It stays a placeholder, and
 * the template keeps the date so that it can be told from one the user entered.
 */
export function newPlan(route, peak = null, { seasonYear = null, startDate = null } = {}) {
  let plan = templatePlan(route, peak);
  const at = startDate ?? placeholderStart(route, summitDays(plan, route)[0], seasonYear);
  if (at) plan = { ...plan, startDate: at, template: { ...plan.template, placeholders: plan.template.placeholders.map((t) => (t.startsWith('startDate') ? `startDate (${at} is a placeholder set from the listed season)` : t)), startDate: at } };
  // A route without a stated offset starts on the top bar's clock convention; offsetInfo says so.
  const info = offsetInfo(plan, route, peak);
  return info.source === 'none' && info.convention ? { ...plan, utcOffsetMinutes: info.convention.minutes } : plan;
}

/** Sets the plan's own UTC offset, or removes it (null) so the route's is used. */
export function setOffset(plan, minutes) {
  const { utcOffsetMinutes, ...rest } = plan;
  return Number.isInteger(minutes) ? { ...rest, utcOffsetMinutes: minutes } : rest;
}

const text = (v, fallback = '') => (typeof v === 'string' ? v : fallback);

/**
 * A plan made safe for the editor: the right containers and text where text is shown. Values are
 * not corrected: validatePlan reports what is wrong with them. Throws TypeError when the input is
 * not plan-shaped at all (no itinerary list or no team list).
 */
export function normalisePlan(raw, route) {
  if (!isObj(raw)) throw new TypeError('not a plan: expected an object');
  if (!Array.isArray(raw.itinerary)) throw new TypeError('not a plan: no itinerary list');
  if (!Array.isArray(raw.team)) throw new TypeError('not a plan: no team list');
  const rawRoute = isObj(raw.route) ? raw.route.id : raw.route;
  const plan = {
    route: typeof rawRoute === 'string' ? rawRoute : route.id,
    peak: route.peakId,
    startDate: text(raw.startDate),
    ...(Number.isInteger(raw.utcOffsetMinutes) ? { utcOffsetMinutes: raw.utcOffsetMinutes } : {}),
    itinerary: raw.itinerary.map((e) => {
      const o = isObj(e) ? e : {};
      return {
        sleepWaypointId: text(o.sleepWaypointId),
        ...(typeof o.highWaypointId === 'string' && o.highWaypointId ? { highWaypointId: o.highWaypointId } : {}),
        note: text(o.note),
      };
    }),
    summitPush: isObj(raw.summitPush) ? {
      fromWaypointId: text(raw.summitPush.fromWaypointId),
      startTimeLocal: text(raw.summitPush.startTimeLocal),
      turnaroundTimeLocal: typeof raw.summitPush.turnaroundTimeLocal === 'string' && raw.summitPush.turnaroundTimeLocal ? raw.summitPush.turnaroundTimeLocal : null,
      dayIndex: Number.isInteger(raw.summitPush.dayIndex) ? raw.summitPush.dayIndex : 0,
    } : null,
    team: raw.team.map((m, i) => {
      const o = isObj(m) ? m : {};
      const ox = isObj(o.oxygen) ? o.oxygen : null;
      return {
        id: text(o.id, `member-${i + 1}`),
        label: text(o.label, `Member ${i + 1}`),
        residenceAltM: isNum(o.residenceAltM) ? o.residenceAltM : null,
        priorAcclimatisation: text(o.priorAcclimatisation, 'none'),
        oxygen: ox ? {
          bottles: (Array.isArray(ox.bottles) ? ox.bottles : []).map((b) => ({ litres: isObj(b) && isNum(b.litres) ? b.litres : null })),
          flowLpmClimb: isNum(ox.flowLpmClimb) ? ox.flowLpmClimb : null,
          flowLpmSleep: isNum(ox.flowLpmSleep) ? ox.flowLpmSleep : null,
          startAtWaypointId: text(ox.startAtWaypointId),
        } : null,
      };
    }),
  };
  if (isObj(raw.options)) {
    const options = {};
    if (isObj(raw.options.assumedVerticalRateMPerHour)) options.assumedVerticalRateMPerHour = raw.options.assumedVerticalRateMPerHour;
    if (isObj(raw.options.paceScaling)) options.paceScaling = raw.options.paceScaling;
    if (Object.keys(options).length) plan.options = options;
  }
  if (isObj(raw.template)) plan.template = raw.template;
  return plan;
}

const summitId = (route) => route.waypoints[route.waypoints.length - 1].id;

/** Days whose high point is the summit. */
export function summitDays(plan, route) {
  const top = summitId(route);
  return plan.itinerary.map((e, i) => (e.highWaypointId === top ? i : -1)).filter((i) => i >= 0);
}

/** Where the push in the plan sits: { summitDay, eveningStart }, or null when it matches no summit day. */
export function summitDayOf(plan, route) {
  const sp = plan.summitPush;
  if (!sp || !Number.isInteger(sp.dayIndex)) return null;
  const top = summitId(route);
  const tops = (i) => i >= 0 && i < plan.itinerary.length && plan.itinerary[i].highWaypointId === top;
  if (tops(sp.dayIndex)) return { summitDay: sp.dayIndex, eveningStart: false };
  if (tops(sp.dayIndex + 1)) return { summitDay: sp.dayIndex + 1, eveningStart: true };
  return null;
}

/**
 * The summitPush object for a summit day. The starting waypoint is not a free choice: the
 * simulator requires the sleeping point of the night before the summit day, so it is derived.
 */
export function pushFor(plan, { summitDay, eveningStart = false, startTimeLocal, turnaroundTimeLocal = null }) {
  const evening = eveningStart && summitDay > 0;
  return {
    fromWaypointId: plan.itinerary[Math.max(0, summitDay - 1)]?.sleepWaypointId ?? '',
    startTimeLocal,
    turnaroundTimeLocal: turnaroundTimeLocal || null,
    dayIndex: evening ? summitDay - 1 : summitDay,
  };
}

/** Changes push fields; day and starting point are re-derived so the plan stays consistent. */
export function setPush(plan, route, patch) {
  if (patch === null) return { ...plan, summitPush: null };
  const cur = summitDayOf(plan, route);
  const sp = plan.summitPush ?? { startTimeLocal: '00:00', turnaroundTimeLocal: null };
  const summitDay = patch.summitDay ?? cur?.summitDay ?? summitDays(plan, route)[0];
  if (!Number.isInteger(summitDay)) return plan;
  return {
    ...plan,
    summitPush: pushFor(plan, {
      summitDay,
      eveningStart: patch.eveningStart ?? cur?.eveningStart ?? false,
      startTimeLocal: patch.startTimeLocal ?? sp.startTimeLocal,
      turnaroundTimeLocal: patch.turnaroundTimeLocal !== undefined ? patch.turnaroundTimeLocal : sp.turnaroundTimeLocal,
    }),
  };
}

// Once the itinerary is edited it is no longer the mechanical template, and the label says so.
const editedTemplate = (t) => (isObj(t) ? { ...t, isTemplate: false, edited: true } : t);

// Applies an itinerary change and moves the summit push with the day it belonged to.
function withItinerary(plan, route, itinerary, mapIndex) {
  const next = { ...plan, itinerary, ...(plan.template ? { template: editedTemplate(plan.template) } : {}) };
  const sp = plan.summitPush;
  if (!sp) return next;
  const clamp = (i) => Math.min(Math.max(0, i), Math.max(0, itinerary.length - 1));
  const cur = summitDayOf(plan, route);
  const s = cur ? mapIndex(cur.summitDay) : null;
  if (s === null) return { ...next, summitPush: { ...sp, dayIndex: clamp(mapIndex(sp.dayIndex) ?? sp.dayIndex) } };
  return { ...next, summitPush: pushFor(next, { summitDay: s, eveningStart: cur.eveningStart, startTimeLocal: sp.startTimeLocal, turnaroundTimeLocal: sp.turnaroundTimeLocal }) };
}

export function setNight(plan, route, i, patch) {
  if (i < 0 || i >= plan.itinerary.length) return plan;
  const itinerary = plan.itinerary.map((e, k) => {
    if (k !== i) return e;
    const n = { ...e, ...patch };
    if (!n.highWaypointId) delete n.highWaypointId;
    return n;
  });
  // A note is a comment on the night, not a change to the itinerary.
  if (Object.keys(patch).every((k) => k === 'note')) return { ...plan, itinerary };
  return withItinerary(plan, route, itinerary, (k) => k);
}

/** Adds a night after index i (i = -1 adds at the start). It repeats the sleeping point next to it. */
export function addNight(plan, route, i) {
  const src = plan.itinerary[Math.max(0, Math.min(i, plan.itinerary.length - 1))];
  const entry = { sleepWaypointId: src?.sleepWaypointId ?? route.waypoints[0].id, note: '' };
  const itinerary = [...plan.itinerary.slice(0, i + 1), entry, ...plan.itinerary.slice(i + 1)];
  return withItinerary(plan, route, itinerary, (k) => (k > i ? k + 1 : k));
}

export function removeNight(plan, route, i) {
  if (plan.itinerary.length <= 1 || i < 0 || i >= plan.itinerary.length) return plan;
  const itinerary = plan.itinerary.filter((_, k) => k !== i);
  return withItinerary(plan, route, itinerary, (k) => (k === i ? null : k > i ? k - 1 : k));
}

/** Moves night i one place earlier (delta -1) or later (+1). */
export function moveNight(plan, route, i, delta) {
  const j = i + delta;
  if (i < 0 || j < 0 || i >= plan.itinerary.length || j >= plan.itinerary.length) return plan;
  const itinerary = plan.itinerary.slice();
  [itinerary[i], itinerary[j]] = [itinerary[j], itinerary[i]];
  return withItinerary(plan, route, itinerary, (k) => (k === i ? j : k === j ? i : k));
}

// ---------- team ----------

function nextMemberId(team) {
  const ids = new Set(team.map((m) => m.id));
  let n = team.length + 1;
  while (ids.has(`member-${n}`)) n++;
  return n;
}

export function addMember(plan) {
  const n = nextMemberId(plan.team);
  return { ...plan, team: [...plan.team, { id: `member-${n}`, label: `Member ${n}`, residenceAltM: 0, priorAcclimatisation: 'none', oxygen: null }] };
}

export function removeMember(plan, i) {
  if (plan.team.length <= 1) return plan;
  return { ...plan, team: plan.team.filter((_, k) => k !== i) };
}

export function setMember(plan, i, patch) {
  return { ...plan, team: plan.team.map((m, k) => (k === i ? { ...m, ...patch } : m)) };
}

/**
 * The empty form for a member who starts using oxygen: one bottle and two flows with nothing in them, so that
 * the plan asks for them and cannot be simulated until they are entered. Only the starting place is filled in,
 * with the highest camp below the summit.
 */
export function oxygenPlaceholder(route) {
  const wps = route.waypoints;
  let start = wps[0].id;
  for (let i = 0; i < wps.length - 1; i++) if (wps[i].kind === 'camp' || wps[i].kind === 'basecamp') start = wps[i].id;
  return { bottles: [{ litres: null }], flowLpmClimb: null, flowLpmSleep: null, startAtWaypointId: start };
}

export function setOxygen(plan, i, patch, route) {
  return setMember(plan, i, { oxygen: patch === null ? null : { ...(plan.team[i].oxygen ?? oxygenPlaceholder(route)), ...patch } });
}

export function setBottle(plan, i, j, litres) {
  const ox = plan.team[i].oxygen;
  if (!ox) return plan;
  return setOxygen(plan, i, { bottles: ox.bottles.map((b, k) => (k === j ? { litres } : b)) });
}

export function addBottle(plan, i) {
  const ox = plan.team[i].oxygen;
  if (!ox) return plan;
  const last = ox.bottles[ox.bottles.length - 1];
  return setOxygen(plan, i, { bottles: [...ox.bottles, { litres: last?.litres ?? null }] });
}

export function removeBottle(plan, i, j) {
  const ox = plan.team[i].oxygen;
  if (!ox || ox.bottles.length <= 1) return plan;
  return setOxygen(plan, i, { bottles: ox.bottles.filter((_, k) => k !== j) });
}

// ---------- optional assumptions ----------

/** Turns an optional assumption on (with the given {min,max} pairs) or off (value null). */
export function setOption(plan, key, value) {
  const options = { ...(plan.options ?? {}) };
  if (value === null) delete options[key]; else options[key] = value;
  const next = { ...plan };
  if (Object.keys(options).length) next.options = options; else delete next.options;
  return next;
}

// ---------- template state ----------

/** Template values that are still in the plan untouched; each is a form placeholder, not a choice. */
export function openPlaceholders(plan, route = null) {
  if (!isObj(plan.template)) return [];
  const out = [];
  if (plan.template.isTemplate === true) out.push('The itinerary is the unedited template: one camp higher per rotation, built mechanically from the route\u2019s camps.');
  if (plan.startDate === TEMPLATE_PLACEHOLDER_START_DATE) out.push(`Start date ${fmtDateText(plan.startDate)} is a form placeholder, not a season.${route && !seasonOf(route) ? ` ${placeholderText(route)}` : ''}`);
  else if (route && plan.template.startDate && plan.startDate === plan.template.startDate) out.push(`Start date ${fmtDateText(plan.startDate)} is a placeholder. ${placeholderText(route)}`);
  if (plan.summitPush && plan.summitPush.startTimeLocal === '00:00') out.push('Push start 00:00 is a form placeholder, not a sourced start time.');
  if (plan.summitPush && !plan.summitPush.turnaroundTimeLocal) out.push('No turnaround time is entered. The turnaround is your own figure.');
  const m = plan.team[0];
  if (plan.team.length === 1 && m.residenceAltM === 0 && m.priorAcclimatisation === 'none' && !m.oxygen && /template/i.test(m.label ?? '')) {
    out.push('The team is the template\u2019s single member: sea-level residence, no prior acclimatisation, no oxygen.');
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Validation and running
// ---------------------------------------------------------------------------------------------

const PATH_LABELS = [
  [/^itinerary\[(\d+)\]\.sleepWaypointId$/, (m) => `Night ${Number(m[1]) + 1}, sleeping point`],
  [/^itinerary\[(\d+)\]\.highWaypointId$/, (m) => `Night ${Number(m[1]) + 1}, high point`],
  [/^itinerary\[(\d+)\]/, (m) => `Night ${Number(m[1]) + 1}`],
  [/^itinerary$/, () => 'Itinerary'],
  [/^summitPush\.startTimeLocal$/, () => 'Summit push, start time'],
  [/^summitPush\.turnaroundTimeLocal$/, () => 'Summit push, turnaround time'],
  [/^summitPush/, () => 'Summit push'],
  [/^startDate$/, () => 'Start date'],
  [/^utcOffsetMinutes$/, () => 'UTC offset'],
  [/^thresholdKmh$/, () => 'Wind limit'],
  [/^options\.assumedVerticalRateMPerHour/, () => 'Optional assumption, vertical rate'],
  [/^options\.paceScaling/, () => 'Optional assumption, pace scaling'],
  [/^route$/, () => 'Route'],
  [/^peak$/, () => 'Peak'],
];
const TEAM_FIELDS = {
  id: 'id', label: 'name', residenceAltM: 'residence altitude', priorAcclimatisation: 'acclimatisation background',
  'oxygen.flowLpmClimb': 'oxygen flow while climbing', 'oxygen.flowLpmSleep': 'oxygen flow while sleeping',
  'oxygen.startAtWaypointId': 'oxygen starting point', 'oxygen.bottles': 'oxygen bottles', oxygen: 'oxygen',
};

/** validatePlan problems with a place name a person can find on the form: { path, where, message }. */
export function describeProblems(plan, route) {
  return validatePlan(plan, route).map(({ path, message }) => {
    let where = null;
    const team = /^team\[(\d+)\](?:\.(.+))?$/.exec(path);
    if (team) {
      const m = plan.team?.[Number(team[1])];
      const name = (isObj(m) && typeof m.label === 'string' && m.label) || `Member ${Number(team[1]) + 1}`;
      const bottle = /^oxygen\.bottles\[(\d+)\]/.exec(team[2] ?? '');
      where = bottle ? `${name}, oxygen bottle ${Number(bottle[1]) + 1}` : `${name}${team[2] ? `, ${TEAM_FIELDS[team[2]] ?? team[2]}` : ''}`;
    } else if (path === 'team') where = 'Team';
    else for (const [re, fn] of PATH_LABELS) { const m = re.exec(path); if (m) { where = fn(m); break; } }
    return {
      path, where: where ?? path,
      message: message.replace(/itinerary\[(\d+)\]/g, (_, n) => `night ${Number(n) + 1}`).replace(/^expected /, 'Expected '),
    };
  });
}

/**
 * The plan as the simulator takes it: this view's plan plus the forecast and wind limit held in
 * the store. A series that is not a parsed core/weather.js series is left out, not passed on.
 */
export function planForRun(plan, { weatherSeries = null, thresholdKmh = null, thresholdIsSample = false } = {}) {
  const out = { ...plan };
  delete out.weatherSeries;
  delete out.thresholdKmh;
  delete out.thresholdIsSample;
  if (isObj(weatherSeries) && Array.isArray(weatherSeries.times) && isObj(weatherSeries.models)) out.weatherSeries = weatherSeries;
  if (isNum(thresholdKmh) && thresholdKmh >= 0) { out.thresholdKmh = thresholdKmh; if (thresholdIsSample) out.thresholdIsSample = true; }
  return out;
}

/** Runs the simulator: { ok: true, result } or { ok: false, problems } with place names. */
export function runPlan(plan, { route, peak = null, weatherSeries = null, thresholdKmh = null, thresholdIsSample = false } = {}) {
  const input = planForRun(plan, { weatherSeries, thresholdKmh, thresholdIsSample });
  const problems = describeProblems(input, route);
  if (problems.length) return { ok: false, problems };
  try {
    return { ok: true, result: simulatePlan(input, { route, peak }) };
  } catch (err) {
    if (Array.isArray(err?.problems)) return { ok: false, problems: describeProblems(input, route) };
    return { ok: false, problems: [{ path: 'plan', where: 'Simulation', message: String(err?.message ?? err) }] };
  }
}

// core writes model identifiers; the page shows their names.
const withNames = (note) => (typeof note === 'string' ? note.replace(/\b[a-z0-9]+(?:_[a-z0-9]+)+\b/g, modelName) : note);

/** comparePlans for two results, with each row's ranges as text. No row says which plan is better. */
export function compareRows(resultA, resultB) {
  const c = comparePlans(resultA, resultB);
  const label = (r, id) => { const m = r.team.find((t) => t.memberId === id); return m?.label || id; };
  const digits = { h: 1, m: 0, min: 0, 'km/h': 0, C: 0, L: 0, nights: 0, count: 0 };
  const unit = { C: '\u00b0C', count: '', nights: '' };
  // A side without a figure says why: only a gap in the route data is "no sourced value".
  const cell = (row, v, side) => {
    if (row.missing[side]) return row.missingReason[side] === NO_SOURCED ? NO_SOURCED : `none: ${row.missingReason[side]}`;
    const one = row.singleFigure[side] ? ` (${SINGLE_FIGURE})` : '';
    if (row.unit === 'min') {
      if (!isNum(v.min) || !isNum(v.max)) return NO_SOURCED;
      return `${v.min === v.max ? marginWords(v.min) : `${marginWords(v.min)} to ${marginWords(v.max)}`}${one}`;
    }
    return `${rangeText(v, { unit: unit[row.unit] ?? row.unit, digits: digits[row.unit] ?? 0 })}${one}`;
  };
  const overlapWords = (row) => (row.rangesOverlap !== null ? (row.rangesOverlap ? 'ranges overlap' : 'ranges do not overlap')
    : row.missing.a || row.missing.b ? 'not comparable: a figure is missing'
      : row.kind === 'count' ? `not ranges: ${row.countsEqual ? 'the same count' : 'different counts'}`
        : `not comparable as ranges: ${row.notComparableReason}`);
  return {
    label: c.label, note: c.note, statements: c.statements, a: c.a, b: c.b,
    rows: c.rows.map((row) => ({
      metric: row.metric,
      label: row.label,
      member: row.memberId === null ? null : (label(resultA, row.memberId) === row.memberId ? label(resultB, row.memberId) : label(resultA, row.memberId)),
      a: cell(row, row.a, 'a'),
      b: cell(row, row.b, 'b'),
      noteA: withNames(row.note.a), noteB: withNames(row.note.b),
      overlap: overlapWords(row),
    })),
  };
}

// ---------------------------------------------------------------------------------------------
// Variants, storage and files
// ---------------------------------------------------------------------------------------------

export function uniqueName(base, names) {
  const taken = new Set(names);
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

/** A copy of a variant under a new name; null when three variants are already open. */
export function duplicateVariant(variants, index) {
  if (variants.length >= MAX_VARIANTS || !variants[index]) return null;
  const src = variants[index];
  return { name: uniqueName(`${src.name} copy`, variants.map((v) => v.name)), plan: JSON.parse(JSON.stringify(src.plan)) };
}

// The stored form never holds the forecast or the route object: ids and the user's entries only.
export const storedPlan = (plan) => {
  const { weatherSeries, thresholdKmh, thresholdIsSample, ...rest } = plan;
  return { ...rest, route: isObj(rest.route) ? rest.route.id : rest.route, peak: isObj(rest.peak) ? rest.peak.id : rest.peak };
};

/** Reads the stored variants for a route. Anything unreadable is dropped and counted, never thrown. */
export function readStored(storage, route) {
  const empty = { variants: [], active: 0, dropped: 0, error: null };
  let raw = null;
  try { raw = storage?.getItem(STORAGE_KEY) ?? null; } catch (err) { return { ...empty, error: `Local storage could not be read (${err?.message ?? err}).` }; }
  if (raw === null) return empty;
  let data;
  try { data = JSON.parse(raw); } catch { return { ...empty, error: 'The plans kept in this browser could not be read and were ignored.' }; }
  const entry = isObj(data) && isObj(data.routes) ? data.routes[route.id] : null;
  if (!isObj(entry) || !Array.isArray(entry.variants)) return empty;
  const variants = [];
  let dropped = 0;
  for (const v of entry.variants.slice(0, MAX_VARIANTS)) {
    try {
      variants.push({ name: text(v?.name, `Plan ${variants.length + 1}`).slice(0, 60) || `Plan ${variants.length + 1}`, plan: normalisePlan(v?.plan, route) });
    } catch { dropped++; }
  }
  dropped += Math.max(0, entry.variants.length - MAX_VARIANTS);
  const active = Number.isInteger(entry.active) && entry.active >= 0 && entry.active < variants.length ? entry.active : 0;
  return { variants, active, dropped, error: null };
}

/** The variants kept for every route the tool has: { routeId: { variants, active } }. */
export function readAllStored(storage, routes) {
  return Object.fromEntries(Object.values(routes).map((r) => [r.id, readStored(storage, r)]).filter(([, e]) => e.variants.length).map(([id, e]) => [id, { variants: e.variants, active: e.active }]));
}

/** Writes one route's variants, keeping the other routes' entries. Returns an error text or null. */
export function writeStored(storage, route, variants, active) {
  return writeRoutes(storage, { [route.id]: { variants, active } });
}

/** Writes several routes in one go, all or none; an entry of null takes the route out. */
export function writeRoutes(storage, entries) {
  try {
    let data = null;
    try { data = JSON.parse(storage.getItem(STORAGE_KEY)); } catch { data = null; }
    const routes = isObj(data) && isObj(data.routes) ? { ...data.routes } : {};
    for (const [id, e] of Object.entries(entries)) {
      if (e) routes[id] = { active: e.active, variants: e.variants.slice(0, MAX_VARIANTS).map((v) => ({ name: v.name, plan: storedPlan(v.plan) })) }; else delete routes[id];
    }
    storage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, routes }));
    return null;
  } catch (err) {
    return `The plans could not be kept in this browser (${err?.message ?? err}). They stay on this page until it is closed.`;
  }
}

// ---------------------------------------------------------------------------------------------
// Forecast alignment
// ---------------------------------------------------------------------------------------------

// The push as two instants: from its start to the turnaround, or to the end of the summit day without one; from
// midnight of the summit day where no start is entered.
function pushSpan(plan, cur, off) {
  const day = (i) => Date.parse(`${dayDate(plan.startDate, i)}T00:00:00Z`) - off, sp = plan.summitPush, min = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  if (!isNum(day(cur.summitDay))) return null;
  const startDay = cur.eveningStart ? cur.summitDay - 1 : cur.summitDay, started = HHMM_RE.test(sp.startTimeLocal ?? '');
  const fromMs = started ? day(startDay) + min(sp.startTimeLocal) * MIN_MS : day(cur.summitDay);
  const turn = started && HHMM_RE.test(sp.turnaroundTimeLocal ?? '') ? turnaroundReading(min(sp.startTimeLocal), min(sp.turnaroundTimeLocal), cur.eveningStart) : null;
  return { fromMs, toMs: turn ? fromMs + turn.hoursAfterStart * HOUR_MS : day(cur.summitDay + 1), toTurnaround: Boolean(turn) };
}

/**
 * How the plan reads the turnaround time that is entered: { nextDay, date, hoursAfterStart, question } or null.
 * question is set where the reading may not be what was meant: it asks, and changes nothing.
 */
export function turnaroundOf(plan, route) {
  const sp = plan.summitPush, cur = summitDayOf(plan, route);
  if (!sp || !cur || !HHMM_RE.test(sp.startTimeLocal ?? '') || !HHMM_RE.test(sp.turnaroundTimeLocal ?? '')) return null;
  const min = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const r = turnaroundReading(min(sp.startTimeLocal), min(sp.turnaroundTimeLocal), cur.eveningStart);
  const date = dayDate(plan.startDate, (cur.eveningStart ? cur.summitDay - 1 : cur.summitDay) + (r.nextDay ? 1 : 0));
  return { ...r, date, question: r.ask ? turnaroundQuestion(sp.turnaroundTimeLocal, sp.startTimeLocal, date, r.hoursAfterStart) : null };
}
const turnaroundQuestion = (turn, start, date, hours) => `The turnaround, ${turn}, is ${turn === start ? 'the same as' : 'before'} the start, ${start}. It is read as ${turn} the next day${date ? `, ${fmtDateText(date, { year: false })}` : ''}: ${Number(hours.toFixed(1))} hours after the start. Is that what you mean?`;

/**
 * Where the loaded forecast sits against the plan's summit day. alignedStartDate is the start date
 * that puts the summit day on the first local date the series covers from midnight; it is offered
 * as a way to look at the two together, not as a date to climb on.
 * coverage, knownHours and totalHours are for the push itself, from its start to the turnaround (to the end of the
 * summit day without one), counted on the hours that hold a wind figure at the summit.
 */
export function forecastAlignment(plan, route, series) {
  const times = Array.isArray(series?.timesMs) ? series.timesMs : (series?.times ?? []).map((t) => Date.parse(t));
  const ms = times.filter(isNum);
  if (!ms.length) return null;
  const off = (Number.isInteger(plan.utcOffsetMinutes) ? plan.utcOffsetMinutes : routeUtcOffsetMinutes(route) ?? 0) * MIN_MS;
  const start = Math.min(...ms);
  const end = Math.max(...ms);
  const iso = (t) => new Date(t + off).toISOString();
  const firstFull = new Date(Math.ceil((start + off) / DAY_MS) * DAY_MS).toISOString().slice(0, 10);
  const cur = summitDayOf(plan, route);
  const summitDate = cur ? dayDate(plan.startDate, cur.summitDay) : null;
  const push = cur ? pushSpan(plan, cur, off) : null, altM = typicalM(route.waypoints[route.waypoints.length - 1]);
  const wind = push && altM !== null && isObj(series.models) ? ensembleStats(Object.fromEntries(Object.entries(atAltitude(series, altM).models).map(([k, m]) => [k, m.windKmh]))) : null;
  const over = push ? coverageOver(times, wind ? (i) => wind.count[i] > 0 : () => true, push.fromMs, push.toMs) : null;
  return {
    sample: series.sample === true || series.meta?.sample === true,
    startLocal: iso(start).slice(0, 16), endLocal: iso(end).slice(0, 16),
    firstFullLocalDate: firstFull,
    summitDate,
    summitDayCovered: over ? over.coverage === 'full' : null,
    coverage: over?.coverage ?? null, knownHours: over?.knownHours ?? null, totalHours: over?.totalHours ?? null,
    pushFrom: push ? { local: iso(push.fromMs) } : null, pushTo: push ? { local: iso(push.toMs) } : null, toTurnaround: push?.toTurnaround ?? null,
    // An evening start is on the day before the summit day, so that day has to be in the forecast too.
    alignedStartDate: cur ? dayDate(firstFull, (cur.eveningStart ? 1 : 0) - cur.summitDay) : null,
  };
}

// ---------------------------------------------------------------------------------------------
// Result shapes for the view
// ---------------------------------------------------------------------------------------------

/** Flag texts of a result for the given ids, in that order; ids the run did not raise are skipped. */
export function flagTexts(result, ids) {
  const by = new Map(result.flags.map((f) => [f.id, f]));
  return [...new Set(ids)].map((id) => by.get(id)).filter(Boolean);
}

export const TIER_WORDS = Object.freeze({
  1: 'Tier 1: a validated relationship or plain arithmetic',
  2: 'Tier 2: figures that can be calibrated to published group data',
  3: 'Tier 3: a design assumption or tool convention',
});

/** Tier rows of a result for the given items, with the tier in words. */
export function tierRows(result, items) {
  return items.map((item) => result.tiers.find((t) => t.item === item)).filter(Boolean)
    .map((t) => ({ item: t.item, tier: t.tier, words: TIER_WORDS[t.tier] ?? `Tier ${t.tier}`, basis: t.basis, source: t.source }));
}

/**
 * Geometry of the altitude-against-time chart. One column per itinerary day: the sleeping
 * altitude as its listed range (a filled bar with the typical figure as a line) and, where the
 * day goes higher, the high point as its listed range (an outlined bar).
 */
export function altitudeChart(result, { width = 1140, height = 320, padLeft = 58, padRight = 12, padTop = 14, padBottom = 34 } = {}) {
  const days = result.days;
  // A night at a camp with no height given has no bar: it is marked on the axis and in the summary.
  const lows = days.filter((d) => d.sleepAltM).map((d) => d.sleepAltM.min);
  const highs = days.filter((d) => d.highAltM).map((d) => d.highAltM.max);
  const bare = days.filter((d) => !d.sleepAltM).map((d) => d.index + 1);
  const yMin = Math.floor((Math.min(5500, ...lows) - 150) / 500) * 500;
  const yMax = Math.ceil((Math.max(8000, ...highs) + 150) / 500) * 500;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const dayW = plotW / days.length;
  const y = (alt) => padTop + (1 - (alt - yMin) / (yMax - yMin)) * plotH;
  const x = (i) => padLeft + i * dayW;
  const barW = Math.max(1.5, Math.min(26, dayW * 0.56));
  const every = Math.max(1, Math.ceil(days.length / Math.max(4, Math.floor(plotW / 44))));
  return {
    width, height, yMin, yMax, dayW, barW, x, y,
    plot: { left: padLeft, right: width - padRight, top: padTop, bottom: height - padBottom },
    lines: [5500, 8000].map((altM) => ({ altM, y: y(altM), label: `${fmtNum(altM)} m` })),
    yTicks: Array.from({ length: (yMax - yMin) / 500 + 1 }, (_, k) => yMin + k * 500)
      .filter((v) => (yMax - yMin > 3000 ? v % 1000 === 0 : true)).map((altM) => ({ altM, y: y(altM) })),
    xTicks: days.filter((d) => d.index % every === 0).map((d) => ({ index: d.index, x: x(d.index) + dayW / 2, label: String(d.index + 1) })),
    days: days.map((d) => {
      const cx = x(d.index) + dayW / 2;
      const band = (a) => (!a ? { none: true } : { yTop: y(a.max), yBottom: y(a.min), yTypical: y(a.typical), min: a.min, typical: a.typical, max: a.max });
      return {
        index: d.index, date: d.date, cx, isSummitDay: d.isSummitDay,
        sleep: { ...band(d.sleepAltM), name: shortName(d.sleepWaypointName) },
        high: d.highWaypointId !== d.sleepWaypointId ? { ...band(d.highAltM), name: shortName(d.highWaypointName) } : null,
      };
    }),
    sleepLine: days.map((d, i) => (!d.sleepAltM ? '' : `${i && days[i - 1].sleepAltM ? 'L' : 'M'}${(x(d.index) + dayW / 2).toFixed(1)},${y(d.sleepAltM.typical).toFixed(1)}`)).filter(Boolean).join(' '),
    summary: `Sleeping altitude and high point for each of ${days.length} days, as listed ranges. ${lows.length ? `Lowest sleeping point ${fmtNum(Math.min(...lows))} m` : 'No sleeping point has a height'}${highs.length ? `, highest point ${fmtNum(Math.max(...highs))} m` : ''}.${bare.length ? ` No height is given for the camp of night${bare.length > 1 ? 's' : ''} ${bare.join(', ')}, so nothing is drawn there.` : ''} Lines mark 5,500 m and 8,000 m. The same figures are in the table of nights.`,
  };
}

const altRangeText = (a) => (!a ? NO_HEIGHT : Math.round(a.min) === Math.round(a.max) ? `${fmtNum(a.typical)} m` : `${fmtNum(a.min)}${DASH}${fmtNum(a.max)} m (typical ${fmtNum(a.typical)})`);
const memberLabel = (result, id) => result.team.find((t) => t.memberId === id)?.label || id;

// Members who share a finding are listed together, so a team of five does not repeat each line five times.
function groupByText(result, day, pick) {
  const groups = new Map();
  for (const m of day.members) {
    for (const item of pick(m)) {
      const key = item.key;
      if (!groups.has(key)) groups.set(key, { ...item, members: [] });
      groups.get(key).members.push(memberLabel(result, m.memberId));
    }
  }
  const all = day.members.length;
  return [...groups.values()].map((g) => ({ ...g, who: g.members.length === all ? (all === 1 ? g.members[0] : 'All members') : g.members.join(', ') }));
}

/** One row per night: where, the listed altitude ranges, and the ascent-rule findings for review. */
export function nightRows(result) {
  return result.days.map((d) => {
    const gains = [...new Set(d.members.map((m) => m.ascentRule.night.gainM))];
    return {
      index: d.index, night: d.index + 1, date: d.date, isSummitDay: d.isSummitDay,
      sleepName: shortName(d.sleepWaypointName), sleepAlt: altRangeText(d.sleepAltM),
      highName: d.highWaypointId !== d.sleepWaypointId ? shortName(d.highWaypointName) : null,
      highAlt: d.highWaypointId !== d.sleepWaypointId ? altRangeText(d.highAltM) : null,
      // The first night's gain depends on where each member lives, so it can differ by member.
      gainText: gains.length === 1 ? (isNum(gains[0]) ? `${gains[0] > 0 ? '+' : gains[0] < 0 ? '\u2212' : ''}${fmtNum(Math.abs(gains[0]))} m` : d.notJudged ? DASH_LONG : 'not known: origin altitude not given')
        : 'differs by member',
      findings: groupByText(result, d, (m) => m.ascentRule.findings.map((f) => ({ key: `${f.rule}|${f.detail}`, rule: f.rule, detail: f.detail, reascent: f.reascent }))),
      // The night, or its gain, that cannot be judged for want of a height, in words with the name of the camp.
      notJudged: d.notJudged ?? null,
      unchecked: d.notJudged ? [] : groupByText(result, d, (m) => m.ascentRule.unchecked.map((u) => ({ key: u.reason, reason: u.reason }))),
      overruns: d.overrunsDay.atLongest
        ? `The day\u2019s moves run past midnight ${d.overrunsDay.atShortest ? 'even at the shortest listed durations' : d.overrunsDay.atExpected ? 'at the midpoint and longest listed durations' : 'at the longest listed durations'}.`
        : null,
      schematic: d.exposureBasis.startsWith('schematic'),
    };
  });
}

/** Per member: the figures at the end of the plan and the day-by-day series behind them. */
export function memberRows(result) {
  const off = result.utcOffsetMinutes * MIN_MS;
  const dayEnd = result.days.map((d) => Date.parse(`${d.date}T00:00:00Z`) + DAY_MS - off);
  return result.team.map((t, k) => {
    const s = result.summary.members[k];
    const per = result.days.map((d) => d.members[k]);
    const col = (pick) => ({ min: per.map((m) => pick(m)?.min ?? null), expected: per.map((m) => pick(m)?.expected ?? null), max: per.map((m) => pick(m)?.max ?? null) });
    const last = per[per.length - 1];
    const map = t.priorAcclimatisation.mappedTo;
    return {
      memberId: t.memberId, label: t.label || t.memberId,
      residenceAltM: t.residenceAltM,
      prior: t.priorAcclimatisation.input,
      priorText: t.priorAcclimatisation.input === 'none'
        ? `Background "none": the model starts at the residence altitude, ${fmtNum(t.residenceAltM)} m.`
        : `Background "${t.priorAcclimatisation.input}": counted as ${map.assumedDaysAtFirstNightAltitude} days already spent at the first night\u2019s altitude (${altRangeText(map.firstNightAltM)}). The day count is a tool convention with no source.`,
      acclimatisedEnd: s.acclimatisedAltAtEndM,
      hoursAbove8000: s.hoursAbove8000M, hoursAbove5500: s.hoursAbove5500M,
      // Set where a leg without a sourced duration puts a placeholder into the hour counters.
      exposureNote: result.summary.exposure?.note ?? null,
      runningNote: result.summary.runningFiguresNote ?? null,
      breachCount: s.ascentRuleBreachCount, wmsBreachCount: s.wmsBreachCount,
      uncheckedCount: new Set(t.ascentProfile.unchecked.map((u) => u.index)).size,
      averageGain: t.ascentProfile.averageGainPerNightAbove3000M,
      oxygen: t.oxygen ? {
        litresTotal: t.oxygen.litresTotal, bottles: t.oxygen.bottles.length,
        flowLpmClimb: t.oxygen.flowLpmClimb, flowLpmSleep: t.oxygen.flowLpmSleep, startAtWaypointId: t.oxygen.startAtWaypointId,
        remainingEnd: s.oxygenLitresRemainingAtEnd, flowEntered: s.oxygenFlowEntered,
        upperBoundOnly: last.oxygen?.upperBoundOnly === true,
        depletedLatest: last.oxygen?.depletedAt?.latest ?? null,
        depletedEarliest: last.oxygen?.depletedAt?.earliest ?? null,
        rangeBasis: last.oxygen?.rangeBasis ?? null,
        depletedBasis: last.oxygen?.depletedAtBasis ?? null,
        roundTripMargin: s.oxygenRoundTripMarginLitres,
      } : null,
      series: {
        timesMs: dayEnd,
        acclimatised: col((m) => m.acclimatisation.acclimatisedAltM),
        sleepTypical: result.days.map((d) => d.sleepAltM?.typical ?? null),
        oxygen: t.oxygen ? col((m) => m.oxygen?.litresRemaining) : null,
      },
    };
  });
}

const SOURCE_WORDS = {
  route: 'route data', 'assumed-vertical-rate': 'your vertical rate (an assumption)',
};

/** The summit day as rows for the leg table and the facts around it; null when no push is entered. */
export function summitModel(result, route) {
  const sd = result.summitDay;
  if (!sd) return null;
  const name = (id) => shortName(route.waypoints.find((w) => w.id === id)?.name ?? id);
  // single: one listed figure, shown once and marked; the three columns would read as an exact range.
  const hoursCells = (h) => (h ? { min: cellText(h.min, 1), expected: cellText(h.expected, 1), max: cellText(h.max, 1), single: h.min === h.max } : { min: NO_SOURCED, expected: NO_SOURCED, max: NO_SOURCED, single: false });
  const stampCells = (a) => (a ? { earliest: fmtStamp(a.earliest), expected: fmtStamp(a.expected), latest: fmtStamp(a.latest), single: a.earliest.utc === a.latest.utc } : null);
  const span = (r, words) => (r.min === r.max ? `${words(r.min)} (${SINGLE_FIGURE})` : `${words(r.min)} to ${words(r.max)}`);
  const leg = (l, part, arrival) => ({
    part, key: `${part}:${l.fromWaypointId}:${l.toWaypointId}`,
    from: name(l.fromWaypointId), to: name(l.toWaypointId),
    hours: hoursCells(l.hours), known: Boolean(l.hours),
    arrival: stampCells(arrival),
    source: l.hours ? `${SOURCE_WORDS[l.hoursSource] ?? l.hoursSource}${l.singleFigure ? ': one listed figure, spread not known' : ''}${l.paceScaled ? ', scaled by your pace factor' : ''}` : NO_SOURCED,
  });
  const sunset = { before: 'before sunset', after: 'after sunset' };
  const turn = { before: 'before the turnaround time', after: 'after the turnaround time' };
  const rows = [
    ...sd.ascent.legs.map((l) => leg(l, 'ascent', l.arrival)),
    { part: 'ascent-total', key: 'ascent-total', from: name(sd.fromWaypointId), to: name(sd.summitWaypointId), hours: hoursCells(sd.ascent.totalHours), known: sd.ascent.complete, arrival: stampCells(sd.arrival), source: sd.ascent.complete ? 'sum of the legs' : `not summed: ${sd.ascent.missingLegs.length} leg${sd.ascent.missingLegs.length === 1 ? '' : 's'} without a duration` },
    ...sd.descent.legs.map((l) => leg(l, 'descent', null)),
    ...(sd.descent.legs.length ? [{ part: 'descent-total', key: 'descent-total', from: name(sd.summitWaypointId), to: name(sd.descent.toWaypointId), hours: hoursCells(sd.descent.totalHours), known: sd.descent.complete, arrival: stampCells(sd.descent.back), source: sd.descent.complete ? 'sum of the legs' : `not summed: ${sd.descent.missingLegs.length} leg${sd.descent.missingLegs.length === 1 ? '' : 's'} without a duration` }] : []),
  ];
  const m = sd.turnaroundMarginMinutes;
  const after = sd.arrivalAfterTurnaround;
  return {
    date: result.days[sd.dayIndex].date,
    fromName: name(sd.fromWaypointId), returnName: name(sd.returnWaypointId),
    start: fmtStamp(sd.start), eveningStart: sd.eveningStart,
    turnaround: sd.turnaround ? fmtStamp(sd.turnaround) : null,
    // Beside the margin when the turnaround is not on the day the push starts.
    turnaroundNextDay: sd.turnaround?.nextDay === true,
    turnaroundQuestion: sd.turnaround?.ask ? turnaroundQuestion(sd.turnaround.local.slice(11, 16), sd.start.local.slice(11, 16), sd.turnaround.local, sd.turnaround.hoursAfterStart) : null,
    rows,
    singleFigureLegs: [...sd.ascent.singleFigureLegs, ...sd.descent.singleFigureLegs].map((t) => t.split(' to ').map(name).join(' to ')),
    margin: m ? {
      single: m.min === m.max,
      text: m.min === m.max ? marginWords(m.min) : `${marginWords(m.min)} to ${marginWords(m.max)}`,
      expected: marginWords(m.expected),
      min: m.min, expectedMin: m.expected, max: m.max,
      // Plain facts from comparing two times at each end of the range.
      facts: m.min === m.max ? [
        `The route data lists one figure for this ascent, so this is one figure and not a range: the arrival is ${marginWords(m.min, turn)}. The spread is not known.`,
      ] : [
        `With the shortest listed durations the arrival is ${marginWords(m.max, turn)}.`,
        `With the longest listed durations the arrival is ${marginWords(m.min, turn)}.`,
      ],
      anyAfter: after ? after.atLatest : null,
    } : null,
    marginNote: sd.turnaroundMarginNote,
    impliedDescent: sd.descent.impliedByRoundTripHours ? rangeText(sd.descent.impliedByRoundTripHours, { unit: 'h', digits: 1 }) : null,
    routeText: sd.routeText,
    daylight: {
      sunrise: sd.daylight.sunriseLocal, sunset: sd.daylight.sunsetLocal,
      // Why no sunrise or sunset is shown, where that is so.
      none: sd.daylight.sunriseLocal && sd.daylight.sunsetLocal ? null
        : sd.daylight.withheld ? `withheld: ${sd.daylight.withheldReason}`
          : 'the sun does not both rise and set on a flat horizon within this local day',
      withheld: sd.daylight.withheld === true,
      startBeforeSunrise: isNum(sd.daylight.startBeforeSunriseMinutes) ? marginWords(sd.daylight.startBeforeSunriseMinutes, { before: 'before sunrise', after: 'after sunrise' }) : null,
      back: sd.daylight.backBeforeSunsetMinutes ? span(sd.daylight.backBeforeSunsetMinutes, (v) => marginWords(v, sunset)) : null,
      summitArrival: sd.daylight.summitArrivalBeforeSunsetMinutes ? span(sd.daylight.summitArrivalBeforeSunsetMinutes, (v) => marginWords(v, sunset)) : null,
      // What stands in for a comparison with sunset that cannot be made.
      noComparison: sd.daylight.withheld ? `withheld: ${sd.daylight.withheldReason}` : null,
    },
    members: sd.members.map((mem) => ({
      memberId: mem.memberId, label: memberLabel(result, mem.memberId),
      oxygen: mem.oxygen ? {
        noFlow: !(mem.oxygen.flowLpmClimb > 0),
        atStart: rangeText(mem.oxygen.litresAtPushStart, { unit: 'L' }),
        required: rangeText(mem.oxygen.litresRequired.roundTrip, { unit: 'L' }),
        requiredAscent: rangeText(mem.oxygen.litresRequired.ascent, { unit: 'L' }),
        margin: rangeText(mem.oxygen.litresMargin.roundTrip, { unit: 'L' }),
        marginAscent: rangeText(mem.oxygen.litresMargin.ascentOnly, { unit: 'L' }),
        flowLpmClimb: mem.oxygen.flowLpmClimb,
        missing: [...mem.oxygen.missingLegs.ascent, ...mem.oxygen.missingLegs.descent],
        note: mem.oxygen.note,
      } : null,
    })),
    weather: sd.weather, weatherNote: sd.weatherNote,
  };
}

// ---------------------------------------------------------------------------------------------
// Playback of the planned summit day
// ---------------------------------------------------------------------------------------------

export const PLAYBACK_STEP_MINUTES = 10;
const RUNS = Object.freeze([
  { id: 'min', label: 'min', words: 'shortest listed durations' },
  { id: 'expected', label: 'mid', words: 'midpoint durations' },
  { id: 'max', label: 'max', words: 'longest listed durations' },
]);

/**
 * Timelines of the planned summit day, one for each end of the duration ranges and one for the
 * midpoints. A leg without a duration ends the timeline: nothing is placed beyond it.
 * Returns null when no push is entered.
 */
export function playbackModel(result, route, peak, placement = null) {
  const sd = result.summitDay;
  if (!sd) return null;
  const poly = routePolylineKm(route, peak);
  // placement (core/routes.js routePlacement): a waypoint that is not placed on the terrain
  // gives no planned position, and nothing is placed on a leg that has no line.
  const usable = placement && placement.waypoints?.length === poly.length ? placement : null;
  const at = new Map(poly.map((p, index) => [p.id, { ...p, index, placed: usable ? usable.waypoints[index].placed : true, reason: usable ? usable.waypoints[index].reason : null }]));
  const startMs = Date.parse(sd.start.utc);
  const legs = [...sd.ascent.legs, ...sd.descent.legs];
  const runFor = (run) => {
    const knots = [{ tMs: startMs, id: sd.fromWaypointId }];
    let t = startMs;
    let stoppedBefore = null;
    for (const l of legs) {
      if (!l.hours || !isNum(l.hours[run.id])) { stoppedBefore = l; break; }
      t += l.hours[run.id] * HOUR_MS;
      knots.push({ tMs: t, id: l.toWaypointId, direction: l.direction });
    }
    return { ...run, knots, complete: stoppedBefore === null, stoppedBefore: stoppedBefore ? { fromWaypointId: stoppedBefore.fromWaypointId, toWaypointId: stoppedBefore.toWaypointId } : null };
  };
  const all = RUNS.map((run) => runFor(run));
  // Single listed figures give three identical timelines: one marker then, said to be one figure.
  const same = all.every((r) => r.knots.length === all[0].knots.length && r.knots.every((k, i) => k.tMs === all[0].knots[i].tMs));
  const runs = same && all[0].knots.length > 1 ? [{ ...all[0], id: 'expected', label: 'one', words: 'single listed figures, spread not known' }] : all;
  const endMs = Math.max(...runs.map((r) => r.knots[r.knots.length - 1].tMs));
  const stopped = runs[0].stoppedBefore;
  const name = (id) => shortName(at.get(id)?.name ?? id);
  return {
    startMs, endMs, stepMs: PLAYBACK_STEP_MINUTES * MIN_MS,
    utcOffsetMinutes: result.utcOffsetMinutes,
    playable: endMs > startMs,
    singleFigure: runs.length === 1,
    complete: runs.every((r) => r.complete),
    reason: endMs > startMs ? null : `The first leg of the push (${name(legs[0]?.fromWaypointId)} to ${name(legs[0]?.toWaypointId)}) has no sourced duration, so no planned position can be placed after the start.`,
    limit: stopped ? `Placed as far as ${name(stopped.fromWaypointId)}: the leg ${name(stopped.fromWaypointId)} to ${name(stopped.toWaypointId)} has no sourced duration, and nothing is assumed for it.` : null,
    runs, waypoints: at, placement: usable,
    // Said beside the playback when part of the push cannot be placed.
    notPlaced: usable ? [...new Set(legs.flatMap((l) => [l.fromWaypointId, l.toWaypointId]))].map((id) => at.get(id)).filter((w) => w && !w.placed).map((w) => ({ id: w.id, name: shortName(w.name), reason: w.reason })) : [],
  };
}

/** Planned position of each timeline at an instant. */
export function positionsAt(model, tMs) {
  const name = (id) => shortName(model.waypoints.get(id)?.name ?? id);
  return model.runs.map((run) => {
    const k = run.knots;
    const last = k[k.length - 1];
    const base = { run: run.id, label: run.label, runWords: run.words };
    const place = (id, state, words) => {
      const p = model.waypoints.get(id);
      if (p && p.placed === false) {
        return { ...base, state, words: `${words}. Not shown on the terrain: ${name(id)} is not placed on it`, xKm: null, yKm: null, altM: p.altM ?? null, atWaypointId: id, notShown: true };
      }
      return { ...base, state, words, xKm: p?.x ?? null, yKm: p?.y ?? null, altM: p?.altM ?? null, atWaypointId: id };
    };
    if (tMs <= k[0].tMs) return place(k[0].id, 'before-start', `at ${name(k[0].id)}, before the push starts`);
    if (tMs >= last.tMs) {
      return run.complete
        ? place(last.id, 'arrived', `back at ${name(last.id)}`)
        : place(last.id, 'beyond-sourced', `no planned position: beyond ${name(last.id)} the next leg has no sourced duration (last placed at ${name(last.id)})`);
    }
    const i = k.findIndex((kn) => kn.tMs > tMs);
    const a = k[i - 1];
    const b = k[i];
    const f = (tMs - a.tMs) / (b.tMs - a.tMs);
    const pa = model.waypoints.get(a.id);
    const pb = model.waypoints.get(b.id);
    const mix = (u, v) => (isNum(u) && isNum(v) ? u + (v - u) * f : null);
    const state = b.direction === 'down' ? 'descending' : 'climbing';
    const words = `${state} between ${name(a.id)} and ${name(b.id)}, ${Math.round(f * 100)} % of the leg by time`;
    if (model.placement && pa && pb) {
      const missing = [pa, pb].filter((w) => w.placed === false).map((w) => shortName(w.name));
      if (missing.length) {
        return { ...base, state, words: `${words}. Not shown on the terrain: ${missing.join(' and ')} ${missing.length > 1 ? 'are' : 'is'} not placed on it, so there is nothing to place it along`, xKm: null, yKm: null, altM: mix(pa.altM, pb.altM), atWaypointId: null, notShown: true };
      }
      // Along the leg: the mapped line where the route has one, a straight link otherwise, by the share of time.
      if (Math.abs(pa.index - pb.index) === 1) {
        const up = pb.index > pa.index;
        const on = pointOnLeg(model.placement, Math.min(pa.index, pb.index), up ? f : 1 - f);
        if (on) return { ...base, state, words, xKm: on.x, yKm: on.y, altM: mix(pa.altM, pb.altM), atWaypointId: null };
      }
    }
    return {
      ...base, state, words,
      xKm: mix(pa?.x, pb?.x), yKm: mix(pa?.y, pb?.y), altM: mix(pa?.altM, pb?.altM), atWaypointId: null,
    };
  });
}

/** Markers for terrainView.setMarkers. kind "planned" and the title say these are not tracked fixes. */
export function plannedMarkers(positions) {
  return positions.filter((p) => isNum(p.xKm) && isNum(p.yKm) && p.state !== 'beyond-sourced').map((p) => ({
    id: `planned-${p.run}`, xKm: p.xKm, yKm: p.yKm, altM: p.altM, label: p.label, kind: 'planned',
    title: `Planned position (${p.runWords}): ${p.words}. Planned, not tracked`,
  }));
}

/** Clamps an instant to the playback span and snaps it to the step. */
export function clampPlayback(model, tMs) {
  const steps = Math.round((tMs - model.startMs) / model.stepMs);
  const max = Math.ceil((model.endMs - model.startMs) / model.stepMs);
  return model.startMs + Math.min(Math.max(0, steps), max) * model.stepMs;
}

export { validatePlan, PRIOR_ACCLIMATISATION, TEMPLATE_PLACEHOLDER_START_DATE, HHMM_RE };
