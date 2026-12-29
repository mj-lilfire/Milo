// App shell: loads the dataset, owns the store, the top bar and the hash router.
// Views are imported lazily and isolated: one that fails shows an error panel in its own
// tab and leaves the others working.

import { store, DEFAULT_LAYERS, routePatch } from './store.js';
import { buildSampleScenario, localTimeFor } from './scenario.js';
import { createTerrainView } from './terrainView.js';
import { el, clear, errorPanel, fmtClock, fmtDate, FAR_DATE_DAYS } from './ui.js';
import * as routes from '../core/routes.js';
import * as terrain from '../core/terrain.js';
import * as hazard from '../core/hazard.js';
import * as weather from '../core/weather.js';
import * as physiology from '../core/physiology.js';
import * as plan from '../core/plan.js';
import * as tracking from '../core/tracking.js';

const core = { routes, terrain, hazard, weather, physiology, plan, tracking };
const ctx = { store, createTerrainView, core };

const VIEWS = [
  { id: 'live', title: 'Live', file: './views/live.js' },
  { id: 'hazards', title: 'Hazards', file: './views/hazards.js' },
  { id: 'weather', title: 'Weather', file: './views/weather.js' },
  { id: 'view3d', title: '3D view', file: './views/view3d.js' },
];

// Peaks with a terrain file in ../terrain/. Listed here so a peak without one is not
// requested at all (a 404 would be logged as an error).
const TERRAIN_PEAKS = new Set(['everest']);

const $ = (id) => document.getElementById(id);
const viewEl = $('view');
const dataUrl = new URL('../data/', import.meta.url).href;
const terrainUrl = new URL('../terrain/', import.meta.url).href;

let dataset = null; // { peaks, routes: {id: route}, errors }
const terrainCache = new Map();
let active = null; // { def, module }
let navToken = 0;
let selectToken = 0;

async function loadTerrain(peakId) {
  if (!TERRAIN_PEAKS.has(peakId)) return null;
  if (!terrainCache.has(peakId)) {
    terrainCache.set(peakId, (async () => {
      const [metaRes, binRes] = await Promise.all([fetch(`${terrainUrl}${peakId}.json`), fetch(`${terrainUrl}${peakId}.bin`)]);
      if (!metaRes.ok || !binRes.ok) throw new Error(`terrain for ${peakId}: HTTP ${metaRes.status}/${binRes.status}`);
      return terrain.createTerrain(await metaRes.json(), await binRes.arrayBuffer());
    })());
  }
  try {
    return await terrainCache.get(peakId);
  } catch (err) {
    // Degrade to the no-terrain state; the views say that terrain is missing.
    console.warn(`Terrain for ${peakId} could not be loaded; continuing without it.`, err);
    terrainCache.delete(peakId);
    return null;
  }
}

function viewFromHash() {
  const id = location.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
  return VIEWS.find((v) => v.id === id) ?? null;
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
  clear(viewEl).append(errorPanel(
    `The ${def.title} view could not be shown`,
    `${err?.message ?? err}. The other views are not affected.`));
}

async function showView(def, { focus = false } = {}) {
  const token = ++navToken;
  unmountActive();
  viewEl.dataset.view = def.id;
  for (const a of $('tabs').querySelectorAll('a')) {
    if (a.dataset.view === def.id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  document.title = `${def.title} \u00b7 Summit 8000`;
  let module = null;
  try {
    module = (await import(def.file)).default;
    if (!module || typeof module.mount !== 'function') throw new Error('the view module has no default export with mount()');
  } catch (err) {
    if (token === navToken) showViewError(def, err);
    return;
  }
  if (token !== navToken) return;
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

function onHashChange() {
  const def = viewFromHash();
  if (!def) { location.replace(`#/${VIEWS[0].id}`); return; }
  if (!store.get().route) return; // data still loading; ready() shows the view
  showView(def, { focus: true });
}

function fillSelectors() {
  const st = store.get();
  const peakSel = $('peak-select'), routeSel = $('route-select');
  if (!peakSel.options.length) {
    peakSel.append(...st.peaks.map((p) => el('option', { value: p.id }, `${p.name} \u00b7 ${Math.round(p.elevationM).toLocaleString('en-GB')} m`)));
    peakSel.disabled = false;
    routeSel.disabled = false;
  }
  if (!st.peak) return;
  peakSel.value = st.peak.id;
  clear(routeSel).append(...st.peak.routes.map((id) => el('option', { value: id }, dataset.routes[id]?.name ?? id)));
  routeSel.value = st.route.id;
}

function updateStatus() {
  const st = store.get();
  $('sample-chip').hidden = !st.sampleData;
  const clock = $('clock');
  if (!st.now || !st.route) { clock.textContent = ''; return; }
  const tz = st.scenario?.localTime ?? localTimeFor(st.route, st.peak);
  // The date is added once the clock has been moved well away from the scenario's own date.
  const far = st.scenario?.now && Math.abs(Date.parse(st.now) - Date.parse(st.scenario.now)) > FAR_DATE_DAYS * 86400000;
  clock.textContent = `${fmtClock(st.now, tz.utcOffsetMinutes)} ${tz.label}${far ? ` \u00b7 ${fmtDate(st.now, tz.utcOffsetMinutes)}` : ''}`;
  clock.title = `Scenario clock, ${fmtDate(st.now, tz.utcOffsetMinutes)}, ${tz.name}. Time zone: ${tz.basis}.`;
}

/** Switches peak and route, restores that route's session or builds its sample, and remounts the open view. */
async function selectRoute(routeId) {
  const route = dataset.routes[routeId];
  if (!route) throw new RangeError(`unknown route "${routeId}"`);
  const peak = dataset.peaks.find((p) => p.id === route.peakId);
  const token = ++selectToken;
  const terrainObj = await loadTerrain(peak.id);
  if (token !== selectToken) return;
  unmountActive();
  // Log entries, imported fixes, the clock and a loaded forecast stay with their route; the
  // wind threshold stays with the user. Nothing typed is discarded by looking elsewhere.
  store.set(routePatch(store.get(), { route, peak, terrain: terrainObj, buildScenario: () => buildSampleScenario(route, peak) }));
  fillSelectors();
  const def = viewFromHash();
  if (def) await showView(def);
}

async function init() {
  $('tabs').append(...VIEWS.map((v) => el('a', { href: `#/${v.id}`, 'data-view': v.id, class: 'topbar__tab' }, v.title)));
  window.addEventListener('hashchange', onHashChange);
  store.subscribe((st, prev) => {
    if (st.now !== prev.now || st.sampleData !== prev.sampleData || st.scenario !== prev.scenario) updateStatus();
  });
  $('peak-select').addEventListener('change', (e) => {
    const peak = dataset.peaks.find((p) => p.id === e.target.value);
    if (peak) selectRoute(peak.routes[0]).catch(reportFatal);
  });
  $('route-select').addEventListener('change', (e) => selectRoute(e.target.value).catch(reportFatal));
  $('selector').addEventListener('submit', (e) => e.preventDefault());

  const loader = routes.createRouteLoader({ fetch: window.fetch.bind(window), baseUrl: dataUrl });
  dataset = await loader.loadAll();
  if (dataset.errors.length) console.warn('Route dataset validation problems:', dataset.errors);
  store.set({ peaks: dataset.peaks, layers: { ...DEFAULT_LAYERS } });
  if (!viewFromHash()) history.replaceState(null, '', `#/${VIEWS[0].id}`);
  const firstPeak = dataset.peaks[0];
  await selectRoute(firstPeak.routes[0]);
  updateStatus();
}

function reportFatal(err) {
  console.warn('Summit 8000 could not finish loading.', err);
  unmountActive();
  clear(viewEl).append(errorPanel('Summit 8000 could not load its data', `${err?.message ?? err}`));
}

const ready = init().catch((err) => { reportFatal(err); throw err; });
ready.catch(() => {}); // the panel already reports it; tests can still await ready

window.__summit = { store, ready, selectRoute, views: VIEWS.map(({ id, title }) => ({ id, title })) };
