// Route and peak dataset: schema validation, local-coordinate geometry and a loader.
// Runs unchanged in Node 22 and in a browser (no node: imports; I/O is injected).

import { NO_HEIGHT, NOT_PLACED_NO_HEIGHT, hasHeight, typicalM, withoutHeight } from './height.js';

export const HAZARD_TYPES = Object.freeze(['avalanche', 'serac', 'crevasse', 'rockfall', 'icefall', 'wind', 'exposure', 'cold', 'altitude', 'crowding', 'fall']);
export const WAYPOINT_KINDS = Object.freeze(['basecamp', 'camp', 'feature', 'summit']);

// Local-frame scale factors (project convention): km per degree of longitude at the equator / of latitude.
export const KM_PER_DEG_LON_EQ = 111.32;
export const KM_PER_DEG_LAT = 110.95;

// Summit waypoint must sit this close to the peak's lat/lon, the centre of the terrain tile and
// the zero point of the local frame. It is not at that point: see summitKm.
export const SUMMIT_TOLERANCE_KM = 1.5;

// Dataset-wide caveats. UI and report code should surface these wherever route data is shown.
export const FLAGS = Object.freeze([
  'Route figures come from web-search extracts of the cited pages (research notes routes_nepal_tibet.md and routes_pakistan.md) and were not checked at source, except on a route that carries a "verification" object: that object gives the date and method of the re-check and lists what is still unverified.',
  'Waypoint positions carry one of three marks. "Sourced" means the position was read from a named map object or page (positionSource says which). It does not mean surveyed. "Derived" means it was worked out on a mapped line (positionDerived) and is an estimate. "Unverified" means no source was found (positionStatus "not-found") and the earlier general-knowledge position is kept. positionVerified:false on a sourced position means the independent check would not call it verified; positionCaveat or positionConflict says why. A straight line between waypoints is a schematic line, not a surveyed track.',
  'Placing on the terrain: the terrain height at each waypoint is compared with its listed altitude range every time a route is shown. A waypoint whose terrain height is more than 150 m outside that range is "not placed", even when its position is sourced (the main summit with a cited position is the one exception): it is not drawn, no line runs to or from it, and no profile, hazard figure, line of sight, tracker progress or playback position uses its position. It stays in every list with its listed altitude. The 150 m limit is a tool convention, not a sourced value.',
  'routeLine, where a route has one, is a line mapped in OpenStreetMap, stored point for point without resampling. It is community-mapped (from heat maps, estimates or GPS tracks, as its source says), not surveyed, and it can stop short of the summit. Where it is stored in pieces (breaksAfter) the pieces are never joined and the jump between them is counted in no distance. Positions and lines from OpenStreetMap are \u00a9 OpenStreetMap contributors and are under the Open Database Licence (ODbL); see data/ROUTES-LICENCE-NOTE.md.',
  'A summit position counts as checked only where the peak has coordsVerified:true: OpenStreetMap and Wikipedia\'s list of highest mountains place the summit within 60 m of each other, the marker stands there and the terrain does not speak against it. That is agreement between two published figures, not a survey. coordsBasis gives every figure, how far apart they are and what the terrain model reads at each. The marker is never put at a terrain high point. The peak\'s own lat and lon are the centre of its terrain tile, up to about 400 m from the summit, and are never moved; summit holds the summit\'s position.',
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
//   positionSource                      -> positionVerified true, or false with a positionConflict or positionCaveat
//   positionDerived                     -> positionVerified false, no positionSource
//   positionStatus "not-found"          -> positionVerified false, no positionSource or positionDerived
//   positionCaveat: one short sentence shown beside the source of a sourced position
//   positionConflict, positionCrossCheck, positionNote: free-standing notes
function checkPositionFields(w, path, errors) {
  const has = (k) => w[k] !== undefined;
  if (has('positionSource')) {
    checkSourceObject(w.positionSource, `${path}.positionSource`, errors);
    if (w.positionVerified !== true && !has('positionConflict') && !has('positionCaveat')) errors.push(`${path}: a positionSource with positionVerified false needs a positionConflict or positionCaveat saying why`);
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
  for (const k of ['positionConflict', 'positionCaveat', 'positionNote']) {
    if (has(k) && !isStr(w[k])) errors.push(`${path}.${k}: expected non-empty string when present`);
  }
}

// Optional mapped line of the route: { source, osmWayIds, points: [[lat, lon], ...], attribution }.
// breaksAfter (optional): indices i where points[i] and points[i + 1] are not joined on the map.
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
  // How the line came about, for the reader: words for lists and files, short for pictures, and per
  // stretch (point indices from..to) what is said while it is flown, with the tags it rests on.
  const m = rl.made;
  if (m !== undefined) {
    const starts = [0, ...(rl.breaksAfter ?? []).map((i) => i + 1)], s = m?.stretches;
    if (!isObj(m) || !isStr(m.words) || !isStr(m.short) || !Array.isArray(s) || !s.length) errors.push('routeLine.made: expected { words, short, stretches }');
    else {
      if (!s.every((q) => isObj(q) && Number.isInteger(q.from) && Number.isInteger(q.to) && q.to > q.from && isStr(q.kind) && isStr(q.flying) && Array.isArray(q.ways) && q.ways.length && q.ways.every((w) => OSM_ID_RULE.test(w?.osmId) && isObj(w.tags)))) errors.push('routeLine.made.stretches: expected { from, to, kind, flying, ways: [{ osmId, tags }] }');
      else if (s[0].from !== 0 || s.at(-1).to !== rl.points.length - 1 || !s.every((q, i) => i === 0 || q.from === s[i - 1].to || (q.from === s[i - 1].to + 1 && starts.includes(q.from)))) errors.push('routeLine.made.stretches: do not cover the line from its first point to its last');
    }
  }
  // Stretches taken from another route's line (tools/build_shared_lines.mjs).
  if (rl.shared !== undefined && !(Array.isArray(rl.shared) && rl.shared.length && rl.shared.every((s) => isObj(s) && Number.isInteger(s.afterPoint) && s.afterPoint >= 0 && s.afterPoint < rl.points.length - 1 && isKebab(s.from) && isStr(s.words) && isStr(s.reason)))) {
    errors.push('routeLine.shared: expected [{ afterPoint, from, words, reason }] when present');
  }
  if (rl.breaksAfter !== undefined) {
    const b = rl.breaksAfter;
    // Ascending, and every piece keeps at least two points.
    const ends = Array.isArray(b) ? [-1, ...b, rl.points.length - 1] : [];
    if (!Array.isArray(b) || b.length === 0 || !b.every(Number.isInteger) || !ends.every((v, k) => k === 0 || v - ends[k - 1] >= 2)) {
      errors.push('routeLine.breaksAfter: expected ascending point indices that leave at least 2 points in every piece');
    }
  }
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
    // The summit's own position (tools/build_summits.mjs). lat and lon above are the terrain tile's centre.
    if (p.summit !== undefined) {
      if (!isObj(p.summit)) errors.push(`${path}.summit: expected an object when present`);
      else {
        checkLatLon(p.summit, `${path}.summit`, errors);
        if (!isStr(p.summit.kind)) errors.push(`${path}.summit.kind: expected non-empty string`);
        if (!isStr(p.summit.note)) errors.push(`${path}.summit.note: expected non-empty string`);
      }
    }
    if (p.previousCoords !== undefined) {
      if (!isObj(p.previousCoords)) errors.push(`${path}.previousCoords: expected {lat,lon} when present`);
      else checkLatLon(p.previousCoords, `${path}.previousCoords`, errors);
    }
    // How far the finer and the 30 m terrain model differ on measured nodes near the summit (tools/terrain_disagreement.mjs).
    if (p.terrainCheck !== undefined) {
      const c = p.terrainCheck;
      if (!isObj(c)) errors.push(`${path}.terrainCheck: expected an object when present`);
      else {
        for (const k of ['p95M', 'medianM', 'tileP95M']) if (!isNum(c[k]) || c[k] < 0) errors.push(`${path}.terrainCheck.${k}: expected number >= 0`);
        if (!Number.isInteger(c.nodes) || c.nodes < 1) errors.push(`${path}.terrainCheck.nodes: expected integer >= 1`);
        if (!isObj(c.bySlope) || !Object.values(c.bySlope).every((q) => isObj(q) && isNum(q.p95M) && q.p95M >= 0 && Number.isInteger(q.nodes))) errors.push(`${path}.terrainCheck.bySlope: expected { <class>: { p95M, nodes } }`);
        if (!isStr(c.basis)) errors.push(`${path}.terrainCheck.basis: expected non-empty string`);
      }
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
      // null: no page gives a height for it (core/height.js). The summit always has one.
      if (a === null && w.kind !== 'summit') { /* no height given */ }
      else if (!isObj(a) || !isNum(a.min) || !isNum(a.max) || !isNum(a.typical)) errors.push(`${path}.altM: expected {min,max,typical} numbers`);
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
 * Where the peak's summit is in the local frame. The frame's zero point is the peak's lat and lon,
 * the centre of its terrain tile, which can be hundreds of metres from the summit: measure "from
 * the summit" from here, never from (0, 0). A peak without a summit of its own has it at (0, 0).
 */
export function summitKm(peak) {
  const s = peak?.summit;
  return isNum(s?.lat) && isNum(s?.lon) ? toLocalKm(s.lat, s.lon, peak.lat, peak.lon) : { x: 0, y: 0 };
}

/**
 * Route polyline in the peak's local frame, base camp first.
 * altM is the typical altitude; altMinM/altMaxM carry the sourced spread.
 */
export function routePolylineKm(route, peak) {
  return route.waypoints.map((w) => {
    const { x, y } = toLocalKm(w.lat, w.lon, peak.lat, peak.lon);
    return { id: w.id, name: w.name, kind: w.kind, x, y, altM: typicalM(w), altMinM: w.altM?.min ?? null, altMaxM: w.altM?.max ?? null, positionVerified: w.positionVerified };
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
    horizontalKm += d;
    // A waypoint without a height leaves the length along the slope unknown.
    slopeKm = slopeKm === null || withoutHeight(pts[i]) || withoutHeight(pts[i - 1]) ? null : slopeKm + Math.hypot(d, (pts[i].altM - pts[i - 1].altM) / 1000);
  }
  const positionsVerified = route.waypoints.every((w) => w.positionVerified);
  return {
    horizontalKm,
    slopeKm,
    isLowerBound: true,
    positionsVerified,
    uncertainty: positionsVerified
      ? 'straight chords between waypoints; the travelled distance is longer'
      : 'straight chords between approximate waypoint positions, read from maps and pages and not surveyed; treat as indicative only and as a lower bound on travelled distance',
  };
}

// ---------- placing waypoints on the terrain ----------

/** A waypoint whose terrain height is further than this outside its listed range is not placed (main summits with a cited position excepted). */
export const NOT_PLACED_LIMIT_M = 150;
/** A main summit drawn where the terrain model reads this much or more below its listed height says so. */
export const SUMMIT_LOW_NOTE_M = 50;
/** A waypoint further than this from a mapped line is not joined to it. A tool convention. */
export const MAPPED_JOIN_MAX_KM = 1;
/** A waypoint closer than this to the mapped line needs no join. A tool convention. */
export const JOIN_MIN_KM = 0.03;
export const NO_MAPPED_LINE = 'No mapped line for this route';
export const STRAIGHT_LINK_LABEL = 'straight link, not the route';
/** Above this a sourced waypoint is said to stand off the mapped line that serves it (waypoint.lineGapText). */
export const OFF_LINE_KM = 0.15;
export const OSM_CREDIT = '\u00a9 OpenStreetMap contributors';
export const OSM_CREDIT_FULL = '\u00a9 OpenStreetMap contributors. Positions and route lines taken from OpenStreetMap are available under the Open Database Licence (ODbL): openstreetmap.org/copyright';

const fmtM = (v) => Math.round(v).toLocaleString('en-GB');
const shortWpName = (name) => String(name ?? '').replace(/\s*\(.*\)\s*$/, '');

/**
 * 'sourced' | 'derived' | 'unverified': where a waypoint's position comes from, and how it is
 * marked. 'sourced' is a position read from a named map object or page. It does not mean surveyed,
 * and positionVerified can be false on it.
 */
export function waypointSourcing(w) {
  if (w?.positionVerified === true || isObj(w?.positionSource)) return 'sourced';
  return isObj(w?.positionDerived) ? 'derived' : 'unverified';
}

/** What "sourced" means, for any text that uses the word. */
export const SOURCED_MEANS = '\u201cSourced\u201d means read from a named map object or page; not surveyed.';

const dayOf = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
const withStop = (v) => (/[.!?]$/.test(v) ? v : `${v}.`);

/**
 * What a waypoint's position rests on, for the waypoint list: the object or page, the dates and
 * any short caveat. "" for a position nobody could source. w is the waypoint of the route file.
 */
export function positionBasisText(w, peak = null) {
  const src = w?.positionSource, d = w?.positionDerived;
  const page = (url) => String(url).replace(/^https?:\/\/(www\.)?/, '');
  const out = [];
  if (isObj(src)) {
    const dates = [dayOf(src.osmTimestamp) && `last edited ${dayOf(src.osmTimestamp)}`, dayOf(src.checkedOn) && `read ${dayOf(src.checkedOn)}`].filter(Boolean).join(', ');
    out.push(`Source: ${src.osmId ? `OpenStreetMap ${src.osmId}` : `the page ${page(src.url)}`}${dates ? `, ${dates}` : ''}${isNum(src.uncertaintyM) ? `, within about ${fmtM(src.uncertaintyM)} m (the researcher\u2019s estimate)` : ''}.`);
  } else if (isObj(d)) {
    out.push(`Basis: worked out on ${d.osmId ? `the line OpenStreetMap ${d.osmId}` : 'a mapped line'}${dayOf(d.checkedOn) ? `, read ${dayOf(d.checkedOn)}` : ''}. A mapped line, not a mapped camp: at least \u00b1${fmtM(d.uncertaintyM)} m along the line, and the sideways error is not known.`);
  } else if (w?.positionVerified === true && w.kind === 'summit' && isStr(peak?.coordsBasis)) {
    // The first clause names the page; the rest is discussion kept in peaks.json.
    const first = peak.coordsBasis.split(';')[0];
    out.push(withStop(`Source: the peak position, ${first}${first.split('(').length > first.split(')').length ? ')' : ''}`));
  }
  if (isStr(w?.positionCaveat)) out.push(withStop(w.positionCaveat));
  return out.join(' ');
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

/** "6,000\u20136,100 m", "5,150 m" when the range is a single figure, or "no height given". */
export function listedRangeText(altM) {
  if (!isObj(altM) || !isNum(altM.min) || !isNum(altM.max)) return NO_HEIGHT;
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

// Two mapped vertices closer than this are one point of the map.
const SAME_POINT_KM = 0.001;

// The stored mapped line in the local frame, lowest end first, cut at its breaks. cum is the
// distance along the line at each point; the jump over a break is never in it. Two pieces of an
// OpenStreetMap line can share a point although the end of one is not the start of the other (one
// way runs on past the junction). junction then says where to leave the first piece and enter the
// second, so a leg can follow both without a jump; without one, nothing connects them.
function mappedLine(rl, peak) {
  let points = rl.points.map(([lat, lon]) => toLocalKm(lat, lon, peak.lat, peak.lon));
  let after = Array.isArray(rl.breaksAfter) ? rl.breaksAfter : [];
  const n = points.length;
  const s = summitKm(peak);
  const reversed = Math.hypot(points[0].x - s.x, points[0].y - s.y) < Math.hypot(points[n - 1].x - s.x, points[n - 1].y - s.y);
  if (reversed) { points = points.slice().reverse(); after = after.map((i) => n - 2 - i).reverse(); }
  const dist = (a, b) => Math.hypot(points[a].x - points[b].x, points[a].y - points[b].y);
  const cuts = [-1, ...after, n - 1];
  const pieces = cuts.slice(1).map((to, k) => ({ from: cuts[k] + 1, to, lengthKm: 0 }));
  const cum = new Array(n).fill(0);
  pieces.forEach((pc, k) => {
    for (let i = pc.from + 1; i <= pc.to; i++) pc.lengthKm += dist(i - 1, i);
    pc.junction = null;
    let start = 0;
    if (k > 0) {
      const prev = pieces[k - 1];
      for (let i = prev.to; i > prev.from && !pc.junction; i--) if (dist(i, pc.from) < SAME_POINT_KM) pc.junction = { leaveAt: i, enterAt: pc.from };
      for (let i = pc.from; i < pc.to && !pc.junction; i++) if (dist(prev.to, i) < SAME_POINT_KM) pc.junction = { leaveAt: prev.to, enterAt: i };
      start = cum[prev.to];
      if (pc.junction) {
        start = cum[pc.junction.leaveAt];
        for (let i = pc.from + 1; i <= pc.junction.enterAt; i++) start -= dist(i - 1, i);
      }
    }
    cum[pc.from] = start;
    for (let i = pc.from + 1; i <= pc.to; i++) cum[i] = cum[i - 1] + dist(i - 1, i);
  });
  return {
    points, cum, pieces, reversed, breaks: new Set(after),
    lengthKm: pieces.reduce((a, pc) => a + pc.lengthKm, 0),
    // How it was drawn, with the stretches in the order the points have here.
    made: rl.made ? { words: rl.made.words, short: rl.made.short, stretches: rl.made.stretches.map((s) => ({ from: reversed ? n - 1 - s.to : s.from, to: reversed ? n - 1 - s.from : s.to, kind: s.kind, flying: s.flying })).sort((a, b) => a.from - b.from) } : null,
    source: rl.source, osmWayIds: rl.osmWayIds ?? [], attribution: rl.attribution ?? OSM_CREDIT, note: rl.note ?? null, sharedWords: (rl.shared ?? []).map((s) => s.words),
  };
}

// Mapped vertices strictly between two nearest points, following shared points from piece to
// piece; null when a break with no shared point lies between them.
function verticesBetween(m, pa, pb) {
  const pieceOf = (seg) => m.pieces.findIndex((pc) => seg >= pc.from && seg < pc.to);
  const kb = pieceOf(pb.seg);
  const out = [];
  let i = pa.seg + 1;
  for (let k = pieceOf(pa.seg); k < kb; k++) {
    const j = m.pieces[k + 1].junction;
    if (!j || i > j.leaveAt) return null;
    for (; i <= j.leaveAt; i++) out.push(m.points[i]);
    i = j.enterAt + 1;
  }
  if (i > pb.seg + 1) return null;
  for (; i <= pb.seg; i++) out.push(m.points[i]);
  return out;
}

// Nearest point of a polyline [{x, y}] to p: along-line distance s, offset d, and the point.
function nearestOnLine(line, cum, p, breaks) {
  let best = null;
  for (let i = 0; i < line.length - 1; i++) {
    if (breaks.has(i)) continue; // nothing is mapped between two pieces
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
 *   waypoints[i]: the routePolylineKm fields plus mark ('sourced' | 'derived' | 'unverified'; the same as sourcing),
 *     terrainM (null without terrain or outside it), offM, placed, reason (the "not placed"
 *     words, or null), basisText (positionBasisText), usesOsm. A main summit with a cited
 *     position is placed even where the terrain model reads more than NOT_PLACED_LIMIT_M low (the
 *     model cuts sharp summits); from SUMMIT_LOW_NOTE_M low, terrainLow holds the words that say so.
 *   legs[i] joins waypoint i and i + 1: kind 'gap' (an end is not placed; path null),
 *     'mapped' (follows the stored routeLine between the two waypoints) or 'chord' (a straight
 *     segment). Legs are what figures are measured along; they are not what is drawn. path is [{ x, y, altM, id? }] with the two waypoints at its ends.
 *   runs: maximal stretches of legs without a gap, as one polyline each; a waypoint point
 *     carries its id and index, a mapped vertex does not.
 *     A mapped leg that starts or ends off the line has straightJoins, [{ id, name, km }], and
 *     joinText, the words that say so.
 *   mapped: the stored routeLine in the local frame, lowest end first, with where it starts and
 *     stops and where it breaks in words; null when the route has none. pieces are its unbroken parts.
 *   lines: what may be drawn as the route: { kind: 'mapped', points } (solid, one per unbroken piece) and
 *     { kind: 'derived', points } (dashed: the short stretch from the mapped line to a waypoint
 *     whose position was derived). Empty when no line is mapped.
 *   straightLinks: { fromId, toId, points, lengthKm }: straight segments between placed
 *     waypoints, or from a waypoint to the mapped line. They are not the route. Only the Plan
 *     view draws them, dashed and labelled so.
 *   basis: what the drawn line is, with its credit, or NO_MAPPED_LINE.
 *   gaps: one entry per stretch of waypoints that are not placed, with a sentence.
 *
 * Without terrain nothing can be checked: every waypoint with a height counts as placed and checked is false.
 * A waypoint without a height (altM null, noHeight true) is never placed.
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

/**
 * Sourced waypoints that stand clearly off the mapped line that should reach them: the marker and
 * the line come from different places, and neither is moved. Writes lineGapText on each, for its
 * note and the lists, and lineGapShort for its label. No link is drawn: in a small or steep picture
 * one cannot be told from the route. Only legs the line serves count, and the summit where the line
 * ends near it: where it stops well short of a waypoint, mapped.stops says so.
 */
function markOffLine(waypoints, legs, mapped) {
  const seen = new Set();
  const served = legs.filter((l) => l.kind === 'mapped');
  const about = (km) => `${fmtM(Math.round(km * 100) * 10)} m`;
  for (const leg of served) for (const [end, i] of [['from', leg.index], ['to', leg.index + 1]]) {
    const w = waypoints[i], km = leg.joinKm[end];
    if (seen.has(w.id) || w.mark !== 'sourced' || !(km > OFF_LINE_KM)) continue;
    seen.add(w.id);
    const first = end === 'from' && leg === served[0], last = end === 'to' && leg === served[served.length - 1];
    const tip = first ? mapped.points[0] : last ? mapped.points[mapped.points.length - 1] : null;
    const tipKm = tip ? Math.hypot(tip.x - w.x, tip.y - w.y) : null;
    const nearest = tipKm !== null && about(tipKm) !== about(km) ? `, ${about(km)} at its nearest` : '';
    const how = tip ? `${first ? 'starts' : 'ends'} about ${about(tipKm)} from this marker${nearest}` : `passes about ${about(km)} from this marker`;
    w.lineGapText = `The route line ${how}: ${w.fromOsm ? 'the two are separate objects on the map' : 'the two come from different sources'}.`;
    w.lineGapShort = `route line ${tip ? `${first ? 'starts' : 'ends'} ${about(tipKm)}` : `is ${about(km)}`} away`;
  }
  // The summit end: a line that comes this near looks as if it reached the summit, so its marker says it does not.
  const top = waypoints[waypoints.length - 1], end = mapped?.points[mapped.points.length - 1];
  if (!end || !top.placed || top.mark !== 'sourced' || seen.has(top.id)) return;
  const km = Math.hypot(end.x - top.x, end.y - top.y);
  if (!(km > OFF_LINE_KM && km <= MAPPED_JOIN_MAX_KM)) return;
  top.lineGapText = `The route line ends about ${about(km)} from this marker: nothing is mapped between them.`;
  top.lineGapShort = `route line ends ${about(km)} away`;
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
    const sourcing = waypointSourcing(w);
    // The peak's own summit only: a fore-summit is kind 'feature' and keeps the 150 m rule.
    const citedSummit = w.kind === 'summit' && sourcing === 'sourced';
    const summitLow = citedSummit && offM !== null && offM <= -SUMMIT_LOW_NOTE_M;
    // Without a height there is nothing to check the position against, so it is never placed.
    const noHeight = !hasHeight(w);
    const placed = !noHeight && (!(offM !== null && Math.abs(offM) > NOT_PLACED_LIMIT_M) || summitLow);
    return {
      index, id: w.id, name: w.name, kind: w.kind, lat: w.lat, lon: w.lon, x, y,
      altM: typicalM(w), altMinM: w.altM?.min ?? null, altMaxM: w.altM?.max ?? null, noHeight,
      positionVerified: w.positionVerified === true, mark: sourcing, sourcing, basisText: positionBasisText(w, peak),
      terrainLow: summitLow ? terrainLowText(terrainM, w.altM) : null,
      terrainM, offM, placed,
      outsideTerrain: Boolean(terrain) && terrainM === null,
      lineGapText: null, lineGapShort: null, // set by markOffLine
      reason: placed ? null : noHeight ? NOT_PLACED_NO_HEIGHT : notPlacedText(terrainM, w.altM),
      usesOsm: waypointUsesOsm(w), // needs the credit; fromOsm: the position itself is OpenStreetMap's
      fromOsm: w.positionSource ? waypointUsesOsm({ positionSource: w.positionSource }) : false,
      positionStatus: w.positionStatus ?? null,
      conflict: w.positionConflict ?? null,
      // Set where the sources disagree on which top is the summit (peaks.json summit.dispute): said wherever the marker is.
      dispute: w.kind === 'summit' ? peak.summit?.dispute ?? null : null, disputeShort: w.kind === 'summit' ? peak.summit?.disputeShort ?? null : null,
    };
  });
  const n = waypoints.length;

  // The mapped line, lowest end first: the upper end is the end nearer the summit.
  let mapped = null;
  const rl = route.routeLine;
  if (isObj(rl) && Array.isArray(rl.points) && rl.points.length >= 2) {
    mapped = mappedLine(rl, peak);
  }
  const onLine = mapped ? waypoints.map((w) => (w.placed ? nearestOnLine(mapped.points, mapped.cum, w, mapped.breaks) : null)) : [];

  const legs = [];
  for (let i = 0; i < n - 1; i++) {
    const a = waypoints[i], b = waypoints[i + 1];
    const leg = { index: i, fromId: a.id, toId: b.id, kind: 'gap', path: null, lengthKm: null };
    if (a.placed && b.placed) {
      const chordKm = Math.hypot(b.x - a.x, b.y - a.y);
      const pa = onLine[i], pb = onLine[i + 1];
      // The line serves a leg when both ends lie near it and it advances with the leg.
      const near = mapped && pa && pb && pa.d <= MAPPED_JOIN_MAX_KM && pb.d <= MAPPED_JOIN_MAX_KM && pb.s - pa.s >= 0.5 * chordKm && pb.s > pa.s;
      // No line runs across a break: a leg that would have to is measured straight instead.
      const between = near ? verticesBetween(mapped, pa, pb) : null;
      const xy = [{ x: a.x, y: a.y }];
      if (between) {
        if (pa.d > 1e-4) xy.push({ x: pa.x, y: pa.y });
        xy.push(...between);
        if (pb.d > 1e-4) xy.push({ x: pb.x, y: pb.y });
        leg.kind = 'mapped';
        leg.joinKm = { from: pa.d, to: pb.d };
        // The ends of this leg that are straight lines to the mapped line, not part of it.
        leg.straightJoins = [[a, pa.d], [b, pb.d]].filter(([, km]) => km >= JOIN_MIN_KM).map(([w, km]) => ({ id: w.id, name: shortWpName(w.name), km }));
        leg.joinText = leg.straightJoins.length
          ? `includes a straight join, not mapped, of ${leg.straightJoins.map((q) => `${q.km.toFixed(2)} km at ${q.name}`).join(' and ')}` : null;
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

  // What is drawn. The mapped line as stored, one line per unbroken piece; nothing straight
  // stands in for it and nothing joins two pieces.
  const lines = mapped ? mapped.pieces.map((pc) => ({ kind: 'mapped', points: mapped.points.slice(pc.from, pc.to + 1) })) : [];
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

  markOffLine(waypoints, legs, mapped);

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
    // A place nobody could source says nothing of where the line starts or stops.
    const placedWps = waypoints.filter((w) => w.placed && w.mark !== 'unverified');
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
    const count = mapped.pieces.length;
    mapped.stops = `The mapped line is ${mapped.lengthKm.toFixed(1)} km long${count > 1 ? `, in ${count} pieces` : ''}. It starts ${near(lo)} and ${reachesTop
      ? `runs to ${shortWpName(top.name)}`
      : `stops ${near(hi)}${hiGround !== null ? `, where the terrain reads about ${fmtM(hiGround)} m` : ''}; nothing is mapped above that`}.`;
    mapped.breakTexts = mapped.pieces.slice(1).map((pc) => {
      const a = mapped.points[pc.from - 1], b = mapped.points[pc.from];
      const gap = `${fmtM(Math.hypot(b.x - a.x, b.y - a.y) * 1000)} m`;
      const at = near(a).replace(/^at /, 'by ');
      return pc.junction
        ? `Break in the mapped line, ${at}: the end of one piece and the start of the next are ${gap} apart. The pieces share a point on the map and one runs on past it, so distances follow the line through that point. No line is drawn across the break and it is not counted.`
        : `Break in the mapped line, ${at}: nothing is mapped for ${gap} between one piece and the next. No line is drawn across the break and it is not counted as mapped.`;
    });
    const joins = legs.filter((l) => l.kind === 'mapped').flatMap((l) => [l.joinKm.from, l.joinKm.to]);
    mapped.longestJoinM = joins.length ? Math.max(...joins) * 1000 : 0;
  }

  const counts = { sourced: 0, derived: 0, unverifiedDrawn: 0, notPlaced: 0, total: n };
  for (const w of waypoints) {
    if (!w.placed) counts.notPlaced++;
    else if (w.mark === 'sourced') counts.sourced++;
    else if (w.mark === 'derived') counts.derived++;
    else counts.unverifiedDrawn++;
  }
  const notPlaced = waypoints.filter((w) => !w.placed);
  return {
    routeId: route.id, checked: Boolean(terrain), limitM: NOT_PLACED_LIMIT_M,
    waypoints, placed: waypoints.filter((w) => w.placed), notPlaced,
    notPlacedIds: new Set(notPlaced.map((w) => w.id)),
    counts, legs, runs, gaps, mapped, lines, straightLinks,
    basis: mapped ? `Mapped route line${mapped.pieces.length > 1 ? ` in ${mapped.pieces.length} pieces that are not joined` : ''}, ${OSM_CREDIT} (ODbL)` : NO_MAPPED_LINE,
    hasGaps: gaps.length > 0,
    // Height of the ground at a point of the local frame, or null: what a fix's height is held against (core/tracking.js).
    groundAt: terrain ? ground : null,
    dispute: waypoints[n - 1].dispute,
    usesOsm: Boolean(mapped) || waypoints.some((w) => w.usesOsm),
  };
}

/** How a waypoint's position stands, in words; for a waypoint from routePlacement().waypoints. */
export function waypointStatusText(w) {
  return `${positionStatusText(w)}${w.lineGapText ? `. ${w.lineGapText.replace(/\.$/, '')}` : ''}${w.dispute ? `. ${w.dispute.replace(/\.$/, '')}` : ''}`;
}
function positionStatusText(w) {
  if (!w.placed) return w.reason;
  const low = w.terrainLow ? `; ${w.terrainLow}` : '';
  if (w.mark === 'sourced') return `position sourced${w.fromOsm ? ` (OpenStreetMap, ${OSM_CREDIT})` : ''}${low}`;
  if (w.mark === 'derived') return `derived position, an estimate${w.usesOsm ? ` (on an OpenStreetMap line, ${OSM_CREDIT})` : ''}`;
  return 'position has no source; drawn because the ground there is within 150 m of the listed height';
}

/** The source or basis of the position, its dates and any caveat follow the status. "Camp 3 \u00b7 listed 7,200\u20137,400 m \u00b7 not placed on the terrain: ..." for lists and tables. */
export function waypointStatusLine(w) {
  const unsourced = !w.placed && w.sourcing === 'unverified' ? '. No source was found for its position' : '';
  return `${shortWpName(w.name)} \u00b7 ${withoutHeight(w) ? NO_HEIGHT : `listed ${listedRangeText({ min: w.altMinM, max: w.altMaxM })}`} \u00b7 ${waypointStatusText(w)}${unsourced}${w.basisText ? `. ${w.basisText}` : ''}${w.conflict ? `${w.basisText ? '' : '.'} ${w.conflict}` : ''}`;
}

/** The polylines figures along the route are measured on: one per stretch without a gap. */
export function routeLines(placement) {
  return (placement?.runs ?? []).map((r) => r.points);
}

/**
 * Where a stretch cannot be measured because a waypoint is not placed: the part of the mapped line that
 * certainly belongs to it. That is the line from the placed waypoint next to the stretch to the end of the line,
 * when the stretch runs to the end of the route on that side, or the line between two placed waypoints that
 * both lie near it. [{ fromIndex, toIndex (legs), lines: [[{ x, y }]], lengthKm, where }].
 */
export function gapMappedStretches(placement) {
  const m = placement?.mapped, wps = placement?.waypoints ?? [], out = [];
  if (!m || !placement.checked) return out;
  const at = (w) => { const q = w.placed ? nearestOnLine(m.points, m.cum, w, m.breaks) : null; return q && q.d <= MAPPED_JOIN_MAX_KM ? q : null; };
  for (let i = 0; i < placement.legs.length; i++) {
    if (placement.legs[i].kind !== 'gap') continue;
    let j = i;
    while (placement.legs[j + 1]?.kind === 'gap') j++;
    const a = wps[i], b = wps[j + 1], pa = at(a), pb = at(b), n = m.points.length;
    const low = pa?.s ?? (i === 0 && !a.placed ? m.cum[0] : null), high = pb?.s ?? (j + 1 === wps.length - 1 ? m.cum[n - 1] : null);
    if (low !== null && high !== null && (pa || pb) && high - low > JOIN_MIN_KM) {
      const lines = [];
      let line = pa ? [{ x: pa.x, y: pa.y }] : [], lengthKm = 0;
      const close = () => { if (line.length > 1) lines.push(line); line = []; };
      for (let k = pa ? pa.seg + 1 : 0; k <= (pb ? pb.seg : n - 1); k++) { line.push({ x: m.points[k].x, y: m.points[k].y }); if (m.breaks.has(k)) close(); }
      if (pb) line.push({ x: pb.x, y: pb.y });
      close();
      for (const l of lines) for (let k = 1; k < l.length; k++) lengthKm += Math.hypot(l[k].x - l[k - 1].x, l[k].y - l[k - 1].y);
      const where = pa && pb ? `between ${shortWpName(a.name)} and ${shortWpName(b.name)}` : pa ? `above ${shortWpName(a.name)}` : `below ${shortWpName(b.name)}`;
      if (lines.length) out.push({ fromIndex: i, toIndex: j, lines, lengthKm, where });
    }
    i = j;
  }
  return out;
}

/**
 * What the figures along the route are sampled along, for the sentence that gives them: the
 * mapped line, straight lines between placed waypoints, or both. Null when there is nothing.
 */
export function sampledLineText(placement) {
  const kinds = new Set((placement?.legs ?? []).map((l) => l.kind));
  const joined = new Map((placement?.legs ?? []).flatMap((l) => l.straightJoins ?? []).map((q) => [q.id, q.km]));
  const total = [...joined.values()].reduce((a, b) => a + b, 0);
  const line = `the mapped route line${total > 0 ? ` (with straight joins, not mapped, to waypoints off it: ${total.toFixed(2)} km in all)` : ''}`;
  if (kinds.has('mapped') && kinds.has('chord')) return `${line} and, where nothing is mapped, straight lines between placed waypoints, which are not the route`;
  if (kinds.has('mapped')) return line;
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
  if (c.sourced) bits.push(`${c.sourced} sourced (solid dot)`);
  if (c.derived) bits.push(`${c.derived} derived on a mapped line (square dot, marked \u201cderived\u201d)`);
  if (c.unverifiedDrawn) bits.push(`${c.unverifiedDrawn} unverified (dashed ring)`);
  if (c.notPlaced) bits.push(`${c.notPlaced} not placed on the terrain`);
  out.push(`Waypoints: ${bits.join(', ')}${placement.checked ? '' : ' (no terrain model, so positions are not checked against the ground)'}. ${SOURCED_MEANS} \u201cDerived\u201d is an estimate worked out on a mapped line. \u201cUnverified\u201d means no source was found.`);
  if (placement.mapped) {
    const m = placement.mapped;
    out.push(`Route line: ${m.source}, drawn point for point as mapped. ${m.stops} Where nothing is mapped no route line is drawn.`);
    out.push(...(m.made ? [m.made.words] : []), ...m.sharedWords, ...m.breakTexts);
    const legs = placement.legs.filter((l) => l.joinText);
    const nameOf = (id) => shortWpName(placement.waypoints.find((w) => w.id === id)?.name ?? id);
    if (legs.length) out.push(`Straight joins: some waypoints lie off the mapped line, so figures for these legs include a straight stretch that is not mapped. ${legs.map((l) => `${nameOf(l.fromId)} to ${nameOf(l.toId)} ${l.joinText}`).join('; ')}.`);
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
  let before = null; // the last height given on the way up; a waypoint without one is passed over
  for (const w of route.waypoints) {
    const at = typicalM(w);
    if (at === null) continue;
    if (before !== null && at < before) out.push(w.id);
    before = at;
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
    if (peak.summit && (top.lat !== peak.summit.lat || top.lon !== peak.summit.lon)) errors.push(`${tag}: summit waypoint is not at the summit position of peak "${peak.id}"`);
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
