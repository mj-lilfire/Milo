// The References page's data against the files it is gathered from, and the page's logic.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildAll, pagesOf, USES, READ } from '../tools/build_references.mjs';
import * as R from '../app/views/references-logic.js';
import { LICENCE_NOTES } from '../core/weather.js';

const at = (f) => new URL(`../${f}`, import.meta.url), read = (f) => JSON.parse(fs.readFileSync(at(f), 'utf8'));
const files = (dir) => fs.readdirSync(at(dir)).filter((f) => f.endsWith('.json')).map((f) => `${dir}/${f}`);
const raw = read('data/references.json'), bare = read('data/references-unnamed.json'), full = R.unpack(raw, true), off = R.unpack(bare, false);
const key = (u) => u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/(?=$|#|\?)/, '');
const byKey = new Map(full.sources.map((s) => [key(s.url), s]));

test('both files are what the data gives today', () => {
  for (const [f, text] of Object.entries(buildAll())) assert.ok(fs.readFileSync(at(`data/${f}`), 'utf8').replace(/\r\n/g, '\n') === text, `data/${f} is out of date: run node tools/build_references.mjs`);
});

test('every address in the routes, cases and histories is in the list', () => {
  let n = 0;
  const has = (u, note) => { for (const p of pagesOf(u, note)) assert.ok(byKey.has(key(p)), u); n++; };
  for (const f of files('data/routes')) { const r = read(f); r.sources.forEach((u) => has(u)); for (const w of r.waypoints) for (const k of ['positionSource', 'positionDerived', 'positionCrossCheck']) if (w[k]?.url) has(w[k].url); }
  for (const f of files('data/history')) for (const u of read(f).urls ?? []) has(u);
  for (const f of files('data/cases')) (function walk(o) { if (o && typeof o === 'object') { if (typeof o.url === 'string') has(o.url, o.note ?? ''); Object.values(o).forEach(walk); } }(read(f)));
  for (const f of files('data/cases/names')) for (const p of read(f).people) has(p.sourceUrl);
  assert.ok(n > 3000, `${n}`);
});

test('one page is one entry, however its address is written', () => {
  assert.equal(byKey.size, full.sources.length);
  const hdb = 'https://www.himalayandatabase.com/scripts/getexprecrd.php#CHOY-924-01';
  for (const u of ['https://www.himalayandatabase.com/scripts/getexprecrd.php (POST ExpList=CHOY924011992)', 'https://www.himalayandatabase.com/scripts/getexprecrd.php#POST:ExpList=CHOY924011992', hdb]) assert.deepEqual(pagesOf(u), [hdb]);
  assert.equal(pagesOf('https://www.himalayandatabase.com/scripts/getexprecrd.php (POST ExpList=CHOY143102014; CHOY143222014)').length, 2);
  assert.deepEqual(pagesOf('https://en.wikipedia.org/w/index.php?title=Manaslu&action=raw'), pagesOf('https://en.wikipedia.org/wiki/Manaslu#History'));
  assert.deepEqual(pagesOf('https://www.8000ers.com/cms/download.html?func=startdown&id=215'), pagesOf('https://www.8000ers.com/cms/en/download.html?func=fileinfo&id=215'));
});

test('the totals are the sums of the entries', () => {
  for (const d of [full, off]) {
    const t = d.totals;
    assert.equal(t.sources, d.sources.length);
    assert.equal(t.citations, d.sources.reduce((a, s) => a + s.n, 0));
    READ.forEach((r, i) => assert.equal(t.read[i], d.sources.filter((s) => s.read === r).length));
  }
  assert.equal(full.totals.sites, new Set(full.sources.map((s) => s.site)).size);
  assert.deepEqual(full.totals, off.totals);
  const history = files('data/history').reduce((n, f) => { (function walk(o, k) { if (Array.isArray(o) && k === 's') n += o.length; else if (o && typeof o === 'object') for (const [kk, x] of Object.entries(o)) if (kk !== 'src') walk(x, kk); }(read(f))); return n; }, 0);
  const linked = full.credits.filter((c) => c.group === 'history').flatMap((c) => c.links).length;
  assert.equal(full.sources.flatMap((s) => s.uses).filter((u) => u.use === 'history').reduce((a, u) => a + u.n, 0), history + linked);
});

test('how a source was read follows the records and is not guessed', () => {
  for (const s of full.sources) for (const u of s.uses) {
    if (u.use === 'case') assert.equal(u.read, 'direct', s.url);
    if (u.use === 'physiology') assert.equal(u.read, 'extract', 'the physiology notes were written from search extracts');
  }
  const of = (u) => byKey.get(key(u)).read;
  assert.equal(of('https://www.summitclimb.com/climb/broad-peak'), 'extract');
  assert.equal(of('https://open-meteo.com/en/terms'), 'direct');
  assert.equal(of('https://www.openstreetmap.org/copyright'), 'unrecorded');
  // Read for a case, and used for physiology from an extract: both are said.
  const m = byKey.get('pmc.ncbi.nlm.nih.gov/articles/PMC7756134');
  assert.equal(m.read, 'direct');
  assert.match(R.usesText(m, full), /physiology \(\d+, search extract\)/);
});

test('credit lines are the words of the files, and every licence note has an entry', () => {
  const c = Object.fromEntries(full.credits.map((x) => [x.id, x]));
  for (const f of files('terrain').filter((x) => !/index/.test(x))) assert.equal(read(f).attribution, c.glo30.lines[0], f);
  for (const f of files('terrain/hma')) assert.equal(read(f).citation, c.hma.lines[0], f);
  for (const r of files('data/routes').map(read)) if (r.routeLine) assert.equal(r.routeLine.attribution, c.osm.lines[0]);
  assert.ok(fs.readFileSync(at('../vendor/THREE-LICENSE.txt'), 'utf8').includes(c.three.lines[0]));
  assert.deepEqual(c.sentinel.lines, ['Contains modified Copernicus Sentinel data 2024', 'Contains modified Copernicus Sentinel data 2025']);
  assert.ok(c.openmeteo.conditions.includes(LICENCE_NOTES.openMeteoHostedApi));
  for (const id of ['sentinel', 'megascans']) assert.equal(c[id].tag, 'Unreal viewer only');
  // What was never read on the provider's page is not shown as confirmed.
  for (const id of ['glo30', 'glo90', 'osm', 'hdb', 'gfs', 'icon', 'megascans']) assert.equal(c[id].wording, 'unread', id);
  for (const id of ['hma', 'ecmwf']) assert.equal(c[id].wording, 'part', id);
  assert.deepEqual(full.conditions.map((x) => x.id), ['consent', 'permission', 'noncommercial', 'sharealike', 'ownwords', 'quotations', 'unreal', 'unknown']);
  // The two notices are told in our own words, and the page says that these five sites are not quoted.
  for (const x of full.conditions) assert.doesNotMatch(x.t, /[\u201c\u201d"]/, x.id);
  assert.match(full.conditions.find((x) => x.id === 'ownwords').t, /holds no quotations from these sites.*in our own words, with a link/);
});

test('without names: no person of the names files or histories in a label, an address or a text', () => {
  const people = new Set(), add = (n) => { const w = String(n).replace(/\(.*?\)/g, '').trim().split(/\s+/); if (w.length > 1) people.add(w.at(-1).toLowerCase()); };
  for (const f of files('data/cases/names')) for (const p of read(f).people) { add(p.name); (p.nameVariants ?? []).forEach(add); }
  for (const f of files('data/history')) (function walk(o, k) { if (Array.isArray(o) && k === 'people') o.forEach((p) => add(p[0])); else if (o && typeof o === 'object') for (const [kk, x] of Object.entries(o)) walk(x, kk); }(read(f)));
  // Surnames that are also places, routes or plain words where they stand in the list.
  const places = new Set(['hornbein', 'abruzzi', 'kinshofer', 'schell', 'mummery', 'may', 'page', 'gao', 'sherpa', 'tibet', 'climber', 'members']);
  for (const p of places) people.delete(p);
  assert.ok(people.size > 500, `${people.size}`);
  const bad = [];
  for (const s of off.sources) for (const w of `${s.label ?? ''} ${s.url ? decodeURIComponent(s.url) : ''} ${s.site}`.toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? []) if (w.length > 2 && people.has(w)) bad.push(`${w}: ${s.label}`);
  assert.deepEqual(bad, []);
  const text = JSON.stringify([bare.refs, bare.gaps, bare.sites, bare.sources]);
  assert.doesNotMatch(text, /arnette|messner|jmilne|thompson|latombe|steck|swenson|maggiorini/i);
  assert.ok(off.sources.filter((s) => s.label).length > 1500, 'most titles hold no name and stay');
  for (const s of off.sources) if (!s.label) assert.equal(s.url, null);
});

test('filters: peak, use, site, reading and text', () => {
  const k2 = full.peaks.findIndex((p) => p.id === 'k2'), all = full.sources;
  assert.equal(R.filterSources(full).length, all.length);
  const list = R.filterSources(full, { peak: k2 }), s = R.split(list, k2);
  assert.equal(s.own, all.filter((x) => x.uses.some((u) => u.peak === k2)).length);
  assert.equal(s.own + s.shared, list.length);
  assert.ok(list.some((x) => x.uses.some((u) => u.use === 'weather')), 'a source for every peak stays with each peak');
  assert.ok(R.filterSources(full, { peak: k2, kind: 'history' }).every((x) => x.uses.some((u) => u.use === 'history' && (u.peak === k2 || u.peak < 0))));
  assert.equal(R.siteCounts(all).reduce((a, [, n]) => a + n, 0), all.length);
  for (const [site, n] of R.siteCounts(all)) assert.equal(R.filterSources(full, { site }).length, n);
  assert.ok(R.filterSources(full, { q: 'cesen' }).length >= 1, 'marks on letters do not matter');
  assert.equal(R.filterSources(full, { q: 'zzzz' }).length, 0);
  assert.equal(R.filterGaps(full).length, full.gaps.length);
});

test('sections: every source is in one, and the counts agree', () => {
  assert.deepEqual(R.KINDS.flatMap((k) => k.uses).sort(), [...USES].sort());
  for (const peak of [-1, ...full.peaks.keys()]) {
    const list = R.filterSources(full, { peak }), groups = R.groupSources(full, list, { peak });
    assert.equal(new Set(groups.flatMap((g) => g.items.map((x) => x.s))).size, list.length);
    for (const g of groups) { assert.equal(new Set(g.items.map((x) => x.s)).size, g.items.length); assert.ok(g.label && !/undefined/.test(g.label)); }
  }
  const cases = R.groupSources(full, R.filterSources(full, { kind: 'cases' }), { kind: 'cases' });
  assert.equal(cases.length, read('data/cases/index.json').cases.length);
});

test('words: uses, addresses and gaps read as plain text', () => {
  for (const d of [full, off]) {
    for (const s of d.sources) { const t = R.usesText(s, d); assert.match(t, /^Cited (once|[\d,]+ times): \S/); assert.doesNotMatch(t, /undefined|#/); }
    for (const g of d.gaps) assert.doesNotMatch(g.t, /\bthis session\b|\bproxy\b|\ballowed host|\bfetched\b|undefined/);
  }
  assert.equal(R.count(1893, 'source'), '1,893 sources');
  assert.equal(R.addressText('https://www.example.org/a_%C4%8D/'), 'example.org/a_\u010d');
});

test('the tallies are the ones in the case files', () => {
  const sum = files('data/cases').filter((f) => !/index/.test(f)).map((f) => read(f).verification.checkSummary).reduce((a, s) => a + s.timelineEntriesChecked, 0);
  assert.equal(full.checks.cases.entries, sum);
  assert.equal(full.checks.positions.waypoints, files('data/routes').reduce((a, f) => a + read(f).waypoints.length, 0));
});
