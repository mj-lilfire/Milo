// A fix near the line on the map, at a height the route does not have there, is never progress.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from '../core/tracking.js';
import * as L from '../app/views/live-logic.js';
import * as O from '../app/own-team.js';
import * as F from '../app/fit-alerts.js';
import { routePlacement } from '../core/routes.js';
import { createTerrain } from '../core/terrain.js';
import { buildSampleScenario } from '../app/scenario.js';
import { markersScene } from '../app/embed.js';

const root = new URL('../', import.meta.url), J = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const peaks = J('data/peaks.json'), index = J('terrain/index.json').peaks;
const all = peaks.flatMap((peak) => {
  const f = index[peak.id].file, b = readFileSync(new URL(`terrain/${f.replace('.json', '.bin')}`, root));
  const terrain = createTerrain(J(`terrain/${f}`), b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  return peak.routes.map((id) => { const route = J(`data/routes/${id}.json`); return { peak, terrain, route, placement: routePlacement(route, peak, terrain), origin: L.originOf(peak) }; });
});
const at = (id) => all.find((q) => q.route.id === id);
const T0 = Date.parse('2027-05-20T00:00:00Z'), iso = (min) => new Date(T0 + min * 60000).toISOString();
const fixAt = (q, min, x, y, h) => ({ time: iso(min), ...T.toLatLon(x, y, q.origin), elevM: h });
const ask = (q, fixes, now = 60, more = {}) => T.progressFor(fixes, q.route, { now: iso(now), origin: q.origin, placement: q.placement, offRouteThresholdKm: L.OFF_ROUTE_KM, ...more });
const walk = (pts, step = 0.05) => pts.slice(1).flatMap((b, i) => { const a = pts[i], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step)); return Array.from({ length: n + 1 }, (_, k) => ({ x: a.x + (b.x - a.x) * k / n, y: a.y + (b.y - a.y) * k / n })); });

test('nobody on a mapped line or a straight link is flagged, on all 15 routes, with a height right or 100 m wrong', () => {
  assert.equal(all.length, 15);
  let n = 0, mapped = 0;
  for (const q of all) {
    const poly = T.routePolylineKm(q.route, q.origin, { placement: q.placement });
    const lines = [...q.placement.lines.filter((l) => l.kind === 'mapped').map((l) => l.points), ...q.placement.legs.filter((l) => l.path).map((l) => l.path)];
    for (const [k, line] of lines.entries()) for (const p of walk(line)) {
      const g = q.terrain.elevationAt(p.x, p.y);
      if (!Number.isFinite(g)) continue;
      for (const wrong of [0, 100, -100]) for (const [dx, dy] of [[0, 0], [0.03, 0], [0, -0.03]]) {
        const s = T.snapFix({ x: p.x + dx, y: p.y + dy, elevM: g + wrong, ms: 0 }, null, poly, { offRouteThresholdKm: L.OFF_ROUTE_KM });
        // On the line itself not even the quiet line is said; 30 m beside it on a steep face the ground can differ by more.
        if (!dx && !dy) assert.ok(Math.abs(s.heightFit.pointM ?? 0) <= 150, `${q.route.id} line ${k}: ${Math.round(g)} m ${wrong}: ${JSON.stringify(s.heightFit)}`);
        assert.notEqual(s.heightFit.status, 'misfit', `${q.route.id} line ${k} at ${p.x.toFixed(2)}, ${p.y.toFixed(2)}: ${Math.round(g)} m ${wrong}: ${JSON.stringify(s.heightFit)}`);
        n++;
      }
    }
    mapped += q.placement.mapped ? 1 : 0;
  }
  assert.ok(n > 10000 && mapped >= 8, `${n} points, ${mapped} mapped`);
});

test('swept over the ground of all routes: no section is given to a height outside its listed range by more than the limit', () => {
  let shown = 0, flagged = 0;
  for (const q of all) for (let x = -8; x <= 8; x += 0.4) for (let y = -8; y <= 8; y += 0.4) {
    const g = q.terrain.elevationAt(x, y);
    if (!Number.isFinite(g)) continue;
    const p = ask(q, [fixAt(q, 50, x, y, g), fixAt(q, 55, x, y, g)]);
    if (p.heightMisfit) { flagged++; assert.equal(p.section, null); assert.equal(p.atWaypointId, null); assert.equal(p.distanceAlongKm, null); assert.equal(p.state, 'unknown'); continue; }
    if (!p.section || L.isOffRoute(p)) continue;
    shown++;
    const ids = q.route.waypoints.map((w) => w.id), ws = q.route.waypoints.slice(ids.indexOf(p.section.from), ids.indexOf(p.section.to) + 1);
    if (ws.some((w) => !w.altM)) continue;
    const lo = Math.min(...ws.map((w) => w.altM.min)), hi = Math.max(...ws.map((w) => w.altM.max));
    assert.ok(g >= lo - 300 && g <= hi + 300, `${q.route.id}: ${Math.round(g)} m shown on ${p.section.name}`);
  }
  assert.ok(shown > 500 && flagged > 50, `${shown} shown, ${flagged} flagged`);
});

const South = at('everest-south-col'), leg = (q, i, share = 0.5) => { const p = q.placement.legs[i].path, w = walk(p, 0.02); return w[Math.floor(share * (w.length - 1))]; };
const ground = (q, p) => q.terrain.elevationAt(p.x, p.y);
const upper = leg(South, 5), upperM = ground(South, upper); // Balcony to South Summit
const lower = leg(South, 4, 0.5), lowerM = ground(South, lower);

test('far below and far above the line: no section, and what the section lists', () => {
  for (const [d, word] of [[-1200, 'below'], [1200, 'above']]) {
    const p = ask(South, [fixAt(South, 0, lower.x, lower.y, lowerM), fixAt(South, 45, upper.x, upper.y, upperM + d)]);
    assert.ok(p.heightMisfit, word);
    assert.equal(p.heightMisfit.section.name, 'Balcony to South Summit');
    assert.deepEqual([p.heightMisfit.loM, p.heightMisfit.hiM], [8382, 8750]);
    assert.match(F.misfitWords(p.heightMisfit), new RegExp(`^Position does not fit the route: [\\d,]+ m ${word} this section\\.$`));
  }
});

test('a neighbouring section that alone fits the height is taken, but not after a fast drop, and never when two fit equally', () => {
  // Two parallel lines 0.4 km apart: a ridge at 8,000 m above a valley line at 6,000 m.
  const wp = (id, lat, lon, m) => ({ id, name: id, kind: 'camp', lat, lon, altM: { min: m, typical: m, max: m } });
  const r = (third) => ({ id: 'r', waypoints: [wp('a', 28, 86, 6000), wp('b', 28, 86.04, 6100), wp('c', 28.0036, 86.04, 8000), wp('d', 28.0036, 86, 8100), ...third], sections: [{ id: 'low', name: 'valley', from: 'a', to: 'b' }, { id: 'up', name: 'wall', from: 'b', to: 'c' }, { id: 'high', name: 'ridge', from: 'c', to: 'd' }, ...(third.length ? [{ id: 'back', name: 'back', from: 'd', to: third[0].id }, { id: 'twin', name: 'twin', from: third[0].id, to: third[1].id }] : [])] });
  const f = (min, elevM) => ({ time: iso(min), lat: 28.0030, lon: 86.02, elevM });
  const go = (route, fixes) => T.progressFor(fixes, route, { now: iso(60), origin: { lat0: 28, lon0: 86 }, offRouteThresholdKm: 1 });
  const p = go(r([]), [f(0, 6050), f(50, 6050)]);
  assert.equal(p.heightStatus, 'chosen-by-height'); assert.equal(p.section.name, 'valley');
  assert.ok(go(r([]), [f(40, 8050), f(50, 6050)]).heightMisfit, 'a fast drop is not turned into another section');
  const twin = r([wp('e', 28.0072, 86, 6000), wp('f', 28.0072, 86.04, 6100)]);
  assert.ok(go(twin, [f(0, 6050), f(50, 6050)]).heightMisfit, 'two fit equally');
});

test('from 150 m to the alarm limit the difference is stated without an alert, and an arrival holds only if on the route', () => {
  const off = (q, i, d) => { const p = leg(q, i), s = team(q, [fixAt(q, 45, p.x, p.y, ground(q, p) + d)]); return L.teamView({ scenario: s, route: q.route, peak: q.peak, now: iso(50), placement: q.placement })[0]; };
  assert.equal(off(South, 4, 100).heightOff, null); assert.equal(off(South, 4, -100).heightOff, null);
  const v = off(South, 4, -250);
  assert.equal(v.misfit, null); assert.equal(v.heightOff.link, false);
  assert.match(L.heightOffWords(v.heightOff), /^Tracker height \d{3} m below the drawn route here\.$/);
  assert.match(L.heightOffWords({ byM: -640, link: true }), /^Tracker height 640 m below the drawn route here\. The route here is a straight link, so this may be normal\.$/);
  assert.ok(off(South, 4, -900).misfit); assert.equal(off(South, 4, -900).heightOff, null);
});

test('no height in the fix: the section is said to be by map position only', () => {
  const s = team(South, [fixAt(South, 45, upper.x, upper.y, null)]), v = view(South, s, 50);
  assert.equal(v.byMapOnly, true);
  assert.match(v.words, /Balcony to South Summit, by map position only, no height from tracker/);
  assert.equal(v.heightInFix, false); assert.equal(v.misfit, null);
  const sent = markersScene([v], { now: iso(50) });
  assert.equal(sent.markers.length, 0); assert.match(sent.notShown[0].reason, /No height from tracker/, 'no height is made up for the host');
  assert.equal(v.altitudeM, null); assert.equal(v.progress.altitudeM, null);
});

test('a height that changes fast between the last two fixes is stated, down and up', () => {
  const j = (a, b, min) => ask(South, [fixAt(South, 50 - min, upper.x, upper.y, a), fixAt(South, 50, upper.x, upper.y, b)]).heightJump;
  assert.deepEqual(j(8500, 7880, 5), { changeM: -620, minutes: 5 });
  assert.deepEqual(j(7880, 8500, 5), { changeM: 620, minutes: 5 });
  assert.equal(j(8500, 8300, 5), null); assert.equal(j(8500, 7880, 45), null);
});

// ---------- in Live ----------

const PUSH = { turnaroundAt: iso(6 * 60), startAt: iso(-120), startPlace: 'c4', target: 'summit', plannedHours: 9, place: null, setBy: '', setAt: null };
const person = (n) => ({ id: `own-${n}`, number: n, name: ['Anna', 'Bela'][n - 1], role: '', replaces: null, status: 'climbing', holdingAt: null, oxygen: null });
function team(q, fixes, second = null, push = PUSH) {
  const sample = buildSampleScenario(q.route, q.peak);
  const own = O.checkOwn({ members: second ? [person(1), person(2)] : [person(1)], removed: sample.team.map((t) => t.id), push, log: [] }, q.route);
  return { ...O.withOwn(sample, own, q.route), fixes: { 'own-1': fixes, ...(second ? { 'own-2': second } : {}) } };
}
const views = (q, s, now) => L.teamView({ scenario: s, route: q.route, peak: q.peak, now: iso(now), placement: q.placement });
const view = (q, s, now) => views(q, s, now)[0];
const climb = (q, more = []) => { const w = [leg(q, 4, 0.05), leg(q, 4, 0.3), leg(q, 4, 0.55), leg(q, 4, 0.8)]; return [...w.map((p, i) => fixAt(q, -110 + i * 45, p.x, p.y, ground(q, p))), ...more]; };
const fallen = fixAt(South, 35, upper.x, upper.y, upperM - 1200);

test('a person who does not fit the route has no arrival; what was known before is kept, and the other person is unchanged', () => {
  // Far above: far below, right after a fix that fits, no earlier arrival is given either, as it can be a drop.
  const risen = fixAt(South, 35, upper.x, upper.y, upperM + 1200);
  const alone = views(South, team(South, climb(South), climb(South)), 40), both = views(South, team(South, climb(South, [risen]), climb(South)), 40);
  assert.deepEqual(both[1], alone[1]);
  const v = both[0];
  assert.equal(v.projection, null); assert.equal(v.planDeltaMinutes, null); assert.equal(v.reached, null); assert.equal(v.noProjection.code, 'height');
  assert.equal(v.words, 'Position does not fit the route');
  assert.equal(v.position.estimated, false, 'nothing is carried forward from it');
  assert.equal(L.markersFor(both)[0].kind, 'alert');
  assert.equal(v.lastArrival.time, iso(25));
  assert.equal(v.lastArrival.projection.marginMinutes, view(South, team(South, climb(South)), 25).projection.marginMinutes);
  assert.equal(L.trackOnRoute(South.route, climb(South, [risen]), South.origin, South.placement).length, 4, 'it is no part of the track along the route');
});

test('late before, unknown now: each way of losing the arrival keeps what was known', () => {
  const late = { ...PUSH, turnaroundAt: iso(120) };
  const far = fixAt(South, 35, upper.x + 5, upper.y + 5, 8200);
  for (const [name, fixes, now] of [['height', climb(South, [fixAt(South, 35, upper.x, upper.y, upperM + 1200)]), 40], ['off-route', climb(South, [far]), 40], ['stale', climb(South), 100]]) {
    const v = view(South, team(South, fixes, null, late), now);
    assert.equal(v.noProjection.code, name); assert.equal(v.projection, null);
    assert.ok(v.lastArrival.projection.projectedAfterTurnaround, name);
  }
  assert.equal(view(South, team(South, []), 40).lastArrival, null);
});

const tz = { utcOffsetMinutes: 345, label: 'NPT' };
const raise = (s, now, real = false) => F.raiseAlerts(s.own, { team: s.team, fixesOf: (t) => s.fixes[t.id], route: South.route, origin: South.origin, placement: South.placement, offRouteThresholdKm: 1, clock: { now: iso(now), real, wall: iso(now) }, tz });

test('an alert starts once, is logged by the tool, stays when a later fix fits, and ends only by dismissing', () => {
  const back = fixAt(South, 50, leg(South, 4, 0.9).x, leg(South, 4, 0.9).y, ground(South, leg(South, 4, 0.9)));
  const s = team(South, climb(South, [fallen, back]));
  assert.equal(raise(s, 30), s.own, 'not before the fix');
  const one = raise(s, 40);
  assert.equal(F.openAlerts(one).length, 1); assert.equal(one.log.length, 1);
  assert.equal(one.log[0].enteredBy, 'tool'); assert.equal(one.log[0].clockKind, 'scenario');
  assert.match(one.log[0].text, /^Anna: Position does not fit the route: [\d,]+ m below this section\. Fix 2027-05-20 06:20 NPT, height [\d,]+ m\. Section: Balcony to South Summit, listed 8,382 to 8,750 m\. The last fix that did fit: 2027-05-20 06:10 NPT, [\d,]+ m, South Col to Balcony\. Check with the climber\. This may be a fall, a poor fix or a wrong match\.$/);
  const again = (own, now) => raise({ ...s, own }, now);
  assert.equal(again(one, 45), one); assert.equal(again(one, 60), one, 'a fix that fits again changes nothing');
  // Kept, read back, and saved to a file.
  const box = { d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = v; } };
  assert.equal(O.keepOwn(box, South.route, one).error, null);
  const read = O.readOwn(box, South.route).own;
  assert.equal(F.openAlerts(read).length, 1); assert.equal(read.log[0].enteredBy, 'tool');
  assert.equal(again(read, 60), read, 'not raised or logged again after a reload');
  assert.equal(F.openAlerts(O.readOwnFile(O.ownFile(one, South.route, { savedAt: iso(0) }), South.route).own).length, 1);
  // Dismissed: recorded once, and not raised again for the same fix, whichever way the clock is moved.
  const shut = F.dismissAlert(one, 'fit own-1', 'Anna', { clock: { now: iso(70), real: true, wall: iso(70) }, tz });
  assert.equal(F.openAlerts(shut).length, 0); assert.equal(shut.log.length, 2); assert.equal(shut.log[1].clockKind, 'real'); assert.match(shut.log[1].text, /^Dismissed at .* does not fit the route, 2027-05-20 06:20 NPT\.$/);
  for (const now of [70, 30, 40, 90]) assert.equal(again(shut, now), shut);
  // Another page still has it open, or has it dismissed: the dismissal counts.
  assert.equal(O.keepOwn(box, South.route, shut).own.alerts[0].dismissed.clockKind, 'real');
  assert.equal(F.openAlerts(O.keepOwn(box, South.route, one).own).length, 0);
  // A new misfit brings it back, also when its fix is from before the dismissed one.
  for (const min of [80, 20]) {
    const more = { ...s, own: shut, fixes: { 'own-1': [...s.fixes['own-1'], { ...fallen, time: iso(min) }].sort((a, b) => Date.parse(a.time) - Date.parse(b.time)) } }, two = raise(more, 90);
    assert.equal(F.openAlerts(two)[0].fixTime, iso(min)); assert.equal(two.log.length, 3);
    assert.equal(F.openAlerts(O.keepOwn(box, South.route, two).own).length, 1);
    O.keepOwn(box, South.route, shut);
    box.d = {}; O.keepOwn(box, South.route, shut);
  }
});

test('a new person does not get the track of one taken out', () => {
  assert.equal(O.newId({ members: [] }, { 'own-1': [fallen] }), 'own-2');
  assert.equal(O.newId({ members: [] }), 'own-1');
});

test('a later, larger misfit is not hidden by a small one: the largest and the latest are kept, and both logged', () => {
  const at2 = (min, d) => fixAt(South, min, upper.x, upper.y, upperM + d), s = team(South, climb(South, [at2(30, -700), at2(40, -1600), at2(50, -900)]));
  const one = raise(s, 31), two = raise({ ...s, own: one }, 41), three = raise({ ...s, own: two }, 51), a = F.openAlerts(three)[0];
  assert.equal(F.openAlerts(one)[0].fixTime, iso(30));
  assert.deepEqual([F.openAlerts(three).length, a.fixTime, a.latest.fixTime, a.keys.length], [1, iso(40), iso(50), 3]);
  assert.equal(two.log.length, 2); assert.equal(three.log.length, 2);
  const all = raise(s, 60);
  assert.equal(all.log.length, 1); assert.match(all.log[0].text, /Fix 2027-05-20 06:25 NPT.*The latest that does not fit: fix 2027-05-20 06:35 NPT/);
});

test('no earlier fix fits, a full log, and a person taken out', () => {
  const s = team(South, [fallen]), one = raise(s, 40, true);
  assert.match(one.log[0].text, /No earlier fix fits\./); assert.equal(one.log[0].clockKind, 'real');
  const full = F.raiseAlerts(s.own, { team: s.team, fixesOf: (t) => s.fixes[t.id], route: South.route, origin: South.origin, placement: South.placement, offRouteThresholdKm: 1, clock: { now: iso(40), real: false, wall: iso(40) }, tz, maxLog: 0 });
  assert.equal(full.log.length, 0); assert.equal(F.openAlerts(full)[0].notLogged, true, 'the alert does not depend on the log');
  assert.equal(O.keepOwn(null, South.route, one).own.alerts.length, 1);
  const box = { getItem: () => null, setItem() {} };
  assert.equal(O.keepOwn(box, South.route, one, { people: new Set(['own-2']) }).own.alerts.length, 0);
});

test('the sample team of every route never raises one, at any time of its day', () => {
  for (const q of all) {
    const s = buildSampleScenario(q.route, q.peak);
    for (const list of Object.values(s.fixes)) for (const placement of [q.placement, null]) {
      assert.deepEqual(T.misfitsOf(L.withholdSampleFixes(list, q.route, placement).fixes, q.route, { origin: q.origin, placement, offRouteThresholdKm: 1 }), [], q.route.id);
    }
  }
});
