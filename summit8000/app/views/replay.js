// Replay view: a teaching case stepped through entry by entry. Timeline with the certainty of
// each time in words, what is disputed and the sources of each entry; the place of the current
// entry on the shared terrain view as the account gives it (one place, a span, differing versions,
// or none), with the teams that entry's account places and no others; panels for what the sources
// dispute, cite as factors and lessons, and what was not found; the people the sources name, behind
// a switch; and a "what if" that runs the simulator on a different input.
// It restates published accounts; it does not judge them and gives no verdict.

import { el, fill, limitsDetails, waypointStatusList } from '../ui.js';
import { fold, segments, layout } from '../glass.js';
import { floating, stripFor } from '../float.js';
import * as routesFallback from '../../core/routes.js';
import * as casesFallback from '../../core/cases.js';
import * as simulateFallback from '../../core/simulate.js';
import * as R from './replay-logic.js';

const CSS_ID = 'replay-view-css';
const DATA_URL = new URL('../../data/', import.meta.url).href;
const TABS = [
  ['decisions', 'Decisions'], ['disputed', 'Disputed'], ['factors', 'Factors'], ['lessons', 'Lessons'],
  ['notknown', 'What is not known'], ['weather', 'Weather'], ['people', 'People'], ['whatif', 'What if'], ['limits', 'Limits'],
];

// Case files do not change while the page is open; kept across remounts (the shell remounts
// the view when a case on another peak is chosen).
let indexPromise = null;
const caseCache = new Map();
const namesCache = new Map(); // filled only while "Show names" is on
let carried = null; // the what-if form, kept when the view is rebuilt for the names switch
let refocusNames = false; // the rebuild came from the names switch: focus goes back to it
const storage = () => { try { return window.localStorage; } catch { return null; } };
let m = null; // everything belonging to the mounted instance

function ensureCss() {
  if (document.getElementById(CSS_ID)) return;
  document.head.append(el('link', { id: CSS_ID, rel: 'stylesheet', href: new URL('./replay.css', import.meta.url).href }));
}

// Text taken from the case file is marked, so it can be told from the tool's own wording.
const fromCase = (tag, cls, text) => el(tag, { class: cls, 'data-from-case': '' }, text);
const h = (level, text, ...extra) => el(`h${level}`, { class: 'fl-h rp__h' }, text, ...extra);
const well = (cls, ...children) => el('div', { class: ['glass-well-thick fl-well', cls] }, children);
const reconstruction = () => el('span', { class: 'glass-label-safety', title: 'Put together from published accounts. It is not a record made at the time.' }, 'Reconstruction');
const note = (text) => el('p', { class: 'rp__note' }, text);
const honesty = (id) => m.replay.honesty.find((x) => x.id === id)?.text ?? '';

// A text of the case as parts: plain wording, and role phrases the names file links to a person,
// printed as "the role phrase (Name)". With names off every text is one plain part.
function caseText(tag, cls, parts, fallback = '') {
  if (!parts) return fromCase(tag, cls, fallback);
  return el(tag, { class: cls, 'data-from-case': '' }, R.nameParts(parts).map((p) => (p.names
    ? [p.text, el('span', { class: 'rp-name', 'data-name': '' }, ` (${p.names.join(', ')})`)]
    : p.text)));
}

// Links whose phrase occurs more than once in the text: listed beside it, never placed by guessing.
function besideNames(item) {
  if (!item?.beside?.length) return null;
  return el('p', { class: 'rp-beside', 'data-name': '' }, 'Named by the sources for this text: ',
    item.beside.map((b, i) => [i > 0 && '; ', '\u201c', el('span', { 'data-from-case': '' }, b.phrase), '\u201d is ', el('span', { class: 'rp-name' }, b.names.join(' and '))]),
    '. The wording occurs more than once here, so the name is not placed in the text.');
}

function certaintyTag(certainty) {
  const c = R.CERTAINTY_WORDS[certainty];
  return el('span', { class: ['rp-cert', `rp-cert--${certainty}`], title: c?.title }, `Time: ${(c?.word ?? certainty).toLowerCase()}`);
}

// The chip of an entry: its time certainty, and "part disputed" where the case marks a dispute
// about the time without calling the entry's own time disputed.
function timeChip(step) {
  const c = R.CERTAINTY_WORDS[step.timeCertainty];
  const part = step.timeCertainty !== 'disputed' && step.disputeAbout.includes('time');
  return el('span', { class: ['rp-cert', `rp-cert--${step.timeCertainty}`, part && 'rp-cert--part'], 'data-time-chip': '',
    title: part ? `${c?.title ?? ''} The case also marks a dispute about the time of this entry; what differs is written under the entry.` : c?.title }, R.timeChipText(step));
}

// What a source says: its words, or for a site that is not quoted what it is used for, in our own.
function sourceWords(s, mark) {
  return s.quote ? el('blockquote', { class: 'rp-quote', [mark]: '' }, `\u201c${s.quote}\u201d`)
    : el('p', { class: 'rp-src__note rp-src__used', [mark]: '' }, `Used for: ${s.usedFor}`);
}

function sourceList(sources, summary = null) {
  return el('details', { class: 'rp-src' },
    el('summary', {}, summary ?? `Sources (${sources.length})`),
    el('ul', {}, sources.map((s) => el('li', {},
      sourceWords(s, 'data-from-case'),
      s.note && fromCase('p', 'rp-src__note', s.note),
      sourceLink(s.url)))));
}

// With names hidden a source is shown by its site name alone: no address is printed and none is
// kept in a link target, because an address can carry a person's name.
function sourceLink(url, sourceNote = null) {
  const l = R.sourceLinkText(url, { showNames: m.names.shown });
  return [
    l.href ? el('a', { href: l.href, target: '_blank', rel: 'noopener noreferrer', 'data-from-case': '' }, l.text)
      : el('span', { class: 'rp-src__site', 'data-from-case': '', 'data-source-site': '' }, l.text),
    l.printedUrl && el('span', { class: 'rp-src__url', 'data-from-case': '' }, l.printedUrl),
    l.note && el('span', { class: 'rp-src__note', 'data-source-how': '' }, l.note),
    sourceNote && el('span', { class: 'rp-src__note', 'data-source-note': '' }, sourceNote),
  ];
}

const jumpBtn = (stepIndex, text = null) => el('button', {
  type: 'button', class: 'rp-link', 'data-jump': stepIndex, onClick: () => goTo(stepIndex, { jump: true }),
}, text ?? `Entry ${stepIndex + 1}, ${R.stepWhenText(m.replay.steps[stepIndex])}`);

// ---------- mount ----------

function mount(container, ctx) {
  ensureCss();
  const root = el('section', { class: 'rp fl immersive', 'aria-label': 'Case replay' });
  container.append(root);
  const inst = {
    root, ctx, store: ctx.store, alive: true, view: null, timer: 0, playing: false, speed: 1,
    cases: ctx.core?.cases ?? casesFallback, simulate: ctx.core?.simulate ?? simulateFallback,
    replay: null, caseData: null, stepIndex: 0, tab: 'disputed', whatIf: null, unsub: [],
    // The choice made in this visit, else the one kept from an earlier visit, else names shown.
    showNames: ctx.store.get().replay?.showNames ?? R.readShowNames(storage()) ?? true, names: null, namesProblem: null,
    // An embedded page has no map of its own: a 3D host draws the picture and is not sent the replay's markers.
    hostDraws: Boolean(ctx.embed?.embedded),
  };
  m = inst;
  root.append(el('p', { class: 'rp__loading glass-plate', role: 'status' }, 'Loading the case list\u2026'));
  start(inst).catch((err) => {
    if (m !== inst) return;
    console.warn('Replay view: the cases could not be loaded.', err);
    fill(root, el('div', { class: 'error-panel', role: 'alert' },
      el('h2', {}, 'The case replay could not be shown'), el('p', {}, `${err?.message ?? err}`)));
  });
}

function loader(inst) {
  return inst.cases.createCaseLoader({ fetch: window.fetch.bind(window), baseUrl: DATA_URL });
}

async function start(inst) {
  indexPromise ??= loader(inst).loadIndex();
  let index;
  try { index = await indexPromise; } catch (err) { indexPromise = null; throw err; }
  if (m !== inst) return;
  inst.index = index;
  const st = inst.store.get();
  const saved = st.replay ?? null;
  const onRoute = (c) => c.routeId === st.route?.id;
  const chosen = index.cases.find((c) => c.id === saved?.caseId && onRoute(c)) ?? index.cases.find(onRoute) ?? null;
  if (!chosen) { renderShell(inst, null); return; }
  if (!caseCache.has(chosen.id)) caseCache.set(chosen.id, loader(inst).loadCase(chosen.id));
  let loaded;
  try { loaded = await caseCache.get(chosen.id); } catch (err) { caseCache.delete(chosen.id); throw err; }
  if (m !== inst) return;
  inst.caseData = loaded.caseData;
  inst.route = st.route;
  inst.peak = st.peak;
  // buildReplay validates the case again and throws with the list of problems.
  // A waypoint that is not placed on the terrain in hand gives no position: the account's place
  // is then listed in words with the reason, and nothing is drawn or estimated on a leg without a line.
  inst.placement = (inst.ctx.core?.routes ?? routesFallback).routePlacement(st.route, st.peak, st.terrain ?? null);
  inst.replay = inst.cases.buildReplay(loaded.caseData, st.route, st.peak, { placement: inst.placement });
  inst.codes = R.teamCodes(inst.replay);
  // The names file is read only while the switch is on. With it off nothing that holds a name is fetched.
  let namesData = null;
  if (inst.showNames) {
    try {
      if (!namesCache.has(chosen.id)) namesCache.set(chosen.id, loader(inst).loadNames(chosen.id));
      namesData = (await namesCache.get(chosen.id)).names;
      if (m !== inst) return;
      inst.names = inst.cases.attachNames(loaded.caseData, namesData);
    } catch (err) {
      namesCache.delete(chosen.id);
      if (m !== inst) return;
      console.warn('Replay view: the names could not be loaded; the case is shown without them.', err);
      inst.namesProblem = `${err?.message ?? err}`;
    }
  }
  inst.names ??= inst.cases.attachNames(loaded.caseData, null);
  if (carried && carried.caseId === chosen.id) inst.whatIf = carried.whatIf;
  carried = null;
  const savedStep = saved?.caseId === chosen.id && Number.isInteger(saved.stepIndex) ? saved.stepIndex : 0;
  inst.stepIndex = Math.min(Math.max(savedStep, 0), inst.replay.steps.length - 1);
  if (saved?.caseId === chosen.id && TABS.some(([id]) => id === saved.tab)) inst.tab = saved.tab;
  renderShell(inst, chosen);
}

function remember() {
  m.store.set({ replay: { caseId: m.replay.caseId, stepIndex: m.stepIndex, tab: m.tab, showNames: m.showNames } });
}

// The view is rebuilt from the case file, so that with names off no node, title or label keeps one.
function setShowNames(on) {
  if (!m?.replay || on === m.showNames) return;
  stopPlay();
  m.showNames = on;
  remember();
  R.writeShowNames(storage(), on); // kept across a reload, so hidden names stay hidden
  refocusNames = true;
  carried = { caseId: m.replay.caseId, whatIf: m.whatIf };
  const { container, ctx } = { container: m.root.parentElement, ctx: m.ctx };
  unmount();
  mount(container, ctx);
}

function chooseCase(id) {
  const entry = m.index.cases.find((c) => c.id === id);
  if (!entry) return;
  stopPlay();
  m.store.set({ replay: { caseId: id, stepIndex: 0, tab: m.tab, showNames: m.showNames } });
  const st = m.store.get();
  const selectRoute = m.ctx.selectRoute ?? window.__summit?.selectRoute;
  if (entry.routeId !== st.route?.id && typeof selectRoute === 'function') {
    // The shell switches peak and route and mounts this view again on the new route.
    Promise.resolve(selectRoute(entry.routeId)).catch((err) => console.warn('Replay view: the route could not be switched.', err));
    return;
  }
  const { root: container, ctx } = { root: m.root.parentElement, ctx: m.ctx };
  unmount();
  mount(container, ctx);
}

// ---------- shell ----------

function casePicker(inst, chosen) {
  const select = el('select', { id: 'rp-case', onChange: (e) => chooseCase(e.target.value) },
    !chosen && el('option', { value: '' }, 'Choose a case'),
    inst.index.cases.map((c) => el('option', { value: c.id, selected: chosen?.id === c.id }, c.title)));
  // The title stands whole in the box; the list itself lies over it, unseen.
  return el('div', { class: 'rp__pick' },
    el('label', { for: 'rp-case' }, 'Case \u00b7 choosing one switches peak and route'),
    el('div', { class: 'rp__pickbox' }, chosen ? fromCase('h1', 'rp__title', chosen.title) : el('span', { class: 'rp__title' }, 'Choose a case'), select));
}

/** The terrain behind the panels, filling the window. */
function makeMap(inst) {
  inst.mapHost = el('div', { class: 'rp__map immersive__map' });
  inst.root.append(inst.mapHost);
  const st = inst.store.get();
  try {
    inst.view = inst.ctx.createTerrainView(inst.mapHost, { terrain: st.terrain, route: st.route, peak: st.peak });
    inst.view.setLayers?.({ route: true, camps: true, tracks: true, hazards: false, wind: false }); // "tracks" is the marker layer
  } catch (err) {
    console.warn('Replay view: the terrain view could not start.', err);
    inst.mapHost.append(el('p', { class: 'rp__loading glass-plate', role: 'status' }, `The terrain view could not start (${err?.message ?? err}). Places are listed in words.`));
  }
  inst.strip = stripFor(inst.view, inst.mapHost, st.terrain, `Terrain is drawn by the 3D host. ${R.HOST_MAP_NOTE}`);
}

function renderShell(inst, chosen) {
  const { root } = inst;
  fill(root);
  makeMap(inst);
  const float = (o) => {
    inst.float = floating({ root, label: 'Replay panels', strip: inst.strip, onFrame: (over) => inst.view?.setFurniture?.(over), ...o });
    inst.unsub.push(() => inst.float.stop());
  };
  if (!chosen) {
    const only = well('rp__head', el('div', { class: 'fl-row' }, el('h1', { class: 'ptitle' }, 'Replay'), reconstruction()), casePicker(inst, null),
      el('p', { class: 'fine rp__standing' }, `No case is recorded on ${inst.store.get().route?.name ?? 'this route'}. Choose a case from the list; the app then switches to that case\u2019s peak and route.`),
      el('p', { class: 'fine' }, 'Each replay is a reconstruction from published accounts, with its sources shown entry by entry.'));
    float({ columns: [{ name: 'left', shells: [{ node: el('aside', { class: 'fl-shell', 'aria-label': 'Case' }), wells: [only] }] }], sheet: { head: [only], body: [] } });
    inst.float.frame();
    return;
  }
  const rp = inst.replay;

  // ----- the case: one line each, the summary and the standing notes behind "About this case" -----
  const about = fold('About',
    caseText('p', 'rp__summary', inst.names.summary.summary), besideNames(inst.names.summary),
    el('div', { class: 'rp__standing', id: 'rp-standing' },
      el('p', {}, el('strong', {}, 'Reconstruction. '), honesty('reconstruction'), ' ', honesty('roles')),
      el('p', { id: 'rp-names-note' }, el('strong', {}, 'Names. '), honesty('names'),
        !inst.names.shown && ` ${R.NAMES_HIDDEN_NOTE}`,
        inst.namesProblem && el('span', { role: 'status' }, ` The names could not be loaded (${inst.namesProblem}); the case is shown without them.`),
        inst.showNames ? ' People named by public sources are shown beside their role wording; each name and its source are listed in the People panel.' : ' People are shown by role and team only.')));
  about.button.setAttribute('aria-label', 'About this case');
  const caseWell = well('rp__head', casePicker(inst, chosen),
    el('p', { class: 'fine rp__chips' }, `Outcome class in the case file: ${R.OUTCOME_WORDS[rp.outcome] ?? rp.outcome} \u00b7 ${R.fmtCaseDate(rp.dateRange.from)} to ${R.fmtCaseDate(rp.dateRange.to)} \u00b7 ${rp.steps.length} entries \u00b7 ${rp.teams.length} teams`),
    el('div', { class: 'rp__headrow' },
      el('button', { type: 'button', class: 'glass-button rp-switch', id: 'rp-names', role: 'switch', 'aria-checked': String(inst.showNames), 'aria-describedby': 'rp-names-note', onClick: () => setShowNames(!inst.showNames) },
        el('span', { class: 'rp-switch__box', 'aria-hidden': 'true' }), el('span', { class: 'rp-switch__label' }, R.SHOW_NAMES_LABEL), el('span', { class: 'rp-switch__state' }, inst.showNames ? 'On' : 'Off')),
      about.button),
    about.region);

  inst.caseWell = caseWell;

  // ----- timeline: a line per entry, the current one open -----
  const days = R.groupByDay(rp);
  inst.entryEls = new Map();
  const list = el('ol', { class: 'rp-days' }, days.map((day) => el('li', { class: 'rp-day' },
    el('h3', { class: 'rp-day__date' }, day.label),
    el('ol', { class: 'rp-day__entries' }, day.steps.map((s) => entryItem(inst, s))))));
  inst.timelineBox = el('div', { class: 'rp__timeline-scroll scroll', tabindex: '0', role: 'group', 'aria-label': 'Timeline entries' }, list);
  // The timeline holds hundreds of controls; this link, seen when it has focus, is the way past them by keyboard.
  const skip = el('a', { class: 'rp-skip', href: '#rp-play', onClick: (e) => { e.preventDefault(); goRegion('playback'); } }, 'Skip the timeline, to the playback controls');
  const how = fold('Timeline \u00b7 how the times are given', el('p', {}, `${honesty('times')} ${rp.timeBasis}`));
  inst.timeline = el('section', { class: 'glass-well-thick rp__timeline', 'aria-label': 'Timeline' },
    el('div', { class: 'rp__timelinehead' }, skip, how.button, how.region), inst.timelineBox);

  // ----- playback bar -----
  inst.posOut = el('output', { class: 'rp-ctl__pos', 'aria-live': 'off' });
  inst.whenOut = el('span', { class: 'rp-ctl__when' });
  inst.playBtn = el('button', { type: 'button', class: 'glass-button-primary rp-ctl__play', id: 'rp-play', onClick: togglePlay }, 'Play');
  inst.prevBtn = el('button', { type: 'button', class: 'glass-button', 'aria-label': 'Previous entry', onClick: () => { stopPlay(); step(-1); } }, '\u2190');
  inst.nextBtn = el('button', { type: 'button', class: 'glass-button', 'aria-label': 'Next entry', onClick: () => { stopPlay(); step(1); } }, '\u2192');
  inst.slider = el('input', {
    type: 'range', class: 'rp-ctl__slider range', min: 1, max: rp.steps.length, step: 1, 'aria-label': 'Entry number',
    onInput: (e) => { stopPlay(); goTo(Number(e.target.value) - 1, { scroll: true }); },
  });
  // Marks over the slider: where entries are disputed and where the sources record a decision.
  const share = (i) => (rp.steps.length > 1 ? i / (rp.steps.length - 1) : 0);
  const marks = rp.steps.flatMap((s) => [s.decisionPointIndexes.length && 'decision', s.disputeAbout.length && 'disputed'].filter(Boolean)
    .map((k) => el('span', { class: `rp-mark rp-mark--${k}`, style: { left: `calc(11px + (100% - 22px) * ${share(s.index).toFixed(4)})` } })));
  const speed = el('select', { id: 'rp-speed', class: 'fl-select', 'aria-label': 'Playback speed', title: 'Playback speed. At 1\u00d7 an entry is shown for 2.4 seconds.', onChange: (e) => { inst.speed = Number(e.target.value); if (inst.playing) { stopPlay(); togglePlay(); } } },
    R.SPEEDS.map((s) => el('option', { value: s, selected: s === inst.speed }, `${s}\u00d7`)));
  inst.cap = el('p', { class: 'rp-cap' });
  inst.ctlEvent = el('div', { class: 'rp-ctl__event', 'aria-hidden': 'true' });
  inst.controls = well('rp-ctl',
    fromCase('p', 'fine rp-ctl__case', rp.title), // shown in the sheet, where the case is behind a tab
    el('div', { class: 'rp-ctl__row', role: 'group', 'aria-label': 'Playback' }, inst.prevBtn, inst.playBtn, inst.nextBtn,
      speed),
    el('div', { class: 'rp-ctl__text' }, inst.posOut, inst.whenOut, reconstruction()),
    inst.ctlEvent,
    el('div', { class: 'rp-ctl__track' }, el('div', { class: 'rp-marks', 'aria-hidden': 'true' }, marks), inst.slider),
    el('div', { class: 'rp-ctl__foot' }, inst.cap,
      el('p', { class: 'fine rp-ctl__key' }, el('span', { class: 'rp-mark rp-mark--disputed', 'aria-hidden': 'true' }), 'disputed ', el('span', { class: 'rp-mark rp-mark--decision', 'aria-hidden': 'true' }), 'decision point'),
      el('p', { class: 'fine rp-ctl__note' }, 'Entry by entry, in the order of the account. Not a clock: many entries have no time of day.')),
    inst.hostDraws && el('p', { class: 'fine rp-host', 'data-host-note': '' }, R.HOST_MAP_NOTE));

  // ----- this entry: what is told, where, and which teams the account places -----
  inst.nowBox = el('div', { class: 'rp-now', 'aria-live': 'polite' });
  inst.placeBox = el('div', { class: 'rp-place', 'data-place': '' });
  inst.onMapList = el('ul', { class: 'rp-pos rp-pos--onmap' });
  inst.inWordsList = el('ul', { class: 'rp-pos rp-pos--words' });
  inst.notPlacedList = el('ul', { class: 'rp-pos rp-pos--none' });
  inst.notNamedList = el('ul', { class: 'rp-pos rp-pos--none' });
  inst.onMapWord = inst.hostDraws ? R.HOST_ON_MAP_HEADING : R.ON_MAP_HEADING;
  inst.inWordsWord = inst.hostDraws ? R.HOST_IN_WORDS_HEADING : R.IN_WORDS_HEADING;
  inst.onMapHead = h(3, inst.onMapWord);
  inst.inWordsHead = h(3, inst.inWordsWord);
  inst.notPlacedHead = h(3, R.NOT_PLACED_HEADING);
  inst.notNamedHead = el('summary', {}, R.NOT_STATED_HEADING);
  inst.inWordsCol = el('div', { class: 'rp__poscol rp-inwords' }, inst.inWordsHead, inst.inWordsList);
  const routesCore = inst.ctx.core?.routes ?? routesFallback;
  const howPlaces = fold('How places are shown',
    el('p', { id: 'rp-place-note' }, inst.hostDraws ? `${R.HOST_MAP_NOTE} ${R.HOST_PLACE_NOTE}` : R.PLACE_NOTE),
    el('p', { class: 'rp__positions-note' }, inst.hostDraws ? 'This is how the standalone page draws its own map; in this layout the 3D host draws the picture and none of it is shown there. ' : null, honesty('positions')),
    // Every waypoint of the route and whether it is placed on the terrain; a place the account
    // names at a waypoint that is not placed is listed in words, never drawn.
    inst.placement ? waypointStatusList(inst.placement, { statusLine: routesCore.waypointStatusLine, notes: routesCore.placementNotes(inst.placement).slice(1) }) : null);
  const entryPane = el('section', { class: 'fl-pane scroll rp__entry', 'aria-label': 'This entry' },
    well('rp-nowwell', inst.nowBox, el('div', { class: 'fl-rule' }, h(3, inst.hostDraws ? 'Place of this entry' : 'Place of this entry \u00b7 the numbered marker'), inst.placeBox)),
    well('rp__positions',
      el('div', { class: 'rp__poscol rp-onmap' }, inst.onMapHead, inst.onMapList),
      el('div', { class: 'rp__poscol rp-notplaced' }, inst.notPlacedHead, inst.notPlacedList),
      inst.inWordsCol,
      el('details', { class: 'limits rp-notstated' }, inst.notNamedHead, inst.notNamedList),
      howPlaces.button, howPlaces.region));

  // ----- the case: what the sources dispute, cite and leave open -----
  const counts = { decisions: rp.decisionPoints.length, disputed: rp.disputed.length, factors: rp.factorsCitedBySources.length, lessons: rp.lessonsCitedBySources.length, notknown: rp.notKnown.items.length, ...(inst.names.shown ? { people: inst.names.people.length } : {}) };
  inst.tabBtns = new Map();
  const tabBar = el('div', { class: 'glass-well-thick rp-tabs', id: 'rp-tabs', role: 'tablist', 'aria-label': 'Case panels', onKeydown: onTabKey }, TABS.map(([id, text]) => {
    const b = el('button', { type: 'button', role: 'tab', id: `rp-tab-${id}`, class: 'rp-tab', 'aria-controls': 'rp-panel', onClick: () => showTab(id) },
      text, id in counts && el('span', { class: 'rp-tab__n' }, ` ${counts[id]}`));
    inst.tabBtns.set(id, b);
    return b;
  }));
  inst.panel = el('div', { class: 'glass-well-thick rp__panel scroll', id: 'rp-panel', role: 'tabpanel', tabindex: '0' });
  const casePane = el('section', { class: 'fl-pane rp__case', 'aria-label': 'What the sources say' }, tabBar, inst.panel);

  // The timeline has a place of its own on a desk; in a sheet it is the first of the three parts.
  const seg = segments([
    { id: 'timeline', label: 'Timeline', pane: { set hidden(v) { inst.timelineOff = v; placeTimeline(inst); } } },
    { id: 'entry', label: 'This entry', pane: entryPane }, { id: 'case', label: 'The case', pane: { set hidden(v) { casePane.hidden = v; inst.caseOff = v; placeTimeline(inst); } } },
  ], { label: 'Timeline, this entry and the case', onChange: (id) => { root.dataset.part = id; inst.float?.frame(); } });
  inst.seg = seg;
  seg.bar.classList.add('rp__seg');
  const left = el('aside', { class: 'fl-shell rp__left', 'aria-label': 'Case and timeline' });
  const dock = el('section', { class: 'fl-shell rp__stage', 'aria-label': 'Playback' });
  const right = el('aside', { class: 'fl-shell rp__panels', 'aria-label': 'This entry and the case' });
  float({
    columns: [
      { name: 'left', shells: [{ node: left, wells: [caseWell, inst.timeline] }] },
      { name: 'dock', shells: [{ node: dock, wells: [inst.controls] }] },
      { name: 'right', shells: [{ node: right, wells: [seg.bar, entryPane, casePane] }] },
    ],
    sheet: { head: [inst.controls], body: [seg.bar, inst.timeline, entryPane, caseWell, casePane], start: 'half' },
    onArrange: (desk) => {
      seg.bar.querySelector('[data-seg="timeline"]').hidden = desk;
      if (desk && seg.current === 'timeline') seg.show('entry');
      placeTimeline(inst);
    },
  });
  seg.show(layout() === 'desk' ? 'entry' : 'timeline');

  showTab(inst.tab, { keep: true });
  goTo(inst.stepIndex, { scroll: inst.stepIndex > 0, keep: true });
  inst.float.frame();
  // A rebuild made by the names switch puts focus back on the switch, which says its new state.
  if (refocusNames) { refocusNames = false; if (layout() !== 'desk') seg.show('case'); root.querySelector('#rp-names')?.focus({ preventScroll: true }); }
}

// On a desk the case and the timeline stand beside the panels; in a sheet each belongs to one part.
function placeTimeline(inst) {
  const sheet = layout() !== 'desk';
  inst.timeline.hidden = sheet && inst.timelineOff === true;
  inst.caseWell.hidden = sheet && inst.caseOff === true;
}

/** Brings one of the three parts of the panels up, with room to read it. */
function openPart(id) {
  if (layout() !== 'desk' || id !== 'timeline') m.seg.show(id);
  if (layout() === 'phone' && m.float.sheet.height === 'low') m.float.sheet.set('half');
}

function entryItem(inst, s) {
  const rp = inst.replay;
  const teams = s.teams.length
    ? s.teams.map((t) => `${inst.codes.get(t.id)} ${t.label}`).join('; ')
    : 'No single team: an entry about the mountain or the season';
  const decisions = s.decisionPointIndexes.map((i) => rp.decisionPoints[i]);
  const disputed = s.disputedIndexes.map((i) => rp.disputed[i]);
  const named = inst.names.timeline[s.timelineIndex];
  const about = R.disputeText(s);
  const pc = R.PLACE_CERTAINTY_WORDS[s.place.certainty];
  const item = el('li', { class: ['rp-entry', decisions.length && 'rp-entry--decision'], 'data-step': s.index, 'data-entry': s.timelineIndex, 'data-certainty': s.timeCertainty, 'data-place-certainty': s.place.certainty, 'data-dispute': s.disputeAbout.join(' ') },
    el('button', { type: 'button', class: 'rp-entry__head', 'aria-label': `Go to entry ${s.index + 1}`, onClick: () => { stopPlay(); goTo(s.index, { hold: true }); } },
      el('span', { class: 'rp-entry__n' }, `${s.index + 1}`),
      el('span', { class: ['rp-entry__time', s.timePrecision !== 'minute' && 'rp-entry__time--none'] }, R.stepTimeText(s)),
      timeChip(s),
      about && el('span', { class: 'rp-cert rp-cert--disputed rp-entry__dispute', title: 'The case marks this entry as disputed and says what the accounts differ on. The tool does not choose between them.' }, `Disputed: ${about}`),
      el('span', { class: 'rp-entry__kind' }, R.KIND_WORDS[s.kind] ?? s.kind),
      decisions.length > 0 && el('span', { class: 'rp-entry__flag' }, 'Decision point')),
    caseText('p', 'rp-entry__event', named.event),
    el('div', { class: 'rp-entry__more', hidden: true }, besideNames(named),
    about && el('p', { class: 'rp-entry__meta rp-entry__dnote' }, el('span', { class: 'rp__k' }, `What differs (${about}): `), el('span', { 'data-from-case': '' }, s.disputeNote)),
    el('p', { class: 'rp-entry__meta' }, el('span', { class: 'rp__k' }, 'Teams: '), el('span', { 'data-from-case': '' }, teams)),
    el('p', { class: 'rp-entry__meta rp-entry__place' }, el('span', { class: 'rp__k' }, s.place.certainty === 'not-stated' ? 'Place, in the case file\u2019s own words: ' : 'Place: '), el('span', { 'data-from-case': '' }, R.placeText(s)),
      ' \u00b7 ', el('span', { class: ['rp-pc', `rp-pc--${s.place.certainty}`], title: pc?.title }, R.placeDrawnText(s, { map: !inst.hostDraws }))),
    decisions.map((d) => {
      const dn = inst.names.decisionPoints[d.index];
      return el('div', { class: 'rp-dp' },
        el('div', { class: 'rp-dp__h' }, 'Decision point, as the sources record it'),
        el('p', {}, el('span', { class: 'rp__k' }, 'Decided: '), caseText('span', null, dn.decision)),
        el('p', {}, el('span', { class: 'rp__k' }, 'Information available at the time: '), caseText('span', null, dn.informationAvailable)),
        el('p', {}, el('span', { class: 'rp__k' }, 'Alternatives in the sources: '), d.alternativesInSources ? caseText('span', null, dn.alternativesInSources) : d.alternativesNote),
        besideNames(dn),
        sourceList(d.sources, `Sources for this decision point (${d.sources.length})`));
    }),
    disputed.map((d) => el('p', { class: 'rp-entry__disp' },
      el('span', { class: 'rp-cert rp-cert--disputed' }, 'Linked disputed point'), ' ',
      el('button', { type: 'button', class: 'rp-link', 'data-to-disputed': d.index, onClick: () => { showTab('disputed'); focusDisputed(d.index); } }, el('span', { 'data-from-case': '' }, d.point)),
      ' Linked automatically by wording; the link may be wrong.')),
    sourceList(s.sources)));
  inst.entryEls.set(s.index, item);
  return item;
}

// ---------- stepping ----------

// The element whose scrolling moves the page here: the view on wide screens, the document on a phone.
function pageScroller(node) {
  for (let p = node.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight + 1) return p;
  }
  return document.scrollingElement ?? document.documentElement;
}

// Choosing an entry in the timeline never moves it on the screen (hold: true): the entry that was
// open closes and the chosen one opens, and the list is moved by exactly as much as that shifts it.
// A link that names an entry (jump: true) always brings that entry into view.
function goTo(index, { scroll = false, keep = false, hold = false, jump = false } = {}) {
  if (!m?.replay) return;
  const rp = m.replay;
  const i = Math.min(Math.max(index, 0), rp.steps.length - 1);
  const held = hold ? m.entryEls.get(i) : null;
  const heldTop = held ? held.getBoundingClientRect().top : 0;
  const prev = m.entryEls.get(m.stepIndex);
  const more = (node, open) => { const n = node?.querySelector('.rp-entry__more'); if (n) n.hidden = !open; };
  prev?.classList.remove('is-current');
  prev?.removeAttribute('aria-current');
  more(prev, false);
  m.stepIndex = i;
  const s = rp.steps[i];
  const item = m.entryEls.get(i);
  item.classList.add('is-current');
  item.setAttribute('aria-current', 'step');
  more(item, true);
  if (jump) openPart('timeline');
  m.slider.value = String(i + 1);
  m.posOut.textContent = `Entry ${i + 1} of ${rp.steps.length}`;
  // A button that is switched off while it has focus would drop focus to the page; it goes to its pair.
  const focused = document.activeElement;
  for (const [a, b, off] of [[m.prevBtn, m.nextBtn, i === 0], [m.nextBtn, m.prevBtn, i === rp.steps.length - 1]]) {
    if (off && focused === a) b.focus({ preventScroll: true });
    a.disabled = off;
  }
  const event = m.names.timeline[s.timelineIndex].event, about = R.disputeText(s);
  const when = `${R.fmtCaseDate(s.localDate, { weekday: true })} \u00b7 ${R.stepTimeText(s)}`;
  const labels = () => [timeChip(s), about && el('span', { class: 'rp-cert rp-cert--disputed' }, `Disputed: ${about}`), s.decisionPointIndexes.length > 0 && el('span', { class: 'rp-entry__flag' }, 'Decision point')];
  m.whenOut.textContent = when;
  fill(m.nowBox,
    el('p', { class: 'rp-now__when' }, el('span', { class: 'eyebrow' }, `Entry ${i + 1}`), ` ${when}`),
    el('div', { class: 'rp-now__labels' }, labels()),
    caseText('p', 'rp-now__event', event));
  fill(m.ctlEvent, el('div', { class: 'rp-now__labels' }, el('span', { class: 'rp-ctl__when' }, `${R.fmtCaseDate(s.localDate)} \u00b7 ${R.stepTimeText(s)}`), labels()), caseText('p', 'rp-ctl__eventtext', event));
  renderPositions();
  if (jump || scroll || m.playing) scrollEntryIntoView(item);
  if (held) {
    const moved = held.getBoundingClientRect().top - heldTop;
    if (Math.abs(moved) >= 1) pageScroller(held).scrollTop += moved;
  }
  if (!keep) remember();
}

// Stepping and playback keep the current entry in view in the timeline, wherever that scrolls: in
// its own box on a desk, with the sheet on a smaller screen. Nothing else on the page moves.
function scrollEntryIntoView(item) {
  if (!item.getClientRects().length) return; // the timeline is not on screen
  // Under the heading of its day, which stays at the top, and in a sheet under the row of tabs too.
  bringTo(item, layout() === 'desk' ? 32 : 84);
}

/** Scrolls whatever holds the node so that it stands `gap` px under the top of that. */
function bringTo(node, gap = layout() === 'desk' ? 12 : 60) {
  const sc = pageScroller(node);
  if (sc === document.documentElement || sc === document.scrollingElement) return;
  sc.scrollTop += node.getBoundingClientRect().top - sc.getBoundingClientRect().top - gap;
}

// The parts of the page, for the skip links. Focus goes with the scroll.
function goRegion(region) {
  if (!m?.replay) return;
  if (region === 'playback') { m.playBtn.focus({ preventScroll: true }); return; }
  openPart(region === 'timeline' ? 'timeline' : 'case');
  if (region === 'timeline') {
    const item = m.entryEls.get(m.stepIndex);
    scrollEntryIntoView(item);
    item.querySelector('.rp-entry__head')?.focus({ preventScroll: true });
  } else m.tabBtns.get(m.tab)?.focus({ preventScroll: true });
}

function step(delta) {
  const next = delta > 0 ? m.cases.nextStep(m.replay, m.stepIndex) : m.cases.prevStep(m.replay, m.stepIndex);
  if (next) goTo(next.index, { scroll: true });
  return Boolean(next);
}

function togglePlay() {
  if (!m?.replay) return;
  if (m.playing) { stopPlay(); return; }
  if (m.stepIndex >= m.replay.steps.length - 1) goTo(0, { scroll: true });
  m.playing = true;
  m.playBtn.textContent = 'Pause';
  const inst = m;
  const tick = () => {
    if (m !== inst || !inst.playing) return;
    if (!step(1) || inst.stepIndex >= inst.replay.steps.length - 1) { stopPlay(); return; }
    inst.timer = setTimeout(tick, R.playbackIntervalMs(inst.speed));
  };
  inst.timer = setTimeout(tick, R.playbackIntervalMs(inst.speed));
}

function stopPlay() {
  if (!m) return;
  clearTimeout(m.timer);
  m.timer = 0;
  m.playing = false;
  if (m.playBtn) m.playBtn.textContent = 'Play';
}

// What a placing rests on, opened on demand: the words of the account, or what it says in our own.
function basisDetails({ basis, basisNote }) {
  if (!basis && !basisNote) return null;
  return el('details', { class: 'rp-src rp-basis' },
    el('summary', {}, basis ? 'Words of the account this rests on' : 'What the account says, in our own words'),
    basis ? fromCase('blockquote', 'rp-quote', `\u201c${basis}\u201d`) : fromCase('p', 'rp-src__note', basisNote));
}

function teamRow(t, codeClass) {
  return el('li', { 'data-team': t.teamId },
    el('span', { class: ['rp-code', codeClass] }, t.code), el('span', { class: 'rp-pos__team', 'data-from-case': '' }, t.label),
    el('span', { class: 'rp-pos__where' },
      t.part && [el('strong', { class: 'rp-pos__part' }, 'Part of the team only: '), el('span', { 'data-from-case': '' }, t.part), '. '],
      t.text,
      t.description && [' In the case file: ', el('span', { 'data-from-case': '' }, t.description), /[.!?]$/.test(t.description) ? '' : '.'],
      t.locatedNote && [' ', el('span', { 'data-from-case': '' }, t.locatedNote)]),
    basisDetails(t));
}

function renderPositions() {
  const pos = R.positionsAtStep(m.replay, m.stepIndex);
  const markers = R.markersFor(pos);
  const map = !m.hostDraws; // false: a 3D host draws the picture and is not sent these markers
  m.view?.setMarkers(markers);
  // What the map of this page shows; empty where the host draws the picture, since nothing is sent to it.
  m.mapHost.dataset.markers = map ? R.markerSignature(markers) : '';
  const step = m.replay.steps[m.stepIndex];
  const p = pos.place;
  const n = p.stepIndex + 1;
  m.placeBox.dataset.place = p.certainty;
  m.placeBox.dataset.drawn = String(map ? p.marks.length : 0);
  m.placeBox.dataset.placeDisputed = String(p.disputed);
  const optionList = p.parts.length > 0 && el('ol', { class: 'rp-opts' }, p.parts.map((o) => el('li', { 'data-drawn': String(map && o.drawn) },
    el('span', { class: ['rp-code', 'rp-code--event', 'rp-code--reading'] }, `${n}${o.letter}`), ' ',
    el('span', { class: 'rp-opts__text' },
      o.roleWord && el('strong', {}, `${o.roleWord}: `), el('span', { 'data-from-case': '' }, o.description),
      o.drawn ? (map ? ` \u00b7 drawn dashed at ${o.where}` : ` \u00b7 ${o.where}`) : (map ? ` \u00b7 not drawn: ${o.notDrawnReason}` : ` \u00b7 no point: ${o.notDrawnReason}`)),
    basisDetails(o))));
  const inWordsOnly = [' In the words of the case file: ', el('span', { 'data-from-case': '' }, p.description), '.'];
  const none = map ? 'No marker: ' : 'No point: ';
  const k = p.parts.length;
  fill(m.placeBox,
    p.certainty === 'stated' && (p.drawn
      ? el('p', {}, el('span', { class: ['rp-code', 'rp-code--event', p.disputed && 'rp-code--reading'] }, `${n}`),
        p.disputed ? ' The place as this entry gives it: ' : ' One place, as the account gives it: ', p.where, '. ', p.note,
        p.disputed && (map ? ' The case marks the place of this entry as disputed, so the marker is dashed; what differs is written below.' : ' The case marks the place of this entry as disputed; what differs is written below.'))
      : el('p', {}, none, pos.noPlaceReason, '.', inWordsOnly)),
    p.certainty === 'span' && el('p', {}, el('strong', {}, 'A span, not one place. '), `The entry covers ${k === 1 ? 'a stretch of the route' : `${k} places or a stretch between them`}${map ? `; ${p.drawn ? 'each part that can be placed is drawn as a dashed marker' : 'no part of it can be drawn'}` : ''}.`),
    p.certainty === 'alternatives' && (p.disputed
      ? el('p', {}, el('strong', {}, 'Accounts differ on the place. '), `${k} version${k === 1 ? '' : 's'}${map ? `; ${p.drawn ? 'each one that can be placed is drawn as a dashed marker and labelled as one version' : 'none can be drawn'}` : ''}. The tool does not choose between them.`)
      : el('p', {}, el('strong', {}, 'The place is given in more than one way. '), `${k} wording${k === 1 ? '' : 's'}; the case does not mark the place of this entry as disputed${map ? `, and ${p.drawn ? 'each one that can be placed is drawn as a dashed marker' : 'none can be drawn'}` : ''}. The tool does not choose between them.`)),
    map && p.marks.some((mk) => mk.letters.length > 1) && el('p', { class: 'rp__note' }, `Where several of them fall on the same point of the map they share one marker, labelled with the entry number and how many it stands for (${p.marks.filter((mk) => mk.letters.length > 1).map((mk) => `${mk.label} for ${mk.letters.map((l) => `${n}${l}`).join(', ')}`).join('; ')}).`),
    p.certainty === 'relative' && el('p', {}, none, 'the account gives this place only relative to another place.', inWordsOnly),
    p.certainty === 'not-stated' && el('p', {}, none, 'the account gives no place for this entry.', inWordsOnly),
    optionList,
    // The note is the case's one note for everything it marks as disputed in this entry, so it is
    // labelled with all of it and not as a note on the place alone.
    p.disputed && el('p', { class: 'rp-place__disp' }, el('span', { class: 'rp-cert rp-cert--disputed' }, `Disputed: ${R.disputeText(step)}`), ' ',
      step.disputeAbout.length > 1 && 'The case gives one note for all of it: ', el('span', { 'data-from-case': '' }, step.disputeNote)));
  const count = (c) => `${c} of ${m.replay.teams.length}`;
  m.onMapHead.textContent = `${m.onMapWord} \u00b7 ${count(pos.onMap.length)}`;
  m.notPlacedHead.textContent = `${R.NOT_PLACED_HEADING} \u00b7 ${pos.notPlaced.length}`;
  m.inWordsHead.textContent = `${m.inWordsWord} \u00b7 ${pos.inWords.length}`;
  m.inWordsCol.hidden = pos.inWords.length === 0;
  m.notNamedHead.textContent = `${R.NOT_STATED_HEADING} \u00b7 ${pos.notNamed.length}`;
  fill(m.onMapList, pos.onMap.length ? pos.onMap.map((t) => teamRow(t, t.part ? 'rp-code--part' : null))
    : el('li', { class: 'rp-pos__empty' }, pos.named.length ? (map ? 'No team is drawn: the account of this entry gives no team a waypoint or an altitude it can be drawn at.' : 'The account of this entry gives no team a waypoint or an altitude.') : 'This entry names no team.'));
  fill(m.inWordsList, pos.inWords.map((t) => teamRow(map ? t : { ...t, text: t.text.replace('. Not drawn: ', '. No point: ') }, 'rp-code--none')));
  fill(m.notPlacedList, pos.notPlaced.length ? pos.notPlaced.map((t) => teamRow(map ? t : { ...t, text: t.text.replace('Never drawn: ', 'No point: ') }, 'rp-code--none'))
    : el('li', { class: 'rp-pos__empty' }, pos.named.length ? 'Every team this entry names is placed by its account.' : 'This entry names no team.'));
  fill(m.notNamedList, pos.notNamed.length ? pos.notNamed.map((t) => el('li', { 'data-team': t.teamId },
    el('span', { class: 'rp-code rp-code--none' }, t.code), el('span', { class: 'rp-pos__team', 'data-from-case': '' }, t.label),
    el('span', { class: 'rp-pos__where' }, t.text,
      t.lastNamed && [' Last named in ', jumpBtn(t.lastNamed.stepIndex, `entry ${t.lastNamed.stepIndex + 1}, ${t.lastNamed.when}`), '. It is not carried over to this entry.'])))
    : el('li', { class: 'rp-pos__empty' }, 'Every team is named in this entry.'));
  // The place of the entry in one line, in the playback bar.
  m.cap.textContent = R.pinCaption(pos, { map });
}

// ---------- panels ----------

// Left and Right move along the tabs, Home and End go to the ends; the tab focused is the one shown.
function onTabKey(e) {
  const ids = TABS.map(([id]) => id);
  const i = ids.indexOf(m.tab);
  const next = e.key === 'ArrowRight' ? (i + 1) % ids.length : e.key === 'ArrowLeft' ? (i - 1 + ids.length) % ids.length
    : e.key === 'Home' ? 0 : e.key === 'End' ? ids.length - 1 : -1;
  if (next < 0) return;
  e.preventDefault();
  showTab(ids[next]);
  m.tabBtns.get(ids[next]).focus();
}

function showTab(id, { keep = false } = {}) {
  m.tab = id;
  for (const [tid, b] of m.tabBtns) {
    b.setAttribute('aria-selected', String(tid === id));
    b.tabIndex = tid === id ? 0 : -1;
  }
  m.panel.setAttribute('aria-labelledby', `rp-tab-${id}`);
  m.panel.dataset.tab = id;
  const wide = m.root.dataset.tab === 'whatif' || id === 'whatif';
  m.root.dataset.tab = id; // the what-if needs a wider panel for its two columns
  fill(m.panel, PANELS[id]());
  m.panel.scrollTop = 0;
  if (!keep) { openPart('case'); remember(); }
  if (wide) m.float?.frame();
}

function focusDisputed(index) {
  const node = m.panel.querySelector(`[data-disputed="${index}"]`);
  if (!node) return;
  bringTo(node);
  node.classList.add('is-target');
  node.focus({ preventScroll: true });
}

function citedList(items, key, named) {
  return el('ol', { class: 'rp-cited' }, items.map((it, i) => el('li', {}, caseText('p', 'rp-cited__text', named[i][key]), besideNames(named[i]), sourceList(it.sources))));
}

const PANELS = {
  decisions() {
    const rp = m.replay;
    return [
      h(2, 'Decision points'),
      note('Each is shown in the timeline at its entry, with what was decided and the information available at the time as the sources record it. Nothing here says what else could have been decided unless a source does.'),
      rp.decisionPoints.length ? el('ol', { class: 'rp-cited' }, rp.decisionPoints.map((d) => el('li', {},
        caseText('p', 'rp-cited__text', m.names.decisionPoints[d.index].decision), el('p', { class: 'rp__small' }, jumpBtn(d.stepIndex)))))
        : note('The case file lists no decision points.'),
    ];
  },
  disputed() {
    const rp = m.replay;
    return [
      h(2, 'Disputed'),
      note(honesty('disputed')),
      rp.disputed.length ? el('ol', { class: 'rp-disputed' }, rp.disputed.map((d) => {
        const dn = m.names.disputed[d.index];
        return el('li', { 'data-disputed': d.index, tabindex: '-1' },
          caseText('h3', 'rp-disputed__point', dn.point),
          el('ol', { class: 'rp-versions' }, d.versions.map((v, i) => el('li', {},
            el('div', { class: 'rp__k' }, `Version ${i + 1} of ${d.versions.length}`),
            caseText('p', 'rp-cited__text', dn.versions[i]), sourceList(v.sources)))),
          besideNames(dn),
          el('p', { class: 'rp__small' }, d.linkNote, d.links.map((l) => [' ', jumpBtn(l.stepIndex)])));
      }))
        : note('The case file lists no disputed points.'),
      rp.stepsWithDispute.length > 0 && el('div', { class: 'rp__block' },
        h(3, `Entries the case marks disputed, and what about \u00b7 ${rp.stepsWithDispute.length}`),
        el('ul', { class: 'rp-jumps' }, rp.stepsWithDispute.map((i) => el('li', { 'data-dispute': rp.steps[i].disputeAbout.join(' ') },
          el('span', { class: 'rp-cert rp-cert--disputed' }, `Disputed: ${R.disputeText(rp.steps[i])}`), ' ', jumpBtn(i))))),
    ];
  },
  factors() {
    return [
      h(2, 'Factors, as the sources state them'),
      note(`These are what the cited sources say contributed. ${honesty('lessons')}`),
      citedList(m.replay.factorsCitedBySources, 'factor', m.names.factors),
    ];
  },
  lessons() {
    return [
      h(2, 'Lessons, as the sources state them'),
      note(`These are what the cited sources say was learned. ${honesty('lessons')}`),
      citedList(m.replay.lessonsCitedBySources, 'lesson', m.names.lessons),
    ];
  },
  notknown() {
    const rp = m.replay;
    const nk = rp.notKnown;
    const sizes = nk.teamsWithoutSize.map((id) => rp.teams.find((t) => t.id === id)?.label ?? id);
    return [
      h(2, 'What is not known'),
      el('p', { class: 'rp__lead' }, nk.heading),
      note(nk.note),
      nk.items.length ? el('ul', { class: 'rp-list' }, nk.items.map((t) => fromCase('li', null, t))) : note('The case file lists nothing under this heading.'),
      h(3, 'Gaps in the timeline itself'),
      el('ul', { class: 'rp-list' },
        el('li', {}, `${nk.stepsWithoutPosition} of ${rp.steps.length} entries have no single stated place that can be drawn.`),
        el('li', {}, `How the accounts give the place: one place in ${nk.stepsByPlaceCertainty.stated} entries, a span in ${nk.stepsByPlaceCertainty.span}, in more than one way in ${nk.stepsByPlaceCertainty.alternatives}, relative to another place in ${nk.stepsByPlaceCertainty.relative}, not stated in ${nk.stepsByPlaceCertainty['not-stated']}.`),
        nk.teamsNotLocated.length > 0 && el('li', {}, 'Never drawn, because the label covers several separate parties: ', el('span', { 'data-from-case': '' }, nk.teamsNotLocated.map((id) => rp.teams.find((t) => t.id === id)?.label ?? id).join('; ')), '.'),
        el('li', {}, `${nk.stepsWithoutTimeOfDay} of ${rp.steps.length} entries have a date but no time of day.`),
        el('li', {}, sizes.length ? ['Team size is not stated in the sources read for: ', el('span', { 'data-from-case': '' }, sizes.join('; ')), '.'] : 'Every team has a stated size.')),
    ];
  },
  weather() {
    const rp = m.replay;
    return [
      h(2, 'Weather, as the sources describe it'),
      note('A prose summary from the cited sources. The case holds no numeric weather series.'),
      caseText('p', 'rp-cited__text', m.names.weather.summary), besideNames(m.names.weather), sourceList(rp.weather.sources),
      rp.additionalNotes.map((n) => el('div', { class: 'rp__block' },
        h(3, 'Further note in the case file'), fromCase('p', 'rp-cited__text', n.summary), sourceList(n.sources))),
    ];
  },
  limits() {
    const rp = m.replay;
    const v = rp.verification;
    return [
      h(2, 'Limits of this replay'),
      el('ul', { class: 'rp-list' }, rp.honesty.map((x) => el('li', {}, x.text))),
      h(3, 'How the case file was checked'),
      el('ul', { class: 'rp-list' },
        el('li', {}, 'Method: ', el('span', { 'data-from-case': '' }, String(v.method))),
        typeof v.checkedBy === 'string' && el('li', {}, 'Checked by: ', el('span', { 'data-from-case': '' }, v.checkedBy)),
        typeof v.checkSummary?.caveat === 'string' && el('li', {}, 'Caveat: ', el('span', { 'data-from-case': '' }, v.checkSummary.caveat))),
      limitsDetails('How the replay is built', rp.flags, { open: true }),
      h(3, 'Teams'),
      el('ul', { class: 'rp-list rp-teams' }, rp.teams.map((t, i) => el('li', {},
        el('span', { class: 'rp-code' }, m.codes.get(t.id)), ' ', caseText('span', null, m.names.teams[i].label),
        ` \u00b7 ${t.size === null ? t.sizeNote : `${t.size} ${t.size === 1 ? 'person' : 'people'} in the sources`}`,
        t.style && [' \u00b7 ', caseText('span', null, m.names.teams[i].style)],
        !t.located && [' \u00b7 Never drawn on the map: ', el('span', { 'data-from-case': '' }, t.locatedNote)],
        besideNames(m.names.teams[i])))),
    ];
  },
  people() {
    const nm = m.names;
    if (!nm.shown) {
      return [
        h(2, 'People'),
        el('p', { class: 'rp__lead' }, 'Names are hidden.'),
        note(`${honesty('roles')} Turn on \u201c${R.SHOW_NAMES_LABEL}\u201d beside the case picker to list the people the cited sources name, each with the source.`),
      ];
    }
    const byTeam = [...m.replay.teams.map((t) => ({ label: t.label, code: m.codes.get(t.id), people: nm.people.filter((p) => p.teamId === t.id) })),
      { label: 'Not a member of a team in this case', code: null, people: nm.people.filter((p) => p.teamId === null) }].filter((g) => g.people.length);
    return [
      h(2, `People named by the sources \u00b7 ${nm.people.length}`),
      el('p', { class: 'rp__lead' }, honesty('names')),
      note(honesty('names-shown')),
      note('Each name is listed with a short description of the role, the team, and the public source the name was read on. That source is the names file\u2019s own and is not always one of the sources cited in the timeline. The list is not complete: a role is left unnamed where no page read names the person.'),
      byTeam.map((g) => el('section', { class: 'rp-people', 'aria-label': g.label },
        el('h3', { class: 'rp-people__team' }, g.code && [el('span', { class: 'rp-code' }, g.code), ' '], el('span', { 'data-from-case': '' }, g.label)),
        el('ul', { class: 'rp-people__list' }, g.people.map((p) => el('li', { 'data-person': p.id },
          el('span', { class: 'rp-people__name rp-name', 'data-name': '' }, p.name),
          p.nameVariants.length > 0 && el('span', { class: 'rp-people__var', 'data-name': '' }, `Also written: ${p.nameVariants.map((v, i) => (p.variantNotes[i] ? `${v} (${p.variantNotes[i]})` : v)).join('; ')}`),
          // The label is written by the names file to say who is meant; it is not a quotation of the case text.
          el('span', { class: 'rp-people__role' }, 'Role, as the names file describes it: ', el('span', { class: 'rp-people__rolelabel', 'data-role-label': '' }, p.roleLabel)),
          p.linkCount === 0 && el('span', { class: 'rp-people__role', 'data-unlinked': '' }, 'Listed by the names file only: no wording in the case text is linked to this name, so it appears nowhere else in the replay.'),
          el('details', { class: 'rp-src' },
            el('summary', {}, 'Source for this name'),
            el('ul', {}, el('li', {}, sourceWords(p, 'data-name'), sourceLink(p.sourceUrl, p.sourceNote))))))))),
    ];
  },
  whatif: whatIfPanel,
};

// ---------- what if ----------

function whatIfPanel() {
  const w = (m.whatIf ??= { teams: R.whatIfTeams(m.cases, m.caseData, m.route, m.peak), teamId: null, form: null, run: null, refused: null });
  const available = w.teams.filter((t) => t.available);
  const others = w.teams.filter((t) => !t.available);
  if (!w.teamId && available.length) selectWhatIfTeam(available[0].teamId);
  const intro = [
    h(2, 'What if'),
    el('p', { class: 'rp__lead' }, honesty('what-if')),
    note('The simulator input is built from what the case states for one team\u2019s summit day. Fields the case does not state are empty until you fill them. You can then change the start time, the turnaround time or the oxygen and run the simulator. Its output is ranges that follow from the route data and your input.'),
  ];
  if (!available.length) return [...intro, note('The case reads no summit day for any team, so there is no input to build.')];
  const teamSelect = el('select', { id: 'rp-wi-team', onChange: (e) => { selectWhatIfTeam(e.target.value); showTab('whatif'); } },
    available.map((t) => el('option', { value: t.teamId, selected: t.teamId === w.teamId }, `${m.codes.get(t.teamId)} ${t.label}${t.summitDoubt ? ` \u00b7 ${t.summitDoubt}` : ''}`)));
  const chosen = available.find((t) => t.teamId === w.teamId);
  w.body = el('div', { class: 'rp-wi' });
  renderWhatIfBody();
  return [
    ...intro,
    el('div', { class: 'field' }, el('label', { for: 'rp-wi-team' }, 'Team for which a summit day is read from the case'), teamSelect,
      el('p', { class: 'rp__small' }, 'A summit day is read from the first entry that names the team at the summit, or at its highest waypoint above the top camp after a departure entry. Such an entry gives the place of the event; the reading is the tool\u2019s, not a statement in the case.'),
      chosen?.summitDoubt && el('p', { class: 'rp-wi__doubt', id: 'rp-wi-doubt' }, el('span', { class: 'rp-cert rp-cert--disputed' }, 'Disputed'), ' ',
        `Note for this team: ${chosen.summitDoubt}. The day read here is one version. `,
        el('button', { type: 'button', class: 'rp-link', onClick: () => goTo(chosen.plan.context.highPointStepIndex, { scroll: true }) }, `See entry ${chosen.plan.context.highPointStepIndex + 1}`), '.')),
    others.length > 0 && el('details', { class: 'limits' },
      el('summary', {}, `Teams with no summit day read from the case (${others.length})`),
      el('ul', {}, others.map((t) => el('li', {}, el('span', { 'data-from-case': '' }, t.label), `: ${t.reason}.`)))),
    w.body,
  ];
}

function selectWhatIfTeam(teamId) {
  const w = m.whatIf;
  w.teamId = teamId;
  w.plan = w.teams.find((t) => t.teamId === teamId).plan;
  w.form = R.initialWhatIfForm(w.plan, m.route);
  w.run = null;
  w.refused = null;
}

const wpName = (id) => m.route.waypoints.find((x) => x.id === id)?.name ?? id;

function wpOptions(selected, { placeholder = 'Not filled', summit = false, extra = [] } = {}) {
  const wps = summit ? m.route.waypoints : m.route.waypoints.slice(0, -1);
  return [
    el('option', { value: '', selected: !selected }, placeholder),
    extra.map(([value, text]) => el('option', { value, selected: selected === value }, text)),
    wps.map((x) => el('option', { value: x.id, selected: selected === x.id }, x.name)),
  ];
}

function field(id, labelText, control, hint = null) {
  return el('div', { class: 'field' }, el('label', { for: id }, labelText), control, hint && el('p', { class: 'rp__small' }, hint));
}

function renderWhatIfBody() {
  const w = m.whatIf;
  const { plan, form } = w;
  const ctxt = plan.context;
  const sp = plan.planInput.summitPush;
  const changed = () => { w.run = null; w.refused = null; refreshWhatIfStatus(); };
  const bind = (key, target = form) => (e) => { target[key] = e.target.value; changed(); };
  const words = (f) => R.FIELD_WORDS[f] ?? f;
  // A choice the user has to make is a pressed button; nothing is pressed until they choose.
  const choices = [];
  const syncChoices = () => { for (const c of choices) c.btn.setAttribute('aria-pressed', String(c.on())); o2Box.hidden = form.oxygenMode !== 'bottles'; };
  const choiceBtn = (id, text, on, set) => {
    const btn = el('button', { type: 'button', class: 'glass-button rp-choice', id, 'aria-pressed': String(on()), onClick: () => { set(); changed(); syncChoices(); } }, text);
    choices.push({ btn, on });
    return btn;
  };

  const statedList = el('ul', { class: 'rp-list' }, plan.stated.map((s) => el('li', {},
    el('strong', {}, `${words(s.field)}: `), el('span', { 'data-from-case': '' }, s.field.endsWith('WaypointId') ? wpName(s.value) : String(s.value)),
    ` \u00b7 ${s.basis}`, s.timeCertainty && [' \u00b7 ', certaintyTag(s.timeCertainty)])));
  const leftList = el('ul', { class: 'rp-list rp-wi__left' }, plan.leftToUser.map((l) => el('li', { 'data-field': l.field },
    el('strong', {}, `${words(l.field)}: `), `${l.reason}. `,
    el('span', { class: 'rp-wi__todo' }, R.LEFT_OUT_FIELDS[l.field] ?? 'To fill in below.'))));

  // Push
  const startDays = [...new Set([form.summitDay - 1, form.summitDay, sp.dayIndex])].filter((d) => Number.isInteger(d) && d >= 0 && d < form.nights.length).sort((a, b) => a - b);
  const push = el('fieldset', { class: 'rp-wi__set' }, el('legend', {}, 'Summit push'),
    field('rp-wi-from', 'Camp the push starts from', el('select', { id: 'rp-wi-from', onChange: bind('from') }, wpOptions(form.from)),
      form.fromStated ? `The case gives ${wpName(sp.fromWaypointId)}. The simulator needs this to be the sleeping place of the night before the summit day.` : 'Not stated in the case. The simulator needs this to be the sleeping place of the night before the summit day.'),
    field('rp-wi-day', 'Day the push starts', el('select', { id: 'rp-wi-day', onChange: (e) => { form.startDay = Number(e.target.value); changed(); } },
      startDays.map((d) => el('option', { value: d, selected: d === form.startDay }, `${R.fmtCaseDate(form.nights[d].date)}${d === form.summitDay ? ' (the summit day)' : ' (the day before)'}`))),
      `The case gives ${R.fmtCaseDate(form.nights[sp.dayIndex]?.date ?? ctxt.summitDate)}.`),
    field('rp-wi-start', 'Start time, local', el('input', { id: 'rp-wi-start', type: 'time', value: form.startTime, onInput: bind('startTime') }),
      form.startStated ? (R.startCertaintyNote(plan) ? [`${R.startCertaintyNote(plan)} `, jumpBtn(ctxt.departureStepIndex, `See entry ${ctxt.departureStepIndex + 1}`), '. Change it to run a different start.']
        : `The case gives ${sp.startTimeLocal}; change it to run a different start.`) : 'Not stated in the case.'),
    el('div', { class: 'field' }, el('span', { class: 'rp-wi__q', id: 'rp-wi-turn-q' }, 'Turnaround time, local'),
      el('div', { class: 'rp-wi__choice', role: 'group', 'aria-labelledby': 'rp-wi-turn-q' },
        choiceBtn('rp-wi-turn-time', 'Set a time', () => form.turnaroundMode === 'time', () => { form.turnaroundMode = 'time'; }),
        el('input', { id: 'rp-wi-turn', type: 'time', 'aria-label': 'Turnaround time', value: form.turnaroundTime, onInput: (e) => { form.turnaroundTime = e.target.value; if (e.target.value) form.turnaroundMode = 'time'; changed(); syncChoices(); } }),
        choiceBtn('rp-wi-turn-none', 'No turnaround time', () => form.turnaroundMode === 'none', () => { form.turnaroundMode = 'none'; })),
      el('p', { class: 'rp__small' }, 'The case does not give one planned turnaround time for this team as a single figure.',
        ctxt.turnaroundMentions.disputedIndexes.length > 0 && [' Turnaround is among the disputed points: ', el('button', { type: 'button', class: 'rp-link', onClick: () => { showTab('disputed'); focusDisputed(ctxt.turnaroundMentions.disputedIndexes[0]); } }, 'open the Disputed panel'), '.'],
        ctxt.turnaroundMentions.decisionPointIndexes.length > 0 && [' Mentioned at decision point: ', ctxt.turnaroundMentions.decisionPointIndexes.map((i) => [jumpBtn(m.replay.decisionPoints[i].stepIndex), ' '])])));

  // Team
  const team = el('fieldset', { class: 'rp-wi__set' }, el('legend', {}, 'Team'),
    ctxt.teamStyle && el('p', { class: 'rp__small' }, 'The case describes this team as: ', el('span', { 'data-from-case': '' }, ctxt.teamStyle), '. It gives no bottle counts or flow rates.'),
    field('rp-wi-res', 'Residence altitude, metres (0 to 6,000)', el('input', { id: 'rp-wi-res', type: 'number', min: 0, max: 6000, step: 50, inputmode: 'numeric', value: form.residenceAltM, onInput: bind('residenceAltM') }), 'Not in the case.'),
    field('rp-wi-prior', 'Prior acclimatisation', el('select', { id: 'rp-wi-prior', onChange: bind('priorAcclimatisation') },
      el('option', { value: '' }, 'Not filled'),
      [['none', 'None: the model starts at the residence altitude'], ['partial', 'Partial: 7 days already at the first night\u2019s altitude'], ['recent', 'Recent: 21 days already at the first night\u2019s altitude']]
        .map(([v, t]) => el('option', { value: v, selected: form.priorAcclimatisation === v }, t))),
      'Not in the case. The day counts are a convention of the simulator with no source.'),
    el('div', { class: 'field' }, el('span', { class: 'rp-wi__q', id: 'rp-wi-o2-q' }, 'Supplemental oxygen'),
      el('div', { class: 'rp-wi__choice', role: 'group', 'aria-labelledby': 'rp-wi-o2-q' },
        choiceBtn('rp-wi-o2-none', 'None', () => form.oxygenMode === 'none', () => { form.oxygenMode = 'none'; }),
        choiceBtn('rp-wi-o2-bottles', 'Bottles', () => form.oxygenMode === 'bottles', () => { form.oxygenMode = 'bottles'; }))));
  const o2 = form.oxygen;
  const o2Box = el('div', { class: 'rp-wi__grid', hidden: form.oxygenMode !== 'bottles' },
    field('rp-wi-o2n', 'Bottles', el('input', { id: 'rp-wi-o2n', type: 'number', min: 1, max: 40, step: 1, value: o2.bottleCount, onInput: bind('bottleCount', o2) })),
    field('rp-wi-o2l', 'Litres of gas in each', el('input', { id: 'rp-wi-o2l', type: 'number', min: 1, step: 10, value: o2.litresPerBottle, onInput: bind('litresPerBottle', o2) })),
    field('rp-wi-o2c', 'Flow climbing, L/min', el('input', { id: 'rp-wi-o2c', type: 'number', min: 0, max: 20, step: 0.5, value: o2.flowClimb, onInput: bind('flowClimb', o2) })),
    field('rp-wi-o2s', 'Flow sleeping, L/min', el('input', { id: 'rp-wi-o2s', type: 'number', min: 0, max: 20, step: 0.5, value: o2.flowSleep, onInput: bind('flowSleep', o2) })),
    field('rp-wi-o2w', 'Used from', el('select', { id: 'rp-wi-o2w', onChange: bind('startAt', o2) }, wpOptions(o2.startAt, { summit: true }))));
  team.append(o2Box);

  // Itinerary
  const fillAll = (key, value) => {
    if (!value) return;
    for (const n of form.nights) if (!n[key]) n[key] = value;
    changed();
    renderWhatIfBody();
  };
  const bulkSleep = el('select', { id: 'rp-wi-bulk-sleep', 'aria-label': 'Sleeping place for every night not yet filled' }, wpOptions('', { placeholder: 'Choose a place' }));
  const bulkHigh = el('select', { id: 'rp-wi-bulk-high', 'aria-label': 'High point for every day not yet filled' }, wpOptions('', { placeholder: 'Choose a high point', extra: [['same', 'No higher than the sleeping place']] }));
  const unstatedSleep = form.nights.filter((n) => n.sleepBasis !== 'case').length;
  const itinerary = el('fieldset', { class: 'rp-wi__set' }, el('legend', {}, `Itinerary \u00b7 ${form.nights.length} days from ${R.fmtCaseDate(form.nights[0].date)}`),
    el('p', { class: 'rp__small' }, `The first day is the date of this team\u2019s first entry in the case, not a stated start of the expedition. The case states the sleeping place for ${form.nights.length - unstatedSleep} of ${form.nights.length} nights.`),
    el('div', { class: 'rp-wi__bulk' },
      bulkSleep, el('button', { type: 'button', class: 'glass-button', id: 'rp-wi-bulk-sleep-go', onClick: () => fillAll('sleep', bulkSleep.value) }, 'Fill empty nights'),
      bulkHigh, el('button', { type: 'button', class: 'glass-button', id: 'rp-wi-bulk-high-go', onClick: () => fillAll('high', bulkHigh.value) }, 'Fill empty high points')),
    el('ol', { class: 'rp-nights' }, form.nights.map((n) => el('li', { class: ['rp-night', n.isSummitDay && 'rp-night--summit'] },
      el('span', { class: 'rp-night__date' }, R.fmtCaseDate(n.date, { year: false }), n.isSummitDay && ' \u00b7 summit day', n.index === form.summitDay - 1 && ' \u00b7 night before'),
      el('label', { class: 'rp-night__f' }, el('span', {}, 'High point'),
        n.isSummitDay ? el('span', { class: 'rp-night__fixed' }, wpName(n.high))
          : el('select', { 'data-night-high': n.index, onChange: (e) => { n.high = e.target.value; changed(); } }, wpOptions(n.high, { extra: [['same', 'No higher than the sleeping place']] }))),
      el('label', { class: 'rp-night__f' }, el('span', {}, n.isSummitDay ? 'Sleeping place after' : 'Sleeping place'),
        el('select', { 'data-night-sleep': n.index, onChange: (e) => { n.sleep = e.target.value; if (n.sleepBasis !== 'case') n.sleepBasis = null; changed(); } }, wpOptions(n.sleep))),
      el('span', { class: 'rp-night__basis' },
        n.highBasis === 'case' ? 'High point from the case. ' : n.highBasis === 'summit' ? 'High point set to the summit for the simulator. ' : 'High point not stated. ',
        n.sleepBasis === 'case' ? 'Sleeping place from the case.' : n.sleepBasis === 'departure' ? 'Sleeping place taken from the case\u2019s departure camp.' : 'Sleeping place not stated.')))));

  w.status = el('div', { class: 'rp-wi__status', role: 'status' });
  w.out = el('div', { class: 'rp-wi__out' });
  const runBtn = el('button', { type: 'button', class: 'glass-button rp-wi__run', id: 'rp-wi-run', onClick: runWhatIf }, 'Run the simulator');
  fill(w.body,
    h(3, 'Stated by the case'), statedList,
    plan.caveats.length > 0 && el('ul', { class: 'rp-list rp__small' }, plan.caveats.map((c) => el('li', {}, c))),
    h(3, `Not stated by the case \u00b7 ${plan.leftToUser.length} fields`), leftList,
    el('form', { class: 'rp-wi__form', onSubmit: (e) => { e.preventDefault(); runWhatIf(); } }, push, team, itinerary, w.status, runBtn),
    w.out);
  refreshWhatIfStatus();
  if (w.run) renderWhatIfOutput();
}

function refreshWhatIfStatus() {
  const w = m.whatIf;
  const missing = R.missingFields(w.form);
  w.status.dataset.missing = String(missing.length);
  fill(w.status,
    w.refused && el('p', { class: 'rp-wi__refused', role: 'alert' }, w.refused),
    missing.length
      ? [el('p', {}, `Still to fill before the simulator can run \u00b7 ${missing.length}`), el('ul', { class: 'rp-list' }, missing.map((x) => el('li', { 'data-missing': x.field }, x.label)))]
      : el('p', {}, 'Every field the simulator needs is filled.'));
  if (!w.run) fill(w.out);
}

function runWhatIf() {
  const w = m.whatIf;
  const missing = R.missingFields(w.form);
  w.run = null;
  if (missing.length) {
    w.refused = `Not run. ${missing.length} field${missing.length === 1 ? ' is' : 's are'} not filled; the tool does not fill them for you.`;
    refreshWhatIfStatus();
    return;
  }
  const { plan, adjustments } = R.buildPlanFromForm(w.plan, w.form, m.route);
  const problems = m.simulate.validatePlan(plan);
  if (problems.length) {
    w.refused = null;
    refreshWhatIfStatus();
    fill(w.out, el('div', { class: 'rp-wi__problems', role: 'alert' },
      el('p', {}, 'Not run. The simulator does not accept this input:'),
      el('ul', { class: 'rp-list' }, problems.slice(0, 12).map((p) => el('li', {}, `${nightWords(p.path)}: ${p.message}`))),
      problems.length > 12 && el('p', { class: 'rp__small' }, `and ${problems.length - 12} more of the same kind.`)));
    return;
  }
  let result;
  try {
    result = m.simulate.simulatePlan(plan);
  } catch (err) {
    console.warn('Replay view: the simulator stopped.', err);
    fill(w.out, el('p', { class: 'rp-wi__problems', role: 'alert' }, `Not run. The simulator stopped: ${err?.message ?? err}`));
    return;
  }
  w.refused = null;
  w.run = { result, adjustments };
  refreshWhatIfStatus();
  renderWhatIfOutput();
}

// "itinerary[30].sleepWaypointId" -> "10 May, sleeping place".
function nightWords(path) {
  const mt = /^itinerary\[(\d+)\](?:\.(\w+))?/.exec(path);
  if (!mt) return R.FIELD_WORDS[path] ?? path;
  const n = m.whatIf.form.nights[Number(mt[1])];
  return `${n ? R.fmtCaseDate(n.date, { year: false }) : path}, ${mt[2] === 'highWaypointId' ? 'high point' : 'sleeping place'}`;
}

function renderWhatIfOutput() {
  const w = m.whatIf;
  const { result, adjustments } = w.run;
  const startNote = w.form.startTime === w.plan.planInput.summitPush.startTimeLocal ? R.startCertaintyNote(w.plan) : null;
  const rows = R.summariseSimulation(result, m.route, { startNote });
  const recorded = R.recordedForTeam(m.replay, w.plan);
  const diff = R.inputDifferences(w.plan, w.form, m.route);
  fill(w.out,
    el('h3', { class: 'rp-wi__heading', id: 'rp-wi-heading' }, R.WHAT_IF_HEADING),
    el('p', { class: 'rp-wi__claim' }, w.plan.whatIfNote),
    el('div', { class: 'rp-wi__cols' },
      el('section', { class: 'rp-wi__col', 'aria-label': 'Recorded in the case' },
        h(4, 'Recorded in the case'),
        el('dl', { class: 'rp-rows' }, recorded.map((r) => [
          el('dt', {}, r.label, r.certainty && [' ', certaintyTag(r.certainty)]),
          el('dd', {}, el('span', { 'data-from-case': '' }, r.value), Number.isInteger(r.stepIndex) && [' ', jumpBtn(r.stepIndex, `Entry ${r.stepIndex + 1}`)])]))),
      el('section', { class: 'rp-wi__col', 'aria-label': 'Simulator output' },
        h(4, 'Simulator output \u00b7 ranges'),
        el('dl', { class: 'rp-rows' }, rows.map((r) => [
          el('dt', {}, r.label),
          el('dd', { class: r.isRange && 'rp-rows__range', 'data-range': r.isRange ? '' : null },
            el('span', { class: 'rp-rows__v' }, r.isRange ? `range ${r.value}` : r.value), r.note && el('span', { class: 'rp-rows__note' }, r.note))])))),
    h(4, 'Input of this run'),
    el('ul', { class: 'rp-list' },
      diff.changed.length ? diff.changed.map((c) => el('li', {}, el('strong', {}, 'Changed from the case: '), c, '.')) : el('li', {}, 'No value the case states was changed.'),
      diff.kept.map((k) => el('li', { 'data-kept': '' }, el('strong', {}, 'Taken from the case, with its doubt: '), k)),
      el('li', {}, el('strong', {}, 'Filled in by you, not from the case: '), diff.supplied.join('; '), '.'),
      adjustments.map((a) => el('li', {}, el('strong', {}, 'Adjusted by the tool: '), a))),
    el('ul', { class: 'rp-list rp__small' }, Object.values(result.statements).map((t) => el('li', {}, t))),
    limitsDetails(`Simulator assumptions behind this run (${result.flags.length})`, result.flags.map((f) => f.text)),
    limitsDetails('Simulator limits', result.limits));
}

// ---------- unmount ----------

function unmount() {
  if (!m) return;
  const inst = m;
  m = null;
  inst.alive = false;
  clearTimeout(inst.timer);
  for (const fn of inst.unsub) { try { fn(); } catch { /* closing */ } }
  try { inst.view?.dispose?.(); } catch (err) { console.warn('Replay view: the terrain view failed while closing.', err); }
  inst.root.remove();
}

export default { mount, unmount };
