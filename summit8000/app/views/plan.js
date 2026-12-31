// Plan view: write an ascent plan night by night, run the simulator over it, look at what follows
// as ranges, play the planned summit day on the terrain and put two variants side by side.
// It rehearses a plan. It gives no verdict, ranks nothing, and every qualifier the simulator
// attaches to a figure is shown beside that figure: warnings and labels in view, the working out
// behind "How this is worked out". The mountain with the planned line stands behind the panels.

import { faultNote } from '../known-faults.js';
import { el, svg, fill, chip, sampleChip, limitsDetails, waypointStatusList, bandChart, fmtNum } from '../ui.js';
import { fold, segments, layout } from '../glass.js';
import { floating, option, stripFor } from '../float.js';
import { createPlanFiles } from './plan-files.js';
import { PLACE_NOTE } from './plan-files-logic.js';
import { outsideText, seasonOf } from '../season.js';
import * as L from './plan-logic.js';
import { modelName, fewerText, limitOf, ownLimit, NO_LIMIT, SAMPLE_LIMIT, forecastAge, silentText, fewModelsText } from './wind-words.js';
import { hoursKnownText } from '../../core/simulate.js';
import { NO_HEIGHT, hasHeight } from '../../core/height.js';

// Loaded once and awaited so the first paint is styled; a missing stylesheet must not block the view.
const cssReady = new Promise((resolve) => {
  const href = new URL('./plan.css', import.meta.url).href;
  if ([...document.styleSheets].some((s) => s.href === href)) { resolve(); return; }
  const link = el('link', { rel: 'stylesheet', href });
  link.addEventListener('load', resolve);
  link.addEventListener('error', resolve);
  document.head.append(link);
});
await cssReady;

const PLAY_TICK_MS = 350;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const numOrNull = (s) => { const t = String(s ?? '').trim().replace(',', '.'); const v = t === '' ? NaN : Number(t); return Number.isFinite(v) ? v : null; };
const sentence = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) + (/[.!?]$/.test(s) ? '' : '.') : '');

let cleanup = null;
let uid = 0;

function mount(host, ctx) {
  const { store, core } = ctx;
  const { route, peak } = store.get();
  if (!route || !peak) throw new Error('no route is selected');
  const embedded = ctx.embed?.embedded === true;
  const id = `pl${++uid}`;
  const wps = route.waypoints;
  const summitWp = wps[wps.length - 1];
  const wpName = (wid) => L.shortName(wps.find((w) => w.id === wid)?.name ?? wid);
  // The typical listed altitude keeps the option short; results show the listed range.
  const wpOption = (w) => `${L.shortName(w.name)} \u00b7 ${hasHeight(w) ? `${fmtNum(w.altM.typical)} m` : NO_HEIGHT}`;
  const disposers = [];
  let storage = null;
  try { storage = window.localStorage; } catch { storage = null; }

  // The template's date stands in the listed season of the scenario's own year.
  const scenarioYear = new Date(store.get().scenario?.now ?? store.get().now).getUTCFullYear();
  const template = () => L.newPlan(route, peak, { seasonYear: scenarioYear });

  // ---------- state ----------
  const stored = L.readStored(storage, route);
  const S = {
    variants: stored.variants.length ? stored.variants.map((v) => ({ ...v, result: null, stale: false }))
      : [{ name: 'Plan A', plan: template(), result: null, stale: false }],
    active: stored.variants.length ? stored.active : 0,
    compare: { a: 0, b: 1, table: null, names: null, stale: false, error: null },
    playback: { model: null, active: false, timer: 0, savedNow: null, ui: null },
    terrainView: null,
    openNight: null,      // the night whose entries are open; one at a time
    part: 'plan',         // in a sheet: 'plan', 'results' or 'compare'
    comparing: false,     // on a desk: the comparison stands in place of the other panels
    resultTab: 'altitude',
  };
  const cur = () => S.variants[S.active];

  // ---------- skeleton ----------
  const button = (text, attrs = {}) => el('button', { type: 'button', ...attrs, class: ['glass-button', attrs.class] }, text);
  const well = (cls, ...children) => el('div', { class: ['glass-well-thick fl-well', cls] }, children);
  const pane = (pid, heading) => el('section', { class: 'glass-well-thick pl-pane scroll', 'data-pane': pid, 'aria-label': heading });

  const variantRow = el('div', { class: 'seg seg--line pl-variants', role: 'group', 'aria-label': 'Plan variants' });
  const nameInput = el('input', { id: `${id}-name`, type: 'text', maxlength: 60, autocomplete: 'off' });
  const dupBtn = button('Duplicate');
  const newBtn = button('New from template');
  const removeBtn = button('Remove');
  const saveBtn = button('Save plans to a file', { 'aria-haspopup': 'dialog', onClick: () => files.open('save', saveBtn) });
  const loadBtn = button('Load plans from a file', { 'aria-haspopup': 'dialog', onClick: () => files.open('load', loadBtn) });
  const undoBtn = button('Undo the load', { hidden: true, onClick: () => undoLoad() });
  const compareBtn = button('Compare', { 'aria-label': 'Compare two variants', onClick: () => openCompare(true) });
  const simBtn = el('button', { type: 'button', class: 'glass-button-primary pl-simulate' }, 'Simulate this plan');
  const checkLine = el('span', { class: 'fine pl-bar__check' });
  const statusEl = el('p', { class: 'fine pl-status', role: 'status' });
  const variantHint = el('p', { class: 'pl-hint' });

  const headWell = well('plan__bar',
    el('h1', { class: 'ptitle', id: `${id}-title` }, `Plan \u00b7 ${peak.name}`),
    el('p', { class: 'fine plan__intro' }, core.simulate.FLAGS.NOT_A_VERDICT),
    el('div', { class: 'pl-run' }, simBtn, checkLine),
    statusEl, undoBtn);
  const variantFold = fold('Variant',
    el('div', { class: 'field' }, el('label', { for: `${id}-name` }, 'Name of this variant'), nameInput),
    el('div', { class: 'pl-acts' }, dupBtn, newBtn, removeBtn),
    variantHint,
    el('p', { class: 'pl-storage' }, L.STORAGE_NOTE, ' ', PLACE_NOTE));
  variantFold.button.addEventListener('click', () => { if (!variantFold.region.hidden) variantWell.scrollTop = variantFold.button.offsetTop - variantWell.offsetTop - 6; });
  variantFold.button.setAttribute('aria-label', 'Name, copy, add or remove a variant');
  const variantWell = well('pl-variantwell',
    el('div', { class: 'pl-variantrow' }, variantRow, compareBtn),
    el('div', { class: 'pl-files' }, saveBtn, loadBtn),
    variantFold.button, variantFold.region);

  const itinPanel = pane('nights', 'Itinerary, night by night');
  const pushPanel = pane('push', 'Summit push');
  const teamPanel = pane('team', 'Team');
  const windPanel = pane('wind', 'Wind limit and forecast');
  const optPanel = pane('options', 'Optional assumptions');
  const checkPanel = el('section', { class: 'glass-well-thick fl-well pl-checks scroll', 'aria-label': 'Check of the entries', 'aria-live': 'polite', hidden: true });
  // On a phone a row of tabs is one line that scrolls sideways: the open one is brought into view.
  const showTab = (bar) => {
    const b = bar?.querySelector('[aria-pressed="true"]');
    if (b && bar.scrollWidth > bar.clientWidth) bar.scrollLeft = b.offsetLeft - (bar.clientWidth - b.offsetWidth) / 2;
  };
  let editSeg = null;
  editSeg = segments([
    { id: 'nights', label: 'Nights', pane: itinPanel }, { id: 'push', label: 'Push', pane: pushPanel }, { id: 'team', label: 'Team', pane: teamPanel },
    { id: 'wind', label: 'Wind', pane: windPanel }, { id: 'options', label: 'Assumptions', pane: optPanel },
  ], { label: 'Parts of the plan', onChange: () => showTab(editSeg?.bar) });
  const thick = (bar, cls) => { bar.classList.replace('glass-well-thin', 'glass-well-thick'); bar.classList.add(cls); };
  thick(editSeg.bar, 'pl-editbar');
  editSeg.show('nights');
  const editEl = el('div', { class: 'fl-pane pl-edit' }, checkPanel, editSeg.bar, itinPanel, pushPanel, teamPanel, windPanel, optPanel);
  const resultsEl = el('div', { class: 'fl-pane pl-results', id: `${id}-results` });
  const dockEl = well('pl-playback');
  const compareEl = el('div', { class: 'fl-pane pl-compare' });
  const terrainHost = el('div', { class: 'pl-terrain immersive__map' });

  const root = el('section', { class: ['plan fl immersive', embedded && 'plan--embedded'], 'aria-labelledby': `${id}-title` }, terrainHost);
  host.append(root);
  cleanup = () => {
    for (const d of disposers.reverse()) { try { d(); } catch (err) { console.warn('Plan view: cleanup step failed', err); } }
    root.remove();
  };

  // The mountain with the planned line. A leg with no mapped line is a straight link, labelled so.
  try {
    S.terrainView = ctx.createTerrainView(terrainHost, { terrain: store.get().terrain, route, peak, straightLinks: true });
    S.terrainView.setLayers?.({ route: true, camps: true, tracks: true, hazards: false, wind: false });
    disposers.push(() => { S.terrainView?.dispose(); S.terrainView = null; });
  } catch (err) {
    console.warn('Plan view: the terrain view could not start.', err);
    terrainHost.append(el('p', { class: 'pl-noterrain glass-plate', role: 'status' }, `The terrain view could not start (${err?.message ?? err}). Planned positions are listed in words.`));
  }
  const strip = stripFor(S.terrainView, terrainHost, store.get().terrain, 'Terrain is drawn by the 3D host. Planned positions are not sent to it.');

  // The three parts stand side by side on a desk and are tabs in a sheet.
  const none = { set hidden(v) { /* placed by arrange() */ } };
  const partSeg = segments([{ id: 'plan', label: 'Plan', pane: none }, { id: 'results', label: 'Results', pane: none }, { id: 'compare', label: 'Compare', pane: none }],
    { label: 'Plan, results and comparison', onChange: (p) => { S.part = p; arrange(); } });
  thick(partSeg.bar, 'pl-parts');
  const left = el('aside', { class: 'fl-shell pl-left', 'aria-label': 'Plan entries' });
  const right = el('aside', { class: 'fl-shell pl-right', 'aria-label': 'Results' });
  const dock = el('section', { class: 'fl-shell pl-dock', 'aria-label': 'Playback of the planned summit day' });
  const full = el('section', { class: 'fl-shell pl-full', 'aria-label': 'Compare two variants' });
  let float = null, linkNote = null;
  const faults = faultNote(store, { quiet: true });
  disposers.push(faults.stop);
  function arrange() {
    const desk = layout() === 'desk';
    const playable = Boolean(S.playback.ui);
    root.dataset.part = desk ? (S.comparing ? 'compare' : 'desk') : S.part;
    partSeg.bar.hidden = desk;
    variantWell.hidden = editEl.hidden = !desk && S.part !== 'plan';
    resultsEl.hidden = !desk && S.part !== 'results';
    dockEl.hidden = !playable || (!desk && S.part !== 'results');
    compareEl.hidden = !desk && S.part !== 'compare';
    left.hidden = right.hidden = desk && S.comparing;
    dock.hidden = desk && (S.comparing || !playable);
    full.hidden = desk && !S.comparing;
    if (desk && S.comparing) full.prepend(faults.node); else if (desk) headWell.append(faults.node); else headWell.prepend(faults.node);
    placeDock();
    showTab(editSeg.bar);
    showTab(resultsEl.querySelector('.pl-restabs'));
    float?.frame();
  }
  // In a sheet the playback bar is the head of the low sheet, under the map; raised, it heads the
  // Playback results, so that the other results have the room.
  function placeDock() {
    if (layout() === 'desk' || !float) return;
    const low = layout() === 'phone' && float.sheet.height === 'low';
    const home = low ? float.sheet.head : resultsEl.querySelector('.pl-playnotes');
    if (home && dockEl.parentElement !== home) { if (low) home.append(dockEl); else home.firstElementChild.after(dockEl); }
  }
  function showPart(p) {
    if (layout() === 'desk') return;
    partSeg.show(p);
    if (layout() === 'phone' && float.sheet.height === 'low') float.sheet.set('half');
    float.sheet.body.scrollTop = 0;
  }
  function openCompare(on) {
    if (layout() !== 'desk') { showPart(on ? 'compare' : 'plan'); return; }
    S.comparing = on;
    arrange();
    if (on) compareEl.querySelector('h2')?.focus({ preventScroll: true }); else compareBtn.focus({ preventScroll: true });
  }
  compareEl.addEventListener('keydown', (e) => { if (e.key === 'Escape' && layout() === 'desk') { e.stopPropagation(); openCompare(false); } });

  const say = (msg) => { statusEl.textContent = msg; };
  const focusKey = (key) => {
    if (!key) return;
    const night = /^night-(\d+)-/.exec(key);
    if (night) openNight(Number(night[1]));
    root.querySelector(`[data-key="${key}"]`)?.focus({ preventScroll: false });
  };
  let fieldSeq = 0;
  // A labelled control. path is the simulator's name for the entry, used to mark it when the check names it.
  function field(text, control, { path = null, help = null, cls = null } = {}) {
    const fid = `${id}-f${++fieldSeq}`;
    control.id = fid;
    if (path) control.dataset.path = path;
    const helpEl = help ? el('span', { class: 'fine pl-help', id: `${fid}-h` }, help) : null;
    if (helpEl) control.setAttribute('aria-describedby', `${fid}-h`);
    return el('div', { class: ['field', cls] }, el('label', { for: fid }, text), control, helpEl);
  }
  const toggle = (text, pressed, onClick, attrs = {}) => option(text, null, { ...attrs, 'aria-pressed': String(pressed), onClick });

  function persist() {
    if (!storage) return;
    const err = L.writeStored(storage, route, S.variants, S.active);
    if (err) say(err);
  }

  /** Applies a change to the open plan. structural: the form itself changes shape and is redrawn. */
  function edit(fn, { redraw = null, focus = null } = {}) {
    const v = cur();
    const next = fn(v.plan);
    if (next === v.plan) { refresh(); return; }
    v.plan = next;
    forgetUndo();
    markStale(v);
    persist();
    if (redraw) redraw();
    refresh();
    focusKey(focus);
  }

  function markStale(v) {
    if (v.result && !v.stale) { v.stale = true; if (v === cur()) showStale(); }
    if (S.compare.table && !S.compare.stale) { S.compare.stale = true; renderCompare(); }
  }

  // ---------- variants bar ----------
  function renderBar() {
    fill(variantRow, S.variants.map((v, i) => el('button', {
      type: 'button', class: 'glass-tab pl-variant', title: v.name, 'aria-pressed': String(i === S.active), 'data-key': `variant-${i}`,
      onClick: () => { if (i !== S.active) { S.active = i; persist(); renderAll(); focusKey(`variant-${i}`); } },
    }, v.name)));
    if (document.activeElement !== nameInput) nameInput.value = cur().name;
    const full = S.variants.length >= L.MAX_VARIANTS;
    dupBtn.disabled = newBtn.disabled = full;
    removeBtn.disabled = S.variants.length <= 1;
    variantHint.textContent = full ? `${L.MAX_VARIANTS} variants are open, the most this page keeps. Remove one to add another.`
      : `Up to ${L.MAX_VARIANTS} variants are kept side by side.`;
  }
  nameInput.addEventListener('input', () => {
    forgetUndo();
    cur().name = nameInput.value.slice(0, L.NAME_MAX);
    variantRow.children[S.active].textContent = cur().name || `Plan ${S.active + 1}`;
  });
  nameInput.addEventListener('change', () => {
    if (!cur().name.trim()) cur().name = `Plan ${S.active + 1}`;
    persist();
    renderBar();
    renderResultsTitle();
    renderCompare();
  });
  function addVariant(v, message) {
    forgetUndo();
    S.variants.push({ ...v, result: null, stale: false });
    S.active = S.variants.length - 1;
    persist();
    renderAll();
    say(message);
    focusKey(`variant-${S.active}`);
  }
  dupBtn.addEventListener('click', () => {
    const copy = L.duplicateVariant(S.variants, S.active);
    if (copy) addVariant(copy, `"${copy.name}" is a copy of "${S.variants[S.active].name}". Edit it, then compare the two.`);
  });
  newBtn.addEventListener('click', () => {
    if (S.variants.length >= L.MAX_VARIANTS) return;
    const name = L.uniqueName('Template plan', S.variants.map((v) => v.name));
    addVariant({ name, plan: template() }, `"${name}" was started from the template. It is a starting point to edit, not a recommendation.`);
  });
  removeBtn.addEventListener('click', () => {
    if (S.variants.length <= 1) return;
    forgetUndo();
    const [gone] = S.variants.splice(S.active, 1);
    S.active = Math.max(0, S.active - 1);
    S.compare = { a: 0, b: 1, table: null, names: null, stale: false, error: null };
    persist();
    renderAll();
    say(`"${gone.name}" was removed from this page and from this browser\u2019s storage.`);
    focusKey(`variant-${S.active}`);
  });

  // ---------- files ----------
  const freshCompare = () => ({ a: 0, b: 1, table: null, names: null, stale: false, error: null });
  let undo = null; // what one load changed, until the next change
  function forgetUndo() { undo = null; undoBtn.hidden = true; }
  const routes = ctx.allRoutes?.() ?? { [route.id]: route };
  const stateNow = () => ({ ...(storage ? L.readAllStored(storage, routes) : {}), [route.id]: { variants: S.variants, active: S.active } });
  const files = createPlanFiles({
    root, routes, openRoute: route.id, canKeep: Boolean(storage),
    peakOf: (r) => store.get().peaks?.find((p) => p.id === r.peakId) ?? null,
    kept: () => Object.fromEntries(Object.entries(stateNow()).map(([id, e]) => [id, e.variants])),
    getLimit: () => { const limit = limitOf(store.get()); return limit.sample ? null : limit.kmh; }, // a sample value is nobody's limit
    apply(result, { thresholdKmh, refused }) {
      const before = stateNow(), here = result.kept[route.id] ?? null;
      const active = here && result.first?.route === route.id ? result.first.index : S.active;
      const entries = Object.fromEntries(Object.entries(result.kept).map(([id, variants]) => [id, { variants, active: id === route.id ? active : before[id]?.active ?? 0 }]));
      if (storage) {
        const err = L.writeRoutes(storage, entries);
        if (err && Object.keys(entries).some((id) => id !== route.id)) return `${err} Nothing was loaded.`;
        if (err) say(err);
      }
      undo = { entries: Object.fromEntries(Object.keys(entries).map((id) => [id, before[id] ?? null])), limit: thresholdKmh === null ? undefined : { thresholdKmh: store.get().thresholdKmh, thresholdIsSample: store.get().thresholdIsSample } };
      if (here) showVariants(here.map((v) => ({ result: null, stale: false, ...v })), active);
      if (thresholdKmh !== null) store.set(ownLimit(thresholdKmh));
      const elsewhere = Object.keys(result.kept).filter((id) => id !== route.id).map((id) => L.shortName(routes[id].name));
      const parts = [result.added && `${result.added} added`, result.replaced && `${result.replaced} replaced`, result.skipped && `${result.skipped} skipped`, refused && `${refused} could not be read`].filter(Boolean);
      say(`Loaded from the file: ${parts.join(', ')}.${elsewhere.length ? ` Plans for ${elsewhere.join(', ')} are there when you choose that route in the top bar.` : ''} Nothing has been simulated yet. Undo works until the next change.`);
      undoBtn.hidden = false;
      return null;
    },
  });
  function showVariants(variants, active) {
    S.variants = variants;
    S.active = Math.min(active, variants.length - 1);
    S.compare = freshCompare();
    S.openNight = null;
    renderAll();
  }
  function undoLoad() {
    if (!undo) return;
    const { entries, limit } = undo;
    if (storage) { const err = L.writeRoutes(storage, entries); if (err) { say(err); return; } }
    forgetUndo();
    if (entries[route.id]) showVariants(entries[route.id].variants, entries[route.id].active);
    if (limit !== undefined) store.set(limit);
    say('The load was undone. Your plans are as they were before it.');
    loadBtn.focus({ preventScroll: true });
  }
  simBtn.addEventListener('click', () => simulate());

  // ---------- itinerary ----------
  const dateInput = el('input', { type: 'date', min: '2000-01-01', max: '2198-12-31' });
  const offsetInput = el('input', { type: 'text', inputmode: 'text', autocomplete: 'off', maxlength: 10, class: 'pl-offset', 'data-key': 'offset' });
  const zoneNote = el('p', { class: 'fine pl-help', 'data-zone-note': '' });
  const conventionBtn = el('button', { type: 'button', class: 'glass-button', hidden: true, 'data-key': 'offset-convention' });
  const firstNightBtn = el('button', { type: 'button', class: 'glass-button', hidden: true, 'data-key': 'first-night',
    onClick: () => edit((p) => L.addNight(p, route, -1), { redraw: renderItinerary, focus: 'night-0-sleep' }) }, 'Add a first night');
  offsetInput.addEventListener('change', () => {
    const raw = offsetInput.value.trim();
    const v = raw === '' ? null : L.parseOffset(raw);
    if (raw !== '' && v === null) { say('The UTC offset needs a form like +05:45 or \u221203:00, between \u221212:00 and +14:00. The earlier value was kept.'); offsetInput.value = Number.isInteger(cur().plan.utcOffsetMinutes) ? L.fmtOffset(cur().plan.utcOffsetMinutes).replace('UTC', '') : ''; return; }
    edit((p) => L.setOffset(p, v));
  });
  conventionBtn.addEventListener('click', () => {
    const c = L.offsetInfo(cur().plan, route, peak).convention;
    if (c) edit((p) => L.setOffset(p, c.minutes), { focus: 'offset' });
  });
  const templateBox = el('div', { class: 'pl-template' });
  const itinBody = el('ol', { class: 'pl-it', 'aria-label': 'Nights' });
  const startFold = fold('Start',
    el('div', { class: 'pl-grid' },
      field('Start date (local date of night 1)', dateInput, { path: 'startDate', cls: 'pl-date' }),
      field('UTC offset of local times', offsetInput, { path: 'utcOffsetMinutes', cls: 'pl-date' })),
    el('p', {}, 'The offset has a form like +05:45. Empty uses the route data\u2019s offset where it states one.'));
  const seasonNote = el('p', { class: 'fine pl-season', 'data-season': '' });
  const templateFold = fold('Placeholders');
  startFold.button.addEventListener('click', () => syncZone());
  let plainZone = true;
  // A missing or assumed offset is said in view; one that is stated is said on the line above.
  const syncZone = () => { zoneNote.hidden = plainZone && startFold.region.hidden; };
  dateInput.addEventListener('change', () => edit((p) => ({ ...p, startDate: dateInput.value })));

  function nightRow(e, i, n) {
    const sleep = el('select', { 'aria-label': `Night ${i + 1} sleeping point`, 'data-path': `itinerary[${i}].sleepWaypointId`, 'data-key': `night-${i}-sleep` },
      !wps.slice(0, -1).some((w) => w.id === e.sleepWaypointId) && el('option', { value: e.sleepWaypointId }, e.sleepWaypointId ? `Not on this route: ${e.sleepWaypointId}` : 'Choose a sleeping point'),
      wps.slice(0, -1).map((w) => el('option', { value: w.id }, wpOption(w))));
    sleep.value = e.sleepWaypointId;
    sleep.addEventListener('change', () => edit((p) => L.setNight(p, route, i, { sleepWaypointId: sleep.value })));
    const high = el('select', { 'aria-label': `Night ${i + 1} high point of the day`, 'data-path': `itinerary[${i}].highWaypointId`, 'data-key': `night-${i}-high` },
      el('option', { value: '' }, 'No higher point'),
      e.highWaypointId && !wps.some((w) => w.id === e.highWaypointId) && el('option', { value: e.highWaypointId }, `Not on this route: ${e.highWaypointId}`),
      wps.map((w) => el('option', { value: w.id }, wpOption(w))));
    high.value = e.highWaypointId ?? '';
    high.addEventListener('change', () => edit((p) => L.setNight(p, route, i, { highWaypointId: high.value || null })));
    const note = el('input', { type: 'text', value: e.note ?? '', maxlength: 160, 'aria-label': `Night ${i + 1} note`, 'data-key': `night-${i}-note` });
    note.addEventListener('change', () => edit((p) => L.setNight(p, route, i, { note: note.value })));
    const act = (key, text, name, disabled, fn, focus) => el('button', {
      type: 'button', class: 'glass-button pl-it__btn', 'aria-label': name, title: name, disabled, 'data-key': `night-${i}-${key}`,
      onClick: () => edit(fn, { redraw: renderItinerary, focus }),
    }, text);
    const open = S.openNight === i;
    const region = el('div', { class: 'pl-night__body', id: `${id}-night-${i}`, hidden: !open },
      el('div', { class: 'pl-night__fields' },
        el('div', { class: 'field pl-night__field' }, el('span', { class: 'fine', 'aria-hidden': 'true' }, 'Sleeping point'), sleep),
        el('div', { class: 'field pl-night__field' }, el('span', { class: 'fine', 'aria-hidden': 'true' }, 'High point of the day'), high),
        el('div', { class: 'field pl-night__field' }, el('span', { class: 'fine', 'aria-hidden': 'true' }, 'Note'), note)),
      el('div', { class: 'pl-night__acts' },
        act('up', '\u2191', `Move night ${i + 1} earlier`, i === 0, (p) => L.moveNight(p, route, i, -1), `night-${i - 1}-up`),
        act('down', '\u2193', `Move night ${i + 1} later`, i === n - 1, (p) => L.moveNight(p, route, i, 1), `night-${i + 1}-down`),
        act('add', '+', `Add a night after night ${i + 1}`, n >= 366, (p) => L.addNight(p, route, i), `night-${i + 1}-sleep`),
        act('remove', '\u00d7', `Remove night ${i + 1}`, n <= 1, (p) => L.removeNight(p, route, i), `night-${Math.min(i, n - 2)}-remove`)));
    return el('li', { class: ['pl-night', open && 'is-open'], 'data-night': i },
      el('button', { type: 'button', class: 'pl-night__line', 'aria-expanded': String(open), 'aria-controls': region.id, 'data-key': `night-${i}-line`, onClick: () => openNight(S.openNight === i ? null : i) },
        el('span', { class: 'pl-night__num' }, el('span', { class: 'pl-sr' }, 'Night '), `${i + 1}`),
        el('span', { class: 'pl-night__date', 'data-date': i }),
        el('span', { class: 'pl-night__place', 'data-place': i }),
        el('span', { class: 'pl-night__flag pl-night__flag--bad', 'data-bad': i, hidden: true }, 'needs attention'),
        el('span', { class: 'pl-night__flag', 'data-summit': i, hidden: true }, 'Summit day')),
      region);
  }

  /** Opens the entries of one night, or none; the others close. */
  function openNight(i) {
    S.openNight = i;
    for (const li of itinBody.children) {
      const on = Number(li.dataset.night) === i;
      li.classList.toggle('is-open', on);
      li.firstElementChild.setAttribute('aria-expanded', String(on));
      li.lastElementChild.hidden = !on;
    }
  }

  function renderItinerary() {
    const plan = cur().plan;
    if (S.openNight !== null && S.openNight >= plan.itinerary.length) S.openNight = null;
    fill(itinBody, plan.itinerary.map((e, i) => nightRow(e, i, plan.itinerary.length)));
  }

  const nightsHow = fold('How the nights are read', el('p', {}, 'One line per night; press one to change it. Each day runs local midnight to midnight and ends at the sleeping point. Set a high point where the day goes above it, and the summit as the high point of the summit day.'));
  fill(itinPanel, templateBox, startFold.button, startFold.region, seasonNote, zoneNote, conventionBtn, itinBody, firstNightBtn, nightsHow.button, nightsHow.region);

  // ---------- summit push ----------
  const daySelect = el('select', {});
  const startInput = el('input', { type: 'time' });
  const turnInput = el('input', { type: 'time' });
  const pushDerived = el('p', { class: 'fine pl-derived' });
  const eveningBtn = toggle('Start the evening before', false, () => {
    const c = L.summitDayOf(cur().plan, route);
    if (c) edit((p) => L.setPush(p, route, { eveningStart: !c.eveningStart }));
  });
  const clearTurnBtn = el('button', { type: 'button', class: 'glass-button', onClick: () => { turnInput.value = ''; edit((p) => L.setPush(p, route, { turnaroundTimeLocal: null })); } }, 'No turnaround time');
  daySelect.addEventListener('change', () => {
    const v = daySelect.value;
    if (v === 'x') return;
    edit((p) => (v === '' ? L.setPush(p, route, null) : L.setPush(p, route, { summitDay: Number(v) })));
  });
  startInput.addEventListener('change', () => edit((p) => L.setPush(p, route, { startTimeLocal: startInput.value })));
  turnInput.addEventListener('change', () => edit((p) => L.setPush(p, route, { turnaroundTimeLocal: turnInput.value || null })));
  const routeNotes = fold('What the route notes say',
    el('p', { class: 'fine pl-help' }, 'As text only, not applied to the plan. Typical start: ', route.summitDay.typicalStart ?? L.NO_SOURCED,
      '; turnaround: ', route.summitDay.turnaround ?? L.NO_SOURCED, '.',
      (route.summitDay.typicalStart || route.summitDay.turnaround) && el('span', { class: 'pl-routeclock' }, ' Clock times in these notes are on whatever clock the source used, which the note may not name and which may not be this plan\u2019s clock. Check before copying one into the plan.')));
  fill(pushPanel,
    el('div', { class: 'pl-grid' },
      field('Summit day', daySelect, { path: 'summitPush.dayIndex', cls: 'pl-wide', help: 'Days whose high point is the summit.' }),
      field('Push start (local time)', startInput, { path: 'summitPush.startTimeLocal' }),
      field('Turnaround (local time)', turnInput, { path: 'summitPush.turnaroundTimeLocal', help: 'Your own figure. Empty means none is set.' })),
    el('div', { class: 'pl-acts' }, eveningBtn, clearTurnBtn),
    pushDerived,
    routeNotes.button, routeNotes.region);

  function syncPush() {
    const plan = cur().plan;
    const sp = plan.summitPush;
    const days = L.summitDays(plan, route);
    const at = L.summitDayOf(plan, route);
    const dayLabel = (d) => `Day ${d + 1}${L.dayDate(plan.startDate, d) ? ` \u00b7 ${L.fmtDateText(L.dayDate(plan.startDate, d), { year: false })}` : ''}`;
    fill(daySelect,
      el('option', { value: '' }, 'No summit push'),
      days.map((d) => el('option', { value: String(d) }, dayLabel(d))),
      sp && !at && el('option', { value: 'x' }, `Day ${sp.dayIndex + 1}: no summit high point on it or the next day`));
    daySelect.value = !sp ? '' : at ? String(at.summitDay) : 'x';
    eveningBtn.setAttribute('aria-pressed', String(Boolean(at?.eveningStart)));
    eveningBtn.disabled = !at || at.summitDay === 0;
    startInput.disabled = turnInput.disabled = clearTurnBtn.disabled = !sp;
    if (document.activeElement !== startInput) startInput.value = L.HHMM_RE.test(sp?.startTimeLocal ?? '') ? sp.startTimeLocal : '';
    if (document.activeElement !== turnInput) turnInput.value = sp?.turnaroundTimeLocal ?? '';
    if (!sp) {
      pushDerived.textContent = days.length ? 'No summit push is entered, so the summit day is not timed.'
        : `No night has ${wpName(summitWp.id)} as its high point. Set it as the high point of a day to add a summit push.`;
    } else if (!at) {
      pushDerived.textContent = `The push is set to start on day ${sp.dayIndex + 1}, but neither that day nor the next has the summit as its high point. Choose a summit day here, or set the summit as a high point in the itinerary.`;
    } else {
      const startDay = at.eveningStart ? at.summitDay - 1 : at.summitDay;
      const date = L.dayDate(plan.startDate, startDay), turn = L.turnaroundOf(plan, route);
      pushDerived.textContent = `The push leaves ${wpName(sp.fromWaypointId)}, the sleeping point of the night before the summit day (taken from the itinerary), at ${sp.startTimeLocal || 'a time not yet entered'}${date ? ` on ${L.fmtDateText(date, { year: false })}` : ''}`
        + `${at.eveningStart ? ', the evening before the summit day' : ''}. ${sp.turnaroundTimeLocal ? `Turnaround ${sp.turnaroundTimeLocal}${turn?.nextDay && turn.date ? ` on ${L.fmtDateText(turn.date, { year: false })}` : ''}, read as the first time the clock shows it after the start.` : 'No turnaround time is set.'}`;
      if (turn?.question) pushDerived.append(' ', el('strong', { 'data-turn-question': '' }, turn.question));
    }
  }

  // ---------- team ----------
  function memberBlock(m, i, n) {
    const legend = el('legend', {}, m.label || `Member ${i + 1}`);
    const name = el('input', { type: 'text', value: m.label ?? '', maxlength: 60, autocomplete: 'off', 'data-key': `member-${i}-name` });
    name.addEventListener('change', () => { legend.textContent = name.value || `Member ${i + 1}`; edit((p) => L.setMember(p, i, { label: name.value })); });
    const home = el('input', { type: 'number', min: 0, max: 6000, step: 1, inputmode: 'numeric', value: m.residenceAltM ?? '' });
    home.addEventListener('change', () => edit((p) => L.setMember(p, i, { residenceAltM: numOrNull(home.value) })));
    const prior = el('select', {},
      !L.PRIOR_ACCLIMATISATION.includes(m.priorAcclimatisation) && el('option', { value: m.priorAcclimatisation }, `Not a known choice: ${m.priorAcclimatisation}`),
      L.PRIOR_ACCLIMATISATION.map((k) => el('option', { value: k }, L.PRIOR_LABELS[k])));
    prior.value = m.priorAcclimatisation;
    prior.addEventListener('change', () => edit((p) => L.setMember(p, i, { priorAcclimatisation: prior.value })));
    const ox = m.oxygen;
    const numField = (text, value, path, onValue, attrs = {}) => {
      const input = el('input', { type: 'number', min: 0, step: 'any', inputmode: 'decimal', value: value ?? '', ...attrs });
      input.addEventListener('change', () => edit((p) => onValue(p, numOrNull(input.value))));
      return field(text, input, { path });
    };
    let oxygenPart = null;
    if (ox) {
      const startSel = el('select', {},
        !wps.some((w) => w.id === ox.startAtWaypointId) && el('option', { value: ox.startAtWaypointId }, `Not on this route: ${ox.startAtWaypointId}`),
        wps.map((w) => el('option', { value: w.id }, wpOption(w))));
      startSel.value = ox.startAtWaypointId;
      startSel.addEventListener('change', () => edit((p) => L.setOxygen(p, i, { startAtWaypointId: startSel.value }, route)));
      oxygenPart = el('div', { class: 'pl-oxygen' },
        el('div', { class: 'pl-grid' },
          ox.bottles.map((b, j) => el('div', { class: 'pl-bottle' },
            numField(`Bottle ${j + 1} (litres of gas)`, b.litres, `team[${i}].oxygen.bottles[${j}].litres`, (p, v) => L.setBottle(p, i, j, v)),
            el('button', {
              type: 'button', class: 'glass-button pl-it__btn', 'aria-label': `Remove bottle ${j + 1} of ${m.label || `member ${i + 1}`}`, title: 'Remove this bottle',
              disabled: ox.bottles.length <= 1, 'data-key': `member-${i}-bottle-${j}-remove`,
              onClick: () => edit((p) => L.removeBottle(p, i, j), { redraw: renderTeam, focus: `member-${i}-addbottle` }),
            }, '\u00d7')))),
        el('button', { type: 'button', class: 'glass-button', 'data-key': `member-${i}-addbottle`, onClick: () => edit((p) => L.addBottle(p, i), { redraw: renderTeam, focus: `member-${i}-addbottle` }) }, 'Add a bottle'),
        el('div', { class: 'pl-grid' },
          numField('Flow while climbing (L/min)', ox.flowLpmClimb, `team[${i}].oxygen.flowLpmClimb`, (p, v) => L.setOxygen(p, i, { flowLpmClimb: v }, route)),
          numField('Flow while sleeping (L/min)', ox.flowLpmSleep, `team[${i}].oxygen.flowLpmSleep`, (p, v) => L.setOxygen(p, i, { flowLpmSleep: v }, route)),
          field('Oxygen used from', startSel, { path: `team[${i}].oxygen.startAtWaypointId`, help: 'Counted at and above this waypoint, on every rotation.' })),
        el('p', { class: 'fine pl-help' }, 'Enter your own bottles and flows: the plan cannot be simulated without them. For scale only, a 4 L cylinder is often given as about 1,200 L of gas (an unverified figure). The place is the highest camp until you change it.'));
    }
    return el('fieldset', { class: 'pl-member' },
      legend,
      el('div', { class: 'pl-grid' },
        field('Name or role', name, { path: `team[${i}].label` }),
        field('Residence altitude (m)', home, { path: `team[${i}].residenceAltM` }),
        field('Acclimatisation background', prior, { path: `team[${i}].priorAcclimatisation`, cls: 'pl-wide', help: 'A coarse three-way choice. The day counts are a tool convention with no source.' })),
      el('div', { class: 'pl-member__acts' },
        toggle('Uses supplemental oxygen', Boolean(ox), () => edit((p) => L.setOxygen(p, i, ox ? null : {}, route), { redraw: renderTeam, focus: `member-${i}-oxygen` }), { 'data-key': `member-${i}-oxygen` }),
        el('button', {
          type: 'button', class: 'glass-button', disabled: n <= 1, 'data-key': `member-${i}-remove`,
          onClick: () => edit((p) => L.removeMember(p, i), { redraw: renderTeam, focus: 'member-add' }),
        }, 'Remove this member')),
      oxygenPart);
  }
  const teamBody = el('div', { class: 'pl-team' });
  fill(teamPanel,
    el('p', { class: 'fine pl-help' }, 'Describe members by role. ', core.simulate.FLAGS.POPULATION_LEVEL),
    teamBody,
    el('button', { type: 'button', class: 'glass-button', 'data-key': 'member-add', onClick: () => edit((p) => L.addMember(p), { redraw: renderTeam, focus: `member-${cur().plan.team.length}-name` }) }, 'Add a member'));
  function renderTeam() {
    const team = cur().plan.team;
    fill(teamBody, team.map((m, i) => memberBlock(m, i, team.length)));
  }

  // ---------- wind limit and forecast ----------
  const windInput = el('input', { type: 'number', min: 0, step: 1, inputmode: 'decimal' });
  const windNote = el('p', { class: 'fine pl-help' });
  const forecastNote = el('p', { class: 'fine pl-derived' });
  const alignBtn = el('button', { type: 'button', class: 'glass-button' });
  let alignTo = null;
  windInput.addEventListener('change', () => {
    const v = numOrNull(windInput.value);
    if (windInput.value.trim() === '' && !windInput.validity.badInput) store.set(ownLimit(null)); // left empty: no limit, and it stays so
    else if (v !== null && v >= 0) store.set(ownLimit(v));
    else { windInput.value = store.get().thresholdKmh ?? ''; say('The wind limit needs a number of 0 or more. The earlier value was kept.'); }
  });
  alignBtn.addEventListener('click', () => { if (alignTo) edit((p) => ({ ...p, startDate: alignTo })); });
  fill(windPanel,
    field('Wind limit (km/h)', windInput, { path: 'thresholdKmh', help: 'Your own figure, shared with the Live and Weather views. Leave it empty for none. No authoritative limit exists.' }),
    windNote, forecastNote, alignBtn);
  function syncWind() {
    const st = store.get();
    const plan = cur().plan;
    if (document.activeElement !== windInput) windInput.value = isNum(st.thresholdKmh) ? st.thresholdKmh : '';
    const limit = limitOf(st);
    windNote.textContent = limit.kmh === null ? NO_LIMIT : limit.sample ? `The ${fmtNum(limit.kmh)} km/h shown is a sample value. ${SAMPLE_LIMIT}` : '';
    windNote.hidden = !windNote.textContent;
    let a = L.forecastAlignment(plan, route, st.weatherSeries), upTo = a?.toTurnaround ? 'the turnaround' : 'the end of the summit day';
    // Once the plan can be run, the hours are those of the run, so that this line and the results never differ.
    const out = a?.summitDate ? L.runPlan(plan, { route, peak, weatherSeries: st.weatherSeries }) : null, w = out?.ok ? out.result.summitDay?.weather : null;
    if (w) { a = { ...a, coverage: w.coverage, ...w.windHours, pushFrom: w.interval.start, pushTo: w.interval.end }; upTo = w.interval.basis.replace(/^push start to /, ''); }
    alignTo = null;
    if (!a) {
      forecastNote.textContent = 'No forecast is loaded, so the simulation shows no wind over the push. A forecast can be loaded in the Weather view.';
    } else {
      const span = `${L.fmtStamp({ local: a.startLocal })} to ${L.fmtStamp({ local: a.endLocal })} ${a.startLocal.slice(0, 4)}`;
      const age = forecastAge(st.weatherSeries, Date.now());
      fill(forecastNote,
        a.sample && sampleChip(), a.sample && ' ',
        `The loaded forecast runs from ${span}, local time. `,
        a.summitDate === null ? 'The plan has no summit push to set against it.'
          : a.coverage === 'none' ? `The plan\u2019s summit day, ${L.fmtDateText(a.summitDate)}, is outside its data, so no wind is shown over the push.`
            : `For the push, ${L.fmtStamp(a.pushFrom)} to ${L.fmtStamp(a.pushTo)} (to ${upTo}), it has ${a.coverage === 'full' ? 'wind for every hour' : hoursKnownText('wind', a)}.`,
        age && ` The forecast was ${age.text}.`, age?.warning && el('strong', {}, ` ${age.warning}`), age?.why && ` ${age.why}`);
      if (a.summitDate !== null && a.coverage !== 'full' && a.alignedStartDate && a.alignedStartDate !== plan.startDate) alignTo = a.alignedStartDate;
    }
    alignBtn.hidden = !alignTo;
    if (alignTo) alignBtn.textContent = `Move the start date to ${L.fmtDateText(alignTo)} so the summit day meets the forecast`;
  }

  // ---------- optional assumptions ----------
  const optBody = el('div', { class: 'pl-opt' });
  fill(optPanel,
    el('p', { class: 'fine pl-help' }, 'Both are off unless you turn them on. They are your own assumptions, not sourced figures, and results that use them say so.'),
    optBody);
  function renderOptions() {
    const o = cur().plan.options ?? {};
    const rate = o.assumedVerticalRateMPerHour ?? null;
    const pace = o.paceScaling ?? null;
    const pair = (obj, key) => (obj && obj[key] && typeof obj[key] === 'object' ? obj[key] : { min: null, max: null });
    const num = (text, value, path, apply) => {
      const input = el('input', { type: 'number', min: 0, step: 'any', inputmode: 'decimal', value: value ?? '' });
      input.addEventListener('change', () => edit((p) => apply(p, numOrNull(input.value))));
      return field(text, input, { path });
    };
    const setRate = (dir, end) => (p, v) => {
      const r = p.options?.assumedVerticalRateMPerHour ?? {};
      return L.setOption(p, 'assumedVerticalRateMPerHour', { up: pair(r, 'up'), down: pair(r, 'down'), [dir]: { ...pair(r, dir), [end]: v } });
    };
    const setPace = (key, end) => (p, v) => {
      const cur2 = { ...(p.options?.paceScaling ?? {}) };
      const next = { ...pair(cur2, key), [end]: v };
      if (next.min === null && next.max === null) delete cur2[key]; else cur2[key] = next;
      return L.setOption(p, 'paceScaling', cur2);
    };
    fill(optBody,
      toggle('Fill legs without a sourced duration from a vertical rate', Boolean(rate),
        () => edit((p) => L.setOption(p, 'assumedVerticalRateMPerHour', rate ? null : { up: { min: null, max: null }, down: { min: null, max: null } }), { redraw: renderOptions, focus: 'opt-rate' }),
        { 'data-key': 'opt-rate' }),
      rate && el('div', { class: 'pl-grid' },
        num('Up, slowest (m per hour)', pair(rate, 'up').min, 'options.assumedVerticalRateMPerHour.up', setRate('up', 'min')),
        num('Up, fastest (m per hour)', pair(rate, 'up').max, 'options.assumedVerticalRateMPerHour.up', setRate('up', 'max')),
        num('Down, slowest (m per hour)', pair(rate, 'down').min, 'options.assumedVerticalRateMPerHour.down', setRate('down', 'min')),
        num('Down, fastest (m per hour)', pair(rate, 'down').max, 'options.assumedVerticalRateMPerHour.down', setRate('down', 'max'))),
      rate && el('p', { class: 'fine pl-help' }, core.simulate.FLAGS.ASSUMED_VERTICAL_RATE),
      toggle('Scale leg durations by your own factors', Boolean(pace),
        () => edit((p) => L.setOption(p, 'paceScaling', pace ? null : {}), { redraw: renderOptions, focus: 'opt-pace' }),
        { 'data-key': 'opt-pace' }),
      pace && el('div', { class: 'pl-grid' },
        num('Ascent factor, low', pair(pace, 'ascentFactor').min, 'options.paceScaling.ascentFactor', setPace('ascentFactor', 'min')),
        num('Ascent factor, high', pair(pace, 'ascentFactor').max, 'options.paceScaling.ascentFactor', setPace('ascentFactor', 'max')),
        num('Descent factor, low', pair(pace, 'descentFactor').min, 'options.paceScaling.descentFactor', setPace('descentFactor', 'min')),
        num('Descent factor, high', pair(pace, 'descentFactor').max, 'options.paceScaling.descentFactor', setPace('descentFactor', 'max'))),
      pace && el('p', { class: 'fine pl-help' }, core.simulate.FLAGS.PACE_SCALING));
  }

  /** Opens the part of the form a problem is about and puts focus on the entry. */
  function goProblem(path) {
    const all = [...root.querySelectorAll('[data-path]')];
    const at = all.find((n) => n.dataset.path === path) ?? all.find((n) => n.dataset.path.startsWith(path) || path.startsWith(n.dataset.path));
    const night = /^itinerary\[(\d+)\]/.exec(path);
    const part = at?.closest('[data-pane]')?.dataset.pane ?? (/^team/.test(path) ? 'team' : /^options/.test(path) ? 'options' : /^summitPush/.test(path) ? 'push' : 'nights');
    editSeg.show(part);
    if (night) openNight(Number(night[1]));
    if (at && startFold.region.contains(at)) { startFold.region.hidden = false; startFold.button.setAttribute('aria-expanded', 'true'); syncZone(); }
    at?.focus();
  }

  // The date against the season the route data lists: a fact about two dates, never advice.
  function syncSeason(plan) {
    const placeholder = plan.template?.startDate && plan.startDate === plan.template.startDate;
    const c = L.summitDayOf(plan, route), date = L.dayDate(plan.startDate, c ? c.summitDay : plan.itinerary.length - 1);
    const outside = outsideText(route, date);
    seasonNote.dataset.season = outside ? 'outside' : placeholder ? 'placeholder' : '';
    seasonNote.hidden = !outside && !placeholder;
    seasonNote.textContent = outside ? `${c ? 'Summit day' : 'Last night'} ${L.fmtDateText(date)}: ${outside.charAt(0).toLowerCase()}${outside.slice(1)}.`
      : placeholder ? `Placeholder date: summit day ${L.fmtDateText(date)}, inside the listed season, ${seasonOf(route).text}.` : '';
  }

  // ---------- derived parts of the form ----------
  function refresh() {
    const v = cur();
    const plan = v.plan;
    if (document.activeElement !== dateInput) dateInput.value = L.dayDate(plan.startDate, 0) ? plan.startDate : '';
    const zone = L.offsetInfo(plan, route, peak);
    if (document.activeElement !== offsetInput) offsetInput.value = Number.isInteger(plan.utcOffsetMinutes) ? L.fmtOffset(plan.utcOffsetMinutes).replace('UTC', '') : '';
    offsetInput.placeholder = zone.routeStated !== null ? L.fmtOffset(zone.routeStated).replace('UTC', '') : 'none stated';
    zoneNote.textContent = zone.text;
    zoneNote.dataset.source = zone.source;
    plainZone = zone.routeStated !== null && zone.minutes === zone.routeStated;
    startFold.button.querySelector('span').textContent = `Starts ${L.dayDate(plan.startDate, 0) ? L.fmtDateText(plan.startDate) : 'on no date yet'} \u00b7 ${zone.source === 'none' ? 'no UTC offset' : L.fmtOffset(zone.minutes)}`;
    syncZone();
    syncSeason(plan);
    conventionBtn.hidden = !(zone.source === 'none' && zone.convention);
    if (zone.convention) conventionBtn.textContent = `Use ${L.fmtOffset(zone.convention.minutes)}, the top bar\u2019s clock convention for this peak (${zone.convention.label}; not a sourced figure)`;
    firstNightBtn.hidden = plan.itinerary.length > 0;
    const top = summitWp.id;
    plan.itinerary.forEach((e, i) => {
      const d = itinBody.querySelector(`[data-date="${i}"]`);
      const date = L.dayDate(plan.startDate, i);
      if (d) d.textContent = date ? L.fmtDateText(date, { year: false }) : 'no date';
      const c = itinBody.querySelector(`[data-summit="${i}"]`);
      if (c) c.hidden = e.highWaypointId !== top;
      const p = itinBody.querySelector(`[data-place="${i}"]`);
      if (p) fill(p, wpName(e.sleepWaypointId), e.highWaypointId && e.highWaypointId !== top && e.highWaypointId !== e.sleepWaypointId && el('span', { class: 'pl-night__high' }, `, up to ${wpName(e.highWaypointId)}`), e.note && !/^template:/i.test(e.note) && el('span', { class: 'pl-night__high' }, ` \u00b7 ${e.note}`));
    });
    const open = L.openPlaceholders(plan, route);
    const t = plan.template;
    templateBox.hidden = !t;
    if (t) {
      const words = t.isTemplate ? (t.label ?? 'Template itinerary. A starting point to edit, not a recommendation.').replace(/^Template itinerary\.\s*/, '') : 'The itinerary has been edited since the template was made.';
      templateFold.button.querySelector('span').textContent = `${open.length} entr${open.length === 1 ? 'y is a placeholder' : 'ies are placeholders'}`;
      templateFold.button.hidden = !open.length;
      if (!open.length) { templateFold.region.hidden = true; templateFold.button.setAttribute('aria-expanded', 'false'); }
      fill(templateFold.region, el('ul', { class: 'pl-list pl-template__list' }, open.map((x) => el('li', {}, x))), t.isTemplate && t.convention ? el('p', {}, t.convention) : null);
      fill(templateBox,
        el('p', { class: 'fine pl-template__head' }, el('span', { class: 'glass-label-safety' }, t.isTemplate ? 'Template itinerary' : 'Started from a template'), ' ', words),
        templateFold.button, templateFold.region);
    }
    syncPush();
    syncWind();

    const problems = L.describeProblems(L.planForRun(plan, store.get()), route);
    for (const n of root.querySelectorAll('[aria-invalid]')) n.removeAttribute('aria-invalid');
    for (const p of problems) {
      for (const n of root.querySelectorAll('[data-path]')) if (n.dataset.path === p.path) n.setAttribute('aria-invalid', 'true');
    }
    for (const n of itinBody.querySelectorAll('[data-bad]')) n.hidden = !problems.some((p) => p.path.startsWith(`itinerary[${n.dataset.bad}]`));
    checkPanel.hidden = !problems.length;
    fill(checkPanel,
      el('h2', { class: 'fl-h', id: `${id}-check-h` }, `${problems.length} entr${problems.length === 1 ? 'y stops' : 'ies stop'} the plan from being simulated`),
      el('ul', { class: 'pl-problems' }, problems.map((p) => el('li', {}, el('button', { type: 'button', class: 'pl-goto', onClick: () => goProblem(p.path) }, el('strong', {}, `${p.where}: `), sentence(p.message))))));
    checkLine.textContent = problems.length
      ? `${problems.length} entr${problems.length === 1 ? 'y needs' : 'ies need'} attention, listed below.`
      : 'The entries can be simulated. Form check only.';
    renderBar();
  }

  // ---------- results ----------
  /**
   * The qualifiers of a block of figures, under it. In view: statements, notes, and the flags
   * named in seen. The tiers and the other assumptions open with "How this is worked out".
   */
  function qualifiers(result, { statements = [], tiers = [], seen = [], flags = [], notes = [] } = {}) {
    const inView = L.flagTexts(result, seen);
    const rest = L.flagTexts(result, flags.filter((x) => !seen.includes(x)));
    const tierList = L.tierRows(result, tiers);
    const numbers = [...new Set(tierList.map((t) => t.tier))].sort();
    const how = tierList.length || rest.length ? fold(`How this is worked out${numbers.length ? ` \u00b7 tier${numbers.length > 1 ? 's' : ''} ${numbers.join(', ')}` : ''}`,
      tierList.length ? el('ul', { class: 'pl-list pl-q__tiers' }, tierList.map((t) => el('li', {}, el('strong', {}, `Tier ${t.tier}. `), `${t.words.replace(/^Tier \d: /, '')}. ${sentence(t.basis)}`))) : null,
      rest.length ? el('ul', { class: 'pl-list pl-q__flags' }, rest.map((f) => el('li', {}, f.text))) : null) : null;
    return el('aside', { class: 'pl-q', 'aria-label': 'What qualifies these figures' },
      statements.map((s) => el('p', { class: 'pl-q__statement' }, s)),
      notes.map((s) => el('p', { class: 'pl-q__note' }, s)),
      inView.length ? el('ul', { class: 'pl-list pl-q__flags pl-q__seen' }, inView.map((f) => el('li', {}, f.text))) : null,
      how?.button, how?.region);
  }
  const section = (hid, title, main, aside, cls = null) => el('section', { class: ['pl-section', cls], 'aria-labelledby': hid },
    el('h2', { class: 'fl-h', id: hid }, title), main, aside);
  const fact = (name, value, note = null) => el('div', { class: 'pl-fact' }, el('dt', {}, name),
    el('dd', {}, el('span', { class: value === L.NO_SOURCED || value === L.NOT_WORKED_OUT ? 'nodata' : 'num' }, value), note && el('span', { class: 'fine pl-sub' }, note)));

  function drawAltitudeChart(result) {
    const g = L.altitudeChart(result, { width: 340, height: 270, padLeft: 44, padRight: 6, padTop: 18 });
    const node = svg('svg', { class: 'pl-chart', viewBox: `0 0 ${g.width} ${g.height}`, role: 'img', 'aria-label': g.summary });
    for (const t of g.yTicks) {
      node.append(
        svg('line', { x1: g.plot.left, x2: g.plot.right, y1: t.y, y2: t.y, class: 'pl-chart__grid' }),
        svg('text', { x: g.plot.left - 6, y: t.y + 4, 'text-anchor': 'end', class: 'pl-chart__text' }, fmtNum(t.altM)));
    }
    node.append(svg('path', { d: g.sleepLine, class: 'pl-chart__sleepline' }));
    for (const d of g.days) {
      const x = d.cx - g.barW / 2;
      if (d.sleep.none) {
        node.append(svg('text', { x: d.cx, y: g.plot.bottom - 6, 'text-anchor': 'middle', class: 'pl-chart__text', 'data-no-height': d.index + 1 }, '?',
          svg('title', {}, `Night ${d.index + 1}: sleeping at ${d.sleep.name}, ${NO_HEIGHT}`)));
      }
      if (d.high && !d.high.none) {
        if (!d.sleep.none) node.append(svg('line', { x1: d.cx, x2: d.cx, y1: d.sleep.yTypical, y2: d.high.yTypical, class: 'pl-chart__stem' }));
        node.append(
          svg('rect', { x, y: d.high.yTop - 1.5, width: g.barW, height: Math.max(3, d.high.yBottom - d.high.yTop + 3), class: 'pl-chart__high' },
            svg('title', {}, `Day ${d.index + 1}: high point ${d.high.name}, ${fmtNum(d.high.min)}\u2013${fmtNum(d.high.max)} m listed`)));
      }
      if (!d.sleep.none) node.append(
        svg('rect', { x, y: d.sleep.yTop - 1.5, width: g.barW, height: Math.max(3, d.sleep.yBottom - d.sleep.yTop + 3), class: 'pl-chart__sleep' },
          svg('title', {}, `Night ${d.index + 1}: sleeping at ${d.sleep.name}, ${fmtNum(d.sleep.min)}\u2013${fmtNum(d.sleep.max)} m listed`)),
        svg('line', { x1: x - 2, x2: x + g.barW + 2, y1: d.sleep.yTypical, y2: d.sleep.yTypical, class: 'pl-chart__typical' }));
      if (d.isSummitDay) node.append(svg('text', { x: Math.min(d.cx, g.plot.right - 34), y: g.plot.top - 4, 'text-anchor': 'middle', class: 'pl-chart__text pl-chart__text--strong' }, 'summit day'));
    }
    for (const l of g.lines) {
      node.append(
        svg('line', { x1: g.plot.left, x2: g.plot.right, y1: l.y, y2: l.y, class: 'pl-chart__line' }),
        svg('rect', { x: g.plot.left + 3, y: l.y - 20, width: 58, height: 18, class: 'pl-chart__back' }),
        svg('text', { x: g.plot.left + 6, y: l.y - 8, class: 'pl-chart__text pl-chart__text--strong' }, l.label));
    }
    for (const t of g.xTicks) node.append(svg('text', { x: t.x, y: g.plot.bottom + 15, 'text-anchor': 'middle', class: 'pl-chart__text' }, t.label));
    node.append(
      svg('text', { x: (g.plot.left + g.plot.right) / 2, y: g.height - 3, 'text-anchor': 'middle', class: 'pl-chart__text' }, 'Day of the plan'),
      svg('text', { x: g.plot.left, y: g.plot.top - 6, class: 'pl-chart__text' }, 'altitude, m'));
    return node;
  }

  /** A line per night with its listed ranges; a finding is a prompt for review and stands under its night. */
  function nightsList(result) {
    const rows = L.nightRows(result);
    const found = rows.filter((r) => r.findings.length).length;
    const open = rows.filter((r) => r.notJudged);
    return [
      el('p', { class: 'pl-lead' }, found ? `${found} of ${rows.length} nights ${found === 1 ? 'has a finding' : 'have findings'} from the ascent rules. Findings are prompts for review, not verdicts.`
        : `No finding from the ascent rules on ${rows.length} nights. That is a check of the rules named here only.`),
      open.length ? el('p', { class: 'pl-lead', 'data-not-judged': open.length }, `${open.length} of ${rows.length} nights cannot be judged, or not in full, because no height is given for a camp: night${open.length > 1 ? 's' : ''} ${open.map((r) => r.night).join(', ')}. They are not nights without a finding.`) : null,
      el('ol', { class: 'pl-nights' }, rows.map((r) => el('li', { 'data-night': r.index, class: r.findings.length ? 'has-finding' : null },
        el('span', { class: 'pl-nights__n' }, el('span', { class: 'pl-sr' }, 'Night '), `${r.night}`),
        el('span', { class: 'pl-nights__date' }, L.fmtDateText(r.date, { year: false })),
        el('span', { class: 'pl-nights__gain' }, r.gainText),
        el('span', { class: 'pl-nights__where' }, r.sleepName, el('span', { class: 'pl-dim' }, ` ${r.sleepAlt}`),
          r.isSummitDay && el('span', { class: 'pl-nights__summit' }, 'Summit day'),
          r.highName && el('span', { class: 'pl-nights__high' }, `High point ${r.highName} `, el('span', { class: 'pl-dim' }, r.highAlt))),
        r.findings.map((f) => el('p', { class: 'pl-finding' }, el('span', { class: 'glass-label-safety' }, 'Finding'), ' ', el('strong', {}, `${f.who}: `), f.detail)),
        r.notJudged && el('p', { class: 'pl-finding' }, el('strong', {}, 'Not judged. '), r.notJudged),
        r.unchecked.map((u) => el('p', { class: 'pl-finding' }, el('strong', {}, `Not checked. ${u.who}: `), sentence(u.reason))),
        r.overruns && el('p', { class: 'pl-finding' }, r.overruns))))];
  }

  function memberCard(m, result) {
    const w = 340;
    const stamp = (iso) => (iso ? L.fmtStamp({ local: new Date(Date.parse(iso) + result.utcOffsetMinutes * 60000).toISOString() }) : null);
    const o = m.oxygen;
    // A running figure that a camp without a height leaves unknown is not a figure without a source.
    const end = (r, opts) => (!r && m.runningNote ? L.NOT_WORKED_OUT : L.rangeText(r, opts));
    const since = m.runningNote ? m.runningNote.replace(/^not worked out /, '') : null;
    return el('article', { class: 'pl-card', 'data-member': m.memberId },
      el('h3', { class: 'fl-h' }, m.label),
      el('p', { class: 'fine pl-sub' }, m.priorText),
      el('dl', { class: 'pl-facts' },
        fact('Modelled acclimatised altitude at the end', end(m.acclimatisedEnd, { unit: 'm' }), m.acclimatisedEnd ? 'unvalidated above about 5,500 m' : since),
        fact('Hours above 8,000 m in the plan', end(m.hoursAbove8000, { unit: 'h', digits: 1 }), !m.hoursAbove8000 ? since : `envelope of three runs, not a statistical interval${m.exposureNote ? `; ${m.exposureNote}` : ''}`),
        fact('Hours above 5,500 m in the plan', end(m.hoursAbove5500, { unit: 'h', digits: 0 }), !m.hoursAbove5500 ? since : m.exposureNote),
        fact('Ascent-rule findings', `${m.breachCount}`, `${m.wmsBreachCount} against the WMS rule${m.uncheckedCount ? `; ${m.uncheckedCount} night${m.uncheckedCount > 1 ? 's' : ''} not checked, or not in full` : ''}. Prompts for review, listed under Nights.`),
        o && fact('Oxygen carried', `${fmtNum(o.litresTotal)} L`, `${o.bottles} bottle${o.bottles === 1 ? '' : 's'}; ${fmtNum(o.flowLpmClimb, 1)} L/min climbing, ${fmtNum(o.flowLpmSleep, 1)} L/min sleeping, from ${wpName(o.startAtWaypointId)}`),
        o && !o.flowEntered && fact('Oxygen remaining at the end', L.NOT_WORKED_OUT, 'no oxygen flow is entered for this member'),
        o && o.flowEntered && fact('Oxygen remaining at the end', L.rangeText(o.remainingEnd, { unit: 'L' }),
          o.upperBoundOnly ? 'An upper bound only: a leg on oxygen has no sourced duration, so its use cannot be computed.' : 'low end: longest durations less a 10 % allowance; high end: shortest durations, ideal arithmetic'),
        o && o.flowEntered && (o.depletedEarliest || o.depletedLatest) && fact('Supply runs out',
          o.depletedEarliest && o.depletedLatest
            ? (o.depletedEarliest === o.depletedLatest ? `${stamp(o.depletedEarliest)} (one time: the runs do not differ)` : `${stamp(o.depletedEarliest)} to ${stamp(o.depletedLatest)}`)
            : `in some runs only: ${stamp(o.depletedEarliest ?? o.depletedLatest)}`,
          `by the arithmetic of the use convention; earliest: longest durations and the supply less a 10 % allowance, latest: shortest durations, ideal arithmetic${o.upperBoundOnly ? '. A leg on oxygen has no sourced duration, so use on it is not counted and these times are late-side' : ''}`)),
      el('figure', { class: 'pl-fig' },
        bandChart({
          timesMs: m.series.timesMs, median: m.series.acclimatised.expected, min: m.series.acclimatised.min, max: m.series.acclimatised.max,
          threshold: { value: 5500, label: '5,500 m: unvalidated above' }, yMax: 9000, width: w, height: 130, tone: 'accent',
          ariaLabel: `Modelled acclimatised altitude of ${m.label} at the end of each day, as a range. ${m.acclimatisedEnd ? `It ends at ${L.rangeText(m.acclimatisedEnd, { unit: 'm' })}.` : `It is ${m.runningNote}.`}`,
        }),
        el('figcaption', { class: 'fine pl-sub' }, 'Modelled acclimatised altitude at the end of each day, 0 to 9,000 m. Band: the range across the three runs and the slow and fast responder assumptions. Line: the midpoint run.', m.runningNote && !m.acclimatisedEnd ? ` It stops where it is ${m.runningNote}.` : null)),
      o && o.flowEntered && el('figure', { class: 'pl-fig' },
        bandChart({
          timesMs: m.series.timesMs, median: m.series.oxygen.expected, min: m.series.oxygen.min, max: m.series.oxygen.max,
          yMax: Math.max(1, o.litresTotal), width: w, height: 110, tone: 'weather',
          ariaLabel: `Oxygen remaining for ${m.label} at the end of each day, as a range. It ends at ${L.rangeText(o.remainingEnd, { unit: 'L' })}.`,
        }),
        el('figcaption', { class: 'fine pl-sub' }, `Oxygen remaining at the end of each day, 0 to ${fmtNum(o.litresTotal)} L. Where the band stops, only an upper bound is known.`)));
  }

  function weatherBlock(sm, utcOffset) {
    const w = sm.weather;
    const series = cur().series ?? store.get().weatherSeries; // the one this result was worked out from
    const sampleSeries = series?.sample === true || series?.meta?.sample === true;
    const age = forecastAge(series, Date.now());
    if (!w) return el('p', {}, 'No forecast was loaded when this was simulated, so no wind is shown over the push.');
    const head = el('p', { class: 'pl-wx__head' }, sampleSeries && sampleChip(), sampleSeries && ' ',
      `Model output at ${fmtNum(w.altM)} m from ${L.fmtStamp(w.interval.start)} to ${L.fmtStamp(w.interval.end)}. Interval: ${w.interval.basis}. Models: ${w.models.join(', ') || 'none'}.`, age && ` The forecast was ${age.text}.`, age?.warning && el('strong', {}, ` ${age.warning}`), age?.why && ` ${age.why}`);
    if (w.coverage === 'none') {
      return [head, el('p', { class: 'pl-wx__none' }, 'No data: the loaded forecast has no wind for any hour of that interval. The forecast and the plan\u2019s dates do not meet; the Wind part of the plan shows both.')];
    }
    const fb = w.frostbiteTimeBand;
    const cw = w.candidateWindows;
    const yes = (v) => (v === null ? 'not known' : v ? 'yes' : 'no');
    return [head,
      w.modelsWithGaps.length > 0 && el('p', { class: 'pl-wx__none' }, `Not from every model: ${w.modelsWithGaps.map(modelName).join(', ')} ${w.modelsWithGaps.length > 1 ? 'have' : 'has'} no wind for some or all of these hours, and the figures there rest on the others.`),
      w.coverage === 'partial' && el('p', { class: 'pl-wx__none', 'data-wind-hours': '' }, el('strong', {}, sentence(hoursKnownText('Wind', w.windHours))), ` Known: ${w.windHours.known.map((k) => `${L.fmtStamp(k.from)} to ${L.fmtStamp(k.to)}`).join('; ') || 'single hours only'}.`),
      el('dl', { class: 'pl-facts' },
        el('div', { class: 'pl-fact' }, el('dt', {}, w.coverage === 'partial' ? 'Wind over the push, where known' : w.modelsWithGaps.length ? 'Wind over the push, models with data' : 'Wind over the push, all models'), el('dd', {}, el('span', { class: 'num' }, w.windKmh ? `${fmtNum(w.windKmh.min)}\u2013${fmtNum(w.windKmh.max)} km/h` : L.NO_SOURCED),
          w.windKmh && el('span', { class: 'fine pl-sub' }, `model median ${fmtNum(w.windKmh.medianMin)}\u2013${fmtNum(w.windKmh.medianMax)} km/h; free-air values, ridge gusts can be higher${w.coverage === 'partial' ? `; ${hoursKnownText('wind', w.windHours)}` : ''}`))),
        el('div', { class: 'pl-fact' }, el('dt', {}, 'Temperature'), el('dd', {}, el('span', { class: 'num' }, w.tempC ? `${fmtNum(w.tempC.min)} to ${fmtNum(w.tempC.max)} \u00b0C` : 'No data'),
          w.tempC && w.temperatureHours.knownHours < w.temperatureHours.totalHours && el('span', { class: 'fine pl-sub' }, hoursKnownText('temperature', w.temperatureHours)),
          w.modelsWithTempGaps.length > 0 && w.modelsWithTempGaps.join() !== w.modelsWithGaps.join() && el('span', { class: 'fine pl-sub' }, `not from every model: ${w.modelsWithTempGaps.map(modelName).join(', ')} ${w.modelsWithTempGaps.length > 1 ? 'have' : 'has'} no temperature for some or all of these hours`))),
        el('div', { class: 'pl-fact' }, el('dt', {}, 'Wind chill (sea-level index)'), el('dd', {}, el('span', { class: 'num' }, w.windChillC ? `${fmtNum(w.windChillC.min)} to ${fmtNum(w.windChillC.max)} \u00b0C` : 'No data'),
          fb && el('span', { class: 'fine pl-sub' }, `frostbite time band for exposed skin: ${fb.atColdest.band.replace(/-/g, ' ')} at the coldest, ${fb.atMildest.band.replace(/-/g, ' ')} at the mildest`))),
        w.atExpectedArrival && el('div', { class: 'pl-fact' }, el('dt', {}, 'At the expected summit arrival'), el('dd', {},
          el('span', { class: 'num' }, w.atExpectedArrival.windKmh ? `${fmtNum(w.atExpectedArrival.windKmh.min)}\u2013${fmtNum(w.atExpectedArrival.windKmh.max)} km/h` : L.NO_SOURCED),
          el('span', { class: 'fine pl-sub' }, `for ${L.fmtStamp(w.atExpectedArrival.seriesTime)}, the nearest forecast hour`),
          w.atExpectedArrival.missingModels.length > 0 && el('span', { class: 'fine pl-sub' }, fewerText(w.atExpectedArrival.missingModels, w.atExpectedArrival.modelTotal, L.fmtStamp(w.atExpectedArrival.seriesTime))))),
        w.noArrivalFigure && el('div', { class: 'pl-fact' }, el('dt', {}, 'At the expected summit arrival'), el('dd', {}, el('span', { class: 'nodata' }, 'No data'), el('span', { class: 'fine pl-sub' }, w.noArrivalFigure)))),
      cw ? el('div', { class: 'pl-wx__windows' },
        el('p', {}, `${cw.thresholdSource === 'user input' ? `Your limit ${fmtNum(cw.thresholdKmh)} km/h (your own input)` : `Sample limit ${fmtNum(cw.thresholdKmh)} km/h (not yours)`}: ${cw.windows.length} candidate window${cw.windows.length === 1 ? '' : 's'} in the series, ${cw.windows.filter((x) => x.overlapsPush).length} overlapping the push interval.`),
        silentText({ dropouts: cw.dropouts, absentModels: cw.absentModels }, (ms) => L.fmtStamp({ local: new Date(ms + utcOffset * 60000).toISOString() })).map((t) => el('p', { class: 'pl-wx__none' }, el('strong', {}, t))),
        cw.windows.length ? el('ul', {}, cw.windows.map((x) => el('li', {},
          `Candidate window ${L.fmtStamp(x.start)} to ${L.fmtStamp(x.end)} (${fmtNum(x.hours)} h): overlaps the push interval for ${fmtNum(x.overlapHours, 1)} h; covers the whole interval: ${yes(x.coversWholeInterval)}; contains the expected summit arrival: ${yes(x.containsExpectedSummitArrival)}.`,
          x.modelAgreement?.components?.minModels < 2 && ` ${fewModelsText(1)}`,
          x.modelAgreement?.level ? ` Model agreement ${x.modelAgreement.level}: ${(x.modelAgreement.reasons ?? []).join('; ')}.` : ''))) : null,
        el('p', { class: 'fine pl-sub' }, w.candidateWindowsNote, ' Agreement between models is not confidence that a window will occur.'),
        cw.caveats?.length ? limitsDetails(`Caveats on candidate windows (${cw.caveats.length})`, cw.caveats) : null)
        : el('p', { class: 'fine pl-sub' }, w.candidateWindowsNote)];
  }

  function summitSection(result) {
    const sm = L.summitModel(result, route);
    const hid = `${id}-summit-h`;
    if (!sm) return section(hid, 'Summit day', el('p', {}, 'No summit push is entered, so the summit day is not timed.'), null);
    const sd = result.summitDay;
    const utcOnly = result.utcOffsetSource === 'assumed-utc';
    const h1 = (v) => `${v} h`;
    const partWords = { ascent: 'Up', descent: 'Down', 'ascent-total': 'Ascent total', 'descent-total': 'Descent total' };
    // Two rows a leg: how long, and when it would be reached. The columns are the ends and the midpoint.
    const table = el('table', { class: 't pl-legs' },
      el('thead', {}, el('tr', {}, ['Leg, and time of arrival', 'Shortest', 'Expected', 'Longest'].map((h) => el('th', { scope: 'col' }, h)))),
      sm.rows.map((r) => el('tbody', { class: r.part.endsWith('total') ? 'is-total' : null, 'data-leg': r.key },
        el('tr', {},
          el('th', { scope: 'rowgroup', rowspan: r.arrival ? 2 : 1 }, el('span', { class: 'pl-dim' }, `${partWords[r.part]} \u00b7 `), `${r.from} to ${r.to}`, r.known && el('span', { class: 'fine pl-sub' }, r.source,
            !r.arrival && r.part === 'ascent' && '; no arrival time, a duration before it is missing')),
          !r.known ? el('td', { colspan: 3, class: 'pl-legs__none' }, el('span', { class: 'nodata' }, L.NO_SOURCED))
            : r.hours.single ? el('td', { colspan: 3, class: 'pl-legs__single', 'data-single': '' }, h1(r.hours.expected), el('span', { class: 'fine pl-sub' }, L.SINGLE_FIGURE))
              : [el('td', {}, h1(r.hours.min)), el('td', {}, h1(r.hours.expected)), el('td', {}, h1(r.hours.max))]),
        r.arrival && el('tr', { class: 'pl-legs__arr' }, r.arrival.single
          ? el('td', { colspan: 3, class: 'pl-legs__single', 'data-single': '' }, r.arrival.expected, el('span', { class: 'fine pl-sub' }, L.SINGLE_FIGURE))
          : [el('td', {}, r.arrival.earliest), el('td', {}, r.arrival.expected), el('td', {}, r.arrival.latest)]))));
    const oxy = sm.members.filter((m) => m.oxygen);
    const main = [
      el('dl', { class: 'pl-facts pl-facts--row' },
        fact('Push start', sm.start, `from ${sm.fromName}${sm.eveningStart ? ', the evening before the summit day' : ''}; ${L.fmtOffset(result.utcOffsetMinutes)}${utcOnly ? ', which is UTC and not local time: no offset is stated' : ''}`),
        outsideText(route, sm.date) && fact('Season', outsideText(route, sm.date), 'read from the route data; a fact about the dates, nothing more'),
        fact('Turnaround', sm.turnaround ?? 'none entered', sm.turnaround ? `your own figure${sm.turnaroundNextDay ? '; the day after the push starts' : ''}` : null),
        fact('Sunrise and sunset', sm.daylight.none ? (sm.daylight.withheld ? 'withheld' : 'none this day') : `${sm.daylight.sunrise} and ${sm.daylight.sunset}`,
          sm.daylight.none ? `${sm.daylight.none}${sm.daylight.withheld ? '. Enter a UTC offset beside the start date to get them' : ''}`
            : `flat sea-level horizon, ${L.fmtOffset(result.utcOffsetMinutes)}${sm.daylight.startBeforeSunrise ? `; the push starts ${sm.daylight.startBeforeSunrise}` : ''}`)),
      table,
      el('p', { class: 'fine pl-sub' }, 'Descent legs are not timed one by one.'),
      el('div', { class: 'pl-margin', 'data-margin': sm.margin ? 'range' : 'none' },
        el('h3', { class: 'fl-h' }, 'Margin against the turnaround time'),
        sm.turnaroundQuestion && el('p', { class: 'pl-wx__none', 'data-turn-question': '' }, el('strong', {}, sm.turnaroundQuestion)),
        sm.margin
          ? [el('p', { class: 'pl-margin__value' }, el('span', { class: 'num' }, `Summit arrival ${sm.margin.text} the turnaround time${sm.turnaroundNextDay ? `, ${sm.turnaround}` : ''}`),
            el('span', { class: 'fine pl-sub' }, sm.margin.single ? ` ${L.SINGLE_FIGURE}` : ` expected ${sm.margin.expected}`)),
            el('ul', { class: 'pl-margin__facts' }, sm.margin.facts.map((f) => el('li', {}, f))),
            el('p', { class: 'fine pl-sub' }, 'A range of clock arithmetic on the listed durations. Negative margins are stated as \u201cafter\u201d; nothing here says what to do about them.')]
          : el('p', {}, `No margin is given: ${sm.marginNote}.`)),
      el('dl', { class: 'pl-facts' },
        fact('Summit arrival against sunset', sm.daylight.summitArrival ?? sm.daylight.noComparison ?? L.NO_SOURCED),
        fact(`Back at ${sm.returnName} against sunset`, sm.daylight.back ?? sm.daylight.noComparison ?? L.NO_SOURCED, 'no time at the summit, queues or rests are included, so return times are early-side'),
        sm.impliedDescent && fact('Descent implied by the route\u2019s round-trip figure', sm.impliedDescent, 'round trip minus ascent; wide by construction'),
        sd.routeText.hoursRoundTrip && fact('Round trip in the route data', `${fmtNum(sd.routeText.hoursRoundTrip.min)}\u2013${fmtNum(sd.routeText.hoursRoundTrip.max)} h`, 'the route data does not say which camp it starts from')),
      oxy.length ? (el('table', { class: 't pl-oxy' },
        el('thead', {}, el('tr', {}, ['Member', 'At push start', 'Needed, up and down', 'Supply minus need'].map((h) => el('th', { scope: 'col' }, h)))),
        el('tbody', {}, oxy.map((m) => el('tr', {},
          el('th', { scope: 'row' }, m.label, el('span', { class: 'fine pl-sub' }, m.oxygen.noFlow ? 'no climbing flow entered' : `${fmtNum(m.oxygen.flowLpmClimb, 1)} L/min climbing`)),
          m.oxygen.noFlow ? el('td', { colspan: 3 }, 'Not worked out: no flow while climbing is entered.') : [el('td', {}, m.oxygen.atStart), el('td', {}, m.oxygen.required, m.oxygen.missing.length ? el('span', { class: 'fine pl-sub' }, `missing: ${m.oxygen.missing.join('; ')}`) : null),
          el('td', {}, m.oxygen.margin)]))))) : null,
      el('div', { class: 'pl-wx' }, el('h3', { class: 'fl-h' }, 'Wind over the push'), weatherBlock(sm, result.utcOffsetMinutes)),
    ];
    return section(hid, `Summit day \u00b7 ${L.fmtDateText(sm.date)}`, main, qualifiers(result, {
      tiers: ['legHours', 'expectedValue', 'impliedDescent', 'assumedVerticalRate', 'paceScaling', 'daylight', 'summitWeather'],
      notes: sm.singleFigureLegs.length ? [`One listed figure, spread not known: ${sm.singleFigureLegs.join('; ')}.`] : [],
      seen: ['SINGLE_FIGURE', 'NO_OFFSET_STATED', 'ASSUMED_VERTICAL_RATE', 'PACE_SCALING', 'NO_TIME_AT_SUMMIT'],
      flags: ['EXPECTED_MIDPOINT', 'NO_SOURCED_VALUE', ...(sd.turnaround ? ['TURNAROUND_CONVENTION'] : []), ...(sd.weather ? ['WEATHER_OVER_PUSH'] : []), 'DESCENT_FROM_ROUND_TRIP', 'DAYLIGHT', 'OXYGEN_USE_CONVENTION', 'OXYGEN_UNKNOWN_LEGS',
        'WIND_CHILL_VALIDITY', 'FROSTBITE_BANDS', ...result.flags.filter((f) => f.source === 'weather' || f.source === 'weather series' || f.source === 'solar').map((f) => f.id)],
    }));
  }

  // ---------- playback ----------
  function stopPlayback({ restore = true } = {}) {
    const pb = S.playback;
    clearInterval(pb.timer);
    pb.timer = 0;
    if (pb.active) {
      pb.active = false;
      if (restore && pb.savedNow && store.get().now !== pb.savedNow) store.set({ now: pb.savedNow });
      pb.savedNow = null;
      S.terrainView?.setMarkers([]);
    }
    drawPlayback(null);
  }
  disposers.push(() => stopPlayback());

  function drawPlayback(tMs) {
    const pb = S.playback;
    const ui = pb.ui;
    if (!ui || !pb.model) return;
    const m = pb.model;
    const playing = pb.timer !== 0;
    ui.play.textContent = playing ? 'Pause' : 'Play on terrain';
    ui.stop.disabled = !pb.active;
    if (!pb.active || tMs === null) {
      ui.slider.value = '0';
      ui.out.textContent = 'not playing';
      ui.slider.setAttribute('aria-valuetext', 'not playing');
      // What the markers will mean, before any is placed.
      fill(ui.list, el('li', {}, 'Press Play on terrain, or move the slider, to place the planned positions:'),
        m.singleFigure ? el('li', { class: 'pl-play__key' }, 'one marker: single listed figures, spread not known')
          : [m.runs.map((run) => el('li', { class: 'pl-play__key' }, el('span', { class: 'pl-play__run' }, run.label), el('span', {}, run.words))), el('li', { class: 'pl-dim' }, 'The ends and middle of a range, not three teams.')]);
      if (pb.windNote) ui.list.append(el('li', { class: 'pl-play__wind' }, el('strong', {}, pb.windNote)));
      ui.clockNote.textContent = 'Playback moves the scenario clock in the top bar through the planned summit day. Stopping puts the clock back where it was.';
      return;
    }
    const t = L.clampPlayback(m, tMs);
    const local = new Date(t + m.utcOffsetMinutes * 60000).toISOString();
    const clock = `${L.fmtStamp({ local })} (${L.fmtOffset(m.utcOffsetMinutes)}${S.playback.utcOnly ? ', UTC and not local time' : ''})`;
    ui.slider.value = String(Math.round((t - m.startMs) / m.stepMs));
    ui.slider.setAttribute('aria-valuetext', clock);
    ui.out.textContent = clock;
    const pos = L.positionsAt(m, t);
    S.terrainView?.setMarkers(L.plannedMarkers(pos));
    fill(ui.list, pos.map((p) => el('li', { 'data-run': p.run, 'data-state': p.state },
      el('span', { class: 'pl-play__run', title: sentence(p.runWords) }, `Planned \u00b7 ${p.label}`),
      el('span', {}, `${m.singleFigure ? `${sentence(p.runWords).replace(/\.$/, '')}: ` : ''}${sentence(p.words).replace(/\.$/, '')}${isNum(p.altM) && p.state !== 'beyond-sourced' ? `, about ${fmtNum(p.altM)} m` : ''}.`))));
    if (pb.windNote) ui.list.append(el('li', { class: 'pl-play__wind' }, el('strong', {}, pb.windNote)));
    ui.clockNote.textContent = 'The scenario clock in the top bar is on the planned summit day while this plays. Stop puts it back where it was.';
  }

  function setPlaybackClock(tMs) {
    const pb = S.playback;
    if (!pb.model?.playable) return;
    if (!pb.active) { pb.active = true; pb.savedNow = store.get().now; }
    const t = L.clampPlayback(pb.model, tMs);
    const iso = new Date(t).toISOString();
    if (store.get().now === iso) drawPlayback(t); else store.set({ now: iso });
  }

  function playbackSection(result) {
    // Which waypoints are placed on the terrain in hand; the others give no planned position.
    const placement = core.routes.routePlacement(route, peak, store.get().terrain ?? null);
    const model = L.playbackModel(result, route, peak, placement);
    S.playback.model = model;
    const over = result.summitDay?.weather;
    S.playback.windNote = !over || over.coverage === 'full' ? null : over.coverage === 'none' ? 'Forecast: no data for this push.' : sentence(hoursKnownText('Forecast wind over the push', over.windHours));
    S.playback.utcOnly = result.utcOffsetSource === 'assumed-utc';
    if (!model) return null;
    const hid = `${id}-play-h`;
    if (!model.playable) return section(hid, 'Planned summit day on the terrain', el('p', {}, model.reason), null);
    const steps = Math.ceil((model.endMs - model.startMs) / model.stepMs);
    const now = () => { const t = Date.parse(store.get().now); return S.playback.active && Number.isFinite(t) ? t : model.startMs; };
    const play = el('button', { type: 'button', class: 'glass-button pl-play' }, 'Play on terrain');
    const back = el('button', { type: 'button', class: 'glass-button', 'aria-label': `Step back ${L.PLAYBACK_STEP_MINUTES} minutes` }, `\u2212${L.PLAYBACK_STEP_MINUTES} min`);
    const fwd = el('button', { type: 'button', class: 'glass-button', 'aria-label': `Step forward ${L.PLAYBACK_STEP_MINUTES} minutes` }, `+${L.PLAYBACK_STEP_MINUTES} min`);
    const stop = button('Stop', { disabled: true, 'aria-label': 'Stop and put the clock back', title: 'Stop and put the clock back' });
    const slider = el('input', { type: 'range', class: 'range', id: `${id}-play-t`, min: 0, max: steps, step: 1, value: 0 });
    const out = el('output', { class: 'pl-play__out num', for: `${id}-play-t` });
    const list = el('ul', { class: 'pl-play__list', 'aria-label': 'Planned positions at the playback time' });
    const clockNote = el('p', { class: 'fine pl-sub' });
    S.playback.ui = { play, stop, slider, out, list, clockNote };
    const pause = () => { clearInterval(S.playback.timer); S.playback.timer = 0; };
    play.addEventListener('click', () => {
      if (S.playback.timer) { pause(); drawPlayback(now()); return; }
      // From the end, Play starts over.
      setPlaybackClock(S.playback.active && now() < model.endMs ? now() : model.startMs);
      S.playback.timer = setInterval(() => {
        const t = now() + model.stepMs;
        if (t >= model.endMs) pause();
        setPlaybackClock(t);
        if (!S.playback.timer) drawPlayback(now());
      }, PLAY_TICK_MS);
      drawPlayback(now());
    });
    back.addEventListener('click', () => { pause(); setPlaybackClock(now() - model.stepMs); drawPlayback(now()); });
    fwd.addEventListener('click', () => { pause(); setPlaybackClock(now() + model.stepMs); drawPlayback(now()); });
    slider.addEventListener('input', () => { pause(); setPlaybackClock(model.startMs + Number(slider.value) * model.stepMs); drawPlayback(now()); });
    stop.addEventListener('click', () => { stopPlayback(); play.focus(); });

    const lost = model.notPlaced.length > 0;
    fill(dockEl,
      el('div', { class: 'pl-play__controls', role: 'group', 'aria-label': 'Playback' }, back, play, fwd, stop),
      el('div', { class: 'pl-play__time' },
        el('label', { for: `${id}-play-t` }, 'Planned summit day'), el('span', { class: 'glass-label-safety' }, 'Planned, not tracked'), out),
      slider,
      list,
      model.limit && el('p', { class: 'fine pl-play__limit' }, model.limit),
      lost && el('p', { class: 'fine pl-play__notplaced', role: 'note' }, el('strong', {}, 'Part of this push is not shown on the terrain. '), 'The reasons are under Playback in the results.'),
      embedded && el('p', { class: 'fine pl-play__embedded' }, 'Listed here only: planned positions are not sent to the host.'));
    const main = [
      embedded
        ? el('p', { class: 'pl-lead' }, 'Inside the 3D host this page does not draw terrain, and planned positions are not sent to the host: its markers are tracked positions only. The planned positions are listed in the playback bar; the standalone page shows them on the terrain.')
        : el('p', { class: 'pl-lead' }, `The playback bar ${layout() === 'desk' ? 'at the foot' : 'here, and under the map when the panel is low,'} steps the planned positions over the mountain.`),
      lost ? el('p', { class: 'fine pl-play__lost' },
        el('strong', {}, 'Part of this push is not shown on the terrain. '),
        `${model.notPlaced.map((w) => `${w.name} is ${w.reason}`).join('. ')}. While the plan is at or on a leg to ${model.notPlaced.length > 1 ? 'one of these waypoints' : 'this waypoint'}, the planned position is listed in the bar in words and no marker is drawn.`) : null,
      clockNote,
    ];
    const aside = qualifiers(result, {
      notes: [L.PLANNED_NOTE, model.limit, model.singleFigure
        ? 'One marker: the route data lists one figure for each leg of this push, so there is no range to show. The spread is not known.'
        : 'Three markers: the shortest listed durations (min), the midpoints (mid) and the longest (max). They are the ends and middle of a range, not three teams.'].filter(Boolean),
      tiers: ['legHours', 'expectedValue'],
      seen: ['SINGLE_FIGURE', 'NO_TIME_AT_SUMMIT', 'NO_OFFSET_STATED'],
      flags: ['CAMP_POSITIONS', 'DAY_MODEL', 'EXPECTED_MIDPOINT', 'NO_SOURCED_VALUE'],
    });
    return section(hid, 'Planned summit day on the terrain', main,
      [aside, waypointStatusList(placement, { statusLine: core.routes.waypointStatusLine, notes: core.routes.placementNotes(placement, { straightLinks: !embedded }).slice(1) })], 'pl-playnotes');
  }

  function showStale() {
    const n = resultsEl.querySelector('.pl-stale');
    if (n) n.hidden = !cur().stale;
  }

  function renderResultsTitle() {
    const n = resultsEl.querySelector('h2');
    if (n) n.textContent = `Simulation of \u201c${cur().name}\u201d`;
  }

  function renderResults() {
    stopPlayback();
    S.playback.model = null;
    S.playback.ui = null;
    const v = cur();
    const r = v.result;
    const title = el('h2', { class: 'fl-h', id: `${id}-res-h`, tabindex: -1 }, `Simulation of \u201c${v.name}\u201d`);
    if (!r) {
      fill(resultsEl, well('pl-empty', title,
        el('p', { class: 'fine' }, 'Not simulated yet. \u201cSimulate this plan\u201d plays the plan forward and shows what follows from it as ranges: altitude against time, ascent-rule findings, acclimatisation, hours above 8,000 m, oxygen and the summit day.')));
      arrange();
      return;
    }
    const members = L.memberRows(r);
    const anyOxygen = members.some((m) => m.oxygen);
    const about = fold('About this run',
      el('p', {}, `${sentence(r.route.sourceNote)} ${r.limits[3] ?? ''}`),
      el('p', {}, `${r.summary.nights} nights from ${L.fmtDateText(r.startDate)}. ${r.utcOffsetSource === 'assumed-utc'
        ? 'Clock times are UTC+00:00, which is UTC and not local time: neither the plan nor the route states an offset. Sunrise and sunset are withheld.'
        : L.offsetInfo({ utcOffsetMinutes: r.utcOffsetSource === 'plan' ? r.utcOffsetMinutes : undefined }, route, peak).text}`));
    const header = well('pl-reshead', title,
      el('div', { class: 'pl-reshead__chips' },
        el('span', { class: 'chip chip--alert pl-stale', hidden: !v.stale }, 'Entries changed since this run'),
        r.isTemplate && chip('Template itinerary, unedited', { tone: 'sample' }),
        chip(r.route.sourceVerified ? 'Route figures: checked at source in part' : 'Route figures: not checked at source'),
        !r.route.allWaypointPositionsSourced && chip('Some camp positions not sourced'),
        r.utcOffsetSource === 'assumed-utc' && chip('No UTC offset: clock times are UTC, not local', { tone: 'alert' })),
      el('p', { class: 'fine' }, r.label),
      about.button, about.region);

    const chartSection = section(`${id}-chart-h`, 'Altitude against time',
      [el('figure', { class: 'pl-fig' }, drawAltitudeChart(r),
        el('figcaption', { class: 'pl-legend' },
          el('span', {}, el('i', { class: 'pl-key pl-key--sleep' }), 'Sleeping altitude: listed range, line at the typical figure'),
          el('span', {}, el('i', { class: 'pl-key pl-key--high' }), 'High point of the day: listed range'),
          el('span', {}, el('i', { class: 'pl-key pl-key--line' }), '5,500 m and 8,000 m'),
          r.days.some((d) => !d.sleepAltM) && el('span', { 'data-key-no-height': '' }, el('b', {}, '?'), ` Night at a camp with ${NO_HEIGHT}: not placed at any height`)))],
      qualifiers(r, {
        notes: [r.summary.highestSleepAltM ? `Highest sleeping altitude ${L.rangeText(r.summary.highestSleepAltM, { unit: 'm', expected: false })} as listed.` : `Highest sleeping point: ${NO_HEIGHT}.`, 'Altitudes are approximate listed figures; how a day is laid out is a tool convention.'],
        tiers: ['dayModel'], flags: ['CAMP_POSITIONS', 'DAY_MODEL', 'SCHEMATIC_MOVE_HOURS', 'APPROACH_NOT_MODELLED'],
      }));

    const nightsSection = section(`${id}-nights-h`, 'Nights and ascent-rule findings', nightsList(r),
      qualifiers(r, {
        notes: [r.team[0].ascentProfile.note, 'Gain is the change in typical listed sleeping altitude from the night before.'],
        tiers: ['checkAscentProfile'], flags: ['NO_HEIGHT_GIVEN', 'ASCENT_RULE_TYPICAL', 'WMS_RULE', 'APPROACH_NOT_MODELLED', 'LOW_ALTITUDE_THRESHOLD', 'FIRST_NIGHT_UNCHECKED', 'AMS_DATA_SCOPE'],
      }));

    const teamSection = section(`${id}-acc-h`, 'Acclimatisation, time high and oxygen, by member',
      el('div', { class: 'pl-cards' }, members.map((m) => memberCard(m, r))),
      qualifiers(r, {
        statements: [r.statements.unvalidatedAbove5500M, r.statements.populationLevel],
        tiers: ['step', 'acclimatisationSummary', 'priorAcclimatisation', 'scenarioEnvelope', ...(anyOxygen ? ['oxygenUse', 'effectiveAltitudeOnOxygen'] : [])],
        seen: r.summary.exposure.placeholder ? ['SCHEMATIC_MOVE_HOURS'] : [],
        flags: ['SCENARIO_ENVELOPE', ...(anyOxygen ? ['OXYGEN_USE_CONVENTION'] : []),
          'PRIOR_ACCLIMATISATION', 'APPROACH_NOT_MODELLED', 'ACCLIM_DESIGN_ASSUMPTION', 'HB_MASS', 'DETERIORATION', 'VO2_LINEAR_EXTRAPOLATED', 'OXYGEN_UNKNOWN_LEGS',
          'OXYGEN_LARGEST_UNRESOLVED', 'OXYGEN_MASK_EFFICIENCY', 'OXYGEN_VENTILATION', ...r.flags.filter((f) => f.source === 'plan').map((f) => f.id)],
      }));

    const bySource = new Map();
    for (const f of r.flags) { if (!bySource.has(f.source)) bySource.set(f.source, []); bySource.get(f.source).push(f.text); }
    const everything = section(`${id}-all-h`, 'The full list for this run', [
      el('p', { class: 'fine pl-sub' }, 'Each block carries its own qualifiers. This is the complete list the simulator returned, for reference.'),
      limitsDetails(`Limits of the simulation (${r.limits.length})`, r.limits),
      limitsDetails(`Tiers (${r.tiers.length})`, r.tiers.map((t) => `${t.item} (${t.source}): ${(L.TIER_WORDS[t.tier] ?? `Tier ${t.tier}`)}. ${sentence(t.basis)}`)),
      [...bySource].map(([source, texts]) => limitsDetails(`Assumptions and flags from ${source} (${texts.length})`, texts))], null, 'pl-all');

    const play = playbackSection(r);
    const items = [['altitude', 'Altitude', chartSection], ['nights', 'Nights', nightsSection], ['team', 'Team', teamSection], ['summit', 'Summit day', summitSection(r)],
      play && ['play', 'Playback', play], ['all', 'Full list', everything]].filter(Boolean)
      .map(([tid, text, body]) => ({ id: `r-${tid}`, label: text, pane: el('div', { class: 'glass-well-thick pl-respane scroll', tabindex: '-1' }, body) }));
    let tabs = null;
    tabs = segments(items, { label: 'Results', onChange: (t) => { S.resultTab = t.slice(2); showTab(tabs?.bar); } });
    thick(tabs.bar, 'pl-restabs');
    tabs.show(items.some((t) => t.id === `r-${S.resultTab}`) ? `r-${S.resultTab}` : 'r-altitude');
    fill(resultsEl, header, tabs.bar, items.map((t) => t.pane));
    drawPlayback(null);
    if (layout() !== 'desk') dockEl.remove();
    arrange();
  }

  function simulate() {
    const v = cur();
    const st = store.get();
    const out = L.runPlan(v.plan, { route, peak, weatherSeries: st.weatherSeries, thresholdKmh: st.thresholdKmh, thresholdIsSample: st.thresholdIsSample });
    if (!out.ok) {
      say(`Not simulated: ${out.problems.length} entr${out.problems.length === 1 ? 'y needs' : 'ies need'} attention. ${out.problems[0].where}: ${sentence(out.problems[0].message)}`);
      refresh();
      showPart('plan');
      checkPanel.scrollIntoView({ block: 'nearest' });
      return;
    }
    v.result = out.result;
    v.series = st.weatherSeries;
    v.stale = false;
    renderResults();
    say(`Simulated \u201c${v.name}\u201d: ${out.result.summary.nights} nights. ${layout() === 'desk' ? 'The results are at the right.' : 'The results are under Results.'}`);
    showPart('results');
    resultsEl.querySelector('h2')?.focus({ preventScroll: true });
  }

  // ---------- compare ----------
  function renderCompare() {
    const c = S.compare;
    const n = S.variants.length;
    const hid = `${id}-cmp-h`;
    const head = [el('div', { class: 'fl-row pl-compare__head' }, el('h2', { class: 'ptitle', id: hid, tabindex: -1 }, 'Compare two variants'),
      button('Back to the plan', { class: 'pl-back', onClick: () => openCompare(false) }))];
    if (n < 2) {
      fill(compareEl, well('', head,
        el('p', { class: 'fine pl-compare__intro' }, core.simulate.FLAGS.NOT_A_VERDICT),
        el('p', {}, 'One variant is open. Duplicate it, change the copy, and the two can be set side by side here.')));
      return;
    }
    c.a = Math.min(c.a, n - 1);
    c.b = Math.min(c.b, n - 1);
    if (c.a === c.b) c.b = (c.a + 1) % n;
    const pick = (key, text) => {
      const sel = el('select', {}, S.variants.map((v, i) => el('option', { value: String(i) }, v.name)));
      sel.value = String(c[key]);
      sel.addEventListener('change', () => { c[key] = Number(sel.value); c.table = null; c.error = null; renderCompare(); });
      return field(text, sel);
    };
    const run = el('button', { type: 'button', class: 'glass-button-primary', disabled: c.a === c.b }, 'Compare side by side');
    run.addEventListener('click', () => {
      const st = store.get();
      const results = [];
      for (const i of [c.a, c.b]) {
        const v = S.variants[i];
        const out = L.runPlan(v.plan, { route, peak, weatherSeries: st.weatherSeries, thresholdKmh: st.thresholdKmh, thresholdIsSample: st.thresholdIsSample });
        if (!out.ok) {
          c.table = null;
          c.error = `\u201c${v.name}\u201d cannot be simulated yet (${out.problems[0].where}: ${out.problems[0].message}), so there is nothing to set side by side. Open that variant and see \u201cCheck of the entries\u201d.`;
          renderCompare();
          return;
        }
        v.result = out.result;
        v.series = st.weatherSeries;
        v.stale = false;
        results.push(out.result);
      }
      c.table = L.compareRows(results[0], results[1]);
      c.names = [S.variants[c.a].name, S.variants[c.b].name];
      c.stale = false;
      c.error = null;
      renderResults();
      renderCompare();
      say(`\u201c${c.names[0]}\u201d and \u201c${c.names[1]}\u201d were simulated and set side by side. No ranking is made.`);
    });
    const t = c.table;
    const cell = (name, text, note) => el('td', { role: 'cell', 'data-label': name }, text === L.NO_SOURCED ? el('span', { class: 'nodata' }, text) : text, note && el('span', { class: 'fine pl-sub' }, note));
    fill(compareEl,
      well('pl-compare__top', head,
        el('p', { class: 'fine pl-compare__intro' }, core.simulate.FLAGS.NOT_A_VERDICT, ' ', el('strong', {}, 'Nothing here is ranked.')),
        el('div', { class: 'pl-compare__pick' }, pick('a', 'First variant'), pick('b', 'Second variant'), run),
        c.a === c.b && el('p', { class: 'fine pl-sub' }, 'Choose two different variants.'),
        c.error && el('p', { class: 'pl-compare__error', role: 'alert' }, c.error)),
      t && el('div', { class: 'pl-compare__body' },
        el('div', { class: 'glass-well-thick pl-compare__table scroll', role: 'region', 'aria-label': 'Two variants side by side', tabindex: 0 },
          el('p', { class: 'fine' }, t.label, ' ', c.stale && el('span', { class: 'chip chip--alert' }, 'Entries changed since this comparison')),
          el('table', { class: 't pl-cmp', role: 'table' },
            el('thead', { role: 'rowgroup' }, el('tr', { role: 'row' }, ['Figure', c.names[0], c.names[1], 'Do the ranges overlap'].map((h) => el('th', { scope: 'col', role: 'columnheader' }, h)))),
            el('tbody', { role: 'rowgroup' }, t.rows.map((r) => el('tr', { 'data-metric': r.metric, role: 'row' },
              el('th', { scope: 'row', role: 'rowheader' }, r.label, r.member && el('span', { class: 'fine pl-sub' }, r.member)),
              cell(c.names[0], r.a, r.noteA), cell(c.names[1], r.b, r.noteB), cell('Do the ranges overlap', r.overlap)))))),
        el('aside', { class: 'glass-well-thick pl-q scroll', 'aria-label': 'What qualifies this comparison' },
          el('h3', { class: 'fl-h' }, 'What qualifies this comparison'),
          el('p', { class: 'pl-q__statement' }, t.note),
          el('p', { class: 'pl-q__statement' }, t.statements.unvalidatedAbove5500M),
          el('p', { class: 'pl-q__statement' }, t.statements.populationLevel),
          el('p', { class: 'pl-q__note' }, 'Both variants were simulated with the forecast and wind limit on this page at the time of comparing.'))));
  }

  function renderAll() {
    renderItinerary();
    renderTeam();
    renderOptions();
    refresh();
    renderResults();
    renderCompare();
  }

  // ---------- wiring ----------
  disposers.push(store.subscribe((next, prev) => {
    if (next.now !== prev.now && S.playback.active) drawPlayback(Date.parse(next.now));
    if (next.thresholdKmh !== prev.thresholdKmh || next.thresholdIsSample !== prev.thresholdIsSample || next.weatherSeries !== prev.weatherSeries) {
      for (const v of S.variants) markStale(v);
      refresh();
    }
  }));

  float = floating({
    root, label: 'Plan panels', strip,
    onHeight: () => placeDock(),
    onFrame: (over) => { if (!S.comparing) S.terrainView?.setFurniture?.(over); },
    columns: [
      { name: 'left', shells: [{ node: left, wells: [headWell, variantWell, editEl] }] },
      { name: 'dock', shells: [{ node: dock, wells: [dockEl] }] },
      { name: 'right', shells: [{ node: right, wells: [resultsEl] }] },
      { name: 'full', shells: [{ node: full, wells: [compareEl] }] },
    ],
    sheet: { head: [headWell, dockEl], body: [partSeg.bar, variantWell, editEl, resultsEl, compareEl], start: 'half' },
    onArrange: () => { S.comparing = false; arrange(); },
  });
  linkNote = S.terrainView?.drawnLine?.straightLinks ? el('p', { class: 'glass-plate pl-linknote' }, 'Dashed: straight link, not the route') : null;
  if (linkNote) {
    // It stands in for the label beside the link, only while the map has no room for that one.
    const tags = terrainHost.querySelectorAll('.tv-link');
    const sync = () => { const none = ![...tags].some((t) => !t.hidden); if (linkNote.hidden === none) linkNote.hidden = !none; };
    const seen = new MutationObserver(sync);
    for (const t of tags) seen.observe(t, { attributes: true, attributeFilter: ['hidden'] });
    disposers.push(() => seen.disconnect());
    sync();
    float.sheet.over.append(linkNote);
  }
  disposers.push(() => float.stop());
  partSeg.show('plan');

  renderAll();
  if (stored.error) say(stored.error);
  else if (stored.variants.length) say(`${stored.variants.length} plan variant${stored.variants.length === 1 ? '' : 's'} for this route ${stored.variants.length === 1 ? 'was' : 'were'} restored from this browser\u2019s storage.${stored.dropped ? ` ${stored.dropped} stored entr${stored.dropped === 1 ? 'y' : 'ies'} could not be read and ${stored.dropped === 1 ? 'was' : 'were'} left out.` : ''}`);
  else { say('Started from the template for this route. It is a starting point to edit, not a recommendation.'); persist(); }
}

export default {
  id: 'plan',
  title: 'Plan',
  mount(host, ctx) {
    cleanup?.();
    cleanup = null;
    mount(host, ctx);
  },
  unmount() {
    cleanup?.();
    cleanup = null;
  },
};
