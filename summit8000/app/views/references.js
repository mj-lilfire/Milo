// References page: every source the tool cites, the credit each dataset asks for, what limits reuse,
// how the figures were checked and what could not be read. Everything comes from data/references.json
// (tools/build_references.mjs), so the page and the data cannot differ. The layout is the History
// view's, and so is its style sheet; references.css holds what only this page needs.

import { el, fill } from '../ui.js';
import { icon, segments, layout, onLayout } from '../glass.js';
import { drawGround } from './history.js';
import * as R from './references-logic.js';

const DATA_URL = new URL('../../data/', import.meta.url).href, FIRST = 25;
const NO_FILTER = Object.freeze({ q: '', kind: '', site: '', read: '' });
let m = null; // the mounted page
// Kept while the page is open: the tab, the filters, and the choice of names.
const kept = { tab: null, peak: null, filters: { ...NO_FILTER }, refocus: false, showNames: null };

const storage = () => { try { return window.localStorage; } catch { return null; } };
function sheet(id, file) {
  if (document.getElementById(id)) return Promise.resolve();
  return new Promise((done) => {
    const link = el('link', { id, rel: 'stylesheet', href: new URL(file, import.meta.url).href });
    link.addEventListener('load', done); link.addEventListener('error', done);
    document.head.append(link);
  });
}
const line = (cls, ...c) => el('p', { class: cls }, c);
const outLink = (href, cls, ...c) => el('a', { class: cls, href, target: '_blank', rel: 'noopener noreferrer' }, c, el('span', { class: 'sr' }, ' (opens in a new tab)'));
const block = (title, ...c) => el('section', { class: 'hs-block' }, el('h3', {}, title), c);
const peakName = () => (kept.peak >= 0 ? m.data.peaks[kept.peak].name : null);

// ---------- credits ----------

const CREDIT_GROUPS = [['terrain', 'Terrain and maps'], ['weather', 'Weather'], ['history', 'Records'], ['software', 'Software'], ['unreal', 'Unreal viewer and films']];
const WORDING = { part: 'Partly confirmed', unread: 'Not confirmed' };
let seq = 0;
function creditCard(c) {
  const more = el('div', { class: 'rf-more', id: `rf-more-${++seq}`, hidden: true },
    line('hs-body', c.usedFor), c.made?.length > 0 && el('ul', { class: 'hs-points', 'data-made': '' }, c.made.map((q) => el('li', {}, `${q.route}: ${q.words}`))), c.conditions.length > 0 && el('ul', { class: 'hs-points' }, c.conditions.map((t) => el('li', {}, t))), c.status && line('hs-note', c.status),
    c.links.length > 0 && el('ul', { class: 'rf-links' }, c.links.map((u) => { const s = m.data.sources.find((x) => x.url && R.addressText(x.url) === R.addressText(u)); return el('li', {}, outLink(u, 'hs-src__link', s?.label ?? R.addressText(u))); })));
  const b = el('button', { type: 'button', class: 'hs-srcbtn', 'aria-expanded': 'false', 'aria-controls': more.id, 'aria-label': `Use and conditions: ${c.name}` }, 'Use and conditions', icon('down', 14));
  b.addEventListener('click', () => { more.hidden = !more.hidden; b.setAttribute('aria-expanded', String(!more.hidden)); });
  return el('li', { class: 'rf-credit', 'data-credit': c.id },
    el('div', { class: 'rf-credit__head' }, el('h4', {}, c.name), c.tag && el('span', { class: 'hs-status rf-tag' }, c.tag)),
    c.lines.map((t) => el('blockquote', { class: 'rf-credit__line' }, t)),
    !c.lines.length && c.id !== 'fonts' && line('hs-note', 'No credit line was found.'),
    line('rf-credit__licence', el('strong', {}, 'Licence: '), c.licence),
    WORDING[c.wording] && line('rf-credit__check', el('span', { class: 'nodata' }, `${c.lines.length ? 'Wording' : 'Terms'}: ${WORDING[c.wording].toLowerCase()}`)),
    b, more);
}
function creditsPane() {
  return el('div', { class: 'hs-firsts rf-credits glass-well-thick scroll', tabindex: '0', role: 'region', 'aria-label': 'Data and imagery credits' },
    el('h2', { class: 'rf-sidehead' }, 'Data and imagery credits'),
    CREDIT_GROUPS.map(([id, label]) => { const cs = m.data.credits.filter((c) => c.group === id); return cs.length ? el('section', { class: 'rf-creditgroup' }, el('h3', {}, label), el('ul', {}, cs.map(creditCard))) : null; }));
}

// ---------- the list ----------

function sourceRow(s) {
  const w = R.READ_WORDS[s.read], where = s.url ? R.addressText(s.url) : null, note = R.formNote(s.url);
  const head = [el('span', { class: 'rf-row__label' }, s.label ?? R.HIDDEN_TITLE), el('span', { class: 'rf-row__site' }, s.site, where && el('span', { class: 'rf-row__url' }, where))];
  return el('li', { class: ['rf-row', !s.label && 'rf-row--hidden'], 'data-source': s.i },
    s.url ? outLink(s.url, 'rf-row__link', head) : el('div', { class: 'rf-row__link' }, head),
    el('span', { class: ['hs-status', s.read !== 'direct' && 'hs-status--attempted'], title: w.note }, w.word),
    line('rf-row__uses', R.usesText(s, m.data), note && ` \u00b7 ${note}`));
}
function section(g) {
  const list = el('ul', { class: 'rf-rows' }, g.items.slice(0, FIRST).map((x) => sourceRow(x.s))), rest = g.items.length - FIRST;
  // A few more than the first rows would be a button for nothing.
  if (rest > 0 && rest <= 5) list.append(...g.items.slice(FIRST).map((x) => sourceRow(x.s)));
  const more = rest > 5 ? el('button', { type: 'button', class: 'glass-button rf-all', onClick: () => {
    list.append(...g.items.slice(FIRST).map((x) => sourceRow(x.s))); more.remove();
    (list.children[FIRST].querySelector('a') ?? list).focus();
  } }, `Show all ${R.count(g.items.length, 'source')}`, el('span', { class: 'sr' }, ` of ${g.label}`)) : null;
  return el('section', { class: 'hs-group', 'data-group': g.id }, el('div', { class: 'rf-grouphead' }, g.over && line('eyebrow', g.over), el('h3', { class: 'hs-group__head' }, g.label, el('span', {}, g.items.length.toLocaleString('en-GB')))), list, more);
}

function select(key, label, options, value, onPick) {
  return el('div', { class: 'hs-field' }, el('label', { for: `rf-f-${key}` }, label), el('select', { id: `rf-f-${key}`, onChange: (e) => onPick(e.target.value) }, options.map(([v, t]) => el('option', { value: v, selected: String(v) === String(value) }, t))));
}
function drawSelects() {
  const { data } = m, f = kept.filters, others = (skip) => R.filterSources(data, { ...f, peak: kept.peak, [skip]: skip === 'peak' ? -1 : '' });
  const n = (k) => k.toLocaleString('en-GB'), set = (key) => (v) => { f[key] = v; refresh(`rf-f-${key}`); };
  const forPeak = others('peak'), forKind = others('kind'), forSite = others('site'), forRead = others('read');
  fill(m.selects,
    select('peak', 'Peak', [[-1, `All peaks (${n(forPeak.length)})`], ...data.peaks.map((p, i) => [i, `${p.name} (${n(forPeak.filter((s) => R.usesIn(s, { peak: i, kind: f.kind }).length).length)})`])], kept.peak, (v) => { kept.peak = Number(v); refresh('rf-f-peak'); }),
    select('kind', 'Used for', [['', 'Everything'], ...R.KINDS.map((k) => [k.id, k.label, forKind.filter((s) => R.usesIn(s, { peak: kept.peak, kind: k.id }).length).length]).filter(([id, , c]) => c || id === f.kind).map(([id, t, c]) => [id, `${t} (${n(c)})`])], f.kind, set('kind')),
    select('site', 'Site', [['', 'All sites'], ...withChosen(R.siteCounts(forSite), f.site).map(([s, c]) => [s, `${s} (${n(c)})`])], f.site, set('site')),
    select('read', 'How it was read', [['', 'Any way'], ...data.read.map((r) => [r, `${R.READ_WORDS[r].word} (${n(forRead.filter((s) => s.read === r).length)})`])], f.read, set('read')));
}
const withChosen = (counts, site) => (!site || counts.some(([s]) => s === site) ? counts : [[site, 0], ...counts]);
function refresh(focusId = null) {
  drawSelects(); drawList(); drawGaps();
  if (focusId) document.getElementById(focusId)?.focus();
}
/** "All peaks" where a peak is chosen: the way out of the filter, always at the same place. */
const peakButton = (id) => el('button', { type: 'button', class: 'glass-button rf-peakbtn', id, onClick: () => { const back = m.start; kept.peak = kept.peak >= 0 ? -1 : back; refresh(id); } });
function drawPeakButton(b) { b.textContent = kept.peak >= 0 ? 'Show all peaks' : `Only ${m.data.peaks[m.start].name}`; }

function sourcesPane() {
  const f = kept.filters;
  const search = el('input', { type: 'search', id: 'rf-q', value: f.q, placeholder: 'Title, site, route, year\u2026', autocomplete: 'off', spellcheck: 'false' });
  let timer = 0;
  search.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { if (m?.data) { kept.filters.q = search.value; refresh(); } }, 140); });
  m.search = search;
  m.selects = el('div', { class: 'hs-selects rf-selects', id: 'rf-selects' });
  const toggle = el('button', { type: 'button', class: 'glass-button hs-filterbtn', 'aria-expanded': 'false', 'aria-controls': 'rf-selects' }, 'Filters');
  toggle.addEventListener('click', () => toggle.setAttribute('aria-expanded', String(m.selects.classList.toggle('is-open'))));
  if (f.kind || f.site || f.read) { m.selects.classList.add('is-open'); toggle.setAttribute('aria-expanded', 'true'); }
  m.count = el('p', { class: 'hs-count', role: 'status' });
  m.list = el('div', { class: 'rf-list' });
  m.peakBtn = peakButton('rf-peakbtn');
  m.clearBtn = el('button', { type: 'button', class: 'hs-srcbtn', onClick: () => { kept.filters = { ...NO_FILTER }; m.search.value = ''; refresh(); m.search.focus(); } }, 'Clear filters');
  return el('div', { class: 'hs-pane glass-well-thick scroll' },
    el('div', { class: 'hs-filters' }, el('div', { class: 'hs-field hs-field--q' }, el('label', { for: 'rf-q' }, 'Search'), search), toggle, m.selects),
    el('div', { class: 'hs-countrow rf-countrow' }, m.count, el('div', { class: 'rf-countbtns' }, m.clearBtn, m.peakBtn)), m.list);
}
function drawList() {
  const { data } = m, f = kept.filters, on = Object.values(f).some(Boolean), hit = R.filterSources(data, { ...f, peak: kept.peak });
  const { own, shared } = R.split(hit, kept.peak), all = data.totals.sources.toLocaleString('en-GB');
  m.count.textContent = kept.peak >= 0
    ? `${hit.length.toLocaleString('en-GB')} of ${all} sources: ${own.toLocaleString('en-GB')} for ${peakName()}, ${shared} used for every peak`
    : `${on ? `${hit.length.toLocaleString('en-GB')} of ` : ''}${all} sources`;
  m.clearBtn.hidden = !on;
  drawPeakButton(m.peakBtn);
  const groups = R.groupSources(data, hit, { peak: kept.peak, kind: f.kind });
  fill(m.list, groups.length ? [line('hs-note', 'Most cited first. A source used in several places is listed in each.'), groups.map(section)] : line('hs-empty', 'No source fits these filters.'));
}

// ---------- reuse, checks, gaps ----------

const reusePane = () => el('div', { class: 'hs-pane glass-well-thick scroll' },
  line('hs-lead', 'What the terms that were found say about using this material elsewhere. The credits give the terms of each dataset.'),
  el('dl', { class: 'rf-reuse' }, m.data.conditions.map((c) => el('div', { 'data-condition': c.id }, el('dt', {}, c.head), el('dd', {}, el('p', { class: 'rf-reuse__who' }, c.who), line('hs-body', c.t))))),
  el('section', { class: 'hs-block' }, el('h3', {}, 'Before distributing'), line('hs-body', 'Several terms were never read on the provider\u2019s own page. Get a legal review before this tool, its data or its films are given to others. This page is information, not legal advice.')));

function checksPane() {
  const { checks: c, totals: t, credits } = m.data, n = (x) => x.toLocaleString('en-GB'), p = c.positions, unsure = credits.filter((x) => x.wording !== 'read').length;
  const table = (rows) => el('dl', { class: 'rf-tally' }, rows.map(([k, v, note]) => el('div', {}, el('dt', {}, k, note && el('span', { class: 'hs-note' }, note)), el('dd', {}, v))));
  return el('div', { class: 'hs-pane glass-well-thick scroll' },
    block('What was done', line('hs-body', 'AI research agents did the first research from search extracts, because the pages could not be opened. Later the pages were opened, and values were read on them and corrected. A second agent then opened the cited pages again and compared each entry with them. The records do not show that a person has checked the whole set.')),
    block('How each source was read', table(m.data.read.map((r, i) => [R.READ_WORDS[r].word, n(t.read[i]), R.READ_WORDS[r].note])),
      line('hs-note', `${n(t.mixed)} of the sources read directly also support figures that were taken from a search extract. Their entries say so.`)),
    block('Tallies from the records', table([
      ['Cases checked a second time', n(c.cases.cases)], ['Quotations looked for on the page again', n(c.cases.quotes), `${n(c.cases.notFoundQuotes)} were not there word for word and were rewritten. Five sites are no longer quoted; notes in our own words took the place of their quotations`],
      ['Timeline entries checked', n(c.cases.entries), `${n(c.cases.entriesCorrected)} were corrected`], ['Case statements removed', n(c.cases.removed)],
      ['Routes with values read on the page and re-checked', `${n(c.routes)} of ${n(m.data.refs.filter((x) => x[2] >= 0).length - c.cases.cases)}`],
      ['Waypoint positions', n(p.waypoints), `${n(p.sourced)} from a cited page or map object, ${n(p.derived)} worked out on a mapped line, ${n(p.none)} with no source found`],
      ['Quotations kept in the route histories', n(c.history.quotes), 'all of them from Wikipedia'], ['Passages told in our own words there', n(c.history.noted), 'each with a link to its page'],
      ['Points on which sources differ', n(c.history.disputes), `for ${n(c.history.routes)} routes`],
    ])),
    block('Limits', el('ul', { class: 'hs-points' }, [
      'Finding a quotation on a page shows that the page says it. It does not show that the page is right.',
      'Many entries rest on one news site, one database or Wikipedia.',
      `Physiology: ${n(c.physiology.rules - c.physiology.checked)} of ${n(c.physiology.rules)} rules rest on search extracts, memory or design choices. None was checked against a full paper.`,
      `Hazards: the ${n(c.hazard.thresholds)} settings of the hazard layer cite no source. They are general knowledge or choices made for this tool.`,
      `Credits: the terms or wording of ${n(unsure)} of ${n(credits.length)} are only partly confirmed, or not at all.`,
      'Titles are read from page addresses where the notes give none, so accents and capitals can be missing.',
      'A page can change after it was read.',
    ].map((x) => el('li', {}, x)))));
}

function gapsPane() {
  m.gapCount = el('p', { class: 'hs-count', role: 'status' }); m.gapPeakBtn = peakButton('rf-gappeakbtn'); m.gapList = el('div', { class: 'rf-gaplist' });
  const u = m.data.unlinked;
  return el('div', { class: 'hs-pane glass-well-thick scroll' },
    line('hs-lead', 'Pages, books and reports that could not be read, as the research notes record them. The American Alpine Journal was closed to the first research. Its pages were read later for the route histories, but the cases and route values were not gone through again.'),
    el('div', { class: 'hs-countrow rf-countrow' }, m.gapCount, m.gapPeakBtn), m.gapList,
    block('Sources with no address', el('ul', { class: 'hs-points' }, [`${R.count(u.history, 'note')} in the route histories name a source without an address.`, u.peaks > 0 && `The position notes of ${R.count(u.peaks, 'peak')} name Wikipedia or 8000ers.com without an address.`, `${R.count(u.mapper, 'address', 'addresses')} written by OpenStreetMap mappers on their own objects are not counted here. This project did not read them.`].filter(Boolean).map((x) => el('li', {}, x)))),
    block('Questions with no answer', line('hs-body', `The records hold ${R.count(u.openQuestions, 'open question')} in all. For the route histories, see \u201cNot found\u201d in History.`), el('a', { class: 'hs-src__link', href: '#/history' }, 'Open History')));
}
function drawGaps() {
  const list = R.filterGaps(m.data, kept.peak);
  m.gapCount.textContent = kept.peak >= 0 ? `${list.length} of ${R.count(m.data.gaps.length, 'item')}, for ${peakName()}` : R.count(list.length, 'item');
  drawPeakButton(m.gapPeakBtn);
  fill(m.gapList, list.length ? R.groupGaps(m.data, list).map((g) => el('section', { class: 'hs-group' }, el('div', { class: 'rf-grouphead' }, line('eyebrow', g.over), el('h3', { class: 'hs-group__head' }, g.label)), el('ul', { class: 'hs-points' }, g.items.map((x) => el('li', {}, x.t))))) : line('hs-empty', `Nothing is recorded as unread for ${peakName()}.`));
}

// ---------- mount ----------

const TABS = [['credits', 'Credits'], ['sources', 'Sources'], ['reuse', 'Reuse'], ['checks', 'Checks'], ['gaps', 'Not read']];
const wide = () => layout() === 'desk';
// On a wide screen the credits stand beside the list; elsewhere they are the first tab.
const tabFor = (id) => (id === null || (wide() && id === 'credits') ? 'sources' : id);
function place() { (wide() ? m.side : m.panes.credits).append(m.credits); }

function build() {
  const { data, root } = m, t = data.totals;
  const names = el('button', { type: 'button', class: 'hs-names', id: 'rf-names', role: 'switch', 'aria-checked': String(m.showNames), 'aria-describedby': 'rf-names-note', onClick: () => setShowNames(!m.showNames) }, el('span', { class: 'hs-names__box', 'aria-hidden': 'true' }), 'Show names');
  m.credits = creditsPane();
  m.panes = { credits: el('div', { class: 'hs-pane hs-pane--firsts' }), sources: sourcesPane(), reuse: reusePane(), checks: checksPane(), gaps: gapsPane() };
  for (const [id, label] of TABS) if (id !== 'credits') Object.entries({ tabindex: '0', role: 'region', 'aria-label': label }).forEach(([k, v]) => m.panes[id].setAttribute(k, v));
  m.seg = segments(TABS.map(([id, label]) => ({ id, label, pane: m.panes[id] })), { label: 'References', onChange: (id) => { if (m.chosen) kept.tab = id; } });
  m.seg.bar.classList.add('hs-tabs', 'rf-tabs');
  const head = el('div', { class: 'hs-head glass-well-thick' },
    el('div', { class: 'hs-head__title' }, el('h1', {}, 'References'), line('hs-head__sub', `${R.count(t.sources, 'source')} on ${R.count(t.sites, 'site')}`, el('span', { class: 'hs-word' }, ` \u00b7 cited ${R.count(t.citations, 'time')}`))),
    names, el('p', { class: 'sr', id: 'rf-names-note' }, m.showNames ? R.NAMES_ON_NOTE : R.NAMES_OFF_NOTE), !m.showNames && line('hs-note hs-head__note', R.NAMES_OFF_NOTE));
  m.side = el('section', { class: 'hs-side glass', 'aria-label': 'Credits' });
  fill(m.body, m.side, el('section', { class: 'hs-main glass', 'aria-label': 'References' }, head, m.seg.bar, Object.values(m.panes)));
  place(); refresh();
  m.chosen = false; m.seg.show(tabFor(kept.tab)); m.chosen = true;
  if (kept.refocus) { kept.refocus = false; names.focus({ preventScroll: true }); }
  root.dataset.ready = 'true';
}

function setShowNames(on) {
  kept.refocus = true; kept.showNames = on;
  // A site can have another name in the other list.
  kept.filters.site = '';
  R.writeShowNames(storage(), on);
  const { replay } = m.store.get();
  if (replay) m.store.set({ replay: { ...replay, showNames: on } });
  load();
}
async function load() {
  const inst = m;
  inst.showNames = R.readShowNames(storage()) ?? kept.showNames ?? true;
  delete inst.root.dataset.ready;
  try {
    const [data] = await Promise.all([R.loadReferences(window.fetch.bind(window), DATA_URL, inst.showNames), inst.css]);
    if (m !== inst) return;
    inst.data = data;
    inst.start = Math.max(0, data.peaks.findIndex((p) => p.id === inst.peakId));
    kept.peak ??= inst.start;
    build();
  } catch (err) {
    if (m !== inst) return;
    console.warn('References: the list could not be loaded.', err);
    fill(inst.body, el('div', { class: 'error-panel', role: 'alert' }, el('h2', {}, 'The references could not be shown'), el('p', {}, `${err?.message ?? err}`)));
  }
}

export default {
  mount(container, ctx) {
    const st = ctx.store.get();
    // Opened from a view: the peak in the top bar, and nothing else, is chosen.
    kept.peak = null; kept.filters = { ...NO_FILTER };
    kept.showNames = st.replay?.showNames ?? kept.showNames;
    const ground = el('canvas', { class: 'hist__ground', 'aria-hidden': 'true' }), body = el('div', { class: 'hist__body' }, el('p', { class: 'view__loading', role: 'status' }, 'Loading the references\u2026'));
    const root = el('div', { class: 'immersive hist refs' }, ground, el('div', { class: 'hist__shade', 'aria-hidden': 'true' }), body);
    container.append(root);
    m = { root, body, store: ctx.store, peakId: st.peak.id, css: Promise.all([sheet('history-view-css', './history.css'), sheet('references-view-css', './references.css')]), data: null };
    m.off = onLayout(() => { if (m?.root.dataset.ready) { place(); m.chosen = false; m.seg.show(tabFor(kept.tab)); m.chosen = true; } });
    load();
    requestAnimationFrame(() => setTimeout(() => { if (m?.root === root) drawGround(ground, st.terrain); }, 0));
  },
  unmount() { m?.off?.(); m?.root.remove(); m = null; },
};
