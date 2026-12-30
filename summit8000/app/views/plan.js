// Plan view: write an ascent plan night by night, run the simulator over it, look at what follows
// as ranges, play the planned summit day on the terrain and put two variants side by side.
// It rehearses a plan. It gives no verdict, ranks nothing, and every qualifier the simulator
// attaches to a figure is shown beside that figure.

import { el, svg, fill, label, chip, sampleChip, limitsDetails, waypointStatusList, bandChart, fmtNum } from '../ui.js';
import * as L from './plan-logic.js';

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
  const wpOption = (w) => `${L.shortName(w.name)} \u00b7 ${fmtNum(w.altM.typical)} m`;
  const disposers = [];
  let storage = null;
  try { storage = window.localStorage; } catch { storage = null; }

  // ---------- state ----------
  const stored = L.readStored(storage, route);
  const S = {
    variants: stored.variants.length ? stored.variants.map((v) => ({ ...v, result: null, stale: false }))
      : [{ name: 'Plan A', plan: L.newPlan(route, peak), result: null, stale: false }],
    active: stored.variants.length ? stored.active : 0,
    compare: { a: 0, b: 1, table: null, names: null, stale: false, error: null },
    playback: { model: null, active: false, timer: 0, savedNow: null, ui: null },
    terrainView: null,
  };
  const cur = () => S.variants[S.active];

  // ---------- skeleton ----------
  const variantRow = el('div', { class: 'pl-variants', role: 'group', 'aria-label': 'Plan variants' });
  const nameInput = el('input', { id: `${id}-name`, type: 'text', maxlength: 60, autocomplete: 'off' });
  const dupBtn = el('button', { type: 'button', class: 'btn' }, 'Duplicate');
  const newBtn = el('button', { type: 'button', class: 'btn' }, 'New from template');
  const removeBtn = el('button', { type: 'button', class: 'btn' }, 'Remove');
  const saveBtn = el('button', { type: 'button', class: 'btn' }, 'Save to file');
  const loadBtn = el('button', { type: 'button', class: 'btn' }, 'Load from file');
  const fileInput = el('input', { type: 'file', accept: '.json,application/json', hidden: true, 'aria-label': 'Plan file to load', id: `${id}-file` });
  const simBtn = el('button', { type: 'button', class: 'btn btn--primary' }, 'Simulate this plan');
  const checkLine = el('span', { class: 'pl-bar__check' });
  const statusEl = el('p', { class: 'pl-status', role: 'status' });
  const variantHint = el('span', { class: 'pl-hint' });

  const itinPanel = el('section', { class: 'panel pl-panel pl-itin', 'aria-labelledby': `${id}-itin-h` });
  const pushPanel = el('section', { class: 'panel pl-panel', 'aria-labelledby': `${id}-push-h` });
  const teamPanel = el('section', { class: 'panel pl-panel', 'aria-labelledby': `${id}-team-h` });
  const windPanel = el('section', { class: 'panel pl-panel', 'aria-labelledby': `${id}-wind-h` });
  const optPanel = el('section', { class: 'panel pl-panel', 'aria-labelledby': `${id}-opt-h` });
  const checkPanel = el('section', { class: 'panel pl-panel pl-checks', 'aria-labelledby': `${id}-check-h`, 'aria-live': 'polite' });
  const resultsEl = el('div', { class: 'pl-results', id: `${id}-results` });
  const compareEl = el('section', { class: 'pl-section pl-compare', 'aria-labelledby': `${id}-cmp-h` });
  const terrainHost = el('div', { class: 'pl-terrain' });

  const root = el('section', { class: ['plan', embedded && 'plan--embedded'], 'aria-labelledby': `${id}-title` },
    el('header', { class: 'plan__head' },
      el('div', { class: 'label' }, 'Plan'),
      el('h1', { id: `${id}-title` }, `${peak.name} \u00b7 ${route.name}`),
      el('p', { class: 'plan__intro' }, core.simulate.FLAGS.NOT_A_VERDICT, ' Figures are ranges; anything assumed is marked where it is shown.')),
    el('div', { class: 'panel plan__bar' },
      el('div', { class: 'pl-bar__row' },
        el('div', { class: 'pl-bar__group' }, label('Variants'), variantRow, variantHint),
        el('div', { class: 'field pl-bar__name' }, el('label', { for: `${id}-name` }, 'Name of this variant'), nameInput),
        el('div', { class: 'pl-bar__group pl-bar__acts' }, dupBtn, newBtn, removeBtn, saveBtn, loadBtn, fileInput),
        el('div', { class: 'pl-bar__group pl-bar__run' }, simBtn, checkLine)),
      el('p', { class: 'pl-storage' }, L.STORAGE_NOTE),
      statusEl),
    el('div', { class: 'plan__editor' },
      itinPanel,
      el('div', { class: 'plan__forms' }, pushPanel, teamPanel, windPanel, optPanel, checkPanel)),
    resultsEl,
    compareEl);
  host.append(root);
  cleanup = () => {
    for (const d of disposers.reverse()) { try { d(); } catch (err) { console.warn('Plan view: cleanup step failed', err); } }
    root.remove();
  };

  const say = (msg) => { statusEl.textContent = msg; };
  const focusKey = (key) => { if (key) root.querySelector(`[data-key="${key}"]`)?.focus({ preventScroll: false }); };
  let fieldSeq = 0;
  // A labelled control. path is the simulator's name for the entry, used to mark it when the check names it.
  function field(text, control, { path = null, help = null, cls = null } = {}) {
    const fid = `${id}-f${++fieldSeq}`;
    control.id = fid;
    if (path) control.dataset.path = path;
    const helpEl = help ? el('span', { class: 'pl-help', id: `${fid}-h` }, help) : null;
    if (helpEl) control.setAttribute('aria-describedby', `${fid}-h`);
    return el('div', { class: ['field', cls] }, el('label', { for: fid }, text), control, helpEl);
  }
  const toggle = (text, pressed, onClick, attrs = {}) => el('button', { type: 'button', class: 'btn', 'aria-pressed': String(pressed), onClick, ...attrs }, text);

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
      type: 'button', class: 'btn pl-variant', 'aria-pressed': String(i === S.active), 'data-key': `variant-${i}`,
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
    cur().name = nameInput.value.slice(0, 60);
    variantRow.children[S.active].textContent = cur().name || `Plan ${S.active + 1}`;
  });
  nameInput.addEventListener('change', () => {
    if (!cur().name.trim()) cur().name = `Plan ${S.active + 1}`;
    persist();
    renderBar();
    renderCompare();
  });
  function addVariant(v, message) {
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
    addVariant({ name, plan: L.newPlan(route, peak) }, `"${name}" was started from the template. It is a starting point to edit, not a recommendation.`);
  });
  removeBtn.addEventListener('click', () => {
    if (S.variants.length <= 1) return;
    const [gone] = S.variants.splice(S.active, 1);
    S.active = Math.max(0, S.active - 1);
    S.compare = { a: 0, b: 1, table: null, names: null, stale: false, error: null };
    persist();
    renderAll();
    say(`"${gone.name}" was removed from this page and from this browser\u2019s storage.`);
    focusKey(`variant-${S.active}`);
  });
  saveBtn.addEventListener('click', () => {
    const v = cur();
    const body = L.exportPlanFile(v, { savedAt: new Date().toISOString(), thresholdKmh: store.get().thresholdKmh });
    const url = URL.createObjectURL(new Blob([body], { type: 'application/json' }));
    const a = el('a', { href: url, download: L.planFileName(route, v.name), hidden: true });
    root.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    say(`"${v.name}" was saved as ${L.planFileName(route, v.name)}. The file holds your entries only, no results.`);
  });
  loadBtn.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    if (S.variants.length >= L.MAX_VARIANTS) { say(`${L.MAX_VARIANTS} variants are already open. Remove one, then load the file again. Nothing was loaded.`); return; }
    let textBody;
    try { textBody = await file.text(); } catch (err) { say(`The file could not be read (${err?.message ?? err}). Nothing was loaded.`); return; }
    if (!root.isConnected) return;
    const out = L.parsePlanFile(textBody, route);
    if (!out.ok) { say(out.error); return; }
    const name = L.uniqueName(out.variant.name, S.variants.map((v) => v.name));
    const limit = out.thresholdKmh;
    if (limit !== null && limit !== store.get().thresholdKmh) store.set({ thresholdKmh: limit });
    addVariant({ name, plan: out.variant.plan },
      `Loaded "${name}" from ${file.name}.${limit !== null ? ` The file\u2019s wind limit, ${fmtNum(limit)} km/h, is now the limit on this page and in the other views.` : ''} Nothing has been simulated yet.`);
  });
  simBtn.addEventListener('click', () => simulate());

  // ---------- itinerary ----------
  const dateInput = el('input', { type: 'date', min: '2000-01-01', max: '2198-12-31' });
  const offsetInput = el('input', { type: 'text', inputmode: 'text', autocomplete: 'off', maxlength: 10, class: 'pl-offset', 'data-key': 'offset' });
  const zoneNote = el('p', { class: 'pl-help', 'data-zone-note': '' });
  const conventionBtn = el('button', { type: 'button', class: 'btn', hidden: true, 'data-key': 'offset-convention' });
  const firstNightBtn = el('button', { type: 'button', class: 'btn', hidden: true, 'data-key': 'first-night',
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
  const itinBody = el('tbody', { role: 'rowgroup' });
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
      type: 'button', class: 'btn pl-it__btn', 'aria-label': name, title: name, disabled, 'data-key': `night-${i}-${key}`,
      onClick: () => edit(fn, { redraw: renderItinerary, focus }),
    }, text);
    return el('tr', { role: 'row', 'data-night': i },
      el('th', { scope: 'row', role: 'rowheader', class: 'pl-it__night' },
        el('span', { class: 'pl-it__num' }, `Night ${i + 1}`),
        el('span', { class: 'pl-it__date', 'data-date': i }),
        el('span', { class: 'chip chip--sample pl-it__summit', 'data-summit': i, hidden: true }, 'Summit day')),
      el('td', { role: 'cell', 'data-label': 'Sleeping point' }, sleep),
      el('td', { role: 'cell', 'data-label': 'High point of the day' }, high),
      el('td', { role: 'cell', 'data-label': 'Note' }, note),
      el('td', { role: 'cell', 'data-label': 'Change', class: 'pl-it__acts' },
        act('up', '\u2191', `Move night ${i + 1} earlier`, i === 0, (p) => L.moveNight(p, route, i, -1), `night-${i - 1}-up`),
        act('down', '\u2193', `Move night ${i + 1} later`, i === n - 1, (p) => L.moveNight(p, route, i, 1), `night-${i + 1}-down`),
        act('add', '+', `Add a night after night ${i + 1}`, n >= 366, (p) => L.addNight(p, route, i), `night-${i + 1}-sleep`),
        act('remove', '\u00d7', `Remove night ${i + 1}`, n <= 1, (p) => L.removeNight(p, route, i), `night-${Math.min(i, n - 2)}-remove`)));
  }

  function renderItinerary() {
    const plan = cur().plan;
    fill(itinBody, plan.itinerary.map((e, i) => nightRow(e, i, plan.itinerary.length)));
  }

  fill(itinPanel,
    el('div', { class: 'pl-panel__head' },
      el('h2', { id: `${id}-itin-h` }, 'Itinerary, night by night'),
      field('Start date (local date of night 1)', dateInput, { path: 'startDate', cls: 'pl-date' }),
      field('UTC offset of the plan\u2019s local times', offsetInput, { path: 'utcOffsetMinutes', cls: 'pl-date', help: 'For example +05:45. Empty uses the route data\u2019s offset where it states one.' })),
    zoneNote,
    conventionBtn,
    templateBox,
    el('div', { class: 'pl-tablewrap' },
      el('table', { class: 't pl-it', role: 'table' },
        el('caption', { class: 'pl-it__caption' }, 'One row per night. Each day runs local midnight to midnight and ends at the sleeping point. Set a high point where the day goes above it, and the summit as the high point of the summit day.'),
        el('thead', { role: 'rowgroup' }, el('tr', { role: 'row' },
          ['Night', 'Sleeping point', 'High point of the day', 'Note', 'Change'].map((h) => el('th', { scope: 'col', role: 'columnheader' }, h)))),
        itinBody)),
    firstNightBtn);

  // ---------- summit push ----------
  const daySelect = el('select', {});
  const startInput = el('input', { type: 'time' });
  const turnInput = el('input', { type: 'time' });
  const pushDerived = el('p', { class: 'pl-derived' });
  const eveningBtn = toggle('Start the evening before', false, () => {
    const c = L.summitDayOf(cur().plan, route);
    if (c) edit((p) => L.setPush(p, route, { eveningStart: !c.eveningStart }));
  });
  const clearTurnBtn = el('button', { type: 'button', class: 'btn', onClick: () => { turnInput.value = ''; edit((p) => L.setPush(p, route, { turnaroundTimeLocal: null })); } }, 'No turnaround time');
  daySelect.addEventListener('change', () => {
    const v = daySelect.value;
    if (v === 'x') return;
    edit((p) => (v === '' ? L.setPush(p, route, null) : L.setPush(p, route, { summitDay: Number(v) })));
  });
  startInput.addEventListener('change', () => edit((p) => L.setPush(p, route, { startTimeLocal: startInput.value })));
  turnInput.addEventListener('change', () => edit((p) => L.setPush(p, route, { turnaroundTimeLocal: turnInput.value || null })));
  fill(pushPanel,
    el('h2', { id: `${id}-push-h` }, 'Summit push'),
    el('div', { class: 'pl-grid' },
      field('Summit day', daySelect, { path: 'summitPush.dayIndex', help: 'Days whose high point is the summit.' }),
      el('div', { class: 'pl-btnfield' }, eveningBtn),
      field('Push start (local time)', startInput, { path: 'summitPush.startTimeLocal' }),
      field('Turnaround (local time)', turnInput, { path: 'summitPush.turnaroundTimeLocal', help: 'Your own figure. Empty means none is set.' }),
      el('div', { class: 'pl-btnfield' }, clearTurnBtn)),
    pushDerived,
    el('p', { class: 'pl-help' }, 'Route notes, as text only (not applied to the plan): typical start: ', route.summitDay.typicalStart ?? L.NO_SOURCED,
      '; turnaround: ', route.summitDay.turnaround ?? L.NO_SOURCED, '.',
      (route.summitDay.typicalStart || route.summitDay.turnaround) && el('span', { class: 'pl-routeclock' }, ' Clock times in these notes are on whatever clock the source used, which the note may not name and which may not be this plan\u2019s clock. Check before copying one into the plan.')));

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
      const date = L.dayDate(plan.startDate, startDay);
      pushDerived.textContent = `The push leaves ${wpName(sp.fromWaypointId)}, the sleeping point of the night before the summit day (taken from the itinerary), at ${sp.startTimeLocal || 'a time not yet entered'}${date ? ` on ${L.fmtDateText(date, { year: false })}` : ''}`
        + `${at.eveningStart ? ', the evening before the summit day' : ''}. ${sp.turnaroundTimeLocal ? `Turnaround ${sp.turnaroundTimeLocal}, read as the first time the clock shows it after the start.` : 'No turnaround time is set.'}`;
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
              type: 'button', class: 'btn pl-it__btn', 'aria-label': `Remove bottle ${j + 1} of ${m.label || `member ${i + 1}`}`, title: 'Remove this bottle',
              disabled: ox.bottles.length <= 1, 'data-key': `member-${i}-bottle-${j}-remove`,
              onClick: () => edit((p) => L.removeBottle(p, i, j), { redraw: renderTeam, focus: `member-${i}-addbottle` }),
            }, '\u00d7')))),
        el('button', { type: 'button', class: 'btn', 'data-key': `member-${i}-addbottle`, onClick: () => edit((p) => L.addBottle(p, i), { redraw: renderTeam, focus: `member-${i}-addbottle` }) }, 'Add a bottle'),
        el('div', { class: 'pl-grid' },
          numField('Flow while climbing (L/min)', ox.flowLpmClimb, `team[${i}].oxygen.flowLpmClimb`, (p, v) => L.setOxygen(p, i, { flowLpmClimb: v }, route)),
          numField('Flow while sleeping (L/min)', ox.flowLpmSleep, `team[${i}].oxygen.flowLpmSleep`, (p, v) => L.setOxygen(p, i, { flowLpmSleep: v }, route)),
          field('Oxygen used from', startSel, { path: `team[${i}].oxygen.startAtWaypointId`, help: 'Counted at and above this waypoint, on every rotation.' })),
        el('p', { class: 'pl-help' }, 'The first values are form placeholders, not suggestions: one 1,200 L reference cylinder (an unverified figure) and flows of 0 L/min. Enter your own bottles and flows.'));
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
          type: 'button', class: 'btn', disabled: n <= 1, 'data-key': `member-${i}-remove`,
          onClick: () => edit((p) => L.removeMember(p, i), { redraw: renderTeam, focus: 'member-add' }),
        }, 'Remove this member')),
      oxygenPart);
  }
  const teamBody = el('div', { class: 'pl-team' });
  fill(teamPanel,
    el('h2', { id: `${id}-team-h` }, 'Team'),
    el('p', { class: 'pl-help' }, 'Describe members by role. ', core.simulate.FLAGS.POPULATION_LEVEL),
    teamBody,
    el('button', { type: 'button', class: 'btn', 'data-key': 'member-add', onClick: () => edit((p) => L.addMember(p), { redraw: renderTeam, focus: `member-${cur().plan.team.length}-name` }) }, 'Add a member'));
  function renderTeam() {
    const team = cur().plan.team;
    fill(teamBody, team.map((m, i) => memberBlock(m, i, team.length)));
  }

  // ---------- wind limit and forecast ----------
  const windInput = el('input', { type: 'number', min: 0, step: 1, inputmode: 'decimal' });
  const windNote = el('p', { class: 'pl-help' });
  const forecastNote = el('p', { class: 'pl-derived' });
  const alignBtn = el('button', { type: 'button', class: 'btn' });
  let alignTo = null;
  windInput.addEventListener('change', () => {
    const v = numOrNull(windInput.value);
    if (v !== null && v >= 0) store.set({ thresholdKmh: v });
    else { windInput.value = store.get().thresholdKmh ?? ''; say('The wind limit needs a number of 0 or more. The earlier value was kept.'); }
  });
  alignBtn.addEventListener('click', () => { if (alignTo) edit((p) => ({ ...p, startDate: alignTo })); });
  fill(windPanel,
    el('h2', { id: `${id}-wind-h` }, 'Wind limit and forecast'),
    field('Your wind limit (km/h)', windInput, { path: 'thresholdKmh', help: 'Your own figure, shared with the Live and Weather views. No authoritative limit exists.' }),
    windNote, forecastNote, alignBtn);
  function syncWind() {
    const st = store.get();
    const plan = cur().plan;
    if (document.activeElement !== windInput) windInput.value = isNum(st.thresholdKmh) ? st.thresholdKmh : '';
    windNote.textContent = st.scenario?.sample && st.thresholdKmh === st.scenario.thresholdKmh
      ? `The ${fmtNum(st.thresholdKmh)} km/h shown at first is a sample value only.` : '';
    windNote.hidden = !windNote.textContent;
    const a = L.forecastAlignment(plan, route, st.weatherSeries);
    alignTo = null;
    if (!a) {
      forecastNote.textContent = 'No forecast is loaded, so the simulation shows no wind over the push. A forecast can be loaded in the Weather view.';
    } else {
      const span = `${L.fmtStamp({ local: a.startLocal })} to ${L.fmtStamp({ local: a.endLocal })} ${a.startLocal.slice(0, 4)}`;
      fill(forecastNote,
        a.sample && sampleChip(), a.sample && ' ',
        `The loaded forecast runs from ${span}, local time. `,
        a.summitDate === null ? 'The plan has no summit push to set against it.'
          : a.summitDayCovered ? `The plan\u2019s summit day, ${L.fmtDateText(a.summitDate)}, falls inside it.`
            : `The plan\u2019s summit day, ${L.fmtDateText(a.summitDate)}, is outside it, so no wind is shown over the push.`);
      if (a.summitDate !== null && !a.summitDayCovered && a.alignedStartDate) alignTo = a.alignedStartDate;
    }
    alignBtn.hidden = !alignTo;
    if (alignTo) alignBtn.textContent = `Move the start date to ${L.fmtDateText(alignTo)} so the summit day meets the forecast`;
  }

  // ---------- optional assumptions ----------
  const optBody = el('div', { class: 'pl-opt' });
  fill(optPanel,
    el('h2', { id: `${id}-opt-h` }, 'Optional assumptions'),
    el('p', { class: 'pl-help' }, 'Both are off unless you turn them on. They are your own assumptions, not sourced figures, and results that use them say so.'),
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
      rate && el('p', { class: 'pl-help' }, core.simulate.FLAGS.ASSUMED_VERTICAL_RATE),
      toggle('Scale leg durations by your own factors', Boolean(pace),
        () => edit((p) => L.setOption(p, 'paceScaling', pace ? null : {}), { redraw: renderOptions, focus: 'opt-pace' }),
        { 'data-key': 'opt-pace' }),
      pace && el('div', { class: 'pl-grid' },
        num('Ascent factor, low', pair(pace, 'ascentFactor').min, 'options.paceScaling.ascentFactor', setPace('ascentFactor', 'min')),
        num('Ascent factor, high', pair(pace, 'ascentFactor').max, 'options.paceScaling.ascentFactor', setPace('ascentFactor', 'max')),
        num('Descent factor, low', pair(pace, 'descentFactor').min, 'options.paceScaling.descentFactor', setPace('descentFactor', 'min')),
        num('Descent factor, high', pair(pace, 'descentFactor').max, 'options.paceScaling.descentFactor', setPace('descentFactor', 'max'))),
      pace && el('p', { class: 'pl-help' }, core.simulate.FLAGS.PACE_SCALING));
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
    });
    const open = L.openPlaceholders(plan);
    const t = plan.template;
    templateBox.hidden = !t;
    if (t) {
      fill(templateBox,
        el('div', { class: 'pl-template__head' },
          chip(t.isTemplate ? 'Template itinerary' : 'Started from a template', { tone: 'sample' }),
          el('span', {}, t.isTemplate ? (t.label ?? 'Template itinerary. A starting point to edit, not a recommendation.') : 'The itinerary has been edited since the template was made.')),
        open.length ? el('ul', { class: 'pl-template__list' }, open.map((x) => el('li', {}, x))) : null,
        t.isTemplate && t.convention ? el('p', { class: 'pl-help' }, t.convention) : null);
    }
    syncPush();
    syncWind();

    const problems = L.describeProblems(L.planForRun(plan, store.get()), route);
    for (const n of root.querySelectorAll('[aria-invalid]')) n.removeAttribute('aria-invalid');
    for (const p of problems) {
      for (const n of root.querySelectorAll('[data-path]')) if (n.dataset.path === p.path) n.setAttribute('aria-invalid', 'true');
    }
    fill(checkPanel,
      el('h2', { id: `${id}-check-h` }, 'Check of the entries'),
      problems.length
        ? [el('p', {}, `${problems.length} entr${problems.length === 1 ? 'y stops' : 'ies stop'} the plan from being simulated:`),
          el('ul', { class: 'pl-problems' }, problems.map((p) => el('li', {}, el('strong', {}, `${p.where}: `), sentence(p.message))))]
        : el('p', {}, 'The entries can be simulated. This is a check of the form only; it says nothing about the plan itself.'));
    checkLine.textContent = problems.length
      ? `${problems.length} entr${problems.length === 1 ? 'y needs' : 'ies need'} attention, listed under \u201cCheck of the entries\u201d.`
      : 'The entries can be simulated.';
    renderBar();
  }

  // ---------- results ----------
  const narrow = window.matchMedia('(max-width: 700px)');

  /** The qualifiers of a block of figures, shown next to it: statements, tiers, assumptions. */
  function qualifiers(result, { statements = [], tiers = [], flags = [], more = [], notes = [] } = {}) {
    const shown = L.flagTexts(result, flags);
    const rest = L.flagTexts(result, more.filter((x) => !flags.includes(x)));
    const tierList = L.tierRows(result, tiers);
    return el('aside', { class: 'pl-q', 'aria-label': 'What qualifies these figures' },
      label('What qualifies these figures'),
      statements.map((s) => el('p', { class: 'pl-q__statement' }, s)),
      notes.map((s) => el('p', { class: 'pl-q__note' }, s)),
      tierList.length ? el('ul', { class: 'pl-q__tiers' }, tierList.map((t) => el('li', {}, el('span', { class: 'chip' }, `Tier ${t.tier}`), el('span', {}, `${t.words.replace(/^Tier \d: /, '')}. ${sentence(t.basis)}`)))) : null,
      shown.length ? el('ul', { class: 'pl-q__flags' }, shown.map((f) => el('li', {}, f.text))) : null,
      rest.length ? limitsDetails(`More assumptions behind these figures (${rest.length})`, rest.map((f) => f.text)) : null);
  }
  const section = (hid, title, main, aside, cls = null) => el('section', { class: ['pl-section', cls], 'aria-labelledby': hid },
    el('h2', { id: hid }, title),
    el('div', { class: 'pl-section__body' }, el('div', { class: 'pl-section__main' }, main), aside));
  const scrollTable = (name, table) => el('div', { class: 'pl-tablewrap', role: 'region', 'aria-label': name, tabindex: 0 }, table);

  function drawAltitudeChart(result) {
    const g = L.altitudeChart(result, narrow.matches ? { width: 360, height: 280, padLeft: 44, padRight: 6 } : { width: 900, height: 340 });
    const node = svg('svg', { class: 'pl-chart', viewBox: `0 0 ${g.width} ${g.height}`, role: 'img', 'aria-label': g.summary });
    for (const t of g.yTicks) {
      node.append(
        svg('line', { x1: g.plot.left, x2: g.plot.right, y1: t.y, y2: t.y, class: 'pl-chart__grid' }),
        svg('text', { x: g.plot.left - 6, y: t.y + 4, 'text-anchor': 'end', class: 'pl-chart__text' }, fmtNum(t.altM)));
    }
    node.append(svg('path', { d: g.sleepLine, class: 'pl-chart__sleepline' }));
    for (const d of g.days) {
      const x = d.cx - g.barW / 2;
      if (d.high) {
        node.append(
          svg('line', { x1: d.cx, x2: d.cx, y1: d.sleep.yTypical, y2: d.high.yTypical, class: 'pl-chart__stem' }),
          svg('rect', { x, y: d.high.yTop - 1.5, width: g.barW, height: Math.max(3, d.high.yBottom - d.high.yTop + 3), class: 'pl-chart__high' },
            svg('title', {}, `Day ${d.index + 1}: high point ${d.high.name}, ${fmtNum(d.high.min)}\u2013${fmtNum(d.high.max)} m listed`)));
      }
      node.append(
        svg('rect', { x, y: d.sleep.yTop - 1.5, width: g.barW, height: Math.max(3, d.sleep.yBottom - d.sleep.yTop + 3), class: 'pl-chart__sleep' },
          svg('title', {}, `Night ${d.index + 1}: sleeping at ${d.sleep.name}, ${fmtNum(d.sleep.min)}\u2013${fmtNum(d.sleep.max)} m listed`)),
        svg('line', { x1: x - 2, x2: x + g.barW + 2, y1: d.sleep.yTypical, y2: d.sleep.yTypical, class: 'pl-chart__typical' }));
      if (d.isSummitDay) node.append(svg('text', { x: Math.min(d.cx, g.plot.right - 34), y: g.plot.top - 4, 'text-anchor': 'middle', class: 'pl-chart__text pl-chart__text--strong' }, 'summit day'));
    }
    for (const l of g.lines) {
      node.append(
        svg('line', { x1: g.plot.left, x2: g.plot.right, y1: l.y, y2: l.y, class: 'pl-chart__line' }),
        svg('text', { x: g.plot.left + 6, y: l.y - 5, class: 'pl-chart__text pl-chart__text--strong' }, l.label));
    }
    for (const t of g.xTicks) node.append(svg('text', { x: t.x, y: g.plot.bottom + 15, 'text-anchor': 'middle', class: 'pl-chart__text' }, t.label));
    node.append(
      svg('text', { x: (g.plot.left + g.plot.right) / 2, y: g.height - 3, 'text-anchor': 'middle', class: 'pl-chart__text' }, 'Day of the plan'),
      svg('text', { x: 4, y: g.plot.top + 2, class: 'pl-chart__text' }, 'm'));
    return node;
  }

  function nightsTable(result) {
    const rows = L.nightRows(result);
    return el('table', { class: 't pl-nights' },
      el('thead', {}, el('tr', {}, ['Night', 'Sleeping point (listed range)', 'High point', 'Gain on the night before', 'Ascent-rule findings for review'].map((h) => el('th', { scope: 'col' }, h)))),
      el('tbody', {}, rows.map((r) => el('tr', { 'data-night': r.index, class: r.findings.length ? 'has-finding' : null },
        el('th', { scope: 'row' }, `${r.night}`, el('span', { class: 'pl-sub' }, L.fmtDateText(r.date, { year: false })), r.isSummitDay && el('span', { class: 'chip chip--sample' }, 'Summit day')),
        el('td', {}, r.sleepName, el('span', { class: 'pl-sub' }, r.sleepAlt)),
        el('td', {}, r.highName ? [r.highName, el('span', { class: 'pl-sub' }, r.highAlt)] : el('span', { class: 'pl-sub' }, 'same as the sleeping point')),
        el('td', {}, r.gainText),
        el('td', { class: 'pl-nights__findings' },
          r.findings.map((f) => el('p', { class: 'pl-finding' }, el('span', { class: 'chip chip--sample' }, 'Finding'), ' ', el('strong', {}, `${f.who}: `), f.detail)),
          r.unchecked.map((u) => el('p', { class: 'pl-finding' }, el('span', { class: 'chip' }, 'Not checked'), ' ', el('strong', {}, `${u.who}: `), sentence(u.reason))),
          r.overruns && el('p', { class: 'pl-finding' }, r.overruns),
          !r.findings.length && !r.unchecked.length && !r.overruns && el('span', { class: 'pl-sub' }, 'no finding from the rules checked'))))));
  }

  function memberCard(m, result) {
    const w = narrow.matches ? 340 : 560;
    const fact = (name, value, note = null) => el('div', { class: 'pl-fact' }, el('dt', {}, name), el('dd', {}, el('span', { class: 'num' }, value), note && el('span', { class: 'pl-sub' }, note)));
    const stamp = (iso) => (iso ? L.fmtStamp({ local: new Date(Date.parse(iso) + result.utcOffsetMinutes * 60000).toISOString() }) : null);
    const o = m.oxygen;
    return el('article', { class: 'pl-card', 'data-member': m.memberId },
      el('h3', {}, m.label),
      el('p', { class: 'pl-sub' }, m.priorText),
      el('dl', { class: 'pl-facts' },
        fact('Modelled acclimatised altitude at the end', L.rangeText(m.acclimatisedEnd, { unit: 'm' }), 'unvalidated above about 5,500 m'),
        fact('Hours above 8,000 m in the plan', L.rangeText(m.hoursAbove8000, { unit: 'h', digits: 1 }), `envelope of three runs, not a statistical interval${m.exposureNote ? `; ${m.exposureNote}` : ''}`),
        fact('Hours above 5,500 m in the plan', L.rangeText(m.hoursAbove5500, { unit: 'h', digits: 0 }), m.exposureNote),
        fact('Ascent-rule findings', `${m.breachCount}`, `${m.wmsBreachCount} against the WMS rule${m.uncheckedCount ? `; ${m.uncheckedCount} night not checked` : ''}. Prompts for review, listed in the table of nights.`),
        o && fact('Oxygen carried', `${fmtNum(o.litresTotal)} L`, `${o.bottles} bottle${o.bottles === 1 ? '' : 's'}; ${fmtNum(o.flowLpmClimb, 1)} L/min climbing, ${fmtNum(o.flowLpmSleep, 1)} L/min sleeping, from ${wpName(o.startAtWaypointId)}`),
        o && fact('Oxygen remaining at the end', L.rangeText(o.remainingEnd, { unit: 'L' }),
          o.upperBoundOnly ? 'An upper bound only: a leg on oxygen has no sourced duration, so its use cannot be computed.' : 'low end: longest durations less a 10 % allowance; high end: shortest durations, ideal arithmetic'),
        o && (o.depletedEarliest || o.depletedLatest) && fact('Supply runs out',
          o.depletedEarliest && o.depletedLatest
            ? (o.depletedEarliest === o.depletedLatest ? `${stamp(o.depletedEarliest)} (one time: the runs do not differ)` : `${stamp(o.depletedEarliest)} to ${stamp(o.depletedLatest)}`)
            : `in some runs only: ${stamp(o.depletedEarliest ?? o.depletedLatest)}`,
          `by the arithmetic of the use convention; earliest: longest durations and the supply less a 10 % allowance, latest: shortest durations, ideal arithmetic${o.upperBoundOnly ? '. A leg on oxygen has no sourced duration, so use on it is not counted and these times are late-side' : ''}`)),
      el('figure', { class: 'pl-fig' },
        bandChart({
          timesMs: m.series.timesMs, median: m.series.acclimatised.expected, min: m.series.acclimatised.min, max: m.series.acclimatised.max,
          threshold: { value: 5500, label: '5,500 m: unvalidated above' }, yMax: 9000, width: w, height: 130, tone: 'accent',
          ariaLabel: `Modelled acclimatised altitude of ${m.label} at the end of each day, as a range. It ends at ${L.rangeText(m.acclimatisedEnd, { unit: 'm' })}.`,
        }),
        el('figcaption', { class: 'pl-sub' }, 'Modelled acclimatised altitude at the end of each day, 0 to 9,000 m. Band: the range across the three runs and the slow and fast responder assumptions. Line: the midpoint run.')),
      o && el('figure', { class: 'pl-fig' },
        bandChart({
          timesMs: m.series.timesMs, median: m.series.oxygen.expected, min: m.series.oxygen.min, max: m.series.oxygen.max,
          yMax: Math.max(1, o.litresTotal), width: w, height: 110, tone: 'weather',
          ariaLabel: `Oxygen remaining for ${m.label} at the end of each day, as a range. It ends at ${L.rangeText(o.remainingEnd, { unit: 'L' })}.`,
        }),
        el('figcaption', { class: 'pl-sub' }, `Oxygen remaining at the end of each day, 0 to ${fmtNum(o.litresTotal)} L. Where the band stops, only an upper bound is known.`)));
  }

  function weatherBlock(sm) {
    const w = sm.weather;
    const series = store.get().weatherSeries;
    const sampleSeries = series?.sample === true || series?.meta?.sample === true;
    if (!w) return el('p', {}, 'No forecast was loaded when this was simulated, so no wind is shown over the push.');
    const head = el('p', { class: 'pl-wx__head' }, sampleSeries && sampleChip(), sampleSeries && ' ',
      `Model output at ${fmtNum(w.altM)} m from ${L.fmtStamp(w.interval.start)} to ${L.fmtStamp(w.interval.end)}. Interval: ${w.interval.basis}. Models: ${w.models.join(', ') || 'none'}.`);
    if (w.coverage === 'none') {
      return [head, el('p', { class: 'pl-wx__none' }, 'The loaded forecast has no step inside that interval, so no wind is shown. The forecast and the plan\u2019s dates do not meet; the wind limit panel shows both.')];
    }
    const fb = w.frostbiteTimeBand;
    const cw = w.candidateWindows;
    const yes = (v) => (v === null ? 'not known' : v ? 'yes' : 'no');
    return [head,
      w.coverage === 'partial' && el('p', { class: 'pl-wx__none' }, `The forecast covers only part of the interval (${w.stepsInInterval} hourly steps inside it).`),
      el('dl', { class: 'pl-facts' },
        el('div', { class: 'pl-fact' }, el('dt', {}, 'Wind over the push, all models'), el('dd', {}, el('span', { class: 'num' }, w.windKmh ? `${fmtNum(w.windKmh.min)}\u2013${fmtNum(w.windKmh.max)} km/h` : L.NO_SOURCED),
          w.windKmh && el('span', { class: 'pl-sub' }, `model median ${fmtNum(w.windKmh.medianMin)}\u2013${fmtNum(w.windKmh.medianMax)} km/h; free-air values, ridge gusts can be higher`))),
        el('div', { class: 'pl-fact' }, el('dt', {}, 'Temperature'), el('dd', {}, el('span', { class: 'num' }, w.tempC ? `${fmtNum(w.tempC.min)} to ${fmtNum(w.tempC.max)} \u00b0C` : L.NO_SOURCED))),
        el('div', { class: 'pl-fact' }, el('dt', {}, 'Wind chill (sea-level index)'), el('dd', {}, el('span', { class: 'num' }, w.windChillC ? `${fmtNum(w.windChillC.min)} to ${fmtNum(w.windChillC.max)} \u00b0C` : L.NO_SOURCED),
          fb && el('span', { class: 'pl-sub' }, `frostbite time band for exposed skin: ${fb.atColdest.band.replace(/-/g, ' ')} at the coldest, ${fb.atMildest.band.replace(/-/g, ' ')} at the mildest`))),
        w.atExpectedArrival && el('div', { class: 'pl-fact' }, el('dt', {}, 'At the expected summit arrival'), el('dd', {},
          el('span', { class: 'num' }, w.atExpectedArrival.windKmh ? `${fmtNum(w.atExpectedArrival.windKmh.min)}\u2013${fmtNum(w.atExpectedArrival.windKmh.max)} km/h` : L.NO_SOURCED),
          el('span', { class: 'pl-sub' }, `series step ${L.fmtStamp(w.atExpectedArrival.seriesTime)}`)))),
      cw ? el('div', { class: 'pl-wx__windows' },
        el('p', {}, `Your limit ${fmtNum(cw.thresholdKmh)} km/h (your own input): ${cw.windows.length} candidate window${cw.windows.length === 1 ? '' : 's'} in the series, ${cw.windows.filter((x) => x.overlapsPush).length} overlapping the push interval.`),
        cw.windows.length ? el('ul', {}, cw.windows.map((x) => el('li', {},
          `Candidate window ${L.fmtStamp(x.start)} to ${L.fmtStamp(x.end)} (${fmtNum(x.hours)} h): overlaps the push interval for ${fmtNum(x.overlapHours, 1)} h; covers the whole interval: ${yes(x.coversWholeInterval)}; contains the expected summit arrival: ${yes(x.containsExpectedSummitArrival)}.`,
          x.modelAgreement?.level ? ` Model agreement ${x.modelAgreement.level}: ${(x.modelAgreement.reasons ?? []).join('; ')}.` : ''))) : null,
        el('p', { class: 'pl-sub' }, w.candidateWindowsNote, ' Agreement between models is not confidence that a window will occur.'),
        cw.caveats?.length ? limitsDetails(`Caveats on candidate windows (${cw.caveats.length})`, cw.caveats) : null)
        : el('p', { class: 'pl-sub' }, w.candidateWindowsNote)];
  }

  function summitSection(result) {
    const sm = L.summitModel(result, route);
    const hid = `${id}-summit-h`;
    if (!sm) return section(hid, 'Summit day', el('p', {}, 'No summit push is entered, so the summit day is not timed.'), null);
    const sd = result.summitDay;
    const utcOnly = result.utcOffsetSource === 'assumed-utc';
    const partWords = { ascent: 'Up', descent: 'Down', 'ascent-total': 'Ascent total', 'descent-total': 'Descent total' };
    const table = el('table', { class: 't pl-legs' },
      el('thead', {}, el('tr', {}, ['Leg', 'Shortest (h)', 'Expected (h)', 'Longest (h)', 'Arrival, earliest', 'Arrival, expected', 'Arrival, latest', 'Duration from'].map((h) => el('th', { scope: 'col' }, h)))),
      el('tbody', {}, sm.rows.map((r) => el('tr', { class: r.part.endsWith('total') ? 'is-total' : null, 'data-leg': r.key },
        el('th', { scope: 'row' }, el('span', { class: 'pl-sub' }, partWords[r.part]), `${r.from} to ${r.to}`),
        !r.known ? el('td', { colspan: 3, class: 'pl-legs__none' }, L.NO_SOURCED)
          : r.hours.single ? el('td', { colspan: 3, class: 'pl-legs__single', 'data-single': '' }, r.hours.expected, el('span', { class: 'pl-sub' }, L.SINGLE_FIGURE))
            : [el('td', {}, r.hours.min), el('td', {}, r.hours.expected), el('td', {}, r.hours.max)],
        r.arrival ? (r.arrival.single ? el('td', { colspan: 3, class: 'pl-legs__single', 'data-single': '' }, r.arrival.expected, el('span', { class: 'pl-sub' }, L.SINGLE_FIGURE))
          : [el('td', {}, r.arrival.earliest), el('td', {}, r.arrival.expected), el('td', {}, r.arrival.latest)])
          : el('td', { colspan: 3, class: 'pl-legs__none' }, r.part === 'descent' ? 'descent legs are not timed one by one' : 'no time: a duration is missing'),
        el('td', {}, r.source)))));
    const fact = (name, value, note = null) => el('div', { class: 'pl-fact' }, el('dt', {}, name), el('dd', {}, el('span', { class: 'num' }, value), note && el('span', { class: 'pl-sub' }, note)));
    const oxy = sm.members.filter((m) => m.oxygen);
    const main = [
      el('dl', { class: 'pl-facts pl-facts--row' },
        fact('Push start', sm.start, `from ${sm.fromName}${sm.eveningStart ? ', the evening before the summit day' : ''}; ${L.fmtOffset(result.utcOffsetMinutes)}${utcOnly ? ', which is UTC and not local time: no offset is stated' : ''}`),
        fact('Turnaround', sm.turnaround ?? 'none entered', sm.turnaround ? 'your own figure' : null),
        fact('Sunrise and sunset', sm.daylight.none ? (sm.daylight.withheld ? 'withheld' : 'none this day') : `${sm.daylight.sunrise} and ${sm.daylight.sunset}`,
          sm.daylight.none ? `${sm.daylight.none}${sm.daylight.withheld ? '. Enter a UTC offset beside the start date to get them' : ''}`
            : `flat sea-level horizon, ${L.fmtOffset(result.utcOffsetMinutes)}${sm.daylight.startBeforeSunrise ? `; the push starts ${sm.daylight.startBeforeSunrise}` : ''}`)),
      scrollTable('Summit day legs', table),
      el('div', { class: 'pl-margin', 'data-margin': sm.margin ? 'range' : 'none' },
        el('h3', {}, 'Margin against the turnaround time'),
        sm.margin
          ? [el('p', { class: 'pl-margin__value' }, el('span', { class: 'num' }, `Summit arrival ${sm.margin.text} the turnaround time`),
            el('span', { class: 'pl-sub' }, sm.margin.single ? ` ${L.SINGLE_FIGURE}` : ` expected ${sm.margin.expected}`)),
            el('ul', { class: 'pl-margin__facts' }, sm.margin.facts.map((f) => el('li', {}, f))),
            el('p', { class: 'pl-sub' }, 'A range of clock arithmetic on the listed durations. Negative margins are stated as \u201cafter\u201d; nothing here says what to do about them.')]
          : el('p', {}, `No margin is given: ${sm.marginNote}.`)),
      el('dl', { class: 'pl-facts' },
        fact('Summit arrival against sunset', sm.daylight.summitArrival ?? sm.daylight.noComparison ?? L.NO_SOURCED),
        fact(`Back at ${sm.returnName} against sunset`, sm.daylight.back ?? sm.daylight.noComparison ?? L.NO_SOURCED, 'no time at the summit, queues or rests are included, so return times are early-side'),
        sm.impliedDescent && fact('Descent implied by the route\u2019s round-trip figure', sm.impliedDescent, 'round trip minus ascent; wide by construction'),
        sd.routeText.hoursRoundTrip && fact('Round trip in the route data', `${fmtNum(sd.routeText.hoursRoundTrip.min)}\u2013${fmtNum(sd.routeText.hoursRoundTrip.max)} h`, 'the route data does not say which camp it starts from')),
      oxy.length ? scrollTable('Oxygen on the summit day', el('table', { class: 't pl-oxy' },
        el('thead', {}, el('tr', {}, ['Member', 'At push start', 'Needed, up and down', 'Supply minus need'].map((h) => el('th', { scope: 'col' }, h)))),
        el('tbody', {}, oxy.map((m) => el('tr', {},
          el('th', { scope: 'row' }, m.label, el('span', { class: 'pl-sub' }, `${fmtNum(m.oxygen.flowLpmClimb, 1)} L/min climbing`)),
          el('td', {}, m.oxygen.atStart), el('td', {}, m.oxygen.required, m.oxygen.missing.length ? el('span', { class: 'pl-sub' }, `missing: ${m.oxygen.missing.join('; ')}`) : null),
          el('td', {}, m.oxygen.margin)))))) : null,
      el('div', { class: 'pl-wx' }, el('h3', {}, 'Wind over the push'), weatherBlock(sm)),
    ];
    return section(hid, `Summit day \u00b7 ${L.fmtDateText(sm.date)}`, main, qualifiers(result, {
      tiers: ['legHours', 'expectedValue', 'impliedDescent', 'assumedVerticalRate', 'paceScaling', 'daylight', 'summitWeather'],
      notes: sm.singleFigureLegs.length ? [`One listed figure, spread not known: ${sm.singleFigureLegs.join('; ')}.`] : [],
      flags: ['SINGLE_FIGURE', 'NO_OFFSET_STATED', 'EXPECTED_MIDPOINT', 'NO_SOURCED_VALUE', 'NO_TIME_AT_SUMMIT', ...(sd.turnaround ? ['TURNAROUND_CONVENTION'] : []), ...(sd.weather ? ['WEATHER_OVER_PUSH'] : [])],
      more: ['DESCENT_FROM_ROUND_TRIP', 'DAYLIGHT', 'ASSUMED_VERTICAL_RATE', 'PACE_SCALING', 'OXYGEN_USE_CONVENTION', 'OXYGEN_UNKNOWN_LEGS',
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
      fill(ui.list, el('li', { class: 'pl-sub' }, 'Press Play on terrain, or move the slider, to place the planned positions.'));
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
      el('span', { class: 'chip' }, `Planned \u00b7 ${p.label}`), ' ',
      el('strong', {}, `${sentence(p.runWords).replace(/\.$/, '')}: `),
      `${p.words}${isNum(p.altM) && p.state !== 'beyond-sourced' ? `, about ${fmtNum(p.altM)} m` : ''}.`)));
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
    S.playback.ui = null;
    S.playback.utcOnly = result.utcOffsetSource === 'assumed-utc';
    if (!model) return null;
    const hid = `${id}-play-h`;
    if (!model.playable) return section(hid, 'Planned summit day on the terrain', el('p', {}, model.reason), null);
    const steps = Math.ceil((model.endMs - model.startMs) / model.stepMs);
    const now = () => { const t = Date.parse(store.get().now); return S.playback.active && Number.isFinite(t) ? t : model.startMs; };
    const play = el('button', { type: 'button', class: 'btn btn--primary pl-play' }, 'Play on terrain');
    const back = el('button', { type: 'button', class: 'btn', 'aria-label': `Step back ${L.PLAYBACK_STEP_MINUTES} minutes` }, `\u2212${L.PLAYBACK_STEP_MINUTES} min`);
    const fwd = el('button', { type: 'button', class: 'btn', 'aria-label': `Step forward ${L.PLAYBACK_STEP_MINUTES} minutes` }, `+${L.PLAYBACK_STEP_MINUTES} min`);
    const stop = el('button', { type: 'button', class: 'btn', disabled: true }, 'Stop and put the clock back');
    const slider = el('input', { type: 'range', id: `${id}-play-t`, min: 0, max: steps, step: 1, value: 0 });
    const out = el('output', { class: 'pl-play__out num', for: `${id}-play-t` });
    const list = el('ul', { class: 'pl-play__list', 'aria-label': 'Planned positions at the playback time' });
    const clockNote = el('p', { class: 'pl-sub' });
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

    if (!embedded && !S.terrainView) {
      S.terrainView = ctx.createTerrainView(terrainHost, { terrain: store.get().terrain, route, peak, straightLinks: true });
      S.terrainView.setLayers({ route: true, camps: true, tracks: true, hazards: false, wind: false });
      disposers.push(() => { S.terrainView?.dispose(); S.terrainView = null; });
    }
    const main = [
      el('div', { class: 'pl-play__controls' }, play, back, fwd, stop,
        el('div', { class: 'pl-play__time' }, el('label', { for: `${id}-play-t` }, 'Time on the planned summit day'), slider, out)),
      embedded
        ? el('p', { class: 'pl-play__embedded' }, 'Inside the 3D host this page does not draw terrain, and planned positions are not sent to the host: its markers are tracked positions only. The planned positions are listed here; the standalone page shows them on the terrain.')
        : terrainHost,
      model.notPlaced.length ? el('p', { class: 'pl-play__notplaced', role: 'note' },
        el('strong', {}, 'Part of this push is not shown on the terrain. '),
        `${model.notPlaced.map((w) => `${w.name} is ${w.reason}`).join('. ')}. While the plan is at or on a leg to ${model.notPlaced.length > 1 ? 'one of these waypoints' : 'this waypoint'}, the planned position is listed below in words and no marker is drawn.`) : null,
      el('h3', {}, 'Planned positions at the playback time'),
      list, clockNote,
      waypointStatusList(placement, { statusLine: core.routes.waypointStatusLine, notes: core.routes.placementNotes(placement, { straightLinks: !embedded }).slice(1) }),
    ];
    const aside = qualifiers(result, {
      notes: [L.PLANNED_NOTE, model.limit, model.singleFigure
        ? 'One marker: the route data lists one figure for each leg of this push, so there is no range to show. The spread is not known.'
        : 'Three markers: the shortest listed durations (min), the midpoints (mid) and the longest (max). They are the ends and middle of a range, not three teams.'].filter(Boolean),
      tiers: ['legHours', 'expectedValue'],
      flags: ['SINGLE_FIGURE', 'CAMP_POSITIONS', 'NO_TIME_AT_SUMMIT', 'NO_OFFSET_STATED'],
      more: ['DAY_MODEL', 'EXPECTED_MIDPOINT', 'NO_SOURCED_VALUE'],
    });
    return section(hid, 'Planned summit day on the terrain', main, aside, 'pl-playback');
  }

  function showStale() {
    const n = resultsEl.querySelector('.pl-stale');
    if (n) n.hidden = !cur().stale;
  }

  function renderResults() {
    stopPlayback();
    const v = cur();
    const r = v.result;
    if (!r) {
      S.playback.model = null;
      S.playback.ui = null;
      fill(resultsEl, el('section', { class: 'pl-section pl-empty', 'aria-labelledby': `${id}-res-h` },
        el('h2', { id: `${id}-res-h`, tabindex: -1 }, `Simulation of \u201c${v.name}\u201d`),
        el('p', {}, 'Not simulated yet. \u201cSimulate this plan\u201d plays the plan forward and shows what follows from it as ranges: altitude against time, ascent-rule findings, acclimatisation, hours above 8,000 m, oxygen and the summit day.')));
      return;
    }
    const members = L.memberRows(r);
    const anyOxygen = members.some((m) => m.oxygen);
    const header = el('section', { class: 'pl-section pl-reshead', 'aria-labelledby': `${id}-res-h` },
      el('h2', { id: `${id}-res-h`, tabindex: -1 }, `Simulation of \u201c${v.name}\u201d`),
      el('div', { class: 'pl-reshead__chips' },
        r.isTemplate && chip('Template itinerary, unedited', { tone: 'sample' }),
        el('span', { class: 'chip chip--alert pl-stale', hidden: !v.stale }, 'Entries changed since this run'),
        chip(r.route.sourceVerified ? 'Route figures: checked at source in part' : 'Route figures: not checked at source'),
        !r.route.allWaypointPositionsVerified && chip('Some camp positions unverified'),
        r.utcOffsetSource === 'assumed-utc' && chip('No UTC offset: clock times are UTC, not local', { tone: 'alert' })),
      el('p', {}, r.label),
      el('p', { class: 'pl-sub' }, `${sentence(r.route.sourceNote)} ${r.limits[3] ?? ''}`),
      el('p', { class: 'pl-sub' }, `${r.summary.nights} nights from ${L.fmtDateText(r.startDate)}. ${r.utcOffsetSource === 'assumed-utc'
        ? 'Clock times are UTC+00:00, which is UTC and not local time: neither the plan nor the route states an offset. Sunrise and sunset are withheld.'
        : L.offsetInfo({ utcOffsetMinutes: r.utcOffsetSource === 'plan' ? r.utcOffsetMinutes : undefined }, route, peak).text}`));

    const chartSection = section(`${id}-chart-h`, 'Altitude against time',
      [el('figure', { class: 'pl-fig' }, drawAltitudeChart(r),
        el('figcaption', { class: 'pl-legend' },
          el('span', {}, el('i', { class: 'pl-key pl-key--sleep' }), 'Sleeping altitude: listed range, line at the typical figure'),
          el('span', {}, el('i', { class: 'pl-key pl-key--high' }), 'High point of the day: listed range'),
          el('span', {}, el('i', { class: 'pl-key pl-key--line' }), '5,500 m and 8,000 m')))],
      qualifiers(r, {
        notes: [`Highest sleeping altitude ${L.rangeText(r.summary.highestSleepAltM, { unit: 'm', expected: false })} as listed.`],
        tiers: ['dayModel'], flags: ['CAMP_POSITIONS', 'DAY_MODEL'], more: ['SCHEMATIC_MOVE_HOURS', 'APPROACH_NOT_MODELLED'],
      }));

    const nightsSection = section(`${id}-nights-h`, 'Nights and ascent-rule findings',
      [scrollTable('Nights and ascent-rule findings', nightsTable(r))],
      qualifiers(r, {
        notes: [r.team[0].ascentProfile.note, 'Gain is the change in typical listed sleeping altitude from the night before.'],
        tiers: ['checkAscentProfile'], flags: ['ASCENT_RULE_TYPICAL', 'WMS_RULE', 'APPROACH_NOT_MODELLED'], more: ['LOW_ALTITUDE_THRESHOLD', 'FIRST_NIGHT_UNCHECKED', 'AMS_DATA_SCOPE'],
      }));

    const teamSection = section(`${id}-acc-h`, 'Acclimatisation, time high and oxygen, by member',
      [el('div', { class: 'pl-cards' }, members.map((m) => memberCard(m, r)))],
      qualifiers(r, {
        statements: [r.statements.unvalidatedAbove5500M, r.statements.populationLevel],
        tiers: ['step', 'acclimatisationSummary', 'priorAcclimatisation', 'scenarioEnvelope', ...(anyOxygen ? ['oxygenUse', 'effectiveAltitudeOnOxygen'] : [])],
        flags: ['SCENARIO_ENVELOPE', ...(r.summary.exposure.placeholder ? ['SCHEMATIC_MOVE_HOURS'] : []), ...(anyOxygen ? ['OXYGEN_USE_CONVENTION'] : [])],
        more: ['PRIOR_ACCLIMATISATION', 'APPROACH_NOT_MODELLED', 'ACCLIM_DESIGN_ASSUMPTION', 'HB_MASS', 'DETERIORATION', 'VO2_LINEAR_EXTRAPOLATED', 'OXYGEN_UNKNOWN_LEGS',
          'OXYGEN_LARGEST_UNRESOLVED', 'OXYGEN_MASK_EFFICIENCY', 'OXYGEN_VENTILATION', ...r.flags.filter((f) => f.source === 'plan').map((f) => f.id)],
      }));

    const bySource = new Map();
    for (const f of r.flags) { if (!bySource.has(f.source)) bySource.set(f.source, []); bySource.get(f.source).push(f.text); }
    const everything = el('section', { class: 'pl-section pl-all', 'aria-labelledby': `${id}-all-h` },
      el('h2', { id: `${id}-all-h` }, 'The full list for this run'),
      el('p', { class: 'pl-sub' }, 'Each block above carries its own qualifiers. This is the complete list the simulator returned, for reference.'),
      limitsDetails(`Limits of the simulation (${r.limits.length})`, r.limits),
      limitsDetails(`Tiers (${r.tiers.length})`, r.tiers.map((t) => `${t.item} (${t.source}): ${(L.TIER_WORDS[t.tier] ?? `Tier ${t.tier}`)}. ${sentence(t.basis)}`)),
      [...bySource].map(([source, texts]) => limitsDetails(`Assumptions and flags from ${source} (${texts.length})`, texts)));

    fill(resultsEl, header, chartSection, nightsSection, teamSection, summitSection(r), playbackSection(r), everything);
    S.terrainView?.resize?.();
    drawPlayback(null);
  }

  function simulate() {
    const v = cur();
    const st = store.get();
    const out = L.runPlan(v.plan, { route, peak, weatherSeries: st.weatherSeries, thresholdKmh: st.thresholdKmh });
    if (!out.ok) {
      say(`Not simulated: ${out.problems.length} entr${out.problems.length === 1 ? 'y needs' : 'ies need'} attention. ${out.problems[0].where}: ${sentence(out.problems[0].message)}`);
      refresh();
      checkPanel.scrollIntoView({ block: 'nearest' });
      return;
    }
    v.result = out.result;
    v.stale = false;
    renderResults();
    say(`Simulated \u201c${v.name}\u201d: ${out.result.summary.nights} nights. Results are below the form.`);
    resultsEl.querySelector('h2')?.focus({ preventScroll: true });
    resultsEl.scrollIntoView({ block: 'start', behavior: 'auto' });
  }

  // ---------- compare ----------
  function renderCompare() {
    const c = S.compare;
    const n = S.variants.length;
    const hid = `${id}-cmp-h`;
    if (n < 2) {
      fill(compareEl, el('h2', { id: hid }, 'Compare two variants'),
        el('p', {}, 'One variant is open. Duplicate it, change the copy, and the two can be set side by side here.'));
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
    const run = el('button', { type: 'button', class: 'btn btn--primary', disabled: c.a === c.b }, 'Compare side by side');
    run.addEventListener('click', () => {
      const st = store.get();
      const results = [];
      for (const i of [c.a, c.b]) {
        const v = S.variants[i];
        const out = L.runPlan(v.plan, { route, peak, weatherSeries: st.weatherSeries, thresholdKmh: st.thresholdKmh });
        if (!out.ok) {
          c.table = null;
          c.error = `\u201c${v.name}\u201d cannot be simulated yet (${out.problems[0].where}: ${out.problems[0].message}), so there is nothing to set side by side. Open that variant and see \u201cCheck of the entries\u201d.`;
          renderCompare();
          return;
        }
        v.result = out.result;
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
    fill(compareEl,
      el('h2', { id: hid }, 'Compare two variants'),
      el('div', { class: 'pl-compare__pick' }, pick('a', 'First variant'), pick('b', 'Second variant'), run),
      c.a === c.b && el('p', { class: 'pl-sub' }, 'Choose two different variants.'),
      c.error && el('p', { class: 'pl-compare__error', role: 'alert' }, c.error),
      t && el('div', { class: 'pl-section__body' },
        el('div', { class: 'pl-section__main' },
          el('p', {}, t.label, ' ', c.stale && el('span', { class: 'chip chip--alert' }, 'Entries changed since this comparison')),
          scrollTable('Two variants side by side', el('table', { class: 't pl-cmp' },
            el('thead', {}, el('tr', {}, ['Figure', c.names[0], c.names[1], 'Do the ranges overlap'].map((h) => el('th', { scope: 'col' }, h)))),
            el('tbody', {}, t.rows.map((r) => el('tr', { 'data-metric': r.metric },
              el('th', { scope: 'row' }, r.label, r.member && el('span', { class: 'pl-sub' }, r.member)),
              el('td', {}, r.a, r.noteA && el('span', { class: 'pl-sub' }, r.noteA)), el('td', {}, r.b, r.noteB && el('span', { class: 'pl-sub' }, r.noteB)), el('td', {}, r.overlap))))))),
        el('aside', { class: 'pl-q', 'aria-label': 'What qualifies this comparison' },
          label('What qualifies this comparison'),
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
    if (next.thresholdKmh !== prev.thresholdKmh || next.weatherSeries !== prev.weatherSeries) {
      for (const v of S.variants) markStale(v);
      refresh();
    }
  }));
  const onNarrow = () => renderResults();
  narrow.addEventListener('change', onNarrow);
  disposers.push(() => narrow.removeEventListener('change', onNarrow));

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
