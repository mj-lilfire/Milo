// Replay view: a teaching case stepped through entry by entry. Timeline with the certainty of
// each time in words and the sources of each entry, the place of the current entry on the shared
// terrain view (never a team: the case files give the place of an event, not of each team), panels for what the sources dispute, cite as factors and
// lessons, and what was not found, and a "what if" that runs the simulator on a different input.
// It restates published accounts; it does not judge them and gives no verdict.

import { el, fill, chip, limitsDetails } from '../ui.js';
import * as casesFallback from '../../core/cases.js';
import * as simulateFallback from '../../core/simulate.js';
import * as R from './replay-logic.js';

const CSS_ID = 'replay-view-css';
const NARROW = window.matchMedia('(max-width: 1180px)');
const DATA_URL = new URL('../../data/', import.meta.url).href;
const TABS = [
  ['decisions', 'Decisions'], ['disputed', 'Disputed'], ['factors', 'Factors'], ['lessons', 'Lessons'],
  ['notknown', 'What is not known'], ['weather', 'Weather'], ['whatif', 'What if'], ['limits', 'Limits'],
];

// Case files do not change while the page is open; kept across remounts (the shell remounts
// the view when a case on another peak is chosen).
let indexPromise = null;
const caseCache = new Map();
let m = null; // everything belonging to the mounted instance

function ensureCss() {
  if (document.getElementById(CSS_ID)) return;
  document.head.append(el('link', { id: CSS_ID, rel: 'stylesheet', href: new URL('./replay.css', import.meta.url).href }));
}

// Text taken from the case file is marked, so it can be told from the tool's own wording.
const fromCase = (tag, cls, text) => el(tag, { class: cls, 'data-from-case': '' }, text);
const h = (level, text, ...extra) => el(`h${level}`, { class: 'label rp__h' }, text, ...extra);
const note = (text) => el('p', { class: 'rp__note' }, text);
const honesty = (id) => m.replay.honesty.find((x) => x.id === id)?.text ?? '';

function host(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return 'source'; }
}

function certaintyTag(certainty) {
  const c = R.CERTAINTY_WORDS[certainty];
  return el('span', { class: ['rp-cert', `rp-cert--${certainty}`], title: c?.title }, `Time: ${(c?.word ?? certainty).toLowerCase()}`);
}

function sourceList(sources, summary = null) {
  return el('details', { class: 'rp-src' },
    el('summary', {}, summary ?? `Sources (${sources.length})`),
    el('ul', {}, sources.map((s) => el('li', {},
      fromCase('blockquote', 'rp-quote', `\u201c${s.quote}\u201d`),
      s.note && fromCase('p', 'rp-src__note', s.note),
      el('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer', 'data-from-case': '' }, host(s.url)),
      el('span', { class: 'rp-src__url', 'data-from-case': '' }, s.url)))));
}

const jumpBtn = (stepIndex, text = null) => el('button', {
  type: 'button', class: 'rp-link', onClick: () => goTo(stepIndex, { scroll: true }),
}, text ?? `Entry ${stepIndex + 1}, ${R.stepWhenText(m.replay.steps[stepIndex])}`);

// ---------- mount ----------

function mount(container, ctx) {
  ensureCss();
  const root = el('section', { class: 'rp', 'aria-label': 'Case replay' });
  container.append(root);
  const inst = {
    root, ctx, store: ctx.store, alive: true, view: null, timer: 0, playing: false, speed: 1,
    cases: ctx.core?.cases ?? casesFallback, simulate: ctx.core?.simulate ?? simulateFallback,
    replay: null, caseData: null, stepIndex: 0, tab: 'disputed', whatIf: null, unsub: [],
  };
  m = inst;
  root.append(el('p', { class: 'rp__loading', role: 'status' }, 'Loading the case list\u2026'));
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
  inst.replay = inst.cases.buildReplay(loaded.caseData, st.route, st.peak);
  inst.codes = R.teamCodes(inst.replay);
  const savedStep = saved?.caseId === chosen.id && Number.isInteger(saved.stepIndex) ? saved.stepIndex : 0;
  inst.stepIndex = Math.min(Math.max(savedStep, 0), inst.replay.steps.length - 1);
  if (saved?.caseId === chosen.id && TABS.some(([id]) => id === saved.tab)) inst.tab = saved.tab;
  renderShell(inst, chosen);
}

function remember() {
  m.store.set({ replay: { caseId: m.replay.caseId, stepIndex: m.stepIndex, tab: m.tab } });
}

function chooseCase(id) {
  const entry = m.index.cases.find((c) => c.id === id);
  if (!entry) return;
  stopPlay();
  m.store.set({ replay: { caseId: id, stepIndex: 0, tab: m.tab } });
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
  return el('div', { class: 'field rp__pick' },
    el('label', { for: 'rp-case' }, 'Case \u00b7 choosing one switches peak and route'), select);
}

function renderShell(inst, chosen) {
  const { root } = inst;
  if (!chosen) {
    fill(root,
      el('header', { class: 'rp__head' }, el('div', { class: 'rp__head-main' }, casePicker(inst, null),
        el('p', { class: 'rp__standing' }, `No case is recorded on ${inst.store.get().route?.name ?? 'this route'}. Choose a case from the list; the app then switches to that case\u2019s peak and route.`),
        note('Each replay is a reconstruction from published accounts, with its sources shown entry by entry.'))));
    return;
  }
  const rp = inst.replay;
  const head = el('header', { class: 'rp__head' },
    el('div', { class: 'rp__head-main' },
      casePicker(inst, chosen),
      el('div', { class: 'rp__chips' },
        chip(`Outcome class in the case file: ${R.OUTCOME_WORDS[rp.outcome] ?? rp.outcome}`),
        chip(`${R.fmtCaseDate(rp.dateRange.from)} to ${R.fmtCaseDate(rp.dateRange.to)}`),
        chip(`${rp.steps.length} entries \u00b7 ${rp.teams.length} teams`))),
    el('div', { class: 'rp__head-text' },
      fromCase('h1', 'rp__title', rp.title),
      fromCase('p', 'rp__summary', rp.summary)),
    el('p', { class: 'rp__standing', id: 'rp-standing' }, el('strong', {}, 'Reconstruction. '), honesty('reconstruction'), ' ', honesty('roles')));

  // ----- timeline -----
  const days = R.groupByDay(rp);
  inst.entryEls = new Map();
  const list = el('ol', { class: 'rp-days' }, days.map((day) => el('li', { class: 'rp-day' },
    el('h3', { class: 'rp-day__date' }, day.label),
    el('ol', { class: 'rp-day__entries' }, day.steps.map((s) => entryItem(inst, s))))));
  inst.timelineBox = el('div', { class: 'rp__timeline-scroll', tabindex: '0', role: 'group', 'aria-label': 'Timeline entries' }, list);
  // The timeline holds hundreds of controls; this link is the way past them by keyboard.
  const skip = el('a', { class: 'rp-skip', href: '#rp-tabs', onClick: (e) => { e.preventDefault(); inst.tabBtns.get(inst.tab)?.focus(); } }, 'Skip the timeline, to the case panels');
  const timeline = el('section', { class: 'rp__timeline', 'aria-label': 'Timeline' },
    el('div', { class: 'rp__block' }, h(2, 'Timeline'), note(`${honesty('times')} ${rp.timeBasis}`), skip),
    inst.timelineBox);

  // ----- stage: controls, map, positions -----
  inst.posOut = el('output', { class: 'rp-ctl__pos', 'aria-live': 'off' });
  inst.playBtn = el('button', { type: 'button', class: 'btn rp-ctl__play', onClick: togglePlay }, 'Play');
  inst.prevBtn = el('button', { type: 'button', class: 'btn', 'aria-label': 'Previous entry', onClick: () => { stopPlay(); step(-1); } }, '\u2190 Previous');
  inst.nextBtn = el('button', { type: 'button', class: 'btn', 'aria-label': 'Next entry', onClick: () => { stopPlay(); step(1); } }, 'Next \u2192');
  inst.slider = el('input', {
    type: 'range', class: 'rp-ctl__slider', min: 1, max: rp.steps.length, step: 1, 'aria-label': 'Entry number',
    onInput: (e) => { stopPlay(); goTo(Number(e.target.value) - 1, { scroll: true }); },
  });
  const speed = el('select', { id: 'rp-speed', onChange: (e) => { inst.speed = Number(e.target.value); if (inst.playing) { stopPlay(); togglePlay(); } } },
    R.SPEEDS.map((s) => el('option', { value: s, selected: s === inst.speed }, `${s}\u00d7 \u00b7 an entry every ${(R.playbackIntervalMs(s) / 1000).toFixed(1)} s`)));
  const controls = el('div', { class: 'rp-ctl', role: 'group', 'aria-label': 'Playback' },
    el('div', { class: 'rp-ctl__row' }, inst.prevBtn, inst.playBtn, inst.nextBtn,
      el('label', { class: 'rp-ctl__speed', for: 'rp-speed' }, 'Speed'), speed, inst.posOut),
    inst.slider,
    note('Entry by entry, in the order of the account. Not a clock: many entries have no time of day.'));
  inst.nowBox = el('div', { class: 'rp-now', 'aria-live': 'polite' });
  inst.mapHost = el('div', { class: 'rp__map' });
  inst.placeBox = el('p', { class: 'rp-place', 'data-place': '' });
  inst.namedList = el('ul', { class: 'rp-pos' });
  inst.notNamedList = el('ul', { class: 'rp-pos rp-pos--none' });
  inst.namedHead = h(3, 'Teams named in this entry');
  inst.notNamedHead = el('summary', { class: 'label rp__h' }, R.NOT_STATED_HEADING);
  const positions = el('div', { class: 'rp__positions' },
    el('div', { class: 'rp__poscol rp__poscol--place' }, h(3, 'Place of this entry \u00b7 the marker on the map'), inst.placeBox,
      el('p', { class: 'rp__note', id: 'rp-place-note' }, R.PLACE_NOTE)),
    el('div', { class: 'rp__poscol rp-named' }, inst.namedHead, inst.namedList),
    el('details', { class: 'rp__poscol rp-notstated', open: true }, inst.notNamedHead, inst.notNamedList),
    el('p', { class: 'rp__note rp__positions-note' }, honesty('positions')));
  inst.stage = el('section', { class: 'rp__stage', 'aria-label': 'Playback and map' }, controls, inst.nowBox, inst.mapHost, positions);
  const stage = inst.stage;

  // ----- panels -----
  const counts = { decisions: rp.decisionPoints.length, disputed: rp.disputed.length, factors: rp.factorsCitedBySources.length, lessons: rp.lessonsCitedBySources.length, notknown: rp.notKnown.items.length };
  inst.tabBtns = new Map();
  const tabBar = el('div', { class: 'rp-tabs', id: 'rp-tabs', role: 'tablist', 'aria-label': 'Case panels', onKeydown: onTabKey }, TABS.map(([id, text]) => {
    const b = el('button', { type: 'button', role: 'tab', id: `rp-tab-${id}`, class: 'rp-tab', 'aria-controls': 'rp-panel', onClick: () => showTab(id) },
      text, id in counts && el('span', { class: 'rp-tab__n' }, ` ${counts[id]}`));
    inst.tabBtns.set(id, b);
    return b;
  }));
  inst.panel = el('div', { class: 'rp__panel', id: 'rp-panel', role: 'tabpanel', tabindex: '0' });
  const panels = el('aside', { class: 'rp__panels', 'aria-label': 'What the sources say' }, tabBar, inst.panel);

  // Playback and map come first in the document, so the controls are reached before the timeline.
  inst.body = el('div', { class: 'rp__body' }, stage, timeline, panels);
  fill(root, head, inst.body);

  try {
    const st = inst.store.get();
    inst.view = inst.ctx.createTerrainView(inst.mapHost, { terrain: st.terrain, route: inst.route, peak: inst.peak });
    inst.view.setLayers?.({ route: true, camps: true, tracks: true, hazards: false, wind: false }); // "tracks" is the marker layer
  } catch (err) {
    console.warn('Replay view: the terrain view could not start.', err);
    inst.mapHost.append(el('p', { class: 'rp__note', role: 'status' }, `The terrain view could not start (${err?.message ?? err}). Positions are listed below the map area.`));
  }
  showTab(inst.tab, { keep: true });
  goTo(inst.stepIndex, { scroll: true, keep: true });
}

function entryItem(inst, s) {
  const rp = inst.replay;
  const teams = s.teams.length
    ? s.teams.map((t) => `${inst.codes.get(t.id)} ${t.label}`).join('; ')
    : 'No single team: an entry about the mountain or the season';
  const decisions = s.decisionPointIndexes.map((i) => rp.decisionPoints[i]);
  const disputed = s.disputedIndexes.map((i) => rp.disputed[i]);
  const item = el('li', { class: ['rp-entry', decisions.length && 'rp-entry--decision'], 'data-step': s.index, 'data-certainty': s.timeCertainty },
    el('button', { type: 'button', class: 'rp-entry__head', 'aria-label': `Go to entry ${s.index + 1}`, onClick: () => { stopPlay(); goTo(s.index, { reveal: true }); } },
      el('span', { class: 'rp-entry__n' }, `${s.index + 1}`),
      el('span', { class: ['rp-entry__time', s.timePrecision !== 'minute' && 'rp-entry__time--none'] }, R.stepTimeText(s)),
      certaintyTag(s.timeCertainty),
      el('span', { class: 'rp-entry__kind' }, R.KIND_WORDS[s.kind] ?? s.kind),
      decisions.length > 0 && el('span', { class: 'rp-entry__flag' }, 'Decision point')),
    fromCase('p', 'rp-entry__event', s.event),
    el('p', { class: 'rp-entry__meta' }, el('span', { class: 'rp__k' }, 'Teams: '), el('span', { 'data-from-case': '' }, teams)),
    el('p', { class: 'rp-entry__meta' }, el('span', { class: 'rp__k' }, 'Place: '), el('span', { 'data-from-case': '' }, R.placeText(s)),
      s.position ? ` \u00b7 drawn at ${s.positionBasis}${R.placeDoubts(s).length ? ', as one reading of the place' : ''}` : ` \u00b7 not drawn: ${s.noPositionReason}`),
    decisions.map((d) => el('div', { class: 'rp-dp' },
      el('div', { class: 'label' }, 'Decision point, as the sources record it'),
      el('p', {}, el('span', { class: 'rp__k' }, 'Decided: '), el('span', { 'data-from-case': '' }, d.decision)),
      el('p', {}, el('span', { class: 'rp__k' }, 'Information available at the time: '), el('span', { 'data-from-case': '' }, d.informationAvailable)),
      el('p', {}, el('span', { class: 'rp__k' }, 'Alternatives in the sources: '), d.alternativesInSources ? el('span', { 'data-from-case': '' }, d.alternativesInSources) : d.alternativesNote),
      sourceList(d.sources, `Sources for this decision point (${d.sources.length})`))),
    disputed.map((d) => el('p', { class: 'rp-entry__disp' },
      el('span', { class: 'rp-cert rp-cert--disputed' }, 'Disputed point'), ' ',
      el('button', { type: 'button', class: 'rp-link', onClick: () => { showTab('disputed'); focusDisputed(d.index); } }, el('span', { 'data-from-case': '' }, d.point)),
      ' Linked automatically by wording; the link may be wrong.')),
    sourceList(s.sources));
  inst.entryEls.set(s.index, item);
  return item;
}

// ---------- stepping ----------

function goTo(index, { scroll = false, keep = false, reveal = false } = {}) {
  if (!m?.replay) return;
  const rp = m.replay;
  const i = Math.min(Math.max(index, 0), rp.steps.length - 1);
  const prev = m.entryEls.get(m.stepIndex);
  prev?.classList.remove('is-current');
  prev?.removeAttribute('aria-current');
  m.stepIndex = i;
  const s = rp.steps[i];
  const item = m.entryEls.get(i);
  item.classList.add('is-current');
  item.setAttribute('aria-current', 'step');
  if (scroll || m.playing) scrollEntryIntoView(item);
  m.slider.value = String(i + 1);
  m.posOut.textContent = `Entry ${i + 1} of ${rp.steps.length}`;
  m.prevBtn.disabled = i === 0;
  m.nextBtn.disabled = i === rp.steps.length - 1;
  fill(m.nowBox,
    el('p', { class: 'rp-now__when' }, `${R.fmtCaseDate(s.localDate, { weekday: true })} \u00b7 ${R.stepTimeText(s)} `, certaintyTag(s.timeCertainty)),
    fromCase('p', 'rp-now__event', s.event));
  renderPositions();
  // In the one-column layout the map sits above the timeline: bring it back beside the chosen entry.
  if (reveal && NARROW.matches) m.stage.scrollIntoView({ block: 'start' });
  if (!keep) remember();
}

// Scrolls the timeline box only; the page itself is left where it is.
function scrollEntryIntoView(item) {
  const box = m.timelineBox;
  if (box.scrollHeight <= box.clientHeight) return;
  const top = item.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
  box.scrollTop = Math.max(0, top - 48);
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

function renderPositions() {
  const pos = R.positionsAtStep(m.replay, m.stepIndex);
  const markers = R.markersFor(pos);
  m.view?.setMarkers(markers);
  m.mapHost.dataset.markers = R.markerSignature(markers);
  const p = pos.place;
  m.placeBox.dataset.place = p ? (p.oneReading ? 'one-reading' : 'given') : 'none';
  fill(m.placeBox, p
    ? [el('span', { class: ['rp-code', 'rp-code--event', p.oneReading && 'rp-code--reading'] }, `${p.stepIndex + 1}`), ' ',
      p.oneReading ? el('strong', {}, 'One reading of the place: ') : 'Place of the entry: ', p.where, '. ', p.note,
      p.oneReading && [' The point drawn is one reading only: ', p.doubts.join('; '), '. The tool does not choose between versions.',
        p.disputedIndexes.length > 0 && [' ', el('button', { type: 'button', class: 'rp-link', onClick: () => { showTab('disputed'); focusDisputed(p.disputedIndexes[0]); } }, 'See Disputed'), '.']]]
    : ['No marker: ', pos.noPlaceReason, '.']);
  m.namedHead.textContent = `Teams named in this entry \u00b7 ${pos.named.length} of ${m.replay.teams.length}`;
  m.notNamedHead.textContent = `${R.NOT_STATED_HEADING} \u00b7 ${pos.notNamed.length}`;
  fill(m.namedList, pos.named.length ? pos.named.map((t) => el('li', {},
    el('span', { class: 'rp-code rp-code--none' }, t.code), el('span', { class: 'rp-pos__team', 'data-from-case': '' }, t.label),
    el('span', { class: 'rp-pos__where' }, t.text)))
    : el('li', { class: 'rp-pos__empty' }, 'This entry names no team.'));
  fill(m.notNamedList, pos.notNamed.length ? pos.notNamed.map((t) => el('li', {},
    el('span', { class: 'rp-code rp-code--none' }, t.code), el('span', { class: 'rp-pos__team', 'data-from-case': '' }, t.label),
    el('span', { class: 'rp-pos__where' }, t.text,
      t.lastNamed && [' Last named in ', jumpBtn(t.lastNamed.stepIndex, `entry ${t.lastNamed.stepIndex + 1}, ${t.lastNamed.when}`),
        t.lastNamed.place ? [', an entry whose place is ', t.lastNamed.place] : ', an entry with no place that can be drawn', '.'])))
    : el('li', { class: 'rp-pos__empty' }, 'Every team is named in this entry.'));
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
  m.body.dataset.tab = id; // the what-if needs a wider panel for its two columns
  fill(m.panel, PANELS[id]());
  m.panel.scrollTop = 0;
  if (!keep) remember();
}

function focusDisputed(index) {
  const node = m.panel.querySelector(`[data-disputed="${index}"]`);
  if (!node) return;
  m.panel.scrollTop = Math.max(0, node.offsetTop - 12);
  node.classList.add('is-target');
  node.focus({ preventScroll: true });
}

function citedList(items, key) {
  return el('ol', { class: 'rp-cited' }, items.map((it) => el('li', {}, fromCase('p', 'rp-cited__text', it[key]), sourceList(it.sources))));
}

const PANELS = {
  decisions() {
    const rp = m.replay;
    return [
      h(2, 'Decision points'),
      note('Each is shown in the timeline at its entry, with what was decided and the information available at the time as the sources record it. Nothing here says what else could have been decided unless a source does.'),
      rp.decisionPoints.length ? el('ol', { class: 'rp-cited' }, rp.decisionPoints.map((d) => el('li', {},
        fromCase('p', 'rp-cited__text', d.decision), el('p', { class: 'rp__small' }, jumpBtn(d.stepIndex)))))
        : note('The case file lists no decision points.'),
    ];
  },
  disputed() {
    const rp = m.replay;
    return [
      h(2, 'Disputed'),
      note(honesty('disputed')),
      rp.disputed.length ? el('ol', { class: 'rp-disputed' }, rp.disputed.map((d) => el('li', { 'data-disputed': d.index, tabindex: '-1' },
        fromCase('h3', 'rp-disputed__point', d.point),
        el('ol', { class: 'rp-versions' }, d.versions.map((v, i) => el('li', {},
          el('div', { class: 'label' }, `Version ${i + 1} of ${d.versions.length}`),
          fromCase('p', 'rp-cited__text', v.account), sourceList(v.sources)))),
        el('p', { class: 'rp__small' }, d.linkNote, d.links.map((l) => [' ', jumpBtn(l.stepIndex)])))))
        : note('The case file lists no disputed points.'),
      rp.stepsWithDisputedTime.length > 0 && el('div', { class: 'rp__block' },
        h(3, `Entries the case marks disputed \u00b7 ${rp.stepsWithDisputedTime.length}`),
        el('ul', { class: 'rp-jumps' }, rp.stepsWithDisputedTime.map((i) => el('li', {}, jumpBtn(i))))),
    ];
  },
  factors() {
    return [
      h(2, 'Factors, as the sources state them'),
      note(`These are what the cited sources say contributed. ${honesty('lessons')}`),
      citedList(m.replay.factorsCitedBySources, 'factor'),
    ];
  },
  lessons() {
    return [
      h(2, 'Lessons, as the sources state them'),
      note(`These are what the cited sources say was learned. ${honesty('lessons')}`),
      citedList(m.replay.lessonsCitedBySources, 'lesson'),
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
        el('li', {}, `${nk.stepsWithoutPosition} of ${rp.steps.length} entries have no position that can be drawn.`),
        el('li', {}, `${nk.stepsWithoutTimeOfDay} of ${rp.steps.length} entries have a date but no time of day.`),
        el('li', {}, sizes.length ? ['Team size is not stated in the sources read for: ', el('span', { 'data-from-case': '' }, sizes.join('; ')), '.'] : 'Every team has a stated size.')),
    ];
  },
  weather() {
    const rp = m.replay;
    return [
      h(2, 'Weather, as the sources describe it'),
      note('A prose summary from the cited sources. The case holds no numeric weather series.'),
      fromCase('p', 'rp-cited__text', rp.weather.summary), sourceList(rp.weather.sources),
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
      el('ul', { class: 'rp-list rp-teams' }, rp.teams.map((t) => el('li', {},
        el('span', { class: 'rp-code' }, m.codes.get(t.id)), ' ', el('span', { 'data-from-case': '' }, t.label),
        ` \u00b7 ${t.size === null ? t.sizeNote : `${t.size} ${t.size === 1 ? 'person' : 'people'} in the sources`}`,
        t.style && [' \u00b7 ', el('span', { 'data-from-case': '' }, t.style)]))),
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
        el('button', { type: 'button', class: 'rp-link', onClick: () => goTo(chosen.plan.context.highPointStepIndex, { scroll: true, reveal: true }) }, `See entry ${chosen.plan.context.highPointStepIndex + 1}`), '.')),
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
    const btn = el('button', { type: 'button', class: 'btn', id, 'aria-pressed': String(on()), onClick: () => { set(); changed(); syncChoices(); } }, text);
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
      bulkSleep, el('button', { type: 'button', class: 'btn', id: 'rp-wi-bulk-sleep-go', onClick: () => fillAll('sleep', bulkSleep.value) }, 'Fill empty nights'),
      bulkHigh, el('button', { type: 'button', class: 'btn', id: 'rp-wi-bulk-high-go', onClick: () => fillAll('high', bulkHigh.value) }, 'Fill empty high points')),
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
  const runBtn = el('button', { type: 'button', class: 'btn btn--primary', id: 'rp-wi-run', onClick: runWhatIf }, 'Run the simulator');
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
