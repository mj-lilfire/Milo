// Case replay engine: validation, loading and step-by-step replay of the teaching
// cases in data/cases/. Everything here restates what the case file says; nothing
// is judged, ranked or filled in. A position is given only where the account
// supports one, and anything interpolated is marked estimated.

import { routePolylineKm } from './routes.js';

export const TIME_CERTAINTIES = Object.freeze(['reported', 'approximate', 'disputed']);
export const ENTRY_KINDS = Object.freeze(['movement', 'decision', 'incident', 'weather', 'rescue', 'outcome']);
export const OUTCOMES = Object.freeze(['success', 'accident', 'mixed']);

export const POSITION_BASIS = Object.freeze({
  waypoint: 'route waypoint',
  altitude: 'altitude along the route line, approximate',
  interpolated: 'interpolated along the route line between two entries of this team, estimated',
});

/** Statements a view must show wherever a replay or a "what if" run is shown. */
export const HONESTY = Object.freeze([
  Object.freeze({ id: 'reconstruction', text: 'This replay is a reconstruction from published accounts, mostly secondary sources. It is not a record made at the time and it is not complete.' }),
  Object.freeze({ id: 'times', text: 'Each time carries the certainty the sources give it: reported, approximate or disputed. An entry with a date but no time of day is placed by its order in the account, not by a clock time.' }),
  Object.freeze({ id: 'disputed', text: 'Where published accounts conflict, the point is shown as disputed with each version and its source. The tool does not choose between them.' }),
  Object.freeze({ id: 'lessons', text: 'Lessons and contributing factors are those stated by the cited sources. They are not the tool\'s judgement.' }),
  Object.freeze({ id: 'what-if', text: 'A "what if" run is the simulator\'s output under a different input. It is not a claim about what would have happened.' }),
  Object.freeze({ id: 'roles', text: 'People are described by role and team, never by name.' }),
  Object.freeze({ id: 'positions', text: 'The map shows the place of the entry being read: a route waypoint (camp positions are unverified) or a point placed by altitude along a straight-chord route line. It is approximate. An entry gives the place of the event and names the teams it involves; it does not say each named team was there, so no team is drawn at it. Where an entry gives more than one place or is disputed, the point drawn is one reading and is marked as such. Where the account gives no place that can be drawn, no position is shown.' }),
]);

export const WHAT_IF_NOTE = HONESTY.find((h) => h.id === 'what-if').text;

export const FLAGS = Object.freeze([
  'Replay order: entries are ordered by local date; entries with a time of day are ordered by that time; an entry with a date only keeps the place it has in the case file among that day\'s entries (orderBasis says which applied).',
  'Step positions: a waypoint position is the route file\'s waypoint (positionVerified is false for every camp at present); an altitude-only position is a straight-line interpolation by altitude between the two route waypoints whose typical altitudes bracket it, and is withheld when the altitude lies outside the route or fits more than one stretch.',
  'Altitudes in a case are the figures its sources give and can differ from the route file\'s waypoint altitudes; the step keeps the case figure and the map position uses the route waypoint.',
  'Team tracks use only entries that list the team. An entry lists every team it involves and gives the place of the event, so a listed team was not necessarily there (a base camp radio operator listed on a call from the summit ridge, for example). A team is not a single point: its entries can describe different members in different places at the same time, so an interpolated position is a drawing aid marked estimated, never a statement of where anyone was. No interpolation is made across an entry of that team that has no position, across entries without a time of day, or backwards in time. The Replay view uses neither tracks nor interpolation for its map: it draws the place of the current entry only, because the case files give no place per team.',
  'Links from disputed points to steps are made automatically from wording: a disputed point is tied to the entry that shares most of its distinctive words (a point about when something happened only to entries whose time is marked disputed, a point naming a day only to entries of that day). Many disputed points are left unlinked; a link can be wrong; each carries its basis. stepsWithDisputedTime lists every entry whose time the case marks disputed, linked or not.',
  'caseToPlanInput fills only fields the case states. A summit day is read only for a team the case places on the summit, or above the top camp after a departure entry. The departure camp and time are taken only from that team\'s last camp entry before its high point, and only when that entry has a time of day and departure wording (leave, start, set off, depart); everything else is listed in leftToUser. oxygen: null in its output means "not filled", not "no supplemental oxygen".',
]);

const DAY_MS = 86400000;
const MIN_MS = 60000;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string' && v.trim().length > 0;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isKebab = (v) => typeof v === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v);

// ---------- time ----------

/** Parses a case-local "YYYY-MM-DD" or "YYYY-MM-DDTHH:MM"; null when malformed or not a real date. */
export function parseCaseTime(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(typeof s === 'string' ? s : '');
  if (!m) return null;
  const [y, mo, d] = [m[1], m[2], m[3]].map(Number);
  const hasTime = m[4] !== undefined;
  const h = hasTime ? Number(m[4]) : 0;
  const mi = hasTime ? Number(m[5]) : 0;
  const cal = new Date(Date.UTC(y, mo - 1, d));
  if (cal.getUTCFullYear() !== y || cal.getUTCMonth() !== mo - 1 || cal.getUTCDate() !== d || h > 23 || mi > 59) return null;
  return { date: `${m[1]}-${m[2]}-${m[3]}`, precision: hasTime ? 'minute' : 'day', localMs: Date.UTC(y, mo - 1, d, h, mi), minutesOfDay: hasTime ? h * 60 + mi : null };
}

function localDateOf(ms, utcOffsetMinutes) {
  return new Date(ms + utcOffsetMinutes * MIN_MS).toISOString().slice(0, 10);
}

// A query time: epoch ms, a Date, a case-local string, or an ISO string with Z/offset.
function queryTime(time, utcOffsetMinutes) {
  if (isNum(time)) return { ms: time, wholeDay: false };
  if (time instanceof Date && Number.isFinite(time.getTime())) return { ms: time.getTime(), wholeDay: false };
  const local = parseCaseTime(time);
  if (local) {
    const ms = local.localMs - utcOffsetMinutes * MIN_MS;
    return local.precision === 'day' ? { ms: ms + DAY_MS - 1, wholeDay: true } : { ms, wholeDay: false };
  }
  if (typeof time === 'string' && /(Z|[+-]\d{2}:\d{2})$/.test(time)) {
    const ms = Date.parse(time);
    if (Number.isFinite(ms)) return { ms, wholeDay: false };
  }
  throw new TypeError(`invalid time ${JSON.stringify(time)}: need epoch milliseconds, a Date, a case-local "YYYY-MM-DD" or "YYYY-MM-DDTHH:MM", or an ISO string with Z or an offset`);
}

// ---------- validation ----------

function checkSources(sources, path, errors) {
  if (!Array.isArray(sources) || sources.length === 0) {
    errors.push(`${path}.sources: no source; every entry needs at least one {url, quote}`);
    return;
  }
  sources.forEach((s, i) => {
    const p = `${path}.sources[${i}]`;
    if (!isObj(s)) { errors.push(`${p}: expected an object`); return; }
    if (!isStr(s.url)) errors.push(`${p}.url: expected non-empty string`);
    if (!isStr(s.quote)) errors.push(`${p}.quote: expected non-empty string`);
    if (s.note !== undefined && !isStr(s.note)) errors.push(`${p}.note: expected non-empty string when present`);
  });
}

function checkCited(list, path, textKey, errors) {
  if (!Array.isArray(list)) { errors.push(`${path}: expected an array`); return; }
  list.forEach((it, i) => {
    const p = `${path}[${i}]`;
    if (!isObj(it)) { errors.push(`${p}: expected an object`); return; }
    if (!isStr(it[textKey])) errors.push(`${p}.${textKey}: expected non-empty string`);
    checkSources(it.sources, p, errors);
  });
}

/**
 * Schema errors for one case file (empty list = valid). Pass { route } to also
 * check that every place.waypointId exists on that route.
 */
export function validateCase(caseData, { route = null } = {}) {
  const errors = [];
  const c = caseData;
  if (!isObj(c)) return ['case: expected an object'];
  if (!isKebab(c.id)) errors.push('id: expected kebab-case string');
  for (const k of ['title', 'summary']) if (!isStr(c[k])) errors.push(`${k}: expected non-empty string`);
  for (const k of ['peakId', 'routeId']) if (!isKebab(c[k])) errors.push(`${k}: expected kebab-case string`);
  if (!OUTCOMES.includes(c.outcome)) errors.push(`outcome: expected one of ${OUTCOMES.join(', ')}`);
  if (!Number.isInteger(c.utcOffsetMinutes) || c.utcOffsetMinutes < -720 || c.utcOffsetMinutes > 840) errors.push('utcOffsetMinutes: expected integer in [-720,840]');

  const from = parseCaseTime(c.dateRange?.from);
  const to = parseCaseTime(c.dateRange?.to);
  if (!isObj(c.dateRange) || !from || !to || from.precision !== 'day' || to.precision !== 'day') errors.push('dateRange: expected {from, to} as YYYY-MM-DD');
  else if (from.localMs > to.localMs) errors.push('dateRange: from is after to');

  const teamIds = new Set();
  if (!Array.isArray(c.teams) || c.teams.length === 0) errors.push('teams: expected a non-empty array');
  else {
    c.teams.forEach((t, i) => {
      const p = `teams[${i}]`;
      if (!isObj(t)) { errors.push(`${p}: expected an object`); return; }
      if (!isKebab(t.id)) errors.push(`${p}.id: expected kebab-case string`);
      else if (teamIds.has(t.id)) errors.push(`${p}.id: duplicate id "${t.id}"`);
      else teamIds.add(t.id);
      if (!isStr(t.label)) errors.push(`${p}.label: expected non-empty string`);
      if (t.size !== null && !(Number.isInteger(t.size) && t.size > 0)) errors.push(`${p}.size: expected positive integer or null`);
      if (t.style !== null && !isStr(t.style)) errors.push(`${p}.style: expected non-empty string or null`);
    });
  }

  const wpIds = route && Array.isArray(route.waypoints) ? new Set(route.waypoints.map((w) => w.id)) : null;
  if (route && isKebab(c.routeId) && route.id !== c.routeId) errors.push(`routeId: case is on "${c.routeId}" but the route given is "${route.id}"`);

  const timelineLength = Array.isArray(c.timeline) ? c.timeline.length : 0;
  if (!Array.isArray(c.timeline) || c.timeline.length === 0) errors.push('timeline: expected a non-empty array');
  else {
    c.timeline.forEach((e, i) => {
      const p = `timeline[${i}]`;
      if (!isObj(e)) { errors.push(`${p}: expected an object`); return; }
      if (!parseCaseTime(e.time)) errors.push(`${p}.time: expected a real date as YYYY-MM-DD or YYYY-MM-DDTHH:MM (local time)`);
      if (!TIME_CERTAINTIES.includes(e.timeCertainty)) errors.push(`${p}.timeCertainty: expected one of ${TIME_CERTAINTIES.join(', ')}`);
      if (!ENTRY_KINDS.includes(e.kind)) errors.push(`${p}.kind: expected one of ${ENTRY_KINDS.join(', ')}`);
      if (!isStr(e.event)) errors.push(`${p}.event: expected non-empty string`);
      // An empty list is an entry about the mountain or the season rather than one team.
      if (!Array.isArray(e.teamIds)) errors.push(`${p}.teamIds: expected an array of team ids (may be empty)`);
      else {
        e.teamIds.forEach((id) => { if (!teamIds.has(id)) errors.push(`${p}.teamIds: unknown team "${id}"`); });
        if (new Set(e.teamIds).size !== e.teamIds.length) errors.push(`${p}.teamIds: duplicate team id`);
      }
      if (!isObj(e.place)) errors.push(`${p}.place: expected {waypointId, altM, description}`);
      else {
        const { waypointId, altM, description } = e.place;
        if (waypointId !== null && !isKebab(waypointId)) errors.push(`${p}.place.waypointId: expected kebab-case string or null`);
        else if (waypointId !== null && wpIds && !wpIds.has(waypointId)) errors.push(`${p}.place.waypointId: "${waypointId}" is not a waypoint of route "${route.id}"`);
        if (altM !== null && !(isNum(altM) && altM >= 0 && altM <= 9000)) errors.push(`${p}.place.altM: expected number in [0,9000] or null`);
        if (!isStr(description)) errors.push(`${p}.place.description: expected non-empty string`);
      }
      checkSources(e.sources, p, errors);
    });
  }

  if (!Array.isArray(c.decisionPoints)) errors.push('decisionPoints: expected an array');
  else {
    c.decisionPoints.forEach((d, i) => {
      const p = `decisionPoints[${i}]`;
      if (!isObj(d)) { errors.push(`${p}: expected an object`); return; }
      if (!Number.isInteger(d.timelineIndex) || d.timelineIndex < 0 || d.timelineIndex >= timelineLength) errors.push(`${p}.timelineIndex: expected an index into timeline`);
      if (!isStr(d.decision)) errors.push(`${p}.decision: expected non-empty string`);
      if (!isStr(d.informationAvailable)) errors.push(`${p}.informationAvailable: expected non-empty string`);
      if (d.alternativesInSources !== null && !isStr(d.alternativesInSources)) errors.push(`${p}.alternativesInSources: expected non-empty string or null`);
      checkSources(d.sources, p, errors);
    });
  }

  if (!isObj(c.weather) || !isStr(c.weather.summary)) errors.push('weather: expected {summary, sources}');
  else checkSources(c.weather.sources, 'weather', errors);

  checkCited(c.factorsCitedBySources, 'factorsCitedBySources', 'factor', errors);
  checkCited(c.lessonsCitedBySources, 'lessonsCitedBySources', 'lesson', errors);

  if (!Array.isArray(c.disputed)) errors.push('disputed: expected an array');
  else {
    c.disputed.forEach((d, i) => {
      const p = `disputed[${i}]`;
      if (!isObj(d)) { errors.push(`${p}: expected an object`); return; }
      if (!isStr(d.point)) errors.push(`${p}.point: expected non-empty string`);
      if (!Array.isArray(d.versions) || d.versions.length === 0) errors.push(`${p}.versions: expected a non-empty array`);
      else {
        d.versions.forEach((v, j) => {
          const q = `${p}.versions[${j}]`;
          if (!isObj(v)) { errors.push(`${q}: expected an object`); return; }
          if (!isStr(v.account)) errors.push(`${q}.account: expected non-empty string`);
          checkSources(v.sources, q, errors);
        });
      }
    });
  }

  if (!Array.isArray(c.notFound) || !c.notFound.every(isStr)) errors.push('notFound: expected an array of non-empty strings (may be empty)');
  if (!isObj(c.verification) || !isStr(c.verification.method)) errors.push('verification: expected an object with a method');

  // Optional extra notes such as northSideNote: {summary, sources}.
  for (const [k, v] of Object.entries(c)) {
    if (!/Note$/.test(k)) continue;
    if (!isObj(v) || !isStr(v.summary)) errors.push(`${k}: expected {summary, sources}`);
    else checkSources(v.sources, k, errors);
  }
  return errors;
}

// ---------- index and loader ----------

/** The data/cases/index.json content for a list of case files. */
export function buildCaseIndex(cases) {
  return {
    cases: cases
      .map((c) => ({ id: c.id, title: c.title, peakId: c.peakId, routeId: c.routeId, outcome: c.outcome, dateRange: { from: c.dateRange.from, to: c.dateRange.to }, file: `${c.id}.json` }))
      .sort((a, b) => (a.dateRange.from < b.dateRange.from ? -1 : a.dateRange.from > b.dateRange.from ? 1 : a.id < b.id ? -1 : 1)),
  };
}

/**
 * Case loader with injected I/O (same convention as createRouteLoader).
 *   Browser: createCaseLoader({ fetch: window.fetch.bind(window), baseUrl: './data/' })
 *   Node:    createCaseLoader({ readFile: (p) => fs.readFile(p, 'utf8'), baseUrl: '/abs/path/data/' })
 */
export function createCaseLoader({ fetch, readFile, baseUrl = './data/' } = {}) {
  if (typeof fetch !== 'function' && typeof readFile !== 'function') throw new TypeError('createCaseLoader: provide fetch or readFile');
  const base = baseUrl.endsWith('/') ? baseUrl : baseUrl + '/';

  async function readJson(rel) {
    const url = base + rel;
    if (typeof readFile === 'function') {
      const raw = await readFile(url);
      return JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw));
    }
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Failed to load ${url}: HTTP ${res.status}`);
    return res.json();
  }

  /** { cases: [{ id, title, peakId, routeId, outcome, dateRange, file }] } */
  async function loadIndex() {
    const index = await readJson('cases/index.json');
    if (!isObj(index) || !Array.isArray(index.cases)) throw new Error('cases/index.json: expected { cases: [...] }');
    return index;
  }

  /** Loads one case. errors holds validation problems; the data is returned regardless. */
  async function loadCase(caseId) {
    if (!isKebab(caseId)) throw new TypeError(`loadCase: invalid case id "${caseId}"`);
    const caseData = await readJson(`cases/${caseId}.json`);
    const errors = validateCase(caseData);
    if (isObj(caseData) && caseData.id !== caseId) errors.push(`id: file ${caseId}.json holds case "${caseData.id}"`);
    return { caseData, errors };
  }

  /** Loads a case with its route and peak (for buildReplay). errors includes waypoint checks against the route. */
  async function loadCaseWithRoute(caseId) {
    const { caseData, errors } = await loadCase(caseId);
    const [route, peaks] = await Promise.all([readJson(`routes/${caseData.routeId}.json`), readJson('peaks.json')]);
    const peak = peaks.find((p) => p.id === caseData.peakId) ?? null;
    const all = errors.length ? errors : validateCase(caseData, { route });
    if (!peak) all.push(`peakId: "${caseData.peakId}" is not in peaks.json`);
    return { caseData, route, peak, errors: all };
  }

  return { loadIndex, loadCase, loadCaseWithRoute };
}

// ---------- route geometry ----------

function routeLine(route, peak) {
  const pts = routePolylineKm(route, peak);
  const cumKm = [0];
  for (let i = 1; i < pts.length; i++) cumKm.push(cumKm[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  return { pts, cumKm, wps: route.waypoints };
}

// Point at route parameter s = waypoint index + fraction of the chord to the next waypoint.
function pointAtParam(line, s) {
  const last = line.wps.length - 1;
  const i = Math.min(Math.max(Math.floor(s), 0), Math.max(last - 1, 0));
  const f = last === 0 ? 0 : Math.min(Math.max(s - i, 0), 1);
  const a = line.wps[i];
  const b = line.wps[Math.min(i + 1, last)];
  const pa = line.pts[i];
  const pb = line.pts[Math.min(i + 1, last)];
  return {
    lat: a.lat + (b.lat - a.lat) * f,
    lon: a.lon + (b.lon - a.lon) * f,
    xKm: pa.x + (pb.x - pa.x) * f,
    yKm: pa.y + (pb.y - pa.y) * f,
    routeAltM: pa.altM + (pb.altM - pa.altM) * f,
    routeKm: line.cumKm[i] + (line.cumKm[Math.min(i + 1, last)] - line.cumKm[i]) * f,
    fromWaypointId: a.id,
    toWaypointId: b.id,
  };
}

function paramAtRouteKm(line, km) {
  const last = line.cumKm.length - 1;
  for (let i = 0; i < last; i++) {
    const span = line.cumKm[i + 1] - line.cumKm[i];
    if (km <= line.cumKm[i + 1] || i === last - 1) return i + (span > 0 ? Math.min(Math.max((km - line.cumKm[i]) / span, 0), 1) : 0);
  }
  return 0;
}

/**
 * Position for a case place: { position, positionBasis, noPositionReason }.
 * position is null unless the place names a route waypoint or gives an altitude
 * that fits exactly one stretch of the route line.
 */
export function positionForPlace(place, route, peak) {
  return resolvePlace(place, routeLine(route, peak), route);
}

function resolvePlace(place, line, route) {
  const none = (reason) => ({ position: null, positionBasis: null, noPositionReason: reason });
  if (!isObj(place)) return none('the account gives no place');
  if (place.waypointId !== null && place.waypointId !== undefined) {
    const i = line.wps.findIndex((w) => w.id === place.waypointId);
    if (i < 0) return none(`waypoint "${place.waypointId}" is not on route "${route.id}"`);
    const w = line.wps[i];
    return {
      position: {
        lat: w.lat, lon: w.lon, xKm: line.pts[i].x, yKm: line.pts[i].y,
        altM: isNum(place.altM) ? place.altM : w.altM.typical,
        altMBasis: isNum(place.altM) ? 'figure given in the case sources' : 'route waypoint typical altitude; the case gives none',
        routeAltM: w.altM.typical,
        waypointId: w.id, waypointName: w.name,
        routeParam: i, routeKm: line.cumKm[i],
        positionBasis: POSITION_BASIS.waypoint,
        approximate: w.positionVerified !== true,
        positionVerified: w.positionVerified === true,
      },
      positionBasis: POSITION_BASIS.waypoint,
      noPositionReason: null,
    };
  }
  if (!isNum(place.altM)) return none('the account names no route waypoint and gives no altitude');
  const params = [];
  for (let i = 0; i < line.pts.length - 1; i++) {
    const a = line.pts[i].altM;
    const b = line.pts[i + 1].altM;
    if (!isNum(a) || !isNum(b)) continue;
    if (place.altM < Math.min(a, b) || place.altM > Math.max(a, b)) continue;
    const s = i + (a === b ? 0 : (place.altM - a) / (b - a));
    if (!params.some((p) => Math.abs(p - s) < 1e-9)) params.push(s);
  }
  if (params.length === 0) return none(`altitude ${place.altM} m lies outside the altitudes of the route waypoints`);
  if (params.length > 1) return none(`altitude ${place.altM} m fits more than one stretch of the route line`);
  const pt = pointAtParam(line, params[0]);
  return {
    position: {
      lat: pt.lat, lon: pt.lon, xKm: pt.xKm, yKm: pt.yKm,
      altM: place.altM, altMBasis: 'figure given in the case sources', routeAltM: pt.routeAltM,
      waypointId: null, waypointName: null,
      betweenWaypointIds: [pt.fromWaypointId, pt.toWaypointId],
      routeParam: params[0], routeKm: pt.routeKm,
      positionBasis: POSITION_BASIS.altitude,
      approximate: true,
      positionVerified: false,
    },
    positionBasis: POSITION_BASIS.altitude,
    noPositionReason: null,
  };
}

// ---------- replay ----------

// Days in date order; inside a day, timed entries are sorted by time into the
// slots timed entries hold in the file, and date-only entries keep their slots.
function replayOrder(timeline) {
  const parsed = timeline.map((e, i) => ({ i, t: parseCaseTime(e.time) }));
  const byDay = new Map();
  for (const p of parsed) {
    if (!byDay.has(p.t.date)) byDay.set(p.t.date, []);
    byDay.get(p.t.date).push(p);
  }
  const out = [];
  for (const date of [...byDay.keys()].sort()) {
    const day = byDay.get(date);
    const timed = day.filter((p) => p.t.precision === 'minute').sort((a, b) => a.t.localMs - b.t.localMs || a.i - b.i);
    let k = 0;
    for (const p of day) out.push(p.t.precision === 'minute' ? timed[k++] : p);
  }
  return out;
}

const STOP = new Set(('about above after again against along also another around because before behind being below between both came come could does down during each either from further given gives going have having into later least less many more most much near never next none only other over same several should since some such than that their them then there these they this those through under until upon very were what when where whether which while whose with within without would been made make said says account accounts source sources report reports reported record records team teams member members climber climbers expedition time times date day days night morning evening january february march april june july august september october november december').split(' '));
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

// Distinctive words of a text: lower case, common endings dropped, no numbers or month names.
function words(text) {
  const out = new Set();
  for (const w of String(text).toLowerCase().match(/[a-z][a-z'’-]*/g) ?? []) {
    const bare = w.replace(/['’]s$/, '');
    const t = bare.replace(/(?:ing|ed|es|s)$/, '').length >= 4 ? bare.replace(/(?:ing|ed|es|s)$/, '') : bare;
    if (t.length >= 4 && !STOP.has(t) && !STOP.has(w)) out.add(t);
  }
  return out;
}

// "MM-DD" for each "8 May" or "4-5 February" in a text.
function daysNamedIn(text) {
  const out = new Set();
  const re = new RegExp(`\\b(\\d{1,2})(?:\\s*[-–]\\s*(\\d{1,2}))?\\s+(${MONTHS.join('|')})\\b`, 'gi');
  let m;
  while ((m = re.exec(String(text))) !== null) {
    const mm = String(MONTHS.indexOf(m[3].toLowerCase()) + 1).padStart(2, '0');
    for (const d of [m[1], m[2]]) if (d !== undefined) out.add(`${mm}-${d.padStart(2, '0')}`);
  }
  return out;
}

// Linking is deliberately narrow: a disputed point is tied only to the entry (or
// up to three tied entries) that carries most of its distinctive wording. A point
// about when something happened is matched only against entries whose time is
// marked disputed; a point that names a day only against entries of that day.
// Words are weighted by rarity across the timeline so team names count for little.
const DISPUTE_LINK = Object.freeze({ minShare: 0.5, minSharedWords: 2, minSharedWordsUnanchored: 3, maxTied: 3 });
const TIME_QUESTION = /^(when|time|start time|date)\b/i;

function linkDisputed(disputed, steps) {
  const stepWords = steps.map((s) => words(`${s.event} ${s.place.description}`));
  const df = new Map();
  for (const sw of stepWords) for (const w of sw) df.set(w, (df.get(w) ?? 0) + 1);
  const weight = (w) => Math.log((steps.length + 1) / ((df.get(w) ?? 0) + 0.5));
  return disputed.map((d, index) => {
    const pw = [...words(d.point)];
    const total = pw.reduce((a, w) => a + weight(w), 0);
    const days = daysNamedIn(d.point);
    const aboutTime = TIME_QUESTION.test(d.point.trim());
    const anchored = aboutTime || days.size > 0;
    let best = [];
    steps.forEach((s, si) => {
      if (total <= 0 || (aboutTime && s.timeCertainty !== 'disputed') || (days.size && !days.has(s.localDate.slice(5)))) return;
      const shared = pw.filter((w) => stepWords[si].has(w));
      if (shared.length < (anchored ? DISPUTE_LINK.minSharedWords : DISPUTE_LINK.minSharedWordsUnanchored)) return;
      const share = shared.reduce((a, w) => a + weight(w), 0) / total;
      if (share < DISPUTE_LINK.minShare) return;
      if (best.length && share < best[0].share - 1e-9) return;
      if (best.length && share > best[0].share + 1e-9) best = [];
      best.push({ si, shared, share });
    });
    // Tied entries must each be a strong match, or none is singled out.
    if (best.length > DISPUTE_LINK.maxTied || (best.length > 1 && best[0].shared.length < DISPUTE_LINK.minSharedWordsUnanchored)) best = [];
    const why = [aboutTime ? 'its time is marked disputed' : null, days.size ? 'it is on a day the disputed point names' : null].filter(Boolean);
    const links = best.map((m) => ({
      stepIndex: m.si, sharedWords: m.shared, share: Math.round(m.share * 100) / 100,
      basis: `automatic: of all entries this one shares most wording ("${m.shared.join(', ')}") with the disputed point${why.length ? `; ${why.join(' and ')}` : ''}. The link may be wrong.`,
    }));
    return {
      index, point: d.point, versions: d.versions,
      stepIndexes: links.map((l) => l.stepIndex),
      links,
      linkNote: links.length ? 'Linked automatically by wording; other entries may also be affected.' : 'Not linked to an entry: the wording does not single one out. The point may still bear on several entries.',
    };
  });
}

function buildTracks(teams, steps) {
  return teams.map((team) => {
    const own = steps.filter((s) => s.teams.some((t) => t.id === team.id));
    const points = [];
    const segments = [];
    let prev = null; // previous positioned own step
    let brokenBy = null; // own step without a position since prev
    for (const s of own) {
      if (!s.position) { brokenBy = brokenBy ?? s; continue; }
      const point = {
        stepIndex: s.index, time: s.time, timeMs: s.timeMs, timePrecision: s.timePrecision, timeCertainty: s.timeCertainty,
        position: s.position, positionBasis: s.positionBasis, estimated: false,
      };
      if (prev) {
        let reason = null;
        if (brokenBy) reason = `entry ${brokenBy.index} for this team between the two has no position in the account`;
        else if (prev.timePrecision !== 'minute' || s.timePrecision !== 'minute') reason = 'one or both entries have a date but no time of day';
        else if (s.timeMs <= prev.timeMs) reason = 'the two entries are not separated in time (they may describe different members)';
        segments.push({
          fromStepIndex: prev.index, toStepIndex: s.index, fromTimeMs: prev.timeMs, toTimeMs: s.timeMs,
          canInterpolate: reason === null,
          noInterpolationReason: reason,
          estimated: true,
          timeCertaintyOfEnds: [prev.timeCertainty, s.timeCertainty],
          basis: reason === null ? POSITION_BASIS.interpolated : null,
        });
      }
      points.push(point);
      prev = s;
      brokenBy = null;
    }
    return {
      teamId: team.id, label: team.label, size: team.size,
      membersMayBeApart: team.size !== 1,
      note: team.size === 1 ? null : 'Entries for this team can describe different members in different places; the track joins entries, not people.',
      ownStepIndexes: own.map((s) => s.index),
      unpositionedStepIndexes: own.filter((s) => !s.position).map((s) => s.index),
      points, segments,
    };
  });
}

/**
 * Builds the replay of one case on its route.
 * Returns { caseId, title, ..., steps, tracks, decisionPoints, disputed, factors,
 * lessons, weather, notKnown, honesty, flags }. Throws when the case is invalid
 * or the route/peak do not belong to it.
 */
export function buildReplay(caseData, route, peak) {
  const errors = validateCase(caseData);
  if (errors.length) {
    const err = new Error(`buildReplay: invalid case (${errors.length} problem${errors.length === 1 ? '' : 's'}): ${errors.slice(0, 3).join('; ')}`);
    err.errors = errors;
    throw err;
  }
  if (!isObj(route) || route.id !== caseData.routeId) throw new Error(`buildReplay: case "${caseData.id}" is on route "${caseData.routeId}", got "${route?.id}"`);
  if (!isObj(peak) || peak.id !== caseData.peakId) throw new Error(`buildReplay: case "${caseData.id}" is on peak "${caseData.peakId}", got "${peak?.id}"`);

  const off = caseData.utcOffsetMinutes;
  const line = routeLine(route, peak);
  const teamById = new Map(caseData.teams.map((t) => [t.id, t]));
  const decisionsByEntry = new Map();
  caseData.decisionPoints.forEach((d, i) => {
    if (!decisionsByEntry.has(d.timelineIndex)) decisionsByEntry.set(d.timelineIndex, []);
    decisionsByEntry.get(d.timelineIndex).push(i);
  });

  const stepIndexOfEntry = new Map();
  const steps = replayOrder(caseData.timeline).map(({ i, t }, index) => {
    const e = caseData.timeline[i];
    stepIndexOfEntry.set(i, index);
    const timeMs = t.localMs - off * MIN_MS;
    const placed = resolvePlace(e.place, line, route);
    return {
      index,
      timelineIndex: i,
      time: e.time,
      localDate: t.date,
      timePrecision: t.precision,
      timeCertainty: e.timeCertainty,
      timeMs, // start of the local day when timePrecision is "day"
      timeEndMs: t.precision === 'day' ? timeMs + DAY_MS - 1 : timeMs,
      timeUtc: t.precision === 'minute' ? new Date(timeMs).toISOString() : null,
      orderBasis: t.precision === 'minute' ? 'time of day given in the account' : 'date only: placed by its order in the case file among that day\'s entries',
      teams: e.teamIds.map((id) => ({ id, label: teamById.get(id).label })),
      teamIds: [...e.teamIds],
      kind: e.kind,
      event: e.event,
      place: { waypointId: e.place.waypointId, altM: e.place.altM, description: e.place.description },
      position: placed.position,
      positionBasis: placed.positionBasis,
      noPositionReason: placed.noPositionReason,
      sources: e.sources,
      decisionPointIndexes: decisionsByEntry.get(i) ?? [],
      disputedIndexes: [],
    };
  });

  const decisionPoints = caseData.decisionPoints.map((d, index) => ({
    index,
    timelineIndex: d.timelineIndex,
    stepIndex: stepIndexOfEntry.get(d.timelineIndex),
    decision: d.decision,
    informationAvailable: d.informationAvailable,
    alternativesInSources: d.alternativesInSources,
    alternativesNote: d.alternativesInSources === null ? 'The sources read give no alternative that was considered.' : null,
    sources: d.sources,
  }));

  const disputed = linkDisputed(caseData.disputed, steps);
  for (const d of disputed) for (const si of d.stepIndexes) steps[si].disputedIndexes.push(d.index);

  const additionalNotes = Object.entries(caseData)
    .filter(([k]) => /Note$/.test(k))
    .map(([key, v]) => ({ key, summary: v.summary, sources: v.sources }));

  return {
    caseId: caseData.id,
    title: caseData.title,
    peakId: caseData.peakId,
    routeId: caseData.routeId,
    outcome: caseData.outcome,
    dateRange: caseData.dateRange,
    summary: caseData.summary,
    utcOffsetMinutes: off,
    timeBasis: 'Times are local times as given in the accounts, at the fixed UTC offset stated in the case.',
    teams: caseData.teams.map((t) => ({ ...t, sizeNote: t.size === null ? 'size not stated in the sources read' : null })),
    steps,
    routeLine: line, // straight chords between route waypoints, in the peak's local km frame
    tracks: buildTracks(caseData.teams, steps),
    decisionPoints,
    disputed,
    stepsWithDisputedTime: steps.filter((s) => s.timeCertainty === 'disputed').map((s) => s.index),
    factorsCitedBySources: caseData.factorsCitedBySources,
    lessonsCitedBySources: caseData.lessonsCitedBySources,
    weather: caseData.weather,
    additionalNotes,
    notKnown: {
      heading: 'Not found in the sources read',
      note: 'These are gaps in the reconstruction. An absence here or in the timeline is not evidence that something did not happen.',
      items: [...caseData.notFound],
      stepsWithoutPosition: steps.filter((s) => !s.position).length,
      stepsWithoutTimeOfDay: steps.filter((s) => s.timePrecision === 'day').length,
      teamsWithoutSize: caseData.teams.filter((t) => t.size === null).map((t) => t.id),
    },
    positionsVerified: false,
    verification: caseData.verification,
    honesty: HONESTY,
    flags: FLAGS,
  };
}

// ---------- stepping ----------

const indexOf = (stepOrIndex) => (isObj(stepOrIndex) ? stepOrIndex.index : stepOrIndex);

export function nextStep(replay, stepOrIndex) {
  const i = indexOf(stepOrIndex);
  if (i === null || i === undefined) return replay.steps[0] ?? null;
  return Number.isInteger(i) && i >= -1 ? replay.steps[i + 1] ?? null : null;
}

export function prevStep(replay, stepOrIndex) {
  const i = indexOf(stepOrIndex);
  return Number.isInteger(i) && i >= 1 ? replay.steps[i - 1] ?? null : null;
}

/**
 * What the replay shows at a time. A date-only step counts as reached once its
 * day is over, or once a later step of the same day with a time of day has been
 * reached; until then it is listed under sameDayTimeNotStated.
 * Returns { timeMs, localDate, reached, current, atTime, sameDayTimeNotStated, upcoming }.
 */
export function stepsAt(replay, time) {
  const { ms, wholeDay } = queryTime(time, replay.utcOffsetMinutes);
  const localDate = localDateOf(ms, replay.utcOffsetMinutes);
  let lastTimed = -1;
  replay.steps.forEach((s) => { if (s.timePrecision === 'minute' && s.timeMs <= ms) lastTimed = s.index; });
  const reached = [];
  const sameDayTimeNotStated = [];
  for (const s of replay.steps) {
    if (s.timePrecision === 'minute') { if (s.timeMs <= ms) reached.push(s); continue; }
    if (s.timeEndMs <= ms || (s.index < lastTimed && s.timeMs <= ms)) reached.push(s);
    else if (s.localDate === localDate) sameDayTimeNotStated.push(s);
  }
  const reachedSet = new Set(reached.map((s) => s.index));
  return {
    timeMs: ms,
    localDate,
    wholeDay,
    reached,
    current: reached[reached.length - 1] ?? null,
    atTime: reached.filter((s) => (wholeDay ? s.localDate === localDate : s.timePrecision === 'minute' && s.timeMs === ms)),
    sameDayTimeNotStated,
    upcoming: replay.steps.find((s) => !reachedSet.has(s.index) && !sameDayTimeNotStated.includes(s)) ?? null,
  };
}

/**
 * Where the account places one team at a time.
 *   stated:     the track point at exactly this time, or null
 *   lastStated: the latest track point at or before it (where the team was last
 *               placed, not where it is), or null
 *   nextStated: the next track point after it, or null
 *   estimated:  only with { interpolate: true } and only inside a segment that
 *               can be interpolated: a point along the route line, estimated:true
 */
export function teamPositionAt(replay, teamId, time, { interpolate = false } = {}) {
  const track = replay.tracks.find((t) => t.teamId === teamId);
  if (!track) throw new Error(`teamPositionAt: unknown team "${teamId}"`);
  const { ms } = queryTime(time, replay.utcOffsetMinutes);
  let last = null;
  let next = null;
  for (const p of track.points) {
    const reachedAt = p.timePrecision === 'minute' ? p.timeMs : p.timeMs + DAY_MS - 1;
    if (reachedAt <= ms) last = p;
    else { next = p; break; }
  }
  const stated = last && last.timePrecision === 'minute' && last.timeMs === ms ? last : null;
  let estimated = null;
  let noEstimateReason = null;
  if (!stated && last && next) {
    const seg = track.segments.find((g) => g.fromStepIndex === last.stepIndex && g.toStepIndex === next.stepIndex);
    if (!seg || !seg.canInterpolate) noEstimateReason = seg?.noInterpolationReason ?? 'no segment joins these entries';
    else if (interpolate) {
      const f = (ms - seg.fromTimeMs) / (seg.toTimeMs - seg.fromTimeMs);
      const km = last.position.routeKm + (next.position.routeKm - last.position.routeKm) * f;
      const line = replay.routeLine;
      const pt = pointAtParam(line, paramAtRouteKm(line, km));
      estimated = {
        lat: pt.lat, lon: pt.lon, xKm: pt.xKm, yKm: pt.yKm, routeKm: pt.routeKm,
        altM: null, // the account gives no altitude here
        routeAltM: pt.routeAltM,
        estimated: true,
        positionBasis: POSITION_BASIS.interpolated,
        betweenStepIndexes: [seg.fromStepIndex, seg.toStepIndex],
        timeCertaintyOfEnds: seg.timeCertaintyOfEnds,
        note: 'Even pace along a straight-chord route line is assumed between the two entries. The account does not say where the team was in between, and its members may have been apart.',
      };
    } else noEstimateReason = 'interpolation not requested';
  } else if (!stated) {
    noEstimateReason = !last && !next ? 'the account never places this team' : !last ? 'before the first entry that places this team' : 'after the last entry that places this team';
  }
  return { teamId, timeMs: ms, stated, lastStated: last, nextStated: next, estimated, noEstimateReason };
}

// ---------- plan input for a "what if" ----------

const NO_SUMMIT_DAY = 'the case has no entry naming this team at the summit and no timed entry saying it left a camp for the summit, so no summit day is read for it';
const DEPARTURE_WORDING = /\b(leaves?|left|starts?|started|sets? (?:off|out)|depart(?:s|ed)?)\b/i;

/**
 * One team's summit day as the simulator's plan input. Only what the case states
 * is filled; every other field is null (or an empty list) and named in leftToUser.
 * Returns { planInput, leftToUser: [{ field, reason }], stated: [{ field, value,
 * basis, timelineIndex?, timeCertainty? }], caveats, context, whatIfNote, honesty }.
 */
export function caseToPlanInput(caseData, route, peak, teamId) {
  const replay = buildReplay(caseData, route, peak);
  const team = caseData.teams.find((t) => t.id === teamId);
  if (!team) throw new Error(`caseToPlanInput: case "${caseData.id}" has no team "${teamId}"`);
  const leftToUser = [];
  const stated = [];
  const leave = (field, reason) => leftToUser.push({ field, reason });
  const state = (field, value, basis, step = null) => stated.push({ field, value, basis, ...(step ? { timelineIndex: step.timelineIndex, stepIndex: step.index, timeCertainty: step.timeCertainty } : {}) });

  const own = replay.steps.filter((s) => s.teamIds.includes(teamId));
  const placed = own.filter((s) => s.position && s.position.waypointId !== null);
  const wpIndex = new Map(route.waypoints.map((w, i) => [w.id, i]));
  const wpKind = new Map(route.waypoints.map((w) => [w.id, w.kind]));
  const summitWp = route.waypoints.find((w) => w.kind === 'summit') ?? null;
  const isCamp = (id) => wpKind.get(id) === 'camp' || wpKind.get(id) === 'basecamp';

  // Summit day: the first entry placing the team on the summit, else its highest
  // entry above the top camp. A team never placed above the top camp has none.
  const topCampIndex = Math.max(-1, ...route.waypoints.map((w, i) => (isCamp(w.id) ? i : -1)));
  let target = summitWp ? placed.find((s) => s.position.waypointId === summitWp.id) ?? null : null;
  let summitDayBasis = null;
  if (target) summitDayBasis = 'date of the first entry that names this team with the summit as its place';
  else if (placed.length) {
    const top = Math.max(...placed.map((s) => wpIndex.get(s.position.waypointId)));
    if (top > topCampIndex) {
      target = placed.find((s) => wpIndex.get(s.position.waypointId) === top);
      summitDayBasis = 'no entry names this team at the summit; this is the date of the highest waypoint entry that names it, above the top camp';
    }
  }

  // Departure: the team's last camp entry below and before the target, taken only
  // when it has a time of day, departure wording, and is within 36 h of the target.
  let departure = null;
  if (target) {
    const ti = wpIndex.get(target.position.waypointId);
    for (let k = placed.indexOf(target) - 1; k >= 0; k--) {
      const s = placed[k];
      if (wpIndex.get(s.position.waypointId) >= ti || !isCamp(s.position.waypointId)) continue;
      if (s.timePrecision === 'minute' && DEPARTURE_WORDING.test(s.event) && target.timeMs - s.timeMs <= 36 * 3600000) departure = s;
      break;
    }
  }
  // Without a summit entry or a departure entry the high point alone does not show a summit attempt.
  if (target && !departure && !(summitWp && target.position.waypointId === summitWp.id)) {
    target = null;
    summitDayBasis = null;
  }

  const startDate = own.length ? own[0].localDate : null;
  if (startDate) state('startDate', startDate, 'date of this team\'s first entry in the case timeline; the case does not state when its expedition or acclimatisation began', own[0]);
  else leave('startDate', 'the case timeline has no entry for this team');

  const dayOf = (date) => Math.round((parseCaseTime(date).localMs - parseCaseTime(startDate).localMs) / DAY_MS);

  // Itinerary: one row per local day from startDate to the summit day.
  const itinerary = [];
  if (startDate && target) {
    const lastDay = dayOf(target.localDate);
    const byDay = new Map();
    for (const s of placed) {
      const d = dayOf(s.localDate);
      if (d > lastDay) continue;
      if (!byDay.has(d)) byDay.set(d, []);
      byDay.get(d).push(s);
    }
    let unknownHigh = 0;
    let unknownSleep = 0;
    for (let d = 0; d <= lastDay; d++) {
      const today = byDay.get(d) ?? [];
      const tomorrow = byDay.get(d + 1) ?? [];
      const high = today.length ? today.reduce((a, s) => (wpIndex.get(s.position.waypointId) > wpIndex.get(a.position.waypointId) ? s : a)) : null;
      const lastToday = today[today.length - 1] ?? null;
      const firstTomorrow = tomorrow[0] ?? null;
      // A sleeping place is filled only when the day ends and the next day begins at the same camp.
      const sleep = d < lastDay && lastToday && firstTomorrow && lastToday.position.waypointId === firstTomorrow.position.waypointId && isCamp(lastToday.position.waypointId)
        ? lastToday.position.waypointId : null;
      if (!high) unknownHigh++;
      if (!sleep) unknownSleep++;
      itinerary.push({
        sleepWaypointId: sleep,
        highWaypointId: high ? high.position.waypointId : null,
        note: [
          high ? `highest waypoint in this team's entries for ${high.localDate} (timeline entry ${high.timelineIndex})` : 'the case has no placed entry for this team on this day',
          sleep ? 'sleeping place: the day\'s last entry and the next day\'s first entry are both at this camp' : 'sleeping place not stated',
        ].join('; '),
      });
    }
    state('itinerary', `${itinerary.length} days`, 'one row per local day from startDate to the summit day; rows are filled only from this team\'s own waypoint entries');
    if (unknownHigh) leave('itinerary[].highWaypointId', `not stated for ${unknownHigh} of ${itinerary.length} days`);
    if (unknownSleep) leave('itinerary[].sleepWaypointId', `not stated for ${unknownSleep} of ${itinerary.length} days`);
  } else {
    leave('itinerary', NO_SUMMIT_DAY);
  }

  const summitPush = { fromWaypointId: null, startTimeLocal: null, turnaroundTimeLocal: null, dayIndex: null };
  const caveats = [];
  if (departure) {
    summitPush.fromWaypointId = departure.position.waypointId;
    state('summitPush.fromWaypointId', summitPush.fromWaypointId, `camp of the departure entry: ${departure.event}`, departure);
  } else {
    leave('summitPush.fromWaypointId', target ? 'no entry with a time of day says this team left a camp for the summit' : NO_SUMMIT_DAY);
  }
  if (departure) {
    summitPush.startTimeLocal = departure.time.slice(11);
    summitPush.dayIndex = dayOf(departure.localDate);
    state('summitPush.startTimeLocal', summitPush.startTimeLocal, `time of the departure entry, certainty "${departure.timeCertainty}"`, departure);
    state('summitPush.dayIndex', summitPush.dayIndex, `days from startDate to ${departure.localDate}, the date of the departure entry`, departure);
    if (departure.timeCertainty !== 'reported') caveats.push(`summitPush.startTimeLocal ${summitPush.startTimeLocal} is marked "${departure.timeCertainty}" in the case.`);
  } else {
    leave('summitPush.startTimeLocal', 'the case has no entry giving a time of day at which this team left its top camp');
    if (target) {
      summitPush.dayIndex = dayOf(target.localDate);
      state('summitPush.dayIndex', summitPush.dayIndex, `days from startDate to ${target.localDate} (${summitDayBasis})`, target);
      caveats.push('summitPush.dayIndex is the day of the high point; the start may have been the evening before.');
    } else leave('summitPush.dayIndex', NO_SUMMIT_DAY);
  }
  caveats.push('A case entry lists every team it involves and gives the place of the event, which is not necessarily where every listed team was.');
  const disputedEntry = (step) => Boolean(step) && (step.timeCertainty === 'disputed' || step.disputedIndexes.length > 0);
  const reached = Boolean(target && summitWp && target.position.waypointId === summitWp.id);
  // 'marked': the case file marks the entry disputed. 'linked': only an automatic wording link ties a disputed point to it.
  const disputeBasis = (step) => (!disputedEntry(step) ? null : step.timeCertainty === 'disputed' ? 'marked' : 'linked');
  if (reached && disputeBasis(target) === 'marked') caveats.push(`The summit entry for this team (timeline entry ${target.timelineIndex}) is marked disputed in the case: accounts differ on it, so the summit day read here is one version.`);
  else if (reached && disputeBasis(target) === 'linked') caveats.push(`A disputed point is linked to the summit entry for this team (timeline entry ${target.timelineIndex}). The link is automatic, by wording, and may be wrong.`);
  if (team.size !== 1) caveats.push('The case entries for this team can describe different members; the simulator input describes one party.');
  if (target && !reached) caveats.push('The case has no entry naming this team at the summit.');
  const turnaroundMentions = {
    disputedIndexes: replay.disputed.filter((d) => /turn-?around/i.test(d.point)).map((d) => d.index),
    decisionPointIndexes: replay.decisionPoints.filter((d) => /turn-?around/i.test(`${d.decision} ${d.informationAvailable}`)).map((d) => d.index),
  };
  leave('summitPush.turnaroundTimeLocal', turnaroundMentions.disputedIndexes.length
    ? 'the turnaround time is a disputed point in this case; see context.turnaroundMentions'
    : 'the case does not state a planned turnaround time for this team as a single figure');

  leave('team[0].residenceAltM', 'not in the case');
  leave('team[0].priorAcclimatisation', 'not in the case');
  leave('team[0].oxygen', team.style ? 'not in the case as bottle counts or flow rates; the team style text in context.teamStyle is all the case gives. null here means not filled, not "no supplemental oxygen"' : 'not in the case');
  leave('weatherSeries', 'the case holds a prose weather summary from its sources (context.weatherSummary), not a numeric series');
  leave('thresholdKmh', 'not in the case');

  state('utcOffsetMinutes', caseData.utcOffsetMinutes, 'UTC offset stated in the case file');
  state('team[0].id', team.id, 'team id in the case file');
  state('team[0].label', team.label, 'team label in the case file (a role description, not a name)');

  return {
    planInput: {
      route,
      peak,
      startDate,
      utcOffsetMinutes: caseData.utcOffsetMinutes,
      itinerary,
      summitPush,
      team: [{ id: team.id, label: team.label, residenceAltM: null, priorAcclimatisation: null, oxygen: null }],
      weatherSeries: null,
      thresholdKmh: null,
    },
    leftToUser,
    stated,
    caveats,
    context: {
      caseId: caseData.id,
      teamId,
      teamStyle: team.style,
      teamSize: team.size,
      summitDate: target ? target.localDate : null,
      summitDayBasis,
      reachedSummitInCase: reached,
      // True where the entry the summit day is read from is itself marked disputed or tied to a disputed point.
      summitEntryDisputed: reached && disputedEntry(target),
      highPointEntryDisputed: disputedEntry(target),
      highPointEntryDisputeBasis: disputeBasis(target),
      departureTimeCertainty: departure ? departure.timeCertainty : null,
      highPointStepIndex: target ? target.index : null,
      departureStepIndex: departure ? departure.index : null,
      weatherSummary: caseData.weather.summary,
      turnaroundMentions,
      membersMayBeApart: team.size !== 1,
    },
    whatIfNote: WHAT_IF_NOTE,
    honesty: HONESTY,
  };
}
