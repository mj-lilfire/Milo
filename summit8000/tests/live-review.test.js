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
const raised = async (sc, when = now, own = sc.own, imported = '2027-05-20T09:00:00.000Z') => (await import('../app/fit-alerts.js')).raiseSos(own, { team: sc.team, reportOf: (t) => sc.trackerFiles[t.id] && { ...sc.trackerFiles[t.id], imported }, clock: { now: iso(when), real: false, wall: iso(when) }, tz: { utcOffsetMinutes: 345, label: 'NPT' } });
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
  assert.ok(!/^No SOS flag/.test(v.tracker.noFlagNote ?? ''), 'and the row does not say there is none');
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
    assert.match(own.log[0].text, on ? /does not say whether a flag is on/ : /says the flag is off/);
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
  assert.equal(note(climb()), 'No SOS flag in this file. That does not mean no emergency.');
  const without = climb(); delete without[3].d['In Emergency'];
  const lostOne = climb(); delete lostOne[3].d.Latitude;
  for (const list of [without, lostOne]) assert.equal(note(list), L.NOT_SAID_NOTE ?? 'missing');
  assert.equal(live(geo()).v.tracker.noFlagNote, L.NOT_SAID_NOTE ?? 'missing');
  assert.equal(live(kml(lostOne)).v.tracker.unread, 1);
});
test('1. an SOS stays until it is dismissed: over a reload, a later file, and the person being taken out', async () => {
  const F = await import('../app/fit-alerts.js'), { sc } = live(lost['without a position']()), own = await raised(sc);
  const box = { d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = v; } };
  O.keepOwn(box, r, own);
  const back = O.readOwn(box, r).own;
  assert.equal(F.openAlerts(back).length, 1); assert.equal(back.alerts[0].text, 'broken leg');
  const later = L.parseTrackerText(kml(climb())), sc2 = L.withImportedFixes({ ...sc, own: back }, 'own-1', later.fixes, later.report);
  assert.equal(F.openAlerts(await raised(sc2, now, back)).length, 1);
  assert.equal(F.openAlerts(O.keepOwn(box, r, { ...back, members: [] }, { people: new Set() }).own).length, 1);
  assert.notEqual(O.newId({ ...back, members: [] }), 'own-1', 'and nobody new takes it over');
  const by = { clock: { now: iso(now), real: false, wall: iso(now + H) }, tz: { utcOffsetMinutes: 345, label: 'NPT' } }, key = F.alertKey(back.alerts[0]);
  const shut = F.dismissAlert(back, key, 'Anna', by);
  assert.equal(F.openAlerts(shut).length, 0); assert.match(shut.log.at(-1).text, /^Dismissed at 2027-05-20 05:00:00 UTC: the emergency flag of Anna, 2027-05-20 09:44 NPT\.$/);
  assert.equal(await raised(sc, now, shut), shut, 'the same file does not raise it again');
  assert.equal(F.openAlerts(await raised(sc, now, shut, '2027-05-20T10:00:00.000Z')).length, 1, 'a new import does');
  const again = F.restoreAlert(shut, key, 'Anna', { ...by, clock: { ...by.clock, wall: iso(now + 2 * H) } });
  assert.equal(F.openAlerts(again).length, 1); assert.match(again.log.at(-1).text, /^Brought back/);
  assert.equal(F.openAlerts(O.keepOwn(box, r, again).own).length, 1); assert.equal(F.openAlerts(O.keepOwn(box, r, shut).own).length, 1, 'the later of two pages counts');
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
test('no movement is stated from 20 min on, from the first fix without it; a stop from 45 min; not of one fix, nor of somebody holding', () => {
  const stop = (min) => climb(25 + min / 10, (ms) => g(Math.min(ms, start + 4 * H))), at20 = live(kml(stop(20)), now + 20 * M).v;
  assert.equal(at20.stillSince, iso(now)); assert.equal(at20.stoppedSince, null); assert.equal(at20.projection.ascentProjection, true, 'still an arrival');
  assert.equal(live(kml(stop(10)), now + 10 * M).v.stillSince, null);
  assert.equal(live(kml(stop(40)), now + 40 * M).v.stillSince, iso(now));
  assert.equal(live(kml(stop(50)), now + 50 * M).v.stoppedSince, iso(now));
  assert.equal(live(kml(climb(1)), start + M).v.stillSince, null);
  const s = scenario({ members: [{ id: 'own-1', number: 1, name: 'Anna', role: '', replaces: null, status: 'holding', holdingAt: 'c4', oxygen: null }] });
  assert.equal(live(kml(stop(40)), now + 40 * M, s).v.stillSince, null);
});
const D = (d, min = 0) => ({ t: iso(now + min * M), d: { Latitude: 27.97, Longitude: 86.93, ...d } });
test('r2: words of an emergency in any field, event, status or message are shown as they stand, and never "clear" beside them', () => {
  const rep = (list) => L.parseTrackerText(kml([D({ 'In Emergency': 'False' }), ...list])).report;
  for (const [d, words] of [[{ 'Emergency State': 'Declared' }, 'Emergency State: Declared'], [{ 'In Emergency': 'Vrai' }, 'In Emergency: Vrai'], [{ Status: 'SOS pending' }, 'Status: SOS pending'], [{ 'In Emergency': 'False', Event: 'SOS initiated from device.' }, 'Event: SOS initiated from device.'],
    [{ 'In Emergency': 'False', Text: 'avalanche, need rescue' }, 'Text: avalanche, need rescue'], [{ Text: 'No emergency before. MAYDAY now' }, 'Text: No emergency before. MAYDAY now'], [{ Distress: 'yes' }, 'Distress: yes']]) {
    const q = rep([D(d, 1)]);
    assert.equal(q.flags.length, 1, words); assert.equal(/SOS/.test(words) ? q.flags[0].said : q.flags[0].mention, words); assert.equal(q.clear, false);
  }
  for (const d of [{ 'In Emergency': 'False', Text: 'no emergency. yes all ok' }, { 'In Emergency': 'False', Text: 'all well at camp' }, { 'In Emergency': 'False', SOS: 'off' }, { 'In Emergency': 'No' }]) { const q = rep([D(d, 1)]); assert.equal(q.flags.length, 0, JSON.stringify(d)); assert.equal(q.clear, true); }
  const deep = L.parseTrackerText(JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [86.93, 27.97, 6700] }, properties: { time: iso(now), device: { state: [{ code: 'DISTRESS' }] } } }] })).report;
  assert.equal(deep.flags[0].mention, 'code: DISTRESS');
});
test('contact data is no signal by itself; the words of somebody in need in it are', () => {
  const rep = (d) => L.parseTrackerText(kml([D({ 'In Emergency': 'False', ...d })])).report;
  for (const d of [{ 'Emergency Contact': 'Jane Doe +44 20 7946 0000' }, { 'Emergency contact phone': '+977 1 4411045' }, { 'Emergency Number': '112' }, { 'Emergency e-mail': 'desk@rescue.example' }, { 'Emergency contact name': 'Global Rescue' }, { 'SOS Phone 2': '1' }]) {
    const q = rep(d); assert.equal(q.flags.length, 0, JSON.stringify(d)); assert.equal(q.clear, true, JSON.stringify(d));
  }
  for (const d of [{ 'Emergency Contact': 'SOS sent to Jane Doe' }, { 'Emergency contact': 'please help' }, { 'Emergency contact notified': 'True' }, { 'Emergency contact status': 'called out' }, { 'Emergency type': 'fall' }]) {
    const q = rep(d), [[k, v]] = Object.entries(d); assert.equal(q.flags[0]?.mention, `${k}: ${v}`); assert.equal(q.clear, false);
  }
  const nested = (props) => L.parseTrackerText(JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [86.93, 27.97, 6700] }, properties: { time: iso(now), 'In Emergency': false, ...props } }] })).report.flags.length;
  assert.equal(nested({ emergencyContact: { name: 'Jane Doe', phone: '112' } }), 0); assert.equal(nested({ emergencyContact: { note: 'SOS' } }), 1);
  let broken; try { L.parseTrackerText('{"features":[{"Emergency Contact": "+44 20 7946 0000"'); } catch (err) { broken = err.report; }
  assert.equal(broken.flags.length, 0);
});
test('a signal raised again by a new import says that it was dismissed before, if it is the same to the letter', async () => {
  const F = await import('../app/fit-alerts.js'), tz = { utcOffsetMinutes: 345, label: 'NPT' }, day = '2027-05-20T', again = `${day}10:00:00.000Z`;
  const { sc } = live(lost['without a position']()), own = await raised(sc), shut = F.dismissAlert(own, F.alertKey(own.alerts[0]), 'Anna', { clock: { now: `${day}04:05:00.000Z`, real: false, wall: iso(now) }, tz });
  assert.equal(own.alerts[0].before, null);
  const next = await raised(sc, now, shut, again), a = F.openAlerts(next)[0], words = 'Dismissed before, at 09:50, for an earlier import.';
  assert.equal(F.beforeWords(a, () => '09:50'), words); assert.match(next.log.at(-1).text, /Dismissed before, at 2027-05-20 09:50 NPT, for an earlier import\./);
  assert.match(F.beforeWords(a, () => '09:50', true), /09:50 \(scenario clock\)/);
  const box = { d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = v; } };
  O.keepOwn(box, r, next); assert.equal(F.beforeWords(F.openAlerts(O.readOwn(box, r).own)[0], () => '09:50'), words, 'also after a reload');
  // The same time with other words is not the same signal.
  const other = live(kml([...climb(), { t: iso(now - M), d: { ...SOS, Text: 'second fall' } }])).sc;
  assert.equal(F.openAlerts(await raised(other, now, shut, again))[0].before, null);
});
test('r2: entries with the flag on are one signal until one says it is off; each signal is dismissed by itself', async () => {
  const F = await import('../app/fit-alerts.js'), list = climb(12).map((q, i) => ({ ...q, d: { ...q.d, 'In Emergency': [3, 4, 5, 8].includes(i) ? 'True' : 'False' } })), { q, sc } = live(kml(list), start + 3 * H);
  assert.deepEqual(q.report.flags.map((f) => [f.time, f.lastTime, f.count]), [[list[3].t, list[5].t, 3], [list[8].t, list[8].t, 1]]);
  const own = await raised(sc, start + 3 * H);
  assert.equal(F.openAlerts(own).length, 2);
  const shut = F.dismissAlert(own, F.alertKey(own.alerts[0]), 'Anna', { clock: { now: iso(now), real: false, wall: iso(now) }, tz: { utcOffsetMinutes: 345, label: 'NPT' } });
  assert.deepEqual(F.openAlerts(shut).map((a) => a.time), [list[8].t]);
});
test('r2: two pages, two alerts: both stay, whichever page writes last, and a full store is said', async () => {
  const F = await import('../app/fit-alerts.js'), one = async (m, text) => raised(live(kml([...climb(), { t: iso(now + m * M), d: { 'In Emergency': 'True', Text: text } }])).sc, now, O.emptyOwn());
  const a = await one(1, 'first'), b = await one(2, 'second');
  for (const [x, y] of [[a, b], [b, a]]) {
    const box = { d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = v; } };
    O.keepOwn(box, r, x); const both = O.keepOwn(box, r, y).own;
    assert.deepEqual(F.openAlerts(both).map((q) => q.text).sort(), ['first', 'second']); assert.equal(both.log.length, 2);
    assert.equal(F.openAlerts(O.readOwn(box, r).own).length, 2);
  }
  assert.match(O.keepOwn({ getItem: () => null, setItem() { throw new Error('quota exceeded'); } }, r, a).error, /could not be kept.*quota/);
});
test('r2: beside an emergency nobody has dismissed there is no arrival', async () => {
  const { sc } = live(lost['later than the clock']()), own = await raised(sc), v = L.teamView({ scenario: { ...sc, own }, route: r, peak, now: iso(now) })[0];
  assert.equal(v.projection, null); assert.equal(v.lastArrival, null); assert.equal(v.planDeltaMinutes, null); assert.deepEqual(v.noProjection, { code: 'alarm', text: 'emergency flag' });
});
test('r2: the arrival of before is that of the last fix before the stop, and waiting for the planned start is no stop', () => {
  const v = live(kml(climb(36, (ms) => g(Math.min(ms, now)))), now + 110 * M).v;
  assert.ok(Date.parse(v.lastArrival.time) < now, v.lastArrival.time);
  const wait = live(kml(Array.from({ length: 13 }, (_, i) => pt(start - (130 - i * 10) * M, c4))), start - 10 * M).v;
  assert.equal(wait.noProjection, null); assert.equal(wait.stillSince, null); assert.equal(wait.projection.projectedFrom, iso(start));
  const late = live(kml(Array.from({ length: 19 }, (_, i) => pt(start - (130 - i * 10) * M, c4))), start + 50 * M).v;
  assert.equal(late.stoppedSince, iso(start));
});
// ---------- drops (core/movement.js) ----------
/** A climb, then the heights given, ten minutes apart, on the place of the last fix. */
const then = (heights, n = 25) => { const c = climb(n), last = start + (n - 1) * 10 * M; return [...c, ...heights.map((h, i) => pt(last + (i + 1) * 10 * M, g(last), {}, h))]; };
const dropped = async (sc, when, own = sc.own, wall = when) => (await import('../app/fit-alerts.js')).raiseDrops(own, { team: sc.team, dropsOf: (t) => L.dropsOf(sc.fixes[t.id], when), importedOf: () => iso(start), clock: { now: iso(when), real: false, wall: iso(wall) }, tz: { utcOffsetMinutes: 345, label: 'NPT' } });
const H0 = Math.round(at(g(now)).elevM);
test('a drop: one reading is stated at once with no arrival, the next makes it an alert with no cause named', async () => {
  const F = await import('../app/fit-alerts.js'), body = kml(then([H0 - 412, H0 - 414, H0 - 411, H0 - 412])), first = live(body, now + 10 * M);
  assert.match(F.oneReadingWords(first.v.oneReading), /^Newest height 41\d m lower than 10 min before: one reading so far\.$/);
  assert.equal(first.v.projection, null); assert.equal(first.v.lastArrival, null); assert.equal(await dropped(first.sc, now + 10 * M), first.sc.own, 'not an alarm yet');
  const second = live(body, now + 20 * M), own = await dropped(second.sc, now + 20 * M), a = F.openAlerts(own)[0];
  assert.equal(a.kind, 'drop'); assert.match(F.dropWords(a), /^Dropped 41\d m in 10 minutes$/); assert.equal(own.log.length, 1);
  assert.match(own.log[0].text, /^Anna: Dropped 41\d m in 10 minutes\. From [\d,]+ m to [\d,]+ m, 09:45 to 09:55 NPT, 2027-05-20\. .* Check with the climber\.$/);
  assert.doesNotMatch(own.log[0].text, /fall|fell|ski|rope|safe/i);
  const later = await dropped(live(body, now + 40 * M).sc, now + 40 * M, own);
  assert.equal(F.openAlerts(later).length, 1); assert.equal(later.log.length, 1, 'the same one, logged once');
  assert.equal(F.openAlerts(await dropped(live(body, now + 10 * M).sc, now + 10 * M, later)).length, 1, 'the clock put back does not end it');
  const v = L.teamView({ scenario: { ...second.sc, own }, route: r, peak, now: iso(now + 20 * M) })[0];
  assert.equal(v.projection, null); assert.equal(v.lastArrival, null); assert.match(v.noProjection.text, /^dropped 41\d m in 10 minutes$/);
});
test('a drop with no movement after it stands at the top; it is kept, dismissed by itself, brought back, and not raised by a new import', async () => {
  const F = await import('../app/fit-alerts.js'), body = kml(then(Array(12).fill(H0 - 500))), { sc } = live(body, now + 120 * M), own = await dropped(sc, now + 120 * M), a = F.openAlerts(own)[0], tz = { utcOffsetMinutes: 345, label: 'NPT' }, by = (h) => ({ clock: { now: iso(now), real: false, wall: iso(now + h * H) }, tz });
  assert.equal(a.after, 'still'); assert.equal(F.isTop(a), true); assert.equal(F.isTop({ ...a, after: 'moving' }), false);
  const box = { d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = v; } };
  O.keepOwn(box, r, own); assert.deepEqual(F.openAlerts(O.readOwn(box, r).own), [a]);
  const shut = F.dismissAlert(own, F.alertKey(a), 'Anna', by(3));
  assert.match(shut.log.at(-1).text, /the drop of 500 m of Anna, 2027-05-20 09:55 NPT/); assert.equal(await dropped(sc, now + 120 * M, shut), shut);
  assert.equal(F.openAlerts(F.restoreAlert(shut, F.alertKey(a), 'Anna', by(4))).length, 1);
  const later = (drops, own2 = shut) => F.raiseDrops(own2, { team: sc.team, dropsOf: () => drops, importedOf: () => iso(now + 5 * H), ...by(5) }), same = L.dropsOf(sc.fixes['own-1'], now + 120 * M);
  assert.equal(later(same), shut, 'the same drop in a later file stays dismissed');
  assert.equal(F.openAlerts(O.keepOwn(box, r, { ...own, members: [] }, { people: new Set() }).own).length, 1, 'also of somebody taken out');
});
test('old drops after which somebody moved on are one low box and one log entry; a still or unknown one is an alert of its own', async () => {
  const F = await import('../app/fit-alerts.js'), day = 24 * H, d = (h, after = 'moving') => ({ kind: 'drop', fromTime: iso(now - h * H - 10 * M), toTime: iso(now - h * H), fromM: 7000, toM: 6588, dropM: 412, minutes: 10, after, movedAt: after === 'moving' ? iso(now - h * H + 20 * M) : null, confirmed: true });
  const sc = scenario(), put = (drops, own = sc.own, imported = iso(start)) => F.raiseDrops(own, { team: sc.team, dropsOf: () => drops, importedOf: () => imported, newestOf: () => iso(now), clock: { now: iso(now), real: false, wall: iso(now) }, tz: { utcOffsetMinutes: 345, label: 'NPT' } });
  const own = put([d(200), d(100), d(50)]);
  assert.equal(F.openAlerts(own).filter(F.withholds).length, 0); assert.equal(F.earlierGroup(own.alerts, 'own-1').drops.length, 3); assert.equal(own.log.length, 1);
  assert.match(own.log[0].text, /^Anna: 3 earlier drops, the latest 2027-05-18 412 m in 10 min\. File imported /);
  assert.equal(put([d(200), d(100), d(50), d(40)], own).log.length, 1, 'one entry for a file'); assert.equal(put([d(200)], own, iso(now)).log.length, 1, 'known already');
  assert.deepEqual([d(25), d(24), d(50, 'still'), d(50, 'unknown')].map((x) => F.openAlerts(put([x])).filter(F.withholds).length), [0, 1, 1, 1]);
  const open = put([d(10)]), later = F.raiseDrops(open, { team: sc.team, dropsOf: () => [d(10)], importedOf: () => iso(start), newestOf: () => iso(now + 2 * day), clock: { now: iso(now + 2 * day), real: false, wall: iso(now) }, tz: { utcOffsetMinutes: 345, label: 'NPT' } });
  assert.equal(F.openAlerts(later).length, 1, 'one that is open does not end by growing old');
  assert.equal(F.earlierWords([d(50)], () => 'TUE 18 MAY'), '1 earlier drop, TUE 18 MAY 412 m in 10 min');
});
test('two pages that give one drop two beginnings have one alert, and one dismissal', async () => {
  const F = await import('../app/fit-alerts.js'), sc = scenario(), tz = { utcOffsetMinutes: 345, label: 'NPT' }, d = (from, m) => ({ kind: 'drop', fromTime: iso(now + from * M), toTime: iso(now + 10 * M), fromM: 7000, toM: 7000 - m, dropM: m, minutes: 10 - from, after: 'unknown', confirmed: true });
  const page = (x, wall) => F.raiseDrops(sc.own, { team: sc.team, dropsOf: () => [x], importedOf: () => iso(start), clock: { now: iso(now + 20 * M), real: false, wall: iso(wall) }, tz });
  const a = page(d(0, 412), now), b = page(d(4, 390), now + M);
  assert.notEqual(F.alertKey(a.alerts[0]), F.alertKey(b.alerts[0]));
  for (const [x, y] of [[a, b], [b, a]]) assert.equal(F.mergeAlerts(x.alerts, y.alerts).length, 1);
  const shut = F.dismissAlert(a, F.alertKey(a.alerts[0]), 'Anna', { clock: { now: iso(now), real: false, wall: iso(now + H) }, tz });
  for (const [x, y] of [[shut, b], [b, shut]]) assert.equal(F.openAlerts({ alerts: F.mergeAlerts(x.alerts, y.alerts) }).length, 0);
  const other = page({ ...d(0, 300), fromTime: iso(now + 10 * M), toTime: iso(now + 20 * M) }, now);
  assert.equal(F.mergeAlerts(a.alerts, other.alerts).length, 2, 'one that begins where the other ends is another');
});
test('what is no alarm is stated: a loss of 150 m, an odd reading, a silence with height lost', () => {
  const v150 = live(kml(then([H0 - 150, H0 - 150])), now + 20 * M).v;
  assert.deepEqual([v150.drops.length, Math.round(v150.heightChange.changeM), v150.heightChange.minutes], [0, Math.round(H0 - 150 - at(g(now)).elevM), 10]);
  assert.equal(live(kml(then([H0 - 60, H0 - 60])), now + 20 * M).v.heightChange, null);
  const odd = live(kml(then([H0 - 900, H0, H0])), now + 30 * M).v;
  assert.deepEqual(odd.drops.map((d) => [d.kind, d.readings]), [['odd-reading', 1]]); assert.equal(odd.heightChange, null); assert.equal(odd.oneReading, null);
  const gap = live(kml([...climb(), pt(now + 90 * M, g(now), {}, H0 - 500), pt(now + 100 * M, g(now), {}, H0 - 500)]), now + 100 * M).v;
  assert.deepEqual(gap.drops.map((d) => d.kind), ['gap']);
});
test('scatter while somebody has stopped is not "moving down": the stop comes first', () => {
  const list = climb(36, (ms) => g(Math.min(ms, now))).map((q, i) => ({ ...q, d: { ...q.d, Latitude: q.d.Latitude + (i > 24 ? Math.sin(i * 2.3) * 0.00012 - 0.00006 : 0), Longitude: q.d.Longitude + (i > 24 ? Math.cos(i * 1.7) * 0.00014 : 0) } }));
  const v = live(kml(list), now + 110 * M).v;
  assert.equal(v.noProjection?.code, 'stopped'); assert.match(v.noProjection.text, /^(not moving|little or no movement) since 09:[34]5/);
});
test('the bar: what is missing from the picture, and why; the SOS first', async () => {
  const B = await import('../app/alertbar.js');
  const v = (id, more) => ({ id, label: id, entered: true, tracker: { file: {} }, position: { xKm: 0, yKm: 0, altM: 8000 }, laterFixes: null, ...more });
  const none = v('Anna', { position: { xKm: 0, yKm: 0, altM: null } }), lost = v('Bela', { position: null }), gone = v('Cira', { position: { xKm: 900, yKm: 0, altM: 8000 } }), fine = v('Dana'), sample = v('Lead', { entered: false, sample: true, position: null });
  const onTerrain = (x) => x < 20, sent = new Set(['Dana']);
  assert.deepEqual(B.notDrawn([none, fine, sample], { sent, onTerrain }).map((p) => p.why), ['tracker gives no height']);
  assert.deepEqual(B.notDrawnWords(B.notDrawn([none], { sent })), { lead: '1 person not drawn: tracker gives no height.', rest: 'Anna' });
  assert.deepEqual(B.notDrawn([none], { onTerrain }), [], 'this page draws somebody with no height on the ground');
  assert.equal(B.notDrawnWords(B.notDrawn([none, lost, gone, v('Emil')], { sent, onTerrain })).rest, 'Anna (tracker gives no height), Bela (no fix), Cira (the fix is off the terrain), Emil (the marker could not be sent)');
  const alert = (member) => ({ kind: 'sos', member, id: member, imported: '', count: 1, mention: null, time: iso(now), lastTime: iso(now), event: 'SOS', text: null, placed: false, lat: null, lon: null }), when = () => '09:45 NPT';
  const list = B.noticesOf({ sos: ['a', 'b', 'c', 'd', 'e', 'h'].map((m) => ({ routeId: 'x', routeName: m === 'b' ? 'K2' : null, alert: alert(m), label: m })), fits: [{ label: 'f', alert: { member: 'f', fixTime: iso(now), altM: 7000, byM: -1200, by: 'section' } }], missing: [{ id: 'g', label: 'g', why: 'no fix' }], routeId: 'x', when, nowMs: now });
  assert.deepEqual(list.map((n) => n.kind), ['sos', 'sos', 'sos', 'sos', 'sos', 'sos', 'fit', 'missing'], 'every one of them has a line');
  assert.equal(list[0].rest, 'Emergency flag at 09:45 NPT (without a position).'); assert.equal(list[1].lead, 'b, K2');
  assert.deepEqual(B.notDrawn([v('Neu', { tracker: { file: null }, position: null })]), [], 'nobody is missed for whom no tracker was ever loaded');
  assert.equal(list[6].rest, 'Does not fit the route: 1,200 m below this section.');
});
test('good data raises nothing: a clean track on every route, with GPS scatter and rests, and the sample team', async () => {
  const F = await import('../app/fit-alerts.js');
  const v = live(kml(climb().map((q, i) => ({ ...q, d: { ...q.d, Latitude: q.d.Latitude + Math.sin(i * 7) * 0.0001, Elevation: `${(parseFloat(q.d.Elevation) + Math.cos(i * 5) * 15).toFixed(1)} m from MSL` } }))));
  assert.equal(await raised(v.sc), v.sc.own);
  assert.deepEqual([v.v.misfit, v.v.heightOff, v.v.heightChange, v.v.oneReading, v.v.drops.filter((d) => d.kind === 'drop').length || null, v.v.stillSince, v.v.stoppedSince, v.v.near, v.v.reached, v.v.laterFixes, v.v.tracker.unread], [null, null, null, null, null, null, null, null, null, null, 0]);
  assert.equal(v.v.projection.ascentProjection, true);
  for (const p of peaks) for (const id of p.routes) {
    const route = J(`data/routes/${id}.json`), s = buildSampleScenario(route, p), t0 = Date.parse(s.now);
    for (const h of [-6, -3, -1, 0]) for (const w of L.teamView({ scenario: s, route, peak: p, now: iso(t0 + h * H) })) {
      assert.deepEqual([w.misfit, w.heightOff, w.heightChange, w.oneReading, w.drops.length || null, w.status === 'climbing' ? w.stillSince : null, w.stoppedSince, w.near, w.reached, w.laterFixes, w.tracker.noFlagNote, w.tracker.unread], [null, null, null, null, null, null, null, null, null, null, null, 0], `${id} ${w.id} ${h} h`);
    }
    assert.equal(F.raiseSos(O.emptyOwn(), { team: s.team, reportOf: () => null, clock: { now: s.now, real: false, wall: s.now }, tz: { utcOffsetMinutes: 0, label: 'UTC' } }).alerts.length, 0);
  }
});
