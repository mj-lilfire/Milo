import test from 'node:test';
import assert from 'node:assert/strict';
import { solarPosition, sunDayLandmarks, LIMITS } from '../app/solar.js';

const EVEREST = { lat: 27.9881, lon: 86.925 };
const near = (actual, expected, tol, msg) => assert.ok(Math.abs(actual - expected) <= tol, `${msg ?? ''} expected ${expected} +/- ${tol}, got ${actual}`);

// Instant of local apparent noon: step through the UTC day and take the highest sun.
function noonOf(dateUtc, lat, lon) {
  const start = Date.parse(`${dateUtc}T00:00:00Z`) - Math.round(lon / 15) * 3600000;
  let best = null;
  for (let s = 0; s < 86400; s += 20) {
    const p = solarPosition(start + s * 1000, lat, lon);
    if (!best || p.elevationDeg > best.p.elevationDeg) best = { ms: start + s * 1000, p };
  }
  return best;
}

test('winter solstice at Everest: noon sun is due south at 90 - lat - 23.44 degrees', () => {
  const { p } = noonOf('2026-12-21', EVEREST.lat, EVEREST.lon);
  near(p.elevationDeg, 90 - EVEREST.lat - 23.44, 0.1, 'elevation');
  near(p.azimuthDeg, 180, 0.5, 'azimuth');
  near(p.declinationDeg, -23.44, 0.05, 'declination');
  near(p.hourAngleDeg, 0, 0.1, 'hour angle');
});

test('summer solstice and equinox noon elevations follow 90 - lat + declination', () => {
  const june = noonOf('2027-06-21', EVEREST.lat, EVEREST.lon).p;
  near(june.elevationDeg, 90 - EVEREST.lat + 23.44, 0.1, 'June');
  near(june.azimuthDeg, 180, 2, 'June azimuth'); // near the zenith the azimuth swings fast
  const march = noonOf('2027-03-20', EVEREST.lat, EVEREST.lon).p;
  near(march.elevationDeg, 90 - EVEREST.lat, 0.4, 'equinox');
});

test('noon is the highest point of the day and the sun moves east to west through south', () => {
  const { ms, p } = noonOf('2026-12-21', EVEREST.lat, EVEREST.lon);
  const before = solarPosition(ms - 3 * 3600000, EVEREST.lat, EVEREST.lon);
  const after = solarPosition(ms + 3 * 3600000, EVEREST.lat, EVEREST.lon);
  assert.ok(before.elevationDeg < p.elevationDeg && after.elevationDeg < p.elevationDeg);
  assert.ok(before.azimuthDeg > 90 && before.azimuthDeg < 180, `morning azimuth ${before.azimuthDeg}`);
  assert.ok(after.azimuthDeg > 180 && after.azimuthDeg < 270, `afternoon azimuth ${after.azimuthDeg}`);
  near(before.elevationDeg, after.elevationDeg, 0.1, 'symmetry about noon');
  assert.ok(before.hourAngleDeg < 0 && after.hourAngleDeg > 0);
  // twelve hours from noon the sun is below the horizon, due north
  const night = solarPosition(ms + 12 * 3600000, EVEREST.lat, EVEREST.lon);
  assert.ok(night.elevationDeg < -80 + EVEREST.lat);
  assert.ok(night.azimuthDeg < 2 || night.azimuthDeg > 358, `midnight azimuth ${night.azimuthDeg}`);
});

test('Greenwich, 1 January 2000 12:00 UTC: low southern sun just before the meridian', () => {
  const p = solarPosition('2000-01-01T12:00:00Z', 51.4779, 0);
  near(p.declinationDeg, -23.03, 0.05, 'declination');
  near(p.elevationDeg, 90 - 51.4779 - 23.03, 0.1, 'elevation');
  near(p.equationOfTimeMin, -3.3, 0.3, 'equation of time');
  near(p.azimuthDeg, 179.2, 0.3, 'azimuth');
});

test('equation of time matches the almanac extremes', () => {
  near(solarPosition('2026-11-03T12:00:00Z', 0, 0).equationOfTimeMin, 16.4, 0.3, 'early November');
  near(solarPosition('2027-02-11T12:00:00Z', 0, 0).equationOfTimeMin, -14.2, 0.3, 'mid February');
});

test('at the equinox the sun rises due east and sets due west', () => {
  const day = Date.parse('2027-03-20T00:00:00Z') - 345 * 60000; // Nepal local midnight
  const d = sunDayLandmarks(day, EVEREST.lat, EVEREST.lon);
  near(solarPosition(day + d.sunriseMin * 60000, EVEREST.lat, EVEREST.lon).azimuthDeg, 90, 1.5, 'sunrise azimuth');
  near(solarPosition(day + d.sunsetMin * 60000, EVEREST.lat, EVEREST.lon).azimuthDeg, 270, 1.5, 'sunset azimuth');
  near(d.sunsetMin - d.sunriseMin, 720, 8, 'day length');
});

test('southern hemisphere: the noon sun is due north', () => {
  const { p } = noonOf('2026-12-21', -33.9, 151.2);
  near(p.elevationDeg, 90 - 33.9 + 23.44, 0.1, 'elevation');
  assert.ok(p.azimuthDeg < 3 || p.azimuthDeg > 357, `azimuth ${p.azimuthDeg}`);
});

test('accepts Date, milliseconds and ISO strings, and rejects bad input', () => {
  const iso = '2027-05-20T06:00:00Z';
  const a = solarPosition(iso, EVEREST.lat, EVEREST.lon);
  assert.deepEqual(solarPosition(new Date(iso), EVEREST.lat, EVEREST.lon), a);
  assert.deepEqual(solarPosition(Date.parse(iso), EVEREST.lat, EVEREST.lon), a);
  assert.throws(() => solarPosition('not a date', 0, 0), TypeError);
  assert.throws(() => solarPosition(iso, 91, 0), RangeError);
  assert.throws(() => solarPosition(iso, 0, NaN), TypeError);
});

test('day landmarks for the Everest sample date are ordered and near solar time', () => {
  const day = Date.parse('2027-05-20T00:00:00Z') - 345 * 60000;
  const d = sunDayLandmarks(day, EVEREST.lat, EVEREST.lon);
  assert.ok(d.sunriseMin < d.lowSunRiseMin && d.lowSunRiseMin < d.noonMin && d.noonMin < d.lowSunSetMin && d.lowSunSetMin < d.sunsetMin);
  // Nepal time is UTC+5:45 and 86.925 E is 5:47.7 ahead of Greenwich, so apparent noon falls
  // within a few minutes of 12:00 local (equation of time about +3.5 min in late May).
  near(d.noonMin, 720 - (86.925 * 4 - 345) - 3.5, 2, 'noon');
  near(d.noonElevationDeg, 90 - EVEREST.lat + 19.9, 0.3, 'noon elevation');
  near(solarPosition(day + d.lowSunRiseMin * 60000, EVEREST.lat, EVEREST.lon).elevationDeg, 8, 0.3, 'low sun');
  assert.ok(d.nightMin < 30 || d.nightMin > 1410, `lowest sun at ${d.nightMin}`);
});

test('polar night has no sunrise or sunset', () => {
  const d = sunDayLandmarks(Date.parse('2026-12-21T00:00:00Z'), 80, 0);
  assert.equal(d.sunriseMin, null);
  assert.equal(d.sunsetMin, null);
  assert.equal(d.lowSunRiseMin, null);
  const s = sunDayLandmarks(Date.parse('2027-06-21T00:00:00Z'), 80, 0);
  assert.equal(s.sunriseMin, null); // sun never sets, so it never rises either
  assert.equal(s.sunsetMin, null);
});

test('limits say what the calculation leaves out', () => {
  assert.ok(LIMITS.some((t) => /refraction/.test(t)));
  assert.ok(LIMITS.some((t) => /horizon/.test(t)));
});
