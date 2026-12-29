import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  parseInReachKml, parseGeoJsonTrack, routePolylineKm, snapToRoute, progressFor,
  estimateBetweenFixes, toLocalKm, toLatLon, FLAGS,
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
const SEG = Math.hypot(2, 1); // 3D length of one waypoint interval, km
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
  assert.equal(r.fieldNamesVerified, false);
  assert.match(r.note, /from memory/);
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
  assert.equal(s.used3D, true);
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

test('snapToRoute: altitude counts in 3D, ignored when the fix has none', () => {
  const poly = routePolylineKm(route);
  const high = snapToRoute({ x: 0, y: -3, altM: 7000 }, poly);
  assert.ok(high.crossTrackKm > 0.4 && high.crossTrackKm < 0.5); // 0.5 km above the chord, projected
  const flat = snapToRoute({ x: 0, y: -3 }, poly);
  assert.equal(flat.used3D, false);
  near(flat.crossTrackKm, 0);
  near(flat.distanceAlongKm, 3); // 2D length when altitude is unused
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
  assert.equal(p.atWaypointId, 'c2'); // 1 m altitude noise is inside the default 1 m on-waypoint tolerance
  assert.equal(progressFor(fixes, route, { now: t(31), onWaypointToleranceKm: 0.0001 }).atWaypointId, null);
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
  near(e.elevM, 6150);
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

  const capped = estimateBetweenFixes(fixes, t(100), { maxExtrapolationMinutes: 20 });
  assert.equal(capped.capped, true);
  assert.equal(capped.extrapolationMinutes, 90);
  near(capped.lat, latAt(-3.4), 1e-9); // held at 20 min of extrapolation
  near(capped.elevM, 6300);

  const one = estimateBetweenFixes([fix(0, -4, 6000)], t(30));
  assert.equal(one.method, 'held-at-last-fix');
  assert.equal(one.estimated, true);
  assert.equal(one.uncertaintyKm, null);
  near(one.lat, latAt(-4), 1e-12);

  assert.equal(estimateBetweenFixes([], t(0)), null);
  assert.throws(() => estimateBetweenFixes(fixes, 'soon'), /invalid time/);
});

test('FLAGS state what is unverified', () => {
  assert.ok(FLAGS.some((f) => /from memory/.test(f)));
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
