// References page, the part without a page: loading the list, words, filters, groups and tallies.
// The data is written by tools/build_references.mjs from the files the tool itself reads.

import { plural } from './history-logic.js';

export { readShowNames, writeShowNames, plural } from './history-logic.js';

// ---------- loading ----------

const cache = new Map();
/** One file per names setting. With names hidden the file with names is not asked for. */
export function loadReferences(fetchFn, baseUrl, showNames) {
  const url = `${baseUrl}references${showNames ? '' : '-unnamed'}.json`;
  if (!cache.has(url)) {
    const p = fetchFn(url).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }).then((d) => unpack(d, showNames));
    p.catch(() => cache.delete(url));
    cache.set(url, p);
  }
  return cache.get(url);
}
/** The rows of the file as objects. */
export function unpack(d, showNames) {
  if (d?.v !== 1 || d.names !== showNames || !Array.isArray(d.sources)) throw new Error('the list of references is not in the expected form');
  const sources = d.sources.map(([site, label, url, read, uses], i) => ({
    i, site: d.sites[site], label, url, read: d.read[read], uses: uses.map(([use, peak, ref, n, r]) => ({ use: d.uses[use], peak, ref, n, read: d.read[r] })), n: uses.reduce((a, u) => a + u[3], 0),
  }));
  return { ...d, sources, gaps: d.gaps.map(([use, peak, ref, t]) => ({ use: d.uses[use], peak, ref, t })) };
}

// ---------- words ----------

export const READ_WORDS = {
  direct: { word: 'Read directly', note: 'The page itself was opened and read.' },
  extract: { word: 'Search extract', note: 'Only a search engine\u2019s summary of the page was seen.' },
  unrecorded: { word: 'Not recorded', note: 'The project\u2019s notes do not say whether the page was read.' },
};
export const NAMES_OFF_NOTE = 'Names are hidden. The list with names is not loaded. A title or an address that may hold a person\u2019s name is left out, and that source has no link. Authors stay in the credit lines, because the licences ask for them.';
export const NAMES_ON_NOTE = 'Titles and addresses are shown as the sources write them.';
export const HIDDEN_TITLE = 'Title hidden: it may hold a name';

/** What sources are used for, in the order of the page. */
export const KINDS = [
  { id: 'routes', label: 'Peaks and routes', uses: ['peak', 'route', 'position'] },
  { id: 'cases', label: 'Cases', uses: ['case', 'names'] },
  { id: 'history', label: 'History', uses: ['history'] },
  { id: 'weather', label: 'Weather', uses: ['weather'] },
  { id: 'physiology', label: 'Physiology', uses: ['physiology'] },
  { id: 'terrain', label: 'Terrain, maps and their licences', uses: ['terrain'] },
  { id: 'unreal', label: 'Unreal viewer and films', uses: ['unreal'] },
];
const num = (n) => n.toLocaleString('en-GB');
export const count = (n, one, many) => plural(n, one, many).replace(/^\d+/, (d) => num(Number(d)));
/** The part of a case or route name before its explanation. */
const short = (t) => String(t).replace(/\s*\(.*\)\s*$/, '').split(/: | \/ /)[0];

/** "Cited 14 times: history of K2 (8), K2 2008 (6)". Long lists are counted instead of listed. */
export function usesText(source, data) {
  const route = (u) => `${short(data.refs[u.ref][1])} on ${data.peaks[u.peak].name}`;
  const by = { peak: (u) => `position of ${data.peaks[u.peak].name}`, route, position: (u) => `positions for ${route(u)}`, case: (u) => short(data.refs[u.ref][1]), names: (u) => `names in ${short(data.refs[u.ref][1])}`, history: (u) => (u.peak < 0 ? 'history' : `history of ${data.peaks[u.peak].name}`), terrain: (u) => (u.peak < 0 ? 'terrain and maps' : `terrain of ${data.peaks[u.peak].name}`), weather: () => 'weather', physiology: () => 'physiology', unreal: () => 'Unreal viewer and films' };
  const many = { route: 'routes', position: 'positions for # routes', case: 'cases', names: 'names in # cases', history: 'history of # peaks', terrain: 'terrain of # peaks', peak: 'position of # peaks' };
  const mixed = new Set(source.uses.map((u) => u.read)).size > 1, out = [];
  for (const use of data.uses) {
    const us = source.uses.filter((u) => u.use === use);
    if (!us.length) continue;
    const mark = mixed && us.every((u) => u.read !== source.read) ? `, ${READ_WORDS[us[0].read].word.toLowerCase()}` : '';
    if (us.length > 3) { const w = many[use]; out.push(`${/#/.test(w) ? w.replace('#', us.length) : `${us.length} ${w}`} (${num(us.reduce((a, u) => a + u.n, 0))}${mark})`); } else for (const u of us) out.push(`${by[use](u)}${source.n > u.n || mark ? ` (${num(u.n)}${mark})` : ''}`);
  }
  return `Cited ${source.n === 1 ? 'once' : `${num(source.n)} times`}: ${out.join(', ')}`;
}
/** The address as it is printed: no https, no www, readable letters. */
export function addressText(url) {
  let t = url.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, '');
  try { t = decodeURIComponent(t); } catch { /* printed as it is */ }
  return t;
}
/** Records of the Himalayan Database open the site's form; the record number is entered there. */
export const formNote = (url) => { const m = /himalayandatabase\.com\/scripts\/\w+\.php#(.+)$/.exec(url ?? ''); return m ? `Opens the site\u2019s form. Look for ${m[1]}.` : null; };

// ---------- filters ----------

const fold = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '').replace(/[\u0142\u0141]/g, 'l').replace(/[\u0111\u0110]/g, 'd').replace(/[\u00f8\u00d8]/g, 'o').toLowerCase();
const hay = new WeakMap();
const textOf = (s, data) => { if (!hay.has(s)) hay.set(s, fold([s.site, s.label ?? '', s.url ? addressText(s.url) : '', usesText(s, data)].join(' '))); return hay.get(s); };
const inPeak = (u, peak) => peak < 0 || u.peak === peak || u.peak < 0;
/** The uses of a source that fit the peak and the kind chosen. A use for every peak fits each peak. */
export function usesIn(s, { peak = -1, kind = '' } = {}) {
  const uses = kind ? KINDS.find((k) => k.id === kind)?.uses ?? [] : null;
  return s.uses.filter((u) => inPeak(u, peak) && (!uses || uses.includes(u.use)));
}
export function filterSources(data, { q = '', peak = -1, kind = '', site = '', read = '' } = {}) {
  const words = fold(q).split(/\s+/).filter(Boolean);
  return data.sources.filter((s) => (!site || s.site === site) && (!read || s.read === read) && usesIn(s, { peak, kind }).length > 0 && words.every((w) => textOf(s, data).includes(w)));
}
/** How many of these serve the peak itself, and how many every peak. */
export function split(list, peak) {
  const own = list.filter((s) => s.uses.some((u) => u.peak === peak)).length;
  return { own, shared: list.length - own };
}
export function siteCounts(list) {
  const c = new Map();
  for (const s of list) c.set(s.site, (c.get(s.site) ?? 0) + 1);
  return [...c].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'en'));
}

/**
 * The sections of the list. With no peak and no use chosen there is one for each kind; otherwise
 * one for each route, case or history. A source stands in every section that cites it.
 */
export function groupSources(data, list, { peak = -1, kind = '' } = {}) {
  const fine = peak >= 0 || kind !== '', groups = new Map();
  for (const [order, k] of KINDS.entries()) {
    if (kind && k.id !== kind) continue;
    for (const s of list) {
      const seen = new Map();
      for (const u of usesIn(s, { peak, kind: k.id })) {
        const id = !fine ? k.id : u.ref >= 0 ? `${k.id}-${data.refs[u.ref][0]}` : k.id === 'routes' ? `${k.id}-peaks` : k.id === 'history' ? `${k.id}-${u.peak}` : k.id;
        if (!groups.has(id)) groups.set(id, { id, order, at: u.ref >= 0 ? u.ref : 1e3 + u.peak, ...heading(data, k, u, fine), items: [] });
        seen.set(id, (seen.get(id) ?? 0) + u.n);
      }
      for (const [id, n] of seen) groups.get(id).items.push({ s, n });
    }
  }
  const out = [...groups.values()].sort((a, b) => a.order - b.order || a.at - b.at);
  for (const g of out) g.items.sort((a, b) => b.n - a.n || b.s.n - a.s.n || !a.s.label - !b.s.label || a.s.i - b.s.i);
  return out;
}
function heading(data, k, u, fine) {
  if (!fine) return { over: null, label: k.label };
  if (u.ref >= 0) return { over: k.id === 'cases' ? 'Case' : `Route on ${data.peaks[u.peak].name}`, label: data.refs[u.ref][1] };
  if (k.id === 'routes') return { over: null, label: 'Position of the peak' };
  if (k.id === 'history') return { over: 'History', label: u.peak < 0 ? 'Every peak' : data.peaks[u.peak].name };
  return { over: 'Every peak', label: k.label };
}

export function filterGaps(data, peak = -1) { return data.gaps.filter((g) => peak < 0 || g.peak === peak); }
export function groupGaps(data, list) {
  const groups = new Map();
  for (const g of list) {
    const id = g.ref >= 0 ? `r${g.ref}` : `h${g.peak}`;
    if (!groups.has(id)) groups.set(id, { over: g.ref < 0 ? 'History' : g.use === 'case' ? 'Case' : `Route on ${data.peaks[g.peak].name}`, label: g.ref >= 0 ? data.refs[g.ref][1] : data.peaks[g.peak].name, items: [] });
    groups.get(id).items.push(g);
  }
  return [...groups.values()];
}
