#!/usr/bin/env node
// Gathers every source the tool cites into the data the References page reads.
//
//   node tools/build_references.mjs           writes data/references.json and data/references-unnamed.json
//   node tools/build_references.mjs --check   exits 1 if either file is not what the data gives today
//   node tools/build_references.mjs --review  prints labels, hidden titles and pages with no reading record
//
// Nothing on the page is typed by hand twice: addresses come from the data files, credit lines are
// cut out of the files that hold them (a line that is no longer there stops the build), and whether
// a page was read directly comes from the data's own verification fields and the research notes:
//   direct     cited by a case whose verification says that each entry was read on a fetched page; or by a
//              route history with a quotation or a note on a passage, where that peak's notes say that the
//              passages were taken from fetched pages; or listed in the notes of the independent re-check (verified/*.md); or an
//              OpenStreetMap object stored with its own time stamp and the day it was read
//   extract    listed only in the first research notes, whose method note says that no page could be opened
//   unrecorded none of these. It is never guessed.
//
// The second file is for "Show names" off, as in data/history/unnamed: a title or an address is left
// out unless every word of it is a reviewed or an ordinary word (tools/history_names.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { siteOf, plainText } from './build_history.mjs';
import { WORDS, PLACES, NAMES, ACRONYMS, HIDDEN, nameSpans } from './history_names.mjs';
import { sourceTitle } from '../app/views/history-logic.js';
import * as weather from '../core/weather.js';
import * as physiology from '../core/physiology.js';
import * as hazard from '../core/hazard.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NOTES = '../research_notes/8000m peaks simulator research foundation';
const text = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const json = (f) => JSON.parse(text(f));
const list = (dir, re = /\.json$/) => fs.readdirSync(path.join(ROOT, dir)).filter((f) => re.test(f)).sort();
const isObj = (v) => v !== null && typeof v === 'object';
const fail = (why) => { throw new Error(`build_references: ${why}`); };
/** A piece of a file, word for word. The build stops when the file no longer holds it. */
function cut(file, what) {
  const t = text(file);
  if (typeof what === 'string') return t.includes(what) ? what : fail(`${file} no longer says "${what.slice(0, 80)}"`);
  const m = what.exec(t);
  return m ? (m[1] ?? m[0]).trim() : fail(`${file} no longer holds ${what}`);
}

// ---------- one page, one entry ----------

const HDB = 'https://www.himalayandatabase.com/scripts/';
const expId = (v) => { const m = /^([A-Z0-9]{4})(\d{3})(\d{2})\d{4}(\d\d)?$/.exec(v); return m ? `${m[1]}-${m[2]}-${m[3]}${m[4] ? `-${m[4]}` : ''}` : null; };
/**
 * The page or pages one cited address stands for. Records of the Himalayan Database are served by a
 * form, so the project writes the record after the address, in three ways; all become "#<record>".
 */
export function pagesOf(raw, note = '') {
  const s = String(raw).trim().replace(/[.,;]+$/, '');
  if (/himalayandatabase\.com\/scripts\//.test(s)) {
    const script = /scripts\/(\w+\.php)/.exec(s)[1], rest = s.slice(s.indexOf(script) + script.length);
    const ids = [...rest.matchAll(/\b[A-Z0-9]{4}\d{9}(?:\d\d)?\b/g)].map((m) => expId(m[0])).filter(Boolean);
    if (!ids.length) ids.push(...[.../^#/.test(rest) ? rest.matchAll(/\b[A-Z0-9]{4}-\d{3}-\d{2}\b/g) : []].map((m) => m[0]));
    if (!ids.length) { const peak = /Peak_ID=([A-Z0-9]{4})/.exec(rest) ?? /^#([A-Z0-9]{4})\b/.exec(rest); if (peak) ids.push(peak[1]); }
    if (!ids.length && note) ids.push(...[...note.matchAll(/\b[A-Z0-9]{4}-\d{3}-\d{2}\b/g)].slice(0, 1).map((m) => m[0]));
    return ids.length ? ids.map((id) => `${HDB}${script}#${id}`) : [`${HDB}${script}`];
  }
  const u = new URL(s.replace(/\s.*$/, ''));
  u.protocol = 'https:'; u.hash = '';
  if (/^en\.(m\.)?wikipedia\.org$/.test(u.host)) {
    u.host = 'en.wikipedia.org';
    const title = u.searchParams.get('title') ?? (u.pathname.startsWith('/wiki/') ? decodeURIComponent(u.pathname.slice(6)) : null);
    if (title) return [`https://en.wikipedia.org/wiki/${encodeURI(title.replace(/ /g, '_')).replace(/\?/g, '%3F')}`];
  }
  // The two ways 8000ers.com and this project write one and the same table.
  if (/8000ers\.com$/.test(u.host) && u.searchParams.get('id')) return [`https://www.8000ers.com/cms/en/download.html?func=fileinfo&id=${u.searchParams.get('id').split(':')[0]}`];
  for (const k of [...u.searchParams.keys()]) if (/^utm_|^action$/.test(k)) u.searchParams.delete(k);
  if (!u.search) u.pathname = u.pathname.replace(/(.)\/$/, '$1/');
  return [u.href];
}
/** Two addresses of one page differ by www., a last slash or capitals in the host. */
const keyOf = (url) => url.replace(/^https:\/\/(www\.)?/, '').replace(/\/(?=$|#|\?)/, '');

// ---------- was the page read ----------

const URL_RE = /https?:\/\/[^\s|"'`<>\])]+/g;
function urlsIn(file) {
  const out = new Set();
  for (const line of text(file).split('\n')) {
    // Records of a form stand after the address, the later ones cut short: "CHOY-143-10, -143-22".
    const script = /himalayandatabase\.com\/(scripts\/\w+\.php)/.exec(line)?.[1];
    if (script) {
      let peak = null;
      for (const m of line.matchAll(/(?:\b([A-Z0-9]{4}))?-(\d{3}-\d{2})\b/g)) { peak = m[1] ?? peak; if (peak) out.add(keyOf(`https://www.himalayandatabase.com/${script}#${peak}-${m[2]}`)); }
      for (const m of line.matchAll(/Peak_ID=([A-Z0-9]{4})\b/g)) out.add(keyOf(`https://www.himalayandatabase.com/${script}#${m[1]}`));
    }
    for (const m of line.matchAll(URL_RE)) {
      // A bracket inside an address, as in Bottleneck_(K2), belongs to it.
      const u = line.slice(m.index).match(/^https?:\/\/(?:[^\s|"'`<>()\]]|\([^\s()]*\))+/)?.[0] ?? m[0];
      try { for (const p of pagesOf(u)) out.add(keyOf(p)); } catch { /* not an address */ }
    }
  }
  return out;
}
const VERIFIED = list(`${NOTES}/verified`, /\.md$/), EARLY = ['physiology_models.md', 'weather_sources.md', 'terrain_data_ue5.md', 'routes_nepal_tibet.md', 'routes_pakistan.md', 'statistics_and_safety_practice.md'];
function readingRecord() {
  const direct = new Set(), extract = new Set();
  for (const f of VERIFIED) {
    if (!/read (on|directly)|fetched/i.test(text(`${NOTES}/verified/${f}`).slice(0, 1500))) fail(`${f} no longer says how it was read`);
    for (const k of urlsIn(`${NOTES}/verified/${f}`)) direct.add(k);
  }
  for (const f of EARLY) {
    if (!/search[- ](result|engine|extract)|web[- ]search/i.test(text(`${NOTES}/${f}`).slice(0, 1500))) fail(`${f} no longer says how it was read`);
    for (const k of urlsIn(`${NOTES}/${f}`)) extract.add(k);
  }
  return (url) => { const k = keyOf(url); return direct.has(k) ? 'direct' : extract.has(k) ? 'extract' : 'unrecorded'; };
}
export const READ = ['direct', 'extract', 'unrecorded'];

// ---------- the uses ----------

/** What a source is used for. The view's words for them are in app/views/references-logic.js. */
export const USES = ['peak', 'route', 'position', 'case', 'names', 'history', 'terrain', 'weather', 'physiology', 'unreal'];

/** Physiology: what the code calls a source, and the address the notes give for it. */
const PHYSIOLOGY = [
  [/West 1999|West equation|West model/, ['https://pubmed.ncbi.nlm.nih.gov/10066724']],
  [/West & Wagner/, ['https://web.njit.edu/~bose/West-Wagner-gas-exchange.pdf']],
  [/PMC3654241/, ['https://pmc.ncbi.nlm.nih.gov/articles/PMC3654241/']],
  [/AltitudeOmics/, ['https://pubmed.ncbi.nlm.nih.gov/25271637']],
  [/Operation Everest II\b/, ['https://apps.dtic.mil/sti/html/tr/ADA181855/index.html']],
  [/WMS .*CDC/, ['https://www.cdc.gov/yellow-book/hcp/environmental-hazards-risks/high-altitude-travel-and-altitude-illness.html']],
  [/Bartsch & Swenson 2013/, ['https://amga.com/wp-content/uploads/2013/09/Bartsch-Swenson-HAI-NEJM-2013.pdf']],
  [/Richalet 2012/, ['https://pubmed.ncbi.nlm.nih.gov/22071330/']],
  [/Maggiorini 1990/, ['https://pmc.ncbi.nlm.nih.gov/articles/PMC1663993']],
  [/Summit Oxygen/, ['https://summitoxygen.com/?p=269']],
  [/J(?:ournal of)? Travel Med/, ['https://dbpia.nl.go.kr/jtm/article/5861564']],
  [/JAG\/TI|NWS/, ['https://www.noaa.gov/jetstream/synoptic/wind-chill', 'https://www.weather.gov/media/owlie/wind-chill-brochure.pdf']],
  [/Canadian guidance/, ['https://www.cbc.ca/1.1209140']],
  [/Moore & Semple/, ['https://www.qxmd.com/r/21962071']],
  [/Frontiers 2021/, ['https://www.frontiersin.org/journals/physiology/articles/10.3389/fphys.2021.696335/pdf']],
  [/Firth 2008/, ['https://pmc.ncbi.nlm.nih.gov/articles/PMC2602730']],
  [/Grocott 2009/, ['https://pubmed.ncbi.nlm.nih.gov/19129527/']],
  [/Ferretti 2024/, ['https://iris.unibs.it/bitstream/11379/620985/1/130%20Ferretti%20JP%202024.pdf']],
  [/Matthews 2020/, ['https://pmc.ncbi.nlm.nih.gov/articles/PMC7756134']],
  [/Rasmussen 2013/, ['https://pubmed.ncbi.nlm.nih.gov/23502972/']],
];
/** Weather: the pages behind each licence note and each model the app asks for. */
const WEATHER_NOTES = {
  openMeteoHostedApi: ['https://open-meteo.com/en/terms', 'https://open-meteo.com/en/pricing'],
  openMeteoData: ['https://open-meteo.com/en/licence'],
  openMeteoSelfHosted: ['https://open-meteo.com/en/licence', 'https://open-meteo.com/en/pricing'],
  ecmwfOpenData: ['https://www.ecmwf.int/en/forecasts/datasets/open-data', 'https://www.ecmwf.int/en/forecasts/datasets/aifs-machine-learning-data'],
  gfs: ['https://nomads.ncep.noaa.gov', 'https://docs.opendata.aws/noaa-gfs-pds/readme.html'],
  era5: ['https://www.ecmwf.int/node/37468'],
};
export const MODELS = {
  ecmwf_ifs025: { name: 'ECMWF IFS 0.25\u00b0', url: 'https://open-meteo.com/en/docs/ecmwf-api' },
  ecmwf_aifs025_single: { name: 'ECMWF AIFS 0.25\u00b0', url: 'https://open-meteo.com/en/docs/ecmwf-api', optional: true },
  ncep_gfs_seamless: { name: 'NOAA GFS', url: 'https://open-meteo.com/en/docs/gfs-api' },
  dwd_icon_seamless: { name: 'DWD ICON', url: 'https://open-meteo.com/en/docs/dwd-api' },
};
const strings = (v, out = []) => { if (typeof v === 'string') out.push(v); else if (isObj(v)) for (const x of Object.values(v)) strings(x, out); return out; };

// ---------- gathering ----------

function gather() {
  const peaks = json('data/peaks.json').map((p) => ({ id: p.id, name: p.name })), peakAt = (id) => { const i = peaks.findIndex((p) => p.id === id); return i < 0 ? fail(`unknown peak ${id}`) : i; };
  const refs = [], refAt = (id, name, peak) => { let i = refs.findIndex((r) => r[0] === id); if (i < 0) i = refs.push([id, name, peak]) - 1; return i; };
  const pages = new Map(), record = readingRecord(), noLink = new Map(), mapperLinks = new Set();
  /** One citation: the page, what it is used for, the peak (or -1: every peak), the route or case, and how it was read. */
  function cite(raw, use, { peak = -1, ref = -1, read = null, note = '' } = {}) {
    for (const url of pagesOf(raw, note)) {
      const k = keyOf(url), p = pages.get(k) ?? pages.set(k, { url, uses: new Map() }).get(k);
      const how = read ?? record(url), at = `${use} ${peak} ${ref}`, c = p.uses.get(at) ?? p.uses.set(at, { use, peak, ref, n: 0, read: how }).get(at);
      c.n++;
      if (READ.indexOf(how) < READ.indexOf(c.read)) c.read = how;
    }
  }

  // Peaks: the pages their summit positions are compared on.
  const summits = json('data/summit-sources.json');
  for (const p of json('data/peaks.json')) {
    // The Wikipedia figures the summit note compares; the OpenStreetMap object is cited with the route's summit.
    const s = summits[p.id];
    for (const q of [s?.wikipedia, s?.list, ...(s?.also ?? [])].filter(Boolean)) cite(q.url, 'peak', { peak: peakAt(p.id), read: 'direct' });
  }

  // Routes: the list of sources, the source of each position, and the mapped line.
  const checks = { routes: 0, positions: { waypoints: 0, sourced: 0, derived: 0, none: 0 }, stillOpen: 0 }, open = [];
  for (const f of list('data/routes')) {
    const r = json(`data/routes/${f}`), at = { peak: peakAt(r.peakId), ref: refAt(r.id, r.name, peakAt(r.peakId)) };
    for (const u of r.sources) cite(u, 'route', at);
    if (/read on fetched/.test(r.verification?.method ?? '')) checks.routes++;
    for (const w of r.waypoints) {
      checks.positions.waypoints++;
      if (w.positionSource) checks.positions.sourced++; else if (w.positionDerived) checks.positions.derived++; else checks.positions.none++;
      for (const k of ['positionSource', 'positionDerived', 'positionCrossCheck']) {
        const s = w[k];
        if (!s) continue;
        if (s.url) cite(s.url, 'position', { ...at, read: s.checkedOn && (s.osmTimestamp || s.wikipediaRevId) ? 'direct' : null });
        for (const t of strings(s.tags ?? {})) for (const m of t.matchAll(URL_RE)) mapperLinks.add(m[0]);
      }
    }
    if (r.routeLine) for (const id of [r.routeLine.osmRelationId, ...r.routeLine.osmWayIds].filter(Boolean)) cite(`https://www.openstreetmap.org/${id}`, 'position', { ...at, read: r.routeLine.checkedOn ? 'direct' : null });
    for (const t of r.verification?.stillUnverified ?? []) { if (/^\[superseded/.test(t)) continue; checks.stillOpen++; open.push({ use: 'route', peak: at.peak, ref: at.ref, t }); }
  }

  // Cases and the names in them.
  const tally = { cases: 0, quotes: 0, entries: 0, entriesCorrected: 0, notFoundQuotes: 0, removed: 0 };
  for (const { id, file, title, peakId } of json('data/cases/index.json').cases) {
    const c = json(`data/cases/${file}`), at = { peak: peakAt(peakId), ref: refAt(id, title, peakAt(peakId)) }, v = c.verification, s = v.checkSummary;
    const read = /read on a fetched page/.test(v.method) ? 'direct' : null;
    (function walk(o) {
      if (Array.isArray(o)) o.forEach(walk);
      else if (isObj(o)) { if (typeof o.url === 'string') cite(o.url, 'case', { ...at, read, note: o.note ?? '' }); for (const [k, x] of Object.entries(o)) if (k !== 'verification') walk(x); }
    }(c));
    if (fs.existsSync(path.join(ROOT, 'data/cases/names', file))) {
      const said = /script as (?:a |an )?(?:exact|verbatim) substring|verbatim on the fetched page|Pages? fetched|fetched pages?/i.test(text(`${NOTES}/cases/curation/names/${id}.notes.md`));
      for (const p of json(`data/cases/names/${file}`).people) { if (p.sourceUrl) cite(p.sourceUrl, 'names', { ...at, read: said ? 'direct' : null }); }
    }
    if (/re-fetch/.test(v.checkedBy)) tally.cases++;
    tally.quotes += s.quotesChecked ?? s.quotesCheckedAsExactSubstring ?? s.sourceQuotesChecked ?? fail(`${id}: no count of checked quotes`);
    tally.notFoundQuotes += s.quotesNotFoundOnPage ?? s.quotesNotFound ?? s.sourceQuotesNotFoundOnPage ?? s.quotesNotFoundAsWritten ?? (s.sourceQuotesChecked - s.quotesFoundVerbatim);
    tally.entries += s.timelineEntriesChecked; tally.entriesCorrected += s.timelineEntriesCorrected ?? 0;
    tally.removed += (s.timelineEntriesRemoved ?? 0) + (s.decisionPointsRemoved ?? 0) + (s.factorsRemoved ?? 0) + (s.lessonsRemoved ?? 0);
    for (const t of c.notFound) open.push({ use: 'case', peak: at.peak, ref: at.ref, t });
  }

  // Route histories: every statement that points at a passage is one citation of its page.
  const hist = { routes: 0, quotes: 0, noted: 0, disputes: 0, gaps: 0, named: 0 };
  for (const p of peaks) {
    const h = json(`data/history/${p.id}.json`), peak = peakAt(p.id), notes = `${text(`${NOTES}/route-history/${p.id}.md`)}\n${text(`${NOTES}/route-history/${p.id}.json`)}`;
    const said = /quotes?[^.]{0,160}(?:verbatim|matched|checked by script|machine-checked)|verbatim quote/i.test(notes) && /fetched/i.test(notes);
    (function walk(o, k) {
      if (Array.isArray(o)) { if (k === 's') for (const i of o) { const [u, quote, , passage] = h.src[i]; cite(h.urls[u], 'history', { peak, read: said && (quote || passage) ? 'direct' : null }); } else o.forEach((x) => walk(x, null)); } else if (isObj(o)) { if (o.named) hist.named += o.named.length; for (const [kk, x] of Object.entries(o)) if (kk !== 'src' && kk !== 'urls') walk(x, kk); }
    }(h, null));
    hist.routes += h.routes.length; hist.quotes += h.src.filter((x) => x[1]).length; hist.noted += h.src.filter((x) => x[3]).length; hist.disputes += h.disputes.length; hist.gaps += h.gaps.length;
    for (const g of h.gaps) open.push({ use: 'history', peak, ref: -1, t: g.t });
  }

  // Weather and physiology: the code names its sources, the notes give their addresses.
  for (const k of Object.keys(weather.LICENCE_NOTES)) if (!['verified', 'note'].includes(k)) { for (const u of WEATHER_NOTES[k] ?? fail(`core/weather.js has a licence note "${k}" with no page listed here`)) cite(u, 'weather'); }
  for (const id of [...weather.DEFAULT_MODELS, ...weather.OPTIONAL_MODELS]) cite((MODELS[id] ?? fail(`model ${id} has no page listed here`)).url, 'weather');
  const said = strings({ f: physiology.FLAGS, t: physiology.TIERS, a: physiology.ANCHORS, b: physiology.BOTTLES }), covered = new Set();
  const inNotes = urlsIn(`${NOTES}/physiology_models.md`);
  for (const [re, urls] of PHYSIOLOGY) {
    const hits = said.filter((s) => re.test(s));
    if (!hits.length) fail(`core/physiology.js no longer names ${re}`);
    for (const s of hits) covered.add(s);
    // The figures came from the notes, so the notes say how they were read, even where a case read the same page later.
    for (const u of urls) { if (!inNotes.has(keyOf(pagesOf(u)[0]))) fail(`physiology_models.md has no ${u}`); for (const s of hits) { void s; cite(u, 'physiology', { read: 'extract' }); } }
  }
  for (const s of said) if (/\b[A-Z][a-z]+ (?:19|20)\d\d\b/.test(s.replace(/\bAMREE 1981 direct/, '')) && !covered.has(s) && !/^ICAO/.test(s)) fail(`core/physiology.js names a source not listed here: ${s.slice(0, 120)}`);

  return { peaks, refs, pages, cite, record, checks, tally, hist, open, noLink, mapperLinks };
}

// ---------- credits and conditions ----------

const NOTE = `${NOTES}/`, UNREAL = 'unreal/NOTES.md';
/** Each dataset, with its credit line cut from the file that holds it. wording: read | part | unread. */
function credits(g) {
  const index = json('terrain/index.json').peaks, n = Object.keys(index).length, fine = Object.values(index).filter((p) => /^hma\//.test(p.file)).length;
  const glo = json('terrain/k2.json'), hma = json('terrain/hma/k2.json'), routes = list('data/routes').map((f) => json(`data/routes/${f}`)), flag = (re) => glo.flags.find((x) => re.test(x)) ?? fail(`terrain/k2.json has no flag ${re}`);
  for (const f of list('terrain').filter((x) => x !== 'index.json')) if (json(`terrain/${f}`).attribution !== glo.attribution) fail(`${f} has another credit line`);
  for (const f of list('terrain/hma')) { const h = json(`terrain/hma/${f}`); if (h.citation !== hma.citation || h.attribution !== glo.attribution) fail(`hma/${f} has another credit line`); }
  flag(/remainder is from memory/); flag(/liability disclaimer/);
  const named = json('data/peaks.json'), peakName = (id) => named.find((p) => p.id === id).name;
  const osm = routes.find((r) => r.routeLine).routeLine.attribution, L = weather.LICENCE_NOTES, tech = `${NOTE}verified/technical.md`;
  for (const [what, file, re] of [['guide citation', tech, /\[Indicate subset used\]/], ['guide date', tech, /\[Date Accessed\]/], ['HMA licence gap', tech, /No licence name and no statement on commercial use or redistribution was found/], ['ECMWF gap', tech, /required attribution text/]]) if (!re.test(text(file))) fail(`${file}: ${what}`);
  const lines = routes.filter((r) => r.routeLine).length, pos = routes.flatMap((r) => r.waypoints).filter((w) => /^osm/.test(w.positionSource?.kind ?? '') || w.positionDerived?.osmId).length, wiki = routes.flatMap((r) => r.waypoints).filter((w) => w.positionSource?.kind === 'wikipedia');
  const three = cut('../vendor/THREE-LICENSE.txt', /Copyright .*authors/), sentinel = [...new Set(text(UNREAL).match(/Contains modified Copernicus\s+Sentinel\s+data 20\d\d/g).map((s) => s.replace(/\s+/g, ' ')))].sort();
  const embed = json('unreal/embed-credits.json');
  if (/@font-face|fonts\.googleapis/.test(['app/glass.css', 'app/style.css', 'app/shell.css', 'index.html'].map(text).join())) fail('the app now loads a font: add its credit');
  const all = [
    { id: 'glo30', name: 'Copernicus DEM GLO-30', use: 'terrain', lines: [glo.attribution], licence: 'Free of charge, worldwide, with a source notice.',
      usedFor: `The 30 m ground model. It is the terrain of ${n - fine} of the ${n} peaks, and on the other ${fine} it fills the gaps in the finer model and stands in if that cannot be loaded.`,
      conditions: ['The notice must be shown wherever the terrain or anything made from it is shown.', 'Passing on adapted data also needs a liability disclaimer. Its wording was not found, so the tool does not show one.'],
      wording: 'unread', status: 'Only the opening words of this line were found in the research. The rest is from memory and has not been compared with the licence document.',
      links: ['https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf', 'https://registry.opendata.aws/copernicus-dem/'] },
    { id: 'hma', name: 'NASA High Mountain Asia 8 m DEM', use: 'terrain', lines: [hma.citation], licence: 'Not found. No page that was read names a licence or speaks of commercial use.',
      usedFor: `The finer ground model of ${fine} peaks, averaged to about 16 m, with one constant added to each file\u2019s heights.`,
      conditions: ['The citation is a condition of use.', 'The provider\u2019s guide also asks for the part of the data used and the date it was obtained. The line stored with the terrain gives neither.'],
      wording: 'part', status: 'The citation was read in the provider\u2019s guide. The stored line leaves out two items the guide asks for, and the licence was not found.',
      links: ['https://doi.org/10.5067/KXOVQ9L172S2', 'https://nsidc.org/data/hma_dem8m_mos/versions/1', 'https://nsidc.org/sites/default/files/hma_dem8m_mos-v001-userguide_1.pdf'] },
    { id: 'osm', name: 'OpenStreetMap', use: 'terrain', lines: [osm], licence: 'Open Database Licence (ODbL) 1.0. Share-alike.',
      usedFor: `${pos} waypoint positions and the mapped line of ${lines} routes. In the Unreal viewer, also the outlines of glaciers. How each line came about:`,
      made: routes.filter((r) => r.routeLine).map((r) => ({ route: `${peakName(r.peakId)}, ${r.name.replace(/\s*\(.*\)\s*$/, '')}`, words: r.routeLine.made?.words ?? fail(`${r.id}: the mapped line does not say how it was drawn`) })),
      conditions: ['The credit must be shown with the data.', 'A database made from it and shared publicly must be offered under the same licence.', 'data/ROUTES-LICENCE-NOTE.md lists the fields that come from it.'],
      wording: 'unread', status: 'The project\u2019s notes do not record that the licence page was read.',
      links: ['https://www.openstreetmap.org/copyright', 'https://opendatacommons.org/licenses/odbl/1-0/'] },
    { id: 'wikipedia', name: 'Wikipedia coordinates', use: 'terrain', lines: [wiki[0].positionSource.attribution], licence: 'CC BY-SA 4.0. Share-alike.',
      usedFor: `The position of ${wiki.length} waypoints, both the south base camp of Everest. Wikipedia articles are also cited as sources; those are in the list of sources.`,
      conditions: ['Credit, and the same licence for adapted text or data.'], wording: 'unread', status: 'The project\u2019s notes do not record that the licence page was read.', links: [wiki[0].positionSource.url] },
    { id: 'openmeteo', name: 'Open-Meteo', use: 'weather', lines: [cut('app/views/weather-model.js', /OPEN_METEO = .*?text: '([^']+)'/)], licence: 'Data under CC BY 4.0. The free hosted service is for non-commercial use only.',
      usedFor: 'Live forecasts, when you ask for one or load a saved one. The sample weather does not come from it.',
      conditions: [L.openMeteoHostedApi, 'A link must stand next to any place its data is shown.', 'The server can also be run by yourself: its source is under the AGPLv3.'],
      wording: 'read', status: 'Read on the provider\u2019s terms and licence pages.', links: WEATHER_NOTES.openMeteoData },
    { id: 'ecmwf', name: 'ECMWF open data (IFS and AIFS)', use: 'weather', lines: [], licence: 'CC BY 4.0 and the ECMWF Terms of Use. Commercial use is allowed with attribution.',
      usedFor: 'Forecast model, reached through Open-Meteo.', conditions: ['Attribution is required.'],
      wording: 'part', status: 'The licence was read on ECMWF\u2019s page. The Terms of Use and the wording of the attribution were not, so there is no credit line to show here.', links: WEATHER_NOTES.ecmwfOpenData.slice(0, 1) },
    { id: 'gfs', name: 'NOAA GFS', use: 'weather', lines: [], licence: 'Freely distributed. Public-domain status was not confirmed.',
      usedFor: 'Forecast model, reached through Open-Meteo.', conditions: ['None found.'], wording: 'unread', status: 'From search extracts only. No credit line was found.', links: WEATHER_NOTES.gfs },
    { id: 'icon', name: 'DWD ICON', use: 'weather', lines: [], licence: 'Not settled. The first research found two different descriptions of it, both by third parties.',
      usedFor: 'Forecast model, reached through Open-Meteo.', conditions: ['DWD states its terms on its own copyright page, which was not read.'], wording: 'unread', status: 'The tool\u2019s own licence notes have no entry for this model. No credit line was found.', links: [cut(`${NOTE}weather_sources.md`, 'https://opendata.dwd.de/README.txt')] },
    { id: 'hdb', name: 'The Himalayan Database', use: 'history', lines: [`${cut(`${NOTE}statistics_and_safety_practice.md`, /must give credit to ([^,]+), with the copyright sign/)} \u00a9`], licence: 'Not an open licence. Free to consult.',
      usedFor: 'Expedition and member records behind cases, route histories and totals for the peaks in or on the border of Nepal.',
      conditions: ['Written consent is needed before extracts, reports or analyses are used.'], wording: 'unread', status: 'The terms come from a search extract of its guide. The guide itself was not read.', links: ['https://www.himalayandatabase.com/downloads/Himalayan%20Database%20Guide.pdf'] },
    { id: 'three', name: 'three.js', use: 'software', lines: [three], licence: 'MIT.', usedFor: 'Draws the terrain in this page.', conditions: ['The copyright and permission notice must go with every copy. It is in vendor/THREE-LICENSE.txt.'], wording: 'read', status: 'Read in the licence file that is stored with the program.', links: [] },
    { id: 'fonts', name: 'Typefaces of this page', use: 'software', lines: [], licence: 'None needed: no font file is stored or loaded.', usedFor: `The page asks for ${cut('app/glass.css', /--font-head: "([^"]+)"/)}, ${cut('app/glass.css', /--font-text: "([^"]+)"/)} and ${cut('app/glass.css', /--font-mono: "([^"]+)"/)}, and uses your system\u2019s own typeface where they are not installed.`, conditions: [], wording: 'read', status: null, links: [] },
    { id: 'naturalearth', name: 'Natural Earth', use: 'terrain', lines: ['Made with Natural Earth.'], licence: 'Public domain.', usedFor: 'Land shape and shaded relief of the globe on the opening screen, outside High Asia. Its border lines are not used.',
      conditions: ['None. Its licence says no permission or credit is needed; it is credited here all the same.'], wording: 'read', status: 'Read in the licence file of its own repository.', links: ['https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/LICENSE.md'] },
    { id: 'sentinel', name: 'Copernicus Sentinel-2', use: 'unreal', tag: 'Unreal viewer only', lines: sentinel, licence: 'Free, full and open. Changes are permitted.', usedFor: `Snow cover, bare rock and colour tint in ${Object.keys(embed.snow).length} scenes.`,
      conditions: ['The year of the scene goes in the credit.'], wording: 'read', status: 'One research note records reading the legal notice; another did not find the wording on the page it read. Compare it with the notice before release.', links: [] },
    { id: 'glo90', name: 'Copernicus DEM GLO-90', use: 'terrain', lines: [embed.full.find((x) => /GLO-90/.test(x)) ?? fail('no GLO-90 credit')], licence: 'As for GLO-30.', usedFor: 'High Asia on the globe of the opening screen, and the far ground out to 150 km in the Unreal viewer. Scenery only.', conditions: ['As for GLO-30.'], wording: 'unread', status: 'Rests on the GLO-30 wording, which is not confirmed.', links: [] },
    { id: 'megascans', name: 'Megascans surfaces, from Fab', use: 'unreal', tag: 'Unreal viewer only', lines: [], licence: cut(UNREAL, 'Fab Standard License').replace('License', 'Licence'), usedFor: 'Close detail of rock and snow surfaces.',
      conditions: ['They may be part of a finished project. The source files may not be passed on, so they are not in this repository.'], wording: 'unread', status: 'The current licence text was not read. No credit line was found.', links: ['https://www.unrealengine.com/blog/fab-epics-new-unified-content-marketplace-launches-today'] },
    { id: 'filmfonts', name: 'Archivo and Anton typefaces', use: 'unreal', tag: 'Films only', lines: ['Archivo', 'Anton'].map((f) => cut(`films/fonts/${f}-OFL.txt`, /^.*Copyright.*$/m)), licence: 'SIL Open Font License 1.1.', usedFor: 'Titles and captions of the films.', conditions: ['The licence goes with the font files. It is stored beside them.'], wording: 'read', status: 'Read in the licence files stored with the fonts.', links: [] },
  ];
  for (const d of all) for (const u of d.links) g.cite(u, d.use === 'software' ? 'terrain' : d.use === 'history' ? 'history' : d.use, d.id === 'naturalearth' ? { read: 'direct' } : {});
  // The terrain of each peak cites its models.
  g.peaks.forEach((p, i) => {
    const t = index[p.id] ?? fail(`no terrain for ${p.id}`);
    g.cite('https://registry.opendata.aws/copernicus-dem/', 'terrain', { peak: i });
    if (/^hma\//.test(t.file)) g.cite('https://doi.org/10.5067/KXOVQ9L172S2', 'terrain', { peak: i });
  });
  return all;
}

function conditions(count) {
  const rule = /8000ers\.com states that nothing on the site may be copied, republished or used for training AI unless it has agreed in writing/;
  cut(`${NOTE}route-history/annapurna-i.md`, rule); // the build stops when the notes no longer record the notice
  return [
    { id: 'consent', head: 'Needs consent', who: 'The Himalayan Database', t: `By its guide, seen only as a search extract, nobody may use its extracts, reports or analyses before it has agreed in writing, and it has to be credited by name with the copyright sign. This tool cites ${count('Himalayan Database')} of its pages. It does not quote them.` },
    { id: 'permission', head: 'Asks for written permission', who: '8000ers.com', t: `The site states that nothing on it may be copied, republished or used for training AI unless it has agreed in writing. This tool cites ${count('8000ers.com')} of its pages. It does not show their rows or sentences.` },
    { id: 'noncommercial', head: 'Non-commercial only', who: 'The free Open-Meteo service', t: 'Any commercial use needs a paid plan or your own server. The data itself is under CC BY 4.0.' },
    { id: 'sharealike', head: 'Share-alike', who: 'OpenStreetMap, and text or coordinates from Wikipedia', t: 'A database made from OpenStreetMap data and shared publicly must be offered under the same licence. The route files mix it with other material.' },
    { id: 'ownwords', head: 'Not quoted', who: 'The American Alpine Journal, ExplorersWeb, the Himalayan Database, 8000ers.com and Alan Arnette\u2019s site', t: 'The project holds no quotations from these sites. Its entries are in our own words, with a link to each page and a note on what the page is used for.' },
    { id: 'quotations', head: 'Short quotations', who: 'Wikipedia, PubMed and PubMed Central', t: 'Cases and route histories show short passages of these sites word for word, each with a link to its page. Wikipedia\u2019s text is under CC BY-SA 4.0. The copyright in the papers stays with their authors.' },
    { id: 'unreal', head: 'Licensed files', who: 'Surfaces used by the Unreal viewer', t: 'Megascans surfaces may be part of a finished project, but the source files may not be passed on. They are kept out of the repository.' },
    { id: 'unknown', head: 'Terms not found', who: 'NASA 8 m terrain and DWD ICON', t: 'No licence was found for the first, and no settled one for the second. Neither has been cleared for commercial use.' },
  ];
}

// ---------- labels ----------

/** Words that are written with a capital in the middle of sentences: "everest" in an address is Everest. */
function properWords() {
  const up = new Map(), lowr = new Map();
  for (const f of list('data/history')) {
    if (f === 'index.json') continue;
    for (const s of strings({ ...json(`data/history/${f}`), urls: [] })) for (const m of s.matchAll(/(?<=[\p{Ll}\d,;)] )[\p{L}\d][\p{L}\d\u2019']*/gu)) {
      const w = m[0], k = w.toLowerCase(), t = /^\p{Lu}/u.test(w) || /\p{Lu}/u.test(w) ? up : lowr;
      if (t === up) { const c = up.get(k) ?? new Map(); c.set(w, (c.get(w) ?? 0) + 1); up.set(k, c); } else lowr.set(k, (lowr.get(k) ?? 0) + 1);
    }
  }
  // Titles name people the sentences do not: the lists of people give those words, a reviewed list the rest.
  const always = new Map(REVIEWED.capitals.map((w) => [w.toLowerCase(), w])), extra = new Map();
  const named = (v, k) => { if (Array.isArray(v)) v.forEach((x) => { if (k === 'people') { for (const w of String(isObj(x) ? x[0] ?? x.name ?? '' : x).split(/[^\p{L}\u2019']+/u)) if (/^\p{Lu}\p{Ll}/u.test(w) && w.length > 3) extra.set(w.toLowerCase(), extra.get(w.toLowerCase()) ?? w); } else named(x, k); }); else if (isObj(v)) for (const [kk, x] of Object.entries(v)) named(x, kk); };
  for (const f of list('data/history')) if (f !== 'index.json') named(json(`data/history/${f}`), null);
  const proper = new Map();
  for (const [k, c] of up) { const all = [...c.values()].reduce((a, b) => a + b, 0), best = [...c].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0]; if (all > 3 * (lowr.get(k) ?? 0)) proper.set(k, best); }
  for (const [k, w] of extra) if (!proper.has(k) && !lowr.has(k)) proper.set(k, w);
  for (const [k, w] of always) proper.set(k, w);
  // A word that is nearly always written with a capital is a name of something, not an ordinary word.
  return { proper, plain: new Set([...lowr.keys()].filter((w) => !proper.has(w))) };
}
/** Titles the notes give for papers and tables, which an address alone does not show. */
function knownTitles() {
  const out = new Map(), put = (u, t) => { try { const k = keyOf(pagesOf(u)[0]); if (!out.has(k)) out.set(k, t.replace(/\s+/g, ' ').trim()); } catch { /* not an address */ } };
  for (const f of ['everest-1978-no-oxygen.md', 'everest-1996-may.md']) {
    const t = text(`${NOTES}/cases/${f}`);
    for (const m of t.matchAll(/\| (PMC\d+) \|[^"|]*"([^"]+)"([^|]*)\|/g)) put(`https://pmc.ncbi.nlm.nih.gov/articles/${m[1]}/`, `${m[2]}${m[3].trimEnd()}`);
    for (const m of t.matchAll(/\*\*([^*]+)\*\* \u2014 (https:\/\/pmc\S+)/g)) put(m[2], m[1].replace(/^BMJ 2008 mortality study, "(.*)"$/, '$1 (BMJ 2008)').replace(/^PMC review of/, 'Review of').replace(/ \(PMC\d+\)/, ''));
  }
  for (const f of ['physiology_models.md', 'weather_sources.md', 'terrain_data_ue5.md']) for (const m of text(`${NOTES}/${f}`).matchAll(/\[([^\]]{4,140})\]\((https?:\/\/(?:[^\s()]|\([^\s()]*\))+)\)/g)) put(m[2], m[1].replace(/,? ?(?:PubMed \d+|PMC\d+|fphys\.[\d.]+)$/, '').replace(/^Review$/, 'Review of exercise capacity at altitude'));
  for (const p of list(`${NOTES}/route-history`)) for (const m of text(`${NOTES}/route-history/${p}`).matchAll(/(https:\/\/www\.8000ers\.com\/cms\/[^\s"]*[?&]id=\d+) \(([^()]{6,80}?),? PDF/g)) put(m[1], `Table: ${m[2].replace(/,$/, '')}`);
  const set = (u, t) => out.set(keyOf(pagesOf(u)[0]), t);
  set('https://doi.org/10.5067/KXOVQ9L172S2', 'High Mountain Asia 8-meter DEM Mosaics (data set)');
  set('https://nsidc.org/data/hma_dem8m_mos/versions/1', 'High Mountain Asia 8-meter DEM Mosaics (landing page)');
  set('https://nsidc.org/sites/default/files/hma_dem8m_mos-v001-userguide_1.pdf', 'High Mountain Asia 8-meter DEM Mosaics (user guide)');
  set('https://www.himalayandatabase.com/downloads/EAH%20Seasonal%20Stories.pdf', 'Seasonal Stories for the Nepalese Himalaya 1985-2014');
  set('https://www.himalayandatabase.com/downloads/Himalayan%20Database%20Guide.pdf', 'Himalayan Database guide');
  set('https://www.himalayandatabase.com/downloads/HD%20Peak%20List.pdf', 'Peak list (PDF)');
  set('https://www.himalayandatabase.com/downloads/Himalayan%20Database.zip', 'The database, as a download');
  set('https://www.himalayandatabase.com/downloads/HimalayaByNbrs%20(1950-2024).pdf', 'HimalayaByNbrs 1950-2024 (PDF)');
  set('https://www.8000ers.com/cms/en/8000ers-mainmenu-205.html', 'General info');
  set('https://www.8000ers.com/cms/en/component/content/article/369-manaslu-one-year-after.html', 'Manaslu one year after');
  set('https://www.alanarnette.com/everest/everestnorthroutes.php', 'Everest north routes');
  set('https://www.alanarnette.com/everest/everestsouthroutes.php', 'Everest south routes');
  set('https://www.qxmd.com/r/21962071', 'Moore & Semple 2011');
  set('https://explorersweb.com/holecek-groh-bail-on-southeast-face-of-cho-oyu/', 'Holecek Groh bail on southeast face of Cho Oyu');
  set('https://explorersweb.com/remembering-czech-alpinist-zdenek-hruby/', 'Remembering Czech alpinist Zdenek Hruby');
  set('https://explorersweb.com/k2-going-up-john-snorri-and-jp-mohr-at-the-bottleneck/', 'K2 going up John Snorri and JP Mohr at the Bottleneck');
  set('https://www.openstreetmap.org/copyright', 'OpenStreetMap copyright and licence');
  set('https://opendatacommons.org/licenses/odbl/1-0/', 'Open Database Licence (ODbL) 1.0');
  for (const [u, t] of [['terms', 'Terms'], ['pricing', 'Pricing'], ['licence', 'Licence'], ['docs/ecmwf-api', 'ECMWF API documentation'], ['docs/gfs-api', 'GFS API documentation'], ['docs/dwd-api', 'DWD ICON API documentation']]) out.set(keyOf(`https://open-meteo.com/en/${u}`), t);
  out.set(keyOf('https://www.ecmwf.int/en/forecasts/datasets/open-data'), 'ECMWF open data');
  return out;
}
/** The kinds of report and record the database serves. */
const HDB_FORMS = { 'getexprecrd.php': 'Expedition record', 'getmbrrecrd.php': 'Member record', 'peakexp.php': 'List of expeditions', 'peaksmtr.php': 'List of ascents', 'peakdead.php': 'List of deaths', 'peakxstat.php': 'Expedition statistics', 'peakmstat.php': 'Member statistics', 'seasexp.php': 'Expeditions of a season', 'getpeaklist.php': 'Peak list', 'getpeakrecrd.php': 'Peak record', 'getexp.php': 'Expedition record', 'getpeak.php': 'Peak record' };
/** Site names. person: the name or the address is a person's, so it is not shown while names are hidden. */
const SITES = [
  [/pmc\.ncbi/, 'PubMed Central'], [/pubmed\.ncbi/, 'PubMed'], [/openstreetmap\.org/, 'OpenStreetMap'], [/open-meteo\.com/, 'Open-Meteo'], [/ecmwf\.int/, 'ECMWF'], [/alpinejournal\.org\.uk/, 'Alpine Journal'],
  [/summitpost\.org/, 'SummitPost'], [/wikiwand\.com/, 'Wikiwand'], [/nsidc\.org|doi\.org/, 'NSIDC'], [/copernicus\.eu/, 'Copernicus Data Space'], [/opendata\.aws/, 'AWS Open Data'], [/noaa\.gov|weather\.gov/, 'NOAA'], [/cdc\.gov/, 'CDC'],
  [/dtic\.mil/, 'DTIC'], [/frontiersin\.org/, 'Frontiers'], [/guinnessworldrecords/, 'Guinness World Records'], [/unrealengine\.com/, 'Epic Games'], [/dwd\.de/, 'DWD'], [/opendatacommons/, 'Open Data Commons'], [/expeditions-unlimited/, 'expeditions-unlimited.com'],
];
const PERSONAL = /alanarnette|jmilne|thompson|latombe|\/~/;
const siteName = (url) => SITES.find(([re]) => re.test(new URL(url).host))?.[1] ?? siteOf(url);

function labelOf(url, known, proper, about = null) {
  const u = new URL(url), title = known.get(keyOf(url));
  if (/himalayandatabase\.com\/scripts/.test(url)) {
    const id = u.hash.slice(1), form = HDB_FORMS[u.pathname.split('/').pop()] ?? fail(`no label for ${url}`);
    return `${form}${id ? ` ${id}` : ' (search form)'}`;
  }
  if (/himalayandatabase\.com\/(?:Online\/|online)/.test(url)) return `${HDB_FORMS[`${u.pathname.split('/').pop().replace('.html', '')}rec.php`] ?? HDB_FORMS[`${u.pathname.split('/').pop().replace('.html', '')}.php`] ?? 'Online search page'} (search form)`.replace(/page \(search form\)/, 'page');
  if (title) return title[0].toUpperCase() + title.slice(1);
  if (u.host === 'www.openstreetmap.org') { const [, kind, id] = u.pathname.split('/'); return id ? `Map ${kind} ${id}` : `Map ${kind}`; }
  if (u.searchParams.get('curid')) return `Article number ${u.searchParams.get('curid')}`;
  if (u.searchParams.get('p')) return `Article number ${u.searchParams.get('p')}`;
  if (/8000ers\.com/.test(u.host) && u.searchParams.get('id')) return `Table ${u.searchParams.get('id')}${about ? ` (${about})` : ''}`;
  if (/pubmed/.test(u.host) && u.searchParams.get('term')) return `Abstracts ${u.searchParams.get('term').split(/[ +]/).join(', ')}`;
  if (/^PMC\d+$/.test(u.pathname.split('/').filter(Boolean).pop() ?? '')) return `Paper ${u.pathname.split('/').filter(Boolean).pop()}`;
  if (/^\d+$/.test(u.pathname.replace(/\//g, '')) && /pubmed/.test(u.host)) return `Paper ${u.pathname.replace(/\//g, '')}`;
  let page = (() => { const seg = u.pathname.split('/').filter(Boolean); let last = seg.pop() ?? ''; if (/^(index|\d+|abstract|pdf|expedition)$/.test(last) && seg.length) last = seg.pop(); try { return decodeURIComponent(last); } catch { return last; } })();
  page = page.replace(/(\.(html?|php|pdf|txt))+$/i, '').replace(/[-_+]+/g, ' ').trim();
  if (!page) return sourceTitle(url).page || 'Home page';
  if (/wikipedia/.test(u.host)) return page;
  if (/^\d[\d.]*$/.test(page)) return `Page ${page}`;
  if (page.length === 1) return `Record ${u.pathname.split('/').pop()}`;
  page = page.replace(/ general info \d+$/, ' general info');
  // "Guide" or "Itinerary" says nothing without the folder it is in.
  if (/^(guide|itinerary|climbing notes)$/i.test(page)) page = `${u.pathname.split('/').filter(Boolean).slice(-2)[0].replace(/-/g, ' ')} ${page}`;
  const out = page.split(/\s+/).map((w) => (/\p{Lu}/u.test(w) ? w : proper.get(w) ?? w)).join(' ').replace(/ (\d) (\d{3}m?)\b/g, ' $1,$2');
  return capital(properPlaces(out));
}
const capital = (s) => s[0].toUpperCase() + s.slice(1), TWO_WORDS = PLACES.filter((p) => / /.test(p)).concat('Hidden Peak', 'Base Camp', 'Broad Peak');
const placeRe = new RegExp(`(?<!\\p{L})(?:${TWO_WORDS.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?!\\p{L})`, 'giu'), placeAs = new Map(TWO_WORDS.map((p) => [p.toLowerCase(), p]));
const properPlaces = (s) => s.replace(placeRe, (m) => placeAs.get(m.toLowerCase()) ?? m);

// ---------- without names ----------

const REVIEWED = JSON.parse(fs.readFileSync(new URL('./references_words.json', import.meta.url), 'utf8'));
// "West 1999", "Moore & Semple", "Firth et al.": a paper called by its authors, whatever words they are.
const BY_AUTHOR = /\bet al\b|\p{L} & \p{Lu}/u, NAME_YEAR = /^\p{Lu}\p{L}+ (?:19|20)\d\d\b/u;
/** Whether a title or an address holds only reviewed or ordinary words. A word nobody knows is taken for a name. */
function safeTest(plain, peaks) {
  const low = new Set([...WORDS, ...ACRONYMS, ...peaks.flatMap((p) => p.name.split(/\s+/)), ...PLACES.filter((p) => !p.includes(' ')), ...REVIEWED.words, ...REVIEWED.places, ...REVIEWED.sites].flatMap((w) => w.toLowerCase().split(/[^\p{L}\p{M}]+/u))), never = new Set([...NAMES].map((w) => w.toLowerCase()));
  const known = (w) => !never.has(w) && (w.length === 1 || low.has(w) || plain.has(w));
  return (s) => !BY_AUTHOR.test(s) && (String(s).toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? []).every((w) => known(w) || (w.endsWith('s') && !never.has(w) && known(w.slice(0, -1))));
}

// ---------- gaps ----------

const UNREAD = /\b(?:not|n[o\u2019']t|neither was|never) (?:re-)?(?:read|fetched|opened|reach|reachable|allowed|readable)|could not be (?:re-)?(?:read|fetched|reached)|unreadable|unread\b|unreachable|refused|challenge|cannot reach|returns? 404|not available on any/i;
const PLAIN = [
  [/publications\.americanalpineclub\.org\b[^:;.]*?redirects?(?: every article)? to (?:americanalpineclub\.org, which (?:this session|the session) cannot reach|a host (?:this session|the session) cannot reach|a refused host)/g, 'the journal\u2019s pages could not be reached'],
  [/: the host redirects to americanalpineclub\.org, which is not an allowed host, so neither was read/, ': neither was read'], [/publications\.americanalpineclub\.org (?:search )?redirects to (?:americanalpineclub\.org, which the network refused|a host that is refused|a host outside the permitted list)/g, 'the journal\u2019s pages could not be reached'],
  [/every article URL redirects to americanalpineclub\.org, which this session cannot reach/g, 'its pages could not be reached'], [/publications\.americanalpineclub\.org was refused by the proxy \(403\)/g, 'they could not be reached'], [/ \(publications\.americanalpineclub\.org(?:\/articles[^)]*)?\)/g, ''],
  [/publications\.americanalpineclub\.org was not retried \(reported as refused\)/g, 'the American Alpine Journal was not tried again'], [/ and the AAJ host redirects off the allowed list/g, ' and the journal could not be reached'],
  [/\bon hosts this session cannot reach\b/g, 'on sites that could not be reached'], [/\bhosts? (?:not reachable|unreachable|refused|not allowed)\b/gi, 'site could not be reached'], [/\b(?:on )?(?:refused|unreachable) hosts\b/g, 'on sites that could not be reached'], [/\bon on sites\b/g, 'on sites'], [/\bnot available on any allowed host\b/g, 'not available on any site that could be reached'],
  [/\bsource hosts? (?:not reachable|refused)\b/g, 'source could not be reached'], [/\bjournal host not reachable\b/g, 'the journal could not be reached'], [/\b(pages?|sites|sources?) (?:not reachable|unreachable)\b/g, '$1 could not be reached'], [/\bunreachable\b/g, 'could not be reached'], [/\bnot readable in this session\b/g, 'could not be read'], [/\bthe AAJ host\b/g, 'the journal'],
  [/ \(connection reset\)/g, ''], [/ \(www\.alanarnette\.com returned an anti-bot interstitial\)/g, ''], [/returned a browser challenge/g, 'answered with a check for automated visitors'], [/: the old URLs return 404 on explorersweb\.com, so/g, ': the old addresses no longer work, so'], [/ \([^()]*returns 404\)/g, ' does not exist'], [/\bon (?:one |any )?fetched page\b/g, (m) => m.replace('fetched page', 'page read')], [/\bon one fetched\b/g, 'on one'], [/\bfetched\b/g, 'read'], [/\bread read\b/g, 'read'], [/\bthe one read figure\b/g, 'the one figure read'], [/; read pages give\b/g, '; the pages read give'], [/from pages could not/g, 'from pages that could not'], [/\bnot reach(?:able|ed)\b/g, 'could not be reached'], [/^summitDay\.hoursRoundTrip/, 'Hours for the round trip on summit day'], [/\ball hoursDown values\b/, 'every descent time'], [/\bhoursUp\b/g, 'time up'], [/ \(stored flag: [^)]*\)/g, ''], [/ \(waypoint min values[^)]*\)/g, ''],
];
const plainGap = (t) => { let s = t; for (const [re, to] of PLAIN) s = s.replace(re, to); s = plainText(s); return (/^[a-z\d]+\.(com|org)/.test(s) ? s : capital(s)) + (/[.!?)]$/.test(s) ? '' : '.'); };

// ---------- the two files ----------

export function buildReferences() {
  const g = gather(), data = credits(g), { proper, plain } = properWords(), known = knownTitles(), safe = safeTest(plain, g.peaks);
  const onePeak = (p) => { const at = new Set([...p.uses.values()].map((c) => c.peak)); return at.size === 1 && !at.has(-1) ? g.peaks[[...at][0]].name : null; };
  const pages = [...g.pages.values()].map((p) => ({ ...p, site: siteName(p.url), label: labelOf(p.url, known, proper, onePeak(p)), n: [...p.uses.values()].reduce((a, c) => a + c.n, 0) }))
    .sort((a, b) => a.site.localeCompare(b.site, 'en') || a.label.localeCompare(b.label, 'en', { numeric: true }) || a.url.localeCompare(b.url));
  const kinds = [...USES], usesOf = (p) => [...p.uses.values()].sort((a, b) => kinds.indexOf(a.use) - kinds.indexOf(b.use) || a.peak - b.peak || a.ref - b.ref).map((c) => [kinds.indexOf(c.use), c.peak, c.ref, c.n, READ.indexOf(c.read)]);
  const best = (p) => Math.min(...[...p.uses.values()].map((c) => READ.indexOf(c.read)));
  const make = (names) => {
    const sites = [], siteAt = (s) => { let i = sites.indexOf(s); if (i < 0) i = sites.push(s) - 1; return i; };
    const sources = pages.map((p) => {
      const personal = PERSONAL.test(p.url), site = names || !personal ? p.site : /alanarnette/.test(p.url) ? 'A climbing news site' : 'A personal site';
      if (names) return [siteAt(site), p.label, p.url, best(p), usesOf(p)];
      const u = new URL(p.url), where = decodeURIComponent(u.pathname + u.search), coded = /himalayandatabase\.com\/scripts|www\.openstreetmap\.org/.test(p.url);
      const open = !personal && (coded || safe(where)), own = labelOf(p.url, new Map(), proper, onePeak(p));
      // A title out of the notes that starts with a word and a year is a paper called by its author.
      const other = !coded && (!safe(p.label) || (p.label !== own && NAME_YEAR.test(p.label))) ? own : p.label;
      return [siteAt(site), open && (coded || safe(other)) ? other : null, open ? p.url : null, best(p), usesOf(p)];
    });
    const count = (site) => pages.filter((p) => p.site === site).length;
    const read = [0, 0, 0]; for (const p of pages) read[best(p)]++;
    const mask = (t) => { let out = '', at = 0; for (const [a, b] of nameSpans(t)) { if (safe(t.slice(a, b))) continue; out += t.slice(at, a) + HIDDEN; at = b; } return out + t.slice(at); };
    const say = (t) => (names ? t : mask(t.replace(/\b(?:www\.)?alanarnette\.com\b/g, 'a climbing news site').replace(/\bcs\.utah\.edu\b/g, 'a personal page')));
    const gaps = g.open.filter((x) => UNREAD.test(x.t)).map((x) => [USES.indexOf(x.use), x.peak, x.ref, say(plainGap(x.t))]);
    return {
      v: 1, names, peaks: g.peaks, refs: g.refs.map(([id, name, peak]) => [id, say(name), peak]), uses: kinds, read: READ, sites, sources,
      totals: { sources: pages.length, sites: new Set(pages.map((p) => p.site)).size, citations: pages.reduce((a, p) => a + p.n, 0), read, mixed: pages.filter((p) => new Set([...p.uses.values()].map((c) => c.read)).size > 1).length },
      credits: data.map(({ use, ...d }) => ({ ...d, group: use })), conditions: conditions(count),
      checks: { ...g.checks, cases: g.tally, history: g.hist, physiology: { rules: Object.keys(physiology.TIERS).length, checked: Object.values(physiology.TIERS).filter((t) => t.verified).length }, hazard: { thresholds: Object.keys(hazard.PARAMS).length, note: hazard.FLAGS[0] }, reChecked: VERIFIED.length },
      gaps, unlinked: { peaks: g.noLink.size, history: g.hist.named, mapper: g.mapperLinks.size, openQuestions: g.open.length },
    };
  };
  return { 'references.json': make(true), 'references-unnamed.json': make(false) };
}
/** One entry a line, so a change in the data shows as a change of its own lines. */
const write = (d) => `{\n${Object.entries(d).map(([k, v]) => ` ${JSON.stringify(k)}: ${Array.isArray(v) && v.length > 20 ? `[\n${v.map((x) => `  ${JSON.stringify(x)}`).join(',\n')}\n ]` : JSON.stringify(v)}`).join(',\n')}\n}\n`;
export const buildAll = () => Object.fromEntries(Object.entries(buildReferences()).map(([f, d]) => [f, write(d)]));

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = buildAll();
  if (process.argv.includes('--check')) {
    const stale = Object.keys(files).filter((f) => { try { return text(`data/${f}`).replace(/\r\n/g, '\n') !== files[f]; } catch { return true; } });
    if (stale.length) { console.error(`Out of date: ${stale.join(', ')}. Run node tools/build_references.mjs`); process.exit(1); }
    console.log('data/references.json and data/references-unnamed.json are up to date');
  } else if (process.argv.includes('--review')) {
    const { 'references.json': a, 'references-unnamed.json': b } = buildReferences();
    a.sources.forEach((s, i) => console.log([a.sites[s[0]], READ[s[3]], b.sources[i][1] ? 'shown' : 'HIDDEN', s[1], s[2]].join(' | ')));
    for (const x of a.gaps) console.log(`GAP ${a.uses[x[0]]} ${a.peaks[x[1]].id}: ${x[3]}`);
  } else {
    for (const [f, t] of Object.entries(files)) fs.writeFileSync(path.join(ROOT, 'data', f), t);
    const { totals: t } = JSON.parse(files['references.json']);
    console.log(`${t.sources} sources on ${t.sites} sites, cited ${t.citations} times; read directly ${t.read[0]}, search extract ${t.read[1]}, not recorded ${t.read[2]}; ${Object.entries(files).map(([f, x]) => `${f} ${(x.length / 1024).toFixed(0)} KB`).join(', ')}`);
  }
}
