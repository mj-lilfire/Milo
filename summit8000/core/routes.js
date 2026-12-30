// Route and peak dataset: schema validation, local-coordinate geometry and a loader.
// Runs unchanged in Node 22 and in a browser (no node: imports; I/O is injected).

export const HAZARD_TYPES = Object.freeze(['avalanche', 'serac', 'crevasse', 'rockfall', 'icefall', 'wind', 'exposure', 'cold', 'altitude', 'crowding', 'fall']);
export const WAYPOINT_KINDS = Object.freeze(['basecamp', 'camp', 'feature', 'summit']);

// Local-frame scale factors (project convention): km per degree of longitude at the equator / of latitude.
export const KM_PER_DEG_LON_EQ = 111.32;
export const KM_PER_DEG_LAT = 110.95;

// Summit waypoint must sit this close to the peak's lat/lon, since the peak is the local origin.
export const SUMMIT_TOLERANCE_KM = 1.5;

// Dataset-wide caveats. UI and report code should surface these wherever route data is shown.
export const FLAGS = Object.freeze([
  'Route figures come from web-search extracts of the cited pages (research notes routes_nepal_tibet.md and routes_pakistan.md) and were not checked at source, except on a route that carries a "verification" object: that object gives the date and method of the re-check and lists what is still unverified.',
  'Waypoint positions are approximate (positionVerified:false) unless stated; a polyline built from them is a schematic line, not a surveyed track, and must be checked against the terrain model.',
  'A summit position counts as checked only where the peak has coordsVerified:true; its coordsBasis then says which page it was read on, previousCoords (where present) keeps the value a supported correction replaced and demSummit records how far the terrain model\'s nearest high point lies from it. Where coordsVerified is false the position is a recalled value, a search extract, or a value read on one page that the checked research did not set verified, as coordsBasis states; a terrain high point is recorded in demSummit and never used as the position. Waypoint positions are unverified unless positionVerified is true.',
  'utcOffsetMinutes on a route is the civil time offset used to display local times for that route. It is a fixed offset, not a time-zone rule; a route without it has no stated offset and callers must say which offset they assumed.',
  'The first waypoint is the base camp unless the route carries a flag starting "start-above-basecamp:<waypointId>", used where no base-camp altitude is sourced: no waypoint may carry an invented altitude.',
  'Hazard severity 1-3 is an editorial ordinal encoding of qualitative source wording, not a probability or a measured value.',
  'null means no sourced value. An empty hazards list means not sourced, not hazard-free.',
  'Route length from waypoint chords is a lower bound on the distance actually travelled.',
  '2026-season items are recorded only as flags marked unverified.',
  'This dataset supports planning, briefing and review. It carries no go/no-go judgement.',
]);

export const UTC_OFFSET_MINUTES_RANGE = Object.freeze({ min: -720, max: 840 });

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isStr = (v) => typeof v === 'string' && v.length > 0;
const isStrOrNull = (v) => v === null || isStr(v);
const isKebab = (v) => typeof v === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v);

function checkRange(v, path, errors, { nullable }) {
  if (v === null) {
    if (!nullable) errors.push(`${path}: must not be null`);
    return;
  }
  if (!isObj(v) || !isNum(v.min) || !isNum(v.max)) {
    errors.push(`${path}: expected {min,max} numbers${nullable ? ' or null' : ''}`);
    return;
  }
  if (v.min < 0) errors.push(`${path}: min must be >= 0`);
  if (v.min > v.max) errors.push(`${path}: min ${v.min} > max ${v.max}`);
}

function checkLatLon(o, path, errors) {
  if (!isNum(o.lat) || o.lat < -90 || o.lat > 90) errors.push(`${path}.lat: expected number in [-90,90]`);
  if (!isNum(o.lon) || o.lon < -180 || o.lon > 180) errors.push(`${path}.lon: expected number in [-180,180]`);
}

/** Returns a list of schema errors for peaks.json content (empty list = valid). */
export function validatePeaks(peaks) {
  const errors = [];
  if (!Array.isArray(peaks)) return ['peaks: expected an array'];
  const seen = new Set();
  peaks.forEach((p, i) => {
    const path = `peaks[${i}]`;
    if (!isObj(p)) { errors.push(`${path}: expected an object`); return; }
    if (!isKebab(p.id)) errors.push(`${path}.id: expected kebab-case string`);
    else if (seen.has(p.id)) errors.push(`${path}.id: duplicate id "${p.id}"`);
    else seen.add(p.id);
    if (!isStr(p.name)) errors.push(`${path}.name: expected non-empty string`);
    if (!isNum(p.elevationM) || p.elevationM < 8000 || p.elevationM > 9000) errors.push(`${path}.elevationM: expected number in [8000,9000]`);
    checkLatLon(p, path, errors);
    if (!isStr(p.range)) errors.push(`${path}.range: expected non-empty string`);
    if (!Array.isArray(p.countries) || p.countries.length === 0 || !p.countries.every(isStr)) errors.push(`${path}.countries: expected non-empty array of strings`);
    if (typeof p.coordsVerified !== 'boolean') errors.push(`${path}.coordsVerified: expected boolean`);
    if (!Array.isArray(p.routes) || !p.routes.every(isKebab)) errors.push(`${path}.routes: expected array of kebab-case route ids`);
    // Optional provenance of the summit position.
    if (p.coordsBasis !== undefined && !isStr(p.coordsBasis)) errors.push(`${path}.coordsBasis: expected non-empty string when present`);
    if (p.previousCoords !== undefined) {
      if (!isObj(p.previousCoords)) errors.push(`${path}.previousCoords: expected {lat,lon} when present`);
      else checkLatLon(p.previousCoords, `${path}.previousCoords`, errors);
    }
    if (p.demSummit !== undefined) {
      const d = p.demSummit;
      if (!isObj(d)) errors.push(`${path}.demSummit: expected an object when present`);
      else {
        if (!isNum(d.elevM) || d.elevM < 0 || d.elevM > 9000) errors.push(`${path}.demSummit.elevM: expected number in [0,9000]`);
        if (!isNum(d.offsetM) || d.offsetM < 0) errors.push(`${path}.demSummit.offsetM: expected number >= 0`);
        // Where the peak is on a finer terrain file, the 30 m model's figure is kept beside it.
        if (d.glo30 !== undefined) {
          const g = d.glo30;
          if (!isObj(g)) errors.push(`${path}.demSummit.glo30: expected an object when present`);
          else {
            if (!isNum(g.elevM) || g.elevM < 0 || g.elevM > 9000) errors.push(`${path}.demSummit.glo30.elevM: expected number in [0,9000]`);
            if (!isNum(g.offsetM) || g.offsetM < 0) errors.push(`${path}.demSummit.glo30.offsetM: expected number >= 0`);
          }
        }
      }
    }
  });
  return errors;
}

/** Returns a list of schema errors for one route file (empty list = valid). */
export function validateRoute(route) {
  const errors = [];
  if (!isObj(route)) return ['route: expected an object'];
  if (!isKebab(route.id)) errors.push('id: expected kebab-case string');
  if (!isKebab(route.peakId)) errors.push('peakId: expected kebab-case string');
  if (!isStr(route.name)) errors.push('name: expected non-empty string');

  if (!isObj(route.season)) errors.push('season: expected an object');
  else for (const k of ['main', 'summitWindow', 'notes']) {
    if (!isStrOrNull(route.season[k])) errors.push(`season.${k}: expected string or null`);
  }

  const wpIds = new Set();
  if (!Array.isArray(route.waypoints) || route.waypoints.length < 2) {
    errors.push('waypoints: expected an array of at least 2 waypoints');
  } else {
    route.waypoints.forEach((w, i) => {
      const path = `waypoints[${i}]`;
      if (!isObj(w)) { errors.push(`${path}: expected an object`); return; }
      if (!isKebab(w.id)) errors.push(`${path}.id: expected kebab-case string`);
      else if (wpIds.has(w.id)) errors.push(`${path}.id: duplicate id "${w.id}"`);
      else wpIds.add(w.id);
      if (!isStr(w.name)) errors.push(`${path}.name: expected non-empty string`);
      if (!WAYPOINT_KINDS.includes(w.kind)) errors.push(`${path}.kind: expected one of ${WAYPOINT_KINDS.join('|')}`);
      checkLatLon(w, path, errors);
      const a = w.altM;
      if (!isObj(a) || !isNum(a.min) || !isNum(a.max) || !isNum(a.typical)) errors.push(`${path}.altM: expected {min,max,typical} numbers`);
      else if (!(a.min <= a.typical && a.typical <= a.max)) errors.push(`${path}.altM: expected min <= typical <= max`);
      if (typeof w.positionVerified !== 'boolean') errors.push(`${path}.positionVerified: expected boolean`);
    });
    const first = route.waypoints[0];
    const last = route.waypoints[route.waypoints.length - 1];
    // A route may start higher only when it says so (no sourced base-camp altitude, see FLAGS).
    const startsHigh = isObj(first) && Array.isArray(route.flags) && route.flags.some((f) => typeof f === 'string' && f.startsWith(`start-above-basecamp:${first.id}`));
    if (isObj(first) && first.kind !== 'basecamp' && !startsHigh) errors.push('waypoints[0].kind: first waypoint must be "basecamp" (or carry a "start-above-basecamp:<waypointId>" flag)');
    if (isObj(last) && last.kind !== 'summit') errors.push('waypoints: last waypoint must have kind "summit"');
    const summits = route.waypoints.filter((w) => isObj(w) && w.kind === 'summit').length;
    if (summits > 1) errors.push('waypoints: more than one waypoint of kind "summit"');
  }

  const secIds = new Set();
  if (!Array.isArray(route.sections)) {
    errors.push('sections: expected an array');
  } else {
    route.sections.forEach((s, i) => {
      const path = `sections[${i}]`;
      if (!isObj(s)) { errors.push(`${path}: expected an object`); return; }
      if (!isKebab(s.id)) errors.push(`${path}.id: expected kebab-case string`);
      else if (secIds.has(s.id)) errors.push(`${path}.id: duplicate id "${s.id}"`);
      else secIds.add(s.id);
      if (!isStr(s.name)) errors.push(`${path}.name: expected non-empty string`);
      for (const end of ['from', 'to']) {
        if (!wpIds.has(s[end])) errors.push(`${path}.${end}: unknown waypoint id "${s[end]}"`);
      }
      if (s.from === s.to) errors.push(`${path}: from and to are the same waypoint`);
      if (!Array.isArray(s.hazards)) errors.push(`${path}.hazards: expected an array`);
      else s.hazards.forEach((hz, j) => {
        const hp = `${path}.hazards[${j}]`;
        if (!isObj(hz)) { errors.push(`${hp}: expected an object`); return; }
        if (!HAZARD_TYPES.includes(hz.type)) errors.push(`${hp}.type: unknown hazard type "${hz.type}"`);
        if (![1, 2, 3].includes(hz.severity)) errors.push(`${hp}.severity: expected 1, 2 or 3`);
        if (!isStr(hz.note)) errors.push(`${hp}.note: expected non-empty string`);
      });
      checkRange(s.hoursUp, `${path}.hoursUp`, errors, { nullable: true });
      checkRange(s.hoursDown, `${path}.hoursDown`, errors, { nullable: true });
      if (s.fixedRope !== null && typeof s.fixedRope !== 'boolean') errors.push(`${path}.fixedRope: expected true, false or null`);
    });
  }

  if (!isObj(route.summitDay)) errors.push('summitDay: expected an object');
  else {
    if (!isStrOrNull(route.summitDay.typicalStart)) errors.push('summitDay.typicalStart: expected string or null');
    if (route.summitDay.hoursRoundTrip === undefined) errors.push('summitDay.hoursRoundTrip: missing (use null for no sourced value)');
    else checkRange(route.summitDay.hoursRoundTrip, 'summitDay.hoursRoundTrip', errors, { nullable: true });
    if (!isStrOrNull(route.summitDay.turnaround)) errors.push('summitDay.turnaround: expected string or null');
  }
  if (!isObj(route.oxygen) || !isStrOrNull(route.oxygen.typicalUse)) errors.push('oxygen.typicalUse: expected string or null');
  if (!Array.isArray(route.sources) || !route.sources.every((u) => typeof u === 'string' && /^https?:\/\//.test(u))) errors.push('sources: expected an array of http(s) URLs');
  if (!Array.isArray(route.flags) || !route.flags.every(isStr)) errors.push('flags: expected an array of non-empty strings');

  // Optional. UTC-12:00 to UTC+14:00 covers every civil offset in use.
  const off = route.utcOffsetMinutes;
  if (off !== undefined && !(Number.isInteger(off) && off >= UTC_OFFSET_MINUTES_RANGE.min && off <= UTC_OFFSET_MINUTES_RANGE.max)) {
    errors.push(`utcOffsetMinutes: expected an integer in [${UTC_OFFSET_MINUTES_RANGE.min},${UTC_OFFSET_MINUTES_RANGE.max}] when present`);
  }
  // Optional record of a source re-check. Extra keys are allowed; the known ones are typed.
  const v = route.verification;
  if (v !== undefined) {
    if (!isObj(v)) errors.push('verification: expected an object when present');
    else {
      if (v.date !== undefined && !(typeof v.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.date))) errors.push('verification.date: expected YYYY-MM-DD');
      for (const k of ['method', 'notes']) {
        if (v[k] !== undefined && !isStr(v[k])) errors.push(`verification.${k}: expected non-empty string`);
      }
      if (v.stillUnverified !== undefined && !(Array.isArray(v.stillUnverified) && v.stillUnverified.every(isStr))) {
        errors.push('verification.stillUnverified: expected an array of non-empty strings');
      }
    }
  }
  return errors;
}

/** The route's stated UTC offset in minutes, or null when the route does not state one. */
export function routeUtcOffsetMinutes(route) {
  const off = route?.utcOffsetMinutes;
  return Number.isInteger(off) && off >= UTC_OFFSET_MINUTES_RANGE.min && off <= UTC_OFFSET_MINUTES_RANGE.max ? off : null;
}

/** Local km offset of (lat, lon) from origin (lat0, lon0): x east, y north. */
export function toLocalKm(lat, lon, lat0, lon0) {
  return {
    x: (lon - lon0) * Math.cos((lat0 * Math.PI) / 180) * KM_PER_DEG_LON_EQ,
    y: (lat - lat0) * KM_PER_DEG_LAT,
  };
}

/**
 * Route polyline in the peak's local frame, base camp first.
 * altM is the typical altitude; altMinM/altMaxM carry the sourced spread.
 */
export function routePolylineKm(route, peak) {
  return route.waypoints.map((w) => {
    const { x, y } = toLocalKm(w.lat, w.lon, peak.lat, peak.lon);
    return { id: w.id, name: w.name, kind: w.kind, x, y, altM: w.altM.typical, altMinM: w.altM.min, altMaxM: w.altM.max, positionVerified: w.positionVerified };
  });
}

/**
 * Chord length of the waypoint polyline. An estimate, so it is returned with its
 * uncertainty rather than as a bare number: chords between a handful of waypoints
 * understate the travelled distance, and unverified positions add error either way.
 */
export function routeLengthKm(route, peak) {
  const pts = routePolylineKm(route, peak);
  let horizontalKm = 0;
  let slopeKm = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    const dz = (pts[i].altM - pts[i - 1].altM) / 1000;
    horizontalKm += d;
    slopeKm += Math.hypot(d, dz);
  }
  const positionsVerified = route.waypoints.every((w) => w.positionVerified);
  return {
    horizontalKm,
    slopeKm,
    isLowerBound: true,
    positionsVerified,
    uncertainty: positionsVerified
      ? 'straight chords between waypoints; the travelled distance is longer'
      : 'straight chords between approximate, unverified waypoint positions; treat as indicative only and as a lower bound on travelled distance',
  };
}

/** The section joining two waypoints, in either direction, or null. reversed is true when asked for to->from. */
export function sectionForWaypointPair(route, fromId, toId) {
  for (const s of route.sections) {
    if (s.from === fromId && s.to === toId) return { section: s, reversed: false };
    if (s.from === toId && s.to === fromId) return { section: s, reversed: true };
  }
  return null;
}

/** Waypoint ids whose typical altitude is lower than the previous waypoint's (a descent on the way up). */
export function descentsOnAscent(route) {
  const out = [];
  for (let i = 1; i < route.waypoints.length; i++) {
    if (route.waypoints[i].altM.typical < route.waypoints[i - 1].altM.typical) out.push(route.waypoints[i].id);
  }
  return out;
}

/**
 * Cross-file checks: ids resolve both ways, sections chain along the waypoint order,
 * summit waypoints sit on the peak, and any descent on the ascent line is declared
 * by a route flag starting "descent:<waypointId>".
 */
export function validateDataset(peaks, routes) {
  const errors = [...validatePeaks(peaks)];
  const peakById = new Map(peaks.filter(isObj).map((p) => [p.id, p]));
  const routeIds = new Set();
  for (const r of routes) {
    const errs = validateRoute(r);
    const tag = isObj(r) && r.id ? r.id : '(route)';
    errors.push(...errs.map((e) => `${tag}: ${e}`));
    if (errs.length) continue;
    routeIds.add(r.id);
    const peak = peakById.get(r.peakId);
    if (!peak) { errors.push(`${tag}: peakId "${r.peakId}" not in peaks`); continue; }
    if (!peak.routes.includes(r.id)) errors.push(`${tag}: not listed in peak "${peak.id}".routes`);
    const top = r.waypoints[r.waypoints.length - 1];
    const o = toLocalKm(top.lat, top.lon, peak.lat, peak.lon);
    const dist = Math.hypot(o.x, o.y);
    if (dist > SUMMIT_TOLERANCE_KM) errors.push(`${tag}: summit waypoint is ${dist.toFixed(2)} km from the peak position (limit ${SUMMIT_TOLERANCE_KM})`);
    for (let i = 1; i < r.waypoints.length; i++) {
      if (!sectionForWaypointPair(r, r.waypoints[i - 1].id, r.waypoints[i].id)) errors.push(`${tag}: no section joins "${r.waypoints[i - 1].id}" and "${r.waypoints[i].id}"`);
    }
    for (const id of descentsOnAscent(r)) {
      if (!r.flags.some((f) => f.startsWith(`descent:${id}`))) errors.push(`${tag}: altitude drops at "${id}" without a "descent:${id}" flag`);
    }
  }
  for (const p of peakById.values()) {
    for (const id of Array.isArray(p.routes) ? p.routes : []) {
      if (!routeIds.has(id)) errors.push(`peak "${p.id}": route "${id}" missing or invalid`);
    }
  }
  return errors;
}

/**
 * Dataset loader with injected I/O so the same code runs in Node and a browser.
 *   Browser: createRouteLoader({ fetch: window.fetch.bind(window), baseUrl: './data/' })
 *   Node:    createRouteLoader({ readFile: (p) => fs.readFile(p, 'utf8'), baseUrl: '/abs/path/data/' })
 * readFile(path) must resolve to text (or bytes); fetch(url) must resolve to a Response-like object.
 */
export function createRouteLoader({ fetch, readFile, baseUrl = './data/' } = {}) {
  if (typeof fetch !== 'function' && typeof readFile !== 'function') throw new TypeError('createRouteLoader: provide fetch or readFile');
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

  const loadPeaks = () => readJson('peaks.json');
  const loadRoute = (routeId) => {
    if (!isKebab(routeId)) throw new TypeError(`loadRoute: invalid route id "${routeId}"`);
    return readJson(`routes/${routeId}.json`);
  };

  /** Loads peaks and every route they list. errors holds validation problems; data is returned regardless. */
  async function loadAll() {
    const peaks = await loadPeaks();
    const ids = [...new Set(peaks.flatMap((p) => p.routes))];
    const list = await Promise.all(ids.map(loadRoute));
    const routes = Object.fromEntries(list.map((r) => [r.id, r]));
    return { peaks, routes, errors: validateDataset(peaks, list), flags: FLAGS };
  }

  return { loadPeaks, loadRoute, loadAll };
}
