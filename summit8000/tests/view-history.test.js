import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as H from '../app/views/history-logic.js';
import { readShowNames, SHOW_NAMES_KEY } from '../app/views/replay-logic.js';
import { loadGlo30Terrain } from './helpers/terrain-files.js';

const data = (id) => JSON.parse(readFileSync(new URL(`../data/history/${id}.json`, import.meta.url), 'utf8'));
const ids = Object.keys(data('index').peaks), everest = data('everest');

test('dates in words', () => {
  assert.equal(H.dateText('1953-05-29'), '29 May 1953');
  assert.equal(H.dateText('1980-05'), 'May 1980');
  assert.equal(H.dateText('1982'), '1982');
  assert.equal(H.dateText(null), 'Date not given');
  assert.equal(H.dateText('1998-09/1998-10'), 'September 1998 to October 1998');
  for (const id of ids) for (const t of data(id).timeline) assert.doesNotMatch(H.dateText(t.date), /\d{4}-\d\d\b/);
});

test('a party is named, cut with the number left out, or counted', () => {
  assert.equal(H.partyText([['A B', 'UK'], ['C D']]), 'A B and C D');
  assert.equal(H.partyText([['A B', 'UK'], ['C D']], { nations: true }), 'A B (UK) and C D');
  assert.equal(H.partyText([['A'], ['B'], ['C'], ['D'], ['E'], ['F']]), 'A, B, C and 3 more');
  assert.equal(H.partyText([['', 'Poland'], ['', 'Poland']]), '2 climbers (Poland)');
  assert.equal(H.partyText([['']]), '1 climber');
  assert.equal(H.partyText([]), null);
});

test('filters: status, season, style and text', () => {
  const r = everest.routes;
  assert.equal(H.filterRoutes(r).length, r.length);
  assert.equal(H.filterRoutes(r, { status: 'attempted' }).length, r.filter((x) => x.status === 'attempted').length);
  assert.ok(H.filterRoutes(r, { status: 'disputed' }).some((x) => /North Col - North Ridge/.test(x.name)), 'a climbed route with a disputed first ascent is found under Disputed');
  assert.ok(H.filterRoutes(r, { season: 'winter' }).every((x) => JSON.stringify(x).includes('"key":"winter"')));
  assert.equal(H.filterRoutes(r, { q: 'karnicar' }).length, H.filterRoutes(r, { q: 'Karni\u010dar' }).length, 'marks on letters do not matter');
  assert.ok(H.filterRoutes(r, { q: 'hornbein 1963' }).length >= 1);
  assert.equal(H.filterRoutes(r, { q: 'zzzz' }).length, 0);
  for (const id of ids) { const all = data(id).routes; assert.equal(H.groupRoutes(all).reduce((n, g) => n + g.routes.length, 0), all.length); }
});

test('style filters part the dated ascents with nothing lost', () => {
  for (const id of ids) {
    const rs = data(id).routes, hit = new Set(H.STYLE_FILTERS.flatMap(([v]) => H.filterRoutes(rs, { style: v })));
    assert.equal(hit.size, rs.filter((r) => r.fa || r.down).length, id);
  }
});

test('the status line adds up to the number of routes', () => {
  for (const id of ids) {
    const rs = data(id).routes, sum = (H.statusSummary(rs).match(/\d+/g) ?? []).reduce((n, x) => n + Number(x), 0);
    assert.equal(sum, rs.length, id);
    for (const r of rs) assert.ok(H.STATUS_LABELS[r.status], r.status);
  }
});

test('the season picture counts every first ascent once', () => {
  for (const id of ids) {
    const rs = data(id).routes, g = H.seasonGrid(rs), inGrid = g.byMonth.reduce((a, b) => a + b, 0);
    assert.equal(g.total, rs.filter((r) => r.fa).length);
    assert.equal(inGrid + g.noMonth, g.total, id);
    assert.equal(Object.values(g.seasons).reduce((a, b) => a + b, 0) + g.noSeason, g.total, id);
  }
});

test('the timeline keeps order and count under every kind', () => {
  for (const id of ids) {
    const t = data(id).timeline;
    assert.equal(H.kindCounts(t).reduce((n, [, k]) => n + k, 0), t.length, id);
    const years = H.timelineDecades(t).flatMap((d) => d.items).map((x) => Number(H.yearOf(x.date) ?? 9999));
    assert.equal(years.length, t.length);
    assert.deepEqual(years, [...years].sort((a, b) => a - b), id);
  }
});

test('a grade of a part or an angle is never shown as the grade', () => {
  for (const id of ids) for (const r of data(id).routes) if (r.grade) {
    const t = H.gradeText(r);
    if (r.scope === 'whole') assert.match(t, /^Grade \S/); else assert.doesNotMatch(t, /^Grade /);
    assert.ok(t.length < 45, t);
  }
});

test('source titles name the site and page', () => {
  assert.deepEqual(H.sourceTitle('https://en.wikipedia.org/wiki/Norton_Couloir'), { site: 'Wikipedia', page: 'Norton Couloir' });
  assert.equal(H.sourceTitle('https://www.8000ers.com/cms/download.html?func=startdown&id=215').page, 'table 215');
  for (const id of ids) for (const u of data(id).urls) assert.ok(H.sourceTitle(u).site);
});

test('the names setting is the one Replay keeps, and picks the one file that is fetched', async () => {
  assert.equal(H.readShowNames, readShowNames);
  assert.equal(readShowNames({ getItem: (k) => (k === SHOW_NAMES_KEY ? '0' : null) }), false);
  const asked = [], get = (names) => async (u) => { asked.push(u); return { ok: true, json: async () => ({ v: 1, peakId: 'k2', names, routes: [] }) }; };
  await H.loadHistory(get(false), '/d/', 'k2', false);
  await H.loadHistory(get(true), '/d/', 'k2', true);
  await H.loadHistory(get(true), '/d/', 'k2', true);
  assert.deepEqual(asked, ['/d/history/unnamed/k2.json', '/d/history/k2.json']);
  await assert.rejects(H.loadHistory(get(true), '/d/', '../x', true));
  await assert.rejects(H.loadHistory(get(true), '/e/', 'k2', false), /expected form/, 'a file with names is refused while names are hidden');
});

test('the relief behind the panels has a value for every point', () => {
  const { shades } = H.reliefShades(loadGlo30Terrain('k2'), 60, 40, 13);
  assert.equal(shades.length, 2400);
  assert.ok(shades.every((v) => v >= 0 && v <= 1.5));
  assert.ok(new Set(shades).size > 500);
});
