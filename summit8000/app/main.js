// App shell: loads the dataset, owns the store, the top bar and the hash router, and, when the
// page runs inside a 3D host, the bridge to it (unreal/BRIDGE.md, section 8).
// Views are imported lazily and isolated: one that fails shows an error panel in its own
// tab and leaves the others working.

import { store, DEFAULT_LAYERS, routePatch } from './store.js';
import { buildSampleScenario, localTimeFor } from './scenario.js';
import { readOwn, withOwn } from './own-team.js';
import { createAlertBar } from './alertbar.js';
import { el, clear, fill, errorPanel, fmtClock, fmtDate, fmtDayNear, fmtNum, FAR_DATE_DAYS } from './ui.js';
import { readEmbedMode, createAutoTransport, createBridge, observeViewportRect, hostsReadHazardClass, hostsShowHazardNotes, hostsFly } from './bridge.js';
import {
  PANEL_PARTS, sourceIdFor, isSceneDriver, toShared, createApplyShared, createScenePublisher,
  createEmbeddedView, openingCameraShared, sunForClock, cameraReadout, markerNear, syncCloudLook, hazardInfo, createHazardRefusals, markersScene,
} from './embed.js';
import { initReader, initLayout, bindPopover, icon } from './glass.js';
import { createHostCover } from './hostCover.js';
import { observeGlassRects } from './glassRects.js';
import { createTerrainLoader } from './terrainLoader.js';
import { teamView, sampleParts, longStillWords, offRouteQuestion, hoursMinutes } from './views/live-logic.js';
import { sampleOnScreen } from './views/wind-words.js';
import { createWeatherPlay } from './weather-play.js';
import { viewIdOf, readShare, sharePatch } from './share.js';
import { routeHazardCells } from './views/hazards-logic.js';
import * as routes from '../core/routes.js';
import * as terrain from '../core/terrain.js';
import * as hazard from '../core/hazard.js';
import { hazardLines } from '../core/coverage.js';
import * as weather from '../core/weather.js';
import * as physiology from '../core/physiology.js';
import * as plan from '../core/plan.js';
import * as tracking from '../core/tracking.js';
import * as simulate from '../core/simulate.js';
import * as cases from '../core/cases.js';

const core = { routes, terrain, hazard, weather, physiology, plan, tracking, simulate, cases };

const VIEWS = [
  // immersive: the terrain fills the window and the view's panels float over it.
  { id: 'live', title: 'Live', file: './views/live.js', immersive: true },
  { id: 'hazards', title: 'Hazards', file: './views/hazards.js', immersive: true },
  { id: 'weather', title: 'Weather', file: './views/weather.js', immersive: true },
  { id: 'view3d', title: '3D view', file: './views/view3d.js', immersive: true },
  // Whole-page views: no tab in a docked panel, which shows one cut of the Live screen.
  { id: 'plan', title: 'Plan', file: './views/plan.js', page: true, immersive: true },
  { id: 'history', title: 'History', file: './views/history.js', page: true, immersive: true },
  { id: 'replay', title: 'Replay', file: './views/replay.js', page: true, immersive: true },
  // No pill in the bar: reached from Sources, from the small link beside the clock and, on a phone, from More.
  { id: 'references', title: 'References', file: './views/references.js', page: true, immersive: true, small: true },
  // The opening view: the globe. It is reached from the brand, the peak list and "More", not by a
  // tab of its own, needs no route, and is not part of a 3D host's docked panels.
  { id: 'peaks', title: 'Peaks', file: './views/peaks.js', immersive: true, start: true },
];
const LIVE = VIEWS[0];

// How the page is embedded (query string): standalone, one docked panel, or the overlay.
const embed = readEmbedMode(window.location.search);
for (const w of embed.warnings) console.warn(`Embedding: ${w}.`);
document.documentElement.dataset.embed = embed.mode;
if (embed.panel) document.documentElement.dataset.panel = embed.panel;
// A docked panel is one cut of the Live screen; the top panel is the top bar alone.
const panelPart = embed.mode === 'panel' ? PANEL_PARTS[embed.panel].part : null;

const GLOBE = embed.mode === 'panel' ? null : VIEWS.find((v) => v.start);
// ?route=<id> or ?peak=<id> asks for a mountain, and start=live for the one the host has open: no globe then.
// globe=flat draws the flat map in the globe's place.
const wanted = new URLSearchParams(window.location.search);
const wantsRoute = wanted.get('route') ?? '', wantsPeak = wanted.get('peak') ?? '';
const START = !GLOBE || wanted.get('start') === 'live' || wantsRoute || wantsPeak ? LIVE : GLOBE;

initLayout(embed.mode);
const reader = initReader(embed.mode);

const $ = (id) => document.getElementById(id);
const viewEl = $('view');
const dataUrl = new URL('../data/', import.meta.url).href;
const terrainUrl = new URL('../terrain/', import.meta.url).href;

let dataset = null; // { peaks, routes: {id: route}, errors }
let terrainIndex = null; // terrain/index.json: { peaks: { id: { file, cols, rows, halfWidthKm, fallback? } } }
let active = null; // { def, module }
let navToken = 0;
let selectToken = 0;

let bridge = null;
let cover = null; // overlay only: keeps the host's picture covered while the globe is up (hostCover.js)
let publisher = null;
let driver = false; // this page sends scene data and derives camera and sun
let holeEl = null; // the viewport hole of the mounted view, in an embedded page
let stopHole = null;
const pickListeners = new Set();
let pickCount = 0;

// ---------- terrain ----------

// The list of peaks that have a terrain file. A peak that is not listed is not requested at
// all (a 404 would be logged as an error); without the list no peak has terrain.
async function loadTerrainIndex() {
  try {
    const res = await fetch(`${terrainUrl}index.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (!json || typeof json.peaks !== 'object' || json.peaks === null) throw new Error('index.json has no "peaks" object');
    return json;
  } catch (err) {
    console.warn('The terrain index could not be loaded; continuing without terrain.', err);
    return { peaks: {} };
  }
}

// Path rule, size check and the fallback to the 30 m file are in terrainLoader.js.
const terrainLoader = createTerrainLoader({
  fetch: (url) => fetch(url), baseUrl: terrainUrl, createTerrain: terrain.createTerrain,
  index: () => terrainIndex,
  peakById: (id) => dataset?.peaks.find((p) => p.id === id) ?? null,
  warn: (message, err) => console.warn(message, err),
});
const loadTerrain = (peakId) => terrainLoader.load(peakId);

// An embedded page draws no terrain, so it loads none, with one exception: the Hazards view's
// figures are computed from the elevation model. (The scene publisher asks separately, and
// only while the Hazards layer is on.)
// The opening globe needs none either: a peak's terrain is loaded when one is opened.
const viewNeedsTerrain = (def) => (embed.embedded ? def?.id === 'hazards' : !def?.start);

// ---------- views ----------

function viewFromHash() {
  if (panelPart) return panelPart === 'topbar' ? null : LIVE;
  const id = viewIdOf(location.hash, VIEWS.map((v) => v.id)); // also of a link to a view (share.js)
  return VIEWS.find((v) => v.id === id && !(v.start && !GLOBE)) ?? null;
}

function unmountActive() {
  if (active) {
    const { def, module } = active;
    active = null;
    try { module.unmount?.(); } catch (err) { console.warn(`The ${def.title} view failed while closing.`, err); }
  }
  clear(viewEl); // also removes an error panel left by a view that failed
}

function showViewError(def, err) {
  console.warn(`The ${def.title} view failed.`, err);
  fill(viewEl, errorPanel(
    `The ${def.title} view could not be shown`,
    `${err?.message ?? err}. The other views are not affected.`));
}

// The terrain view a view is given: the three.js one, loaded on first use, or in an embedded
// page the stand-in that leaves a hole for the host's picture. No three.js is loaded there.
let terrainViewFactory = null;
let viewCells = null; // what the open view last said about its own hazard cells: the bridge starts after the first view
async function ensureTerrainViewFactory() {
  if (terrainViewFactory) return;
  if (embed.embedded) {
    terrainViewFactory = (container, opts) => createEmbeddedView(container, opts, {
      store, embed, onHole: setHole,
      onHazardCells: (...args) => { viewCells = args; publisher?.setViewCells(args[0], store.get().terrain, args[1]); },
      onPickSource: (fn) => { pickListeners.add(fn); return () => pickListeners.delete(fn); },
    });
  } else {
    terrainViewFactory = (await import('./terrainView.js')).createTerrainView;
  }
}
const ctx = {
  store, core, embed, createTerrainView: (container, opts) => terrainViewFactory(container, opts),
  loadTerrain: (peakId) => ready.then(() => loadTerrain(peakId)),
  openRoute: (routeId) => openRoute(routeId),
  // A flyover the 3D host flies by itself (flight.js). hosts(peakId): [{ source, level }], level 'ready' when it has said that
  // it has that peak open, 'no' until then, 'unsaid' when it never says. on(fn): fn({ at, source }), fn({ joined: source, again }),
  // fn({ level: source }) or fn({ present: [source] }). holds(on): while it is on no camera goes out: one would stop the flight.
  hostFlight: {
    send: (p) => bridge?.send('flight', p) ?? false,
    hosts: (peakId) => hostPeers().map((p) => ({ source: p.source, level: !p.capabilities.includes('level') ? 'unsaid' : hostLevels.get(p.source) === peakId ? 'ready' : 'no' })),
    on: (fn) => { flightListeners.add(fn); return () => flightListeners.delete(fn); },
    holds: (on) => { flightOn = on; },
  },
  weatherPlay: () => weatherPlay, // null without a 3D host
  allRoutes: () => dataset?.routes ?? {}, // plan files: saving all routes, and loading a plan of another one
  covers: () => cover !== null, flatGlobe: wanted.get('globe') === 'flat',
};

const flightListeners = new Set();
const hostLevels = new Map(); // source -> the peak it has said is open in it, since its last hello
let flightOn = false;
let weatherPlay = null;
const hostPeers = () => (bridge?.peers() ?? []).filter((p) => p.role === 'viewer');
let chosenRoute = null;
let alertBar = null;
/** From the bar at the top: the person in Live, on their own route. */
function openPerson({ routeId, member, kind }) {
  closeMenus();
  store.set({ showPerson: { routeId, member, kind } }); // Live takes it when it is there
  if (embed.mode === 'panel') return;
  const st = store.get(), live = viewEl.dataset.view === LIVE.id;
  if (viewEl.dataset.view === GLOBE?.id) { openRoute(routeId).catch(reportFatal); return; }
  if (!live) location.hash = `#/${LIVE.id}`;
  if (st.route?.id !== routeId) { dropLink(); selectRoute(routeId).catch(reportFatal); }
}
function startAlertBar() {
  const placementOf = (st) => (!st.terrain && st.scenePlacement?.routeId === st.route.id ? st.scenePlacement : null) ?? routes.routePlacement(st.route, st.peak, st.terrain ?? null);
  // A time with little room: the day only where it is not the clock's own.
  const shortTime = (t, routeId) => { const r = dataset.routes[routeId], off = localTimeFor(r, dataset.peaks.find((p) => p.id === r.peakId)).utcOffsetMinutes, now = store.get().now ?? t, day = fmtDayNear(t, now, off); return `${day === fmtDayNear(now, now, off) ? '' : `${day} `}${fmtClock(t, off)}`; };
  alertBar = createAlertBar({
    store, embed, storage: ownStorage, routes: () => dataset?.routes ?? null, view: () => (panelPart ? LIVE.id : viewEl.dataset.view),
    teamOf: (st) => teamView({ scenario: st.scenario, route: st.route, peak: st.peak, now: st.now, placement: placementOf(st) }),
    // Inside a 3D host the host draws the people, from the markers it is sent.
    sentIds: (st, team) => (embed.embedded ? new Set(markersScene(team, { now: st.now }).markers.map((q) => q.id)) : null),
    onTerrain: (st) => { const pl = placementOf(st); return (x, y) => (pl?.groundAt ? pl.groundAt(x, y) !== null : Math.hypot(x, y) > 60 ? false : null); },
    // What asks for somebody holds the weather (EMBED.md, 8b): only a click lets it go on.
    fresh: (list) => { const n = list.find((q) => ['sos', 'drop', 'still', 'mention'].includes(q.kind)); if (n) weatherPlay?.pause(`alert (${n.people?.[0]?.label ?? n.lead})`); },
    when: (t, routeId) => { const r = dataset.routes[routeId], tz = localTimeFor(r, dataset.peaks.find((p) => p.id === r.peakId)); return `${fmtDayNear(t, store.get().now ?? t, tz.utcOffsetMinutes)} ${fmtClock(t, tz.utcOffsetMinutes)} ${tz.label}`; },
    at: shortTime,
    aside: (st, team) => {
      const nowMs = Date.parse(st.now), clock = (t) => shortTime(t, st.route.id);
      return {
        still: team.filter((v) => v.longStill).map((v) => ({ id: v.id, label: v.label, key: v.longStill.since, camp: v.longStill.camp, minutes: v.longStill.minutes, text: longStillWords(v.longStill, clock, nowMs), brief: `${v.longStill.sure ? 'not moving' : 'little or no movement'} since ${v.longStill.atLeast ? 'at least ' : ''}${clock(v.longStill.since)} (${hoursMinutes(v.longStill.minutes)})` })),
        off: team.filter((v) => !v.sample && offRouteQuestion(v, st.peak)).map((v) => ({ id: v.id, label: v.label, text: offRouteQuestion(v, st.peak, st.peaks), brief: offRouteQuestion(v, st.peak) })),
      };
    },
    // Of docked panels only the one that sends the people knows their tracks, and one voice is enough.
    speaks: () => embed.mode !== 'panel' || driver, watches: () => embed.mode !== 'panel' || driver,
    open: openPerson,
  });
}
/** Opens a route in the Live view. The view on screen stays until the terrain is there. */
async function openRoute(routeId) {
  const token = navToken;
  await ready;
  if (!dataset?.routes[routeId]) throw new RangeError(`unknown route "${routeId}"`);
  if (cover) {
    // Inside a 3D host: the cover stays up until the host stands on this mountain.
    if (token !== navToken) return null;
    chosenRoute = routeId;
    cover.choose(dataset.routes[routeId].peakId);
    history.pushState(null, '', `#/${LIVE.id}`);
    await selectRoute(routeId);
    return cover.asked();
  }
  await loadTerrain(dataset.routes[routeId].peakId);
  if (token !== navToken) return; // the user has gone elsewhere meanwhile
  history.pushState(null, '', `#/${LIVE.id}`);
  try { await selectRoute(routeId); } catch (err) { reportFatal(err); }
}

// Views of what happened to real people: the sample team is taken off a 3D host's picture meanwhile.
const PAST_VIEWS = new Set(['replay', 'history']);
// So are today's hazard areas, which beside an old accident read as an account of it. The layer itself
// is switched off, so the host says nothing about it either, and it comes back on leaving. The same
// while the globe is open over the host's picture.
let hazardsHeld = false;
function holdHazards(past) {
  const { layers } = store.get();
  if (past && layers?.hazards) { hazardsHeld = true; store.set({ layers: { ...layers, hazards: false } }); }
  if (!past && hazardsHeld) { hazardsHeld = false; store.set({ layers: { ...layers, hazards: true } }); }
}
async function showView(def, { focus = false } = {}) {
  const token = ++navToken;
  if (embed.embedded) holdHazards(PAST_VIEWS.has(def.id) || def === GLOBE);
  unmountActive();
  viewEl.dataset.view = def.id;
  publisher?.hideTeam(PAST_VIEWS.has(def.id));
  if (cover) {
    const open = def === GLOBE, leaving = !open && cover.onGlobe();
    if (open) cover.globe(); else cover.leave(store.get().peak?.id);
    store.set({ globeOpen: open }); // the shared state first: a host takes a route only for the peak it knows
    if (leaving) cover.asked();
    publisher.cover(open);
  }
  document.documentElement.dataset.view = def.id;
  alertBar?.update();
  document.documentElement.dataset.immersive = String(def.immersive === true && !panelPart);
  closeMenus();
  updateStatus();
  for (const a of [...$('tabs').querySelectorAll('a'), $('refs-link')]) {
    if (a.dataset.view === def.id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  $('more-btn')?.classList.toggle('is-current', PHONE_MORE.includes(def.id));
  document.title = `${def.title} \u00b7 Summit 8000`;
  let module = null;
  try {
    if (!def.start) await ensureTerrainViewFactory();
    const st = store.get();
    if (viewNeedsTerrain(def) && !st.terrain && st.peak) {
      // Coming from the globe, or from a view of an embedded page that needs no terrain.
      if (!embed.embedded && terrainIndex?.peaks[st.peak.id]) fill(viewEl, el('p', { class: 'view__loading', role: 'status' }, `Loading the terrain of ${st.peak.name}\u2026`));
      const loaded = await loadTerrain(st.peak.id);
      if (token !== navToken) return;
      if (loaded && store.get().peak === st.peak) store.set({ terrain: loaded });
    }
    module = (await import(def.file)).default;
    if (!module || typeof module.mount !== 'function') throw new Error('the view module has no default export with mount()');
  } catch (err) {
    if (token === navToken) showViewError(def, err);
    return;
  }
  if (token !== navToken) return;
  clear(viewEl);
  active = { def, module };
  try {
    module.mount(viewEl, ctx);
  } catch (err) {
    try { module.unmount?.(); } catch { /* already failing */ }
    active = null;
    showViewError(def, err);
  }
  if (focus) viewEl.focus({ preventScroll: true });
}

// The link to a view in the address, if that is what the address is (share.js), checked against the data.
const sharedLink = () => (dataset ? readShare(location.hash, { peaks: dataset.peaks, viewIds: VIEWS.filter((v) => !v.start).map((v) => v.id) }) : null);
// Once another peak or route is chosen the address must not go on naming the old one.
function dropLink() { if (sharedLink()) history.replaceState(null, '', `#/${viewFromHash().id}`); }

function onHashChange() {
  if (panelPart) return; // a docked panel shows its own part whatever the hash says
  const def = viewFromHash();
  if (!def) { location.replace(`#/${START.id}`); return; }
  if (!store.get().route && !def.start) return; // data still loading; ready() shows the view
  const shared = sharedLink();
  if (shared) { selectRoute(shared.routeId, { extra: sharePatch(shared) }).catch(reportFatal); return; }
  showView(def, { focus: true });
}

// ---------- top bar ----------

const ALL_PEAKS = 'all-peaks';
function fillSelectors() {
  const st = store.get();
  const peakSel = $('peak-select'), routeSel = $('route-select');
  if (!peakSel.options.length) {
    if (GLOBE) peakSel.append(el('option', { value: ALL_PEAKS }, 'All peaks on the globe'));
    peakSel.append(...st.peaks.map((p) => el('option', { value: p.id }, `${p.name} \u00b7 ${Math.round(p.elevationM).toLocaleString('en-GB')} m`)));
    peakSel.disabled = false;
    routeSel.disabled = false;
  }
  if (!st.peak) return;
  peakSel.value = st.peak.id;
  fill(routeSel, ...st.peak.routes.map((id) => el('option', { value: id }, dataset.routes[id]?.name ?? id)));
  routeSel.value = st.route.id;
  // The capsule shows short names; the lists and the title give them whole.
  const short = (t) => String(t ?? '').replace(/\s*\(.*\)\s*$/, '').split(' / ')[0];
  for (const id of ['peak-text', 'where-peak']) $(id).textContent = st.peak.name;
  for (const id of ['route-text', 'where-route']) $(id).textContent = short(st.route.name);
  routeSel.title = st.route.name;
  $('where-btn').setAttribute('aria-label', `Choose peak and route. Now: ${st.peak.name}, ${st.route.name}`);
}

// ---------- menus of the shell ----------

let menus = [];
function closeMenus() { for (const m of menus) m.close(); }

// The tab bar. On a phone it holds four views and "More", which opens the others and the
// panel style; at every other width all of them are in the bar and "More" is not shown.
const PHONE_MORE = ['peaks', 'view3d', 'plan', 'history', 'references'];
function buildTabs() {
  const link = (v) => el('a', { href: `#/${v.id}`, 'data-view': v.id, class: ['topbar__tab glass-tab', v.small && 'topbar__tab--more'] }, icon(v.id), el('span', {}, v.title));
  const shown = VIEWS.filter((v) => !(v.page && embed.mode === 'panel') && !v.start);
  // The globe is in "More" on a phone; elsewhere the brand leads to it.
  const inMore = [...(GLOBE ? [GLOBE] : []), ...shown.filter((v) => PHONE_MORE.includes(v.id))];
  const more = el('div', { class: 'topbar__more', id: 'tabs-more', 'aria-label': 'More' }, inMore.map(link),
    el('button', { type: 'button', class: 'topbar__morereader', id: 'reader-btn-phone', 'aria-controls': 'reader-pop' }, icon('panels'), 'Panel style'));
  const moreBtn = el('button', { type: 'button', class: 'topbar__tab topbar__morebtn glass-tab', id: 'more-btn', 'aria-controls': 'tabs-more' }, icon('more'), el('span', {}, 'More'));
  const nodes = [];
  for (const v of shown) {
    if (!PHONE_MORE.includes(v.id)) nodes.push(link(v)); else if (!nodes.includes(more)) nodes.push(more);
  }
  $('tabwell').append(...nodes, moreBtn);
  $('reader-btn').append(icon('panels'));
  $('refs-link').append(icon('references'), el('span', { class: 'topbar__refsword' }, 'References'));
  // Where the bar has no room for that link (tablets), it is in the panel menu.
  $('reader-pop').append(el('a', { class: 'pop__refs', href: '#/references' }, icon('references'), 'References'));
  // The menus open only where their button is shown; on a wide screen the same nodes sit in the bar.
  const toggled = (node) => ({ get hidden() { return !node.classList.contains('is-open'); }, set hidden(v) { node.classList.toggle('is-open', !v); }, contains: (t) => node.contains(t), querySelector: (q) => node.querySelector(q), addEventListener: (...a) => node.addEventListener(...a) });
  menus = [
    bindPopover($('reader-btn'), $('reader-pop')), bindPopover($('reader-btn-phone'), $('reader-pop'), { fallback: moreBtn }),
    bindPopover(moreBtn, toggled(more)), bindPopover($('where-btn'), toggled($('selector'))),
  ];
}

function updateStatus() {
  const st = store.get();
  const clock = $('clock');
  // The Replay view shows a published case, not the scenario: the sample chip and the scenario
  // clock would read as statements about the case, so they give way to a plain label there.
  // The History view shows what published sources record, for which the same holds.
  const onHistory = viewEl.dataset.view === 'history', onRefs = viewEl.dataset.view === 'references', onCase = viewEl.dataset.view === 'replay' || onHistory || onRefs;
  $('sample-chip').hidden = !st.sampleData || onCase;
  clock.classList.toggle('topbar__clock--note', onCase);
  const label = $('clock-label');
  label.textContent = '';
  if (onCase) {
    if (onRefs) { clock.textContent = 'Sources and credits'; clock.title = 'The scenario clock and the sample data of the other views do not apply to this page.'; return; }
    clock.textContent = `Published ${onHistory ? 'history' : 'case'} \u00b7 not live data`;
    clock.title = onHistory ? 'The History view lists what published sources record. The scenario clock and the sample data of the other views do not apply to it.' : 'The Replay view shows a reconstruction from published accounts. The scenario clock and the sample data of the other views do not apply to it.';
    return;
  }
  if (!st.now || !st.route) { clock.textContent = ''; return; }
  // The zone is the route's own utcOffsetMinutes (core routeUtcOffsetMinutes) when it has one.
  const tz = st.scenario?.localTime ?? localTimeFor(st.route, st.peak);
  // The date is added once the clock has been moved well away from the scenario's own date.
  const real = st.clockReal === true;
  const far = !real && st.scenario?.now && Math.abs(Date.parse(st.now) - Date.parse(st.scenario.now)) > FAR_DATE_DAYS * 86400000;
  clock.textContent = `${fmtClock(st.now, tz.utcOffsetMinutes)} ${tz.label}${real ? ' \u00b7 time now' : far ? ` \u00b7 ${fmtDate(st.now, tz.utcOffsetMinutes)}` : ''}`;
  // Local time first, UTC beside it.
  fill(label, el('span', { class: 'topbar__timeword' }, real ? 'Real time \u00b7 ' : 'Scenario clock \u00b7 '), `${fmtClock(st.now, 0)} UTC`);
  $('topbar').classList.toggle('is-far', Boolean(far) || real);
  clock.title = `${real ? 'The real time' : 'Scenario clock'}, ${fmtDate(st.now, tz.utcOffsetMinutes)}, ${tz.name}. Time zone: ${tz.basis}.`;
}

const compass = (deg) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round((((deg % 360) + 360) % 360) / 45) % 8];
const offsetText = (xKm, yKm) => `${fmtNum(Math.abs(xKm), 1)} km ${xKm < 0 ? 'W' : 'E'}, ${fmtNum(Math.abs(yKm), 1)} km ${yKm < 0 ? 'S' : 'N'} of the summit`;
const fromSummit = (p, peak) => { const s = routes.summitKm(peak); return offsetText(p.xKm - s.x, p.yKm - s.y); };

// Whether a 3D host is there, and what it last told this page (its camera, a click on its terrain).
function updateHostStatus() {
  const chip = $('host-chip'), out = $('host-readout');
  if (!bridge) { chip.hidden = true; out.hidden = true; return; }
  const st = store.get();
  const present = st.viewerPresent === true;
  document.documentElement.dataset.host = present ? 'connected' : 'none';
  chip.hidden = false;
  chip.textContent = present ? '3D host connected' : 'No 3D host';
  chip.classList.toggle('chip--on', present);
  chip.classList.toggle('chip--alert', !present);
  chip.title = present
    ? 'A 3D viewer is answering on the bridge. Route, team markers and hazard cells are sent to it.'
    : 'No 3D viewer has answered on the bridge. This page keeps working; nothing is drawn in 3D.';
  const bits = [];
  const cam = cameraReadout(st.camera);
  if (cam) bits.push(`Camera ${fmtNum(cam.altM)} m, looking ${compass(cam.bearingDeg)}`);
  const p = st.hostPick;
  if (p) bits.push(`Host pick ${fmtNum(p.altM)} m, ${fromSummit(p, st.peak)}`);
  out.hidden = bits.length === 0;
  out.textContent = bits.join(' \u00b7 ');
  out.title = `${bits.join('; ')}. As reported by the 3D host; the picked height is the host\u2019s, with no range.`;
}

// ---------- route selection ----------

/**
 * Switches peak and route, restores that route's session or builds its sample, and remounts
 * the open view. opts.now and opts.extra come from a peer's change (see createApplyShared):
 * they go into the same store write, so this page does not put a clock of its own beside it.
 */
async function selectRoute(routeId, opts = {}) {
  const route = dataset.routes[routeId];
  if (!route) throw new RangeError(`unknown route "${routeId}"`);
  const peak = dataset.peaks.find((p) => p.id === route.peakId);
  const token = ++selectToken;
  const terrainObj = viewNeedsTerrain(viewFromHash()) ? await loadTerrain(peak.id) : null;
  if (token !== selectToken) return;
  // Read after the wait: the user may have chosen another tab while the terrain was loading.
  const def = viewFromHash();
  // The globe does not depend on the route, so it is not taken down for one.
  const keep = def?.start === true && viewEl.dataset.view === def.id;
  if (!keep) unmountActive();
  // Log entries, imported fixes, the clock and a loaded forecast stay with their route; the
  // wind threshold stays with the user. Nothing typed is discarded by looking elsewhere.
  // What the user entered on this route before, kept in this browser, stands in place of the sample.
  let kept = { own: null, error: null };
  const patch = routePatch(store.get(), { route, peak, terrain: terrainObj, buildScenario: () => {
    const sample = buildSampleScenario(route, peak);
    kept = readOwn(ownStorage(), route);
    return kept.own ? withOwn(sample, embed.mode === 'panel' ? { ...kept.own, clock: 'scenario' } : kept.own, route) : sample;
  } });
  if (kept.own) patch.sampleData = sampleParts(patch.scenario, patch.weatherSeries).any;
  patch.ownError = kept.error;
  patch.clockReal = patch.scenario.realClock === true;
  if (patch.clockReal) patch.now = new Date().toISOString();
  if (typeof opts.now === 'string') { patch.now = opts.now; }
  store.set({ ...patch, hostPick: null, hazardScene: null, sunFollowsClock: true, ...(opts.extra ?? {}) });
  fillSelectors();
  if (def && !keep) await showView(def);
}

// ---------- bridge ----------

// The viewport hole of the mounted view. Its rectangle is reported to the host in the overlay
// layout; docked panels sit beside the host's viewport and report nothing.
function setHole(element) {
  holeEl = element;
  watchHole();
}

function watchHole() {
  if (!bridge || embed.mode !== 'overlay') return;
  stopHole?.();
  stopHole = null;
  if (holeEl && !cover?.covering()) {
    stopHole = observeViewportRect(holeEl, (rect) => bridge.send('viewportRect', rect));
  } else {
    bridge.send('viewportRect', {
      x: 0, y: 0, width: 0, height: 0, dpr: window.devicePixelRatio || 1,
      windowWidth: window.innerWidth, windowHeight: window.innerHeight, visible: false,
    });
  }
}

// Camera and sun that follow from the route and the clock. Written by one page only (the
// scene driver), so docked panels do not all send the same values.
function deriveShared(st, prev) {
  if (!driver || !st.route || !st.peak || st.globeOpen) return;
  const patch = {};
  if ((st.route !== prev?.route || !st.camera) && !cover?.waiting()) patch.camera = openingCameraShared(st.route, st.peak, null);
  // While the 3D view is open its time-of-day control is the one that sets the sun.
  if (active?.def.id !== 'view3d' && st.sunFollowsClock !== false && (prev?.globeOpen || st.now !== prev?.now || st.peak !== prev?.peak || !st.sun || st.sunFollowsClock !== prev?.sunFollowsClock)) {
    const sun = sunForClock(st.now, st.peak);
    if (sun && (sun.azimuthDeg !== st.sun?.azimuthDeg || sun.elevationDeg !== st.sun?.elevationDeg)) patch.sun = sun;
  }
  if (Object.keys(patch).length) store.set(patch);
}

let settled = false; // docked panels wait for their siblings' hellos before one takes the scene job
function refreshDriver() {
  if (!settled) return;
  const next = isSceneDriver(embed, bridge.sourceId, bridge.peers());
  if (next === driver) return;
  driver = next;
  alertBar?.update();
  document.documentElement.dataset.sceneDriver = String(driver);
  if (driver) { deriveShared(store.get(), null); publisher.refresh(); }
}

function startBridge() {
  const transport = createAutoTransport({ window, embed });
  if (!transport) return; // a plain standalone page has no bridge
  bridge = createBridge({
    store, transport,
    role: embed.mode === 'panel' ? 'panel' : 'ui',
    sourceId: sourceIdFor(embed),
    capabilities: ['route', 'markers', 'hazardCells', ...(embed.mode === 'overlay' ? ['viewportRect', 'glassRects', 'cloudLook', 'weatherLook'] : [])],
    // With the globe open no route is shown, and what the page holds is no choice of a peak yet.
    // While the host opens a level its silence about the camera is what tells the page when it is done: no camera from here.
    toShared: (st) => { if (st.globeOpen) return { routeId: null, layers: { ...st.layers, hazards: false } }; const all = toShared(st); if (cover?.waiting()) delete all.camera; return all; },
    applyShared: createApplyShared({ dataset, selectRoute: (id, opts) => { selectRoute(id, opts).catch(reportFatal); } }),
    withhold: () => (flightOn ? ['camera'] : []),
  });
  // What a 3D host answers to the hazard cells. Kept in the store for the views (hazardRefused).
  const refusals = createHazardRefusals((text) => store.set({ hazardRefused: text }));
  const hosts = () => bridge.peers().filter((p) => p.role !== 'ui' && p.role !== 'panel');
  publisher = createScenePublisher({
    store, isDriver: () => driver,
    send: (type, payload) => { if (type === 'hazardCells') refusals.sending(); return bridge.send(type, payload); },
    teamView,
    hazardCellsFor: (t, route, peak) => routeHazardCells(hazard, t, hazardLines(routes.routePlacement(route, peak, t))),
    loadTerrain,
  });
  publisher.hideTeam(PAST_VIEWS.has(viewEl.dataset.view));
  if (embed.mode === 'overlay') {
    cover = createHostCover({
      bridge, nameOf: (id) => dataset.peaks.find((p) => p.id === id)?.name ?? id,
      onCover: () => watchHole(),
      sendCamera: () => { const st = store.get(); store.set({ camera: openingCameraShared(st.route, st.peak, null) }); },
      onHostLevel: () => { location.hash = `#/${LIVE.id}`; },
      askAgain: () => { selectRoute(chosenRoute).catch(reportFatal); },
      onGlobe: () => { location.hash = `#/${GLOBE.id}`; },
    });
    if (viewEl.dataset.view === GLOBE.id) { cover.globe(); store.set({ globeOpen: true }); publisher.cover(true); }
  }
  if (viewCells?.[0]) publisher.setViewCells(viewCells[0], store.get().terrain, viewCells[1]);

  // Docked panels: the scene page's hazard message reaches its siblings too, and is all they know of it.
  bridge.on('hazardCells', (p) => { if (!driver) { refusals.sending(); store.set({ hazardScene: hazardInfo(p) }); } });
  bridge.on('error', (p, msg) => refusals.error(p, msg.source, bridge.peers().find((x) => x.source === msg.source)?.role ?? null));
  for (const type of ['hello', 'ready', 'viewer', 'ping', 'pong']) {
    bridge.on(type, () => {
      refusals.present(hosts().map((p) => p.source));
      store.set({ hazardClassesShown: hostsReadHazardClass(bridge.peers()), hazardNotesByHost: hostsShowHazardNotes(bridge.peers()) });
    });
  }

  bridge.on('viewer', (present) => store.set({ viewerPresent: present }));
  bridge.on('pick', (p) => {
    const pick = { xKm: p.positionKm[0], yKm: p.positionKm[1], altM: p.altM, button: p.button ?? 0, n: ++pickCount };
    store.set({ hostPick: pick });
    for (const fn of [...pickListeners]) fn(pick);
    // A click on a member's marker selects that member; one page answers for all of them.
    if (driver) {
      const hit = markerNear(publisher.markers(), pick.xKm, pick.yKm);
      if (hit) store.set({ selectedMemberId: hit.id });
    }
  });
  // cameraChanged is written to store.camera by the bridge itself; this keeps whether it is still moving.
  bridge.on('cameraChanged', (c) => store.set({ hostCameraMoving: c.moving === true }));
  bridge.on('ignored', (e) => {
    // BRIDGE.md rule 6: an older write that lost is logged, so a host that skips the seq rule can be found.
    if (e.reason === 'stale') console.info(`Bridge: kept our newer value for ${e.keys.join(', ')}; ${e.source} offered an older one.`, { held: e.held, offered: e.offered });
  });
  bridge.on('problem', (p) => console.warn(`Bridge: ${p.code}: ${p.message}`));
  bridge.on('error', (p) => console.warn(`Bridge: a peer reported ${p.code}: ${p.message}`));
  for (const type of ['hello', 'ready', 'ping', 'pong']) bridge.on(type, refreshDriver);
  // What the 3D host says it can do decides what this page offers.
  const hostCan = (what) => bridge.peers().some((p) => p.role === 'viewer' && p.capabilities.includes(what));
  for (const type of ['hello', 'viewer']) bridge.on(type, () => store.set({ hostClouds: hostCan('cloudLook') }));
  const toFlights = (event) => { for (const fn of [...flightListeners]) fn(event); };
  for (const type of ['hello', 'ready', 'viewer', 'pong']) bridge.on(type, () => { store.set({ hostFlies: hostsFly(bridge.peers()) }); toFlights({ present: hostPeers().map((p) => p.source) }); });
  // An answer to our own hello (reply) comes from a host that has not started anew: what it said of its level still holds.
  bridge.on('hello', (p, msg) => { if (p.role !== 'viewer') return; if (!p.reply) hostLevels.delete(msg.source); toFlights({ joined: msg.source, again: p.reply === true }); });
  bridge.on('level', (p, msg) => { hostLevels.set(msg.source, p.status === 'ready' ? p.peakId : null); toFlights({ level: msg.source }); });
  bridge.on('flightAt', (at, msg) => toFlights({ at, source: msg.source }));
  if (embed.mode === 'overlay') startWeatherPlay(hostCan);
  syncCloudLook({ store, send: (type, payload) => bridge.send(type, payload) });
  if (embed.mode === 'overlay') {
    // The host blurs its own picture under the shells once it knows where they are.
    const hostBlur = () => reader.setHostBlur(hostCan('glassBlur'));
    for (const type of ['hello', 'viewer']) bridge.on(type, hostBlur);
  }

  store.subscribe((st, prev) => {
    deriveShared(st, prev);
    if (st.viewerPresent !== prev.viewerPresent || st.camera !== prev.camera || st.hostPick !== prev.hostPick) updateHostStatus();
  });

  bridge.start();
  if (embed.mode === 'panel') {
    // Sibling panels need a moment to say hello before one of them takes the scene job, and a
    // sibling that goes quiet is only noticed by the bridge's own timeout: look again regularly.
    setTimeout(() => { settled = true; refreshDriver(); }, 1500);
    setInterval(refreshDriver, 4000);
  } else {
    settled = true;
    refreshDriver();
  }
  watchHole();
  if (embed.mode === 'overlay') observeGlassRects((rects) => bridge.send('glassRects', rects), { hole: () => holeEl });
  updateHostStatus();
}

/** Weather that changes by itself, for a host that lists "weatherLook". Started before syncCloudLook, so that its {} goes out first. */
function startWeatherPlay(hostCan) {
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null;
  weatherPlay = createWeatherPlay({
    send: (payload) => bridge.send('weatherLook', payload), baseM: () => store.get().cloudLook?.baseM, reduced: () => calm?.matches === true,
    onChange: (state) => store.set({ weatherPlay: state }),
  });
  calm?.addEventListener?.('change', () => weatherPlay.calmChanged());
  for (const type of ['hello', 'viewer']) bridge.on(type, () => {
    store.set({ hostWeather: hostCan('weatherLook') });
    if (!store.get().hostWeather) weatherPlay.pause('the 3D host has gone');
  });
  bridge.on('ready', () => weatherPlay.joined());
  document.addEventListener('visibilitychange', () => { if (document.hidden) weatherPlay.pause('the page was hidden'); });
  store.subscribe((st, prev) => { if (st.peak !== prev.peak || st.cloudLook !== prev.cloudLook || st.weatherScenario !== prev.weatherScenario) weatherPlay.stop(); });
}

// ---------- start ----------

const ownStorage = () => { try { return window.localStorage; } catch { return null; } };
// The real clock, while the user has asked for it. A clock another part of the page has moved
// (Plan plays a day) is left alone, and goes on when that part has put it back.
let lastTick = null;
const TICK_MS = 5000;
function tick() {
  const st = store.get();
  if (!st.clockReal || st.now !== lastTick) return;
  lastTick = new Date().toISOString();
  store.set({ now: lastTick });
}

async function init() {
  setInterval(tick, TICK_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
  buildTabs();
  startAlertBar();
  if (GLOBE) { const b = $('brand'); b.href = `#/${GLOBE.id}`; b.setAttribute('aria-label', 'Summit 8000: all peaks on the globe'); b.title = 'All peaks on the globe'; b.prepend(icon('peaks', 17)); }
  if (!panelPart && !viewFromHash()) history.replaceState(null, '', `#/${START.id}`);
  // The globe is shown at once; the routes load behind it.
  if (viewFromHash()?.start) showView(GLOBE);
  window.addEventListener('hashchange', onHashChange);
  store.subscribe((st, prev) => {
    if (st.clockReal && (!prev.clockReal || st.route !== prev.route)) lastTick = st.now;
    // One flag for the whole screen, worked out here whatever changed the team, the forecast or the limit.
    if (st.scenario !== prev.scenario || st.weatherSeries !== prev.weatherSeries || st.thresholdKmh !== prev.thresholdKmh || st.thresholdIsSample !== prev.thresholdIsSample || st.sampleData !== prev.sampleData) {
      const sample = sampleOnScreen(st);
      if (st.scenario && sample !== st.sampleData) { store.set({ sampleData: sample }); return; }
    }
    if (st.clockReal !== prev.clockReal || st.now !== prev.now || st.sampleData !== prev.sampleData || st.scenario !== prev.scenario) updateStatus();
  });
  $('peak-select').addEventListener('change', (e) => {
    if (e.target.value === ALL_PEAKS) { e.target.value = store.get().peak.id; closeMenus(); location.hash = `#/${GLOBE.id}`; return; }
    const peak = dataset.peaks.find((p) => p.id === e.target.value);
    if (peak) { dropLink(); selectRoute(peak.routes[0]).catch(reportFatal); }
  });
  $('route-select').addEventListener('change', (e) => { closeMenus(); dropLink(); selectRoute(e.target.value).catch(reportFatal); });
  $('selector').addEventListener('submit', (e) => e.preventDefault());

  const loader = routes.createRouteLoader({ fetch: window.fetch.bind(window), baseUrl: dataUrl });
  [dataset, terrainIndex] = await Promise.all([loader.loadAll(), loadTerrainIndex()]);
  if (dataset.errors.length) console.warn('Route dataset validation problems:', dataset.errors);
  store.set({ peaks: dataset.peaks, layers: { ...DEFAULT_LAYERS }, terrainPeaks: Object.keys(terrainIndex.peaks) });
  const shared = sharedLink();
  await selectRoute(shared?.routeId ?? dataset.peaks[0].routes[0], shared ? { extra: sharePatch(shared) } : {});
  const byQuery = Object.hasOwn(dataset.routes, wantsRoute) ? wantsRoute : dataset.peaks.find((p) => p.id === wantsPeak)?.routes[0];
  if ((wantsRoute || wantsPeak) && !byQuery) console.warn('The address asks for a peak or route this tool does not have; Everest is shown.');
  // A link to a view names its mountain as well, so inside a 3D host it is a choice like the others.
  const asked = (embed.embedded && shared?.routeId) || byQuery;
  updateStatus();
  // The bridge starts once there is a route to share: its start values are then real ones.
  startBridge();
  if (asked) await selectRoute(asked, shared?.routeId === asked ? { extra: sharePatch(shared) } : {}); // after the bridge, so that a host takes it for a choice
}

function reportFatal(err) {
  console.warn('Summit 8000 could not finish loading.', err);
  unmountActive();
  fill(viewEl, errorPanel('Summit 8000 could not load its data', `${err?.message ?? err}`));
}

const ready = init().catch((err) => { reportFatal(err); throw err; });
ready.catch(() => {}); // the panel already reports it; tests can still await ready

window.__summit = {
  store, ready, selectRoute, embed,
  views: VIEWS.map(({ id, title }) => ({ id, title })),
  get bridge() { return bridge; },
  get cover() { return cover; },
  get sceneDriver() { return driver; },
};
