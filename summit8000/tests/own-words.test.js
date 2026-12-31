// Five sites are cited but not quoted: the American Alpine Journal, ExplorersWeb, the Himalayan
// Database, 8000ers.com and Alan Arnette's site. This test fails when quoted text from one of them
// comes back in summit8000/data, summit8000/tests, research_notes or reports. The folder of the
// film research is left out here; it has its own check.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { UNQUOTED_SITES } from '../core/cases.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FOLDERS = ['summit8000/data', 'summit8000/tests', 'research_notes', 'reports'];
const NOT_HERE = /cinematic fly-throughs/;
const filesOf = (re) => FOLDERS.flatMap((dir) => fs.readdirSync(path.join(ROOT, dir), { recursive: true }).map((f) => path.join(dir, String(f)))).filter((f) => re.test(f) && !NOT_HERE.test(f)).sort();
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

/** Every quotation in a JSON value that stands beside an address of one of the five sites. */
export function quotedFields(value, where = '') {
  const found = [];
  (function walk(v, at) {
    if (Array.isArray(v)) { v.forEach((x, i) => walk(x, `${at}[${i}]`)); return; }
    if (v === null || typeof v !== 'object') return;
    const url = [v.url, v.sourceUrl, v.source].find((u) => typeof u === 'string');
    for (const [k, x] of Object.entries(v)) {
      if (/^(quotes?|alsoQuoted|otherQuotes|quotation|verbatim)$/i.test(k) && UNQUOTED_SITES.test(url ?? '')) for (const q of [x].flat()) if (typeof q === 'string' && q.trim()) found.push(`${at}.${k}: ${q.slice(0, 80)}`);
      walk(x, `${at}.${k}`);
    }
    // data/history: src holds [address, quotation, note]; the addresses stand in urls.
    if (Array.isArray(v.src) && Array.isArray(v.urls)) v.src.forEach((s, i) => { if (Array.isArray(s) && s[1] && UNQUOTED_SITES.test(v.urls[s[0]])) found.push(`${at}.src[${i}]: ${String(s[1]).slice(0, 80)}`); });
    // A case entry: basis holds words of its account, so one of its sources has to be a quoted one.
    if (Array.isArray(v.sources) && v.sources.length && v.sources.every((s) => UNQUOTED_SITES.test(s?.url ?? '')) && Array.isArray(v.teamPlaces)) {
      for (const p of [...v.teamPlaces, ...(v.place?.options ?? [])]) if (p.basis) found.push(`${at} basis: ${p.basis.slice(0, 80)}`);
    }
  }(value, where));
  return found;
}

// How the notes name the five sites, and how they name the sources that stay quoted.
const FIVE = /americanalpineclub|\bAAJ\b|American Alpine Journal|explorersweb|\b(?:EW|XW)\b|himalayan ?database|\bHDB|\bHBN\b|8000ers\.com|\b8K\b|alan ?arnette|\bArnette|\b(?:ARN|AA)(?:-|\b)/i;
const OPEN = /wikipedia|\bWIKI|\bWP\b|\bW-[A-Z0-9]|\bPMC|pubmed|openstreetmap|\bOSM\b|whiterisk|slf\.ch|parks\.canada|open-meteo|unrealengine/i;
// Quotation marks are read in pairs along the line, so that the words between two quotations are not taken for one.
const QUOTED = /"([^"\n]*)"|\u201c([^\u201d\n]*)\u201d|(?<![\p{L}\p{N}\u2019'])'([^'\n]*?(?:'(?=\p{L})[^'\n]*?)*)'(?![\p{L}\p{N}])|\u2018([^\u2018\n]*?)\u2019(?!\p{L})|`([^`\n]*)`/gu;
/** Words of a sentence: a name, a number and a title in capitals do not make a quotation. */
const plainWords = (t) => (t.match(/(?<![\p{L}\p{N}\u2019'])\p{Ll}{2,}(?:[\u2019'-]\p{L}+)*/gu) ?? []).length;
/** Whose words a quotation is: the source in brackets right after it, else the last one named before it, else the next one. */
function ownerOf(before, after) {
  const first = (t) => { const f = t.search(FIVE), o = t.search(OPEN); return f < 0 && o < 0 ? null : o < 0 || (f >= 0 && f < o) ? 'five' : 'open'; };
  const last = (t) => { const at = (re) => [...t.matchAll(new RegExp(re, 'gi'))].at(-1)?.index ?? -1, f = at(FIVE), o = at(OPEN); return f < 0 && o < 0 ? null : f > o ? 'five' : 'open'; };
  const bracket = /^[^(["]{0,20}"?\W{0,6}?(?:\(([^)]*)\)|\[([^\]]*)\]\(([^)]*)\))/.exec(after);
  if (bracket) { const t = bracket.slice(1).filter(Boolean).join(' '), who = first(t); if (who || /https?:/.test(t)) return who ?? 'open'; }
  return last(before) ?? first(after);
}
/** Quoted sentences in a Markdown text that stand beside the name of one of the five sites. */
export function quotedText(text) {
  const found = [];
  text.split('\n').forEach((line, i) => {
    // A table row with sources of both kinds does not say which of them a quotation is from.
    if (!FIVE.test(line) || (/^\s*\|/.test(line) && OPEN.test(line))) return;
    for (const m of line.matchAll(QUOTED)) {
      const q = m.slice(1).find(Boolean) ?? '';
      if (plainWords(q) < 6 || !/(?:\S+\s+){5}/.test(q)) continue; // an address or a file path is one word
      if (ownerOf(line.slice(0, m.index), line.slice(m.index + m[0].length)) === 'five') found.push(`${i + 1}: ${m[0].slice(0, 120)}`);
    }
  });
  return found;
}

test('no field holds a quotation of the five sites', () => {
  const files = filesOf(/\.json$/), bad = files.flatMap((f) => quotedFields(JSON.parse(read(f))).map((x) => `${f}${x}`));
  assert.ok(files.length > 90, `${files.length} files`);
  assert.deepEqual(bad, []);
});

test('no note quotes one of the five sites', () => {
  const files = filesOf(/\.md$/), bad = files.flatMap((f) => quotedText(read(f)).map((x) => `${f}:${x}`));
  assert.ok(files.length > 50, `${files.length} files`);
  assert.deepEqual(bad, []);
});

test('the check finds a quotation in each form it can come back in', () => {
  const url = 'https://explorersweb.com/a-page/', words = 'invented words that stand here for a sentence of the page';
  assert.equal(quotedFields({ a: [{ url, quote: words }] }).length, 1);
  assert.equal(quotedFields({ sourceUrl: 'https://www.himalayandatabase.com/x', alsoQuoted: words }).length, 1);
  assert.equal(quotedFields({ url, otherQuotes: [words, words] }).length, 2);
  assert.equal(quotedFields({ urls: [url], src: [[0, words], [0, null, 'the date', 1]] }).length, 1);
  assert.equal(quotedFields({ sources: [{ url, usedFor: 'the date' }], teamPlaces: [{ basis: words }] }).length, 1);
  assert.deepEqual(quotedFields({ url: 'https://en.wikipedia.org/wiki/K2', quote: words }), []);
  assert.deepEqual(quotedFields({ url, usedFor: 'the date' }), []);
  for (const text of [`- ExplorersWeb: "${words}"`, `| x | \u201c${words}\u201d | HDB-E |`, `Arnette writes '${words}'.`, `- HDB record: \`${words}\``, `Wikipedia gives the date. The AAJ report says "${words}".`]) assert.equal(quotedText(text).length, 1, text);
  for (const text of [`Wikipedia: "${words}"`, `ExplorersWeb gives the date. Wikipedia says "${words}".`, 'AAJ 1975, "Manaslu, Attempt on the East Ridge"', 'ExplorersWeb has the camp at 6,400 m.']) assert.deepEqual(quotedText(text), [], text);
});
