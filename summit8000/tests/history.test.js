// The history data (data/history) against the research it is built from.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildAll, plainText, plainQuote, seasonKey, oxygenOf, gradeScope, statusKey, keptGap } from '../tools/build_history.mjs';
import { UNQUOTED_SITES } from '../core/cases.js';
import { isPlain, maskText, PLACES } from '../tools/history_names.mjs';

const OUT = new URL('../data/history/', import.meta.url);
const RESEARCH = new URL('../../research_notes/8000m%20peaks%20simulator%20research%20foundation/route-history/', import.meta.url);
const read = (u) => JSON.parse(fs.readFileSync(u, 'utf8'));
const index = read(new URL('index.json', OUT)), ids = Object.keys(index.peaks);
const full = Object.fromEntries(ids.map((id) => [id, read(new URL(`${id}.json`, OUT))]));
const bare = Object.fromEntries(ids.map((id) => [id, read(new URL(`unnamed/${id}.json`, OUT))]));
const research = Object.fromEntries(ids.map((id) => [id, read(new URL(`${id}.json`, RESEARCH))]));
const peaks = read(new URL('../data/peaks.json', import.meta.url));
const each = (fn) => { for (const id of ids) fn(id, full[id], research[id], bare[id]); };

test('data/history is what the build gives from the research today', () => {
  const files = buildAll();
  for (const [f, text] of Object.entries(files)) assert.equal(fs.readFileSync(new URL(f, OUT), 'utf8').replace(/\r\n/g, '\n'), text, // line ends as git keeps them, whatever Windows makes of them
     `${f} is out of date: run node tools/build_history.mjs`);
  const there = [...fs.readdirSync(OUT).filter((f) => f.endsWith('.json')), ...fs.readdirSync(new URL('unnamed/', OUT)).map((f) => `unnamed/${f}`)];
  assert.deepEqual(there.sort(), Object.keys(files).sort());
});

test('all fourteen peaks, every route, item and dispute of the research', () => {
  assert.deepEqual([...ids].sort(), (peaks.peaks ?? peaks).map((p) => p.id).sort());
  let routes = 0, items = 0, disputes = 0;
  each((id, d, r) => {
    assert.equal(d.routes.length, r.routes.length, id);
    d.routes.forEach((x, i) => assert.equal(x.name, plainText(r.routes[i].name)));
    assert.equal(d.timeline.length, r.notable.length, id);
    assert.equal(d.disputes.length, r.disputes.length, id);
    d.disputes.forEach((x, i) => assert.equal(x.versions.length, r.disputes[i].versions.length, `${id}: a version of "${x.what}" is missing`));
    assert.equal(index.peaks[id].routes, d.routes.length);
    routes += d.routes.length; items += d.timeline.length; disputes += d.disputes.length;
  });
  assert.deepEqual([routes, items, disputes], [275, 708, 313]);
});

const events = (d) => [...d.firsts.filter((f) => !f.none), ...d.other, ...d.routes.flatMap((r) => [r.fa, r.winter, r.claim, r.down, ...(r.seasons ?? [])].filter(Boolean))];
// A source is a quotation, or for a site that is not quoted a note that says what its page is used for.
const says = (d, i) => { const [u, quote, note, read] = d.src[i]; return UNQUOTED_SITES.test(d.urls[u]) ? !quote && read === 1 && note.length > 5 : Boolean(quote); };
test('every entry shown has a source with an https address, and a quotation or a note in our own words', () => {
  each((id, d) => {
    const ok = (s, what) => { assert.ok(s?.length, `${id}: no source for ${what}`); for (const i of s) assert.match(d.urls[d.src[i][0]], /^https:\/\//); };
    for (const e of events(d)) ok(e.s, e.what ?? e.kind ?? e.date);
    for (const r of d.routes) { ok(r.s, r.name); for (const v of r.variations ?? []) ok(v.s, v.name); }
    for (const t of d.timeline) ok(t.s, t.title);
    for (const x of d.disputes) for (const v of x.versions) { ok(v.s, v.c); assert.ok(v.s.every((i) => says(d, i)), `${id}: a disputed version whose source says nothing`); }
    for (const u of d.seasons.usual) ok(u.s, u.season);
    ok(d.seasons.winter.s, 'winter');
    for (const n of d.seasons.notes ?? []) assert.ok(n.s?.length || n.named?.length, `${id}: a season note with no source: ${n.t}`);
    for (const e of [...events(d).filter((x) => x.s), ...d.timeline]) assert.ok(e.s.some((i) => says(d, i)), `${id}: ${e.title ?? e.what ?? e.date} has neither a quotation nor a note`);
  });
});

test('quotations are the research\u2019s, word for word', () => {
  each((id, d, r) => {
    const quotes = new Set();
    (function walk(v) { if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (typeof x === 'string' && /quote|alsoQuoted/i.test(k)) quotes.add(plainQuote(x)); walk(x); } }(r));
    for (const [, q] of d.src) if (q) assert.ok(quotes.has(q), `${id}: ${q.slice(0, 80)}`);
  });
  assert.equal(plainQuote('6.30&nbsp;am'), '6.30 am');
  each((id, d) => { for (const [u, q] of d.src) if (q) assert.doesNotMatch(d.urls[u], UNQUOTED_SITES, id); });
  each((id, d) => { for (const [u, , note] of d.src) if (UNQUOTED_SITES.test(d.urls[u])) assert.ok(note?.length > 5, `${id}: no note says what ${d.urls[u]} is used for`); });
});

test('disputed and not found are kept as the research has them', () => {
  each((id, d, r) => {
    for (const f of d.firsts) {
      const x = r.summary[f.kind];
      assert.equal(Boolean(f.none), !x, `${id} ${f.kind}`);
      assert.equal(Boolean(f.disputed), x?.disputed === true, `${id} ${f.kind}`);
    }
    d.routes.forEach((x, i) => {
      assert.equal(Boolean(x.fa), Object.keys(r.routes[i].firstAscent ?? {}).length > 0);
      assert.equal(Boolean(x.fa?.disputed), r.routes[i].firstAscent?.disputed === true);
      if (/disputed/.test(r.routes[i].status.split(/[(;]/)[0])) assert.equal(x.status, 'disputed');
    });
    assert.ok(d.gaps.length > 0, id);
    assert.equal(d.gaps.length <= r.notFound.filter(keptGap).length, true);
  });
});

test('no research bookkeeping in what is shown', () => {
  const BOOK = /aaj[- ]pass|notFound|addedFrom|previousValue|\bchecker\b|\bfetched\b|\bnull\b|\bsummary\.\w|otherFirsts|firstSolo\b|\bthis file\b/i;
  each((id, d) => (function walk(v, k) {
    if (k === 'src' || k === 'urls' || k === 'kind') return;
    if (typeof v === 'string') assert.ok(!BOOK.test(v), `${id}: ${v.slice(0, 300)}`);
    else if (v && typeof v === 'object') for (const [kk, x] of Object.entries(v)) walk(x, Array.isArray(v) ? k : kk);
  }(d, null)));
});

test('accidents from 2023 onward give numbers only', () => {
  let n = 0;
  each((id, d, r, b) => {
    d.timeline.forEach((t, i) => {
      if (t.kind !== 'accident' || !(t.date >= '2023')) return;
      n++;
      assert.equal(t.people, undefined, `${id}: ${t.title}`);
      // Nothing but the author of a source is masked in the names-off copy, so no text names anyone.
      assert.equal(b.timeline[i].title + b.timeline[i].text, (t.title + t.text).replaceAll('Arnette', '[name]'), `${id}: a name in "${t.title}"`);
    });
  });
  assert.ok(n >= 20, `${n} accidents since 2023`);
});

test('the files without names hold no name, quotation or address', () => {
  each((id, d, r, b) => {
    const text = JSON.stringify(b, (k, v) => (k === 'live' || k === 'peakId' ? undefined : v));
    assert.ok(!/https?:|"leader"/.test(text), `${id}: ${/.{60}https?:.{60}/.exec(text)?.[0]}`);
    assert.equal(b.src.length, d.src.length);
    assert.ok(b.src.every(Number.isInteger));
    let rest = text;
    for (const p of [...PLACES].sort((x, y) => y.length - x.length)) rest = rest.split(p).join(' ');
    const words = new Set(rest.match(/\p{L}[\p{L}\p{M}]*(?:[\u2019'-][\p{L}\p{M}]+)*/gu).map((w) => w.replace(/[\u2019']s$/, '')));
    const names = new Set();
    (function walk(v, k) { if (k === 'people') { for (const p of v) for (const w of p[0].match(/\p{Lu}[\p{L}\p{M}]+(?:[\u2019'-][\p{L}\p{M}]+)*/gu) ?? []) names.add(w); } else if (v && typeof v === 'object') for (const [kk, x] of Object.entries(v)) walk(x, Array.isArray(v) ? k : kk); }(d, null));
    for (const w of names) if (!isPlain(w) && !/^Kinshofer$/.test(w)) assert.ok(!words.has(w), `${id}: "${w}" is in the file without names`);
    assert.deepEqual([b.routes.length, b.timeline.length, b.disputes.length, b.gaps.length], [d.routes.length, d.timeline.length, d.disputes.length, d.gaps.length]);
  });
});

test('a word nobody has reviewed is hidden, places stay', () => {
  assert.equal(maskText('Reached by Zyxwald Qertyn near the Hornbein Couloir in May.'), 'Reached by [name] near the Hornbein Couloir in May.');
  assert.equal(maskText('Hornbein and Unsoeld crossed the Yellow Band.'), '[name] and [name] crossed the Yellow Band.');
});

test('reading of seasons, oxygen, grades and status', () => {
  assert.equal(seasonKey('spring (pre-monsoon)'), 'spring');
  assert.equal(seasonKey('post-monsoon (September)'), 'autumn');
  assert.equal(seasonKey('winter (Nepalese winter season; before the calendar winter)'), 'winter');
  assert.equal(seasonKey('December, before calendar winter (claimed as winter; see Disputes)'), null, 'a disputed season is not settled here');
  assert.equal(oxygenOf('no oxygen; fixed rope from C2 to C5'), 'none');
  assert.equal(oxygenOf('fixed ropes, bottled oxygen'), 'used');
  assert.equal(oxygenOf('Heinrich and Skorek with oxygen; Kukuczka and Czok without'), 'mixed');
  assert.equal(oxygenOf('last camp at 7200m; oxygen not stated'), null);
  assert.equal(gradeScope('No overall grade given; angles only: 50\u00b0'), 'angle');
  assert.equal(gradeScope('UIAA IV on rock (leader\u2019s note)'), 'part');
  assert.equal(gradeScope('ED VI WI5 M6 90\u00b0, 3,000 m (AAJ 2009)'), 'whole');
  assert.throws(() => statusKey('something new'));
});

test('one or more normal routes per peak link to a route of the tool', () => {
  for (const p of peaks.peaks ?? peaks) {
    const live = new Set(full[p.id].routes.filter((r) => r.normal && r.live).map((r) => r.live));
    assert.deepEqual([...live].sort(), [...p.routes].sort(), p.id);
  }
});
