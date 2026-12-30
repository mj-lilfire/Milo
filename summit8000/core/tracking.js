// Live-tracking logic: feed parsing, snapping fixes to a route polyline, progress
// state and dead reckoning. Outputs are measurements, estimates (marked as such)
// and boolean flags; nothing here returns advice.

import { toMs, formatLocal } from './plan.js';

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
  'Snapping is horizontal only. Route altitudes differ by hundreds of metres between sources (routes_nepal_tibet.md section 1 Takeaway), so fix altitude never decides the segment, the waypoint or offRoute; it is reported separately as altitudeDeltaM / altitudeOutsideRangeM. Between waypoints the route altitude is a straight-line interpolation, not terrain.',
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
  if (placement) {
    points.forEach((p, i) => { p.placed = placement.waypoints[i].placed; });
    // One entry per leg: the points to snap to, or null where a waypoint is not placed.
    out.legPaths = placement.legs.map((l) => (l.path ? l.path.map((q) => ({ x: q.x, y: q.y })) : null));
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
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
}

function byTime(a, b) {
  if (a.time === null) return b.time === null ? 0 : 1;
  if (b.time === null) return -1;
  return a.time < b.time ? -1 : a.time > b.time ? 1 : 0;
}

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
  const placemarks = text.match(/<Placemark[\s>][\s\S]*?<\/Placemark>/gi) ?? [];
  placemarks.forEach((pm, i) => {
    const data = new Map();
    const re = /<Data\s+name\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/Data>/gi;
    let m;
    while ((m = re.exec(pm)) !== null) data.set(m[2].trim().toLowerCase(), tagText(m[3], 'value'));

    const pointBlock = /<Point[\s>][\s\S]*?<\/Point>/i.exec(pm);
    const coords = pointBlock ? (tagText(pointBlock[0], 'coordinates') ?? '').split(',').map((v) => Number(v.trim())) : [];
    const hasCoords = coords.length >= 2 && coords.every((v) => Number.isFinite(v));

    let lat = leadingNumber(data.get('latitude'));
    let lon = leadingNumber(data.get('longitude'));
    if (lat === null || lon === null) {
      if (!hasCoords) return; // track LineString or folder decoration, not a fix
      [lon, lat] = coords;
    }
    if (!validLatLon(lat, lon)) {
      warnings.push(`placemark ${i}: latitude/longitude out of range, skipped`);
      return;
    }

    let time = isoOrNull(tagText(pm, 'when'));
    if (time === null) {
      const ms = parseUsUtc(data.get('time utc'));
      if (ms !== null) time = new Date(ms).toISOString();
    }
    if (time === null) {
      warnings.push(`placemark ${i}: no parseable time, skipped`);
      return;
    }

    const where = `placemark ${i}`;
    let elevM = measured(data.get('elevation'), ELEV_UNITS, 'Elevation', where, warnings);
    if (elevM === null && hasCoords && coords.length >= 3) elevM = coords[2]; // KML Point altitude is metres
    if (elevM !== null && (elevM < ELEV_PLAUSIBLE_M.min || elevM > ELEV_PLAUSIBLE_M.max)) {
      warnings.push(`${where}: elevation ${elevM} m is outside ${ELEV_PLAUSIBLE_M.min}..${ELEV_PLAUSIBLE_M.max} m, dropped`);
      elevM = null;
    }
    const bool = (v) => (v === null || v === undefined || v === '' ? null : /^true$/i.test(v));

    fixes.push({
      time, lat, lon, elevM,
      velocityKmh: measured(data.get('velocity'), SPEED_UNITS, 'Velocity', where, warnings),
      courseDeg: leadingNumber(data.get('course')),
      event: data.get('event') || null,
      text: data.get('text') || null,
      validGpsFix: bool(data.get('valid gps fix')),
      inEmergency: bool(data.get('in emergency')),
      source: 'inreach-kml',
    });
  });
  if (placemarks.length === 0) warnings.push('no Placemark elements found');
  fixes.sort(byTime);
  return {
    fixes,
    warnings,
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
  const push = (c, t, props) => {
    if (!Array.isArray(c) || !validLatLon(c[1], c[0])) {
      warnings.push('coordinate skipped: not a valid [lon, lat]');
      return;
    }
    const time = t === null || t === undefined ? null : isoOrNull(t);
    if (time === null) warnings.push(t === null || t === undefined ? 'fix has no time' : `unparseable time ${JSON.stringify(t)}`);
    const v = props?.velocityKmh ?? props?.velocity;
    fixes.push({
      time, lat: c[1], lon: c[0], elevM: Number.isFinite(c[2]) ? c[2] : null,
      velocityKmh: typeof v === 'number' ? v : leadingNumber(typeof v === 'string' ? v : null),
      courseDeg: typeof props?.course === 'number' ? props.course : null,
      event: null, text: null, validGpsFix: null, inEmergency: null,
      source: 'geojson',
    });
  };
  const geom = (g, props) => {
    if (!g) return;
    const times = props?.coordTimes ?? props?.coordinateProperties?.times ?? null;
    const single = props?.time ?? props?.timestamp ?? props?.when ?? null;
    if (g.type === 'Point') push(g.coordinates, single, props);
    else if (g.type === 'MultiPoint' || g.type === 'LineString') {
      g.coordinates.forEach((c, i) => push(c, Array.isArray(times) ? times[i] : null, null));
    } else if (g.type === 'MultiLineString') {
      g.coordinates.forEach((line, j) => line.forEach((c, i) => push(c, Array.isArray(times?.[j]) ? times[j][i] : null, null)));
    } else if (g.type === 'GeometryCollection') (g.geometries ?? []).forEach((x) => geom(x, props));
    else warnings.push(`geometry type ${g.type} ignored`);
  };
  if (obj.type === 'FeatureCollection') (obj.features ?? []).forEach((f) => geom(f.geometry, f.properties));
  else if (obj.type === 'Feature') geom(obj.geometry, obj.properties);
  else geom(obj, null);
  fixes.sort(byTime);
  return { fixes, warnings };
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
 */
export function snapToRoute(fix, routePolyline, opts = {}) {
  const pts = Array.isArray(routePolyline) ? routePolyline : routePolyline?.points;
  const origin = Array.isArray(routePolyline) ? opts.origin ?? null : routePolyline?.origin ?? null;
  if (!Array.isArray(pts) || pts.length < 2) throw new TypeError('route polyline needs at least two points');
  const p = fixToLocal(fix, origin);

  const legPaths = Array.isArray(routePolyline) ? null : routePolyline?.legPaths ?? null;
  let best = null;
  let along = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    // A leg with a waypoint that is not placed has no line: nothing is snapped to it.
    const path = legPaths ? legPaths[i] : [a, b];
    if (!path) continue;
    let legLen = 0;
    for (let k = 1; k < path.length; k++) legLen += Math.hypot(path[k].x - path[k - 1].x, path[k].y - path[k - 1].y);
    let before = 0;
    for (let k = 0; k < path.length - 1; k++) {
      const u = path[k];
      const v = path[k + 1];
      const dx = v.x - u.x;
      const dy = v.y - u.y;
      const len2 = dx * dx + dy * dy;
      const len = Math.sqrt(len2);
      let f = len2 === 0 ? 0 : ((p.x - u.x) * dx + (p.y - u.y) * dy) / len2;
      f = Math.min(1, Math.max(0, f));
      const sx = u.x + f * dx;
      const sy = u.y + f * dy;
      const d = Math.hypot(p.x - sx, p.y - sy);
      if (best === null || d < best.crossTrackKm - TIE_EPS_KM) {
        // t is the share of the leg's own length, so it means the same on a mapped leg as on a chord.
        const t = legLen > 0 ? Math.min(1, (before + f * len) / legLen) : 0;
        const lerp = (key) => (Number.isFinite(a[key]) && Number.isFinite(b[key]) ? a[key] + t * (b[key] - a[key]) : null);
        best = {
          segmentIndex: i, t, crossTrackKm: d,
          horizontalCrossTrackKm: d, // same value; kept for callers written against the earlier 3D version
          distanceAlongKm: along + before + f * len,
          point: { x: sx, y: sy, altM: lerp('altM'), altMinM: lerp('altMinM'), altMaxM: lerp('altMaxM') },
        };
      }
      before += len;
    }
    along += legLen;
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
  const snap = snapToRoute(last, poly, snapOpts);
  // On a stretch with no placed line nothing along the route can be measured.
  const lost = snap.unavailable ?? null;

  // Section containing the snapped segment (sections may span several waypoints).
  const idx = new Map(route.waypoints.map((w, i) => [w.id, i]));
  let section = null;
  for (const s of lost ? [] : route.sections ?? []) {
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
  const firstSnap = win.length >= 2 && spanH > 0 && !lost ? snapToRoute(first, poly, snapOpts) : null;
  if (firstSnap && !firstSnap.unavailable) {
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

  const sinceMin = nowMs === null ? null : (nowMs - last.ms) / MIN_MS;
  const clockSkew = sinceMin === null ? null : sinceMin < 0;
  const result = {
    hasFix: true,
    lastFixTime: new Date(last.ms).toISOString(),
    position: { lat: last.lat ?? null, lon: last.lon ?? null, ...toLocalKmSafe(last, poly.origin) },
    section,
    atWaypointId: lost ? null : snap.atWaypointId,
    altitudeM: Number.isFinite(last.elevM) ? last.elevM : (lost ? null : snap.point.altM),
    altitudeSource: Number.isFinite(last.elevM) ? 'fix' : (lost ? null : 'route-interpolated'),
    altitudeDeltaM: lost ? null : snap.altitudeDeltaM,
    altitudeOutsideRangeM: lost ? null : snap.altitudeOutsideRangeM,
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
    distanceAlongKm: lost ? null : snap.distanceAlongKm,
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
