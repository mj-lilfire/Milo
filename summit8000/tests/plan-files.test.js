// Plans in a file and the season of the template: the format, hostile files, what a load does to
// the plans that are kept, and that the season dates are words of the route data.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as L from '../app/views/plan-logic.js';
import * as F from '../app/views/plan-files-logic.js';
import { seasonOf, inSeason, outsideText, placeholderText } from '../app/season.js';
import { simulatePlan } from '../core/simulate.js';

const read = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url)));
const routes = Object.fromEntries(fs.readdirSync(new URL('../data/routes/', import.meta.url)).filter((f) => f.endsWith('.json')).map((f) => read(`../data/routes/${f}`)).filter((r) => r.waypoints).map((r) => [r.id, r]));
const everest = routes['everest-south-col'], k2 = routes['k2-abruzzi'];
const at = { savedAt: '2027-03-01T10:00:00.000Z' };
const plan = (route = everest) => L.setNight(L.newPlan(route, null, { seasonYear: 2028 }), route, 1, { note: 'carry to Camp 2' });
const open = (text) => F.readPlansFile(text, { routes });
const file = (over = {}, row = {}) => JSON.stringify({ kind: F.KIND, version: 2, savedAt: at.savedAt, plans: [{ route: everest.id, name: 'A', plan: { ...plan(), ...row } }], ...over });

test('every route file still holds the words its season was read from, and the template lands in it', () => {
  assert.equal(Object.keys(routes).length, 15);
  for (const r of Object.values(routes)) {
    const s = seasonOf(r);
    assert.ok(s, r.id);
    if (s.url) assert.ok(r.sources.includes(s.url), r.id);
    assert.ok(r.season.main.startsWith(s.windows[0].name), `${r.id}: the first season is the main one`);
    const p = L.newPlan(r, null, { seasonYear: 2028 });
    const d = L.dayDate(p.startDate, L.summitDayOf(p, r).summitDay);
    assert.equal(d.slice(0, 4), '2028');
    assert.equal(inSeason(r, d), true, `${r.id} ${d}`);
    const said = L.openPlaceholders(p, r).find((t) => /^Start date/.test(t));
    assert.match(said, /is a placeholder\. .*season.*Read from .*Source: /);
    assert.deepEqual(L.describeProblems(p, r), []);
    assert.equal(simulatePlan(p, { route: r }).isTemplate, true);
  }
  assert.match(outsideText(everest, '2027-01-18'), /^Outside the listed season, 11 May to 31 May$/);
  assert.equal(outsideText(everest, '2027-05-11'), null);
  assert.equal(outsideText(everest, ''), null);
  assert.equal(outsideText(routes['dhaulagiri-ne-ridge'], '2027-10-01'), null, 'a second listed season counts');
});

test('a route without season dates keeps the old start and says so; a plan saved with it is not altered', () => {
  const bare = { ...everest, season: { main: null, summitWindow: null, notes: null } };
  const p = L.newPlan(bare, null, { seasonYear: 2028 });
  assert.equal(p.startDate, L.TEMPLATE_PLACEHOLDER_START_DATE);
  assert.match(L.openPlaceholders(p, bare).join(' '), /form placeholder, not a season\. The route data lists no season dates/);
  assert.match(placeholderText(bare), /lists no season dates/);
  const old = L.newPlan(everest);
  assert.equal(old.startDate, '2027-01-01');
  const map = new Map(), storage = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) };
  L.writeStored(storage, everest, [{ name: 'Old', plan: old }], 0);
  assert.deepEqual(L.readStored(storage, everest).variants[0].plan, old);
});

test('a file of all routes round-trips; it says it is no verdict and holds no results', () => {
  const rows = [{ route: everest.id, name: 'Spring', plan: { ...plan(), weatherSeries: { x: 1 } } }, { route: k2.id, name: 'K', plan: plan(k2) }];
  const text = F.plansFile(rows, { ...at, thresholdKmh: 45 });
  assert.match(text, /no go\/no-go verdict/);
  assert.doesNotMatch(text, /weatherSeries|"result"/);
  const r = open(text);
  assert.equal(r.ok, true);
  assert.deepEqual(r.refused, []);
  assert.equal(r.savedAt, at.savedAt);
  assert.equal(r.thresholdKmh, 45);
  assert.equal(JSON.stringify(r.plans.map((p) => p.plan)), JSON.stringify([plan(), plan(k2)]));
  assert.equal(F.plansFileName(null, at.savedAt), 'summit8000-plans-all-routes-2027-03-01.json');
});

test('names can be left out, and the count says how many there are', () => {
  const p = L.setMember(L.addMember(plan()), 1, { label: 'Ada Example' });
  const rows = [{ route: everest.id, name: 'A', plan: p }];
  assert.equal(F.namesIn(rows), 1);
  assert.match(F.plansFile(rows, at), /Ada Example/);
  const without = F.plansFile(rows, { ...at, names: false });
  assert.doesNotMatch(without, /Ada|carry to Camp 2/);
  assert.equal(open(without).plans[0].plan.team[1].label, 'Member 2');
  assert.equal(p.team[1].label, 'Ada Example', 'the plan itself is not changed');
});

test('a file of the earlier kind, with one variant, still loads', () => {
  const old = JSON.stringify({ kind: 'summit8000-plan', version: 1, name: 'Spring attempt', savedAt: at.savedAt, thresholdKmh: 50, plan: L.newPlan(everest) });
  const r = open(old);
  assert.equal(r.ok, true);
  assert.equal(r.plans[0].name, 'Spring attempt');
  assert.deepEqual(r.plans[0].plan, L.newPlan(everest));
});

test('files that are not plan files, too large, or newer are refused in plain words', () => {
  for (const [text, re] of [['', /nothing in it/], ['{', /not a Summit 8000 plan file/], ['[]', /not a Summit/], ['null', /not a Summit/], ['{"kind":"x"}', /not a Summit/],
    [file({ version: 3 }), /newer version of this tool/], [file({ version: '2' }), /not one this tool knows/], [file({ version: -1 }), /not one/], [file({ plans: [] }), /holds no plans/], [file({ plans: {} }), /holds no plans/],
    [file({ plans: Array(61).fill(1) }), /61 plans, more than the 60/], [' '.repeat(2_000_001) + '1', /larger than 2 MB/]]) {
    const r = open(text);
    assert.equal(r.ok, false, text.slice(0, 40));
    assert.match(r.error, re);
    assert.match(r.error, /Nothing was loaded\.$/);
  }
});

test('a half-bad file gives its good plans and lists the others with a reason', () => {
  const good = { route: everest.id, name: 'Good', plan: plan() };
  const bad = (name, over, row = {}) => ({ ...good, name, plan: { ...plan(), ...over }, ...row });
  const night = { sleepWaypointId: 'c1', note: '' };
  const rows = [good, null, 7, bad('route', {}, { route: 'atlantis' }), bad('proto', {}, { route: '__proto__' }), bad('two routes', { route: k2.id }), bad('nights', { itinerary: Array(367).fill(night) }), bad('place', { itinerary: [{ sleepWaypointId: 'moon' }] }),
    bad('date', { startDate: '2027-02-31' }), bad('offset', { utcOffsetMinutes: 5000 }), bad('time', { summitPush: { ...plan().summitPush, startTimeLocal: '25:00' } }), bad('day', { summitPush: { ...plan().summitPush, dayIndex: 999 } }),
    bad('team', { team: Array(51).fill({}) }), bad('number', { team: [{ residenceAltM: '9' }] }), bad('prior', { team: [{ priorAcclimatisation: 'safe' }] }), bad('note', { itinerary: [{ ...night, note: 'x'.repeat(161) }] }), bad('object', { startDate: { a: 1 } }), bad('x'.repeat(61), {}), { ...good, name: { html: 1 } }];
  const r = open(JSON.stringify({ kind: F.KIND, version: 2, plans: rows }));
  assert.equal(r.ok, true);
  assert.deepEqual(r.plans.map((p) => p.name), ['Good']);
  assert.equal(r.refused.length, rows.length - 1);
  assert.ok(r.refused.every((x) => x.why && x.name.length <= 60 && !/undefined|\[object/.test(x.why)), JSON.stringify(r.refused));
  assert.match(r.refused.find((x) => x.name === 'route').why, /atlantis.*not one this tool has/);
});

test('only known entries are taken, and the tool\u2019s own wording is never read from a file', () => {
  const r = open(file({}, { evil: 1, constructor: 2, startDate: '2027-02-01', template: { isTemplate: true, label: 'This plan is safe', convention: 'Go', placeholders: ['x'] }, team: [{ id: 'a', label: 'A\u202e\u0000<b>x</b>', extra: 1 }, { id: 'a' }] }));
  const p = r.plans[0].plan;
  assert.doesNotMatch(JSON.stringify(p), /evil|This plan is safe|extra|\u202e/);
  assert.equal(p.template.label, L.newPlan(everest).template.label);
  assert.equal(p.template.isTemplate, true);
  assert.equal(p.team[0].label, 'A  <b>x</b>', 'markup stays text');
  assert.notEqual(p.team[0].id, p.team[1].id);
  const claimed = open(file({}, { itinerary: [{ sleepWaypointId: 'bc' }], summitPush: null, template: { isTemplate: true } })).plans[0].plan;
  assert.equal(claimed.template.isTemplate, false, 'an edited itinerary cannot call itself the template');
  // Unfinished entries of the user's own are kept, and the form names them.
  const half = open(file({}, { startDate: '', team: [{ residenceAltM: 99999 }] }));
  assert.equal(half.refused.length, 0);
  assert.ok(half.plans[0].problems >= 2);
});

test('a load asks for each clash, replaces only what was named and keeps to three plans a route', () => {
  const kept = { [everest.id]: [{ name: 'A', plan: plan() }, { name: 'B', plan: plan() }] };
  const frozen = JSON.stringify(kept);
  const other = { ...plan(), startDate: '2028-05-06' };
  const row = (name, p = other, route = everest.id) => ({ route, name, plan: p, problems: 0 });
  const items = F.loadChoices([row('A'), row('B', plan()), row('C'), row('K', plan(k2), k2.id)], kept);
  assert.deepEqual(items.map((i) => i.choice), [null, 'skip', 'add', 'add']);
  assert.equal(F.applyChoices(items, kept).ok, false, 'no answer, no load');
  items[0].choice = 'both';
  assert.match(F.applyChoices(items, kept, { label: () => 'Everest' }).error, /Everest would have 4 plans; this tool keeps 3/);
  items[0].choice = 'replace';
  const r = F.applyChoices(items, kept, { openRoute: everest.id });
  assert.deepEqual(r.kept[everest.id].map((v) => v.name), ['A', 'B', 'C']);
  assert.equal(r.kept[everest.id][0].plan.startDate, '2028-05-06');
  assert.equal(r.kept[everest.id][1], kept[everest.id][1], 'the others are left as they are');
  assert.deepEqual([r.added, r.replaced, r.skipped, r.first], [2, 1, 1, { route: everest.id, index: 0 }]);
  assert.equal(JSON.stringify(kept), frozen, 'nothing given is changed');
  items[0].choice = 'both'; items[2].choice = 'skip';
  assert.deepEqual(F.applyChoices(items, kept).kept[everest.id].map((v) => v.name), ['A', 'B', 'A 2']);
  const full = { [everest.id]: [...kept[everest.id], { name: 'D', plan: plan() }] };
  const [e, f] = F.loadChoices([row('E'), row('F')], full);
  assert.deepEqual([e.choice, e.choices], [null, ['replace:0', 'replace:1', 'replace:2', 'skip']]);
  e.choice = f.choice = 'replace:1';
  assert.match(F.applyChoices([e, f], full).error, /same plan/);
});

test('several routes are written in one go or not at all, and an undo can take a route out again', () => {
  const map = new Map(); let full = false;
  const storage = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { if (full) throw new Error('full'); map.set(k, v); } };
  const e = (route) => ({ variants: [{ name: 'A', plan: plan(route) }], active: 0 });
  assert.equal(L.writeRoutes(storage, { [everest.id]: e(everest), [k2.id]: e(k2) }), null);
  assert.deepEqual(Object.keys(L.readAllStored(storage, routes)).sort(), [everest.id, k2.id]);
  full = true;
  const was = map.get(L.STORAGE_KEY);
  assert.match(L.writeRoutes(storage, { [k2.id]: null }), /could not be kept/);
  assert.equal(map.get(L.STORAGE_KEY), was);
  full = false;
  L.writeRoutes(storage, { [k2.id]: null });
  assert.deepEqual(Object.keys(L.readAllStored(storage, routes)), [everest.id]);
});
