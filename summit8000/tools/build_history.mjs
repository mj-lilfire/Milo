#!/usr/bin/env node
// Turns the route-history research into the data the History view reads.
//
//   node tools/build_history.mjs           writes data/history/
//   node tools/build_history.mjs --check   exits 1 if data/history/ is not what the research gives
//
// In:   research_notes/.../route-history/<peakId>.json   (fourteen files, written by several hands)
// Out:  data/history/index.json            counts per peak
//       data/history/<peakId>.json         everything the view shows, with names, links, and a quotation or a note for each source
//       data/history/unnamed/<peakId>.json the same entries with no name, no quote and no address
//
// The view fetches one of the two files of a peak: with "Show names" off, nothing that holds a
// name is loaded.
// Five sites are not quoted (American Alpine Journal, ExplorersWeb, Himalayan Database, 8000ers.com
// and Alan Arnette's site). Where a source is one of them, the research holds a note in our own
// words in place of a quotation: `usedFor` says what the page supports, `alsoThere` what else it
// states, and `passage` counts the passages used on one page, so that two of them stay two sources. Such a
// source is [address, null, note, 1] in the data; the 1 says that a passage was read for it.
// Research bookkeeping (who added a line, earlier values, checker notes) is left
// out. A field this script does not know stops the build, so nothing is dropped in silence.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { UNQUOTED_SITES } from '../core/cases.js';
import { maskText, unknownCapitals } from './history_names.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const RESEARCH = path.resolve(here, '../../research_notes/8000m peaks simulator research foundation/route-history');
const OUT = path.resolve(here, '../data/history');
export const FIRSTS = ['firstAscent', 'firstWinterAscent', 'firstWithoutSupplementaryOxygen', 'firstSolo', 'firstByAWoman', 'firstSkiOrSnowboardDescent'];

// ---------- research bookkeeping that is never shown ----------
const DROP = /^(addedFrom|.*AddedFrom|previousValues?|checkerNote|checkerEdit|aajPass|aajCheckerNote|checker|checked|meta|generated|sourceNotes|sourcesUsed|sourcesIndex|quoteNote|descriptionBefore.*|seeDispute|fullyAnswered|kindBefore.*|notFoundAnswered|notFoundResolved|notFoundAajPass|notFoundAnsweredByAaj|aajPassNote|sourcesNote|researched|qualified|yearBasis|status_before.*)$/;

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const unknown = [];
/** Reads fields of one research object and remembers which were read; done() reports the rest. */
function reader(o, where) {
  const used = new Set();
  return {
    get: (k) => { used.add(k); return o[k] ?? null; },
    has: (k) => o[k] !== undefined && o[k] !== null,
    done() { for (const k of Object.keys(o)) if (!used.has(k) && !DROP.test(k)) unknown.push(`${where}.${k}`); },
  };
}

// ---------- text ----------
const ENTITIES = { '&nbsp;': ' ', '&amp;': '&', '&ndash;': '\u2013', '&mdash;': '\u2014', '&quot;': '"', '&#39;': "'" };
export const plainQuote = (q) => String(q).replace(/&(nbsp|amp|ndash|mdash|quot|#39);/g, (m) => ENTITIES[m]).replace(/\s+/g, ' ').trim();
// Research bookkeeping written into sentences, and what is put in its place. The statements
// themselves are not changed. Applied in order.
const PLAIN = [
  [/\[AAJ(?:, aaj-pass| pass)\]\s*/g, ''], [/\s*\[AAJ pass:[^\]]*\]/g, ''], [/\bAAJ pass \((?:finish|2026-12-30)\)[:,]?\s*/g, ''], [/\bAAJ pass \(/g, 'AAJ ('], [/\bthe AAJ pass\b/g, 'the AAJ reports'],
  [/;? ?summary field left null\b/gi, ''], [/;? ?their grade fields stay null/g, ''], [/^Existing entry: /, ''], [/\bexisting grade\b/g, 'as above'], [/ \(see notFound\)/g, ''], [/\bare in otherFirsts and disputes\b/g, 'are under Other firsts and Disputes'], [/ \(see the aajNotes of [^)]*\)/g, ''], [/;? ?cells joined with[^)]*\)/g, ')'], [/; ascents report row \(\)/g, ''], [/This file's earlier/g, 'The earlier'], [/\bthat this pass\b/g, 'that this reading'], [/\bin this pass\b/g, 'here'], [/, which this session cannot reach/g, ''],
  [/\s*\((?:AAJ; )?added (?:in|from|by) (?:the )?(?:aaj-pass|AAJ pass)\)/gi, ' (AAJ)'],
  [/\[(?:Resolved|Answered|Partly answered)[^\]]*\]\s*/gi, ''], [/\s*\[aaj-pass:[^\]]*\]/gi, ''], [/\[aaj-pass\]\s*/gi, ''],
  [/^(?:aaj-pass|AAJ pass|American Alpine Journal pass)\s*[:\u2013-]\s*/i, ''], [/(\s)AAJ pass\s*[:\u2013-]\s*/g, '$1'], [/\bafter the AAJ pass only\b/g, 'only'], [/\s*\(this note was .*?\)/g, ''],
  [/;? ?(?:read|fetched again|re-fetched)? ?\bin (?:the|this) (?:"?aaj[- ]pass"?)(?: for this)?(?: \(see meta\.aajPass\))?/gi, ''], [/, written from Wikipedia and ExplorersWeb before this pass,/g, ''],
  [/^(?:Partly answered|Still missing) - /i, ''], [/^Checker(?: note)?:\s*/i, ''], [/[^.]*\bThe checker removed\b.*$/s, ''], [/ It was removed from the route list by the checker[^.]*\.?/g, ''], [/ It has been removed from this file\./g, ''], [/ by the checker\b/g, ''],
  [/\s*\([^()]*(?:session could not reach|could not be fetched)[^()]*\)/g, ''], [/\s*\(answers a notFound item\)/g, ''], [/,? now in seasons\.winterAaj/g, ''], [/ \(by instruction recorded as numbers only; sourced: /g, ' (numbers only: '],
  [/ See notable\[\]\.?/g, ' See the timeline.'], [/ \(see disputedEarlierClaim and disputes\)/gi, ' (see Disputes)'], [/; this file does not judge that claim/g, ''],
  [/ Second source for the existing [^.]*\./g, ' A second source for the same event.'], [/\s*\((?:the [^()]* is the )?existing \d{4}-\d\d-\d\d item\)/g, ''],
  [/;? ?(?:expedition )?leader (?:left|stays|remains) null\b/gi, '; no leader is given'], [/\bStill null: /g, ''], [/^; no leader is given\.?\s*/i, 'No leader is given. '], [/\. ; no leader/g, '. No leader'], [/\.; no leader is given/g, '. No leader is given'],
  [/;? ?first(?:Solo|SkiOrSnowboardDescent) (?:left|stays) null/g, ', so no first is given here'], [/;? ?all grade fields are null/g, ''], [/\bremains null\b/g, 'is not known'], [/\bstill null\b/g, 'not known'], [/, so nationality is null/g, ', so no nationality is given'], [/ and null grades/g, ' and have no grade'], [/grades remain null/g, 'no grade is known'], [/ and the entry above is null/g, ''], [/ and summary\.firstSolo is null/g, ''], [/No route in this file had a null leader; the/g, 'The'],
  [/are listed in summary\.firstSoloNote/g, 'are listed'], [/\(see summary\.\w+\)/g, ''], [/ See the route entry '[a-z0-9-]+'\.?/g, ''], [/ \(see [a-z0-9]+(?:-[a-z0-9]+){2,}\)/g, ''],
  [/\bthe existing file(?: \(from HDB\))?/gi, 'the HDB list'], [/\bthis file\b/g, 'this page'], [/\bother entry in this page\b/g, 'other entry here'],
  [/\bthe existing entry, from other sources, has\b/g, 'other sources have'], [/\bdiffers from the leaders in the existing entry \(from HDB\)/g, 'differs from the leaders given by the HDB'], [/\bthe existing description gives\b/gi, 'the description above gives'], [/\ban existing entry\b/g, 'another entry'],
  [/\bexisting (?=(?:Himalayan Database|Wikipedia|entry|entries|sources?|note|notable|repeat|claim|item|route (?:note|source)|style line|first-ascent|ExplorersWeb|8000ers\.com|HDB|\d{4}|description|figure))/g, 'earlier '],
  [/\bno fetched (source|page|HDB)/g, 'no $1 read'], [/\bNo fetched (source|page)/g, 'No $1 read'], [/\b(the |any |a )?fetched (primary source|sources?|pages?|reports?|article|records?|route lists?|list|table|HDB list)\b/gi, (m, x, y) => `${x ?? ''}${y} read`], [/\bfetched HDB\b/g, 'HDB'],
  [/\bre-fetched\b/g, 're-read'], [/\bnot fetched\b/g, 'not read'], [/\bfetched\b/g, 'read'], [/\bread read\b/g, 'read'], [/\ba primary source read for\b/gi, 'A primary source for'],
  [/\bdisputes\[\]/gi, 'Disputes'], [/\bin Disputes\b/g, 'under Disputes'], [/\bunder disputes\b/g, 'under Disputes'], [/\blisted in disputes\b/g, 'listed under Disputes'], [/, and disputes\)/g, ', and Disputes)'], [/\bsee (?:the )?(?:notable \S+ and )?disputes\b/gi, (m) => (m[0] === 'S' ? 'See Disputes' : 'see Disputes')],
  [/\bin the project data\b/g, 'in this tool'], [/\bowner may\b.*?(?=\.|$)/g, ''],
  [/, per the project's rule for events from 2023/g, ''], [/ \(numbers only; event after 2022\)/g, ''], [/ by design \(numbers only\)/g, ' (numbers only)'],
  [/\s+([.,;)])(?!\.\.)/g, '$1'], [/\(\s*\)/g, ''], [/\.\s*\.(?!\.)/g, '.'], [/\s{2,}/g, ' '], [/^www\./, 'The www.'],
];
export function plainText(t) {
  let out = String(t).trim();
  for (const [re, to] of PLAIN) out = out.replace(re, to);
  return out.trim().replace(/^no leader is/, 'No leader is');
}
const low = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// ---------- sources ----------
const SITES = [
  [/8000ers\.com/, '8000ers.com'], [/wikipedia\.org/, 'Wikipedia'], [/explorersweb\.com/, 'ExplorersWeb'],
  [/americanalpineclub\.org/, 'American Alpine Journal'], [/himalayandatabase\.com/, 'Himalayan Database'], [/alanarnette\.com/, 'Alan Arnette\u2019s site'],
];
/** The short name a source is shown by when names are hidden: one with a person in it is not used. */
const SITE_UNNAMED = { 'Alan Arnette\u2019s site': 'A climbing news site' };
export const siteOf = (url) => SITES.find(([re]) => re.test(url))?.[1] ?? new URL(url).hostname.replace(/^www\./, '');
const SOURCE_LABEL = {
  leaderSource: 'leader', leaderSource2: 'leader', leaderAlsoSupportedBy: 'leader', leaderNoteSource: 'leader', teamSource: 'team', styleSource: 'style', styleAlsoSupportedBy: 'style',
  dateSource: 'date', nationalitySource: 'nationality', nationalitySources: 'nationality', nameSource: 'name', gradeSource: 'grade', gradeSources: 'grade', gradeNoteSources: 'grade', gradeAlsoSupportedBy: 'grade', descriptionSources: 'line',
};

/** What a source without a quotation supports, in our own words; null when the research has no note. */
function noteOf(o, about) {
  if (!o.usedFor) return !o.quote && SOURCE_LABELS.has(about) ? `the ${about}` : about;
  const said = o.supports ? o.supports.replace(/^[a-z]+$/, 'the $&') : null; // "line" is "the line"
  const first = said ?? (SOURCE_LABELS.has(about) && !o.usedFor.includes(about) ? `the ${about}, with ${o.usedFor}` : o.usedFor);
  return o.alsoThere ? `${first.replace(/\.$/, '')}. Also there: ${o.alsoThere}` : first;
}
const SOURCE_LABELS = new Set(Object.values(SOURCE_LABEL));

/** The sources of one peak, each URL and quote (or passage) once. add() returns the place of a source. */
function sourceTable() {
  const urls = [], list = [], at = new Map();
  return {
    urls, list,
    add(url, quote, about = null, passage = null) {
      if (!/^https:\/\//.test(url)) throw new Error(`source address is not https: ${url}`);
      const q = quote ? plainQuote(quote) : null, key = `${url}\n${passage ? `#${passage}` : q ?? ''}`;
      if (!at.has(key)) {
        let u = urls.indexOf(url);
        if (u < 0) u = urls.push(url) - 1;
        at.set(key, list.push(about ? [u, q, plainText(about), ...(passage ? [1] : [])] : [u, q]) - 1);
      }
      return at.get(key);
    },
  };
}
const SOURCE_KEYS = ['alsoSupportedBy', 'alsoSupportedBy2', 'corroboration', 'extraSources', 'sources_extra', 'additionalSources', 'otherSources', 'moreSources', 'sources', 'otherQuotes', 'secondSource', 'dateVersions', ...Object.keys(SOURCE_LABEL)];
/** Every source written inside a value, however it is nested. */
function collect(v, src, out, about = null) {
  if (Array.isArray(v)) { for (const x of v) collect(x, src, out, about); return out; }
  if (!isObj(v)) return out;
  const url = v.url ?? v.sourceUrl;
  if (url) out.push(src.add(url, v.quote, noteOf(v, v.supports ?? about), v.passage));
  for (const k of SOURCE_KEYS) if (v[k] && typeof v[k] === 'object') collect(v[k], src, out, SOURCE_LABEL[k] ?? about);
  return out;
}
const uniq = (a) => [...new Set(a)];
/** Reads all source fields of an object and marks them as read. */
function sourcesOf(r, o, src) {
  const out = [];
  if (r.get('sourceUrl')) out.push(src.add(o.sourceUrl, o.quote, noteOf(o, null), o.passage));
  for (const k of ['quote', 'usedFor', 'alsoThere', 'passage']) r.get(k);
  for (const k of SOURCE_KEYS) if (r.has(k) && typeof o[k] === 'object') { collect(r.get(k), src, out, SOURCE_LABEL[k] ?? null); }
  return uniq(out);
}

// ---------- small parts ----------
const clean = (o) => { for (const k of Object.keys(o)) if (o[k] === null || o[k] === undefined || o[k] === false || o[k] === '' || (Array.isArray(o[k]) && !o[k].length)) delete o[k]; return o; };
const people = (v) => (v ?? []).map((p) => {
  if (typeof p === 'string') { const m = /^(.*?)\s*\(([A-Z][A-Za-z]{0,3}|[A-Z][a-z]+)\)$/.exec(p); return m ? [m[1], m[2]] : [p]; }
  return p.nationalityAsGiven ? [p.name, p.nationalityAsGiven] : [p.name];
});
export function seasonKey(season, date) {
  const s = String(season ?? '').toLowerCase();
  if (/winter/.test(s) && !/after the (first )?winter/.test(s.slice(0, 20)) && s.search(/winter/) < 24) return 'winter';
  const m = /(pre-monsoon|post-monsoon|spring|autumn|summer|monsoon)/.exec(s);
  if (m) return { 'pre-monsoon': 'spring', 'post-monsoon': 'autumn', monsoon: 'summer' }[m[1]] ?? m[1];
  return null; // a month is not turned into a season: the sources do not agree where one ends
}
/** Oxygen as the style text states it. Anything not plainly stated is "not recorded". */
export function oxygenOf(style) {
  const s = String(style ?? '').toLowerCase();
  if (!/oxygen/.test(s) || /oxygen (use )?not (stated|mentioned)|no supplemental oxygen stated|planned without|oxygen status conflicts|same marker it gives/.test(s)) return null;
  // Members of one party differ, or the sources do.
  if (/of the (seven|four|five) (are )?without|shows one of the four without|with oxygen.*\bwithout\b|four summiters without oxygen and one with|neither speed climber|marks only|marks reichardt but not/.test(s)) return 'mixed';
  if (/none of the traverses was done without/.test(s)) return 'used';
  const NONE = /\b(no|without|nor|neither)\b[^.;]{0,60}?\boxygen|no-oxygen|did not use oxygen|oxygen[^.;]{0,16}not used|oxygen kept at base camp/g;
  const none = NONE.test(s), rest = s.replace(NONE, '');
  const used = /oxygen (was |')?used|used supplement\w+ oxygen|'used' boxe?s? ticked|on oxygen|with (supplement\w+ |bottled )?oxygen|out of oxygen|oxygen (ran out|from|above|only|on|taken overnight|for sleeping)|(^|[;,(] ?|and |ropes?, |style; )(supplement\w+|bottled) oxygen/.test(rest);
  return none && used ? 'mixed' : none ? 'none' : used ? 'used' : null;
}
export const styleKeys = (style) => {
  const s = String(style ?? '').toLowerCase(), out = [];
  if (/alpine[- ]style/.test(s)) out.push('alpine');
  if (/\bsolo\b|\balone\b/.test(s) && !/claimed solo|'solo' is not used|two climbers|in the lead/.test(s)) out.push('solo');
  if (/expedition style|siege|fixed (rope|camp)|high camps|rope fixed|of fixed rope/.test(s.replace(/\b(no|without)\b[^.;]*?fixed (ropes?|camps?)( or ropes?|, no fixed camps)?/g, ''))) out.push('expedition');
  return out;
};
const NOTE_KEYS = ['note', 'dateNote', 'peopleNote', 'leaderNote', 'aajNote', 'aajDates', 'aajDetail', 'aajUpdate'];
function notesOf(r, o, src, extra) {
  const out = [];
  for (const k of NOTE_KEYS) {
    if (!r.has(k)) continue;
    const v = r.get(k);
    if (typeof v === 'string') out.push(plainText(v));
    else { if (v.text) out.push(plainText(v.text)); else if (v.date || v.route) out.push(plainText([v.date, v.route].filter(Boolean).join(', '))); extra.push(...collect(v, src, [])); }
  }
  if (typeof o.corroboration === 'string') out.push(plainText(r.get('corroboration')));
  return out.filter((t) => t && !/^leader and expedition added|^expedition leader per the AAJ/i.test(t));
}

/** One dated climb, attempt or descent. */
function event(o, where, src) {
  const r = reader(o, where), extra = [];
  const s = sourcesOf(r, o, src);
  const notes = notesOf(r, o, src, extra);
  if (r.get('derived')) notes.push('Worked out from the list named as the source; no source states it as a first.');
  const style = r.get('style') ? plainText(o.style) : null;
  const refined = r.get('dateRefined');
  if (refined) { extra.push(...collect(refined, src, [])); }
  const party = r.get('summitPartyFromAaj');
  if (party) { notes.push(`Summit party: ${party.people.map((p) => p.name).join(', ')}. ${plainText(party.note ?? '')}`.trim()); extra.push(...collect(party, src, [])); }
  if (r.get('status')) notes.push(o.status === 'reported' ? 'Reported; no second source confirms it.' : `${plainText(o.status)[0].toUpperCase()}${plainText(o.status).slice(1)}.`);
  const alt = r.get('alternativeClaim');
  const high = r.get('highPoint') ?? (r.get('highPointM') ? `${o.highPointM.toLocaleString('en-GB')} m` : null);
  r.get('highPointM');
  const reached = r.get('summitReached');
  const out = clean({
    what: r.get('what') ? plainText(o.what) : null,
    date: refined?.date ?? r.get('date') ?? (r.get('year') ? String(o.year) : null), season: r.get('season') ? plainText(o.season) : null,
    key: seasonKey(o.season, o.date),
    team: r.get('team') ? plainText(o.team) : null, people: people(r.get('people')), leader: r.get('leader') ? plainText(o.leader) : null,
    style, ox: oxygenOf(style), how: styleKeys(style),
    high: high ? plainText(high) : null, top: reached && reached !== 'main' ? reached : null,
    disputed: r.get('disputed') === true, why: r.get('disputeNote') ? plainText(o.disputeNote) : null,
    notes, other: alt ? event(alt, `${where}.alternativeClaim`, src) : null,
    s: uniq([...s, ...extra]),
  });
  r.get('date'); r.get('route'); r.get('text'); r.get('year');
  r.done();
  return out;
}

// ---------- routes ----------
const DIRECTIONS = [
  ['North-east', /north-?\s?east|\bNE\b/i], ['North-west', /north-?\s?west|\bNW\b/i], ['South-east', /south-?\s?east|\bSE\b/i], ['South-west', /south-?\s?west|\bSW\b/i],
  ['North', /\bnorth|\bN\b/i], ['South', /\bsouth|\bS\b/i], ['East', /\beast|kangshung/i], ['West', /\bwest/i],
];
const ORDER = ['North', 'North-east', 'East', 'South-east', 'South', 'South-west', 'West', 'North-west'];
const firstDirection = (t) => {
  let best = null, pos = Infinity;
  for (const [label, re] of DIRECTIONS) { const m = re.exec(t); if (m && m.index < pos) { pos = m.index; best = label; } }
  return best;
};
// Faces with a name of their own, as climbers know them.
const NAMED_SIDES = { 'nanga-parbat': [[/^South-west ridge between/, 'Diamir side and Mazeno Ridge'], [/^Rakhiot|Rakhiot Peak|^North face/i, 'Rakhiot side'], [/^Rupal|Rupal/i, 'Rupal side'], [/Diamir|Mazeno/i, 'Diamir side and Mazeno Ridge']] };
const SUBPEAKS = {
  kangchenjunga: [[/^Yalung Kang/, 'Yalung Kang (west summit)'], [/^Kangchenjunga Central/, 'Central summit'], [/^Kangchenjunga South/, 'South summit'], [/^Kangbachen/, 'Kangbachen']],
  lhotse: [[/^Lhotse Shar - Lhotse Middle/, 'Summit ridge'], [/^Lhotse Shar/, 'Lhotse Shar'], [/^Lhotse Middle/, 'Lhotse Middle']],
  'broad-peak': [[/^Broad Peak Central/, 'Central summit'], [/^Broad Peak North/, 'North summit']],
  'gasherbrum-ii': [[/Gasherbrum II East - Northeast Ridge/, 'Gasherbrum II East']],
};
// Lines whose own words for the side start with the neighbouring face.
const SIDE_FIXES = [['dhaulagiri', /^Southwest Pillar$/, 'South-west'], ['cho-oyu', /^Southwest Ridge direct/, 'South-west'], ['makalu', /^Left edge of West Face/, 'West']];
/** The heading a route stands under, from the research's own words for its side. */
export function sideGroup(peakId, name, side) {
  for (const [re, label] of SUBPEAKS[peakId] ?? []) if (re.test(name)) return [label, 20 + SUBPEAKS[peakId].findIndex((x) => x[1] === label)];
  if (NAMED_SIDES[peakId]) for (const [re, label] of NAMED_SIDES[peakId]) if (re.test(side) || re.test(name)) return [label, ['Rakhiot side', 'Rupal side', 'Diamir side and Mazeno Ridge'].indexOf(label)];
  const fixed = SIDE_FIXES.find(([p, re]) => p === peakId && re.test(name));
  const d = fixed ? fixed[2] : side ? firstDirection(side.replace(/^from Camp III on the normal route to the /, '')) ?? firstDirection(name) : null;
  return d ? [`${d} side`, ORDER.indexOf(d)] : ['Side not stated', 40];
}
export function statusKey(status) {
  if (/^disputed|disputed\/unverified|^unconfirmed/.test(status)) return 'disputed';
  if (/^attempted|^subsidiary-summit-only/.test(status)) return 'attempted';
  if (/^skied once/.test(status)) return 'descent';
  if (/^climbed/.test(status)) return 'climbed';
  throw new Error(`status not known: ${status}`);
}
/** What a grade text is a grade of. Only a grade for the whole climb is shown without a label. */
export function gradeScope(g) {
  if (/angles only/i.test(g)) return 'angle';
  if (/^(TD|AD|ED|alpine PD|Russian 6B|VI 5\.10d|6b A2)/.test(g)) return 'whole';
  if (/^(M5, 5\.9|IV-V M4\+|M6, 90|UIAA IV to V, 50|VII 5\.9|ABO|ED|90° ice and M6|M4\/MF|'not very difficult \(UIAA)/.test(g)) return 'whole';
  const letters = /UIAA|\b(grade|graded|class|difficulty|rated)\b|\bV I?|\b[MA]\d|\bWI ?\d|\bVI?\b|\bIV\b|\b5\.\d/i.test(g.replace(/no (technical |formal |overall |letter )?grade[^.;)]*/gi, '').replace(/no letter grade[^.;)]*/gi, ''));
  return letters ? 'part' : 'angle';
}

/** Lines added to a route after its description was written; a line already inside it is not repeated. */
function additions(v, src, base, where) {
  const out = [];
  for (const [i, x] of (v ?? []).entries()) {
    const r = reader(x, `${where}[${i}]`), s = sourcesOf(r, x, src);
    for (const k of ['kind', 'field', 'value', 'previousValue', 'people', 'leader']) r.get(k);
    const notes = notesOf(r, x, src, s);
    const text = r.get('text') ? plainText(x.text) : null, date = r.get('date');
    r.done();
    const label = x.field === 'description' ? 'line' : x.field ? x.field.replace(/^.*\./, '').replace(/\[\d+\]/, '') : null;
    if (!text) { out.push({ s, only: true, label }); continue; }
    if (low(base).includes(low(text))) { out.push({ s, only: true }); continue; }
    // A line that only says what a quotation is about is the quotation's label, not a statement.
    if (!/[.;:]/.test(text.replace(/\bca\.|\bno\./g, '')) && text.length < 70 && s.length) { out.push({ s, only: true, label: text }); continue; }
    const who = !date && x.leader && !low(text).includes(low(x.leader.split(' ').pop())) ? ` Leader: ${plainText(x.leader)}.` : '';
    out.push({ d: date ?? undefined, t: text + who, s, notes: notes.filter((n) => !/^further supporting/.test(n)) });
  }
  return out;
}

function route(o, peakId, i, src) {
  const where = `${peakId}.routes[${i}]`, r = reader(o, where);
  const name = plainText(r.get('name')), side = r.get('side') ? plainText(o.side).replace(/ AAJ pass:.*$/, '') : null;
  const desc = r.get('description') ? plainText(o.description) : null;
  const s = sourcesOf(r, o, src);
  r.get('id');
  const status = plainText(r.get('status')), key = /link-?up/i.test(name) ? 'link-up' : statusKey(o.status);
  const [group, groupOrder] = sideGroup(peakId, name, side ?? '');
  const points = (r.get('notable') ?? []).map((t) => ({ t: plainText(t) })), more = [];
  for (const k of ['aajNotes', 'descriptionAdditions', 'aajAdditions']) more.push(...additions(r.get(k), src, desc ?? '', `${where}.${k}`));
  if (r.get('descriptionAddedFromAaj')) more.push(...additions([{ text: o.descriptionAddedFromAaj }], src, desc ?? '', where));
  const known = points.map((p) => p.t).join(' ');
  for (const k of ['notableAaj', 'notableAdditions']) points.push(...additions(r.get(k), src, known, `${where}.${k}`));
  const repeats = [r.get('repeats') ? { t: plainText(o.repeats) } : null, ...additions(r.get('repeatsAaj'), src, o.repeats ?? '', `${where}.repeatsAaj`)].filter(Boolean);
  const split = (list) => { const text = []; for (const x of list) { if (x.only) s.push(...x.s); else text.push(clean({ d: x.d, t: x.t, n: x.notes, s: x.s })); } return text; };

  const gradeText = r.get('grade') ? plainText(o.grade) : null;
  const also = [r.get('gradeAlsoGiven')].flat().filter(Boolean).map((x) => plainText(x.grade)).concat((r.get('gradeAdditions') ?? []).map((x) => plainText(x.text)));
  s.push(...collect([o.gradeAlsoGiven, o.gradeAdditions].flat().filter(Boolean), src, [], 'grade'));
  const difficulty = r.get('difficultyAsGiven'); if (difficulty) s.push(...collect(difficulty, src, [], 'difficulty'));
  const gnote = r.get('gradeNote') ?? difficulty?.text ?? null;

  const ev = (k) => { const v = r.get(k); return v && (v.date || v.people?.length || v.team) ? event(v, `${where}.${k}`, src) : null; };
  const fa = ev('firstAscent');
  const attempts = [ev('bestAttempt'), ev('attempt'), ev('highPoint'), ...(r.get('attemptsFromAaj') ?? []).map((x, j) => event(x, `${where}.attemptsFromAaj[${j}]`, src)),
    ...(r.get('attempts') ?? []).map((x, j) => ({ ...event(x, `${where}.attempts[${j}]`, src), what: plainText(x.text) }))].filter(Boolean);
  const claim = ev('disputedEarlierClaim'), down = ev('firstDescent');
  const variations = (r.get('variations') ?? []).map((v, j) => {
    const vr = reader(v, `${where}.variations[${j}]`), vs = sourcesOf(vr, v, src);
    const out = clean({ name: plainText(vr.get('name')), date: vr.get('date'), people: people(vr.get('people')), n: vr.get('ascentsPer8000ers'), notes: notesOf(vr, v, src, vs).concat(split(additions(vr.get('aajNotes'), src, '', 'v')).map((x) => { vs.push(...(x.s ?? [])); return x.t; })), s: vs });
    vr.done(); return out;
  });
  const leaders = (r.get('leaderAlsoGiven') ?? []).map((x) => { s.push(...collect(x, src, [], 'leader')); return `Leader also given as ${x.leader}: ${plainText(x.note)}.`; });
  const winterNote = r.get('firstWinterAscentNote');
  const moreText = split(more), pointText = split(points), repeatText = split(repeats);
  const out = clean({
    id: `r${i + 1}`, name, aka: (r.get('alsoKnownAs') ?? []).map(plainText), side, group, go: groupOrder,
    summit: r.get('summit') ? plainText(o.summit) : null,
    normal: r.get('isNormalRoute') === true, live: r.get('matchesProjectRouteId'),
    status: key, statusText: /^(climbed|attempted-only|attempted|disputed)$/.test(status) ? null : status.replace('attempted-only', 'attempted only').replace('subsidiary-summit-only', 'reached a lower summit only'),
    statusNote: r.get('statusNote') ? plainText(o.statusNote) : null,
    desc, more: moreText, grade: gradeText, scope: gradeText ? gradeScope(gradeText) : null, gradeAlso: also, gradeNote: gnote ? plainText(gnote) : null,
    fa, claim, winter: ev('firstWinterAscent'), winterNote: winterNote ? plainText(winterNote) : null,
    seasons: (r.get('otherSeasonFirsts') ?? []).map((x, j) => event(x, `${where}.otherSeasonFirsts[${j}]`, src)),
    down, attempts, repeats: repeatText, points: [...pointText, ...leaders.map((t) => ({ t }))], variations, s: uniq(s),
  });
  if (out.fa) for (const k of ['fa', 'winter']) if (out[k]?.disputed) out.anyDisputed = true;
  r.done();
  return out;
}

// ---------- seasons ----------
const URL_RE = /https?:\/\/[^\s;,)\]]+/g;
/** A paragraph that carries its addresses in the text: they become sources and leave the text. */
function paragraph(text, src, fallback = [], about = 'this note on the seasons') {
  const s = [...text.matchAll(URL_RE)].map((m) => src.add(m[0].replace(/[.]$/, ''), null, UNQUOTED_SITES.test(m[0]) ? about : null));
  const t = plainText(text.replace(/\s*Sources?:\s*(?=https?:|Himalayan|ExplorersWeb)[\s\S]*$/, '').replace(/\s*[([]\s*(?:https?:\/\/[^\s)\]]+[\s;,]*)+[)\]]/g, '').replace(URL_RE, '').replace(/\s*[;,]\s*(?=[.)]|$)/g, ''));
  const named = SITES.filter(([, label]) => new RegExp(`${label.replace(/\u2019s site/, '').replace('American Alpine Journal', 'AAJ|American Alpine Journal|Hawley').replace('Himalayan Database', 'Himalayan Database|HDB').replace('Alan Arnette', 'Arnette|alanarnette')}`).test(text)).map(([, l]) => l);
  return clean({ t, s: s.length ? uniq(s) : fallback, named: s.length ? [] : named });
}
/** Notes about how the research was done are not about the mountain. */
const PROCESS_NOTE = /^Checker note|carries the notice|nothing on the site may be copied|quotes joined with|^The Himalayan Database covers|column|two figures per route/i;
function seasons(o, peakId, src, winterSources) {
  const where = `${peakId}.seasons`, r = reader(o, where);
  const usual = r.get('usualSeasons').map((u, i) => {
    const ur = reader(u, `${where}.usualSeasons[${i}]`), out = clean({ season: plainText(ur.get('season')), key: seasonKey(u.season), months: plainText(ur.get('months')), note: plainText(ur.get('note')), s: sourcesOf(ur, u, src) });
    ur.done(); return out;
  });
  const winter = paragraph(r.get('winter'), src, [], 'the account of winter climbing');
  winter.s = uniq([...(winter.s ?? []), ...collect(r.get('winterSources'), src, []), ...winterSources]);
  const listed = (k) => split2(additions(r.get(k), src, '', `${where}.${k}`));
  const split2 = (l) => l.filter((x) => !x.only).map((x) => clean({ t: x.t, s: x.s })).concat(l.filter((x) => x.only && x.label).map((x) => ({ t: x.label, s: x.s })));
  const aaj = collect(r.get('aajSources'), src, []);
  const notes = r.get('notes').filter((t) => !PROCESS_NOTE.test(t)).map((t) => paragraph(t, src, /AAJ/.test(t) ? aaj : []));
  const out = clean({ usual, winter, winterMore: [...listed('winterAaj'), ...listed('winterAdditions')], notes: [...notes, ...listed('aajNotes'), ...listed('notesAdditions')].filter((n) => n.t && (n.s || n.named)) }); // a note that neither links nor names a source is not shown
  r.done();
  return out;
}

// ---------- what could not be found ----------
// Kept: gaps in what is known about the mountain. Left out: notes on how pages were reached or
// checked, and questions a later reading answered.
const ANSWERED = /^\[(Resolved|Answered)|^\[aaj-pass\] Answered/i;
const PROCESS = /redirect|^American Alpine Journal: read in the|online query pages were not used|for .manaslu. \(222|most short journal notes give|was not read in this pass|route-diagram pages|not recorded here by design|quoted as shown without|proxy|refused by the network|host refused|HTTP \d|HTTP 429|^Checker: (every|route list|no climbed|comparison)|^Checker comparison|re-fetched|has now been read|now read:|^\[aaj-pass\] Not read|^\[aaj-pass\] Dates of AAJ notes|hosts? (outside|not reachable)|carries the notice|nothing on the site may be copied|could not be fetched|returned an empty result|not applicable|nothing on the site may be copied|covers Nepal|does not cover Pakistan|was not used|himalayandatabase\.com serves|Column headings|was not downloaded|pages that do not exist|photo-topo|not reproduced|route index used for|download id=|Himalayan Journal|cited sources|\bnotFound\b.*answers|site search|were not needed for any entry|for the (route )?omission check|taken from the volume year|Years for several AAJ|was (read by|not located)|where a note prints no year/i;
export const keptGap = (t) => !ANSWERED.test(t) && !PROCESS.test(t);

/** Whether a later answer is about this open question: its words are nearly all in it. */
function sameQuestion(item, t) {
  const words = low(item).split(' ').filter((w) => w.length > 3), there = new Set(low(t).split(' '));
  return words.length > 2 && words.filter((w) => there.has(w)).length / words.length > 0.8;
}

/** Sorts by the first date in a date text; undated entries come last. */
export const dateKey = (d) => /\d{4}(-\d\d){0,2}/.exec(d ?? '')?.[0] ?? '9999';

/** An address written inside a sentence becomes a source of that entry and leaves the sentence. */
function moveLinks(o) {
  const found = [], take = (t) => { const m = t.match(URL_RE); if (!m) return t; found.push(...m.map((u) => u.replace(/\.$/, ''))); return dropLinks(t); };
  for (const [k, v] of Object.entries(o)) {
    if (/url|quote/i.test(k)) continue;
    if (typeof v === 'string') o[k] = take(v); else if (Array.isArray(v) && k !== 'people') o[k] = v.map((x) => (typeof x === 'string' ? take(x) : x));
  }
  if (found.length && (o.sourceUrl || o.url || Array.isArray(o.sources))) o.extraSources = [...(o.extraSources ?? []), ...found.map((url) => ({ url }))];
}
const dropLinks = (t) => t.replace(/\s*[([]\s*(?:https?:\/\/[^\s)\]]+[\s;,]*)+[)\]]/g, '').replace(URL_RE, '').replace(/\s*[;,:]\s*(?=[.)]|$)/g, '');

// ---------- one peak ----------
export function buildPeak(research) {
  // A route's research id inside a sentence is replaced by the route's name.
  const ids = research.routes.filter((x) => x.id.includes('-')).sort((a, b) => b.id.length - a.id.length);
  const named = (v) => {
    if (typeof v === 'string') return /\s/.test(v) ? ids.reduce((t, x) => (t.includes(x.id) ? t.replace(new RegExp(`'?(?<![\\w/-])${x.id}(?![\\w-])'?`, 'g'), `\u201c${x.name}\u201d`) : t), v) : v;
    if (Array.isArray(v)) return v.map(named);
    if (!isObj(v)) return v;
    const out = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, /quote|url/i.test(k) ? x : named(x)]));
    if (!('usualSeasons' in v)) moveLinks(out);
    return out;
  };
  const o = named(research);
  const id = o.peakId, r = reader(o, id), src = sourceTable();
  r.get('peakId');
  const sum = r.get('summary'), sr = reader(sum, `${id}.summary`);
  const firsts = FIRSTS.map((k) => {
    const v = sr.get(k), note = sr.get(`${k}Note`);
    const e = v ? event(v, `${id}.summary.${k}`, src) : { none: true };
    if (note) {
      const texts = typeof note === 'string' ? [note] : [note.text, note.aajPass?.text].filter(Boolean);
      e.gap = texts.map((t) => plainText(t)
        .replace(/^Still (?:null|empty):\s*/i, '').replace(/^DISPUTED, left empty:\s*/, '').replace(/^Not sourced, left empty\.\s*/, '')
        .replace(/ See Disputes and the two 'claimed' entries in otherFirsts\./, ' See Disputes.').replace(/ The headline field is still left empty because /, ' ').replace(/; the owner may now prefer[^.]*\./, '.')
        .replace(/ and is held in firstSoloDisputedClaim and/, ' and is listed').replace(/\blisted in disputes\b/, 'listed under Disputes'));
      e.s = uniq([...(e.s ?? []), ...collect(note, src, []), ...collect(note.aajPass, src, [])]);
    }
    return { kind: k, ...e };
  });
  const claim = sr.get('firstSoloDisputedClaim');
  const other = sr.get('otherFirsts').map((x, i) => event(x, `${id}.summary.otherFirsts[${i}]`, src));
  if (claim) other.unshift(event(claim, `${id}.summary.firstSoloDisputedClaim`, src));
  sr.done();
  const routes = r.get('routes').map((x, i) => route(x, id, i, src));
  const timeline = r.get('notable').map((x, i) => {
    const nr = reader(x, `${id}.notable[${i}]`), extra = [], s = sourcesOf(nr, x, src);
    const out = clean({ date: nr.get('date'), kind: nr.get('kind'), title: plainText(nr.get('title')), text: plainText(nr.get('text')), people: people(nr.get('people')), leader: nr.get('leader') ? plainText(x.leader) : null, disputed: nr.get('disputed') === true, notes: notesOf(nr, x, src, extra), s: uniq([...s, ...extra]) });
    nr.done(); return out;
  }).map((x, i) => [x, i]).sort(([a, i], [b, j]) => dateKey(a.date).localeCompare(dateKey(b.date)) || i - j).map(([x]) => x);
  const disputes = r.get('disputes').map((x, i) => {
    const dr = reader(x, `${id}.disputes[${i}]`);
    const out = clean({ what: plainText(dr.get('what')), note: dr.get('note') ? plainText(x.note) : null, versions: dr.get('versions').map((v, j) => {
      const vr = reader(v, `${id}.disputes[${i}].versions[${j}]`), c = plainText(vr.get('claim')), n = vr.get('note'), s = sourcesOf(vr, v, src);
      if (vr.get('alsoQuoted')) s.push(src.add(v.sourceUrl, v.alsoQuoted));
      vr.done();
      return clean({ c, n: n && !/existing entry/i.test(n) ? plainText(n) : null, s });
    }) });
    dr.done(); return out;
  });
  const se = seasons(r.get('seasons'), id, src, firsts[1].s ?? []);
  const later = [...(o.notFoundAajPass ?? []), ...(o.notFoundResolved ?? []), ...(o.notFoundAnswered ?? []), ...(o.notFoundAnsweredByAaj ?? [])].map((x) => {
    const said = x.answer ?? x.resolution ?? x.text ?? '';
    const open = x.status ? !/^answered|^superseded/i.test(x.status) : x.fullyAnswered === false || /^(Not |Partly|No |Still)/.test(said) || /still not found/i.test(said);
    return { x, said, open };
  });
  const gaps = r.get('notFound').filter(keptGap).map((t) => {
    const hit = later.find(({ x }) => sameQuestion(x.item, t));
    if (hit && !hit.open) return null;
    const text = plainText(t).replace(/^./, (c) => c.toUpperCase());
    return hit?.said ? clean({ t: text, a: plainText(hit.said), s: uniq(collect(hit.x, src, [])) }) : { t: text };
  }).filter((g) => g?.t);
  r.done();
  return { v: 1, peakId: id, names: true, firsts, other, routes, seasons: se, timeline, disputes, gaps, urls: src.urls, src: src.list };
}

/** The same peak with nothing that can name a person: masked texts, no quotes, no addresses. */
export function unnamed(full) {
  const TEXT = new Set(['what', 'team', 'leader', 'style', 'high', 'why', 'name', 'side', 'summit', 'statusText', 'statusNote', 'desc', 'grade', 'gradeNote', 'winterNote', 'season', 'months', 'note', 't', 'c', 'n', 'a', 'title', 'text']);
  const walk = (v, k) => {
    if (typeof v === 'string') return TEXT.has(k) ? maskText(v) : v;
    if (Array.isArray(v)) {
      if (k === 'people') return v.map((p) => (p[1] ? ['', maskText(p[1])] : ['']));
      if (['aka', 'gradeAlso', 'notes', 'gap', 'n'].includes(k)) return v.map((x) => (typeof x === 'string' ? maskText(x) : walk(x, null)));
      if (k === 'named') return v.map((x) => SITE_UNNAMED[x] ?? x);
      return v.map((x) => walk(x, k === 's' ? 's' : null));
    }
    if (!isObj(v)) return v;
    const out = {};
    for (const [kk, x] of Object.entries(v)) if (kk !== 'leader' && kk !== 'urls' && kk !== 'src') out[kk] = walk(x, kk);
    return out;
  };
  const out = walk(full, null);
  out.names = false;
  // A source keeps its site and nothing else.
  const sites = [];
  out.src = full.src.map(([u]) => { const n = siteOf(full.urls[u]), l = SITE_UNNAMED[n] ?? n; let i = sites.indexOf(l); if (i < 0) i = sites.push(l) - 1; return i; });
  out.urls = sites;
  return out;
}

export const countsOf = (p) => ({
  routes: p.routes.length, climbed: p.routes.filter((r) => r.status === 'climbed').length, timeline: p.timeline.length, disputes: p.disputes.length, gaps: p.gaps.length, sources: p.urls.length, quotes: p.src.filter((s) => s[1]).length, noted: p.src.filter((s) => s[3]).length,
});

/** Every file of data/history as text, keyed by its path below that folder. */
export function buildAll(dir = RESEARCH) {
  unknown.length = 0;
  const files = {}, index = { v: 1, peaks: {} };
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
    const o = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    if (`${o.peakId}.json` !== f) throw new Error(`${f} holds peak ${o.peakId}`);
    const full = buildPeak(o);
    files[f] = `${JSON.stringify(full)}\n`;
    files[`unnamed/${f}`] = `${JSON.stringify(unnamed(full))}\n`;
    index.peaks[o.peakId] = countsOf(full);
  }
  if (unknown.length) throw new Error(`Research fields this build does not know:\n  ${uniq(unknown.map((u) => u.replace(/\[\d+\]/g, '[]'))).join('\n  ')}`);
  files['index.json'] = `${JSON.stringify(index, null, 1)}\n`;
  return files;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = buildAll();
  if (process.argv.includes('--capitals')) {
    const c = new Map();
    for (const [f, t] of Object.entries(files)) if (/^[a-z0-9-]+\.json$/.test(f) && f !== 'index.json') unknownCapitals(JSON.parse(t), c);
    for (const [w, n] of [...c].sort((a, b) => b[1].n - a[1].n)) console.log(n.n, w, '|', n.ex);
  } else if (process.argv.includes('--check')) {
    const stale = Object.keys(files).filter((f) => { try { return fs.readFileSync(path.join(OUT, f), 'utf8').replace(/\r\n/g, '\n') !== files[f]; } catch { return true; } });
    if (stale.length) { console.error(`Out of date: ${stale.join(', ')}. Run node tools/build_history.mjs`); process.exit(1); }
    console.log(`data/history is up to date (${Object.keys(files).length} files)`);
  } else {
    fs.mkdirSync(path.join(OUT, 'unnamed'), { recursive: true });
    for (const [f, t] of Object.entries(files)) fs.writeFileSync(path.join(OUT, f), t);
    const size = (re) => Object.entries(files).filter(([f]) => re.test(f)).reduce((n, [, t]) => n + Buffer.byteLength(t), 0);
    console.log(`${Object.keys(files).length} files; with names ${(size(/^[^/]+$/) / 1024).toFixed(0)} KB, without ${(size(/^unnamed/) / 1024).toFixed(0)} KB`);
  }
}
