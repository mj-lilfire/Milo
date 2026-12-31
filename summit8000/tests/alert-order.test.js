// What comes first among alerts, what is said of somebody who lies still or is on another mountain, and which words are an emergency.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from '../app/views/live-logic.js';
import * as O from '../app/own-team.js';
import * as F from '../app/fit-alerts.js';
import * as B from '../app/alertbar.js';
import { buildSampleScenario } from '../app/scenario.js';

const J = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const peaks = J('data/peaks.json'), r = J('data/routes/everest-south-col.json'), peak = peaks.find((p) => p.id === r.peakId);
const M = 60000, H = 60 * M, start = Date.parse('2027-05-20T00:00:00Z'), iso = (ms) => new Date(ms).toISOString(), tz = { utcOffsetMinutes: 345, label: 'NPT' };
const at = (pos) => { const i = Math.min(Math.floor(pos), r.waypoints.length - 2), f = pos - i, a = r.waypoints[i], b = r.waypoints[i + 1]; return { lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f, elevM: a.altM.typical + (b.altM.typical - a.altM.typical) * f }; };
const idx = (id) => r.waypoints.findIndex((w) => w.id === id), wob = (i, k) => Math.sin(i * k) * 0.00004;
const fix = (ms, p, i = 0) => ({ time: iso(ms), lat: p.lat + wob(i, 2.3), lon: p.lon + wob(i, 1.7), elevM: p.elevM + Math.sin(i * 1.3) * 8, inEmergency: false, validGpsFix: true, userSupplied: true });
const scenario = (more = {}) => { const s = buildSampleScenario(r, peak); return O.withOwn(s, O.checkOwn({ removed: s.team.map((t) => t.id), log: [], push: null, members: [{ id: 'own-1', number: 1, name: 'Anna', role: '', replaces: null, status: 'climbing', holdingAt: null, oxygen: null, ...more }] }, r), r); };
const view = (fixes, when, more, alerts) => { const s = scenario(more), sc = L.withImportedFixes(alerts ? O.withOwn(s, { ...s.own, alerts }, r) : s, 'own-1', fixes); return L.teamView({ scenario: sc, route: r, peak, now: iso(when) })[0]; };
const clock = (t) => iso(Date.parse(t) + 345 * M).slice(11, 16), when = (t) => `THU 20 ${clock(t)} NPT`;
const sos = (member, more = {}) => ({ kind: 'sos', member, name: member, id: member, imported: '', count: 1, mention: null, time: iso(start), lastTime: iso(start), event: 'SOS', text: 'avalanche, two buried', placed: true, lat: 28, lon: 87, dismissed: null, ...more });
const drop = (member, more = {}) => ({ kind: 'drop', member, name: member, id: member, imported: '', fromTime: iso(start), toTime: iso(start + 6 * M), fromM: 7000, toM: 6588, dropM: 412, minutes: 6, after: 'still', confirmed: true, dismissed: null, ...more });
const put = (list, more = {}) => B.noticesOf({ sos: list.map((alert) => ({ routeId: 'x', routeName: null, alert, label: alert.member })), routeId: 'x', when, at: clock, nowMs: start + H, ...more });

test('the order: flag, drop with no movement after it, other drop, hours without movement, then words, low reading, misfit, off the route, not drawn', () => {
  const late = iso(start + 50 * M), words = (m) => sos(m, { mention: 'Text: emergency tent is dry', event: null, time: late, lastTime: late });
  const list = put([words('a'), words('b'), words('c'), drop('d', { after: 'moving', toTime: late }), words('e'), drop('f'), sos('g')], {
    still: [{ id: 's', label: 's', text: 'Not moving since 05:45 (26 h)', brief: 'not moving' }], watch: [{ id: 'w', label: 'w', reading: drop('w') }], off: [{ id: 'o', label: 'o', text: '4.3 km off', brief: '4.3 km off' }],
    fits: [{ label: 'm', alert: { member: 'm', fixTime: late, altM: 7000, byM: -1200, by: 'section' } }], missing: [{ id: 'z', label: 'z', why: 'no fix' }] });
  assert.deepEqual(list.map((n) => [n.kind, n.member]), [['sos', 'g'], ['drop', 'f'], ['drop', 'd'], ['still', 's'], ['mention', 'a'], ['watch', 'w'], ['fit', 'm'], ['off', 'o'], ['missing', 'z']]);
  assert.equal(list[0].rest, 'Emergency flag at THU 20 05:45 NPT: \u201cavalanche, two buried\u201d.');
  assert.equal(list[1].rest, 'Dropped 412 m in 6 minutes, 05:45 to 05:51 NPT, THU 20. Little or no movement since.');
  assert.equal(list[4].lead, 'Messages that mention an emergency (4): a, b, c, e');
  assert.ok(!list.some((n) => /more/.test(`${n.lead} ${n.rest}`)));
});
test('within one person the flag stands before later words, and no flag is left out', () => {
  const list = put([sos('a', { id: '2', mention: 'Text: Rescue on the way?', time: iso(start + 50 * M) }), sos('a'), sos('a', { id: '3', time: iso(start - H) })]);
  assert.deepEqual(list.map((n) => n.kind), ['sos', 'mention']); assert.match(list[0].rest, /two buried.*Also 04:45\.$/);
  const v = view([fix(start, at(5))], start, {}, [sos('own-1', { id: '2', mention: 'Text: x', time: iso(start + H) }), drop('own-1'), sos('own-1')].map((a) => ({ ...a, raisedAt: iso(start) })));
  assert.equal(v.alarm, 'emergency flag');
});
test('ten people with a flag have ten lines; on a small screen each person has one short line', () => {
  const ten = Array.from({ length: 10 }, (_, i) => sos(`p${i}`)); assert.equal(put(ten).length, 10);
  const few = B.briefly(put([sos('a'), drop('a'), drop('b'), sos('c', { mention: 'Text: x' })], { still: [{ id: 'b', label: 'b', text: 't', brief: 'not moving since 05:45 (4 h)' }] }));
  assert.deepEqual(few.map((n) => [n.lead, n.rest]), [['a', 'SOS flag 05:45: \u201cavalanche, two buried\u201d; dropped 412 m, 05:51, little or no movement since'], ['b', 'Dropped 412 m, 05:51, little or no movement since; not moving since 05:45 (4 h)'], ['Message that mentions an emergency: c', '\u201cText: x\u201d at THU 20 05:45 NPT.']]);
  assert.equal(B.scrollWords(put(ten)), '10 people: scroll');
});
test('a message in the bar is no longer than about 60 characters', () => {
  assert.equal(F.messageOf({ event: 'SOS', text: null }), null); assert.equal(F.messageOf({ event: 'Fell into crevasse', text: '' }), 'Fell into crevasse');
  const long = F.messageOf({ text: 'We are at the foot of the couloir and one of us has a broken leg, please send somebody', event: 'SOS' }); assert.ok(long.length <= 61 && long.endsWith('\u2026'), long);
});
test('two times on one day name the day once', () => {
  assert.equal(F.spanWords('TUE 18 15:00 NPT', 'TUE 18 15:06 NPT'), '15:00 to 15:06 NPT, TUE 18'); assert.equal(F.spanWords('15:00', '15:06'), '15:00 to 15:06');
  assert.equal(F.spanWords('TUE 18 23:58 NPT', 'WED 19 00:04 NPT'), 'TUE 18 23:58 NPT to WED 19 00:04 NPT');
});

const lying = (pos, minutes, step = 10) => { const p = at(pos), n = Math.round(minutes / step), climb = Array.from({ length: 12 }, (_, i) => fix(start - (12 - i) * 10 * M, { ...at(pos - (12 - i) / 40) }, i)); return [...climb, ...Array.from({ length: n + 1 }, (_, i) => fix(start + i * step * M, p, i))]; };
test('lying still: from 2 h it is said with the full time, not at a camp, not while holding; above 7,000 m at a camp from 12 h', () => {
  const between = idx('c4') + 0.5, said = (pos, h, more) => { const v = view(lying(pos, h * 60), start + h * H, more); return v.longStill && L.longStillWords(v.longStill, clock, start + h * H); };
  assert.equal(said(between, 1.5), null);
  assert.match(said(between, 3), /^(Not moving|Little or no movement) since 05:[2-5]5 \(3 h.*\)$/);
  assert.equal(said(between, 3, { status: 'holding', holdingAt: 'c4' }), null);
  assert.equal(said(idx('c2'), 3.5), null); assert.equal(said(idx('c4'), 3.5), null, 'a rest at the highest camp');
  assert.equal(L.longStillWords({ since: iso(start), last: iso(start + 26 * H), minutes: 26 * 60, sure: true, atLeast: false, gapMinutes: 0 }, clock, start + 26 * H), 'Not moving since 05:45 (26 h)');
  assert.equal(L.longStillWords({ since: iso(start), last: iso(start + 8 * H), minutes: 8 * 60, sure: false, atLeast: true, gapMinutes: 190 }, clock, start + 10 * H), 'Little or no movement since at least 05:45 (8 h, of which 3 h 10 min without fixes, to the last fix at 13:45)');
});
test('another mountain is asked about at once, with its name, and a camp of the route is not', () => {
  const k2 = peaks.find((p) => p.id === 'k2'), v = view([fix(start, { lat: k2.lat + 0.01, lon: k2.lon, elevM: 7000 })], start);
  assert.match(L.offRouteQuestion(v, peak, peaks), /^1,\d{3} km off the route line: is this the right mountain\? Nearer to K2 \(1\.1 km\) than to Everest \(1,\d{3} km\)\.$/);
  assert.equal(L.offRouteQuestion(view([fix(start, at(4))], start), peak, peaks), null);
  for (const p of peaks) for (const id of p.routes) { // a camp the drawn line leaves out is no other mountain
    const route = J(`data/routes/${id}.json`), s = buildSampleScenario(route, p), who = s.team[0].id;
    for (const w of route.waypoints.filter((q) => ['camp', 'basecamp'].includes(q.kind) && q.lat !== null)) {
      const q = L.teamView({ scenario: L.withImportedFixes(s, who, [fix(start, { lat: w.lat, lon: w.lon, elevM: w.altM.typical ?? 6000 })]), route, peak: p, now: iso(start) }).find((x) => x.id === who);
      assert.equal(L.offRouteQuestion(q, p, peaks), null, `${id} ${w.id}`);
    }
  }
});
test('after a flag or a drop nothing that was reached is said; after its dismissal it is', () => {
  const top = r.waypoints.length - 1, list = Array.from({ length: 13 }, (_, i) => fix(start + i * 10 * M, at(top - 1 + i / 12), i));
  const plain = view(list, start + 2 * H), base = { raisedAt: iso(start), changed: '' };
  const push = { turnaroundAt: iso(start + 9 * H), startAt: iso(start), startPlace: 'c4', target: 'summit', plannedHours: 2, place: 'anywhere', setBy: '', setAt: null };
  const see = (alerts) => { const s = scenario(), own = O.checkOwn({ ...s.own, push, alerts: alerts.map((a) => ({ ...base, ...a })) }, r), sc = L.withImportedFixes(O.withOwn(buildSampleScenario(r, peak), own, r), 'own-1', list); return L.teamView({ scenario: sc, route: r, peak, now: iso(start + 2 * H) })[0]; };
  assert.ok(plain && see([]).reached);
  for (const a of [sos('own-1'), drop('own-1'), drop('own-1', { after: 'moving' })]) { const v = see([a]); assert.equal(v.reached, null); assert.equal(v.near, null); assert.equal(v.noProjection.code, 'alarm'); assert.equal(v.projection, null); }
  assert.ok(see([drop('own-1', { dismissed: { at: iso(start), clockKind: 'scenario' } })]).reached);
});

test('a dismissed drop comes back only when it is worse: nobody has moved since, or it went on down; a new one is new', () => {
  const by = (h) => ({ clock: { now: iso(start + h * H), real: false, wall: iso(start + h * H) }, tz }), d = (more) => { const { member, name, id, imported, dismissed, ...q } = drop('x', more); return q; };
  const raise = (own, drops, h) => F.raiseDrops(own, { team: [{ id: 'own-1', name: 'Anna' }], dropsOf: () => drops, importedOf: () => iso(start + h * H), ...by(h) });
  const shut = (after) => { const own = raise(scenario().own, [d({ after })], 1); return F.dismissAlert(own, F.alertKey(own.alerts[0]), 'Anna', by(2)); }, open = (own) => F.openAlerts(own).length;
  for (const [was, now, n] of [['moving', 'moving', 0], ['unknown', 'moving', 0], ['still', 'moving', 0], ['still', 'still', 0], ['moving', 'unknown', 0], ['moving', 'still', 1], ['unknown', 'still', 1]]) assert.equal(open(raise(shut(was), [d({ after: now })], 3)), n, `${was} -> ${now}`);
  assert.ok(F.openAlerts(raise(shut('moving'), [d()], 3))[0].before);
  assert.equal(open(raise(shut('moving'), [d({ after: 'moving', dropM: 900, toM: 6100 })], 3)), 1, 'it went on down');
  assert.equal(open(raise(shut('moving'), [d({ after: 'moving' }), d({ after: 'moving', fromTime: iso(start + 5 * H), toTime: iso(start + 5.1 * H) })], 6)), 1);
  // Two pages: one dismissed it, the other has it open from a later file.
  const a = shut('moving'), b = raise(scenario().own, [d({ after: 'moving' })], 1.5), worse = raise(scenario().own, [d()], 1.5);
  for (const [x, y] of [[a, b], [b, a]]) assert.equal(open({ alerts: F.mergeAlerts(x.alerts, y.alerts) }), 0);
  for (const [x, y] of [[a, worse], [worse, a]]) assert.equal(open({ alerts: F.mergeAlerts(x.alerts, y.alerts) }), 1);
});
test('who lay still for more than 2 hours after an old drop and was then moved stays an alert, with that said', () => {
  const d = (h) => ({ kind: 'drop', fromTime: iso(start - 10 * M), toTime: iso(start), fromM: 7000, toM: 6588, dropM: 412, minutes: 10, after: 'moving', movedAt: h === null ? null : iso(start + h * H), confirmed: true }), newest = iso(start + 90 * H);
  assert.deepEqual([1, 2, 2.5, 5, null].map((h) => F.isEarlier(d(h), newest)), [true, true, false, false, false]);
  assert.equal(F.afterWords(d(5), clock), 'Moved again 10:45.'); assert.equal(F.afterWords(d(1), clock), 'Movement since 06:45.');
  assert.equal(F.dropFacts({ ...d(1), parts: [1, 2, 3, 4] }, clock), 'From 7,000 m to 6,588 m, 05:35 to 05:45, in 4 parts.');
});
test('near base camp counts for 2 km and 200 m in height, near a higher camp for 500 m and 150 m', () => {
  const bc = r.waypoints.find((w) => w.kind === 'basecamp'), c1 = r.waypoints.find((w) => w.id === 'c1'), off = (w, km, up) => ({ lat: w.lat, lon: w.lon - km / 98.3, elevM: w.altM.typical + up });
  const said = (p) => { const n = 24; return view(Array.from({ length: n }, (_, i) => fix(start + i * 10 * M, p, i)), start + n * 10 * M).longStill !== null; };
  assert.deepEqual([said(off(bc, 1.9, 0)), said(off(bc, 2.2, 0)), said(off(bc, 1.5, 180)), said(off(bc, 1.5, 230))], [false, true, false, true]);
  assert.deepEqual([said(off(c1, 0.4, 0)), said(off(c1, 0.7, 0))], [false, true]);
});
test('a drop of more than 24 hours ago after which they moved stands below hours without movement', () => {
  const still = [{ id: 's', label: 's', text: 'Not moving', brief: 'not moving' }], kinds = (h, after = 'moving') => put([drop('d', { after, movedAt: null })], { still, nowMs: start + h * H }).map((n) => n.kind);
  assert.deepEqual(kinds(23), ['drop', 'still']); assert.deepEqual(kinds(25), ['still', 'drop']); assert.deepEqual(kinds(25, 'still'), ['drop', 'still'], 'nobody moved after it');
});
test('a drop that ended at or below base camp and was followed by movement is quiet, however long the rest was', () => {
  const d = (toM, after = 'moving') => ({ kind: 'drop', fromTime: iso(start - 40 * M), toTime: iso(start), fromM: toM + 3000, toM, dropM: 3000, minutes: 40, after, movedAt: after === 'moving' ? iso(start + 28 * H) : null, confirmed: true }), by = { clock: { now: iso(start + 30 * H), real: false, wall: iso(start + 30 * H) }, tz };
  const raise = (own, drops) => F.raiseDrops(own, { team: [{ id: 'own-1', name: 'Anna' }], dropsOf: () => drops, importedOf: () => iso(start), newestOf: () => iso(start + 30 * H), baseM: 5364, ...by });
  assert.equal(F.openAlerts(raise(scenario().own, [d(5400)])).length, 0); assert.equal(F.openAlerts(raise(scenario().own, [d(1350)])).length, 0); assert.equal(F.openAlerts(raise(scenario().own, [d(5800)])).length, 1); assert.equal(F.openAlerts(raise(scenario().own, [d(5400, 'still')])).length, 1);
  // One that was open before they moved is set aside by the tool, which says so; brought back, it stays.
  const open = raise(scenario().own, [d(5400, 'still')]), aside = raise(open, [d(5400)]); assert.equal(F.openAlerts(aside).length, 0); assert.match(aside.log.at(-1).text, /set aside by the tool: .* ended at or below base camp and they moved on after it/i);
  assert.equal(raise(aside, [d(5400)]), aside); const back = F.restoreAlert(aside, F.alertKey(aside.alerts[0]), 'Anna', by); assert.equal(F.openAlerts(raise(back, [d(5400)])).length, 1);
  assert.equal(F.openAlerts(O.checkOwn({ ...back, alerts: JSON.parse(JSON.stringify(back.alerts)) }, r)).length, 1); assert.equal(raise(O.checkOwn({ ...back, alerts: JSON.parse(JSON.stringify(back.alerts)) }, r), [d(5400)]).alerts[0].dismissed, null);
  assert.equal(F.openAlerts({ alerts: F.mergeAlerts(open.alerts, aside.alerts) }).length, 0);
});
test('people at one camp for 12 hours or more are one line, without a call to check', () => {
  const at4 = (id) => ({ id, label: id, text: `Not moving since 05:45 (13 h)`, brief: 'not moving', camp: { id: 'c4', name: 'Camp 4' } });
  const list = put([], { still: [at4('Anna'), at4('Bela'), { id: 'Dora', label: 'Dora', text: 'Not moving since 05:45 (4 h)', brief: 'not moving' }, at4('Cira')] });
  assert.deepEqual(list.map((n) => [n.lead, n.rest, n.say]), [['Dora', 'Not moving since 05:45 (4 h).', 'Check with the climber.'], ['3 people at Camp 4', 'not moving for 12 h or more: Anna, Bela, Cira.', '']]);
  assert.equal(B.briefly(list).length, 2); assert.equal(B.scrollWords(list), '4 people: scroll'); assert.equal(put([], { still: [at4('Anna')] })[0].say, '');
});
test('before the planned start the row and the table have the same: no arrival away from a camp, an arrival at one', () => {
  const push = { turnaroundAt: iso(start + 20 * H), startAt: iso(start + 6 * H), startPlace: 'c4', target: 'summit', plannedHours: 10, place: 'anywhere', setBy: '', setAt: null };
  const see = (pos, h) => { const s = scenario(), own = O.checkOwn({ ...s.own, push }, r); return L.teamView({ scenario: L.withImportedFixes(O.withOwn(buildSampleScenario(r, peak), own, r), 'own-1', lying(pos, h * 60)), route: r, peak, now: iso(start + h * H) })[0]; };
  const away = see(idx('c4') + 0.5, 4); assert.ok(away.longStill); assert.equal(away.projection, null); assert.equal(away.noProjection.code, 'stopped');
  assert.ok(see(idx('c4'), 4).projection?.ascentProjection);
});
test('a tracker with one fix an hour is called so, not a time without fixes', () => {
  const p = at(idx('c4') + 0.5), v = view(Array.from({ length: 27 }, (_, i) => fix(start + i * H, p, i)), start + 26 * H); assert.match(L.longStillWords(v.longStill, clock, start + 26 * H), /\((25|26) h( \d+ min)?, one fix an hour\)$/);
});
test('two drops that a later file joins into one stay dismissed', () => {
  const by = { clock: { now: iso(start + H), real: false, wall: iso(start + H) }, tz }, one = (from, to, m) => ({ kind: 'drop', fromTime: iso(start + from * M), toTime: iso(start + to * M), fromM: 7000, toM: 7000 - m, dropM: m, minutes: to - from, after: 'moving', confirmed: true });
  const raise = (own, drops) => F.raiseDrops(own, { team: [{ id: 'own-1', name: 'Anna' }], dropsOf: () => drops, importedOf: () => iso(start), ...by });
  let own = raise(scenario().own, [one(0, 10, 500), one(12, 22, 600)]); assert.equal(F.openAlerts(own).length, 2);
  for (const a of own.alerts) own = F.dismissAlert(own, F.alertKey(a), 'Anna', by);
  assert.equal(F.openAlerts(raise(own, [{ ...one(0, 22, 1100), parts: [1, 2] }])).length, 0);
});

test('words of an emergency: what is denied is quiet, what is not is a mention, never a flag', () => {
  const said = (x) => { const f = L.parseTrackerText(`<kml><Placemark><TimeStamp><when>${iso(start)}</when></TimeStamp><ExtendedData><Data name="Text"><value>${x}</value></Data><Data name="In Emergency"><value>False</value></Data></ExtendedData><Point><coordinates>86.93,27.97,6700</coordinates></Point></Placemark></kml>`).report.flags; assert.ok(f.every((q) => q.mention)); return f.length; };
  for (const x of ['All OK, no emergency', 'This is not an SOS', 'no rescue needed', 'No need for rescue', 'Not an emergency, just late', 'We don\u2019t need help', 'No avalanches', 'No emergency or SOS']) assert.equal(said(x), 0, x);
  for (const x of ['I fell', 'he is unconscious', 'not breathing', 'please send a helicopter', 'send heli', 'CPR ongoing', 'bleeding badly', 'out of oxygen', 'Need evacuation now', 'cannot move', 'can\u2019t move', 'Fell, broken leg', 'arm is broken', 'HAPE', 'signs of HACE', 'Avalanche', 'We need help', 'No emergency. SOS sent', 'No rescue has come', 'no, SOS', 'not good need help', 'No movement, broken leg', 'no SOS answer', 'without oxygen, HACE']) assert.equal(said(x), 1, x);
});
