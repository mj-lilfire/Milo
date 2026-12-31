// Pure helpers for the 3D view: bearings, readout figures, time-of-day presets and the wording
// of a line-of-sight result. No DOM, so they can be unit tested.

import { solarPosition, sunDayLandmarks } from '../solar.js';

const DEG = Math.PI / 180;
const MIN_MS = 60000;
const DAY_MS = 86400000;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

export const EYE_HEIGHT_M = 1.7; // core/terrain.js lineOfSight default, and the shell's stand-here eye height

// The cloud looks a 3D host can draw (unreal/EMBED.md, section 8a), in the order of the control.
export const CLOUD_LOOKS = Object.freeze([
  { id: 'clear', label: 'Clear' }, { id: 'wisps', label: 'Wisps' }, { id: 'collar', label: 'Cloud collar' },
  { id: 'sea', label: 'Cloud sea' }, { id: 'closed-in', label: 'Closed in' },
]);
/** A look as it is designed: half the amount, and its heights left to the host. */
export const pickCloudLook = (look) => ({ look, amount: 0.5 });
/** Span of the height slider in metres above sea level, and where its handle rests until it is moved. */
export function cloudHeightRange(summitM) {
  const top = Math.floor((isNum(summitM) ? summitM : 8500) / 50) * 50;
  return { min: top - 5000, max: top, start: top - 2400 };
}

const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];

export const norm360 = (deg) => ((deg % 360) + 360) % 360;

/** 8-point compass word for a bearing. */
export function compassWord(bearingDeg) {
  if (!isNum(bearingDeg)) return null;
  return COMPASS[Math.round(norm360(bearingDeg) / 45) % 8];
}

/** Bearing from a to b in the local frame (x east, y north); null when they coincide. */
export function bearingBetween(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  if (Math.hypot(dx, dy) < 1e-6) return null;
  return norm360(Math.atan2(dx, dy) / DEG);
}

/**
 * Bearing to face when standing at a waypoint and looking up-route: toward the next waypoint
 * that is not on the same spot. At the top of the route there is nothing above, so look back
 * down to the previous one. Returns { bearingDeg, towardId, upRoute } or null.
 */
export function standBearing(poly, waypointId) {
  const i = poly.findIndex((w) => w.id === waypointId);
  if (i < 0) return null;
  for (let k = i + 1; k < poly.length; k++) {
    const b = bearingBetween(poly[i], poly[k]);
    if (b !== null) return { bearingDeg: b, towardId: poly[k].id, upRoute: true };
  }
  for (let k = i - 1; k >= 0; k--) {
    const b = bearingBetween(poly[i], poly[k]);
    if (b !== null) return { bearingDeg: b, towardId: poly[k].id, upRoute: false };
  }
  return null;
}

/**
 * Straight-line distance from the camera to the summit waypoint. The range lets the height
 * difference move by the terrain elevation allowance either way; horizontal position error
 * (waypoint positions are unverified) is not known and not included.
 */
export function distanceToSummit(cam, summit, elevPlusMinusM = 0) {
  if (!cam || !summit || ![cam.xKm, cam.yKm, cam.altM, summit.x, summit.y, summit.altM].every(isNum)) return null;
  const h = Math.hypot(cam.xKm - summit.x, cam.yKm - summit.y);
  const dz = Math.abs(summit.altM - cam.altM) / 1000;
  const pm = Math.max(0, elevPlusMinusM) / 1000;
  return {
    km: Math.hypot(h, dz),
    minKm: Math.hypot(h, Math.max(0, dz - pm)),
    maxKm: Math.hypot(h, dz + pm),
    horizontalKm: h,
  };
}

/** UTC instant of local midnight for the local day that contains nowMs. */
export function localDayStartMs(nowMs, utcOffsetMinutes = 0) {
  const off = utcOffsetMinutes * MIN_MS;
  return Math.floor((nowMs + off) / DAY_MS) * DAY_MS - off;
}

/** Whole minutes after local midnight. */
export function minutesOfLocalDay(nowMs, utcOffsetMinutes = 0) {
  return Math.floor((nowMs - localDayStartMs(nowMs, utcOffsetMinutes)) / MIN_MS);
}

/** 405 -> "06:45". */
export function clockFromMinutes(min) {
  if (!isNum(min)) return '\u2014';
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** "20 May 2027" for the local day that starts at dayStartMs. */
export function localDateText(dayStartMs, utcOffsetMinutes = 0) {
  const d = new Date(dayStartMs + utcOffsetMinutes * MIN_MS);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/**
 * Time-of-day buttons for one local day at the peak. The two low-sun presets are the minutes
 * when the sun stands lowSunDeg above a flat horizon, so the scene is lit by low light rather
 * than dark. They are not sunrise and sunset (printed separately), so they are not named so.
 * A preset that does not occur that day has minutes: null.
 */
export function timePresets(dayStartMs, latDeg, lonDeg, { lowSunDeg = 8 } = {}) {
  const d = sunDayLandmarks(dayStartMs, latDeg, lonDeg, { lowSunDeg });
  return {
    landmarks: d,
    presets: [
      { id: 'dawn', label: 'Low sun, morning', minutes: d.lowSunRiseMin, basis: `sun ${lowSunDeg}\u00b0 above a flat horizon, rising` },
      { id: 'midday', label: 'Midday', minutes: d.noonMin, basis: 'highest sun of the day' },
      { id: 'sunset', label: 'Low sun, evening', minutes: d.lowSunSetMin, basis: `sun ${lowSunDeg}\u00b0 above a flat horizon, setting` },
      { id: 'night', label: 'Night', minutes: d.nightMin, basis: 'lowest sun of the day' },
    ],
  };
}

/** Sun position for a minute of the local day. */
export function sunAt(dayStartMs, minutes, latDeg, lonDeg) {
  return solarPosition(dayStartMs + minutes * MIN_MS, latDeg, lonDeg);
}

/** "9° above horizon" / "12° below horizon" / "on the horizon". */
export function sunText(elevationDeg) {
  if (!isNum(elevationDeg)) return '\u2014';
  const r = Math.round(elevationDeg);
  if (r === 0) return 'on the horizon';
  return `${Math.abs(r)}\u00b0 ${r > 0 ? 'above' : 'below'} horizon`;
}

/**
 * What to say before a picture is taken in poor light, from the sun figure alone; null when there is nothing to
 * say. The ground's own shadow is not counted. minutes and noonMin: local time of day, null where the sun was
 * not set by a time.
 */
export function poorLight({ elevationDeg, minutes = null, noonMin = null }) {
  if (!isNum(elevationDeg)) return null;
  const at = isNum(minutes) ? ` at ${clockFromMinutes(minutes)}` : '';
  if (elevationDeg < 0) return `${at && isNum(noonMin) ? `${minutes < noonMin ? 'Before sunrise' : 'After sunset'}${at}` : `The sun is below the horizon${at}`}: the picture will be flat and grey.`;
  // The drawn sunlight fades in over the first three degrees.
  if (elevationDeg < 3) return `The sun is only ${elevationDeg < 0.5 ? 'just' : `${Math.round(elevationDeg)}\u00b0`} above the horizon${at}: the picture will be dim and flat.`;
  return null;
}

const fmtM = (v) => Math.round(v).toLocaleString('en-GB');
const signedM = (v) => `${v < 0 ? '\u2212' : '+'}${fmtM(Math.abs(v))} m`;

/**
 * Wording for a core lineOfSight result. The state never rests on colour: each has its own
 * headline and tag. A blockage shallower than the elevation allowance is reported as not
 * settled, because the terrain heights themselves are only known to within that allowance.
 *   state: 'none' | 'clear' | 'blocked' | 'unsettled' | 'unknown'
 * elevPlusMinusM is the figure the result is weighed against. opts.allowanceNote (core
 * terrain.js losAllowance().note) replaces the plain "terrain heights are +/- N m" where that
 * figure is not simply the terrain's own allowance: a finer grid whose allowance rests on one
 * summit comparison, or a line over terrain filled from the 30 m model.
 */
export function losSummary(los, elevPlusMinusM = 0, opts = {}) {
  if (!los) return { state: 'none', tag: null, headline: 'Choose two points', facts: [] };
  const facts = [];
  if (isNum(los.distKm)) facts.push({ label: 'Distance on the map', value: `${los.distKm.toFixed(2)} km` });
  if (los.visible === null || los.visible === undefined) {
    const why = los.reason === 'endpoint outside terrain'
      ? 'one of the points is outside the terrain model'
      : (los.reason ?? 'the terrain model does not cover the whole line');
    return { state: 'unknown', tag: 'Not known', headline: `Not known: ${why}.`, facts };
  }
  const pm = Math.max(0, elevPlusMinusM);
  if (isNum(los.minClearanceM)) {
    facts.push({
      label: 'Lowest clearance',
      value: signedM(los.minClearanceM),
      note: pm ? (opts.allowanceNote ?? `terrain heights are \u00b1${fmtM(pm)} m`) : null,
    });
  }
  if (los.visible === false) {
    const b = los.blockedAt;
    if (b) facts.push({ label: 'Deepest obstruction', value: `${b.distKm.toFixed(2)} km from A`, note: `terrain ${fmtM(b.terrainM)} m, sight line ${fmtM(b.rayM)} m` });
    const depth = isNum(los.minClearanceM) ? -los.minClearanceM : Infinity;
    if (depth <= pm) {
      return {
        state: 'unsettled', tag: 'Not settled',
        headline: `Terrain crosses the straight line by ${fmtM(depth)} m, less than the \u00b1${fmtM(pm)} m elevation allowance. This data does not settle it.`,
        facts,
      };
    }
    return { state: 'blocked', tag: 'Blocked', headline: 'Terrain blocks the straight line between A and B on this data.', facts };
  }
  // The allowance cuts both ways: a clearance smaller than it does not settle the question either.
  if (isNum(los.minClearanceM) && los.minClearanceM <= pm) {
    return {
      state: 'unsettled', tag: 'Not settled',
      headline: `The straight line clears the terrain by ${fmtM(Math.max(0, los.minClearanceM))} m, less than the \u00b1${fmtM(pm)} m elevation allowance. This data does not settle it.`,
      facts,
    };
  }
  return {
    state: 'clear', tag: 'Not blocked',
    headline: 'No terrain crosses the straight line between A and B on this data.',
    facts,
  };
}

/** "0.27 km W, 1.63 km S" for a local-frame offset (x east, y north). */
export function offsetText(xKm, yKm) {
  if (!isNum(xKm) || !isNum(yKm)) return '\u2014';
  return `${Math.abs(xKm).toFixed(2)} km ${xKm < 0 ? 'W' : 'E'}, ${Math.abs(yKm).toFixed(2)} km ${yKm < 0 ? 'S' : 'N'}`;
}

/** The same from the summit s ({ x, y }, core summitKm), which is not the frame's zero point. */
export function fromSummitText(xKm, yKm, s) {
  return `${offsetText(xKm - s.x, yKm - s.y)} of the summit`;
}

/** Stable key for comparing what a readout shows, so the DOM is only touched on change. */
export function cameraKey(cam) {
  if (!cam) return 'none';
  return `${cam.mode}|${cam.xKm.toFixed(3)}|${cam.yKm.toFixed(3)}|${Math.round(cam.altM)}|${Math.round(cam.bearingDeg)}`;
}

/**
 * What a point rests on, for a readout on a finer terrain file; null where it is measured data
 * or the file has no gap filling. With the per-node fill mask: "filled terrain: filled from
 * the 30 m model and shifted ..." when any node the height is interpolated from is not measured.
 * Without it (block rule): the share of the block, as before.
 */
export function gapShareText(terrain, xKm, yKm) {
  const gf = terrain?.gapFill;
  if (!gf || typeof terrain.gapShareAt !== 'function') return null;
  if (gf.mode === 'mask' && typeof terrain.fillStateAt === 'function') {
    const st = terrain.fillStateAt(xKm, yKm);
    return st?.filled ? `filled terrain: ${st.label}` : null;
  }
  const share = typeof terrain.gapShareNear === 'function' ? terrain.gapShareNear(xKm, yKm) : terrain.gapShareAt(xKm, yKm);
  if (!isNum(share) || !(share > 0)) return null;
  const pct = share >= 0.1 ? `${Math.round(share * 100)}%` : `${(share * 100).toFixed(1)}%`;
  return `filled terrain: about ${pct} of this ${Math.round(gf.blockKm * 1000)} m block is filled from the 30 m model; the fill mask is not in use, so which nodes is not known`;
}
