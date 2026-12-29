// Live-tracking logic: feed parsing, snapping fixes to a route polyline, progress
// state and dead reckoning. Outputs are measurements, estimates (marked as such)
// and boolean flags; nothing here returns advice.

import { toMs, formatLocal } from './plan.js';

export const FLAGS = Object.freeze([
  'inReach/MapShare KML element and field names (TimeStamp/when, ExtendedData "Latitude", "Longitude", "Elevation", "Velocity", "Course", "Time UTC", "Event", "Text", "Valid GPS Fix", "In Emergency") are written from memory and are unverified against a live Garmin feed.',
  'The route polyline is straight chords between route waypoints; the real line on the ground is not in the data, so cross-track distance is distance to the chord, and many waypoint positions are positionVerified:false.',
  'Default tracking interval of 10 min is from a search-result extract (statistics_and_safety_practice.md section 5); the default stale threshold of 30 min (three missed intervals) is a convention chosen for this tool, not a sourced value.',
  'Default rolling window (30 min) and stationary thresholds (30 m/h vertical, 0.1 km/h along-route) are unsourced tool defaults; GPS altitude noise is not modelled.',
  'Dead-reckoned positions assume the velocity between the last two fixes continues unchanged; uncertaintyKm is the extrapolated distance (the member may equally have stopped at the last fix).',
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
});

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
export function routePolylineKm(route, origin = null) {
  const wps = route.waypoints;
  const o = origin ?? (() => {
    const s = wps.find((w) => w.kind === 'summit') ?? wps[wps.length - 1];
    return { lat0: s.lat, lon0: s.lon };
  })();
  const points = wps.map((w) => {
    const { x, y } = toLocalKm(w.lat, w.lon, o);
    return { id: w.id, x, y, altM: w.altM?.typical ?? null, positionVerified: w.positionVerified === true };
  });
  return { origin: { lat0: o.lat0, lon0: o.lon0 }, points, positionsVerified: points.every((p) => p.positionVerified) };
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

function leadingNumber(s) {
  if (s === null || s === undefined || s === '') return null;
  const m = /-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?/.exec(s);
  return m ? Number(m[0]) : null;
}

// "5/20/2027 3:15:00 AM", read as UTC (the "Time UTC" field, from memory).
function parseUsUtc(s) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2}):(\d{2})\s*(AM|PM)?$/i.exec(s ?? '');
  if (!m) return null;
  let h = Number(m[4]);
  if (m[7]) {
    const pm = m[7].toUpperCase() === 'PM';
    if (h === 12) h = pm ? 12 : 0;
    else if (pm) h += 12;
  }
  const ms = Date.UTC(Number(m[3]), Number(m[1]) - 1, Number(m[2]), h, Number(m[5]), Number(m[6]));
  return Number.isFinite(ms) ? ms : null;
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

/**
 * Parses Garmin MapShare / inReach KML feed text into fixes sorted by time.
 * Hand-written scanner (no DOMParser) so it runs unchanged in Node and browsers.
 * Fix: { time (UTC ISO), lat, lon, elevM, velocityKmh, courseDeg, event, text,
 *        validGpsFix, inEmergency, source }. Absent values are null.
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

    let elevM = leadingNumber(data.get('elevation'));
    if (elevM === null && hasCoords && coords.length >= 3) elevM = coords[2];
    const bool = (v) => (v === null || v === undefined || v === '' ? null : /^true$/i.test(v));

    fixes.push({
      time, lat, lon, elevM,
      velocityKmh: leadingNumber(data.get('velocity')),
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
    fieldNamesVerified: false,
    note: 'KML field names and units (Elevation in metres, Velocity in km/h, "Time UTC" as M/D/YYYY h:mm:ss AM/PM) are from memory and unverified against a live Garmin MapShare feed; check one real export before relying on this parser.',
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
 * Nearest point on the route polyline to a fix.
 * fix: { x, y, altM } in local km / metres, or { lat, lon, elevM }.
 * routePolyline: result of routePolylineKm, or a bare array of { x, y, altM }.
 * Altitude is used (3D) only when the fix and every vertex have one.
 * offRoute is crossTrackKm > opts.offRouteThresholdKm, or null when the caller
 * gives no threshold. On a tie between two segments the earlier one wins, so a
 * fix exactly on a waypoint reports the segment ending there with t = 1.
 */
export function snapToRoute(fix, routePolyline, opts = {}) {
  const pts = Array.isArray(routePolyline) ? routePolyline : routePolyline?.points;
  const origin = Array.isArray(routePolyline) ? opts.origin ?? null : routePolyline?.origin ?? null;
  if (!Array.isArray(pts) || pts.length < 2) throw new TypeError('route polyline needs at least two points');
  const p = fixToLocal(fix, origin);
  const used3D = p.altM !== null && pts.every((q) => Number.isFinite(q.altM));
  const z = (q) => (used3D ? q.altM / 1000 : 0);
  const pz = z(p);

  let best = null;
  let along = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = z(b) - z(a);
    const len2 = dx * dx + dy * dy + dz * dz;
    const len = Math.sqrt(len2);
    let t = len2 === 0 ? 0 : ((p.x - a.x) * dx + (p.y - a.y) * dy + (pz - z(a)) * dz) / len2;
    t = Math.min(1, Math.max(0, t));
    const sx = a.x + t * dx;
    const sy = a.y + t * dy;
    const sz = z(a) + t * dz;
    const d = Math.hypot(p.x - sx, p.y - sy, pz - sz);
    if (best === null || d < best.crossTrackKm) {
      best = {
        segmentIndex: i, t, crossTrackKm: d,
        horizontalCrossTrackKm: Math.hypot(p.x - sx, p.y - sy),
        distanceAlongKm: along + t * len,
        point: {
          x: sx, y: sy,
          altM: Number.isFinite(a.altM) && Number.isFinite(b.altM) ? a.altM + t * (b.altM - a.altM) : null,
        },
      };
    }
    along += len;
  }

  const tol = opts.onWaypointToleranceKm ?? DEFAULTS.onWaypointToleranceKm;
  let atWaypointId = null;
  let atWaypointIndex = null;
  if (best.crossTrackKm <= tol) {
    for (const k of [best.segmentIndex, best.segmentIndex + 1]) {
      const q = pts[k];
      if (Math.hypot(best.point.x - q.x, best.point.y - q.y, (best.point.altM ?? 0) / 1000 - (q.altM ?? 0) / 1000) <= tol) {
        atWaypointId = q.id ?? null;
        atWaypointIndex = k;
        break;
      }
    }
  }
  const thr = opts.offRouteThresholdKm;
  return {
    ...best,
    routeLengthKm: along,
    fractionOfRoute: along > 0 ? best.distanceAlongKm / along : 0,
    used3D,
    atWaypointId,
    atWaypointIndex,
    offRouteThresholdKm: Number.isFinite(thr) ? thr : null,
    offRoute: Number.isFinite(thr) ? best.crossTrackKm > thr : null,
  };
}

// ---------- progress ----------

function sortedTimed(fixes) {
  return (fixes ?? [])
    .filter((f) => f && f.time !== null && f.time !== undefined)
    .map((f) => ({ ...f, ms: toMs(f.time) }))
    .sort((a, b) => a.ms - b.ms);
}

/**
 * Current progress of one member from their fixes.
 * opts: now (required for timeSinceLastFix/stale), windowMinutes, staleAfterMinutes,
 *   stationaryVerticalMph, stationaryAlongKmh, offRouteThresholdKm, origin,
 *   utcOffsetMinutes (display only).
 * state: vertical rate decides ascending/descending; on near-level ground the
 *   along-route speed decides (toward the summit = ascending); below both
 *   thresholds = stationary; fewer than two fixes in the window = unknown.
 */
export function progressFor(fixes, route, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  const timed = sortedTimed(fixes);
  const untimed = (fixes ?? []).length - timed.length;
  const nowMs = opts.now === undefined || opts.now === null ? null : toMs(opts.now);
  if (timed.length === 0) {
    return {
      hasFix: false, lastFixTime: null, section: null, altitudeM: null, verticalRateMph: null,
      state: 'unknown', timeSinceLastFixMinutes: null, stale: null, offRoute: null,
      fixCount: 0, untimedFixesIgnored: untimed,
    };
  }
  const poly = routePolylineKm(route, opts.origin ?? null);
  const snapOpts = { offRouteThresholdKm: opts.offRouteThresholdKm, onWaypointToleranceKm: o.onWaypointToleranceKm };
  const last = timed[timed.length - 1];
  const snap = snapToRoute(last, poly, snapOpts);

  // Section containing the snapped segment (sections may span several waypoints).
  const idx = new Map(route.waypoints.map((w, i) => [w.id, i]));
  let section = null;
  for (const s of route.sections ?? []) {
    const a = idx.get(s.from);
    const b = idx.get(s.to);
    if (a === undefined || b === undefined || snap.segmentIndex < a || snap.segmentIndex >= b) continue;
    let lenBefore = 0;
    let lenSection = 0;
    for (let i = a; i < b; i++) {
      const l = Math.hypot(
        poly.points[i + 1].x - poly.points[i].x, poly.points[i + 1].y - poly.points[i].y,
        snap.used3D ? (poly.points[i + 1].altM - poly.points[i].altM) / 1000 : 0,
      );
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

  let verticalRateMph = null;
  const withElev = win.filter((f) => Number.isFinite(f.elevM));
  if (withElev.length >= 2) {
    const a = withElev[0];
    const b = withElev[withElev.length - 1];
    if (b.ms > a.ms) verticalRateMph = (b.elevM - a.elevM) / ((b.ms - a.ms) / HOUR_MS);
  }
  let alongRouteKmh = null;
  if (win.length >= 2 && spanH > 0) {
    alongRouteKmh = (snap.distanceAlongKm - snapToRoute(first, poly, snapOpts).distanceAlongKm) / spanH;
  }

  let state = 'unknown';
  if (verticalRateMph !== null || alongRouteKmh !== null) {
    const v = verticalRateMph ?? 0;
    const a = alongRouteKmh ?? 0;
    if (v > o.stationaryVerticalMph) state = 'ascending';
    else if (v < -o.stationaryVerticalMph) state = 'descending';
    else if (a > o.stationaryAlongKmh) state = 'ascending';
    else if (a < -o.stationaryAlongKmh) state = 'descending';
    else state = 'stationary';
  }

  const sinceMin = nowMs === null ? null : (nowMs - last.ms) / MIN_MS;
  const result = {
    hasFix: true,
    lastFixTime: new Date(last.ms).toISOString(),
    position: { lat: last.lat ?? null, lon: last.lon ?? null, ...toLocalKmSafe(last, poly.origin) },
    section,
    atWaypointId: snap.atWaypointId,
    altitudeM: Number.isFinite(last.elevM) ? last.elevM : snap.point.altM,
    altitudeSource: Number.isFinite(last.elevM) ? 'fix' : 'route-interpolated',
    verticalRateMph,
    alongRouteKmh,
    state,
    window: { minutes: o.windowMinutes, fixCount: win.length, spanMinutes: spanH * 60 },
    distanceAlongKm: snap.distanceAlongKm,
    routeLengthKm: snap.routeLengthKm,
    crossTrackKm: snap.crossTrackKm,
    offRoute: snap.offRoute,
    timeSinceLastFixMinutes: sinceMin,
    staleAfterMinutes: o.staleAfterMinutes,
    stale: sinceMin === null ? null : sinceMin > o.staleAfterMinutes,
    fixCount: timed.length,
    untimedFixesIgnored: untimed,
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
 * Between two fixes: linear interpolation. After the last fix: the velocity of
 * the last two fixes is carried forward for at most maxExtrapolationMinutes
 * (then held, capped:true). With one fix the position is that fix.
 * uncertaintyKm is the horizontal distance extrapolated, null when not computable.
 */
export function estimateBetweenFixes(lastFixes, now, opts = {}) {
  const nowMs = toMs(now);
  const maxMin = opts.maxExtrapolationMinutes ?? DEFAULTS.maxExtrapolationMinutes;
  const timed = sortedTimed(lastFixes).filter((f) => Number.isFinite(f.lat) && Number.isFinite(f.lon));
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
  let prev = null;
  for (let i = timed.length - 2; i >= 0; i--) {
    if (timed[i].ms < last.ms) { prev = timed[i]; break; }
  }
  if (prev === null) {
    return {
      ...base, lat: last.lat, lon: last.lon, elevM: last.elevM ?? null, method: 'held-at-last-fix',
      basedOn: [iso(last.ms)], extrapolationMinutes: elapsedMin, capped: false, uncertaintyKm: null,
    };
  }
  const usedMin = Math.min(elapsedMin, maxMin);
  const f = 1 + (usedMin * MIN_MS) / (last.ms - prev.ms);
  const pos = lerpFix(prev, last, f);
  return {
    ...base, ...pos, method: 'dead-reckoned', basedOn: [iso(prev.ms), iso(last.ms)],
    extrapolationMinutes: elapsedMin, capped: elapsedMin > maxMin,
    uncertaintyKm: horizKm(last, pos),
  };
}
