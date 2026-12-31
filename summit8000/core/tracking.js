// Live-tracking logic: feed parsing, snapping fixes to a route polyline, progress
// state and dead reckoning. Outputs are measurements, estimates (marked as such)
// and boolean flags; nothing here returns advice.

import { toMs, formatLocal } from './plan.js';
import { movement } from './movement.js';

export { MOVEMENT, STILL_NOTE, DROP_NOTE, movement, noMovement, fastDrops } from './movement.js';

export const FLAGS = Object.freeze([
  'inReach/MapShare KML: the element and field names (TimeStamp/when, ExtendedData "Latitude", "Longitude", "Elevation", "Velocity", "Course", "Time UTC", "Event", "Text", "Valid GPS Fix", "In Emergency") and the value formats ("7906.00 m from MSL", "0.0 km/h", "0.00 ° True", "True"/"False", "11/16/2018 10:45:00 AM") have been checked against real Garmin MapShare KML exports from 2018, each holding one point (tests/tracking-realfeed.test.js). Not checked: a current device or firmware, a file holding a multi-point track, and live fetching, including any difference between regional Garmin servers. The format may have changed since 2018.',
  'Emergency flag: a published source (a user-maintained documentation page, unverified against Garmin\'s own documentation) says messages sent while a device is in SOS mode are left out of these feeds except for emergency response agencies. So a feed with no fix marked "In Emergency" must never be read as "no emergency": the feed cannot show that. parseInReachKml repeats this on every result (sosMessagesMayBeOmitted, emergencyNote).',
  'The route polyline is straight chords between route waypoints, except where the caller passes a placement (core/routes.js routePlacement): a leg that follows a mapped line is then snapped to that line, and a leg with a waypoint that is not placed on the terrain is left out. Cross-track distance is distance to the line used. A mapped line is community-mapped, not surveyed, and many waypoint positions are positionVerified:false.',
  'A route with waypoints that are not placed has stretches with no line. A fix is never snapped across such a stretch: when the nearest line is the end of a drawn stretch next to a missing one and the fix lies beyond it, progressFor reports progressUnavailable (code "missing-stretch") with no section, no along-route distance and no off-route flag, because none of them can be measured there. With no drawable leg at all the code is "no-route-line". distanceAlongKm and routeLengthKm count the drawn legs only.',
  'Default tracking interval of 10 min is from a search-result extract (statistics_and_safety_practice.md section 5); the default stale threshold of 30 min (three missed intervals) is a convention chosen for this tool, not a sourced value.',
  'Default rolling window (30 min) and stationary thresholds (30 m/h vertical, 0.1 km/h along-route) are unsourced tool defaults.',
  'GPS noise is not measured: the allowances verticalNoiseM (15 m) and horizontalNoiseKm (0.015 km) per fix are unsourced tool defaults. A change smaller than twice the allowance cannot decide ascending/descending, so slow real movement is reported as stationary with stateBasis "within-noise-allowance" until a longer span shows it (next flag); minDetectableVerticalRateMph gives the floor for the rolling window alone.',
  'Slow vertical movement: when the change inside the rolling window is within the noise allowance, progressFor looks back up to longWindowMinutes (default 120) for the most recent earlier fix that differs from the last by more than twice the allowance. That longer span decides the state only if its rate is over the stationary threshold and at least longSpanRecentShare (default 0.25) of the change lies in its later half, so a member who moved earlier and has since stopped stays stationary. Both defaults are unsourced tool conventions.',
  'A position is not dead-reckoned once the last fix is older than staleAfterMinutes: estimateBetweenFixes then holds it at the last fix (heldReason "last-fix-stale", stale:true). With the defaults (stale after 30 min, extrapolation capped at 30 min) the cap only shows when a caller raises staleAfterMinutes.',
  'Snapping is horizontal only. Route altitudes differ by hundreds of metres between sources (routes_nepal_tibet.md section 1 Takeaway), so snapToRoute never lets fix altitude decide the segment, the waypoint or offRoute; it is reported separately as altitudeDeltaM / altitudeOutsideRangeM. Between waypoints the route altitude is a straight-line interpolation, not terrain. progressFor then holds the height of the fix against the route (next flag).',
  'Height check: a fix that is near the line on the map but whose own height lies more than heightMisfitM (300 m) outside the listed range of the section, or outside the height of a mapped line at that point, is given no section and no progress. Along a straight link between waypoints the second limit is heightMisfitLinkM (800 m), because the real way can pass far from the link. The height at a point is the listed height there and the ground there, whichever is further out. All three figures are tool conventions, set so that walking every mapped line and straight link of the 15 routes, with a height wrong by 100 m up or down, raises nothing. A misfit says nothing about its cause.',
  'Where the nearest section does not fit the height, another section within the off-route distance is taken when it alone fits, or fits better than any other by more than heightChoiceM (100 m). That is not done when the height changed fast between the last two fixes. A fix with no height cannot be checked: its section is by map position only.',
  'Between heightNoteM (150 m) from the height of the route at the point and the limits above, progressFor gives heightOff: the difference is stated, without an alert, and an arrival holds only if the person is on the route.',
'Still or moving (core/movement.js): the trend of place and height over the time up to the last fix decides, not single steps. "Still" is said only over a time in which a climb of 35 m an hour would have shown; "unsure" means little or no movement, where so slow a climb cannot be excluded, and is never called moving. stoppedSince is given after stoppedMinutes (45) of either, with stoppedAnswer saying which. The limits are this project\'s own, set by simulation.',
  'Going down faster than on foot (fastDrops): over 10 m a minute, plus 60 m or 4.9 times the scatter of the heights, whichever is more. The limits are this project\'s own. No cause is known: skis or a paraglider go down as fast.',
  'A height change of heightJumpM (300 m) or more between two fixes at most heightJumpMinutes (30) apart is reported as a plain fact, up or down.',
  'Fixes the feed marks validGpsFix:false and fixes with an unparseable time are ignored and counted, never used for position, rate or staleness.',
  'Dead-reckoned positions assume the horizontal velocity between two fixes at least minBaselineMinutes apart continues unchanged; uncertaintyKm is the extrapolated distance (the member may equally have stopped at the last fix). Elevation is never extrapolated: it is held at the last fix.',
  'inReach unit handling (ft, mph, kn, m/s converted; unknown units dropped) and the plausible elevation range (-500 to 9000 m) are tool conventions. The 2018 exports checked give metres and km/h; whether an account set to other units exports other units was not checked.',
]);

const KM_PER_DEG_LON = 111.32; // project coordinate convention
const KM_PER_DEG_LAT = 110.95;
const MIN_MS = 60000;
const HOUR_MS = 3600000;

export const DEFAULTS = Object.freeze({
  windowMinutes: 30,
  staleAfterMinutes: 30,
  stationaryVerticalMph: 30,
  stationaryAlongKmh: 0.1,
  maxExtrapolationMinutes: 30,
  onWaypointToleranceKm: 0.001,
  verticalNoiseM: 15, // unsourced allowance per fix, see FLAGS
  horizontalNoiseKm: 0.015, // unsourced allowance per fix, see FLAGS
  minRateSpanMinutes: 5, // shortest span over which a rate may decide the state
  minBaselineMinutes: 5, // shortest fix spacing used for dead reckoning
  longWindowMinutes: 120, // how far back the slow-movement comparison may reach, see FLAGS
  heightMisfitM: 300, // tool convention, see FLAGS
  heightNoteM: 150, // from here on the difference is stated, quietly
  heightMisfitLinkM: 800, // the same for the height at a point of a straight link, or where the ground is not known
  heightChoiceM: 100, // how much better one section has to fit than another to be chosen by height
  heightJumpM: 300, // tool convention: a change between two fixes that is stated
  heightJumpMinutes: 30,
  stoppedMinutes: 45, // tool convention: no movement for this long is said, and no arrival is given; how it is judged: MOVEMENT
  longSpanRecentShare: 0.25, // share of a long-span change that must lie in its later half, see FLAGS
});

const TIE_EPS_KM = 1e-9; // float noise must not move a fix on a waypoint to the later segment
const ELEV_PLAUSIBLE_M = Object.freeze({ min: -500, max: 9000 }); // tool convention, see FLAGS

// ---------- coordinates ----------

export function toLocalKm(lat, lon, origin) {
  const cos = Math.cos(origin.lat0 * Math.PI / 180);
  return { x: (lon - origin.lon0) * cos * KM_PER_DEG_LON, y: (lat - origin.lat0) * KM_PER_DEG_LAT };
}

export function toLatLon(x, y, origin) {
  const cos = Math.cos(origin.lat0 * Math.PI / 180);
  return { lat: origin.lat0 + y / KM_PER_DEG_LAT, lon: origin.lon0 + x / (cos * KM_PER_DEG_LON) };
}

/**
 * Route waypoints as a local-km polyline. Origin defaults to the route's summit
 * waypoint (the peak summit for a main-summit route); pass { lat0, lon0 } from
 * peaks.json to match terrain files exactly.
 */
export function routePolylineKm(route, origin = null, opts = {}) {
  const wps = route.waypoints;
  // opts.placement: core/routes.js routePlacement for this route. Its frame is the peak's, so
  // it is used only when the caller's origin is the peak (the same local frame).
  const placement = opts.placement && opts.placement.waypoints?.length === wps.length ? opts.placement : null;
  const o = origin ?? (() => {
    const s = wps.find((w) => w.kind === 'summit') ?? wps[wps.length - 1];
    return { lat0: s.lat, lon0: s.lon };
  })();
  const points = wps.map((w) => {
    const { x, y } = toLocalKm(w.lat, w.lon, o);
    return {
      id: w.id, x, y, altM: w.altM?.typical ?? null, altMinM: w.altM?.min ?? null, altMaxM: w.altM?.max ?? null,
      positionVerified: w.positionVerified === true,
    };
  });
  const out = { origin: { lat0: o.lat0, lon0: o.lon0 }, points, positionsVerified: points.every((p) => p.positionVerified) };
  // The section of each leg and its listed range, over all its waypoints. A range with a height missing is no range.
  const at = new Map(wps.map((w, i) => [w.id, i]));
  out.legSections = wps.slice(1).map((_, i) => {
    const s = (route.sections ?? []).find((q) => at.has(q.from) && at.has(q.to) && i >= at.get(q.from) && i < at.get(q.to));
    if (!s) return null;
    const own = points.slice(at.get(s.from), at.get(s.to) + 1), known = own.every((p) => p.altMinM !== null && p.altMaxM !== null);
    return { id: s.id, name: s.name ?? s.id, from: s.from, to: s.to, loM: known ? Math.min(...own.map((p) => p.altMinM)) : null, hiM: known ? Math.max(...own.map((p) => p.altMaxM)) : null };
  });
  out.groundAt = placement?.groundAt ?? null;
  if (placement) {
    points.forEach((p, i) => { p.placed = placement.waypoints[i].placed; });
    // One entry per leg: the points to snap to, or null where a waypoint is not placed.
    out.legPaths = placement.legs.map((l) => l.path ?? null);
    out.legKinds = placement.legs.map((l) => l.kind);
    out.gaps = placement.gaps.map((g) => ({ fromIndex: g.fromIndex, toIndex: g.toIndex, where: g.where, text: g.text }));
    out.hasGaps = out.gaps.length > 0;
  }
  return out;
}

// ---------- parsing ----------

function decodeXml(s) {
  if (s === null || s === undefined) return null;
  const cdata = /^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/.exec(s);
  if (cdata) return cdata[1].trim();
  return s
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();
}

function tagText(xml, tag) {
  const m = new RegExp(`<(?:\\w+:)?${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${tag}>`, 'i').exec(xml);
  return m ? decodeXml(m[1]) : null;
}

// First number in a field plus the unit word after it. Thousands separators are
// removed; a decimal comma ("8848,86") is ambiguous and reported, not guessed.
function numberWithUnit(s) {
  if (s === null || s === undefined || s === '') return null;
  const m = /(-?\d{1,3}(?:,\d{3})+(?:\.\d+)?|-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?)(,\d)?\s*([A-Za-z°/]*)/.exec(s);
  if (!m) return null;
  return { value: Number(m[1].replace(/,/g, '')), unit: m[3].toLowerCase(), ambiguous: m[2] !== undefined };
}

function leadingNumber(s) {
  const n = numberWithUnit(s);
  return n && !n.ambiguous ? n.value : null;
}

const ELEV_UNITS = { m: 1, meters: 1, metres: 1, ft: 0.3048, feet: 0.3048 };
const SPEED_UNITS = { 'km/h': 1, kph: 1, kmh: 1, mph: 1.609344, kn: 1.852, kt: 1.852, knots: 1.852, 'm/s': 3.6 };

// Value converted to the base unit (first key of the table), or null with a warning.
function measured(raw, table, label, where, warnings) {
  const n = numberWithUnit(raw);
  if (n === null) return null;
  const base = Object.keys(table)[0];
  if (n.ambiguous) {
    warnings.push(`${where}: ${label} ${JSON.stringify(raw)} has an ambiguous decimal comma, dropped`);
    return null;
  }
  if (n.unit === '') {
    warnings.push(`${where}: ${label} ${JSON.stringify(raw)} has no unit, assumed ${base}`);
    return n.value;
  }
  const k = table[n.unit];
  if (k === undefined) {
    warnings.push(`${where}: ${label} ${JSON.stringify(raw)} has an unrecognised unit, dropped`);
    return null;
  }
  if (k !== 1) warnings.push(`${where}: ${label} ${JSON.stringify(raw)} converted to ${base}`);
  return n.value * k;
}

// "5/20/2027 3:15:00 AM", read as UTC (the "Time UTC" field; format as in the 2018 exports checked).
function parseUsUtc(s) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2}):(\d{2})\s*(AM|PM)?$/i.exec(s ?? '');
  if (!m) return null;
  const [mon, day, year, min, sec] = [m[1], m[2], m[3], m[5], m[6]].map(Number);
  let h = Number(m[4]);
  // A day-first date ("20/5/2027") must fail here, not roll over into another year.
  if (mon < 1 || mon > 12 || day < 1 || day > 31 || min > 59 || sec > 59) return null;
  if (m[7] ? h < 1 || h > 12 : h > 23) return null;
  if (m[7]) {
    const pm = m[7].toUpperCase() === 'PM';
    if (h === 12) h = pm ? 12 : 0;
    else if (pm) h += 12;
  }
  const ms = Date.UTC(year, mon - 1, day, h, min, sec);
  if (!Number.isFinite(ms) || new Date(ms).getUTCDate() !== day) return null; // e.g. 2/30
  return ms;
}

function isoOrNull(s) {
  try { return new Date(toMs(s)).toISOString(); } catch { return null; }
}

function validLatLon(lat, lon) {
  // 0, 0 is what a device writes when it has no position.
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0);
}

function byTime(a, b) {
  if (a.time === null) return b.time === null ? 0 : 1;
  if (b.time === null) return -1;
  return a.time < b.time ? -1 : a.time > b.time ? 1 : 0;
}

// ---------- the emergency flag, whatever the file calls it ----------

/** "In Emergency", "in_emergency" and "InEmergency" are one name. */
const fieldKey = (name) => String(name).toLowerCase().replace(/[^a-z0-9]/g, '');
const FLAG_KEYS = new Set(['inemergency', 'isinemergency', 'emergency', 'isemergency', 'emergencyflag', 'emergencyactive', 'emergencymode', 'emergencystatus', 'sos', 'issos', 'insos', 'sosflag', 'sosactive', 'sosmode', 'sosstatus']);
const FLAG_IN_TEXT = /\b(?:in[\s_-]*emergency|sos|emergency)\s*[:=]?\s*(?:true|yes|1)\b/i;
/** A yes or no as files write it. value null: nothing said; readable false: something is said that cannot be read. */
function truth(v) {
  if (v === null || v === undefined || v === '') return { value: null, readable: true };
  const s = String(v).trim();
  if (/^(true|yes|y|1|on|active|sos)$/i.test(s)) return { value: true, readable: true };
  if (/^(false|no|n|0|off|inactive)$/i.test(s)) return { value: false, readable: true };
  return { value: null, readable: s === '' || overKind(s, BARE_OVER) !== null || overKind(s, SOS_OVER) !== null };
}
/** The flag among the fields of an entry (a Map by fieldKey). Any yes counts. */
function flagOf(data) {
  const said = [...data].filter(([k]) => FLAG_KEYS.has(k)).map(([, v]) => truth(v));
  return { value: said.some((t) => t.value === true) ? true : said.some((t) => t.value === false) ? false : null, readable: said.every((t) => t.readable) };
}

// Words of an emergency in a place or a form the tool does not know. They are shown as the file has them.
// English only: the page and the guide say so.
const ALARM_WORDS = String.raw`\bsos\b|\bs\.\s?o\.\s?s\b\.?|emergenc(?:y|ies)?|distress|mayday|\bpanic\b|\brescue[ds]?|\bhelp[\s_-]*me\b|\bneeds?\s+(?:some\s+|urgent\s+|your\s+)?help\b|\bevacuat(?:ion|ed|e|ing)?|\b(?:can\s?no[tw]|can['\u2019]?t|unable\s+to)\s+(?:move|walk)\b|\bbroken?\s+(?:(?:his|her|their|my|the|a|left|right)\s+){0,2}(?:legs?|arms?)\b|\b(?:legs?|arms?)\s+(?:is\s+|are\s+)?broken\b|\bHAPE\b|\bHACE\b|\b(?:i|he|she)\s+(?:have\s+|has\s+)?(?:fell|fallen)\b|\bunconscious\b|\bnot\s+breathing\b|\bsend\s+(?:an?\s+|the\s+)?heli(?:copter)?\b|\bCPR\b|\bbleeding\b|\bout\s+of\s+oxygen\b|\bavalanch(?:es?)?`;
const ALARM = new RegExp(ALARM_WORDS, 'i'), ALARM_NAME = /sos|emergenc|distress|mayday|panic|rescue|helpme/;
const PLAIN_NO = /^\W*(?:(?:no|not|non|none|without|nil)\b[^.!?;]*|(?:in\s+)?(?:sos|emergency)\s*[:=-]?\s*(?:no|none|off|false|inactive))\W*$/i;
// "no emergency", "This is not an SOS", "no rescue needed": the word itself is denied, and nothing after it says otherwise.
// "No rescue has come" and "no, SOS" are not such words.
const DENIED = new RegExp(String.raw`(?:\b(?:no|not|non|none|without|nil|never)\b|\b(?:is|are|was|do|does|did|wo)n['\u2019]?t\b)(?:[\s:=-]+(?:an?|any|the|in|real|actual|true|active|open|need(?:ed|s)?|for|of|to|be|it|longer|kind|is|was|or|nor|and|sent|${ALARM_WORDS})(?=\W|$))*?[\s:=-]+(?:${ALARM_WORDS})(?=(?:[\s:=-]+(?:is|was|has|been|needed|necessary|required|at|all|now|here|sent|declared|today|on|set|flag|button|mode|situation|call|signal|message|so|far))*[\s"'\u201d)]*$)`, 'gi');
const ARGUES = /[.!?;,\n]|\s[-\u2013\u2014]\s|\b(?:but|however|though|and then|because)\b/i;
/** Whether text holds words of an emergency that it does not deny itself. Clause by clause: "No emergency. SOS sent" does. */
const alarmIn = (text) => String(text).replace(/\bs\.\s?o\.\s?s\b\.?/gi, 'SOS').split(ARGUES).some((part) => ALARM.test(part) && ALARM.test(part.replace(DENIED, ' ')) && !DENIED_AFTER.test(part));
const DENIED_AFTER = /^\W*(?:in\s+)?(?:sos|emergency)\s*[:=-]?\s*(?:no|none|off|false|inactive)\W*$/i;
const clip = (v, n = 160) => { const s = String(v).replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n)}\u2026` : s; };
// "Emergency contact", "Emergency phone 2": who to call, not that anybody is in need. "Emergency contact notified" is no such field.
const CONTACT_NAME = /contact|phone|mobile|mail|address|^(?:inemergency|emergency|sos|rescue)(?:name|number|tel|no|nr)\d*$/, CONTACT_USED = /contacted|notif|alert|inform|called|activ|sent|status|state/;
// In such a field only the words of somebody in need count: a rescue firm's name, or its address, does not.
const IN_NEED = /\bsos\b|mayday|distress|\bpanic\b|\bhelp\b|\bin (?:an )?emergency\b|\bneeds? (?:a )?rescue/i;
const isContact = (key) => ALARM_NAME.test(key) && CONTACT_NAME.test(key) && !CONTACT_USED.test(key);
// The event, type, status, state or alert of an entry, where the tracker itself speaks, and what a person writes.
const SIGNAL_KEY = /^(?:event|message|msg|alert|alarm|tracker|device|entry|point)?(?:event|type|status|state|alert)$/, FREE_KEY = /^(?:message|text|description|comment)$/;
const plainWords = (v) => String(v).replace(/\bs\.\s?o\.\s?s\b\.?/gi, 'sos').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const IS_SOS = /^(?:sos(?: sos)*(?: (?:is )?(?:active|activated|initiated|triggered|declared))?|(?:declare|declared|initiate|trigger) sos)$/, IS_CRY = /^(?:sos|mayday|help)(?: (?:sos|mayday|help))*$/;
/** Whether a text is an SOS and nothing else. */
export const isPlainSos = (v) => IS_SOS.test(plainWords(v)) || IS_CRY.test(plainWords(v));
// Only these whole values call an SOS off. With anything more in them, or a question mark, it stays an SOS: "SOS cancel denied".
const OFF_WORDS = 'cancell?ed|cleared|ended|closed|resolved|deactivated|test', OFF_TAIL = '(?: message)?(?: by (?:user|device))?(?: message)?$';
const SOS_OVER = new RegExp(`^(?:sos|emergency) (?:message )?(${OFF_WORDS})${OFF_TAIL}`), BARE_OVER = new RegExp(`^(${OFF_WORDS})${OFF_TAIL}`);
const overKind = (value, re) => { const w = value.includes('?') ? null : re.exec(plainWords(value))?.[1]; return !w ? null : w === 'test' ? 'marked as a test' : w === 'canceled' ? 'cancelled' : w; };
/** The ways of ending that are told beside the SOS before them. A test, or a device that is switched off, has a line of its own. */
export const ATTACHES = new Set(['cancelled', 'cleared', 'ended', 'closed', 'resolved']);
// Whole values that name an emergency and mean none.
const NOT_ONE = /^(?:non emergency(?: (?:check ?in|message|event|contact))?|(?:sos|emergency) contacts? (?:updated|changed|added|removed|edited))$/;
const NAMES_SOS = /\bsos|emergenc/i, SOS_OFF = /^(?:in )?(?:sos|emergency)(?: \w+)? (?:no|none|off|false|inactive|disabled|not active|not set|0)$/;
/** What a tracker's own words with SOS or emergency in them mean: 'said', 'denied', how it ended, or null when neither word is there. */
function judged(value) {
  const text = String(value).replace(/\bs\.\s?o\.\s?s\b\.?/gi, 'SOS').replace(/_/g, ' ');
  if (!NAMES_SOS.test(text)) return null;
  if (NOT_ONE.test(plainWords(text))) return 'denied';
  return overKind(text, SOS_OVER) ?? (text.split(ARGUES).some((part) => NAMES_SOS.test(part) && NAMES_SOS.test(part.replace(DENIED, ' ')) && !SOS_OFF.test(plainWords(part))) ? 'said' : 'denied');
}
/**
 * What the fields of an entry say: { said: 'Event: SOS' or null, over: { name, words: 'SOS cancelled', kind } or null }. fields: [name, value].
 * Where the tracker itself speaks any SOS or emergency counts, unless the whole value denies it or calls it off; of a person's message only one
 * that is nothing else, or begins with SOS or mayday. When the message of the entry speaks of an emergency, nothing in it calls one off.
 */
function signalIn(fields) {
  const out = { said: null, over: null };
  let cry = false;
  for (const [name, value] of fields) {
    if (typeof value !== 'string') continue;
    const key = fieldKey(name), words = plainWords(value), free = FREE_KEY.test(key), label = clip(name, 60).replace(/^./, (c) => c.toUpperCase()), say = `${label}: ${clip(value)}`;
    let is = null;
    if (SIGNAL_KEY.test(key)) is = judged(value);
    else if (FLAG_KEYS.has(key)) is = judged(value) ?? overKind(value, BARE_OVER);
    else if (free) is = IS_CRY.test(words) ? 'said' : /^sos\b/.test(words) ? judged(value) : /^mayday\b/.test(words) ? 'said' : null;
    if (is === 'said') out.said ??= say; else if (is && is !== 'denied') out.over ??= { name: label, words: clip(value), kind: is }; else if (free && alarmIn(value)) cry = true;
  }
  if (out.over && cry) { out.said ??= `${out.over.name}: ${out.over.words}`; out.over = null; }
  return out;
}
/** The elements of an entry with plain text in them: [name, text]. */
const elementsOf = (xml) => [...xml.replace(/<!--[\s\S]*?-->/g, ' ').matchAll(/<(?:\w+:)?([\w.-]+)(?:\s[^>]*)?>((?:<!\[CDATA\[[\s\S]*?\]\]>|[^<])+)/g)].map((m) => [m[1], (decodeXml(m[2]) ?? '').replace(/<[^>]*>/g, ' ')]);
/** "Status: SOS pending", or null when the field says nothing of an emergency or plainly says no. */
function mentionOf(name, value) {
  if (value === null || value === undefined || typeof value === 'object') return null;
  const text = String(value).trim(), key = fieldKey(name);
  if (text === '') return null;
  if (isContact(key)) { const words = text.replace(/\S+@\S+|\b(?:https?:\/\/|www\.)\S+/gi, ' '); return IN_NEED.test(words) && !PLAIN_NO.test(words) ? `${clip(name, 60)}: ${clip(text)}` : null; }
  // Denied by the tracker itself: only other words of need count.
  if (SIGNAL_KEY.test(key) && judged(text) === 'denied' && !alarmIn(text.replace(/\bs\.?\s?o\.?\s?s\b\.?|\bemergenc\w*/gi, ' '))) return null;
  if (alarmIn(text)) return `${clip(name, 60)}: ${clip(text)}`;
  if (ALARM_NAME.test(key) && !ALARM.test(text) && truth(text).value !== false) return FLAG_KEYS.has(key) && truth(text).value === true ? null : `${clip(name, 60)}: ${clip(text)}`;
  return null;
}
/** Every mention in a value of any shape, at any depth. */
function mentionsIn(value, name = 'text', out = [], depth = 0) {
  if (out.length >= 20 || depth > 12) return out;
  if (Array.isArray(value)) { for (const v of value.slice(0, 20000)) if (typeof v !== 'number') mentionsIn(v, name, out, depth + 1); }
  else if (value !== null && typeof value === 'object') { for (const [k, v] of Object.entries(value)) mentionsIn(v, /^(value|@?type)$/i.test(k) ? name : k, out, depth + 1); }
  else { const m = mentionOf(name, value); if (m && !out.includes(m)) out.push(m); }
  return out;
}

/**
 * What all entries of a file say about an emergency, those that give no fix included.
 * An entry: { time, flag, said, over, mentions, event, text, placed, lat, lon, read }. said: an SOS in a field of words (signalIn), as good as a flag;
 * over: "SOS cancelled" and the like, { name, words, kind }: a cancellation is told beside the flag of its entry or the latest one before it, by time, and ends nothing.
 * Anything else of the kind is a signal of its own, with `mention` and `ended`.
 * flags: the signals. Entries with the flag set and none in between that says it is off are one signal:
 *   { time, lastTime, count, event, text, says, placed, lat, lon, mention }; time or place null where missing. mention: words of an
 *   emergency where the tool knows no flag, as the file has them.
 * entries, unread: how many there are, and how many could not be read whole;
 * newest: what the entry with the latest time says, { time, flag } (flag null: it does not say);
 * clear: true only when every entry was read, each has the field, none has it set and no words speak of an emergency.
 * others: entries with a time but no position, for the messages and the flag they carry.
 */
export function emergencyOf(entries) {
  const timed = entries.filter((e) => e.time !== null).sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0)), flags = [];
  const says = (e) => ({ event: e.event ?? null, text: e.text ?? null });
  const signal = (e, mention = null) => ({ time: e.time, lastTime: e.time, count: 1, ...says(e), says: [says(e)], placed: e.placed === true, lat: e.lat ?? null, lon: e.lon ?? null, mention, ...(e.flag !== true && e.said && mention === null ? { said: e.said, field: e.flag ?? null } : {}) });
  let run = null;
  const spoken = new Map(); // the same words in many entries are one signal
  for (const e of [...timed, ...entries.filter((q) => q.time === null)]) {
    if (e.time === null) run = null;
    const goesOn = run !== null; // the entry belongs to an SOS before it
    if (e.flag === true || e.said) {
      if (run) {
        if (e.flag === true) { delete run.said; delete run.field; } // the field itself says so by now
        run.lastTime = e.time; run.count++;
        if (e.placed) Object.assign(run, { placed: true, lat: e.lat, lon: e.lon });
        // What calls it off is quoted beside it and does not take the place of its own words.
        if (!e.over && (e.event || e.text) && !run.says.some((s) => s.event === (e.event ?? null) && s.text === (e.text ?? null))) { run.says.push(says(e)); Object.assign(run, says(e)); }
      } else { const one = signal(e); flags.push(one); if (e.time !== null) run = one; }
    } else if (e.flag === false) run = null;
    if (e.over) {
      const { name, ...over } = e.over, off = { time: e.time, words: over.words, text: (e.flag === true || e.said) && !goesOn ? null : e.text ?? null, kind: over.kind }, before = flags.findLast((f) => f.mention === null), whole = `${name}: ${over.words}`, key = `over ${whole} ${off.text ?? ''}`, same = e.time === null ? null : spoken.get(key);
      if (ATTACHES.has(over.kind) && before && before.time !== null && e.time !== null) { before.ended ??= off; run = null; } // an SOS after it is a new one
      else if (same) { same.lastTime = e.time; same.count++; }
      else { const one = { ...signal(e, whole), ended: off }; flags.push(one); if (e.time !== null) spoken.set(key, one); }
    }
    if (e.flag !== true && !e.said) {
      for (const m of e.mentions ?? []) {
        if (e.over && m.toLowerCase() === `${e.over.name}: ${e.over.words}`.toLowerCase()) continue;
        const same = e.time === null ? null : spoken.get(m);
        if (same) { same.lastTime = e.time; same.count++; if (e.placed) Object.assign(same, { placed: true, lat: e.lat, lon: e.lon }); } else { const one = signal(e, m); flags.push(one); if (e.time !== null) spoken.set(m, one); }
      }
    }
  }
  for (const f of flags) f.says = f.says.filter((s, i) => s.event || s.text || i === 0).slice(-6);
  const last = timed[timed.length - 1] ?? null, unread = entries.filter((e) => !e.read).length;
  return {
    flags, entries: entries.length, unread, newest: last && { time: last.time, flag: last.flag ?? null, ...(last.said && last.flag !== true ? { said: true } : {}) }, clear: entries.length > 0 && unread === 0 && flags.length === 0 && entries.every((e) => e.flag === false),
    others: entries.filter((e) => e.time !== null && e.lat === null).map((e) => ({ time: e.time, inEmergency: e.flag, event: e.event, text: e.text })),
  };
}
/** The words of an emergency in text that could not be taken apart, 80 characters round the first, or null. */
export function mentionInRawText(text) {
  const plain = String(text).replace(/<[^>]*>|&quot;|["{}[\]]/g, ' ').replace(/\s+/g, ' '), re = new RegExp(ALARM.source, 'gi');
  for (let m; (m = re.exec(plain));) {
    const after = plain.slice(m.index, m.index + 60);
    if (/^[\w-]*\W{0,6}(?:false|no|none|off|0|inactive)\b/i.test(after) || /\b(?:no|not|without)\s+$/i.test(plain.slice(Math.max(0, m.index - 9), m.index))) continue;
    if (/^\w+[\s_-]*(?:contact|phone|number|mobile|e-?mail|name|address)(?!ed|[\s_-]*(?:notif|alert|inform|called))/i.test(after)) continue;
    return clip(plain.slice(Math.max(0, m.index - 20), m.index + 80), 110);
  }
  return null;
}
/** For text no parser could take apart: whether it holds a set flag somewhere. */
export const flagInRawText = (text) => /["'<>\s](?:in[\s_-]*emergency|sos|emergency)["'>\s:=]*(?:<value>\s*)?["']?(?:true|yes|1)\b/i.test(String(text).replace(/&quot;/g, '"'));

/** The same for an SOS in an event, type, status, state or alert: "Event: SOS", or null. */
export function sosInRawText(text) {
  const m = /["'<>\s]((?:event|alert|message|device|tracker)?[\s_-]*(?:event|type|status|state|alert))["'>\s:=]+(?:<value>\s*)?["']?([^"'<>{},]{3,40})["'<]/gi;
  for (const [, name, value] of String(text).replace(/&quot;/g, '"').matchAll(m)) { const { said } = signalIn([[name.trim(), value]]); if (said) return said; }
  return null;
}

/** Mentions in the text of any element: "description: SOS sent". */
function elementMentions(xml) {
  const out = [];
  for (const m of xml.replace(/<!--[\s\S]*?-->/g, ' ').matchAll(/<((?:\w+:)?([\w.-]+))(?:\s[^>]*)?>((?:<!\[CDATA\[[\s\S]*?\]\]>|[^<])+)/g)) {
    const said = mentionOf(m[2], (decodeXml(m[3]) ?? '').replace(/<[^>]*>/g, ' '));
    if (said && !out.includes(said)) out.push(said);
    if (out.length >= 20) break;
  }
  return out;
}

/** A height as a file gives it, or null: 0 is what devices write when they have none, and none lies outside the range. */
function heightOrNull(m, where, warnings) {
  if (m === null) return null;
  if (m === 0) { warnings.push(`${where}: a height of 0 m is taken as no height`); return null; }
  if (m >= ELEV_PLAUSIBLE_M.min && m <= ELEV_PLAUSIBLE_M.max) return m;
  warnings.push(`${where}: elevation ${m} m is outside ${ELEV_PLAUSIBLE_M.min}..${ELEV_PLAUSIBLE_M.max} m, dropped`);
  return null;
}

/**
 * Whether heights that came without a unit look like feet: every one that can be compared stands more than
 * 300 m above the ground at its place, and within 300 m of it when read as feet. groundAt(lat, lon) gives metres or null.
 */
export function looksLikeFeet(fixes, groundAt) {
  let n = 0;
  for (const f of fixes) {
    if (!Number.isFinite(f.elevRaw)) { if (Number.isFinite(f.elevM)) return false; continue; }
    const g = groundAt(f.lat, f.lon);
    if (!Number.isFinite(g)) continue;
    if (!(f.elevRaw - g > 300 && Math.abs(f.elevRaw * 0.3048 - g) <= 300)) return false;
    n++;
  }
  return n > 0;
}
/** The same fixes with the heights that came without a unit read as 'feet' or 'metres', or left out (null). */
export const readHeightsAs = (fixes, unit) => fixes.map((f) => (Number.isFinite(f.elevRaw) ? { ...f, elevM: unit === null ? null : heightOrNull(unit === 'feet' ? f.elevRaw * 0.3048 : f.elevRaw, 'fix', []) } : f));

/** What the inReach KML reading has and has not been checked against. */
export const INREACH_KML_CHECK = Object.freeze({
  against: 'real Garmin MapShare KML exports from 2018 (structure kept in tests/fixtures/inreach-feed-structure.kml, personal details replaced)',
  checked: Object.freeze(['field names', 'value formats', 'one point per file']),
  notChecked: Object.freeze(['a current device', 'multi-point tracks', 'live fetch by region']),
});

/** For views: to be shown where a feed is imported and beside a tracked member whose feed shows no flag. */
export const EMERGENCY_NOTE = 'A published source says messages sent while a device is in SOS mode are left out of these feeds except for emergency response agencies. No emergency flag in a feed must never be read as "no emergency". The source is a user-maintained documentation page; this is unverified against Garmin\'s own documentation.';

/**
 * Parses Garmin MapShare / inReach KML feed text into fixes sorted by time.
 * Hand-written scanner (no DOMParser) so it runs unchanged in Node and browsers.
 * Fix: { time (UTC ISO), lat, lon, elevM, velocityKmh, courseDeg, event, text,
 *        validGpsFix, inEmergency, source }. Absent values are null.
 * inEmergency false or null is not evidence of no emergency: see emergencyNote.
 */
export function parseInReachKml(text) {
  if (typeof text !== 'string') throw new TypeError('KML text must be a string');
  const warnings = [];
  const fixes = [];
  const entries = [];
  // Cut at the opening tags, so that an entry the file breaks off in is still looked at.
  const placemarks = text.split(/(?=<(?:\w+:)?Placemark[\s>])/i).slice(1);
  placemarks.forEach((chunk, i) => {
    const end = /<\/(?:\w+:)?Placemark\s*>/i.exec(chunk), pm = end ? chunk.slice(0, end.index) : chunk, where = `placemark ${i}`;
    const data = new Map();
    const re = /<((?:\w+:)?(?:Simple)?Data)\s[^>]*?\bname\s*=\s*(["'])(.*?)\2[^>]*?(?:\/>|>([\s\S]*?)<\/\1>)/gi;
    let m;
    while ((m = re.exec(pm)) !== null) data.set(fieldKey(m[3]), tagText(m[4] ?? '', 'value') ?? (/</.test(m[4] ?? '') ? '' : decodeXml(m[4] ?? '')));

    const pointBlock = /<(?:\w+:)?Point[\s>][\s\S]*?<\/(?:\w+:)?Point>/i.exec(pm);
    const coords = pointBlock ? (tagText(pointBlock[0], 'coordinates') ?? '').split(',').map((v) => Number(v.trim())) : [];
    const hasCoords = coords.length >= 2 && coords.every((v) => Number.isFinite(v));
    const isTrack = /<(?:\w+:)?Track[\s>]/i.test(pm);
    const names = new Map();
    for (const [, , , n] of pm.matchAll(/<((?:\w+:)?(?:Simple)?Data)\s[^>]*?\bname\s*=\s*(["'])(.*?)\2/gi)) names.set(fieldKey(n), decodeXml(n));
    let flag = flagOf(data);
    // The same field written out in the description, where no field of its own says anything.
    const describes = (decodeXml(tagText(pm, 'description') ?? '') ?? '').replace(/<[^>]*>/g, ' ');
    if (FLAG_IN_TEXT.test(describes) && !PLAIN_NO.test(describes)) flag = { value: true, readable: true };
    const outside = pm.replace(/<(?:\w+:)?ExtendedData[\s\S]*?<\/(?:\w+:)?ExtendedData>/gi, ' '), { said, over } = signalIn([...[...data].map(([k, v]) => [names.get(k) ?? k, v]), ...elementsOf(outside)]);
    const mentions = flag.value === true || said ? [] : [...[...data].map(([k, v]) => mentionOf(names.get(k) ?? k, v)), ...elementMentions(outside)].filter((m, k, all) => m && all.indexOf(m) === k);

    let lat = leadingNumber(data.get('latitude'));
    let lon = leadingNumber(data.get('longitude'));
    if ((lat === null || lon === null) && hasCoords) [lon, lat] = coords;
    let time = isoOrNull(tagText(pm, 'when'));
    if (time === null) {
      const ms = parseUsUtc(data.get('timeutc'));
      if (ms !== null) time = new Date(ms).toISOString();
    }
    const event = data.get('event') || null, words = data.get('text') || null;
    const placed = lat !== null && lon !== null && validLatLon(lat, lon);
    // A track LineString or folder decoration is no entry of the tracker.
    if (!pointBlock && !isTrack && end && flag.value === null && flag.readable && !said && !over && !mentions.length && !['latitude', 'longitude', 'timeutc', 'event', 'validgpsfix'].some((k) => data.has(k))) return;
    const validGpsFix = truth(data.get('validgpsfix')).value;
    entries.push({ time, flag: flag.value, said, over, mentions, event, text: words, placed: placed && validGpsFix !== false, lat: placed ? lat : null, lon: placed ? lon : null, read: Boolean(end) && flag.readable && placed && time !== null && !isTrack });
    if (!end) warnings.push(`${where}: the file breaks off inside it`);
    if (isTrack) { warnings.push(`${where}: a track with many positions in one entry is not read`); return; }
    if (lat === null || lon === null) { warnings.push(`${where}: no position, skipped`); return; }
    if (!placed) { warnings.push(`${where}: latitude/longitude out of range, skipped`); return; }
    if (time === null) { warnings.push(`${where}: no parseable time, skipped`); return; }

    const given = data.get('elevation'), unitless = numberWithUnit(given)?.unit === '';
    let elevM = measured(given, ELEV_UNITS, 'Elevation', where, warnings);
    let raw = unitless ? elevM : null;
    if (elevM === null && hasCoords && coords.length >= 3) elevM = raw = coords[2]; // KML Point altitude is metres
    fixes.push({
      time, lat, lon, elevM: heightOrNull(elevM, where, warnings), elevRaw: raw === 0 ? null : raw,
      velocityKmh: measured(data.get('velocity'), SPEED_UNITS, 'Velocity', where, warnings),
      courseDeg: leadingNumber(data.get('course')),
      event, text: words, validGpsFix, inEmergency: flag.value, ...(said ? { said } : {}), ...(over ? { over } : {}),
      source: 'inreach-kml',
    });
  });
  // Words outside the entries: the name or description of a folder or of the file. Styles and comments are not said of anybody.
  const rest = elementMentions(text.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<((?:\w+:)?(?:Placemark|Style|StyleMap|Schema))[\s>][\s\S]*?<\/\1\s*>/gi, ' '));
  if (rest.length) entries.push({ time: null, flag: null, mentions: rest, event: null, text: null, placed: false, lat: null, lon: null, read: true });
  if (placemarks.length === 0) warnings.push('no Placemark elements found');
  fixes.sort(byTime);
  return {
    fixes,
    warnings,
    emergency: emergencyOf(entries),
    // false until checked against a current device; fieldNamesChecked says what has been checked.
    fieldNamesVerified: false,
    fieldNamesChecked: INREACH_KML_CHECK,
    note: 'KML field names and value formats (Elevation as "7906.00 m from MSL", Velocity in km/h, Course as "0.00 ° True", "Time UTC" as M/D/YYYY h:mm:ss AM/PM, True/False flags) were checked against real Garmin MapShare KML exports from 2018 with one point per file. Not checked, so still unverified: a current device, multi-point tracks, live fetch by region. A day-first date with day <= 12 cannot be told apart from month-first and is read month-first.',
    sosMessagesMayBeOmitted: true,
    emergencyNote: EMERGENCY_NOTE,
  };
}

/**
 * Parses a GeoJSON FeatureCollection / Feature / geometry into fixes.
 * Points take time from properties.time | timestamp | when. LineStrings take
 * per-vertex times from properties.coordTimes or coordinateProperties.times.
 * Coordinates are [lon, lat, elevation?]. Fixes without a time keep time:null.
 */
export function parseGeoJsonTrack(obj) {
  if (!obj || typeof obj !== 'object') throw new TypeError('GeoJSON object required');
  const warnings = [];
  const fixes = [];
  const entries = [];
  const wordsOf = new WeakMap(); // properties -> what they mention
  const fields = (props, out = new Map(), depth = 0) => {
    for (const [k, v] of Object.entries(props ?? {})) {
      if (v !== null && typeof v === 'object' && !Array.isArray(v)) { if (depth < 3) fields(v, out, depth + 1); } else if (!out.has(fieldKey(k)) || depth === 0) out.set(fieldKey(k), v);
    }
    return out;
  };
  const word = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() || null : null);
  const one = (data, i) => (i === null ? data : new Map([...data].map(([k, v]) => [k, Array.isArray(v) ? v[i] : FLAG_KEYS.has(k) || k === 'event' || k === 'text' || FREE_KEY.test(k) || SIGNAL_KEY.test(k) ? null : v])));
  const push = (c, t, all, i = null, props = null) => {
    const data = one(all, i), flag = flagOf(data), placed = Array.isArray(c) && validLatLon(c[1], c[0]);
    let time = t === null || t === undefined ? null : isoOrNull(t);
    if (time === null && i === null) { const ms = parseUsUtc(word(data.get('timeutc'))); if (ms !== null) time = new Date(ms).toISOString(); }
    const event = word(data.get('event')), text = word(data.get('text')) ?? word(data.get('message')), validGpsFix = truth(data.get('validgpsfix')).value;
    // The words of a whole line are said once, with the line.
    const { said, over } = signalIn(data);
    const mentions = flag.value === true || said || i !== null ? [] : wordsOf.get(props) ?? [];
    entries.push({ time, flag: flag.value, said, over, mentions, event, text, placed: placed && validGpsFix !== false, lat: placed ? c[1] : null, lon: placed ? c[0] : null, read: placed && time !== null && flag.readable });
    if (!placed) { warnings.push('coordinate skipped: not a valid [lon, lat]'); return; }
    if (time === null) warnings.push(t === null || t === undefined ? 'fix has no time' : `unparseable time ${JSON.stringify(t)}`);
    const v = data.get('velocitykmh') ?? data.get('velocity'), course = data.get('course'), h = Number.isFinite(c[2]) ? c[2] : null;
    fixes.push({
      time, lat: c[1], lon: c[0], elevM: heightOrNull(h, `fix ${fixes.length}`, warnings), elevRaw: h === 0 ? null : h,
      velocityKmh: typeof v === 'number' ? v : leadingNumber(typeof v === 'string' ? v : null),
      courseDeg: typeof course === 'number' ? course : null,
      event, text, validGpsFix, inEmergency: flag.value, ...(said ? { said } : {}), ...(over ? { over } : {}),
      source: 'geojson',
    });
  };
  const geom = (g, props) => {
    const data = fields(props), lone = g?.type === 'Point' || !g;
    if (props && !wordsOf.has(props)) wordsOf.set(props, mentionsIn(props));
    // A flag on a whole line is an entry of its own: it does not say at which position.
    if (!lone && g.type !== 'GeometryCollection' && ([...data].some(([k, v]) => FLAG_KEYS.has(k) && !Array.isArray(v)) || signalIn(data).said || signalIn(data).over || (props && wordsOf.get(props).length))) {
      const flag = flagOf(new Map([...data].filter(([, v]) => !Array.isArray(v))));
      const { said, over } = signalIn(data);
      entries.push({ time: null, flag: flag.value, said, over, mentions: flag.value === true || said ? [] : wordsOf.get(props), event: word(data.get('event')), text: word(data.get('text')), placed: false, lat: null, lon: null, read: flag.readable });
    }
    if (!g) { push(null, data.get('time') ?? data.get('timestamp') ?? data.get('when') ?? null, data, null, props); return; }
    const times = data.get('coordtimes') ?? data.get('times') ?? null;
    if (g.type === 'Point') push(g.coordinates, data.get('time') ?? data.get('timestamp') ?? data.get('when') ?? null, data, null, props);
    else if (g.type === 'MultiPoint' || g.type === 'LineString') {
      (g.coordinates ?? []).forEach((c, i) => push(c, Array.isArray(times) ? times[i] : null, data, i));
    } else if (g.type === 'MultiLineString') {
      (g.coordinates ?? []).forEach((line, j) => line.forEach((c, i) => push(c, Array.isArray(times?.[j]) ? times[j][i] : null, new Map([...data].map(([k, v]) => [k, Array.isArray(v) && Array.isArray(v[j]) ? v[j] : FLAG_KEYS.has(k) ? null : v])), i)));
    } else if (g.type === 'GeometryCollection') (g.geometries ?? []).forEach((x) => geom(x, props));
    else warnings.push(`geometry type ${g.type} ignored`);
  };
  if (obj.type === 'FeatureCollection') (Array.isArray(obj.features) ? obj.features : []).forEach((f) => geom(f?.geometry ?? null, f?.properties));
  else if (obj.type === 'Feature') geom(obj.geometry, obj.properties);
  else geom(obj, null);
  // Members of the file itself, beside its features.
  if (obj.type === 'FeatureCollection' || obj.type === 'Feature') {
    const { features, geometry, properties, ...around } = obj, own = { ...around, ...(obj.type === 'FeatureCollection' ? properties : {}) }, flag = flagOf(fields(own)), { said, over } = signalIn(fields(own)), mentions = mentionsIn(own);
    if (flag.value === true || said || over || mentions.length) entries.push({ time: null, flag: flag.value, said, over, mentions: flag.value === true || said ? [] : mentions, event: null, text: null, placed: false, lat: null, lon: null, read: true });
  }
  fixes.sort(byTime);
  return { fixes, warnings, emergency: emergencyOf(entries) };
}

// ---------- snapping ----------

function fixToLocal(fix, origin) {
  const altM = Number.isFinite(fix.altM) ? fix.altM : Number.isFinite(fix.elevM) ? fix.elevM : null;
  if (Number.isFinite(fix.x) && Number.isFinite(fix.y)) return { x: fix.x, y: fix.y, altM };
  if (Number.isFinite(fix.lat) && Number.isFinite(fix.lon)) {
    if (!origin) throw new TypeError('a lat/lon fix needs a polyline with an origin (use routePolylineKm)');
    return { ...toLocalKm(fix.lat, fix.lon, origin), altM };
  }
  throw new TypeError('fix needs x,y (km) or lat,lon');
}


const cums = new WeakMap(); // a leg's points -> the length up to each of them
function cumOf(path) {
  let c = cums.get(path);
  if (!c) {
    c = [0];
    for (let k = 1; k < path.length; k++) c.push(c[k - 1] + Math.hypot(path[k].x - path[k - 1].x, path[k].y - path[k - 1].y));
    cums.set(path, c);
  }
  return c;
}

/**
 * Nearest point on the route polyline to a fix, measured horizontally.
 * fix: { x, y, altM } in local km / metres, or { lat, lon, elevM }.
 * routePolyline: result of routePolylineKm, or a bare array of { x, y, altM }.
 * Altitude never enters the distance (see FLAGS). It is reported separately:
 *   altitudeDeltaM = fix altitude minus the route altitude interpolated at the
 *   snapped point (typical values); altitudeOutsideRangeM = how far the fix lies
 *   outside the interpolated min-max band (0 inside it); null when not computable.
 * offRoute is crossTrackKm > opts.offRouteThresholdKm, or null when the caller
 * gives no threshold. On a tie between two segments the earlier one wins, so a
 * fix exactly on a waypoint reports the segment ending there with t = 1.
 * opts.onlyLeg measures against that leg alone.
 */
export function snapToRoute(fix, routePolyline, opts = {}) {
  const pts = Array.isArray(routePolyline) ? routePolyline : routePolyline?.points;
  const origin = Array.isArray(routePolyline) ? opts.origin ?? null : routePolyline?.origin ?? null;
  if (!Array.isArray(pts) || pts.length < 2) throw new TypeError('route polyline needs at least two points');
  const p = fixToLocal(fix, origin);

  const legPaths = Array.isArray(routePolyline) ? null : routePolyline?.legPaths ?? null;
  // The nearest point first, in plain numbers: this runs for every fix of every track.
  let near = Infinity, at = -1, seg = 0, share = 0, x = 0, y = 0, along = 0, alongAt = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    // A leg with a waypoint that is not placed has no line: nothing is snapped to it.
    const path = legPaths ? legPaths[i] : [pts[i], pts[i + 1]];
    if (!path) continue;
    const cum = legPaths ? cumOf(path) : [0, Math.hypot(path[1].x - path[0].x, path[1].y - path[0].y)];
    if (opts.onlyLeg === undefined || opts.onlyLeg === i) {
      for (let k = 0; k < path.length - 1; k++) {
        const ux = path[k].x, uy = path[k].y, dx = path[k + 1].x - ux, dy = path[k + 1].y - uy, len2 = dx * dx + dy * dy;
        let f = len2 === 0 ? 0 : ((p.x - ux) * dx + (p.y - uy) * dy) / len2;
        f = f < 0 ? 0 : f > 1 ? 1 : f;
        const sx = ux + f * dx, sy = uy + f * dy, ex = p.x - sx, ey = p.y - sy, d = Math.sqrt(ex * ex + ey * ey);
        if (d < near - TIE_EPS_KM) { near = d; at = i; seg = k; share = f; x = sx; y = sy; alongAt = along; }
      }
    }
    along += cum[cum.length - 1];
  }
  let best = null;
  if (at >= 0) {
    const a = pts[at], b = pts[at + 1], path = legPaths ? legPaths[at] : [a, b], cum = legPaths ? cumOf(path) : [0, Math.hypot(b.x - a.x, b.y - a.y)];
    const legLen = cum[cum.length - 1], on = cum[seg] + share * (cum[seg + 1] - cum[seg]);
    // t is the share of the leg's own length, so it means the same on a mapped leg as on a chord.
    const t = legLen > 0 ? Math.min(1, on / legLen) : 0;
    const lerp = (key) => (Number.isFinite(a[key]) && Number.isFinite(b[key]) ? a[key] + t * (b[key] - a[key]) : null);
    best = {
      segmentIndex: at, t, crossTrackKm: near,
      horizontalCrossTrackKm: near, // same value; kept for callers written against the earlier 3D version
      distanceAlongKm: alongAt + on,
      point: { x, y, altM: lerp('altM'), altMinM: lerp('altMinM'), altMaxM: lerp('altMaxM') },
    };
  }
  const gaps = Array.isArray(routePolyline) ? [] : routePolyline?.gaps ?? [];
  if (best === null) {
    // No leg can be drawn: no two consecutive waypoints are placed on the terrain.
    return {
      segmentIndex: null, t: null, crossTrackKm: null, horizontalCrossTrackKm: null, distanceAlongKm: null,
      point: { x: null, y: null, altM: null, altMinM: null, altMaxM: null },
      routeLengthKm: 0, fractionOfRoute: null, distanceKind: 'horizontal', fixAltM: p.altM,
      altitudeDeltaM: null, altitudeOutsideRangeM: null, atWaypointId: null, atWaypointIndex: null,
      offRouteThresholdKm: null, offRoute: null,
      unavailable: { code: 'no-route-line', text: 'no two consecutive waypoints of this route are placed on the terrain, so progress along it is unavailable' },
    };
  }
  // Beyond the end of a drawn stretch, next to a missing one: the fix is on ground the line
  // does not cover, and its distance to the drawn end says nothing about the route.
  let unavailable = null;
  const edgeTol = opts.missingStretchToleranceKm ?? 2 * DEFAULTS.horizontalNoiseKm;
  if (gaps.length && best.crossTrackKm > edgeTol) {
    const i = best.segmentIndex;
    const atStart = best.t <= 1e-9, atEnd = best.t >= 1 - 1e-9;
    const gap = atEnd ? gaps.find((g) => g.fromIndex === i + 2 || g.fromIndex === i + 1)
      : atStart ? gaps.find((g) => g.toIndex === i - 1 || g.toIndex === i) : null;
    if (gap) unavailable = { code: 'missing-stretch', where: gap.where, text: `the fix is on the stretch ${gap.where} where a waypoint is not placed on the terrain, so progress along the route is unavailable there` };
  }

  const tol = opts.onWaypointToleranceKm ?? DEFAULTS.onWaypointToleranceKm;
  let atWaypointId = null;
  let atWaypointIndex = null;
  if (best.crossTrackKm <= tol) {
    for (const k of [best.segmentIndex, best.segmentIndex + 1]) {
      const q = pts[k];
      if (Math.hypot(best.point.x - q.x, best.point.y - q.y) <= tol) {
        atWaypointId = q.id ?? null;
        atWaypointIndex = k;
        break;
      }
    }
  }

  const { altM: routeAlt, altMinM: lo, altMaxM: hi } = best.point;
  let altitudeOutsideRangeM = null;
  if (p.altM !== null && lo !== null && hi !== null) {
    altitudeOutsideRangeM = p.altM < lo ? p.altM - lo : p.altM > hi ? p.altM - hi : 0;
  }
  const thr = opts.offRouteThresholdKm;
  return {
    ...best,
    routeLengthKm: along,
    fractionOfRoute: along > 0 ? best.distanceAlongKm / along : 0,
    distanceKind: 'horizontal',
    fixAltM: p.altM,
    altitudeDeltaM: p.altM !== null && routeAlt !== null ? p.altM - routeAlt : null,
    altitudeOutsideRangeM,
    atWaypointId,
    atWaypointIndex,
    offRouteThresholdKm: Number.isFinite(thr) ? thr : null,
    offRoute: unavailable ? null : (Number.isFinite(thr) ? best.crossTrackKm > thr : null),
    unavailable,
  };
}

// ---------- the height of a fix against the route ----------

/**
 * How far the height of a snapped fix lies outside the route: outside the listed range of its section, and
 * outside the route at the point itself (listed and ground height there). Negative is below. misfit when
 * either is over its limit. null where nothing can be compared.
 */
function heightAgainst(snap, poly, o) {
  if (snap.fixAltM === null || snap.segmentIndex === null) return null;
  const outside = (lo, hi) => (snap.fixAltM < lo ? snap.fixAltM - lo : snap.fixAltM > hi ? snap.fixAltM - hi : 0);
  const section = poly.legSections?.[snap.segmentIndex] ?? null, sectionM = section && section.loM !== null ? outside(section.loM, section.hiM) : null;
  const g = poly.groundAt?.(snap.point.x, snap.point.y) ?? null, listed = snap.point.altMinM !== null && snap.point.altMaxM !== null;
  const hs = [...(listed ? [snap.point.altMinM, snap.point.altMaxM] : []), ...(g === null ? [] : [g])];
  const pointM = hs.length ? outside(Math.min(...hs), Math.max(...hs)) : null;
  if (sectionM === null && pointM === null) return null;
  const limit = g !== null && poly.legKinds?.[snap.segmentIndex] === 'mapped' ? o.heightMisfitM : o.heightMisfitLinkM;
  const bySection = sectionM !== null && Math.abs(sectionM) > o.heightMisfitM;
  return { section, sectionM, pointM, misfit: bySection || (pointM !== null && Math.abs(pointM) > limit), by: bySection ? 'section' : 'point' };
}

/** The change of height between two consecutive fixes when it is large and fast, or null. */
function heightJump(prev, last, o) {
  if (!prev || !Number.isFinite(prev.elevM) || !Number.isFinite(last.elevM)) return null;
  const changeM = last.elevM - prev.elevM, minutes = (last.ms - prev.ms) / MIN_MS;
  return minutes > 0 && minutes <= o.heightJumpMinutes && Math.abs(changeM) >= o.heightJumpM ? { changeM, minutes } : null;
}

/**
 * snapToRoute, with the height of the fix held against the route. Adds heightFit:
 *   { status: 'fits' | 'chosen-by-height' | 'misfit' | 'no-height' | 'unchecked', ... }.
 * misfit carries byM (negative is below), by ('section' or 'point'), section, loM and hiM, altM.
 * prev is the fix before it: after a fast change of height no other section is chosen.
 */
export function snapFix(fix, prev, poly, opts = {}) {
  const o = { ...DEFAULTS, ...opts }, snap = snapToRoute(fix, poly, opts);
  const say = (s, heightFit) => ({ ...s, heightFit });
  if (snap.unavailable || snap.offRoute) return say(snap, { status: 'unchecked' });
  if (snap.fixAltM === null) return say(snap, { status: 'no-height' });
  const near = heightAgainst(snap, poly, o);
  if (!near) return say(snap, { status: 'unchecked' });
  const link = poly.legKinds?.[snap.segmentIndex] !== 'mapped';
  if (!near.misfit) return say(snap, { status: 'fits', pointM: near.pointM, link });
  if (Number.isFinite(opts.offRouteThresholdKm) && !heightJump(prev, fix, o)) {
    const best = new Map(); // the best-fitting leg of each other section
    for (let i = 0; i < poly.points.length - 1; i++) {
      if (i === snap.segmentIndex || (poly.legPaths && !poly.legPaths[i])) continue;
      const s = snapToRoute(fix, poly, { ...opts, onlyLeg: i });
      if (s.unavailable || s.offRoute) continue;
      const h = heightAgainst(s, poly, o);
      if (!h || h.misfit || h.pointM === null) continue;
      const key = h.section?.id ?? `leg ${i}`, out = Math.abs(h.pointM);
      if (!best.has(key) || out < best.get(key).out) best.set(key, { s, out, pointM: h.pointM, link: poly.legKinds?.[i] !== 'mapped' });
    }
    const [first, second] = [...best.values()].sort((a, b) => a.out - b.out);
    if (first && (!second || second.out - first.out > o.heightChoiceM)) return say(first.s, { status: 'chosen-by-height', pointM: first.pointM, link: first.link });
  }
  return say(snap, {
    status: 'misfit', by: near.by, byM: near.by === 'section' ? near.sectionM : near.pointM, sectionM: near.sectionM, pointM: near.pointM,
    altM: snap.fixAltM, section: near.section, loM: near.section?.loM ?? null, hiM: near.section?.hiM ?? null,
  });
}

/**
 * Every fix whose height does not fit the route, oldest first: { time, altM, byM, by, section, loM, hiM, lastFit },
 * lastFit being the latest earlier fix whose height did fit: { time, altM, place } or null.
 */
export function misfitsOf(fixes, route, opts = {}) {
  const { usable } = usableFixes(fixes);
  if (!usable.length) return [];
  const poly = routePolylineKm(route, opts.origin ?? null, { placement: opts.placement ?? null }), out = [];
  const snapOpts = { ...opts, onWaypointToleranceKm: opts.onWaypointToleranceKm ?? DEFAULTS.onWaypointToleranceKm };
  let lastFit = null;
  usable.forEach((f, i) => {
    if (!Number.isFinite(f.elevM)) return;
    const s = snapFix(f, usable[i - 1] ?? null, poly, snapOpts), h = s.heightFit, time = new Date(f.ms).toISOString();
    if (h.status === 'misfit') out.push({ time, altM: h.altM, byM: h.byM, by: h.by, section: h.section?.name ?? null, loM: h.loM, hiM: h.hiM, lastFit });
    else if (h.status === 'fits' || h.status === 'chosen-by-height') {
      lastFit = { time, altM: s.fixAltM, place: s.atWaypointId ? route.waypoints.find((w) => w.id === s.atWaypointId)?.name ?? s.atWaypointId : poly.legSections[s.segmentIndex]?.name ?? null };
    }
  });
  return out;
}

// ---------- progress ----------

// Fixes usable for position: timed, parseable and not marked invalid by the feed.
function usableFixes(fixes) {
  const usable = [];
  const ignored = { untimed: 0, unparseableTime: 0, invalid: 0, lastInvalidMs: null };
  for (const f of fixes ?? []) {
    if (f && f.validGpsFix === false) {
      ignored.invalid++;
      try { ignored.lastInvalidMs = Math.max(ignored.lastInvalidMs ?? -Infinity, toMs(f.time)); } catch { /* no usable time */ }
      continue;
    }
    if (!f || f.time === null || f.time === undefined) { ignored.untimed++; continue; }
    let ms;
    try { ms = toMs(f.time); } catch { ignored.unparseableTime++; continue; }
    usable.push({ ...f, ms });
  }
  usable.sort((a, b) => a.ms - b.ms);
  return { usable, ignored };
}

function ignoredCounts(ignored) {
  return {
    untimedFixesIgnored: ignored.untimed,
    unparseableTimeFixesIgnored: ignored.unparseableTime,
    invalidFixesIgnored: ignored.invalid,
    lastInvalidFixTime: ignored.lastInvalidMs === null ? null : new Date(ignored.lastInvalidMs).toISOString(),
  };
}

/**
 * Current progress of one member from their fixes.
 * opts: now (required for timeSinceLastFix/stale), windowMinutes, staleAfterMinutes,
 *   stationaryVerticalMph, stationaryAlongKmh, verticalNoiseM, horizontalNoiseKm,
 *   minRateSpanMinutes, offRouteThresholdKm, origin, utcOffsetMinutes (display only).
 * Fixes with validGpsFix:false, no time or an unparseable time are ignored and counted.
 * state: a rate decides only when its span is at least minRateSpanMinutes and the
 *   change is larger than twice the noise allowance. Vertical rate is tried first,
 *   then along-route speed (toward the summit = ascending). Otherwise 'stationary'
 *   (stateBasis says whether that means "inside the noise allowance") or, with
 *   fewer than two fixes or too short a span, 'unknown'.
 *   When the window's vertical change is inside the noise allowance, a longer span
 *   (up to longWindowMinutes) may decide instead: stateBasis 'vertical-rate-long-span',
 *   details in longSpan. See FLAGS for the rule and why wobble or an earlier move does not count.
 * stale and timeSinceLastFix use the last valid fix; now earlier than that fix
 *   sets clockSkew:true and stale:null.
 */
export function progressFor(fixes, route, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  const { usable: timed, ignored } = usableFixes(fixes);
  const nowMs = opts.now === undefined || opts.now === null ? null : toMs(opts.now);
  if (timed.length === 0) {
    return {
      hasFix: false, lastFixTime: null, section: null, altitudeM: null, verticalRateMph: null,
      state: 'unknown', stateBasis: 'insufficient-data', timeSinceLastFixMinutes: null, stale: null, clockSkew: null,
      offRoute: null, fixCount: 0, ...ignoredCounts(ignored),
    };
  }
  const poly = routePolylineKm(route, opts.origin ?? null, { placement: opts.placement ?? null });
  const snapOpts = { offRouteThresholdKm: opts.offRouteThresholdKm, onWaypointToleranceKm: o.onWaypointToleranceKm };
  const last = timed[timed.length - 1];
  const before = timed.length > 1 ? timed[timed.length - 2] : null;
  const snap = snapFix(last, before, poly, { ...o, ...snapOpts });
  // On a stretch with no placed line nothing along the route can be measured.
  const lost = snap.unavailable ?? null;
  // Near the line on the map, at a height the route does not have there: not progress either.
  const misfit = snap.heightFit.status === 'misfit' ? snap.heightFit : null;

  // Section containing the snapped segment (sections may span several waypoints).
  const idx = new Map(route.waypoints.map((w, i) => [w.id, i]));
  let section = null;
  for (const s of lost || misfit ? [] : route.sections ?? []) {
    const a = idx.get(s.from);
    const b = idx.get(s.to);
    if (a === undefined || b === undefined || snap.segmentIndex < a || snap.segmentIndex >= b) continue;
    let lenBefore = 0;
    let lenSection = 0;
    for (let i = a; i < b; i++) {
      // A leg without a line adds no length: the fraction then covers the drawn legs only.
      const l = poly.legPaths && !poly.legPaths[i] ? 0 : Math.hypot(poly.points[i + 1].x - poly.points[i].x, poly.points[i + 1].y - poly.points[i].y);
      if (i < snap.segmentIndex) lenBefore += l;
      else if (i === snap.segmentIndex) lenBefore += l * snap.t;
      lenSection += l;
    }
    section = {
      id: s.id, name: s.name ?? s.id, from: s.from, to: s.to,
      fraction: lenSection > 0 ? lenBefore / lenSection : 0,
    };
    break;
  }

  const windowStart = last.ms - o.windowMinutes * MIN_MS;
  const win = timed.filter((f) => f.ms >= windowStart);
  const first = win[0];
  const spanH = (last.ms - first.ms) / HOUR_MS;
  const minSpanH = o.minRateSpanMinutes / 60;

  let verticalRateMph = null;
  let verticalRateUncertaintyMph = null;
  let verticalDecides = false;
  let verticalMoved = false;
  const withElev = win.filter((f) => Number.isFinite(f.elevM));
  if (withElev.length >= 2) {
    const a = withElev[0];
    const b = withElev[withElev.length - 1];
    const h = (b.ms - a.ms) / HOUR_MS;
    if (h > 0) {
      verticalRateMph = (b.elevM - a.elevM) / h;
      // Each end may be wrong by the allowance, so the difference by twice that.
      verticalRateUncertaintyMph = (2 * o.verticalNoiseM) / h;
      verticalMoved = Math.abs(b.elevM - a.elevM) > 2 * o.verticalNoiseM;
      verticalDecides = h >= minSpanH && verticalMoved && Math.abs(verticalRateMph) > o.stationaryVerticalMph;
    }
  }
  let alongRouteKmh = null;
  let alongDecides = false;
  let alongMoved = false;
  const firstSnap = win.length >= 2 && spanH > 0 && !lost && !misfit ? snapFix(first, null, poly, { ...o, ...snapOpts }) : null;
  if (firstSnap && !firstSnap.unavailable && firstSnap.heightFit.status !== 'misfit') {
    const deltaKm = snap.distanceAlongKm - firstSnap.distanceAlongKm;
    alongRouteKmh = deltaKm / spanH;
    alongMoved = Math.abs(deltaKm) > 2 * o.horizontalNoiseKm;
    alongDecides = spanH >= minSpanH && alongMoved && Math.abs(alongRouteKmh) > o.stationaryAlongKmh;
  }

  // Slow movement: 60 m/h changes 30 m in the 30-minute window, which is no more than the
  // allowance, so the window alone would call it stationary for as long as it lasts.
  let longSpan = null;
  if (!verticalDecides && !verticalMoved && Number.isFinite(last.elevM)) {
    const longStart = last.ms - o.longWindowMinutes * MIN_MS;
    const older = timed.filter((f) => f.ms >= longStart && f.ms < windowStart && Number.isFinite(f.elevM));
    for (let i = older.length - 1; i >= 0 && longSpan === null; i--) {
      const a = older[i];
      const changeM = last.elevM - a.elevM;
      if (Math.abs(changeM) <= 2 * o.verticalNoiseM) continue;
      const h = (last.ms - a.ms) / HOUR_MS;
      const rateMph = changeM / h;
      // A fix near the middle of the span shows whether the change is still going on.
      const midMs = (a.ms + last.ms) / 2;
      const quarter = (last.ms - a.ms) / 4;
      let mid = null;
      for (const f of timed) {
        if (!Number.isFinite(f.elevM) || Math.abs(f.ms - midMs) > quarter) continue;
        if (mid === null || Math.abs(f.ms - midMs) < Math.abs(mid.ms - midMs)) mid = f;
      }
      const recentM = mid === null ? null : last.elevM - mid.elevM;
      const ongoing = recentM !== null && Math.sign(recentM) === Math.sign(changeM)
        && Math.abs(recentM) >= o.longSpanRecentShare * Math.abs(changeM);
      longSpan = {
        spanMinutes: h * 60, changeM, verticalRateMph: rateMph, recentChangeM: recentM,
        decides: h >= minSpanH && Math.abs(rateMph) > o.stationaryVerticalMph && ongoing,
        notDecidingReason: Math.abs(rateMph) <= o.stationaryVerticalMph ? 'below-rate-threshold'
          : mid === null ? 'no-fix-near-mid-span' : ongoing ? null : 'change-not-in-recent-half',
      };
    }
  }

  let state = 'unknown';
  let stateBasis = 'insufficient-data';
  if (verticalDecides) {
    state = verticalRateMph > 0 ? 'ascending' : 'descending';
    stateBasis = 'vertical-rate';
  } else if (alongDecides) {
    state = alongRouteKmh > 0 ? 'ascending' : 'descending';
    stateBasis = 'along-route';
  } else if (longSpan?.decides) {
    state = longSpan.verticalRateMph > 0 ? 'ascending' : 'descending';
    stateBasis = 'vertical-rate-long-span';
  } else if (win.length >= 2 && spanH >= minSpanH) {
    state = 'stationary';
    stateBasis = verticalMoved || alongMoved ? 'below-rate-threshold' : 'within-noise-allowance';
  }

  // The whole of the last time comes before one window of it: scatter alone can look like a step down.
  const quiet = movement(timed);
  const longQuiet = quiet.minutes !== null && quiet.minutes >= o.stoppedMinutes;
  if (longQuiet && state !== 'unknown') { state = 'stationary'; stateBasis = quiet.answer === 'still' ? 'no-movement' : 'little-or-no-movement'; }

  if (misfit) { state = 'unknown'; stateBasis = 'height-does-not-fit'; }

  const sinceMin = nowMs === null ? null : (nowMs - last.ms) / MIN_MS;
  const clockSkew = sinceMin === null ? null : sinceMin < 0;
  const result = {
    hasFix: true,
    lastFixTime: new Date(last.ms).toISOString(),
    position: { lat: last.lat ?? null, lon: last.lon ?? null, ...toLocalKmSafe(last, poly.origin) },
    section,
    atWaypointId: lost || misfit ? null : snap.atWaypointId,
    // The height the fix gave, and only that. What the route has at the point is kept apart from it.
    altitudeM: Number.isFinite(last.elevM) ? last.elevM : null,
    altitudeSource: Number.isFinite(last.elevM) ? 'fix' : null,
    routeAltitudeM: lost ? null : snap.point.altM,
    // Set for both answers after stoppedMinutes, so that no arrival is given on either. stoppedAnswer says which words
    // belong to it: 'still' (not moving since) or 'unsure' (little or no movement since).
    // movement: { answer: 'still' | 'unsure' | 'moving' | 'unknown', since, minutes }.
    stoppedSince: longQuiet ? quiet.since : null,
    stoppedAnswer: longQuiet ? quiet.answer : null,
    movement: quiet,
    altitudeDeltaM: lost ? null : snap.altitudeDeltaM,
    altitudeOutsideRangeM: lost ? null : snap.altitudeOutsideRangeM,
    // Whether the height of the fix fits the route there: see snapFix. heightMisfit is set when it does not.
    heightStatus: snap.heightFit.status,
    heightMisfit: misfit,
    // Less than a misfit, but enough to state: how far the height is from the route at the point, and whether that is a straight link.
    heightOff: !misfit && Math.abs(snap.heightFit.pointM ?? 0) > o.heightNoteM ? { byM: snap.heightFit.pointM, link: snap.heightFit.link } : null,
    heightJump: heightJump(before, last, o),
    // Set when the fix is on a stretch with no placed route line: { code, text }.
    progressUnavailable: lost,
    routeHasGaps: poly.hasGaps === true,
    // What the leg under the fix is measured along: 'mapped' or 'chord' (a straight line). Null without a placement.
    lineKind: lost ? null : poly.legKinds?.[snap.segmentIndex] ?? null,
    verticalRateMph,
    verticalRateUncertaintyMph,
    verticalRateRangeMph: verticalRateMph === null ? null
      : { min: verticalRateMph - verticalRateUncertaintyMph, max: verticalRateMph + verticalRateUncertaintyMph },
    minDetectableVerticalRateMph: spanH > 0 ? Math.max(o.stationaryVerticalMph, (2 * o.verticalNoiseM) / spanH) : null,
    alongRouteKmh,
    state,
    stateBasis,
    longSpan,
    noiseAllowance: { verticalM: o.verticalNoiseM, horizontalKm: o.horizontalNoiseKm, verified: false },
    window: { minutes: o.windowMinutes, fixCount: win.length, spanMinutes: spanH * 60, longMinutes: o.longWindowMinutes },
    distanceAlongKm: lost || misfit ? null : snap.distanceAlongKm,
    routeLengthKm: snap.routeLengthKm,
    crossTrackKm: lost ? null : snap.crossTrackKm,
    offRoute: lost ? null : snap.offRoute,
    timeSinceLastFixMinutes: sinceMin,
    staleAfterMinutes: o.staleAfterMinutes,
    stale: sinceMin === null || clockSkew ? null : sinceMin > o.staleAfterMinutes,
    clockSkew,
    fixCount: timed.length,
    ...ignoredCounts(ignored),
    routePositionsVerified: poly.positionsVerified,
  };
  if (Number.isFinite(opts.utcOffsetMinutes)) result.lastFixTimeLocal = formatLocal(last.ms, opts.utcOffsetMinutes);
  return result;
}

function toLocalKmSafe(fix, origin) {
  if (Number.isFinite(fix.x) && Number.isFinite(fix.y)) return { x: fix.x, y: fix.y };
  return toLocalKm(fix.lat, fix.lon, origin);
}

// ---------- dead reckoning ----------

function lerpFix(a, b, f) {
  const mix = (k) => (Number.isFinite(a[k]) && Number.isFinite(b[k]) ? a[k] + f * (b[k] - a[k]) : Number.isFinite(b[k]) ? b[k] : a[k] ?? null);
  return { lat: mix('lat'), lon: mix('lon'), elevM: mix('elevM') };
}

function horizKm(a, b) {
  const o = { lat0: a.lat, lon0: a.lon };
  const d = toLocalKm(b.lat, b.lon, o);
  return Math.hypot(d.x, d.y);
}

/**
 * Position estimate at `now` from recent lat/lon fixes. Always estimated:true.
 * Between two fixes: linear interpolation. After the last fix: the horizontal
 * velocity between the last fix and the latest earlier fix at least
 * minBaselineMinutes before it is carried forward for at most
 * maxExtrapolationMinutes (then held, capped:true). If no such fix exists, or the
 * two are closer than twice horizontalNoiseKm, the position is held at the last
 * fix and heldReason says why. Elevation is never extrapolated.
 * Once the last fix is older than staleAfterMinutes nothing is carried forward:
 * the position is held at the last fix with stale:true, heldReason 'last-fix-stale'
 * and a plain-language note. Every result after the last fix carries stale.
 * Invalid, untimed and unparseable-time fixes are ignored (same rule as progressFor).
 * uncertaintyKm is the horizontal distance extrapolated, null when not computable.
 */
export function estimateBetweenFixes(lastFixes, now, opts = {}) {
  const nowMs = toMs(now);
  const maxMin = opts.maxExtrapolationMinutes ?? DEFAULTS.maxExtrapolationMinutes;
  const minBaseMs = (opts.minBaselineMinutes ?? DEFAULTS.minBaselineMinutes) * MIN_MS;
  const noiseKm = opts.horizontalNoiseKm ?? DEFAULTS.horizontalNoiseKm;
  const staleMin = opts.staleAfterMinutes ?? DEFAULTS.staleAfterMinutes;
  const timed = usableFixes(lastFixes).usable.filter((f) => Number.isFinite(f.lat) && Number.isFinite(f.lon));
  if (timed.length === 0) return null;
  const iso = (ms) => new Date(ms).toISOString();
  const last = timed[timed.length - 1];
  const base = { time: iso(nowMs), estimated: true };

  if (nowMs <= timed[0].ms) {
    return {
      ...base, lat: timed[0].lat, lon: timed[0].lon, elevM: timed[0].elevM ?? null,
      method: 'held-at-first-fix', basedOn: [iso(timed[0].ms)], extrapolationMinutes: 0, capped: false, uncertaintyKm: null,
    };
  }
  if (nowMs <= last.ms) {
    let i = timed.length - 1;
    while (timed[i - 1].ms >= nowMs) i--;
    const a = timed[i - 1];
    const b = timed[i];
    const f = b.ms === a.ms ? 1 : (nowMs - a.ms) / (b.ms - a.ms);
    return {
      ...base, ...lerpFix(a, b, f), method: 'interpolated', basedOn: [iso(a.ms), iso(b.ms)],
      extrapolationMinutes: 0, capped: false, uncertaintyKm: horizKm(a, b) * Math.min(f, 1 - f),
    };
  }

  const elapsedMin = (nowMs - last.ms) / MIN_MS;
  const stale = elapsedMin > staleMin;
  const held = (heldReason) => ({
    ...base, lat: last.lat, lon: last.lon, elevM: last.elevM ?? null, method: 'held-at-last-fix', heldReason,
    basedOn: [iso(last.ms)], extrapolationMinutes: elapsedMin, capped: false, uncertaintyKm: null,
    stale, staleAfterMinutes: staleMin,
    ...(stale ? { note: `last fix is ${Math.round(elapsedMin)} min old, over the ${staleMin} min stale limit: shown at the last fix, not moved forward; the present position is unknown` } : {}),
  });
  if (timed.length === 1) return held('single-fix');
  // Two fixes seconds apart turn metres of jitter into a large velocity, so they are not a baseline.
  let prev = null;
  for (let i = timed.length - 2; i >= 0; i--) {
    if (last.ms - timed[i].ms >= minBaseMs) { prev = timed[i]; break; }
  }
  if (prev === null) return held('baseline-too-short');
  if (horizKm(prev, last) < 2 * noiseKm) return held('movement-within-noise-allowance');
  // A stale fix says where the member was, not where they are heading now.
  if (stale) return held('last-fix-stale');

  const usedMin = Math.min(elapsedMin, maxMin);
  const f = 1 + (usedMin * MIN_MS) / (last.ms - prev.ms);
  const pos = lerpFix(prev, last, f);
  return {
    ...base, lat: pos.lat, lon: pos.lon,
    elevM: last.elevM ?? null, elevationHeldAtLastFix: true,
    method: 'dead-reckoned', basedOn: [iso(prev.ms), iso(last.ms)],
    extrapolationMinutes: elapsedMin, capped: elapsedMin > maxMin,
    uncertaintyKm: horizKm(last, pos),
    stale: false, staleAfterMinutes: staleMin,
  };
}
