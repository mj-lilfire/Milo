// History view, the part without a page: loading a peak's history, dates in words, filters,
// counts and the season chart. The data is written by tools/build_history.mjs.

import { readShowNames, writeShowNames } from './replay-logic.js';

export { readShowNames, writeShowNames };

// ---------- loading ----------

const cache = new Map();
/**
 * One file per peak and per names setting. With names hidden the file without names is the only
 * one asked for, so no name, quotation, note or address is in the page at all.
 */
export function loadHistory(fetchFn, baseUrl, peakId, showNames) {
  if (!/^[a-z0-9-]+$/.test(peakId)) return Promise.reject(new RangeError(`not a peak id: ${peakId}`));
  const url = `${baseUrl}history/${showNames ? '' : 'unnamed/'}${peakId}.json`;
  if (!cache.has(url)) {
    const p = fetchFn(url).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }).then((d) => {
      if (d?.v !== 1 || d.peakId !== peakId || d.names !== showNames || !Array.isArray(d.routes)) throw new Error('the history file is not in the expected form');
      return d;
    });
    p.catch(() => cache.delete(url));
    cache.set(url, p);
  }
  return cache.get(url);
}

// ---------- words ----------

export const FIRST_LABELS = {
  firstAscent: 'First ascent', firstWinterAscent: 'First in winter', firstWithoutSupplementaryOxygen: 'First without bottled oxygen',
  firstSolo: 'First solo', firstByAWoman: 'First by a woman', firstSkiOrSnowboardDescent: 'First ski or snowboard descent',
};
export const STATUS_LABELS = { climbed: 'Climbed', attempted: 'Attempted only', disputed: 'Disputed', 'link-up': 'Link-up', descent: 'Skied, not climbed' };
export const KIND_LABELS = { first: 'First', record: 'Record', accident: 'Accident', rescue: 'Rescue', dispute: 'Dispute', access: 'Access', other: 'Other' };
export const SEASON_LABELS = { spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' };
export const SCOPE_LABELS = { whole: null, part: 'Grade of a part of the route, not of the whole climb', angle: 'Steepness only, not a grade' };
export const OXYGEN_LABELS = { none: 'No bottled oxygen', used: 'Bottled oxygen used', mixed: 'Oxygen: the party or the sources differ' };
export const NOT_DRAWN = 'No mapped line, so it is not drawn on the terrain';
export const NOT_FOUND = 'Not found in the sources read';
export const NAMES_OFF_NOTE = 'Names are hidden. The file with names is not loaded: people are counted instead, a name inside a sentence reads [name], and each source shows its site only, because a quotation, a note or an address can carry a name.';
export const NAMES_ON_NOTE = 'People are named as the linked public sources name them.';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const MONTHS_SHORT = MONTHS.map((x) => x.slice(0, 3));

/** "1953-05-29" as "29 May 1953"; a date text that says more keeps the rest. */
export function dateText(d) {
  if (!d) return 'Date not given';
  return d.replace(/\b(\d{4})-(\d\d)(?:-(\d\d))?\b/g, (m, y, mo, day) => (MONTHS[mo - 1] ? `${day ? `${Number(day)} ` : ''}${MONTHS[mo - 1]} ${y}` : m)).replace(/^(.*?\d{4})\/(.*)$/, '$1 to $2');
}
export const yearOf = (d) => /\b(1[89]|20)\d\d\b/.exec(d ?? '')?.[0] ?? null;
export function monthOf(d) { const m = /\b\d{4}-(\d\d)/.exec(d ?? ''); return m ? Number(m[1]) : null; }

const andList = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
/** Who climbed, for a row. A long party is cut, with the number that is left out. */
export function partyText(people, { max = 3, nations = false } = {}) {
  if (!people?.length) return null;
  if (!people[0][0]) {
    const from = [...new Set(people.map((p) => p[1]).filter(Boolean))];
    return `${people.length} ${people.length === 1 ? 'climber' : 'climbers'}${from.length && from.length <= 3 && from.join('').length < 60 ? ` (${from.join(', ')})` : ''}`;
  }
  const name = (p) => (nations && p[1] ? `${p[0]} (${p[1]})` : p[0]);
  return people.length <= max + 1 ? andList(people.map(name)) : `${people.slice(0, max).map(name).join(', ')} and ${people.length - max} more`;
}
/** The event a route's row speaks of: its first ascent, else the best attempt or the descent. */
export function mainEvent(route) {
  return route.fa ?? route.down ?? (route.attempts ?? []).find((a) => a.date) ?? null;
}
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** What a source link says: the site, and which page of it, from the address. */
export function sourceTitle(url) {
  const u = new URL(url), site = /wikipedia/.test(u.host) ? 'Wikipedia' : /8000ers/.test(u.host) ? '8000ers.com' : /explorersweb/.test(u.host) ? 'ExplorersWeb' : /americanalpineclub/.test(u.host) ? 'American Alpine Journal' : /himalayandatabase/.test(u.host) ? 'Himalayan Database' : /alanarnette/.test(u.host) ? 'Alan Arnette' : u.host.replace(/^www\./, '');
  const last = u.pathname.split('/').filter(Boolean).pop() ?? '';
  let page = '';
  if (site === '8000ers.com') page = u.searchParams.get('id') ? `table ${u.searchParams.get('id')}` : '';
  else if (site === 'Himalayan Database') page = u.hash.length > 3 ? `record ${decodeURIComponent(u.hash.slice(1))}` : last.replace(/\.\w+$/, '');
  else { try { page = decodeURIComponent(last); } catch { page = last; } page = page.replace(/[-_]+/g, ' ').replace(/\.\w{3,4}$/, ''); }
  return { site, page: page.length > 90 ? `${page.slice(0, 88).replace(/\s\S*$/, '')}\u2026` : page };
}

// ---------- routes ----------

const seasonsOf = (r) => new Set([r.fa, r.winter, r.down, ...(r.seasons ?? []), ...(r.attempts ?? [])].map((e) => e?.key).filter(Boolean));
const fold = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '').replace(/[łŁ]/g, 'l').replace(/[đĐ]/g, 'd').replace(/[øØ]/g, 'o').toLowerCase();
const searchCache = new WeakMap();
function haystack(r) {
  if (!searchCache.has(r)) {
    const out = [];
    (function walk(v) { if (typeof v === 'string') out.push(v); else if (v && typeof v === 'object') for (const x of Object.values(v)) walk(x); }(r));
    searchCache.set(r, fold(out.join(' ')));
  }
  return searchCache.get(r);
}
export const isDisputed = (r) => r.status === 'disputed' || r.anyDisputed === true;
export const STYLE_FILTERS = [
  ['none', 'No bottled oxygen'], ['used', 'Bottled oxygen used'], ['mixed', 'Oxygen: party or sources differ'], ['alpine', 'Alpine style'], ['solo', 'Solo or alone at the top'], ['expedition', 'Fixed ropes or camps'], ['unknown', 'Not recorded'],
];
export function filterRoutes(routes, { q = '', status = '', season = '', style = '' } = {}) {
  const words = fold(q).split(/\s+/).filter(Boolean);
  return routes.filter((r) => {
    if (status && !(status === 'disputed' ? isDisputed(r) : r.status === status)) return false;
    if (season && !seasonsOf(r).has(season)) return false;
    if (style) {
      const e = r.fa ?? r.down;
      if (!e) return false;
      if (style === 'unknown' ? e.ox || e.how?.length : !(e.ox === style || e.how?.includes(style))) return false;
    }
    return words.every((w) => haystack(r).includes(w));
  });
}
/** The grade as a row says it: the grade itself only when it is one for the whole climb. */
export function gradeText(r) {
  if (r.scope === 'part') return 'Only a part of the route is graded';
  if (r.scope === 'angle') return 'Steepness given, no grade';
  return `Grade ${/^'/.test(r.grade) ? /UIAA [IVX][IVX+\u2013-]*/.exec(r.grade)?.[0] ?? 'as described' : r.grade.replace(/^(UIAA IV to V).*$/, '$1').replace(/ \(M7, WI5\+\)$/, ' M7 WI5+').replace(/\s*\(.*$/, '').replace(/[,;] (?!5\.9|WI4|90|85).*$/, '').replace(/ with .*$/, '')}`;
}
/** "21 climbed, 3 attempted only": every status that occurs, so the numbers add up. */
export const statusSummary = (routes) => Object.entries(STATUS_LABELS).map(([k, t]) => [routes.filter((r) => r.status === k).length, t.toLowerCase()]).filter(([n]) => n).map(([n, t]) => `${n} ${t}`).join(', ');
/** Routes under the side of the mountain they are on; the normal route's side comes first, oldest line first in each. */
export function groupRoutes(routes) {
  const groups = new Map();
  for (const r of routes) { if (!groups.has(r.group)) groups.set(r.group, { label: r.group, order: r.go, routes: [] }); groups.get(r.group).routes.push(r); }
  const year = (r) => (r.normal && r.live ? '0' : yearOf(mainEvent(r)?.date) ?? '9999');
  for (const g of groups.values()) g.routes.sort((a, b) => year(a).localeCompare(year(b)));
  // The side of the normal route leads (the older one, where the tool has two), then round the compass.
  const lead = (g) => Math.min(...g.routes.map((r) => (r.normal && r.live ? Number(yearOf(r.fa?.date)) : 9999)));
  return [...groups.values()].sort((a, b) => lead(a) - lead(b) || a.order - b.order);
}
export const optionCounts = (routes, key, values) => values.map((v) => [v, filterRoutes(routes, { [key]: v }).length]);

// ---------- seasons ----------

/** When routes were first climbed: decades down, months across. A route with no dated ascent is counted apart. */
export function seasonGrid(routes) {
  const climbed = routes.filter((r) => r.fa), decades = new Map(), seasons = { spring: 0, summer: 0, autumn: 0, winter: 0 };
  let noMonth = 0, noSeason = 0, disputed = 0;
  for (const r of climbed) {
    const y = Number(yearOf(r.fa.date)), m = monthOf(r.fa.date), d = Math.floor(y / 10) * 10;
    if (isDisputed(r)) disputed++;
    if (r.fa.key) seasons[r.fa.key]++; else noSeason++;
    if (!decades.has(d)) decades.set(d, { decade: d, months: Array.from({ length: 12 }, () => []), noMonth: 0, total: 0 });
    const row = decades.get(d);
    row.total++;
    if (m) row.months[m - 1].push(r); else { row.noMonth++; noMonth++; }
  }
  const have = [...decades.keys()].filter(Number.isFinite), rows = [];
  if (have.length) for (let d = Math.min(...have); d <= Math.max(...have); d += 10) rows.push(decades.get(d) ?? { decade: d, months: Array.from({ length: 12 }, () => []), noMonth: 0, total: 0 });
  return { rows, total: climbed.length, never: routes.length - climbed.length, noMonth, noSeason, disputed, seasons, byMonth: MONTHS.map((_, i) => rows.reduce((n, r) => n + r.months[i].length, 0)) };
}

// ---------- timeline ----------

export const kindCounts = (timeline) => Object.keys(KIND_LABELS).map((k) => [k, timeline.filter((t) => t.kind === k).length]).filter(([, n]) => n);
export function timelineDecades(timeline, kind = '') {
  const out = [];
  for (const t of timeline) {
    if (kind && t.kind !== kind) continue;
    const y = yearOf(t.date), label = y ? `${y.slice(0, 3)}0s` : 'No year given';
    if (out[out.length - 1]?.label !== label) out.push({ label, items: [] });
    out[out.length - 1].items.push(t);
  }
  return out;
}

// ---------- the ground behind the panels ----------

/**
 * Shaded relief of the terrain around the summit as grey values 0..1, w by h, light from the
 * north-west. spanKm is the width shown. Drawn dimmed behind the panels; it states nothing.
 */
export function reliefShades(terrain, w, h, spanKm) {
  const step = spanKm / w, out = new Float32Array(w * h);
  const lim = (v, a, b) => Math.max(a, Math.min(b, v)), at = (x, y) => terrain.elevationAt(lim(x, terrain.x0Km, terrain.x1Km), lim(y, terrain.y0Km, terrain.y1Km)) || 0;
  const elev = new Float32Array((w + 1) * (h + 1));
  for (let r = 0; r <= h; r++) for (let c = 0; c <= w; c++) elev[r * (w + 1) + c] = at((c - w / 2) * step, (h / 2 - r) * step);
  const cell = step * 1000;
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    const i = r * (w + 1) + c, dx = (elev[i + 1] - elev[i]) / cell, dy = (elev[i] - elev[i + w + 1]) / cell;
    out[r * w + c] = Math.max(0, (0.5 * dx - 0.5 * dy + 0.7) / Math.hypot(dx, dy, 1));
  }
  return { shades: out, elev, cols: w + 1 };
}
