// An SOS that a tracker file gives in its event, type, status, state or alert field, and what is only a person's message.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from '../core/tracking.js';
import * as L from '../app/views/live-logic.js';
import * as O from '../app/own-team.js';
import * as F from '../app/fit-alerts.js';
import * as B from '../app/alertbar.js';

const M = 60000, start = Date.parse('2027-05-20T00:00:00Z'), iso = (ms) => new Date(ms).toISOString();
const r = JSON.parse(readFileSync(new URL('../data/routes/everest-south-col.json', import.meta.url), 'utf8'));
const entry = (i, d) => `<Placemark><TimeStamp><when>${iso(start + i * 10 * M)}</when></TimeStamp><ExtendedData>${Object.entries({ 'Valid GPS Fix': 'True', 'In Emergency': 'False', ...d }).filter(([, v]) => v !== undefined).map(([k, v]) => `<Data name="${k}"><value>${v}</value></Data>`).join('')}</ExtendedData><Point><coordinates>86.93,27.97,6700</coordinates></Point></Placemark>`;
const kml = (...list) => `<kml><Document>${list.map((d, i) => entry(i, d)).join('')}</Document></kml>`;
const geo = (...list) => JSON.stringify({ type: 'FeatureCollection', features: list.map((d, i) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [86.93, 27.97, 6700] }, properties: { time: iso(start + i * 10 * M), ...d } })) });
const flags = (body) => L.parseTrackerText(body).report.flags, when = (t) => `${iso(Date.parse(t) + 345 * M).slice(11, 16)} NPT`;
const tz = { utcOffsetMinutes: 345, label: 'NPT' }, clock = { now: iso(start + 60 * M), real: false, wall: iso(start + 60 * M) };
const raise = (body, own = O.emptyOwn(), imported = '1') => F.raiseSos(own, { team: [{ id: 'own-1', name: 'Anna' }], reportOf: () => ({ ...L.parseTrackerText(body).report, imported }), clock, tz });

for (const name of ['Event', 'Type', 'Status', 'State', 'Alert', 'Event Type', 'alert_status']) test(`"${name}: SOS" is a signal, with the flag off, empty or not there`, () => {
  const said = `${name.replace(/^./, (c) => c.toUpperCase())}: SOS`;
  for (const flag of ['False', '', undefined]) {
    const [f, ...more] = flags(kml({}, { [name]: 'SOS', 'In Emergency': flag }, {}));
    assert.equal(more.length, 0); assert.equal(f.mention, null); assert.equal(f.time, iso(start + 10 * M)); assert.equal(f.said, said);
    assert.ok(F.flagWords(f, when, start + 60 * M).endsWith(`${said}. ${flag === 'False' ? 'The emergency field says False.' : 'The emergency field says nothing.'}`), F.flagWords(f, when, start + 60 * M));
  }
  const [g] = flags(geo({}, { [name]: 'SOS', inEmergency: false })); assert.equal(g.mention, null); assert.equal(g.field, false);
});
test('in any case and punctuation, and as active, initiated, triggered or declared', () => {
  for (const x of ['sos', 'S.O.S.', 'S. O. S.', '** SOS! **', 'SOS active', 'Sos-Initiated', 'SOS_TRIGGERED', 'SOS: declared.', 'sos SOS']) assert.equal(flags(kml({ Event: x }))[0]?.mention, null, x);
});
test('a flag that is on needs no other word, and stays as it was', () => {
  const [f] = flags(kml({ Event: 'SOS', 'In Emergency': 'True' })); assert.equal(f.said ?? null, null); assert.match(F.flagWords(f, when, start + 60 * M), /^This file has an emergency flag at 05:45 NPT\.$/);
});
test('it ranks as a flag: in the bar, over a drop, with no word of a flag that is on', () => {
  const own = raise(kml({}, { Event: 'SOS initiated', Text: 'leg hurts' }, {})), a = own.alerts[0];
  assert.equal(F.isMention(a), false); assert.equal(F.alertRank(a), 0); assert.match(own.log[0].text, /^Anna: This file says SOS at .*05:55 NPT\. Event: SOS initiated\. The emergency field says False\./);
  const [n] = B.noticesOf({ sos: [{ routeId: 'x', routeName: null, alert: a, label: 'Anna' }], routeId: 'x', when, nowMs: start + 60 * M });
  assert.equal(n.kind, 'sos'); assert.equal(n.rest, 'SOS in the file at 05:55 NPT: \u201cleg hurts\u201d. Event: SOS initiated. The emergency field says False.');
  assert.doesNotMatch(F.newestSays(a, when), /flag is off/); assert.equal(raise(kml({}, { Event: 'SOS initiated', Text: 'leg hurts' }, {}), own), own, 'once only');
  assert.deepEqual(O.checkOwn({ ...own, alerts: JSON.parse(JSON.stringify(own.alerts)) }, r).alerts, own.alerts, 'kept whole over a reload');
});
test('"SOS cancelled", cleared, ended or test is said word for word beside the flag, and ends nothing', () => {
  for (const x of ['SOS cancelled', 'SOS cleared', 'SOS ended', 'SOS test', 'S.O.S. canceled']) for (const first of [{ Event: 'SOS' }, { 'In Emergency': 'True' }]) {
    const own = raise(kml({}, first, {}, { Event: x })), all = F.openAlerts(own);
    assert.equal(all.length, 1, x); assert.equal(all[0].time, iso(start + 10 * M)); assert.deepEqual(all[0].ended, { time: iso(start + 30 * M), words: `Event: ${x}` });
    assert.equal(F.endedWords(all[0], when), `At 06:15 NPT the file says \u201cEvent: ${x}\u201d. That does not end this alert.`);
    assert.match(F.flagShort(all[0], when, start + 60 * M), new RegExp(`05:55 NPT.*At 06:15 NPT: \u201cEvent: ${x.replace(/\./g, '\\.')}\u201d\\.$`));
  }
  const alone = flags(kml({}, { Event: 'SOS test' })); assert.deepEqual(alone.map((f) => f.mention), ['Event: SOS test'], 'with no flag before it: words');
  const again = flags(kml({ Event: 'SOS' }, { Event: 'SOS cancelled' }, { Event: 'SOS' })); assert.deepEqual(again.map((f) => [f.time, f.ended?.words ?? null]), [[iso(start), 'Event: SOS cancelled'], [iso(start + 20 * M), null]], 'an SOS after it is a new one');
});
test('a person\u2019s message stays words, unless the whole of it is SOS, mayday or help', () => {
  for (const k of ['Text', 'Message', 'Comment', 'Description']) {
    for (const x of ['SOS', 's.o.s.', 'Mayday!', 'HELP', 'help help', 'mayday mayday mayday']) assert.equal(flags(kml({ [k]: x }))[0]?.mention, null, `${k}: ${x}`);
    for (const x of ['SOS button cover is loose', 'SOS active', 'mayday flights were booked', 'need help']) assert.ok(flags(kml({ [k]: x }))[0]?.mention, `${k}: ${x}`);
    for (const x of ['help yourself to the soup', 'this is not an SOS', 'no help']) assert.equal(flags(kml({ [k]: x })).length, 0, `${k}: ${x}`);
  }
  assert.equal(flags(kml({}).replace('<TimeStamp>', '<description>HELP</description><TimeStamp>'))[0]?.mention, null);
});
test('other values of these fields are what they were', () => {
  for (const x of ['Tracking message received.', 'Text message received.', 'OK', 'active', 'SOS off', 'not SOS']) assert.equal(flags(kml({ Event: x })).length, 0, x);
  assert.ok(flags(kml({ Event: 'SOS contact changed' }))[0].mention);
});
test('on a whole line, at one of its positions, in the file itself, and in a file that breaks off', () => {
  const line = (p) => JSON.stringify({ type: 'Feature', geometry: { type: 'LineString', coordinates: [[86.93, 27.97, 6700], [86.931, 27.971, 6710]] }, properties: { coordTimes: [iso(start), iso(start + 10 * M)], ...p } });
  const whole = flags(line({ status: 'SOS' })); assert.deepEqual(whole.map((f) => [f.time, f.mention, f.said]), [[null, null, 'Status: SOS']]);
  assert.deepEqual(flags(line({ status: [null, 'SOS'] })).filter((f) => !f.mention).map((f) => f.time), [iso(start + 10 * M)]);
  assert.deepEqual(flags(JSON.stringify({ ...JSON.parse(geo({})), status: 'SOS' })).map((f) => f.mention), [null]);
  for (const cut of [kml({ Event: 'SOS' }).slice(0, -90).replace(/<when>[^<]*<\/when>/, ''), geo({ event: 'SOS' }).slice(0, -3)]) { let e = null; try { L.parseTrackerText(cut); } catch (x) { e = x; } assert.equal(e?.report.flags[0]?.mention, null, cut.slice(-60)); }
  assert.equal(T.parseInReachKml(kml({ Event: 'SOS' })).fixes[0].inEmergency, false, 'the field itself is given as it is');
});
