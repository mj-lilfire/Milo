// What an independent review of Live found, one test for each finding. Every one of them fails on 853b624.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from '../core/tracking.js';
import * as W from '../core/weather.js';
import * as L from '../app/views/live-logic.js';
import * as O from '../app/own-team.js';
import { buildSampleScenario } from '../app/scenario.js';
import { markersScene } from '../app/embed.js';

const J = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const peaks = J('data/peaks.json'), r = J('data/routes/everest-south-col.json'), peak = peaks.find((p) => p.id === r.peakId);
const M = 60000, H = 60 * M, start = Date.parse('2027-05-20T00:00:00Z'), iso = (ms) => new Date(ms).toISOString();
const c4 = r.waypoints.findIndex((w) => w.id === 'c4'), top = r.waypoints.length - 1;
const at = (pos) => { const i = Math.min(Math.floor(pos), top - 1), f = pos - i, a = r.waypoints[i], b = r.waypoints[i + 1]; return { lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f, elevM: a.altM.typical + (b.altM.typical - a.altM.typical) * f }; };
const kml = (list) => `<kml><Document>${list.map((q) => `<Placemark>${q.t ? `<TimeStamp><when>${q.t}</when></TimeStamp>` : ''}<ExtendedData>${Object.entries(q.d).map(([k, v]) => `<Data name="${k}"><value>${v}</value></Data>`).join('')}</ExtendedData></Placemark>`).join('')}</Document></kml>`;
const pt = (ms, pos, d = {}, elev = null) => { const a = at(pos); return { t: iso(ms), d: { Latitude: a.lat, Longitude: a.lon, Elevation: `${(elev ?? a.elevM).toFixed(2)} m from MSL`, 'Valid GPS Fix': 'True', 'In Emergency': 'False', ...d } }; };
const g = (ms) => c4 + ((ms - start) / (10 * H)) * (top - c4), now = start + 4 * H;
const climb = (n = 25, f = g) => Array.from({ length: n }, (_, i) => pt(start + i * 10 * M, f(start + i * 10 * M)));
const geo = (props = () => ({}), elev = (m) => m) => JSON.stringify({ type: 'FeatureCollection', features: climb().map((q, i) => { const a = at(g(start + i * 10 * M)), h = elev(a.elevM); return { type: 'Feature', geometry: { type: 'Point', coordinates: [a.lon, a.lat, ...(h === null ? [] : [h])] }, properties: { time: q.t, ...props(i) } }; }) });
const push = { turnaroundAt: iso(start + 9 * H), startAt: iso(start), startPlace: 'c4', target: 'summit', plannedHours: 10, place: 'anywhere', setBy: '', setAt: null };
const scenario = (more = {}, names = ['Anna']) => { const s = buildSampleScenario(r, peak); return O.withOwn(s, O.checkOwn({ removed: s.team.map((t) => t.id), log: [], push, members: names.map((name, i) => ({ id: `own-${i + 1}`, number: i + 1, name, role: '', replaces: null, status: 'climbing', holdingAt: null, oxygen: null })), ...more }, r), r); };
const live = (body, when = now, s = scenario()) => { const q = L.parseTrackerText(body), sc = L.withImportedFixes(s, 'own-1', q.fixes, q.report); return { q, sc, v: L.teamView({ scenario: sc, route: r, peak, now: iso(when) })[0] }; };
const raised = async (sc, when = now, own = sc.own) => (await import('../app/fit-alerts.js')).raiseSos(own, { team: sc.team, reportOf: (t) => sc.trackerFiles[t.id], clock: { now: iso(when), real: false, wall: iso(when) }, tz: { utcOffsetMinutes: 345, label: 'NPT' } });
const SOS = { 'In Emergency': 'True', Event: 'SOS', Text: 'broken leg' };

const lost = {
  'without a position': () => kml([...climb(), { t: iso(now - M), d: SOS }]),
  'at 0, 0 with no valid GPS fix': () => kml([...climb(), pt(now - M, 5, { ...SOS, Latitude: '0.0', Longitude: '0.0', 'Valid GPS Fix': 'False' })]),
  'without a readable time': () => { const q = pt(now - M, 5, SOS); delete q.t; return kml([...climb(), q]); },
  'later than the clock': () => kml([...climb(), pt(now + 3 * M, 5, SOS)]),
  'in a file that is all later than the clock': () => kml([...climb().map((q) => ({ ...q, t: iso(Date.parse(q.t) + 24 * H) })), pt(now + 24 * H, 5, SOS)]),
  'in GeoJSON': () => geo((i) => (i === 24 ? SOS : {})),
  'in GeoJSON, spelt in_emergency': () => geo((i) => (i === 24 ? { in_emergency: true, event: 'SOS', text: 'broken leg' } : {})),
  'in GeoJSON, called SOS': () => geo((i) => (i === 24 ? { SOS: 'yes', event: 'SOS', text: 'broken leg' } : {})),
};
for (const [name, body] of Object.entries(lost)) test(`1. an SOS ${name} is found, raised and logged, with its event and text`, async () => {
  const { q, sc, v } = live(body());
  assert.equal(q.report?.flags.length, 1); assert.equal(q.report.flags[0].event, 'SOS'); assert.equal(q.report.flags[0].text, 'broken leg');
  assert.ok(!/^No emergency flag/.test(v.tracker.noFlagNote ?? ''), 'and the row does not say there is none');
  const own = await raised(sc);
  assert.equal(own.alerts.length, 1); assert.equal(own.log.length, 1); assert.equal(own.log[0].enteredBy, 'tool');
  assert.match(own.log[0].text, /This file has an emergency flag/); assert.match(own.log[0].text, /Event: SOS\. Message: .broken leg/);
  assert.equal(await raised(sc, now, own), own, 'once only');
});
test('1. an SOS says what it lacks', async () => {
  const says = async (k) => (await raised(live(lost[k]()).sc)).log[0].text;
  assert.match(await says('without a position'), /\(without a position\)/);
  assert.match(await says('without a readable time'), /emergency flag \(without a readable time\)/);
  assert.match(await says('later than the clock'), /2027-05-20 09:48 NPT \(later than the clock\)/);
});
test('1. a missing or empty field does not clear an SOS on the row; an explicit false does, and the alert stays with that said', async () => {
  for (const [end, on] of [[(d) => { delete d['In Emergency']; }, true], [(d) => { d['In Emergency'] = ''; }, true], [() => {}, false]]) {
    const list = climb(); list[20].d['In Emergency'] = 'True'; list.slice(21).forEach((q) => end(q.d));
    const { sc, v } = live(kml(list));
    assert.equal(v.tracker.inEmergency, on);
    if (!on) assert.equal(v.tracker.emergencyLastFlagged, list[20].t);
    const own = await raised(sc);
    assert.equal(own.alerts[0].dismissed, null); assert.equal(own.alerts[0].newest.flag, on ? null : false);
    assert.match(own.log[0].text, on ? /does not say whether the flag is on/ : /says the flag is off/);
  }
});
test('1. an SOS in a file nothing can be imported from is still found', () => {
  for (const body of [kml([{ d: SOS }]), `{"type":"FeatureCollection","features":[{"properties":{"In Emergency": "True"},`, `<gpx><trkpt><extensions><SOS>true</SOS></extensions></trkpt></gpx>`, `${kml(climb()).slice(0, -40)}<Placemark><ExtendedData><Data name="In Emergency"><value>True</value></Data>`]) {
    let report;
    try { report = L.parseTrackerText(body).report; } catch (err) { report = err.report; }
    assert.equal(report?.flags.length, 1, body.slice(0, 60));
  }
});
test('1. "No emergency flag" is said only of a file read whole that has the field everywhere; else it does not say', () => {
  const note = (list) => live(kml(list)).v.tracker.noFlagNote;
  assert.match(note(climb()), /^No emergency flag/);
  const without = climb(); delete without[3].d['In Emergency'];
  const odd = climb(); odd[3].d['In Emergency'] = 'maybe';
  const lostOne = climb(); delete lostOne[3].d.Latitude;
  for (const list of [without, odd, lostOne]) assert.equal(note(list), L.NOT_SAID_NOTE ?? 'missing');
  assert.equal(live(geo()).v.tracker.noFlagNote, L.NOT_SAID_NOTE ?? 'missing');
  assert.equal(live(kml(odd)).v.tracker.unread, 1);
});
test('1. an SOS stays until it is dismissed: over a reload, a later file, and the person being taken out', async () => {
  const F = await import('../app/fit-alerts.js'), { sc } = live(lost['without a position']()), own = await raised(sc);
  const box = { d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = v; } };
  O.keepOwn(box, r, own);
  const back = O.readOwn(box, r).own;
  assert.equal(F.openAlerts(back).length, 1); assert.equal(back.alerts[0].flags[0].text, 'broken leg');
  const later = L.parseTrackerText(kml(climb())), sc2 = L.withImportedFixes({ ...sc, own: back }, 'own-1', later.fixes, later.report);
  assert.equal(F.openAlerts(await raised(sc2, now, back)).length, 1);
  assert.equal(F.openAlerts(O.keepOwn(box, r, { ...back, members: [] }, { people: new Set() }).own).length, 1);
  assert.notEqual(O.newId({ ...back, members: [] }), 'own-1', 'and nobody new takes it over');
  const shut = F.dismissAlert(back, 'own-1', 'Anna', { clock: { now: iso(now), real: false, wall: iso(now) }, tz: { utcOffsetMinutes: 345, label: 'NPT' }, sos: true });
  assert.equal(F.openAlerts(shut).length, 0); assert.match(shut.log.at(-1).text, /emergency flag .* was dismissed/);
  assert.equal(await raised(sc, now, shut), shut, 'the same flag does not come back');
  assert.ok(!O.ownFile(own, r, { savedAt: iso(now), names: false }).includes('broken leg'));
});

const summit = r.waypoints[top];
test('2. a fix 700 m from the summit, or one there at the wrong height or with none, is not "reached"', () => {
  for (const [dLat, dLon, h] of [[0.0063, 0, 8700], [0, 0.0071, 8700], [0.0009, 0, 8840], [0, 0, 8600]]) {
    const q = pt(now, top, { Latitude: summit.lat + dLat, Longitude: summit.lon + dLon }, h), v = live(kml([pt(start, c4), pt(start + 2 * H, 6), q])).v;
    assert.equal(v.reached, null, `${dLat}, ${dLon}, ${h}`); assert.equal(v.projection?.ascentProjection ?? false, false, 'and no arrival at the end of the line');
  }
  const bare = pt(now, top); delete bare.d.Elevation;
  const v = live(kml([pt(start, c4), pt(start + 2 * H, 6), bare])).v;
  assert.equal(v.reached, null); assert.match(v.noProjection.text, /last fix near Summit, 0 m from it on the map, no height from tracker/);
});
test('2. a touch last week, or one stray fix, is neither "reached" nor a high point to have moved down from', () => {
  const p = (ms, pos) => pt(ms, pos), lastWeek = Array.from({ length: 12 }, (_, i) => p(start - 7 * 24 * H + i * H, Math.min(top, c4 + i * 0.5)));
  const stray = climb(); stray.splice(12, 0, p(start + 115 * M, top));
  for (const list of [[...lastWeek, ...climb()], stray]) {
    const v = live(kml(list)).v;
    assert.equal(v.reached, null); assert.equal(v.projection?.ascentProjection, true, JSON.stringify(v.noProjection));
  }
  const alone = live(kml(climb())).v;
  assert.equal(live(kml([...lastWeek, ...climb()])).v.projection.expected, alone.projection.expected, 'last week does not change the pace');
});
test('2. with no planned start it says that it may be from an earlier day', () => {
  const v = live(kml([...climb(25), pt(now + 6 * H, top)]), now + 6 * H + M, scenario({ push: { ...push, startAt: null } })).v;
  assert.equal(v.reached?.anyDay, true);
});
test('3. somebody who has stopped has no arrival, and since when is said; a short rest and GPS scatter are not a stop', () => {
  const stop = (min, jitter = 0) => climb(25 + min / 10, (ms) => g(Math.min(ms, start + 4 * H))).map((q, i) => (jitter && i > 24 ? { ...q, d: { ...q.d, Latitude: q.d.Latitude + (i % 2 ? jitter : -jitter), Elevation: `${(parseFloat(q.d.Elevation) + (i % 2 ? 12 : -12)).toFixed(1)} m from MSL` } } : q));
  for (const jitter of [0, 0.0001]) {
    const v = live(kml(stop(110, jitter)), now + 110 * M).v;
    assert.equal(v.projection, null); assert.equal(v.noProjection?.code, 'stopped');
    assert.match(v.noProjection.text, /not moving since 09:45 \(1 h 50 min, to the last fix at 11:35\)/);
    assert.ok(v.lastArrival, 'what was known before the stop is kept');
  }
  assert.equal(live(kml(stop(30, 0.0001)), now + 30 * M).v.projection?.ascentProjection, true);
  assert.equal(live(kml(climb())).v.stoppedSince ?? null, null);
});
test('4. a height the tracker did not give is nobody\u2019s height: not in the row, nor for the host', () => {
  const { v } = live(geo(() => ({}), () => null));
  assert.equal(v.altitudeM, null); assert.match(v.words, /by map position only, no height from tracker/);
  assert.equal(markersScene([v], { now: iso(now) }).markers.length, 0);
});
test('4. heights in feet are noticed and not used until answered; metres are not taken for feet', () => {
  assert.equal(typeof T.looksLikeFeet, 'function');
  const ground = (lat, lon) => { let best = null; for (let p = c4; p <= top; p += 0.01) { const a = at(p), d = Math.hypot(a.lat - lat, a.lon - lon); if (!best || d < best.d) best = { d, h: a.elevM }; } return best.h; };
  const feet = L.parseTrackerText(geo(() => ({}), (m) => m / 0.3048)).fixes;
  assert.equal(T.looksLikeFeet(feet, ground), true);
  assert.ok(T.readHeightsAs(feet, null).every((f) => f.elevM === null));
  assert.ok(Math.abs(T.readHeightsAs(feet, 'feet')[0].elevM - at(c4).elevM) < 0.01);
  assert.equal(T.looksLikeFeet(L.parseTrackerText(geo()).fixes, ground), false);
  assert.equal(T.looksLikeFeet(L.parseTrackerText(kml(climb())).fixes, ground), false);
});
test('4. GeoJSON has the limits KML has, and 0 m is no height in either', () => {
  assert.ok(L.parseTrackerText(geo(() => ({}), () => 26000)).fixes.every((f) => f.elevM === null));
  assert.ok(L.parseTrackerText(geo(() => ({}), () => 0)).fixes.every((f) => f.elevM === null));
  assert.ok(L.parseTrackerText(kml(climb().map((q) => ({ ...q, d: { ...q.d, Elevation: '0.00 m from MSL' } })))).fixes.every((f) => f.elevM === null));
});
test('6. two people with one name are told apart by their number', () => {
  const views = (names) => L.teamView({ scenario: scenario({}, names), route: r, peak, now: iso(now) }).map((v) => v.label);
  assert.deepEqual(views(['Pemba Sherpa', 'pemba sherpa ', 'Anna']), ['Pemba Sherpa (1)', 'pemba sherpa (2)', 'Anna']);
});
test('7. fixes later than the clock are counted', () => {
  assert.deepEqual(live(kml(climb()), start + 2 * H + M).v.laterFixes, { count: 12, first: iso(start + 130 * M) });
  assert.equal(live(kml(climb())).v.laterFixes, null);
});
test('8. a rise from a reading in bar to one in litres is asked about', () => {
  const ox = (second) => O.checkMember({ id: 'own-1', name: 'Anna', number: 1, status: 'climbing', oxygen: { unit: 'bar', bottles: 3, sizeL: 4, fullBar: 300, flowLpm: 2, readings: [{ unit: 'bar', time: iso(now - H), bar: 100, fullLeft: 0 }, second] } }, r);
  assert.throws(() => ox({ unit: 'litres', time: iso(now), litres: 900 }), (e) => e.ask === 'added' && /rise from about 400 L \(100 bar\) to 900 L/.test(e.message));
  assert.ok(ox({ unit: 'litres', time: iso(now), litres: 300 })); assert.ok(ox({ unit: 'litres', time: iso(now), litres: 900, added: true }));
});
test('forecast: a time further than one step from any has no value, and a sample limit is not called the user\u2019s', () => {
  const hours = [0, 1, 2, 3, 12, 13].map((h) => start + h * H);
  assert.equal(L.stepIndexAt(hours, start + 3.4 * H), 3); assert.equal(L.stepIndexAt(hours, start + 11.5 * H), 4);
  assert.equal(L.stepIndexAt(hours, start + 6 * H), -1); assert.equal(L.stepIndexAt([start, start + 9 * H, start + 10 * H], start + 4 * H), -1);
  const s = buildSampleScenario(r, peak);
  // core/weather.js takes the source from the caller since its own round of fixes.
  if (W.valueIndexAt) assert.match(L.windowPeriods(s.forecast, 8848, 50, { sample: true }).result.thresholdSource, /sample/);
  assert.match(L.windowPeriods(s.forecast, 8848, 50).result.thresholdSource, /user/);
});
test('good data raises nothing: a clean track on every route, with GPS scatter and rests, and the sample team', async () => {
  const F = await import('../app/fit-alerts.js');
  const v = live(kml(climb().map((q, i) => ({ ...q, d: { ...q.d, Latitude: q.d.Latitude + Math.sin(i * 7) * 0.0001, Elevation: `${(parseFloat(q.d.Elevation) + Math.cos(i * 5) * 15).toFixed(1)} m from MSL` } }))));
  assert.equal(await raised(v.sc), v.sc.own);
  assert.deepEqual([v.v.misfit, v.v.heightJump, v.v.stoppedSince, v.v.near, v.v.reached, v.v.laterFixes, v.v.tracker.unread], [null, null, null, null, null, null, 0]);
  assert.equal(v.v.projection.ascentProjection, true);
  for (const p of peaks) for (const id of p.routes) {
    const route = J(`data/routes/${id}.json`), s = buildSampleScenario(route, p), t0 = Date.parse(s.now);
    for (const h of [-6, -3, -1, 0]) for (const w of L.teamView({ scenario: s, route, peak: p, now: iso(t0 + h * H) })) {
      assert.deepEqual([w.misfit, w.heightJump, w.stoppedSince, w.near, w.reached, w.laterFixes, w.tracker.noFlagNote, w.tracker.unread], [null, null, null, null, null, null, null, 0], `${id} ${w.id} ${h} h`);
    }
    assert.equal(F.raiseSos(O.emptyOwn(), { team: s.team, reportOf: () => null, clock: { now: s.now, real: false, wall: s.now }, tz: { utcOffsetMinutes: 0, label: 'UTC' } }).alerts.length, 0);
  }
});
