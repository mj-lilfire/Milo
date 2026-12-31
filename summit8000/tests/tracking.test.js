import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  parseInReachKml, parseGeoJsonTrack, routePolylineKm, snapToRoute, progressFor,
  estimateBetweenFixes, toLocalKm, toLatLon, FLAGS, INREACH_KML_CHECK, EMERGENCY_NOTE,
} from '../core/tracking.js';

// Synthetic route for tests only: a straight line running north to the summit,
// 2 km and 1000 m between waypoints. Not a real mountain.
const LAT0 = 28;
const LON0 = 87;
const latAt = (yKm) => LAT0 + yKm / 110.95;
const lonAt = (xKm) => LON0 + xKm / (Math.cos(LAT0 * Math.PI / 180) * 111.32);
const wp = (id, kind, yKm, alt) => ({
  id, name: id.toUpperCase(), kind, lat: latAt(yKm), lon: LON0,
  altM: { min: alt - 50, max: alt + 50, typical: alt }, positionVerified: false,
});
const route = {
  id: 'test-route', peakId: 'test-peak', name: 'Fixture',
  waypoints: [wp('bc', 'basecamp', -6, 5000), wp('c1', 'camp', -4, 6000), wp('c2', 'camp', -2, 7000), wp('top', 'summit', 0, 8000)],
  sections: [
    { id: 's1', name: 'BC-C1', from: 'bc', to: 'c1', hazards: [], hoursUp: null, hoursDown: null, fixedRope: null },
    { id: 's2', name: 'C1-C2', from: 'c1', to: 'c2', hazards: [], hoursUp: null, hoursDown: null, fixedRope: null },
    { id: 's3', name: 'C2-top', from: 'c2', to: 'top', hazards: [], hoursUp: null, hoursDown: null, fixedRope: null },
  ],
  flags: ['synthetic test fixture'],
};
const SEG = 2; // horizontal length of one waypoint interval, km
const t = (min) => new Date(Date.UTC(2027, 4, 20, 0, min)).toISOString();
const fix = (min, yKm, elevM, xKm = 0) => ({ time: t(min), lat: latAt(yKm), lon: lonAt(xKm), elevM });
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);

const KML = `<?xml version="1.0" encoding="utf-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document><Folder><name>Test User</name>
<Placemark><name>Test &amp; User</name><TimeStamp><when>2027-05-20T01:10:00Z</when></TimeStamp>
<ExtendedData>
<Data name="Id"><value>2</value></Data>
<Data name="Time UTC"><value>5/20/2027 1:10:00 AM</value></Data>
<Data name="Latitude"><value>27.961200</value></Data>
<Data name="Longitude"><value>86.930500</value></Data>
<Data name="Elevation"><value>6450.50 m from MSL</value></Data>
<Data name="Velocity"><value>1.2 km/h</value></Data>
<Data name="Course"><value>22.50 ° True</value></Data>
<Data name="Valid GPS Fix"><value>True</value></Data>
<Data name="In Emergency"><value>False</value></Data>
<Data name="Event"><value>Tracking interval received.</value></Data>
<Data name="Text"><value><![CDATA[At C2 <ok>]]></value></Data>
</ExtendedData>
<Point><extrude>false</extrude><altitudeMode>absolute</altitudeMode><coordinates>86.9305,27.9612,6450.5</coordinates></Point>
</Placemark>
<Placemark><name>earlier</name>
<ExtendedData>
<Data name="Time UTC"><value>5/20/2027 12:50:00 PM</value></Data>
<Data name="Latitude"><value>27.9600</value></Data>
<Data name="Longitude"><value>86.9300</value></Data>
</ExtendedData>
<Point><coordinates>86.93,27.96,6400</coordinates></Point>
</Placemark>
<Placemark><name>coords only</name><TimeStamp><when>2027-05-20T00:50:00Z</when></TimeStamp>
<Point><coordinates>86.9290,27.9590,6350</coordinates></Point>
</Placemark>
<Placemark><name>no time</name><Point><coordinates>86.9,27.9,6000</coordinates></Point></Placemark>
<Placemark><name>Track line</name><LineString><coordinates>86.93,27.96,6400 86.9305,27.9612,6450.5</coordinates></LineString></Placemark>
</Folder></Document></kml>`;

test('parseInReachKml reads time, position, elevation, velocity and flags itself unverified', () => {
  const r = parseInReachKml(KML);
  assert.equal(r.fieldNamesVerified, false); // not checked against a current device
  assert.equal(r.fieldNamesChecked, INREACH_KML_CHECK);
  assert.match(r.note, /checked against real Garmin MapShare KML exports from 2018 with one point per file/);
  assert.match(r.note, /Not checked, so still unverified: a current device, multi-point tracks, live fetch by region/);
  assert.doesNotMatch(r.note, /from memory/);
  assert.equal(r.fixes.length, 3);
  assert.deepEqual(r.fixes.map((f) => f.time), ['2027-05-20T00:50:00.000Z', '2027-05-20T01:10:00.000Z', '2027-05-20T12:50:00.000Z']);
  const [coordsOnly, full, usTime] = r.fixes;
  assert.equal(full.lat, 27.9612);
  assert.equal(full.lon, 86.9305);
  assert.equal(full.elevM, 6450.5);
  assert.equal(full.velocityKmh, 1.2);
  assert.equal(full.courseDeg, 22.5);
  assert.equal(full.validGpsFix, true);
  assert.equal(full.inEmergency, false);
  assert.equal(full.text, 'At C2 <ok>');
  assert.equal(coordsOnly.lat, 27.959);
  assert.equal(coordsOnly.elevM, 6350);
  assert.equal(coordsOnly.velocityKmh, null);
  assert.equal(usTime.elevM, 6400); // falls back to the Point altitude
  assert.equal(r.warnings.length, 1);
  assert.match(r.warnings[0], /no parseable time/);
});

test('parseInReachKml on empty or foreign input', () => {
  const r = parseInReachKml('<kml><Document/></kml>');
  assert.deepEqual(r.fixes, []);
  assert.match(r.warnings[0], /no Placemark/);
  assert.throws(() => parseInReachKml(null), TypeError);
});

test('parseGeoJsonTrack: point features and a timed LineString', () => {
  const pts = parseGeoJsonTrack({
    type: 'FeatureCollection',
    features: [
      { type: 'Feature', properties: { time: '2027-05-20T02:00:00Z', velocity: '2.5 km/h' }, geometry: { type: 'Point', coordinates: [87, 27.99, 7900] } },
      { type: 'Feature', properties: { timestamp: '2027-05-20T01:00:00+05:45' }, geometry: { type: 'Point', coordinates: [87, 27.98] } },
      { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [87, 27.97, 7000] } },
    ],
  });
  assert.deepEqual(pts.fixes.map((f) => f.time), ['2027-05-19T19:15:00.000Z', '2027-05-20T02:00:00.000Z', null]);
  assert.equal(pts.fixes[0].elevM, null);
  assert.equal(pts.fixes[1].velocityKmh, 2.5);
  assert.equal(pts.warnings.length, 1);

  const line = parseGeoJsonTrack({
    type: 'Feature',
    properties: { coordTimes: ['2027-05-20T00:00:00Z', '2027-05-20T00:10:00Z'] },
    geometry: { type: 'LineString', coordinates: [[87, 27.95, 6000], [87, 27.96, 6100]] },
  });
  assert.equal(line.fixes.length, 2);
  assert.equal(line.fixes[1].lat, 27.96);
  assert.equal(line.fixes[1].time, '2027-05-20T00:10:00.000Z');
  assert.throws(() => parseGeoJsonTrack(null), TypeError);
});

test('local coordinate convention round-trips', () => {
  const o = { lat0: LAT0, lon0: LON0 };
  const p = toLocalKm(LAT0 + 0.01, LON0 + 0.01, o);
  near(p.y, 1.1095);
  near(p.x, 0.01 * Math.cos(LAT0 * Math.PI / 180) * 111.32);
  const back = toLatLon(p.x, p.y, o);
  near(back.lat, LAT0 + 0.01, 1e-12);
  near(back.lon, LON0 + 0.01, 1e-12);
});

test('routePolylineKm puts the summit at the origin', () => {
  const poly = routePolylineKm(route);
  assert.deepEqual(poly.origin, { lat0: LAT0, lon0: LON0 });
  near(poly.points[3].x, 0);
  near(poly.points[3].y, 0);
  near(poly.points[0].y, -6);
  assert.equal(poly.points[1].altM, 6000);
  assert.equal(poly.positionsVerified, false);
});

test('snapToRoute: point on the line mid-segment', () => {
  const s = snapToRoute({ x: 0, y: -3, altM: 6500 }, routePolylineKm(route), { offRouteThresholdKm: 0.2 });
  assert.equal(s.segmentIndex, 1);
  near(s.t, 0.5);
  near(s.crossTrackKm, 0);
  near(s.distanceAlongKm, 1.5 * SEG);
  near(s.routeLengthKm, 3 * SEG);
  near(s.point.altM, 6500);
  assert.equal(s.distanceKind, 'horizontal');
  near(s.altitudeDeltaM, 0);
  assert.equal(s.altitudeOutsideRangeM, 0);
  assert.equal(s.offRoute, false);
  assert.equal(s.atWaypointId, null);
});

test('snapToRoute: off-route fix, threshold is caller-supplied', () => {
  const poly = routePolylineKm(route);
  const f = { x: 0.5, y: -3, altM: 6500 };
  const far = snapToRoute(f, poly, { offRouteThresholdKm: 0.2 });
  near(far.crossTrackKm, 0.5);
  near(far.horizontalCrossTrackKm, 0.5);
  assert.equal(far.offRoute, true);
  assert.equal(snapToRoute(f, poly, { offRouteThresholdKm: 0.6 }).offRoute, false);
  assert.equal(snapToRoute(f, poly).offRoute, null); // no threshold, no judgement
  // lat/lon fix gives the same answer through the polyline origin
  near(snapToRoute({ lat: latAt(-3), lon: lonAt(0.5), elevM: 6500 }, poly, { offRouteThresholdKm: 0.2 }).crossTrackKm, 0.5);
});

test('snapToRoute: altitude never moves the snap; it is reported as a separate difference', () => {
  const poly = routePolylineKm(route);
  const flat = snapToRoute({ x: 0, y: -3 }, poly, { offRouteThresholdKm: 0.1 });
  near(flat.crossTrackKm, 0);
  near(flat.distanceAlongKm, 3);
  assert.equal(flat.altitudeDeltaM, null);
  assert.equal(flat.altitudeOutsideRangeM, null);
  for (const altM of [6000, 6500, 7000]) {
    const s = snapToRoute({ x: 0, y: -3, altM }, poly, { offRouteThresholdKm: 0.1 });
    for (const k of ['segmentIndex', 't', 'crossTrackKm', 'distanceAlongKm', 'offRoute', 'atWaypointId']) assert.deepEqual(s[k], flat[k], `${k} at ${altM}`);
    near(s.altitudeDeltaM, altM - 6500);
  }
  // band at the midpoint of c1 (5950-6050) and c2 (6950-7050) is 6450-6550
  near(snapToRoute({ x: 0, y: -3, altM: 7000 }, poly).altitudeOutsideRangeM, 450);
  near(snapToRoute({ x: 0, y: -3, altM: 6300 }, poly).altitudeOutsideRangeM, -150);
  assert.equal(snapToRoute({ x: 0, y: -3, altM: 6540 }, poly).altitudeOutsideRangeM, 0);
  // a fix on a waypoint stays on it whatever altitude the device reports
  const onC1 = snapToRoute({ x: 0, y: -4, altM: 6400 }, poly, { offRouteThresholdKm: 0.1 });
  assert.equal(onC1.atWaypointId, 'c1');
  assert.equal(onC1.segmentIndex, 0);
  assert.equal(onC1.offRoute, false);
  near(onC1.altitudeOutsideRangeM, 350);
});

test('snapToRoute: fix exactly on a waypoint', () => {
  const poly = routePolylineKm(route);
  const mid = snapToRoute({ lat: route.waypoints[1].lat, lon: route.waypoints[1].lon, elevM: 6000 }, poly, { offRouteThresholdKm: 0.2 });
  assert.equal(mid.atWaypointId, 'c1');
  assert.equal(mid.atWaypointIndex, 1);
  near(mid.crossTrackKm, 0);
  near(mid.distanceAlongKm, SEG);
  assert.equal(mid.offRoute, false);
  assert.equal(snapToRoute({ x: 0, y: -6, altM: 5000 }, poly).atWaypointId, 'bc');
  const top = snapToRoute({ x: 0, y: 0, altM: 8000 }, poly);
  assert.equal(top.atWaypointId, 'top');
  near(top.fractionOfRoute, 1);
  // beyond either end clamps to the end waypoint
  near(snapToRoute({ x: 0, y: -7, altM: 4500 }, poly).distanceAlongKm, 0);
  assert.throws(() => snapToRoute({ x: 0, y: 0 }, [{ x: 0, y: 0 }]), TypeError);
  assert.throws(() => snapToRoute({ lat: 28, lon: 87 }, poly.points), /origin/);
});

test('progressFor: ascending', () => {
  const fixes = [fix(0, -4, 6000), fix(10, -3.8, 6100), fix(20, -3.6, 6200)];
  const p = progressFor(fixes, route, { now: t(25), offRouteThresholdKm: 0.2, utcOffsetMinutes: 345 });
  assert.equal(p.state, 'ascending');
  near(p.verticalRateMph, 600);
  assert.equal(p.section.id, 's2');
  near(p.section.fraction, 0.2);
  assert.equal(p.altitudeM, 6200);
  assert.equal(p.altitudeSource, 'fix');
  assert.equal(p.timeSinceLastFixMinutes, 5);
  assert.equal(p.stale, false);
  assert.equal(p.offRoute, false);
  assert.equal(p.lastFixTime, t(20));
  assert.equal(p.lastFixTimeLocal, '2027-05-20T06:05:00+05:45');
  assert.equal(p.routePositionsVerified, false);
});

test('progressFor: descent', () => {
  const fixes = [fix(0, -1, 7500), fix(10, -1.4, 7300), fix(20, -1.8, 7100)];
  const p = progressFor(fixes, route, { now: t(21) });
  assert.equal(p.state, 'descending');
  near(p.verticalRateMph, -1200);
  assert.ok(p.alongRouteKmh < 0);
  assert.equal(p.section.id, 's3');
  assert.equal(p.offRoute, null);
});

test('progressFor: stationary', () => {
  const fixes = [fix(0, -2, 7000), fix(10, -2, 7004), fix(20, -2, 6998), fix(30, -2, 7001)];
  const p = progressFor(fixes, route, { now: t(31) });
  assert.equal(p.state, 'stationary');
  near(p.verticalRateMph, 2);
  assert.equal(p.atWaypointId, 'c2'); // altitude wobble does not move the member off the waypoint
  assert.equal(p.stateBasis, 'within-noise-allowance');
  near(p.altitudeDeltaM, 1);
  assert.equal(p.window.fixCount, 4);
});

test('progressFor: level ground uses along-route direction; unknown with one fix', () => {
  const flat = { ...route, waypoints: route.waypoints.map((w) => ({ ...w, altM: { min: 6000, max: 6000, typical: 6000 } })) };
  const up = progressFor([fix(0, -5, 6000), fix(20, -4.5, 6000)], flat, { now: t(20) });
  assert.equal(up.state, 'ascending');
  near(up.alongRouteKmh, 1.5);
  assert.equal(progressFor([fix(0, -4.5, 6000), fix(20, -5, 6000)], flat, { now: t(20) }).state, 'descending');
  const single = progressFor([fix(0, -5, 6000)], route, { now: t(1) });
  assert.equal(single.state, 'unknown');
  assert.equal(single.verticalRateMph, null);
});

test('progressFor: rolling window excludes older fixes', () => {
  const fixes = [fix(0, -6, 5000), fix(60, -4, 6000), fix(70, -4, 6000), fix(80, -4, 6000)];
  const p = progressFor(fixes, route, { now: t(81), windowMinutes: 30 });
  assert.equal(p.window.fixCount, 3);
  assert.equal(p.state, 'stationary');
  assert.equal(progressFor(fixes, route, { now: t(81), windowMinutes: 120 }).state, 'ascending');
});

test('progressFor: stale fixes', () => {
  const fixes = [fix(0, -4, 6000), fix(10, -3.8, 6100)];
  const stale = progressFor(fixes, route, { now: t(100) });
  assert.equal(stale.timeSinceLastFixMinutes, 90);
  assert.equal(stale.stale, true);
  assert.equal(stale.staleAfterMinutes, 30);
  assert.equal(progressFor(fixes, route, { now: t(40) }).stale, false); // exactly at the threshold is not over it
  assert.equal(progressFor(fixes, route, { now: t(100), staleAfterMinutes: 120 }).stale, false);
  const noNow = progressFor(fixes, route);
  assert.equal(noNow.stale, null);
  assert.equal(noNow.timeSinceLastFixMinutes, null);
});

test('progressFor: off-route fix, fix on a waypoint, unsorted and untimed input', () => {
  const off = progressFor([fix(0, -3, 6500), fix(10, -3, 6500, 0.8)], route, { now: t(11), offRouteThresholdKm: 0.25 });
  assert.equal(off.offRoute, true);
  near(off.crossTrackKm, 0.8, 1e-6);

  const onWp = progressFor([fix(10, -4, 6000), fix(0, -4.4, 5800), { lat: 1, lon: 1, time: null }], route, { now: t(12), offRouteThresholdKm: 0.25 });
  assert.equal(onWp.atWaypointId, 'c1');
  assert.equal(onWp.section.id, 's1'); // tie goes to the section ending at the waypoint
  near(onWp.section.fraction, 1);
  assert.equal(onWp.lastFixTime, t(10));
  assert.equal(onWp.untimedFixesIgnored, 1);
  assert.equal(onWp.offRoute, false);

  const none = progressFor([], route, { now: t(0) });
  assert.equal(none.hasFix, false);
  assert.equal(none.state, 'unknown');
});

test('estimateBetweenFixes: dead reckoning is marked estimated', () => {
  const fixes = [fix(0, -4, 6000), fix(10, -3.8, 6100)];
  const e = estimateBetweenFixes(fixes, t(15));
  assert.equal(e.estimated, true);
  assert.equal(e.method, 'dead-reckoned');
  assert.equal(e.time, t(15));
  near(e.lat, latAt(-3.7), 1e-9);
  assert.equal(e.elevM, 6100); // elevation is held at the last fix, never extrapolated
  assert.equal(e.elevationHeldAtLastFix, true);
  near(e.uncertaintyKm, 0.1);
  assert.equal(e.capped, false);
  assert.deepEqual(e.basedOn, [t(0), t(10)]);
});

test('estimateBetweenFixes: interpolation, cap, single fix, empty', () => {
  const fixes = [fix(0, -4, 6000), fix(10, -3.8, 6100)];
  const mid = estimateBetweenFixes(fixes, t(5));
  assert.equal(mid.method, 'interpolated');
  assert.equal(mid.estimated, true);
  near(mid.lat, latAt(-3.9), 1e-9);
  near(mid.elevM, 6050);

  const capped = estimateBetweenFixes(fixes, t(100), { maxExtrapolationMinutes: 20, staleAfterMinutes: 120 });
  assert.equal(capped.capped, true);
  assert.equal(capped.extrapolationMinutes, 90);
  near(capped.lat, latAt(-3.4), 1e-9); // held at 20 min of extrapolation
  assert.equal(capped.elevM, 6100);

  const one = estimateBetweenFixes([fix(0, -4, 6000)], t(30));
  assert.equal(one.method, 'held-at-last-fix');
  assert.equal(one.estimated, true);
  assert.equal(one.uncertaintyKm, null);
  near(one.lat, latAt(-4), 1e-12);

  assert.equal(estimateBetweenFixes([], t(0)), null);
  assert.throws(() => estimateBetweenFixes(fixes, 'soon'), /invalid time/);
});

test('FLAGS state what was checked for the inReach KML format and what was not', () => {
  const f = FLAGS.find((x) => /^inReach\/MapShare KML/.test(x));
  assert.match(f, /element and field names/);
  assert.match(f, /value formats/);
  assert.match(f, /checked against real Garmin MapShare KML exports from 2018, each holding one point/);
  assert.match(f, /Not checked: a current device or firmware, a file holding a multi-point track, and live fetching, including any difference between regional Garmin servers/);
  assert.ok(!FLAGS.some((x) => /from memory/.test(x)));
  assert.deepEqual(INREACH_KML_CHECK.checked, ['field names', 'value formats', 'one point per file']);
  assert.deepEqual(INREACH_KML_CHECK.notChecked, ['a current device', 'multi-point tracks', 'live fetch by region']);
  assert.match(INREACH_KML_CHECK.against, /2018/);
});

test('the absence of an emergency flag is never presented as no emergency', () => {
  const f = FLAGS.find((x) => /^Emergency flag/.test(x));
  assert.match(f, /messages sent while a device is in SOS mode are left out of these feeds except for emergency response agencies/);
  assert.match(f, /must never be read as "no emergency"/);
  assert.match(f, /user-maintained documentation page, unverified against Garmin's own documentation/);

  const fix = (emergency) => `<kml><Placemark><TimeStamp><when>2027-05-20T01:00:00Z</when></TimeStamp><ExtendedData>${emergency === null ? '' : `<Data name="In Emergency"><value>${emergency}</value></Data>`}</ExtendedData><Point><coordinates>86.93,27.96,6400</coordinates></Point></Placemark></kml>`;
  for (const [value, parsed] of [['False', false], [null, null], ['True', true]]) {
    const r = parseInReachKml(fix(value));
    assert.equal(r.fixes[0].inEmergency, parsed);
    assert.equal(r.sosMessagesMayBeOmitted, true);
    assert.equal(r.emergencyNote, EMERGENCY_NOTE);
  }
  assert.equal(parseInReachKml('<kml></kml>').emergencyNote, EMERGENCY_NOTE); // also on an empty feed
  assert.match(EMERGENCY_NOTE, /must never be read as "no emergency"/);
  assert.match(EMERGENCY_NOTE, /user-maintained documentation page/);
  assert.match(EMERGENCY_NOTE, /unverified against Garmin's own documentation/);
});

const realPath = fileURLToPath(new URL('../data/routes/everest-south-col.json', import.meta.url));
test('tracking over the real everest-south-col route file', { skip: !existsSync(realPath) && 'route file not present' }, () => {
  const real = JSON.parse(readFileSync(realPath, 'utf8'));
  const poly = routePolylineKm(real);
  assert.equal(poly.points.length, real.waypoints.length);
  const w = real.waypoints[1];
  const s = snapToRoute({ lat: w.lat, lon: w.lon, elevM: w.altM.typical }, poly, { offRouteThresholdKm: 0.3 });
  near(s.crossTrackKm, 0, 1e-6);
  assert.equal(s.offRoute, false);
  const p = progressFor([{ time: t(0), lat: w.lat, lon: w.lon, elevM: w.altM.typical }], real, { now: t(5), offRouteThresholdKm: 0.3 });
  assert.equal(p.hasFix, true);
  assert.equal(p.stale, false);
  if (real.sections?.length) assert.ok(p.section !== null);
});

const realRoute = existsSync(realPath) ? JSON.parse(readFileSync(realPath, 'utf8')) : null;
const skipReal = !realRoute && 'route file not present';

test('real route: a fix on a camp is on it at any altitude inside or outside the sourced range', { skip: skipReal }, () => {
  const poly = routePolylineKm(realRoute);
  const c3 = realRoute.waypoints.find((w) => w.id === 'c3');
  const ref = snapToRoute({ lat: c3.lat, lon: c3.lon }, poly, { offRouteThresholdKm: 0.1 });
  for (const elevM of [c3.altM.min, c3.altM.typical, c3.altM.max, c3.altM.max + 300]) {
    const s = snapToRoute({ lat: c3.lat, lon: c3.lon, elevM }, poly, { offRouteThresholdKm: 0.1 });
    assert.equal(s.atWaypointId, 'c3', `elevM ${elevM}`);
    assert.equal(s.segmentIndex, ref.segmentIndex);
    assert.equal(s.offRoute, false);
    near(s.crossTrackKm, 0, 1e-9);
    assert.equal(s.altitudeOutsideRangeM, Math.max(0, elevM - c3.altM.max));
  }
  // mid-chord, 150 m below the interpolated line: still on route
  const [a, b] = [realRoute.waypoints[1], realRoute.waypoints[2]];
  const mid = { lat: (a.lat + b.lat) / 2, lon: (a.lon + b.lon) / 2, elevM: (a.altM.typical + b.altM.typical) / 2 - 150 };
  const m = snapToRoute(mid, poly, { offRouteThresholdKm: 0.1 });
  assert.ok(m.crossTrackKm < 0.01);
  assert.equal(m.offRoute, false);
  near(m.altitudeDeltaM, -150, 1e-6);
});

test('progressFor: fixes the feed marks invalid are ignored and counted', () => {
  const good = [fix(0, -1.6, 7200), fix(10, -1.4, 7300)];
  const bad = { time: t(20), lat: 0, lon: 0, elevM: 0, validGpsFix: false };
  const ref = progressFor(good, route, { now: t(25), offRouteThresholdKm: 0.2 });
  const p = progressFor([...good, bad], route, { now: t(25), offRouteThresholdKm: 0.2 });
  assert.equal(p.invalidFixesIgnored, 1);
  assert.equal(p.lastInvalidFixTime, t(20));
  assert.equal(p.lastFixTime, t(10));
  assert.equal(p.timeSinceLastFixMinutes, 15); // from the last valid fix
  for (const k of ['state', 'verticalRateMph', 'crossTrackKm', 'offRoute', 'altitudeM', 'fixCount']) assert.deepEqual(p[k], ref[k], k);
  assert.equal(p.state, 'ascending');
  assert.equal(p.section.id, 's3');
  assert.equal(progressFor([...good, bad], route, { now: t(60) }).stale, true);
  assert.equal(ref.invalidFixesIgnored, 0);

  const onlyBad = progressFor([bad], route, { now: t(25) });
  assert.equal(onlyBad.hasFix, false);
  assert.equal(onlyBad.invalidFixesIgnored, 1);
  // validGpsFix true or null (not stated) is used
  assert.equal(progressFor([{ ...good[0], validGpsFix: null }, { ...good[1], validGpsFix: true }], route).fixCount, 2);
  // dead reckoning applies the same rule
  near(estimateBetweenFixes([...good, bad], t(20)).lat, latAt(-1.2), 1e-9);
});

test('progressFor: altitude wobble on a parked member does not read as climbing', () => {
  const anyHeight = { heightMisfitM: Infinity, heightMisfitLinkM: Infinity }; // the heights here are made up: only their change matters
  const parked = progressFor([fix(0, -2, 7920), fix(10, -2, 7930)], route, { ...anyHeight, now: t(11) });
  assert.equal(parked.state, 'stationary');
  assert.equal(parked.stateBasis, 'within-noise-allowance');
  near(parked.verticalRateMph, 60);
  near(parked.verticalRateUncertaintyMph, 180); // 2 x 15 m over 10 min
  assert.ok(parked.verticalRateRangeMph.min < 0 && parked.verticalRateRangeMph.max > 0);
  near(parked.minDetectableVerticalRateMph, 180);
  assert.equal(parked.noiseAllowance.verified, false);
  for (const amp of [5, 10]) {
    const wobble = progressFor([fix(0, -2, 7920), fix(10, -2, 7920 + amp), fix(20, -2, 7920 - amp), fix(30, -2, 7920 + amp)], route, { ...anyHeight, now: t(31) });
    assert.equal(wobble.state, 'stationary', `+-${amp} m`);
  }
  // horizontal jitter of a few metres along the route is not movement either
  assert.equal(progressFor([fix(0, -2, 7920), fix(10, -1.99, 7920)], route, { ...anyHeight, now: t(11) }).state, 'stationary');
  // a change beyond the allowance still decides, and the allowance is the caller's to set
  const moving = progressFor([fix(0, -2, 7000), fix(10, -1.9, 7050)], route, { ...anyHeight, now: t(11) });
  assert.equal(moving.state, 'ascending');
  assert.equal(moving.stateBasis, 'vertical-rate');
  assert.equal(progressFor([fix(0, -2, 7920), fix(10, -2, 7930)], route, { ...anyHeight, now: t(11), verticalNoiseM: 2 }).state, 'ascending');
  // two fixes seconds apart are too short a span to decide anything
  const burst = [{ ...fix(0, -2, 7000), time: '2027-05-20T00:00:00Z' }, { ...fix(0, -1.9, 7100), time: '2027-05-20T00:00:05Z' }];
  const b = progressFor(burst, route, { ...anyHeight, now: t(1) });
  assert.equal(b.state, 'unknown');
  assert.equal(b.stateBasis, 'insufficient-data');
});

test('progressFor: clock skew and unparseable fix times are flagged, not thrown', () => {
  const fixes = [fix(0, -4, 6000), fix(10, -3.8, 6100)];
  const skew = progressFor(fixes, route, { now: t(-60) });
  assert.equal(skew.timeSinceLastFixMinutes, -70);
  assert.equal(skew.clockSkew, true);
  assert.equal(skew.stale, null);
  assert.equal(progressFor(fixes, route, { now: t(12) }).clockSkew, false);
  assert.equal(progressFor(fixes, route).clockSkew, null);

  const p = progressFor([...fixes, { ...fix(20, -3.6, 6200), time: '2027-05-20 00:20:00' }, { ...fix(0, 0, 0), time: 1810783000 }], route, { now: t(12) });
  assert.equal(p.unparseableTimeFixesIgnored, 2);
  assert.equal(p.lastFixTime, t(10));
  assert.equal(p.fixCount, 2);
  assert.equal(estimateBetweenFixes([...fixes, { ...fix(20, 0, 0), time: 'later' }], t(10)).method, 'interpolated');
});

test('estimateBetweenFixes: no dead reckoning from a short baseline or from jitter', () => {
  const sec = (s) => new Date(Date.UTC(2027, 4, 20, 0, 0, s)).toISOString();
  const burst = [{ time: sec(0), lat: latAt(-2), lon: LON0, elevM: 7925 }, { time: sec(5), lat: latAt(-1.994), lon: LON0, elevM: 7930 }];
  const e = estimateBetweenFixes(burst, t(20));
  assert.equal(e.method, 'held-at-last-fix');
  assert.equal(e.heldReason, 'baseline-too-short');
  near(e.lat, latAt(-1.994), 1e-12);
  assert.equal(e.elevM, 7930);
  assert.equal(e.uncertaintyKm, null);
  // with an earlier fix far enough back, that one is the baseline
  const withEarlier = estimateBetweenFixes([fix(-10, -2.2, 7800), ...burst], t(10));
  assert.equal(withEarlier.method, 'dead-reckoned');
  assert.deepEqual(withEarlier.basedOn, [t(-10), sec(5)]);
  // ten minutes apart but only metres of movement: held, not extrapolated
  const parked = estimateBetweenFixes([fix(0, -2, 7925), fix(10, -1.99, 7925)], t(40));
  assert.equal(parked.heldReason, 'movement-within-noise-allowance');
  near(parked.lat, latAt(-1.99), 1e-12);
  assert.equal(estimateBetweenFixes([fix(0, -2, 7925)], t(40)).heldReason, 'single-fix');
  // elevation never runs past the last fix, so never above the summit
  const top = estimateBetweenFixes([fix(0, -0.2, 7900), fix(10, 0, 8000)], t(40));
  assert.equal(top.method, 'dead-reckoned');
  assert.equal(top.elevM, 8000);
});

const kmlFix = (fields, extra = '') => `<kml><Placemark>${extra}<ExtendedData>${
  Object.entries({ Latitude: '27.9612', Longitude: '86.9305', ...fields }).map(([k, v]) => `<Data name="${k}"><value>${v}</value></Data>`).join('')
}</ExtendedData></Placemark></kml>`;
const WHEN = '<TimeStamp><when>2027-05-20T03:15:00Z</when></TimeStamp>';

test('parseInReachKml: unit and number formats are converted or dropped with a warning, never misread', () => {
  const thousands = parseInReachKml(kmlFix({ Elevation: '8,848.86 m from MSL', Velocity: '1.2 km/h' }, WHEN));
  assert.equal(thousands.fixes[0].elevM, 8848.86);
  assert.deepEqual(thousands.warnings, []);

  const imperial = parseInReachKml(kmlFix({ Elevation: '29031.69 ft', Velocity: '0.7 mph' }, WHEN));
  near(imperial.fixes[0].elevM, 29031.69 * 0.3048, 1e-9);
  near(imperial.fixes[0].velocityKmh, 0.7 * 1.609344, 1e-12);
  assert.equal(imperial.warnings.length, 2);
  assert.ok(imperial.warnings.every((w) => /converted/.test(w)));

  const odd = parseInReachKml(kmlFix({ Elevation: '4838 fathoms', Velocity: '3 furlongs' }, WHEN));
  assert.equal(odd.fixes[0].elevM, null);
  assert.equal(odd.fixes[0].velocityKmh, null);
  assert.equal(odd.warnings.filter((w) => /unrecognised unit/.test(w)).length, 2);

  const bare = parseInReachKml(kmlFix({ Elevation: '6450.5' }, WHEN));
  assert.equal(bare.fixes[0].elevM, 6450.5);
  assert.match(bare.warnings[0], /no unit, assumed m/);

  const implausible = parseInReachKml(kmlFix({ Elevation: '29031.69 m' }, WHEN));
  assert.equal(implausible.fixes[0].elevM, null);
  assert.match(implausible.warnings[0], /outside/);

  const comma = parseInReachKml(kmlFix({ Elevation: '8848,86 m' }, WHEN));
  assert.equal(comma.fixes[0].elevM, null);
  assert.match(comma.warnings[0], /decimal comma/);
});

test('parseInReachKml: an impossible "Time UTC" is rejected instead of rolling into another date', () => {
  const dayFirst = parseInReachKml(kmlFix({ 'Time UTC': '20/5/2027 03:15:00' }));
  assert.deepEqual(dayFirst.fixes, []);
  assert.match(dayFirst.warnings[0], /no parseable time/);
  for (const bad of ['2/30/2027 3:15:00 AM', '5/20/2027 13:15:00 PM', '5/20/2027 3:61:00 AM', '0/20/2027 3:15:00 AM']) {
    assert.deepEqual(parseInReachKml(kmlFix({ 'Time UTC': bad })).fixes, [], bad);
  }
  assert.equal(parseInReachKml(kmlFix({ 'Time UTC': '5/20/2027 03:15:00' })).fixes[0].time, '2027-05-20T03:15:00.000Z');
  assert.equal(parseInReachKml(kmlFix({ 'Time UTC': '2/29/2028 12:05:00 AM' })).fixes[0].time, '2028-02-29T00:05:00.000Z');
});

test('parseGeoJsonTrack: an epoch-seconds time is reported, not read as 1970', () => {
  const r = parseGeoJsonTrack({ type: 'Feature', properties: { time: 1810783000 }, geometry: { type: 'Point', coordinates: [87, 27.99, 7900] } });
  assert.equal(r.fixes[0].time, null);
  assert.match(r.warnings[0], /unparseable time 1810783000/);
  const ms = parseGeoJsonTrack({ type: 'Feature', properties: { time: 1810783000000 }, geometry: { type: 'Point', coordinates: [87, 27.99, 7900] } });
  assert.equal(ms.fixes[0].time, '2027-05-20T03:16:40.000Z');
});

test('estimateBetweenFixes: a stale last fix is not dead-reckoned, and the output says so', () => {
  const fixes = [fix(0, -4, 6000), fix(10, -3.8, 6100)];
  // 30 min after the last fix is the limit, not over it
  const fresh = estimateBetweenFixes(fixes, t(40));
  assert.equal(fresh.method, 'dead-reckoned');
  assert.equal(fresh.stale, false);
  assert.equal(fresh.staleAfterMinutes, 30);
  assert.equal(fresh.note, undefined);

  const stale = estimateBetweenFixes(fixes, t(41));
  assert.equal(stale.method, 'held-at-last-fix');
  assert.equal(stale.heldReason, 'last-fix-stale');
  assert.equal(stale.stale, true);
  near(stale.lat, latAt(-3.8), 1e-12); // where the last fix was, not carried up the route
  assert.equal(stale.elevM, 6100);
  assert.equal(stale.uncertaintyKm, null);
  assert.equal(stale.extrapolationMinutes, 31);
  assert.deepEqual(stale.basedOn, [t(10)]);
  assert.match(stale.note, /last fix is 31 min old, over the 30 min stale limit/);
  assert.match(stale.note, /not moved forward/);

  // hours later the marker is still at the last fix
  near(estimateBetweenFixes(fixes, t(400)).lat, latAt(-3.8), 1e-12);
  // the limit is the caller's, and matches progressFor's
  assert.equal(estimateBetweenFixes(fixes, t(41), { staleAfterMinutes: 60 }).method, 'dead-reckoned');
  assert.equal(estimateBetweenFixes(fixes, t(25), { staleAfterMinutes: 10 }).heldReason, 'last-fix-stale');
  assert.equal(progressFor(fixes, route, { now: t(41) }).stale, true);
  // other reasons for holding keep their name and gain the stale mark
  const one = estimateBetweenFixes([fix(0, -4, 6000)], t(90));
  assert.equal(one.heldReason, 'single-fix');
  assert.equal(one.stale, true);
  assert.match(one.note, /stale limit/);
  assert.ok(FLAGS.some((f) => /last-fix-stale/.test(f)));
});

test('progressFor: a slow steady descent is not read as stationary', () => {
  // 60 m/h down for 90 minutes, a fix every 10 minutes: 30 m per 30-minute window, inside the allowance
  const slow = (mins) => Array.from({ length: mins / 10 + 1 }, (_, i) => fix(i * 10, -1 - i * 0.01, 7500 - i * 10));
  const states = [];
  for (let m = 10; m <= 90; m += 10) states.push(progressFor(slow(m), route, { now: t(m + 1) }).state);
  // until the change exceeds twice the allowance nothing can be said; after that it reads as descending throughout
  assert.deepEqual(states.slice(0, 3), ['stationary', 'stationary', 'stationary']);
  assert.deepEqual(states.slice(3), Array(6).fill('descending'));

  const p = progressFor(slow(90), route, { now: t(91) });
  assert.equal(p.stateBasis, 'vertical-rate-long-span');
  near(p.verticalRateMph, -60); // the window's own rate is unchanged
  assert.equal(p.longSpan.spanMinutes, 40); // the shortest span that clears the allowance
  near(p.longSpan.changeM, -40);
  near(p.longSpan.verticalRateMph, -60);
  near(p.longSpan.recentChangeM, -20);
  assert.equal(p.longSpan.decides, true);
  assert.equal(p.window.longMinutes, 120);
  // the same going up
  const up = Array.from({ length: 10 }, (_, i) => fix(i * 10, -2 + i * 0.01, 7000 + i * 10));
  assert.equal(progressFor(up, route, { now: t(91) }).state, 'ascending');
  // a fast window still decides on its own, with no long span reported
  assert.equal(progressFor([fix(0, -1, 7500), fix(10, -1.4, 7300)], route, { now: t(11) }).longSpan, null);
});

test('progressFor: the long span does not turn wobble or an earlier move into movement', () => {
  // two hours of +-10 m wobble at a camp
  const wobble = Array.from({ length: 13 }, (_, i) => fix(i * 10, -2, 7000 + (i % 2 ? 10 : -10)));
  const w = progressFor(wobble, route, { now: t(121) });
  assert.equal(w.state, 'stationary');
  assert.equal(w.stateBasis, 'within-noise-allowance');
  assert.equal(w.longSpan, null);
  // a drift that stays inside the allowance over the whole two hours
  const drift = Array.from({ length: 13 }, (_, i) => fix(i * 10, -2, 7000 + i * 2));
  assert.equal(progressFor(drift, route, { now: t(121) }).state, 'stationary');

  // climbed 50 m in ten minutes, then parked for 40: the change is real but not recent
  const parked = [fix(0, -2.1, 6950), fix(10, -2, 7000), fix(20, -2, 7002), fix(30, -2, 6999), fix(40, -2, 7001), fix(50, -2, 7000)];
  const p = progressFor(parked, route, { now: t(51) });
  assert.equal(p.state, 'stationary');
  assert.equal(p.longSpan.decides, false);
  assert.equal(p.longSpan.notDecidingReason, 'change-not-in-recent-half');

  // 20 m/h is under the stationary threshold however long it goes on
  const crawl = Array.from({ length: 13 }, (_, i) => fix(i * 10, -2, 7000 - i * (20 / 6)));
  const c = progressFor(crawl, route, { now: t(121) });
  assert.equal(c.state, 'stationary');
  assert.equal(c.longSpan.notDecidingReason, 'below-rate-threshold');

  // nothing near the middle of the span to show the change is still going on
  const sparse = progressFor([fix(0, -2, 7040), fix(55, -2, 7002), fix(60, -2, 7000)], route, { now: t(61) });
  assert.equal(sparse.state, 'stationary');
  assert.equal(sparse.longSpan.notDecidingReason, 'no-fix-near-mid-span');
  // the reach of the comparison is the caller's to set
  const slow = Array.from({ length: 10 }, (_, i) => fix(i * 10, -1 - i * 0.01, 7500 - i * 10));
  assert.equal(progressFor(slow, route, { now: t(91), longWindowMinutes: 30 }).state, 'stationary');
  assert.ok(FLAGS.some((f) => /longWindowMinutes/.test(f) && /unsourced/.test(f)));
});
