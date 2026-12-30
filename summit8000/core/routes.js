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
  'Waypoint positions: positionVerified:true means the position was read from a citable mapped object or page (positionSource says which; where there is none, the summit was read on the page named in the peak\'s coordsBasis). It does not mean surveyed. positionDerived means the position was worked out on a mapped line and is not verified. positionConflict records a position that disagrees with the listed altitude or with another source. positionStatus "not-found" means no source was found and the earlier general-knowledge position is kept. A straight line between waypoints is a schematic line, not a surveyed track.',
  'Placing on the terrain: the terrain height at each waypoint is compared with its listed altitude range every time a route is shown. A waypoint whose terrain height is more than 150 m outside that range, and whose position is not verified, is "not placed": it is not drawn, no line runs to or from it, and no profile, hazard figure, line of sight, tracker progress or playback position uses its position. It stays in every list with its listed altitude. The 150 m limit is a tool convention, not a sourced value.',
  'routeLine, where a route has one, is a line mapped in OpenStreetMap, stored point for point without resampling. It is community-mapped (from heat maps, estimates or GPS tracks, as its source says), not surveyed, and it can stop short of the summit. Positions and lines from OpenStreetMap are \u00a9 OpenStreetMap contributors and are under the Open Database Licence (ODbL); see data/ROUTES-LICENCE-NOTE.md.',
  'A summit position counts as checked only where the peak has coordsVerified:true; its coordsBasis then says which page it was read on, previousCoords (where present) keeps the value a supported correction replaced and demSummit records how far the terrain model\'s nearest high point lies from it. Where coordsVerified is false the position is a recalled value, a search extract, or a value read on one page that the checked research did not set verified, as coordsBasis states; a terrain high point is recorded in demSummit and never used as the position. A summit waypoint may sit a short way from the peak position where a mapped summit object was used for it; the peak position itself is never moved, because the terrain tiles are centred on it.',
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

const DATE_RULE = /^\d{4}-\d{2}-\d{2}$/;
const OSM_ID_RULE = /^(node|way|relation)\/\d+$/;
const ISO_TIME_RULE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
const isUrl = (v) => typeof v === 'string' && /^https?:\/\//.test(v);
const mentionsOsm = (v) => typeof v === 'string' && /OpenStreetMap/.test(v);

export const POSITION_STATUSES = Object.freeze(['not-found']);

// Where a position came from: positionSource on a waypoint, and positionCrossCheck (the same
// shape plus lat, lon and distanceM) for an object recorded beside a position that was kept.
function checkSourceObject(v, path, errors) {
  if (!isObj(v)) { errors.push(`${path}: expected an object`); return; }
  if (!isStr(v.kind)) errors.push(`${path}.kind: expected non-empty string`);
  if (v.url === undefined && v.osmId === undefined) errors.push(`${path}: expected a url or an osmId`);
  if (v.url !== undefined && !isUrl(v.url)) errors.push(`${path}.url: expected an http(s) URL`);
  if (v.osmId !== undefined && !(typeof v.osmId === 'string' && OSM_ID_RULE.test(v.osmId))) errors.push(`${path}.osmId: expected "node/<n>", "way/<n>" or "relation/<n>"`);
  const fromOsm = typeof v.kind === 'string' && v.kind.startsWith('osm');
  if (fromOsm) {
    if (v.osmId === undefined) errors.push(`${path}.osmId: required for an OpenStreetMap source`);
    if (!(typeof v.osmTimestamp === 'string' && ISO_TIME_RULE.test(v.osmTimestamp))) errors.push(`${path}.osmTimestamp: expected an ISO time ending in Z for an OpenStreetMap source`);
    // ODbL: the credit travels with the data.
    if (!mentionsOsm(v.attribution)) errors.push(`${path}.attribution: an OpenStreetMap source must credit OpenStreetMap contributors`);
  } else if (v.osmTimestamp !== undefined && !(typeof v.osmTimestamp === 'string' && ISO_TIME_RULE.test(v.osmTimestamp))) {
    errors.push(`${path}.osmTimestamp: expected an ISO time ending in Z`);
  }
  if (v.tags !== undefined && !(isObj(v.tags) && Object.values(v.tags).every((t) => typeof t === 'string'))) errors.push(`${path}.tags: expected an object of strings`);
  if (v.quote !== undefined && !isStr(v.quote)) errors.push(`${path}.quote: expected non-empty string when present`);
  if (!(typeof v.checkedOn === 'string' && DATE_RULE.test(v.checkedOn))) errors.push(`${path}.checkedOn: expected YYYY-MM-DD`);
  if (v.note !== undefined && !isStr(v.note)) errors.push(`${path}.note: expected non-empty string when present`);
  if (v.uncertaintyM !== undefined && !(isNum(v.uncertaintyM) && v.uncertaintyM >= 0)) errors.push(`${path}.uncertaintyM: expected number >= 0 when present`);
}

// Optional provenance of a waypoint position. The combinations allowed:
//   positionSource                      -> positionVerified true, or false with a positionConflict
//   positionDerived                     -> positionVerified false, no positionSource
//   positionStatus "not-found"          -> positionVerified false, no positionSource or positionDerived
//   positionConflict, positionCrossCheck, positionNote: free-standing notes
function checkPositionFields(w, path, errors) {
  const has = (k) => w[k] !== undefined;
  if (has('positionSource')) {
    checkSourceObject(w.positionSource, `${path}.positionSource`, errors);
    if (w.positionVerified !== true && !has('positionConflict')) errors.push(`${path}: a positionSource with positionVerified false needs a positionConflict saying why`);
  }
  if (has('positionCrossCheck')) {
    const c = w.positionCrossCheck;
    checkSourceObject(c, `${path}.positionCrossCheck`, errors);
    if (isObj(c)) {
      checkLatLon(c, `${path}.positionCrossCheck`, errors);
      if (!(isNum(c.distanceM) && c.distanceM >= 0)) errors.push(`${path}.positionCrossCheck.distanceM: expected number >= 0`);
    }
  }
  if (has('positionDerived')) {
    const d = w.positionDerived;
    if (!isObj(d)) errors.push(`${path}.positionDerived: expected an object`);
    else {
      if (!isStr(d.method)) errors.push(`${path}.positionDerived.method: expected non-empty string`);
      if (!(isNum(d.uncertaintyM) && d.uncertaintyM > 0)) errors.push(`${path}.positionDerived.uncertaintyM: expected number > 0`);
      if (!isStr(d.basis)) errors.push(`${path}.positionDerived.basis: expected non-empty string`);
      if (d.osmId !== undefined) {
        if (!(typeof d.osmId === 'string' && OSM_ID_RULE.test(d.osmId))) errors.push(`${path}.positionDerived.osmId: expected "node/<n>", "way/<n>" or "relation/<n>"`);
        if (!mentionsOsm(d.attribution)) errors.push(`${path}.positionDerived.attribution: a position derived on an OpenStreetMap line must credit OpenStreetMap contributors`);
      }
      if (d.checkedOn !== undefined && !(typeof d.checkedOn === 'string' && DATE_RULE.test(d.checkedOn))) errors.push(`${path}.positionDerived.checkedOn: expected YYYY-MM-DD`);
    }
    if (w.positionVerified !== false) errors.push(`${path}: a derived position must have positionVerified false`);
    if (has('positionSource')) errors.push(`${path}: positionDerived and positionSource cannot both be present`);
  }
  if (has('positionStatus')) {
    if (!POSITION_STATUSES.includes(w.positionStatus)) errors.push(`${path}.positionStatus: expected ${POSITION_STATUSES.map((v) => `"${v}"`).join('|')} when present`);
    if (w.positionVerified !== false) errors.push(`${path}: positionStatus "not-found" needs positionVerified false`);
    if (has('positionSource') || has('positionDerived')) errors.push(`${path}: positionStatus "not-found" cannot stand beside a positionSource or positionDerived`);
  }
  for (const k of ['positionConflict', 'positionNote']) {
    if (has(k) && !isStr(w[k])) errors.push(`${path}.${k}: expected non-empty string when present`);
  }
}

// Optional mapped line of the route: { source, osmWayIds, points: [[lat, lon], ...], attribution }.
function checkRouteLine(rl, errors) {
  if (rl === undefined) return;
  if (!isObj(rl)) { errors.push('routeLine: expected an object when present'); return; }
  if (!isStr(rl.source)) errors.push('routeLine.source: expected non-empty string');
  if (!Array.isArray(rl.osmWayIds) || rl.osmWayIds.length === 0 || !rl.osmWayIds.every((v) => typeof v === 'string' && OSM_ID_RULE.test(v))) errors.push('routeLine.osmWayIds: expected a non-empty array of "way/<n>" ids');
  if (rl.osmRelationId !== undefined && !(typeof rl.osmRelationId === 'string' && OSM_ID_RULE.test(rl.osmRelationId))) errors.push('routeLine.osmRelationId: expected "relation/<n>" when present');
  if (!mentionsOsm(rl.attribution)) errors.push('routeLine.attribution: must credit OpenStreetMap contributors');
  if (rl.note !== undefined && !isStr(rl.note)) errors.push('routeLine.note: expected non-empty string when present');
  if (rl.checkedOn !== undefined && !(typeof rl.checkedOn === 'string' && DATE_RULE.test(rl.checkedOn))) errors.push('routeLine.checkedOn: expected YYYY-MM-DD when present');
  if (!Array.isArray(rl.points) || rl.points.length < 2) { errors.push('routeLine.points: expected an array of at least 2 [lat, lon] pairs'); return; }
  const bad = rl.points.findIndex((p) => !(Array.isArray(p) && p.length === 2 && isNum(p[0]) && isNum(p[1]) && p[0] >= -90 && p[0] <= 90 && p[1] >= -180 && p[1] <= 180));
  if (bad >= 0) errors.push(`routeLine.points[${bad}]: expected [lat, lon] numbers in range`);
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
        // A sentence saying the finer file's high point is filled terrain, not measured data.
        if (d.fill !== undefined && (typeof d.fill !== 'string' || d.fill.length === 0)) errors.push(`${path}.demSummit.fill: expected a non-empty string when present`);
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
      checkPositionFields(w, path, errors);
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

  checkRouteLine(route.routeLine, errors);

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

// ---------- placing waypoints on the terrain ----------

/** A waypoint whose terrain height is further than this outside its listed range, and is not verified, is not placed. */
export const NOT_PLACED_LIMIT_M = 150;
/** A waypoint further than this from a mapped line is not joined to it. A tool convention. */
export const MAPPED_JOIN_MAX_KM = 1;
/** A waypoint closer than this to the mapped line needs no join. A tool convention. */
export const JOIN_MIN_KM = 0.03;
export const NO_MAPPED_LINE = 'No mapped line for this route';
export const STRAIGHT_LINK_LABEL = 'straight link, not the route';
export const OSM_CREDIT = '\u00a9 OpenStreetMap contributors';
export const OSM_CREDIT_FULL = '\u00a9 OpenStreetMap contributors. Positions and route lines taken from OpenStreetMap are available under the Open Database Licence (ODbL): openstreetmap.org/copyright';

const fmtM = (v) => Math.round(v).toLocaleString('en-GB');
const shortWpName = (name) => String(name ?? '').replace(/\s*\(.*\)\s*$/, '');

/** 'verified' | 'derived' | 'unverified': how a waypoint's position is marked when it is drawn. */
export function waypointMark(w) {
  if (w?.positionVerified === true) return 'verified';
  if (isObj(w?.positionDerived)) return 'derived';
  return 'unverified';
}

/**
 * 'sourced' | 'derived' | 'unverified': where a waypoint's position comes from. 'sourced' is a
 * position read from a cited object or page, whether or not it also agreed with the ground;
 * it does not mean verified (positionVerified says that).
 */
export function waypointSourcing(w) {
  if (w?.positionVerified === true || isObj(w?.positionSource)) return 'sourced';
  return isObj(w?.positionDerived) ? 'derived' : 'unverified';
}

/** True when the waypoint's position, or the object it is checked against, comes from OpenStreetMap. */
export function waypointUsesOsm(w) {
  const osm = (o) => isObj(o) && ((typeof o.kind === 'string' && o.kind.startsWith('osm')) || typeof o.osmId === 'string');
  return osm(w?.positionSource) || osm(w?.positionDerived) || osm(w?.positionCrossCheck);
}

/** Terrain height minus the nearest end of the listed range; 0 inside the range. */
export function offListedRangeM(terrainM, altM) {
  if (!isNum(terrainM) || !isObj(altM) || !isNum(altM.min) || !isNum(altM.max)) return null;
  if (terrainM < altM.min) return terrainM - altM.min;
  if (terrainM > altM.max) return terrainM - altM.max;
  return 0;
}

/** "6,000\u20136,100 m", or "5,150 m" when the range is a single figure. */
export function listedRangeText(altM) {
  const a = fmtM(altM.min), b = fmtM(altM.max);
  return a === b ? `${a} m` : `${a}\u2013${b} m`;
}

/** The words shown beside a waypoint that is not placed. */
export function notPlacedText(terrainM, altM) {
  return `not placed on the terrain: its listed position does not match the ground (terrain ${fmtM(terrainM)} m, listed ${listedRangeText(altM)})`;
}

/** The words beside a summit drawn from its cited position although the terrain model reads low there. */
export function terrainLowText(terrainM, altM) {
  return `drawn from its cited position although the terrain model is low at this point (terrain ${fmtM(terrainM)} m, listed ${listedRangeText(altM)})`;
}

// Nearest point of a polyline [{x, y}] to p: along-line distance s, offset d, and the point.
function nearestOnLine(line, cum, p) {
  let best = null;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1];
    const dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
    const x = a.x + dx * t, y = a.y + dy * t;
    const d = Math.hypot(p.x - x, p.y - y);
    if (!best || d < best.d) best = { d, s: cum[i] + Math.sqrt(len2) * t, x, y, seg: i, t };
  }
  return best;
}

const placementCache = new WeakMap(); // route -> { byTerrain: WeakMap, none }

/**
 * Where each waypoint of a route stands against the terrain in hand, and the line that may be
 * drawn. Recomputed from the terrain every time (cached per route and terrain object).
 *
 *   waypoints[i]: the routePolylineKm fields plus mark ('verified' | 'derived' | 'unverified'),
 *     terrainM (null without terrain or outside it), offM, placed, reason (the "not placed"
 *     words, or null), sourcing ('sourced' | 'derived' | 'unverified'), usesOsm. A summit with a
 *     cited position is placed even where the terrain model reads more than NOT_PLACED_LIMIT_M
 *     low (the model cuts sharp summits); terrainLow then holds the words that say so.
 *   legs[i] joins waypoint i and i + 1: kind 'gap' (an end is not placed; path null),
 *     'mapped' (follows the stored routeLine between the two waypoints) or 'chord' (a straight
 *     segment). Legs are what figures are measured along; they are not what is drawn. path is [{ x, y, altM, id? }] with the two waypoints at its ends.
 *   runs: maximal stretches of legs without a gap, as one polyline each; a waypoint point
 *     carries its id and index, a mapped vertex does not.
 *   mapped: the stored routeLine in the local frame, lowest end first, with where it starts and
 *     stops in words; null when the route has none.
 *   lines: what may be drawn as the route: { kind: 'mapped', points } (solid) and
 *     { kind: 'derived', points } (dashed: the short stretch from the mapped line to a waypoint
 *     whose position was derived). Empty when no line is mapped.
 *   straightLinks: { fromId, toId, points, lengthKm }: straight segments between placed
 *     waypoints, or from a waypoint to the mapped line. They are not the route. Only the Plan
 *     view draws them, dashed and labelled so.
 *   basis: what the drawn line is, with its credit, or NO_MAPPED_LINE.
 *   gaps: one entry per stretch of waypoints that are not placed, with a sentence.
 *
 * Without terrain nothing can be checked: every waypoint counts as placed and checked is false.
 */
export function routePlacement(route, peak, terrain = null) {
  if (!route || !peak) return null;
  let slot = placementCache.get(route);
  if (!slot) { slot = { byTerrain: new WeakMap(), none: null }; placementCache.set(route, slot); }
  const hit = terrain ? slot.byTerrain.get(terrain) : slot.none;
  if (hit && hit.peak === peak) return hit.value;
  const value = computePlacement(route, peak, terrain);
  if (terrain) slot.byTerrain.set(terrain, { peak, value }); else slot.none = { peak, value };
  return value;
}

function computePlacement(route, peak, terrain) {
  const ground = (x, y) => {
    const g = terrain ? terrain.elevationAt(x, y) : NaN;
    return isNum(g) ? g : null;
  };
  const waypoints = route.waypoints.map((w, index) => {
    const { x, y } = toLocalKm(w.lat, w.lon, peak.lat, peak.lon);
    const terrainM = ground(x, y);
    const offM = offListedRangeM(terrainM, w.altM);
    const mark = waypointMark(w);
    const sourcing = waypointSourcing(w);
    // The peak's own summit only: a fore-summit is kind 'feature' and keeps the 150 m rule.
    const summitLow = w.kind === 'summit' && sourcing === 'sourced' && offM !== null && offM < -NOT_PLACED_LIMIT_M;
    const placed = !(offM !== null && Math.abs(offM) > NOT_PLACED_LIMIT_M && w.positionVerified !== true) || summitLow;
    return {
      index, id: w.id, name: w.name, kind: w.kind, lat: w.lat, lon: w.lon, x, y,
      altM: w.altM.typical, altMinM: w.altM.min, altMaxM: w.altM.max,
      positionVerified: w.positionVerified === true, mark, sourcing,
      terrainLow: summitLow ? terrainLowText(terrainM, w.altM) : null,
      terrainM, offM, placed,
      outsideTerrain: Boolean(terrain) && terrainM === null,
      reason: placed ? null : notPlacedText(terrainM, w.altM),
      usesOsm: waypointUsesOsm(w),
      positionStatus: w.positionStatus ?? null,
      conflict: w.positionConflict ?? null,
    };
  });
  const n = waypoints.length;

  // The mapped line, lowest end first. The summit is the local origin, so the upper end is the
  // end nearer the origin; no waypoint position is needed to tell.
  let mapped = null;
  const rl = route.routeLine;
  if (isObj(rl) && Array.isArray(rl.points) && rl.points.length >= 2) {
    let pts = rl.points.map(([lat, lon]) => toLocalKm(lat, lon, peak.lat, peak.lon));
    const r0 = Math.hypot(pts[0].x, pts[0].y), r1 = Math.hypot(pts[pts.length - 1].x, pts[pts.length - 1].y);
    const reversed = r0 < r1;
    if (reversed) pts = pts.slice().reverse();
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    mapped = { points: pts, cum, lengthKm: cum[cum.length - 1], reversed, source: rl.source, osmWayIds: rl.osmWayIds ?? [], attribution: rl.attribution ?? OSM_CREDIT, note: rl.note ?? null };
  }
  const onLine = mapped ? waypoints.map((w) => (w.placed ? nearestOnLine(mapped.points, mapped.cum, w) : null)) : [];

  const legs = [];
  for (let i = 0; i < n - 1; i++) {
    const a = waypoints[i], b = waypoints[i + 1];
    const leg = { index: i, fromId: a.id, toId: b.id, kind: 'gap', path: null, lengthKm: null };
    if (a.placed && b.placed) {
      const chordKm = Math.hypot(b.x - a.x, b.y - a.y);
      const pa = onLine[i], pb = onLine[i + 1];
      // The line serves a leg when both ends lie near it and it advances with the leg.
      const follows = mapped && pa && pb && pa.d <= MAPPED_JOIN_MAX_KM && pb.d <= MAPPED_JOIN_MAX_KM && pb.s - pa.s >= 0.5 * chordKm && pb.s > pa.s;
      const xy = [{ x: a.x, y: a.y }];
      if (follows) {
        if (pa.d > 1e-4) xy.push({ x: pa.x, y: pa.y });
        for (let k = pa.seg + 1; k <= pb.seg; k++) xy.push(mapped.points[k]);
        if (pb.d > 1e-4) xy.push({ x: pb.x, y: pb.y });
        leg.kind = 'mapped';
        leg.joinKm = { from: pa.d, to: pb.d };
      } else leg.kind = 'chord';
      xy.push({ x: b.x, y: b.y });
      // Listed altitude between the two waypoints, spread by distance along the path.
      const d = [0];
      for (let k = 1; k < xy.length; k++) d.push(d[k - 1] + Math.hypot(xy[k].x - xy[k - 1].x, xy[k].y - xy[k - 1].y));
      const total = d[d.length - 1];
      const lerp = (key, k) => a[key] + (b[key] - a[key]) * (total > 0 ? d[k] / total : 0);
      leg.path = xy.map((p, k) => ({ x: p.x, y: p.y, altM: lerp('altM', k), altMinM: lerp('altMinM', k), altMaxM: lerp('altMaxM', k) }));
      const tag = (w) => ({ id: w.id, name: w.name, kind: w.kind, index: w.index, altM: w.altM, altMinM: w.altMinM, altMaxM: w.altMaxM });
      Object.assign(leg.path[0], tag(a));
      Object.assign(leg.path[leg.path.length - 1], tag(b));
      leg.lengthKm = total;
      leg.cum = d;
    }
    legs.push(leg);
  }

  const runs = [];
  let run = null;
  for (const leg of legs) {
    if (leg.kind === 'gap') { run = null; continue; }
    if (!run) { run = { fromIndex: leg.index, toIndex: leg.index + 1, points: [leg.path[0]] }; runs.push(run); }
    run.points.push(...leg.path.slice(1));
    run.toIndex = leg.index + 1;
  }

  // What is drawn. The mapped line is one piece, as stored; nothing straight stands in for it.
  const lines = mapped ? [{ kind: 'mapped', points: mapped.points }] : [];
  const straightLinks = [];
  const joined = new Set();
  for (const leg of legs) {
    if (leg.kind === 'gap') continue;
    if (leg.kind === 'chord') { straightLinks.push({ fromId: leg.fromId, toId: leg.toId, points: leg.path, lengthKm: leg.lengthKm }); continue; }
    const last = leg.path.length - 1;
    for (const [end, w, points] of [['from', waypoints[leg.index], leg.path.slice(0, 2)], ['to', waypoints[leg.index + 1], leg.path.slice(last - 1)]]) {
      if (leg.joinKm[end] < JOIN_MIN_KM || joined.has(w.id)) continue;
      joined.add(w.id); // two legs meet at a waypoint; its join is drawn once
      if (w.mark === 'derived') lines.push({ kind: 'derived', points });
      else straightLinks.push({ fromId: w.id, toId: null, points, lengthKm: leg.joinKm[end] });
    }
  }

  const gaps = [];
  for (let i = 0; i < n; i++) {
    if (waypoints[i].placed) continue;
    let j = i;
    while (j + 1 < n && !waypoints[j + 1].placed) j++;
    const names = waypoints.slice(i, j + 1).map((w) => shortWpName(w.name));
    const before = i > 0 ? waypoints[i - 1] : null, after = j + 1 < n ? waypoints[j + 1] : null;
    const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
    const where = before && after ? `between ${shortWpName(before.name)} and ${shortWpName(after.name)}`
      : after ? `below ${shortWpName(after.name)}` : before ? `above ${shortWpName(before.name)}` : 'on this route';
    gaps.push({
      fromIndex: i, toIndex: j, ids: waypoints.slice(i, j + 1).map((w) => w.id),
      beforeId: before?.id ?? null, afterId: after?.id ?? null, where,
      text: `Nothing is measured ${where}: ${list} ${names.length > 1 ? 'are' : 'is'} not placed on the terrain.`,
    });
    i = j;
  }

  if (mapped) {
    const placedWps = waypoints.filter((w) => w.placed);
    const near = (p) => {
      let best = null;
      for (const w of placedWps) {
        const d = Math.hypot(w.x - p.x, w.y - p.y);
        if (!best || d < best.d) best = { d, w };
      }
      if (!best) return 'away from any placed waypoint';
      const m = best.d * 1000;
      return m < 50 ? `at ${shortWpName(best.w.name)}` : `${fmtM(Math.round(m / 10) * 10)} m from ${shortWpName(best.w.name)}`;
    };
    const lo = mapped.points[0], hi = mapped.points[mapped.points.length - 1];
    const top = waypoints[n - 1];
    const reachesTop = top.placed && Math.hypot(hi.x - top.x, hi.y - top.y) <= 0.15;
    const hiGround = ground(hi.x, hi.y);
    mapped.reachesTop = reachesTop;
    mapped.followed = legs.filter((l) => l.kind === 'mapped').length;
    mapped.endTerrainM = hiGround;
    mapped.stops = `The mapped line is ${mapped.lengthKm.toFixed(1)} km long. It starts ${near(lo)} and ${reachesTop
      ? `runs to ${shortWpName(top.name)}`
      : `stops ${near(hi)}${hiGround !== null ? `, where the terrain reads about ${fmtM(hiGround)} m` : ''}; nothing is mapped above that`}.`;
    const joins = legs.filter((l) => l.kind === 'mapped').flatMap((l) => [l.joinKm.from, l.joinKm.to]);
    mapped.longestJoinM = joins.length ? Math.max(...joins) * 1000 : 0;
  }

  const counts = { verified: 0, derived: 0, unverifiedDrawn: 0, notPlaced: 0, total: n };
  for (const w of waypoints) {
    if (!w.placed) counts.notPlaced++;
    else if (w.mark === 'verified') counts.verified++;
    else if (w.mark === 'derived') counts.derived++;
    else counts.unverifiedDrawn++;
  }
  const notPlaced = waypoints.filter((w) => !w.placed);
  return {
    routeId: route.id, checked: Boolean(terrain), limitM: NOT_PLACED_LIMIT_M,
    waypoints, placed: waypoints.filter((w) => w.placed), notPlaced,
    notPlacedIds: new Set(notPlaced.map((w) => w.id)),
    counts, legs, runs, gaps, mapped, lines, straightLinks,
    basis: mapped ? `Mapped route line, ${OSM_CREDIT} (ODbL)` : NO_MAPPED_LINE,
    hasGaps: gaps.length > 0,
    usesOsm: Boolean(mapped) || waypoints.some((w) => w.usesOsm),
  };
}

/** How a waypoint's position stands, in words; for a waypoint from routePlacement().waypoints. */
export function waypointStatusText(w) {
  if (!w.placed) return w.reason;
  const low = w.terrainLow ? `; ${w.terrainLow}` : '';
  if (w.mark === 'verified') return `position verified${w.usesOsm ? ` (OpenStreetMap, ${OSM_CREDIT})` : ''}${low}`;
  if (w.mark === 'derived') return `derived position, not verified${w.usesOsm ? ` (on an OpenStreetMap line, ${OSM_CREDIT})` : ''}`;
  if (low) return `position sourced${w.usesOsm ? ` (OpenStreetMap, ${OSM_CREDIT})` : ''} but not verified${low}`;
  return w.positionStatus === 'not-found'
    ? 'position unverified: no source found for it; drawn because the ground there is within 150 m of the listed height'
    : 'position unverified; drawn because the ground there is within 150 m of the listed height';
}

/** "Camp 3 \u00b7 listed 7,200\u20137,400 m \u00b7 not placed on the terrain: ..." for lists and tables. */
export function waypointStatusLine(w) {
  return `${shortWpName(w.name)} \u00b7 listed ${listedRangeText({ min: w.altMinM, max: w.altMaxM })} \u00b7 ${waypointStatusText(w)}${w.conflict ? `. ${w.conflict}` : ''}`;
}

/** The polylines figures along the route are measured on: one per stretch without a gap. */
export function routeLines(placement) {
  return (placement?.runs ?? []).map((r) => r.points);
}

/**
 * What the figures along the route are sampled along, for the sentence that gives them: the
 * mapped line, straight lines between placed waypoints, or both. Null when there is nothing.
 */
export function sampledLineText(placement) {
  const kinds = new Set((placement?.legs ?? []).map((l) => l.kind));
  if (kinds.has('mapped') && kinds.has('chord')) return 'the mapped route line and, where nothing is mapped, straight lines between placed waypoints, which are not the route';
  if (kinds.has('mapped')) return 'the mapped route line';
  if (kinds.has('chord')) return 'straight lines between placed waypoints, which are not the route';
  return null;
}

/** Point a share t (0..1, by distance) of the way along a leg's path, or null on a gap. */
export function pointOnLeg(placement, legIndex, t) {
  const leg = placement?.legs?.[legIndex];
  if (!leg || !leg.path) return null;
  const want = Math.min(1, Math.max(0, t)) * leg.lengthKm;
  const { path, cum } = leg;
  for (let k = 1; k < path.length; k++) {
    if (want <= cum[k] || k === path.length - 1) {
      const span = cum[k] - cum[k - 1];
      const f = span > 0 ? Math.min(1, Math.max(0, (want - cum[k - 1]) / span)) : 0;
      const mix = (key) => path[k - 1][key] + (path[k][key] - path[k - 1][key]) * f;
      return { x: mix('x'), y: mix('y'), altM: mix('altM') };
    }
  }
  return null;
}

/**
 * Sentences for a caption or note: what the marks mean on this route, where the mapped line
 * stops, where nothing is measured, and the OpenStreetMap credit where it applies.
 * straightLinks: true in the Plan view, the one view that draws them.
 */
export function placementNotes(placement, { straightLinks = false } = {}) {
  if (!placement) return [];
  const c = placement.counts, out = [];
  const bits = [];
  if (c.verified) bits.push(`${c.verified} verified (solid dot)`);
  if (c.derived) bits.push(`${c.derived} derived on a mapped line (square dot, marked \u201cderived\u201d)`);
  if (c.unverifiedDrawn) bits.push(`${c.unverifiedDrawn} unverified (dashed ring)`);
  if (c.notPlaced) bits.push(`${c.notPlaced} not placed on the terrain`);
  out.push(`Waypoints: ${bits.join(', ')}${placement.checked ? '' : ' (no terrain model, so positions are not checked against the ground)'}. \u201cVerified\u201d means read from a citable mapped object or page, not surveyed.`);
  if (placement.mapped) {
    const m = placement.mapped;
    out.push(`Route line: ${m.source}, drawn point for point as mapped. ${m.stops} Where nothing is mapped no route line is drawn.${m.longestJoinM >= JOIN_MIN_KM * 1000 ? ` Some waypoints lie off the mapped line (the furthest is ${fmtM(Math.round(m.longestJoinM / 10) * 10)} m).` : ''}`);
  } else {
    out.push(`${NO_MAPPED_LINE}. Its placed waypoints are shown and no route line is drawn.`);
  }
  if (straightLinks && placement.straightLinks.length) out.push('Dashed lines on this map are straight links between placed waypoints, or from a waypoint to the mapped line. They are not the route.');
  for (const g of placement.gaps) out.push(g.text);
  if (placement.usesOsm) out.push(OSM_CREDIT_FULL);
  return out;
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
