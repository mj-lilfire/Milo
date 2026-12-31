// Two faults an independent look found last: a real fall that cleared itself, and a test that took the place of a real SOS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from '../app/views/live-logic.js';
import * as O from '../app/own-team.js';
import * as F from '../app/fit-alerts.js';
import * as B from '../app/alertbar.js';

const M = 60000, H = 60 * M, start = Date.parse('2027-05-18T04:00:00Z'), iso = (ms) => new Date(ms).toISOString(), tz = { label: 'UTC', utcOffsetMinutes: 0 }, team = [{ id: 'own-1', name: 'Anna' }];
const r = JSON.parse(readFileSync(new URL('../data/routes/everest-south-col.json', import.meta.url), 'utf8')), hm = (t) => t.slice(11, 16), at = (m) => ({ now: iso(start + m * M), real: true, wall: iso(start + m * M) });
const full = (t) => `${{ 16: 'SUN', 17: 'MON', 18: 'TUE', 19: 'WED' }[t.slice(8, 10)]} ${t.slice(8, 10)} ${hm(t)} UTC`;
// ---------- drops ----------
const drop = (h, more = {}) => ({ kind: 'drop', fromTime: iso(start - h * H - 10 * M), toTime: iso(start - h * H), fromM: 5844, toM: 5432, dropM: 412, minutes: 10, after: 'moving', movedAt: iso(start - h * H + 40 * M), confirmed: true, ...more });
const raise = (own, drops, m = 0, more = {}) => F.raiseDrops(own, { team, dropsOf: () => drops, importedOf: () => iso(start + m * M), newestOf: () => iso(start + m * M), baseM: 5364, clock: at(m), tz, ...more });
const open = (own) => F.openAlerts(own), reload = (own) => O.checkOwn({ ...O.emptyOwn(), ...own, alerts: JSON.parse(JSON.stringify(own.alerts)) }, r);
const bar = (own, more = {}) => B.noticesOf({ sos: open(own).map((alert) => ({ routeId: 'x', routeName: null, alert, label: alert.name })), routeId: 'x', when: full, at: hm, nowMs: start, ...more });

test('D1. a fall that ends 65 m above base camp stays an alert when they are carried away, and is raised by a file loaded later', () => {
  const lying = raise(O.emptyOwn(), [drop(0.5, { after: 'still', movedAt: null })]), carried = raise(lying, [drop(0.5)], 60);
  assert.equal(open(lying).length, 1); assert.equal(open(carried).length, 1); assert.doesNotMatch(carried.log.map((e) => e.text).join(), /set aside|base camp/i);
  assert.equal(open(raise(O.emptyOwn(), [drop(3)])).length, 1);
});
test('D1. what the version before set aside by itself is open again', () => {
  const own = raise(O.emptyOwn(), [drop(3, { toM: 7000, fromM: 7412 })]); assert.equal(open(reload({ ...own, alerts: own.alerts.map((a) => ({ ...a, dismissed: { at: iso(start), clockKind: 'real', by: 'tool' } })) })).length, 1);
});
test('D1. drops of more than 24 hours ago are one low box for a person, dismissed at once, and stay dismissed in later files', () => {
  const three = [drop(40), drop(33), drop(26)], own = raise(O.emptyOwn(), three), still = [{ id: 's', label: 's', text: 'Not moving', brief: 'not moving' }];
  assert.equal(open(own).length, 3); assert.equal(own.log.length, 1); assert.equal(raise(own, three), own);
  const list = bar(own, { still }); assert.deepEqual(list.map((n) => n.kind), ['still', 'earlier']); assert.equal(list[1].lead, 'Anna'); assert.equal(list[1].rest, '3 earlier drops, the latest MON 17 412 m in 10 min.');
  const group = F.earlierGroup(own.alerts, 'own-1'); assert.equal(group.drops.length, 3);
  const shut = F.dismissAlert(own, F.alertKey(group), 'Anna', { clock: at(5), tz }); assert.equal(open(shut).length, 0); assert.match(shut.log.at(-1).text, /^Dismissed at .*: the 3 earlier drops of Anna, the latest /); assert.equal(shut.log.length, 2);
  assert.equal(open(raise(reload(shut), three, 600)).length, 0); assert.equal(open(raise(shut, [...three, drop(25)], 600)).length, 1, 'a new one is new');
  assert.equal(open(F.restoreAlert(shut, F.alertKey(group), 'Anna', { clock: at(6), tz })).length, 3); assert.equal(open(raise(shut, [drop(40), drop(33), drop(26, { after: 'still', movedAt: null })], 600)).length, 1, 'worse than it was');
});
test('D1. they do not withhold the arrival; an alert that is open never becomes one of them', () => {
  const own = raise(O.emptyOwn(), [drop(26)]), young = raise(O.emptyOwn(), [drop(3)]), grown = raise(young, [drop(3)], 60 * 48);
  assert.equal(F.withholds(own.alerts[0]), false); assert.equal(F.withholds(young.alerts[0]), true);
  assert.equal(open(grown).length, 1); assert.equal(bar(grown)[0].kind, 'drop'); assert.equal(F.earlierGroup(grown.alerts, 'own-1'), null);
  const worse = raise(own, [drop(26, { movedAt: iso(start - 20 * H) })], 60); assert.equal(bar(worse)[0].kind, 'drop', 'they lay for longer than was known');
});
// ---------- lying still now ----------
const wob = (i, k) => Math.sin(i * k) * 0.00005, place = r.waypoints.find((w) => w.id === 'c2');
/** Fell 430 m so many hours ago near Camp 2, crawled 150 m within the hour, and has not moved since, but for the last hours given. */
const crawled = (hours, goesOn = 0) => {
  const t0 = start - hours * H, one = (ms, east, up, i) => ({ time: iso(ms), lat: place.lat + wob(i, 2.3), lon: place.lon + (east / 98.3) + wob(i, 1.7), elevM: place.altM.typical + up + Math.sin(i * 1.3) * 8, inEmergency: false, validGpsFix: true, userSupplied: true });
  return [...Array.from({ length: 12 }, (_, i) => one(t0 - (12 - i) * 10 * M, 0.45, 430 - (11 - i) * 15, i)), ...Array.from({ length: hours * 6 }, (_, i) => one(t0 + i * 10 * M, 0.25 - Math.min(0.15, Math.max(0, i - 1) * 0.03) + Math.max(0, i - (hours - goesOn) * 6) * 0.03, Math.max(0, i - (hours - goesOn) * 6) * 15, i))];
};
const found = (fixes, own = O.emptyOwn(), m = 0) => { const now = start + m * M; return raise(own, L.dropsOf(fixes, now), m); };
test('a drop of 40 hours ago is no earlier one while the person lies still now: a full alert, with how long, first in rank, also near a camp', () => {
  const own = found(crawled(40)), a = open(own)[0]; assert.equal(open(own).length, 1); assert.equal(a.old, false); assert.equal(F.isTop(a), true); assert.equal(F.alertRank(a, start), 1); assert.equal(F.withholds(a), true);
  assert.match(bar(own)[0].rest, /^Dropped 4\d\d m in 10 minutes, .*\. Little or no movement since (SUN|MON) 1[67] \d\d:\d\d UTC \(3\d h( \d+ min)?\)\.$/); assert.match(own.log[0].text, /Little or no movement since/); assert.deepEqual(reload(own).alerts, own.alerts);
  assert.equal(open(found(crawled(40, 3)))[0].old, true, 'who is moving now has a low box');
  assert.equal(F.isTop(open(found(crawled(5)))[0]), true, 'the same within a day');
});
test('dismissed, it is not raised again for the same rest, or for the next one', () => {
  const all = crawled(60), upTo = (h) => all.filter((f) => Date.parse(f.time) <= start - 60 * H + h * H); let own = found(upTo(30), O.emptyOwn(), -30 * 60);
  own = F.dismissAlert(own, F.alertKey(open(own)[0]), 'Anna', { clock: at(-30 * 60 + 1), tz });
  for (const h of [31, 36, 48, 59]) { own = found(upTo(h), own, (h - 60) * 60); assert.equal(open(own).length, 0, `${h} h`); }
});
test('a low box that is open becomes a full alert when the person lies still; of several drops only the latest does', () => {
  const low = found(crawled(40, 3)), later = found(crawled(40), low); assert.equal(open(low)[0].old, true); assert.equal(open(later).length, 1); assert.equal(open(later)[0].old, false);
  const two = L.dropsOf([...crawled(40).slice(0, 12).map((f) => ({ ...f, time: iso(Date.parse(f.time) - 60 * H) })), ...crawled(100).slice(12, 30), ...crawled(40)], start).filter((d) => d.kind === 'drop'); assert.ok(two.length >= 2); assert.equal(two.filter((d) => d.restSince).length, 1); assert.ok(two.at(-1).restSince);
});
// ---------- SOS ----------
const NO = { 'In Emergency': 'False' }, pm = (m, d) => `<Placemark>${m === null ? '' : `<TimeStamp><when>${iso(start + m * M)}</when></TimeStamp>`}<ExtendedData>${Object.entries({ ...NO, ...d }).map(([k, v]) => `<Data name="${k}"><value>${v}</value></Data>`).join('')}</ExtendedData><Point><coordinates>86.93,27.97,6700</coordinates></Point></Placemark>`;
const report = (...e) => L.parseTrackerText(`<kml>${e.join('')}</kml>`).report, load = (...e) => F.raiseSos(O.emptyOwn(), { team, reportOf: () => ({ ...report(...e), imported: '1' }), clock: at(60), tz });
const S = { Event: 'SOS', Text: 'two buried' }, TEST = { Event: 'SOS Test' }, OFF = { Event: 'SOS cancelled' }, FLAG = { 'In Emergency': 'True', Text: 'two buried' };
test('D2. a test never attaches to a real SOS: before it, after it, in the same minute or days later', () => {
  for (const [name, list, flags] of [['before', [pm(0, TEST), pm(30, S)], 1], ['after', [pm(0, S), pm(5, TEST)], 1], ['same minute, test first', [pm(0, TEST), pm(0, S)], 1], ['same minute, SOS first', [pm(0, S), pm(0, TEST)], 1], ['two days later', [pm(0, FLAG), pm(2880, TEST)], 1], ['between', [pm(0, FLAG), pm(10, TEST), pm(20, FLAG)], 2], ['in one entry', [pm(0, { ...FLAG, ...TEST })], 1], ['SOS without a time', [pm(null, S), pm(5, TEST)], 1]]) {
    const own = load(...list), real = open(own).filter((a) => !F.isMention(a)); assert.equal(real.length, flags, name); assert.ok(real.every((a) => !a.ended && a.text === 'two buried'), name); assert.equal(open(own).filter(F.isCalledOff).length, 1, name);
    const lines = bar(own); assert.deepEqual(lines.map((n) => n.kind), ['sos', 'over'], name); assert.match(lines[0].rest, /two buried/); assert.doesNotMatch(lines[0].rest, /test/i, name); assert.match(lines[1].rest, /^At .* the file says \u201cSOS Test\u201d/);
  }
});
test('D2. only a cancellation with a time after it attaches', () => {
  for (const w of ['cancelled', 'canceled', 'cleared', 'ended', 'closed', 'resolved']) assert.equal(report(pm(0, S), pm(9, { Event: `SOS ${w}` })).flags.map((f) => f.ended?.words).join(), `SOS ${w}`);
  for (const list of [[pm(0, S), pm(null, OFF)], [pm(0, OFF), pm(10, S)], [pm(0, S), pm(9, { Event: 'SOS deactivated' })]]) assert.deepEqual(report(...list).flags.map((f) => [Boolean(f.mention), Boolean(f.ended)]).sort(), [[false, false], [true, true]]);
});
const REAL = ['SOS cancellation rejected', 'SOS cancel denied', 'SOS cancel request pending', 'SOS no longer cancelled', 'SOS cancelled by mistake, need help', 'SOS sent from test device', 'SOS activated during test', 'SOS practice run gone wrong', 'SOS closed the crevasse', 'SOS we cleared the ridge but he fell', 'not a test: SOS', 'SOS, test failed', 'SOS uncancelled', 'SOS - end of rope, falling', 'SOS from Everest over', 'SOS not cancelled', 'SOS was not a drill', 'Emergency: weather cleared, injured', 'SOS CANCELED - false alarm'];
test('D2. anything but a whole "SOS cancelled" and the like is a flag', () => {
  for (const x of REAL) { const f = report(pm(0, { Event: x })).flags; assert.equal(f.length, 1, x); assert.ok(!f[0].mention && !f[0].ended, x); }
  for (const x of ['SOS we cleared the ridge but he fell', 'SOS this is no test', 'SOS cancel my dinner, broken leg', 'Mayday mayday stand down', 'sos. end of oxygen']) { const f = report(pm(0, { Text: x })).flags; assert.ok(f.length === 1 && !f[0].mention && !f[0].ended, x); }
});
test('D2. these whole values call it off, in any case and punctuation', () => {
  for (const x of ['SOS cancelled', 'SOS CANCELED.', 'S.O.S. cleared', 'Emergency ended', 'sos closed', 'Emergency resolved', 'SOS deactivated', 'SOS-Test', 'SOS test message', 'SOS cancelled by user', 'SOS cancelled by device', 'SOS message cancelled']) { const f = report(pm(0, { Event: x })).flags; assert.ok(f.length === 1 && f[0].mention && f[0].ended, x); }
});
test('D2. the entry that calls it off is quoted, with its message, in the bar, the box and the log, on phones too', () => {
  const own = load(pm(5, S), pm(15, { ...OFF, Text: 'all fine, sorry' })), a = open(own)[0], said = '\u201cSOS cancelled\u201d, \u201call fine, sorry\u201d';
  assert.deepEqual(a.ended, { time: iso(start + 15 * M), words: 'SOS cancelled', text: 'all fine, sorry', kind: 'cancelled' }); assert.equal(open(own).length, 1);
  assert.equal(bar(own)[0].rest, `SOS sent TUE 18 04:05 UTC \u201ctwo buried\u201d; at 04:15 the file says ${said}. Event: SOS. The emergency field says False.`);
  assert.equal(B.briefly(bar(own))[0].rest, `SOS sent 04:05 \u201ctwo buried\u201d; at 04:15 the file says ${said}`);
  assert.equal(F.endedWords(a, full), `At TUE 18 04:15 UTC the file says ${said}. That does not end this alert.`); assert.ok(own.log[0].text.includes(said));
  assert.deepEqual(reload(own).alerts, own.alerts);
  const alone = bar(load(pm(15, { ...TEST, Text: 'please ignore' })))[0]; assert.equal(alone.rest, 'At TUE 18 04:15 UTC the file says \u201cSOS Test\u201d, \u201cplease ignore\u201d.');
});
test('D2. on a phone too a test has its own line, never within that of the SOS', () => {
  assert.deepEqual(B.briefly(bar(load(pm(0, S), pm(5, TEST)))).map((n) => [n.kind, n.lead, n.rest]), [['sos', 'Anna', 'SOS 04:00 \u201ctwo buried\u201d'], ['over', 'Anna', 'At 04:05 the file says \u201cSOS Test\u201d']]);
});
test('D2. a cancellation whose field is still True leaves the SOS its own message, and has its own quoted', () => {
  const [f, ...more] = report(pm(0, FLAG), pm(20, { ...OFF, 'In Emergency': 'True', Text: 'all fine, sorry' }), pm(30, FLAG)).flags; assert.equal(more.length, 1); assert.equal(f.text, 'two buried'); assert.deepEqual([f.ended.words, f.ended.text], ['SOS cancelled', 'all fine, sorry']);
  assert.match(bar(load(pm(0, FLAG), pm(20, { ...OFF, 'In Emergency': 'True' })))[0].rest, /^SOS sent TUE 18 04:00 UTC \u201ctwo buried\u201d; at 04:20 the file says \u201cSOS cancelled\u201d\.$/);
});
test('D2. a cancelled SOS before a new one keeps the words of its cancellation', () => {
  assert.match(bar(load(pm(0, S), pm(20, OFF), pm(30, S)))[0].rest, /^SOS in the file at TUE 18 04:30 UTC.* Also SOS sent 04:00 \u201ctwo buried\u201d; at 04:20 the file says \u201cSOS cancelled\u201d\.$/);
});
test('D2. on a phone the message comes before the words of the file', () => {
  assert.deepEqual(B.briefly(bar(load(pm(0, { Event: 'SOS cancellation rejected', Text: 'two buried' })))).map((n) => n.rest), ['SOS 04:00 \u201ctwo buried\u201d; Event: SOS cancellation rejected']);
});
test('D2. a test that the version before had put on a real SOS is taken off it', () => {
  const own = load(pm(0, S)), back = reload({ ...own, alerts: own.alerts.map((a) => ({ ...a, ended: { time: iso(start + 5 * M), words: 'Event: SOS Test', kind: 'marked as a test' } })) }); assert.equal(back.alerts[0].ended ?? null, null);
});
test('a check-in that is no emergency and a contact that was changed are no flags; with more to them they are', () => {
  for (const x of ['Non-emergency check-in', 'Emergency contact updated', 'Emergency contact changed', 'SOS contact changed', 'No SOS']) assert.equal(report(pm(0, { Event: x })).flags.length, 0, x);
  assert.equal(report(pm(0, { Event: 'Emergency contact updated, SOS sent' })).flags[0]?.mention, null);
});
test('a team resting at a camp: who has lain longest is said', () => {
  const q = (id, h) => ({ id, label: id, text: 't', brief: 'b', minutes: h * 60, camp: { id: 'c4', name: 'Camp 4' } });
  const hurt = B.noticesOf({ sos: [{ routeId: 'x', routeName: null, label: 'Bela', alert: { ...drop(10), member: 'Bela', id: 'b', imported: '', dismissed: null } }], still: [q('Anna', 13), q('Carl', 39), q('Bela', 13)], routeId: 'x', when: full, nowMs: start });
  assert.deepEqual(hurt.map((n) => n.lead), ['Bela', 'Bela', '2 people at Camp 4'], 'who has an open alert is not counted among those who rest');
  assert.equal(B.noticesOf({ sos: [], still: [q('Anna', 13), q('Carl', 39), q('Bela', 13)], routeId: 'x', when: full, nowMs: start })[0].rest, 'not moving for 12 h or more: Anna, Carl, Bela; longest: Carl 39 h.');
});
