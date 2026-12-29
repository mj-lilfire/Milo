// Solar position for the 3D view's time-of-day control. Pure functions, no DOM.
//
// Low-precision formulas (Meeus, as used in the NOAA solar calculator). Geometric position of
// the sun's centre: no atmospheric refraction, no terrain horizon, no observer altitude (the
// horizon dips below 0 degrees when seen from a high point). Good to a fraction of a degree,
// which is enough to light a preview scene; it is not a sunrise-time prediction for a camp.

const RAD = Math.PI / 180;
const MIN_MS = 60000;
const DAY_MIN = 1440;

export const LIMITS = Object.freeze([
  'Sun position is a simple geometric calculation for the peak\'s listed latitude and longitude: no refraction, no terrain horizon and no allowance for the height of the viewpoint.',
  'Times of low sun and of sunrise and sunset are for a flat, sea-level horizon. In the mountains the sun clears or leaves a given spot earlier or later than this, by an hour or more in a deep valley.',
]);

const mod = (v, m) => ((v % m) + m) % m;
const toMs = (t) => (t instanceof Date ? t.getTime() : typeof t === 'number' ? t : Date.parse(t));

/**
 * Sun position at an instant.
 *   time: Date, epoch milliseconds or ISO string (UTC instant)
 *   latDeg north positive, lonDeg east positive
 * Returns azimuthDeg clockwise from true north (0-360), elevationDeg above the astronomical
 * horizon (negative below), plus declinationDeg, hourAngleDeg (negative before solar noon)
 * and equationOfTimeMin (apparent minus mean solar time).
 */
export function solarPosition(time, latDeg, lonDeg) {
  const ms = toMs(time);
  if (![ms, latDeg, lonDeg].every(Number.isFinite)) throw new TypeError('solarPosition needs a valid time, latitude and longitude');
  if (Math.abs(latDeg) > 90) throw new RangeError('latitude must be between -90 and 90');

  const T = (ms / 86400000 + 2440587.5 - 2451545) / 36525; // Julian centuries from J2000
  const L0 = mod(280.46646 + T * (36000.76983 + 0.0003032 * T), 360);
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = Math.sin(M * RAD) * (1.914602 - T * (0.004817 + 0.000014 * T))
    + Math.sin(2 * M * RAD) * (0.019993 - 0.000101 * T)
    + Math.sin(3 * M * RAD) * 0.000289;
  const omega = 125.04 - 1934.136 * T;
  const lambda = L0 + C - 0.00569 - 0.00478 * Math.sin(omega * RAD);
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(omega * RAD);
  const decl = Math.asin(Math.sin(eps * RAD) * Math.sin(lambda * RAD));

  const y = Math.tan((eps / 2) * RAD) ** 2;
  const eot = 4 / RAD * (y * Math.sin(2 * L0 * RAD) - 2 * e * Math.sin(M * RAD)
    + 4 * e * y * Math.sin(M * RAD) * Math.cos(2 * L0 * RAD)
    - 0.5 * y * y * Math.sin(4 * L0 * RAD) - 1.25 * e * e * Math.sin(2 * M * RAD));

  const utcMin = mod(ms, 86400000) / MIN_MS;
  const trueSolarMin = mod(utcMin + eot + 4 * lonDeg, DAY_MIN);
  const ha = (trueSolarMin / 4 - 180) * RAD;
  const lat = latDeg * RAD;

  const sinEl = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(ha);
  const elevation = Math.asin(Math.min(1, Math.max(-1, sinEl)));
  const azimuth = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(lat) - Math.tan(decl) * Math.cos(lat)) / RAD + 180;

  return {
    azimuthDeg: mod(azimuth, 360),
    elevationDeg: elevation / RAD,
    declinationDeg: decl / RAD,
    hourAngleDeg: ha / RAD,
    equationOfTimeMin: eot,
  };
}

/**
 * Landmarks of one local day, as whole minutes after dayStartMs (the UTC instant of local
 * midnight). Found by stepping through the day one minute at a time.
 *   noonMin / nightMin: highest and lowest sun
 *   sunriseMin / sunsetMin: first and last minute with the sun at or above 0 degrees
 *   lowSunRiseMin / lowSunSetMin: the same for lowSunDeg (default 8), used for "Dawn"/"Sunset"
 * A landmark that does not occur in the day (polar day or night) is null.
 */
export function sunDayLandmarks(dayStartMs, latDeg, lonDeg, { lowSunDeg = 8 } = {}) {
  const start = toMs(dayStartMs);
  const els = new Float64Array(DAY_MIN);
  let noonMin = 0, nightMin = 0;
  for (let m = 0; m < DAY_MIN; m++) {
    els[m] = solarPosition(start + m * MIN_MS, latDeg, lonDeg).elevationDeg;
    if (els[m] > els[noonMin]) noonMin = m;
    if (els[m] < els[nightMin]) nightMin = m;
  }
  const first = (limit) => { for (let m = 0; m < DAY_MIN; m++) if (els[m] >= limit) return m; return null; };
  const last = (limit) => { for (let m = DAY_MIN - 1; m >= 0; m--) if (els[m] >= limit) return m; return null; };
  // A day that starts already above the limit has no rise inside it.
  const rise = (limit) => (els[0] >= limit ? null : first(limit));
  const set = (limit) => (els[DAY_MIN - 1] >= limit ? null : last(limit));
  return {
    noonMin, nightMin,
    noonElevationDeg: els[noonMin],
    sunriseMin: rise(0), sunsetMin: set(0),
    lowSunDeg, lowSunRiseMin: rise(lowSunDeg), lowSunSetMin: set(lowSunDeg),
  };
}
