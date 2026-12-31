// The screen is redrawn with every step of the clock. These limits are far above what a redraw takes (they allow
// for a slow, busy machine) and far below what it took when every redraw read whole tracks again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import * as L from '../app/views/live-logic.js';
import * as O from '../app/own-team.js';
import * as F from '../app/fit-alerts.js';
import { routePlacement } from '../core/routes.js';
import { createTerrain } from '../core/terrain.js';
import { buildSampleScenario } from '../app/scenario.js';

const J = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const peak = J('data/peaks.json').find((p) => p.id === 'everest'), route = J('data/routes/everest-south-col.json'), f = J('terrain/index.json').peaks.everest.file;
const b = readFileSync(new URL(`../terrain/${f.replace('.json', '.bin')}`, import.meta.url)), terrain = createTerrain(J(`terrain/${f}`), b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
const placement = routePlacement(route, peak, terrain), M = 60000, end = Date.parse('2027-05-20T04:00:00Z'), iso = (ms) => new Date(ms).toISOString();
const path = placement.legs.flatMap((l) => l.path);

/** n fixes ten minutes apart up to `end`: up and down the route, and still for the last `stop` of them. */
function track(n, stop, k) {
  return Array.from({ length: n }, (_, i) => {
    const u = Math.min(i, n - 1 - stop), q = path[Math.floor((0.5 - 0.5 * Math.cos((u + k * 7) / 60)) * 0.8 * (path.length - 1))];
    return { time: iso(end - (n - 1 - i) * 10 * M), lat: peak.lat + q.y / 110.95, lon: peak.lon + q.x / (111.32 * Math.cos(peak.lat * Math.PI / 180)), elevM: Math.round(terrain.elevationAt(q.x, q.y)), inEmergency: false, userSupplied: true, source: 'inreach-kml', event: 'Tracking', text: null, validGpsFix: true };
  });
}
/** Everybody at one place for the whole file, two minutes apart, and nothing for the last 90 minutes: every look back finds a stop. */
const waiting = (n, k) => Array.from({ length: n }, (_, i) => { const q = path[Math.floor(path.length * 0.5) + (i + k) % 20]; return { time: iso(end - 90 * M - (n - 1 - i) * 2 * M), lat: peak.lat + q.y / 110.95, lon: peak.lon + q.x / (111.32 * Math.cos(peak.lat * Math.PI / 180)), elevM: Math.round(terrain.elevationAt(q.x, q.y)), inEmergency: false, userSupplied: true, source: 'inreach-kml', event: null, text: null, validGpsFix: true }; });
function team(people, n, make = (i) => track(n, i % 3 ? 12 : 0, i)) {
  const s = buildSampleScenario(route, peak), own = O.checkOwn({ removed: s.team.map((t) => t.id), log: [], push: { turnaroundAt: iso(end + 5 * 60 * M), startAt: iso(end - 10 * 60 * M), startPlace: 'c2', target: 'summit', plannedHours: 20 },
    members: Array.from({ length: people }, (_, i) => ({ id: `own-${i + 1}`, number: i + 1, name: `P${i + 1}`, role: '', replaces: null, status: 'climbing', holdingAt: null, oxygen: null })) }, route);
  let sc = O.withOwn(s, own, route);
  for (let i = 0; i < people; i++) sc = L.withImportedFixes(sc, `own-${i + 1}`, make(i));
  return sc;
}
/** Everything a redraw works out: the alerts and the team, for a clock that moves on and passes a new fix. */
function redraw(sc, ms) {
  const own = F.raiseAlerts(sc.own, { team: sc.team, fixesOf: (t) => sc.fixes[t.id], route, origin: L.originOf(peak), placement, offRouteThresholdKm: L.OFF_ROUTE_KM, clock: { now: iso(ms), real: false, wall: iso(ms) }, tz: { utcOffsetMinutes: 345, label: 'NPT' } });
  F.raiseDrops(own, { team: sc.team, dropsOf: (t) => L.dropsOf(sc.fixes[t.id], ms), clock: { now: iso(ms), real: false, wall: iso(ms) }, tz: { utcOffsetMinutes: 345, label: 'NPT' } });
  F.raiseSos(own, { team: sc.team, reportOf: (t) => sc.trackerFiles[t.id], clock: { now: iso(ms), real: false, wall: iso(ms) }, tz: { utcOffsetMinutes: 345, label: 'NPT' } });
  return L.teamView({ scenario: sc, route, peak, now: iso(ms), placement });
}
for (const [people, n, limit, what, make] of [[12, 2016, 200, '', undefined], [5, 5000, 50, '', undefined], [12, 5000, 200, ', all in one place, the last 90 minutes old', (i) => waiting(5000, i)]]) test(`${people} people with ${n} fixes each${what}: a redraw stays under ${limit} ms`, () => {
  const sc = team(people, n, make), t0 = performance.now();
  redraw(sc, end - 95 * M);
  const first = performance.now() - t0, took = [];
  for (let i = 0; i < 20; i++) { const a = performance.now(); const v = redraw(sc, end - (90 - i * 5) * M); took.push(performance.now() - a); assert.equal(v.length, people); }
  took.sort((a, c) => a - c);
  console.log(`# ${people} x ${n}${what}: first ${first.toFixed(0)} ms, then median ${took[10].toFixed(1)} ms, worst ${took[19].toFixed(1)} ms`);
  assert.ok(took[10] < limit, `median ${took[10].toFixed(0)} ms`);
  assert.ok(first < 6000, `the first look at the files took ${first.toFixed(0)} ms`);
});
