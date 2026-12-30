// Finds names of people in the texts of the route history, so that the "names hidden" files can
// leave them out. The rule is the careful one: a capitalised word is taken for a name unless it
// is in the reviewed list history_words.json (places, nationalities, sites, months, ordinary
// words that start sentences) or is part of a known place name. A word nobody has reviewed is
// therefore hidden, not shown. `node tools/build_history.mjs --capitals` lists those words.
import fs from 'node:fs';

const lists = JSON.parse(fs.readFileSync(new URL('./history_words.json', import.meta.url), 'utf8'));
export const WORDS = new Set(lists.words), PLACES = lists.places, NAMES = new Set(lists.names), ACRONYMS = new Set(lists.acronyms);
export const HIDDEN = '[name]';

// Letters of every alphabet the sources use, with the marks inside names (O'Brien, Jean-Luc).
const TOKEN = /\p{Lu}[\p{L}\p{M}]*(?:[\u2019'](?=\p{L})[\p{L}\p{M}]+|-[\p{L}\p{M}]+)*\.?/gu;
const placeRe = new RegExp(`(?<![\\p{L}])(?:${[...PLACES].sort((a, b) => b.length - a.length).map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\p{L}])`, 'gu');

/** Whether one capitalised word may be shown while names are hidden. */
export function isPlain(word) {
  const w = word.replace(/\.$/, '').replace(/[\u2019']s$/, '');
  if (NAMES.has(w)) return false;
  if (WORDS.has(w)) return true;
  if (ACRONYMS.has(w) || /^[IVX]+$/.test(w)) return true; // AAJ, UIAA, Camp IV
  if (/^\p{Lu}$/u.test(w)) return !/\.$/.test(word) || false; // "F." is an initial, "N Face" is a direction
  return w.includes('-') ? w.split('-').every((p) => !/^\p{Lu}/u.test(p) || isPlain(p)) : false;
}

/** Where a text names people: [start, end] of each run of name words. */
export function nameSpans(text) {
  const keep = [...text.matchAll(placeRe)].map((m) => [m.index, m.index + m[0].length]);
  const spans = [];
  for (const m of text.matchAll(TOKEN)) {
    let start = m.index, end = start + m[0].length;
    if (start > 0 && /[\p{L}\d]/u.test(text[start - 1])) continue; // inside a word: "McKinley" is one token already
    if (keep.some(([a, b]) => start >= a && end <= b + 1)) continue;
    if (isPlain(m[0])) continue;
    if (m[0].endsWith('.') && !/^\p{Lu}\.$/u.test(m[0])) end--; // the full stop belongs to the sentence
    if (/[\u2019']s$/.test(text.slice(start, end))) end -= 2;
    const last = spans[spans.length - 1];
    // "Jean de la Croix", "A. B. Name": one person, one placeholder.
    if (last && /^[ .-]*(?:(?:de|la|van|der|von|del|di|da|le|el|y|zu|ter|den|bin) )*$/.test(text.slice(last[1], start))) last[1] = end; else spans.push([start, end]);
  }
  return spans;
}
/** The text with every name replaced by a placeholder. */
export function maskText(text) {
  if (!text) return text;
  let out = '', at = 0;
  for (const [a, b] of nameSpans(text)) { out += text.slice(at, a) + HIDDEN; at = b; }
  return (out + text.slice(at)).replace(/\[name\](?:(?:, | and | & |\u2013|-|\/)\[name\]){2,}/g, '[names]').replace(/\[name\](?: |-|\u2013)\[name\]/g, HIDDEN);
}
/** Counts the words that would be hidden, with an example, for review. */
export function unknownCapitals(v, counts, key = null) {
  if (key === 'src' || key === 'urls' || key === 'people' || key === 'leader') return;
  if (typeof v === 'string') {
    for (const [a, b] of nameSpans(v)) for (const w of v.slice(a, b).match(TOKEN) ?? []) {
      if (isPlain(w)) continue;
      const c = counts.get(w) ?? { n: 0, ex: v.slice(Math.max(0, a - 30), b + 25) };
      c.n++; counts.set(w, c);
    }
  } else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) unknownCapitals(x, counts, Array.isArray(v) ? key : k);
}
