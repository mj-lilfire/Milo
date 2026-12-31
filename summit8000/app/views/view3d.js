// 3D view: full-bleed terrain with a minimal overlay. Stand at a waypoint or orbit freely,
// move the sun through the scenario day, check the geometric line of sight between two
// points and read the terrain height under the cursor. Everything shown is a fact of the
// terrain model (its grid and source are read from the terrain file) or of the route data, with
// its range; nothing here is a verdict.

import { el, fill, chip, limitsDetails, waypointStatusList, fmtNum, fmtRange, NO_VALUE, CONTROLS_HELP, summitHeightNote } from '../ui.js';
import { segments } from '../glass.js';
import { floating, stripFor, option } from '../float.js';
import { LIMITS as SOLAR_LIMITS } from '../solar.js';
import { createFlyover } from './flyover.js';
import { createPlayControl } from './weather-control.js';
import * as L from './view3d-logic.js';

const CSS_ID = 'view3d-css';
const PICK = '__pick';
const WEATHER = [
  { id: 'clear', label: 'Clear', enabled: true },
  { id: 'valley-cloud', label: 'Valley cloud', enabled: false },
  { id: 'jet-wind', label: 'Jet-stream wind', enabled: false },
  { id: 'storm', label: 'Storm', enabled: false },
];
const LOS_TONE = { clear: null, blocked: 'alert', unsettled: 'sample', unknown: null }; // never green: it is geometry, not a verdict

const shortName = (name) => String(name ?? '').replace(/\s*\(.*\)\s*$/, '');
const altText = (w) => (Math.round(w.altMinM) === Math.round(w.altMaxM) ? `${fmtNum(w.altM)} m` : `${fmtRange(w.altMinM, w.altMaxM)} m`);

function ensureCss() {
  for (const [id, file] of [[CSS_ID, './view3d.css'], ['flyover-css', './flyover.css']]) {
    if (!document.getElementById(id)) document.head.append(el('link', { id, rel: 'stylesheet', href: new URL(file, import.meta.url).href }));
  }
}

let cleanup = null;

function mount(host, ctx) {
  ensureCss();
  const { store, core } = ctx;
  const st = store.get();
  const { route, peak, terrain, scenario } = st;
  if (!route || !peak) throw new Error('no route is selected');

  // Only waypoints placed on the terrain can be stood at or sighted from; the others are
  // listed, greyed in the menus, and their listed positions are never used.
  const placement = core.routes.routePlacement(route, peak, terrain ?? null);
  const poly = placement.placed;
  const summitWp = placement.waypoints.at(-1);
  const summit = summitWp?.placed ? summitWp : null;
  const fromSummit = (x, y) => L.fromSummitText(x, y, core.routes.summitKm(peak));
  const notPlacedOptions = () => placement.notPlaced.map((w) => el('option', { value: `x:${w.id}`, disabled: true }, `${shortName(w.name)} \u00b7 not placed on the terrain`));
  const tz = scenario?.localTime ?? { utcOffsetMinutes: 0, label: 'UTC' };
  const elevPm = terrain?.elevUncertainty?.plusMinusM ?? null;
  // Words for the terrain in hand: its grid spacing and source, read from the file's metadata.
  const words = terrain ? core.terrain.terrainWording(terrain) : null;
  // The allowance at a point: larger where the block around it is filled from the 30 m model.
  const pmAt = (x, y) => (terrain?.elevAllowanceAt && Number.isFinite(x) && Number.isFinite(y) && terrain.inBounds(x, y) ? terrain.elevAllowanceAt(x, y) : (elevPm ?? 0));
  const disposers = [];
  // Inside a 3D host the terrain is the host's: this view sets the viewpoint, sun and weather
  // there and reads back the host's camera and picked points.
  const embedded = ctx.embed?.embedded === true;

  const state = {
    standId: poly[0]?.id ?? null,
    dayStartMs: 0, minutes: 0, followClock: true, presets: [], landmarks: null,
    los: { a: poly[0] ? { wp: poly[0].id } : null, b: poly.length > 1 ? { wp: poly.at(-1).id } : null },
    ownSun: null, // the sun this view's time control last set
    arming: null, // null | 'a' | 'b': which end the next pick on the terrain sets
    camKey: '', camMode: null, routeLine: true,
  };

  // ---------- skeleton ----------
  const modeLabel = el('span', { class: 'v3d__mode eyebrow' }, '3D view');
  const heading = el('h1', { class: 'v3d__title ptitle', id: 'v3d-title' }, `${peak.name} \u00b7 ${route.name}`);
  const readout = (id, name) => {
    const value = el('dd', { class: 'v3d-ro__value num' }, NO_VALUE);
    const sub = el('dd', { class: 'v3d-ro__sub' });
    return { id, value, sub, node: el('div', { class: 'v3d-ro', 'data-readout': id }, el('dt', {}, name), value, sub) };
  };
  const ro = {
    alt: readout('altitude', 'Altitude'),
    bearing: readout('bearing', 'Bearing'),
    summit: readout('summit', 'To summit'),
    sun: readout('sun', 'Sun'),
    cursor: readout('cursor', 'Under cursor'),
  };
  const well = (cls, ...children) => el('div', { class: ['glass-well-thick fl-well', cls] }, children);
  const terrainHost = el('div', { class: 'v3d__terrain immersive__map' });
  const root = el('section', { class: ['v3d fl immersive', embedded && 'v3d--embedded'], 'aria-labelledby': 'v3d-title' }, terrainHost);
  host.append(root);
  // Set before anything else can throw, so a failed mount still releases what it made.
  cleanup = () => {
    for (const d of disposers.reverse()) { try { d(); } catch (err) { console.warn('3D view: cleanup step failed', err); } }
    root.remove();
  };

  const view = ctx.createTerrainView(terrainHost, { terrain, route, peak, sky: true });
  disposers.push(() => view.dispose());
  const applyLayers = () => view.setLayers({ route: state.routeLine, camps: true, tracks: true, hazards: false, wind: false });
  applyLayers();

  // ---------- viewpoint ----------
  const standSelect = el('select', { id: 'v3d-stand', class: 'fl-select' },
    poly.map((w) => el('option', { value: w.id }, `${shortName(w.name)} \u00b7 ${altText(w)}${w.mark === 'derived' ? ' \u00b7 derived' : ''}`)),
    notPlacedOptions());
  const standBtn = el('button', { type: 'button', class: 'glass-tab', 'aria-pressed': 'false' }, 'Stand here');
  const orbitBtn = el('button', { type: 'button', class: 'glass-tab', 'aria-pressed': 'true' }, 'Free orbit');
  function standAt(id) {
    const w = poly.find((p) => p.id === id);
    if (!w) return;
    state.standId = id;
    standSelect.value = id;
    const facing = L.standBearing(poly, id);
    view.setCamera({ preset: 'standHere', waypointId: id, ...(facing ? { bearingDeg: facing.bearingDeg } : {}) });
    updateCamera(true);
  }
  standSelect.addEventListener('change', () => standAt(standSelect.value));
  standBtn.addEventListener('click', () => standAt(standSelect.value));
  orbitBtn.addEventListener('click', () => { view.setCamera({ preset: 'overview' }); updateCamera(true); });
  const routeBtn = el('button', { type: 'button', class: 'glass-chip v3d__routebtn', 'aria-pressed': 'true' }, 'Route line');
  function setRouteLine(on) {
    state.routeLine = on;
    routeBtn.setAttribute('aria-pressed', String(on));
    applyLayers();
  }
  routeBtn.addEventListener('click', () => setRouteLine(!state.routeLine));
  const canStand = view.webgl !== false && poly.length > 0;
  standSelect.disabled = standBtn.disabled = orbitBtn.disabled = !canStand;
  // With no mapped line there is nothing for this switch to show.
  routeBtn.disabled = !canStand || !placement.mapped;
  if (!placement.mapped) { routeBtn.setAttribute('aria-pressed', 'false'); routeBtn.title = core.routes.NO_MAPPED_LINE; }

  let fly = null; // the flyover, and the panel to save or share: made last

  // ---------- time of day ----------
  const dateText = el('span', { class: 'v3d__date' });
  const dateChip = el('span', { class: 'glass-label-safety', title: 'Synthetic values for rehearsal and demonstration; not observations.' }, 'Sample data');
  const presetRow = el('div', { class: 'opts' });
  const slider = el('input', { type: 'range', class: 'range', id: 'v3d-time', min: 0, max: 1435, step: 5 });
  const timeOut = el('output', { class: 'v3d__timeout', for: 'v3d-time' });
  const sunTimes = el('p', { class: 'fine v3d__suntimes' });
  const presetBtns = new Map();
  // The same choices beside "Save picture" and "Record video": they press this control, and show what it shows.
  const LIGHTS = ['dawn', 'midday', 'sunset', 'clock'];
  const lightRows = [];
  let sunSetElsewhere = false;
  const choose = (p) => { state.followClock = p.id === 'clock'; setMinutes(p.minutes); };
  const showLights = () => {
    for (const row of lightRows) for (const b of row.children) b.setAttribute('aria-pressed', String(!sunSetElsewhere && state.presets.find((p) => p.id === b.dataset.light)?.minutes === state.minutes));
    fly?.lightChanged();
  };
  const fillLights = (row) => fill(row, ...LIGHTS.map((id) => state.presets.find((p) => p.id === id)).filter(Boolean).map((p) => option(p.label, p.minutes === null ? 'not this day' : L.clockFromMinutes(p.minutes),
    { disabled: p.minutes === null, 'data-light': p.id, onClick: () => choose(p) })));
  const light = {
    row() { const row = el('div', { class: 'opts', role: 'group', 'aria-label': 'Light' }); lightRows.push(row); fillLights(row); showLights(); return row; },
    warning: () => L.poorLight({ elevationDeg: view.getCamera?.()?.sun?.elevationDeg, ...(sunSetElsewhere ? {} : { minutes: state.minutes, noonMin: state.landmarks?.noonMin }) }),
  };

  function buildDay() {
    const nowMs = Date.parse(store.get().now);
    state.dayStartMs = L.localDayStartMs(nowMs, tz.utcOffsetMinutes);
    const { presets, landmarks } = L.timePresets(state.dayStartMs, peak.lat, peak.lon);
    state.presets = [...presets, { id: 'clock', label: store.get().clockReal ? 'Time now' : 'Scenario clock', minutes: L.minutesOfLocalDay(nowMs, tz.utcOffsetMinutes), basis: store.get().clockReal ? 'the real time in the top bar' : 'the scenario clock in the top bar' }];
    state.landmarks = landmarks;
    if (state.followClock) state.minutes = L.minutesOfLocalDay(nowMs, tz.utcOffsetMinutes);
    dateText.textContent = `${L.localDateText(state.dayStartMs, tz.utcOffsetMinutes)} \u00b7 ${store.get().clockReal ? 'today' : 'scenario date'}`;
    presetBtns.clear();
    fill(presetRow, ...state.presets.map((p) => {
      const b = option(p.label, p.minutes === null ? 'not this day' : L.clockFromMinutes(p.minutes),
        { class: 'v3d-btn', disabled: p.minutes === null, title: `${p.label}: ${p.basis}`, 'data-preset': p.id });
      b.addEventListener('click', () => choose(p));
      presetBtns.set(p.id, b);
      return b;
    }));
    lightRows.forEach(fillLights);
    const { sunriseMin, sunsetMin } = landmarks;
    sunTimes.textContent = sunriseMin !== null && sunsetMin !== null
      ? `Sunrise ${L.clockFromMinutes(sunriseMin)}, sunset ${L.clockFromMinutes(sunsetMin)} ${tz.label} on a flat horizon. Terrain is not counted. The two low-sun buttons are the times with the ${presets[0].basis.replace(/, rising$/, '')}, not sunrise and sunset.`
      : 'No sunrise or sunset on a flat horizon this day. Terrain is not counted.';
    setMinutes(state.minutes);
  }

  function setMinutes(min) {
    state.minutes = Math.min(1439, Math.max(0, Math.round(min)));
    slider.value = String(state.minutes); // the thumb snaps to its 5 minute step; state keeps the exact minute
    const sun = L.sunAt(state.dayStartMs, state.minutes, peak.lat, peak.lon);
    // The sun shown here is the shared one: an embedded page sends it to the host. While this
    // control is off the scenario clock, the shell does not move the sun with the clock.
    state.ownSun = { azimuthDeg: Math.round(sun.azimuthDeg * 100) / 100, elevationDeg: Math.round(sun.elevationDeg * 100) / 100 };
    sunSetElsewhere = false;
    view.setSun({ azimuthDeg: sun.azimuthDeg, elevationDeg: sun.elevationDeg, label: `${L.clockFromMinutes(state.minutes)} ${tz.label}, ${L.localDateText(state.dayStartMs, tz.utcOffsetMinutes).replace(/ \d{4}$/, '')}` });
    store.set({ ...(embedded ? {} : { sun: state.ownSun }), sunFollowsClock: state.followClock });
    const clock = `${L.clockFromMinutes(state.minutes)} ${tz.label}`;
    timeOut.textContent = clock;
    slider.setAttribute('aria-valuetext', `${clock}, sun ${L.sunText(sun.elevationDeg)}`);
    for (const p of state.presets) presetBtns.get(p.id)?.setAttribute('aria-pressed', String(p.minutes === state.minutes));
    showLights();
    ro.sun.value.textContent = L.sunText(sun.elevationDeg);
    ro.sun.sub.textContent = `\u00b11\u00b0 \u00b7 in the ${L.compassWord(sun.azimuthDeg)} at ${fmtNum(sun.azimuthDeg)}\u00b0`;
  }
  slider.addEventListener('input', () => { state.followClock = false; setMinutes(Number(slider.value)); });

  // ---------- weather scenario ----------
  // The browser preview draws clear weather only. In a 3D host the choice is sent to it, and it
  // takes the cloud back from the cloud control.
  const weatherBtns = new Map();
  const showWeather = () => {
    const cur = store.get().weatherScenario ?? 'clear';
    for (const [id, b] of weatherBtns) b.setAttribute('aria-pressed', String(id === cur && !store.get().cloudLook && !store.get().weatherPlay));
  };
  const weatherRow = el('div', { class: 'opts' }, WEATHER.filter((w) => w.enabled || embedded).map((w) => {
    const b = option(w.label, null, { class: 'v3d-btn', 'data-weather': w.id });
    if (embedded) b.addEventListener('click', () => { ctx.weatherPlay?.()?.stop(); store.set({ weatherScenario: w.id, cloudLook: null }); });
    weatherBtns.set(w.id, b);
    return b;
  }));
  showWeather();

  // ---------- cloud (a 3D host that lists "cloudLook"; unreal/EMBED.md, section 8a) ----------
  const cloud = buildCloud();
  function buildCloud() {
    const range = L.cloudHeightRange(peak.elevationM);
    const looks = new Map(L.CLOUD_LOOKS.map((c) => [c.id, option(c.label, null, { 'data-cloud': c.id, onClick: () => { ctx.weatherPlay?.()?.stop(); store.set({ cloudLook: L.pickCloudLook(c.id) }); } })]));
    const amount = el('input', { id: 'v3d-cloud-amount', class: 'range', type: 'range', min: 0, max: 100, step: 5 });
    const height = el('input', { id: 'v3d-cloud-height', class: 'range', type: 'range', min: range.min, max: range.max, step: 50 });
    const amountOut = el('output', { for: 'v3d-cloud-amount' }), heightOut = el('output', { for: 'v3d-cloud-height' });
    const change = (patch) => { const cur = store.get().cloudLook; if (cur) store.set({ cloudLook: { ...cur, ...patch } }); };
    amount.addEventListener('input', () => change({ amount: Number(amount.value) / 100 }));
    height.addEventListener('input', () => change({ baseM: Number(height.value) }));
    const says = el('p', { class: 'fine', role: 'status' });
    const box = well('v3d__cloud',
      el('div', { class: 'fl-row' }, el('h2', { class: 'fl-h', id: 'v3d-cloud-h' }, 'Cloud'), el('span', { class: 'glass-label-safety' }, 'Illustrative, not a forecast')),
      el('div', { class: 'opts', role: 'group', 'aria-labelledby': 'v3d-cloud-h' }, [...looks.values()]),
      el('div', { class: 'slide' }, el('label', { for: 'v3d-cloud-amount' }, 'Amount'), amountOut, amount),
      el('div', { class: 'slide' }, el('label', { for: 'v3d-cloud-height' }, 'Height of the cloud base'), heightOut, height),
      says);
    const show = () => {
      const st1 = store.get(), cur = st1.cloudLook ?? null;
      box.hidden = st1.hostClouds !== true;
      for (const [id, b] of looks) b.setAttribute('aria-pressed', String(cur?.look === id && !st1.weatherPlay));
      amount.disabled = height.disabled = !cur;
      amount.value = String(Math.round((cur?.amount ?? 0.5) * 100));
      amountOut.textContent = cur ? `${Math.round(cur.amount * 100)} %` : NO_VALUE;
      height.value = String(cur?.baseM ?? range.start);
      heightOut.textContent = !cur ? NO_VALUE : cur.baseM === undefined ? 'set by the look' : `${fmtNum(cur.baseM)} m`;
      height.setAttribute('aria-valuetext', cur?.baseM === undefined ? 'set by the look' : `${fmtNum(cur.baseM)} metres above sea level`);
      says.textContent = st1.weatherPlay ? 'The play above has the sky now. A look, a slider or a scenario ends it.' : cur ? 'Choosing a weather scenario below hands the cloud back to it.' : 'The cloud follows the weather scenario. Choose a look to set it yourself.';
    };
    show();
    return { box, show };
  }

  // ---------- the panels ----------
  const headWell = well('v3d__head', modeLabel, heading,
    terrain?.loadNote && el('p', { class: 'v3d__terrain-note', role: 'status' }, terrain.loadNote),
    el('dl', { class: 'v3d__readouts' }, Object.values(ro).map((r) => r.node)));
  const viewWell = well('v3d__viewpoint',
    el('label', { class: 'fl-h', for: 'v3d-stand' }, 'Viewpoint'),
    standSelect,
    el('div', { class: 'v3d__viewrow' }, el('div', { class: 'seg seg--line', role: 'group', 'aria-label': 'Viewpoint' }, standBtn, orbitBtn), routeBtn),
    view.webgl === false && el('p', { class: 'fine' }, 'Viewpoints need the 3D view, which could not start in this browser.'));
  const pane = (name, ...children) => el('section', { class: 'fl-pane scroll', 'aria-label': name }, children);
  const paneLight = pane('Time of day', well('v3d__controls',
    el('div', { class: 'fl-row' }, el('h2', { class: 'fl-h' }, 'Time of day'), dateChip),
    dateText, presetRow,
    el('div', { class: 'slide' }, el('label', { for: 'v3d-time' }, 'Local time'), timeOut, slider),
    sunTimes));
  const player = createPlayControl({ store, play: () => ctx.weatherPlay?.() ?? null });
  if (embedded) root.append(player.plate);
  disposers.push(() => player.stop());
  const paneWeather = pane('Cloud and weather', player.box, cloud.box, well(null, el('h2', { class: 'fl-h' }, 'Weather scenario'), weatherRow,
    el('p', { class: 'fine' }, embedded ? 'How the 3D host draws the sky. Illustrative, not a forecast.' : 'Only clear weather is drawn here. Valley cloud, jet-stream wind and storm are drawn by the Unreal viewer in the combined app.')));

  // ---------- line of sight ----------
  const losBody = well('v3d-los__body', el('h2', { class: 'fl-h' }, 'Line of sight check'));
  // Its A and B markers show only while its tab is open, so the terrain stays clear.
  const paneSight = pane('Line of sight', el('div', { class: 'v3d-los' }, losBody));
  const paneNotes = pane('Notes and limits');
  const losResult = el('div', { class: 'v3d-los__result', role: 'status' });
  const losSelects = {};
  let pickBtn = null, pickHint = null;
  let tab = 'light';

  function endpoint(end) {
    const e = state.los[end];
    if (!e) return null;
    if (e.wp) {
      const w = poly.find((p) => p.id === e.wp);
      return w ? { x: w.x, y: w.y, name: shortName(w.name), waypoint: w } : null;
    }
    return { x: e.x, y: e.y, name: `picked point ${fromSummit(e.x, e.y)}`, waypoint: null };
  }

  function fillLosSelect(end) {
    const sel = losSelects[end], e = state.los[end];
    fill(sel,
      el('option', { value: '' }, 'Choose a point'),
      ...poly.map((w) => el('option', { value: w.id }, `${shortName(w.name)}${w.mark === 'derived' ? ' \u00b7 derived' : ''}`)),
      ...notPlacedOptions(),
      e && !e.wp ? el('option', { value: PICK }, 'Picked point') : null);
    sel.value = e ? (e.wp ?? PICK) : '';
  }

  function updateLos() {
    if (!terrain) return;
    if (tab !== 'sight') { state.arming = null; view.setMarkers([]); return; }
    fillLosSelect('a');
    fillLosSelect('b');
    const A = endpoint('a'), B = endpoint('b');
    const markers = [];
    let los = null;
    if (A && B) los = core.terrain.lineOfSight(terrain, { x: A.x, y: A.y }, { x: B.x, y: B.y });
    for (const [tag, P] of [['A', A], ['B', B]]) {
      if (P) markers.push({ id: `los-${tag}`, xKm: P.x, yKm: P.y, label: tag, kind: 'selected', title: `Line of sight point ${tag}: ${P.name}` });
    }
    if (los?.blockedAt) markers.push({ id: 'los-block', xKm: los.blockedAt.x, yKm: los.blockedAt.y, label: '\u00d7', kind: 'alert', title: 'Deepest obstruction on the sight line' });
    view.setMarkers(markers);

    // What the result is weighed against (core losAllowance): the 30 m model's allowance, or how
    // far the two terrain models differ where that is larger. Never the finer grid's summit check.
    const la = core.terrain.losAllowance(terrain, los);
    const sum = L.losSummary(los, la.settleM, { allowanceNote: la.note });
    const facts = [...sum.facts];
    if (los && Number.isFinite(los.minClearanceM) && la.applied !== 'own' && la.note) {
      // Said on its own line whatever the result: which allowance settled it, and why.
      facts.push({ label: 'Allowance used', value: `\u00b1${fmtNum(la.settleM)} m`, note: `${core.terrain.SETTLE_WORDS[la.applied]}, on measured and filled terrain alike` });
    }
    if (los?.gapFill?.crossesFilled) {
      facts.push({
        label: 'Filled terrain on the line',
        value: `${los.gapFill.filledKm.toFixed(2)} km of ${los.gapFill.totalKm.toFixed(2)} km`,
        note: los.gapFill.note,
      });
    }
    for (const [tag, P] of [['A', A], ['B', B]]) {
      if (!P) continue;
      const e = terrain.elevationAt(P.x, P.y), r = terrain.elevRangeAt(P.x, P.y);
      facts.push({
        label: `Terrain at ${tag}`,
        value: Number.isFinite(e) ? `${fmtNum(e)} m` : 'outside the model',
        note: Number.isFinite(e)
          ? `range ${fmtRange(r.min, r.max)} m \u00b7 ${P.waypoint ? `route data lists ${altText(P.waypoint)}` : `${fromSummit(P.x, P.y)}`}`
            + (L.gapShareText(terrain, P.x, P.y) ? ` \u00b7 ${L.gapShareText(terrain, P.x, P.y)}` : words.heightNote ? ` \u00b7 ${words.heightNote}` : '')
          : null,
      });
    }
    fill(losResult,
      el('div', { class: 'v3d-los__headline', 'data-state': sum.state },
        sum.tag && chip(sum.tag, { tone: LOS_TONE[sum.state] }),
        el('p', {}, sum.headline)),
      facts.length ? el('dl', { class: 'v3d-los__facts' }, facts.map((f) => el('div', {},
        el('dt', {}, f.label), el('dd', {}, el('span', { class: 'num' }, f.value), f.note && el('span', { class: 'v3d-los__note' }, f.note))))) : null);
    if (pickBtn) {
      pickBtn.setAttribute('aria-pressed', String(state.arming !== null));
      pickHint.textContent = state.arming
        ? `Click the terrain or a waypoint label to set point ${state.arming.toUpperCase()}.`
        : 'Eye and target are taken 1.7 m above the terrain surface.';
    }
  }

  if (terrain) {
    for (const end of ['a', 'b']) {
      const sel = el('select', { id: `v3d-los-${end}`, class: 'fl-select' });
      sel.addEventListener('change', () => {
        if (sel.value === PICK) return;
        state.los[end] = sel.value ? { wp: sel.value } : null;
        updateLos();
      });
      losSelects[end] = sel;
    }
    pickBtn = el('button', { type: 'button', class: 'glass-chip v3d-los__pick', 'aria-pressed': 'false', disabled: view.webgl === false }, 'Pick A and B on the terrain');
    pickBtn.addEventListener('click', () => { state.arming = state.arming ? null : 'a'; updateLos(); });
    pickHint = el('p', { class: 'fine' });
    losBody.append(
      el('div', { class: 'v3d-los__ends' },
        el('div', { class: 'v3d__field' }, el('label', { for: 'v3d-los-a' }, 'Point A'), losSelects.a),
        el('div', { class: 'v3d__field' }, el('label', { for: 'v3d-los-b' }, 'Point B'), losSelects.b)),
      pickBtn, pickHint, losResult);
  } else {
    losBody.append(el('p', { class: 'v3d-los__none' }, embedded
      ? 'Line of sight is computed from the elevation model, which a page inside the 3D host does not load. Open the standalone page for it.'
      : `Line of sight and the height under the cursor need a terrain model. There is none for ${peak.name} yet, so this view shows the route\u2019s waypoints at their listed altitudes only.`));
  }

  function setLosEnd(point) {
    if (!state.arming) return false;
    state.los[state.arming] = point;
    state.arming = state.arming === 'a' ? 'b' : null;
    updateLos();
    return true;
  }

  // ---------- notes and limits ----------
  const previewNote = embedded
    ? 'The 3D host draws the terrain. This page sends it the viewpoint, the sun and the weather scenario, and shows the camera and picked points the host reports.'
    : terrain
    ? `Browser preview built from ${words.grid} elevation data${words.sourceShort ? ` (${words.sourceShort}${terrain.gapFill ? ', gaps filled from the 30 m model' : ''})` : ''}. Rock and snow are generated from slope and altitude, not photographed. The photoreal viewer is the Unreal build.`
    : `Browser preview. There is no terrain model for ${peak.name} yet, so the route\u2019s waypoints are drawn at listed altitudes. The photoreal viewer is the Unreal build.`;
  // Said in the always-visible note, not only inside the closed limits list.
  const pc = placement.counts;
  const unverifiedNote = [
    placement.mapped ? ` Route line mapped in OpenStreetMap (${core.routes.OSM_CREDIT}).` : ` ${core.routes.NO_MAPPED_LINE}; only its placed waypoints are drawn.`,
    !placement.mapped && placement.usesOsm ? ` Some waypoint positions are from OpenStreetMap (${core.routes.OSM_CREDIT}).` : '',
    ` Waypoint positions: ${[pc.sourced && `${pc.sourced} sourced (not surveyed)`, pc.derived && `${pc.derived} derived`, pc.unverifiedDrawn && `${pc.unverifiedDrawn} unverified (dashed ring)`, pc.notPlaced && `${pc.notPlaced} not placed`].filter(Boolean).join(', ')}.`,
    summitWp?.terrainLow ? ` The summit is ${summitWp.terrainLow}.` : '',
    pc.notPlaced ? ` ${pc.notPlaced} of ${pc.total} waypoints are not placed on the terrain: \u201cStand here\u201d and line of sight are offered from placed waypoints only, and the list below says why each of the others is left out.` : '',
  ].join('');
  const limitItems = [
    core.routes.SOURCED_MEANS,
    terrain ? core.terrain.FLAGS.find((f) => f.startsWith('lineOfSight')) ?? null : null,
    terrain ? `A line of sight is drawn between surface points on the ${words.grid} model. Rock steps, cornices and anything smaller than the grid are not in it, and a line from a waypoint is only as good as that waypoint\u2019s position (the waypoint list gives the source of each).${terrain.gapFill ? ` A result is called blocked or not blocked only when it clears \u00b1${core.terrain.losAllowance(terrain).settleM} m, even where every sample on the line is measured: the finer grid\u2019s summit check is one point and settles nothing elsewhere. Where the line crosses filled terrain, the result says so.` : ''}` : null,
    ...SOLAR_LIMITS,
    summit
      ? 'Distance to the summit is a straight line from the camera to the summit waypoint. Its range covers the elevation allowance only; horizontal position error is not known.'
      : 'Distance to the summit is not given: the summit waypoint is not placed on the terrain, so its listed position is not used.',
    'The date and clock come from the scenario. While the Sample data chip shows, they are synthetic.',
    view.webgl === false ? null : CONTROLS_HELP,
  ].filter(Boolean);
  paneNotes.append(well('v3d__note',
    el('h2', { class: 'fl-h' }, 'What this picture is'),
    el('p', { class: 'fine' }, previewNote, unverifiedNote),
    summitHeightNote(peak, terrain) && el('p', { class: 'fine v3d__summit-height' }, summitHeightNote(peak, terrain)),
    waypointStatusList(placement, { statusLine: core.routes.waypointStatusLine, notes: core.routes.placementNotes(placement).slice(1) }),
    limitsDetails('Limits of this view', [...new Set(limitItems)])));

  const seg = segments([
    { id: 'light', label: 'Light', pane: paneLight }, { id: 'weather', label: 'Weather', pane: paneWeather },
    { id: 'sight', label: 'Sight line', pane: paneSight }, { id: 'notes', label: 'Notes', pane: paneNotes },
  ], { label: 'Light, weather, sight line and notes', onChange: (id) => { tab = id; updateLos(); } });
  const showCloud = () => { cloud.show(); player.show(); seg.setLabel('weather', store.get().hostClouds === true || store.get().hostWeather === true ? 'Cloud' : 'Weather'); };

  const left = el('aside', { class: 'fl-shell v3d__left', 'aria-label': 'Viewpoint and readouts' });
  const right = el('aside', { class: 'fl-shell v3d__right', 'aria-label': 'Light, weather, sight line and notes' });
  const strip = stripFor(view, terrainHost, terrain, 'Terrain is drawn by the 3D host. This page sends it the viewpoint, the sun, the cloud and the route.');
  const float = floating({
    root, label: '3D view panels', strip,
    columns: [
      { name: 'left', shells: [{ node: left, wells: [headWell, viewWell] }] },
      { name: 'right', shells: [{ node: right, wells: [seg.bar, paneLight, paneWeather, paneSight, paneNotes] }] },
    ],
    sheet: { headScrolls: true, head: [headWell], body: [viewWell, seg.bar, paneLight, paneWeather, paneSight, paneNotes] },
    // While the panels are folded away for a flyover the camera is the flyover's.
    onFrame: (over) => { if (!root.classList.contains('is-flying')) view.setFurniture?.([...over, ...(fly ? [fly.bar, fly.chips, fly.trackNote] : [])]); },
  });
  disposers.push(() => float.stop());
  // A strip of two lines or more pushes what stands over it up by as much.
  const stripSize = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
    const line = strip.querySelector('summary').getBoundingClientRect().height;
    root.style.setProperty('--strip-h', `${line}px`);
    root.style.setProperty('--foot', `${Math.max(52, line + 8)}px`);
  }) : null;
  stripSize?.observe(strip.querySelector('summary'));
  disposers.push(() => stripSize?.disconnect());

  // ---------- flyover, picture, video, link ----------
  fly = createFlyover({
    root, view, store, peak, route, terrain, placement, embedded, light, hostFlight: ctx.hostFlight,
    loadTerrain: () => ctx.loadTerrain(peak.id), placementFor: (t) => core.routes.routePlacement(route, peak, t),
    overRow: () => float.sheet.over,
    getMinutes: () => state.minutes, getStandId: () => state.standId, getRouteLine: () => state.routeLine && Boolean(placement.mapped),
    onOpen: (open) => { if (!open) updateCamera(true); },
    reframe: () => { if (fly) float.frame(); },
  });
  disposers.push(() => fly.stop());
  root.flyover = fly; // for the browser checks

  // ---------- camera readouts ----------
  function updateCamera(force = false) {
    const cam = view.getCamera?.() ?? null;
    const key = L.cameraKey(cam);
    if (!force && key === state.camKey) return;
    state.camKey = key;
    if (!cam) {
      modeLabel.textContent = '3D view \u00b7 not available';
      heading.textContent = `${peak.name} \u00b7 ${route.name}`;
      for (const r of [ro.alt, ro.bearing, ro.summit]) { r.value.textContent = NO_VALUE; r.sub.textContent = 'no 3D view in this browser'; }
      return;
    }
    const standing = cam.mode === 'look';
    if (cam.mode !== state.camMode) {
      state.camMode = cam.mode;
    }
    const w = standing ? poly.find((p) => p.id === state.standId) : null;
    const word = L.compassWord(cam.bearingDeg);
    modeLabel.textContent = `3D view \u00b7 ${standing ? 'stand here' : 'free orbit'}${cam.fromHost ? ' \u00b7 in the 3D host' : ''}`;
    heading.textContent = w ? `${shortName(w.name)}, looking ${word}` : `${peak.name}, looking ${word}`;
    standBtn.setAttribute('aria-pressed', String(standing));
    orbitBtn.setAttribute('aria-pressed', String(!standing));

    ro.alt.value.textContent = `${fmtNum(cam.altM)} m`;
    if (standing && terrain) {
      const r = terrain.elevRangeAt(cam.xKm, cam.yKm);
      ro.alt.sub.textContent = Number.isFinite(r?.min)
        ? `range ${fmtRange(r.min + L.EYE_HEIGHT_M, r.max + L.EYE_HEIGHT_M)} m \u00b7 eye level${L.gapShareText(terrain, cam.xKm, cam.yKm) ? ` \u00b7 ${L.gapShareText(terrain, cam.xKm, cam.yKm)}` : ''}`
        : 'eye level, outside the model';
    } else if (standing && w) {
      ro.alt.sub.textContent = `range ${fmtRange(w.altMinM + L.EYE_HEIGHT_M, w.altMaxM + L.EYE_HEIGHT_M)} m \u00b7 listed, eye level`;
    } else {
      ro.alt.sub.textContent = cam.fromHost ? 'camera height in the 3D host' : 'camera height, not ground';
    }
    ro.bearing.value.textContent = `${fmtNum(cam.bearingDeg)}\u00b0`;
    ro.bearing.sub.textContent = `${word}, from true north`;
    const d = summit ? L.distanceToSummit(cam, summit, Math.max(pmAt(cam.xKm, cam.yKm), pmAt(summit.x, summit.y))) : null;
    ro.summit.value.textContent = d ? `${d.km.toFixed(1)} km` : NO_VALUE;
    // Without terrain there is no elevation allowance to spread the figure over.
    ro.summit.sub.textContent = !summit ? 'summit waypoint not placed on the terrain' : !d ? '' : (elevPm ? `range ${fmtRange(d.minKm, d.maxKm, 'km', 2)} \u00b7 straight line` : 'straight line; range not known');
  }

  // ---------- height under the cursor ----------
  function showCursor(hit) {
    if (hit?.fromHost) {
      ro.cursor.value.textContent = `${fmtNum(hit.elevM)} m`;
      ro.cursor.sub.textContent = `picked in the 3D host, ${fromSummit(hit.xKm, hit.yKm)}; its height, no range`;
    } else if (embedded) {
      ro.cursor.value.textContent = NO_VALUE;
      ro.cursor.sub.textContent = 'click the terrain in the 3D host';
    } else if (!terrain) {
      ro.cursor.value.textContent = NO_VALUE;
      ro.cursor.sub.textContent = 'no terrain model for this peak';
    } else if (hit && Number.isFinite(hit.elevM)) {
      ro.cursor.value.textContent = `${fmtNum(hit.elevM)} m`;
      const filled = L.gapShareText(terrain, hit.xKm, hit.yKm);
      ro.cursor.sub.title = filled ? '' : words.heightNote ?? '';
      ro.cursor.sub.textContent = `range ${fmtRange(hit.elevRangeM?.min, hit.elevRangeM?.max)} m${filled ? ` \u00b7 ${filled}` : words.heightNote ? ' \u00b7 not a measured accuracy' : ''}`;
    } else {
      ro.cursor.value.textContent = NO_VALUE;
      ro.cursor.sub.textContent = view.webgl === false ? 'no 3D view in this browser'
        : (hit === null ? 'no terrain there' : 'point at the terrain, or tap it');
    }
  }

  disposers.push(view.onPick((p) => {
    if (p.type === 'terrain') {
      showCursor(p);
      setLosEnd({ x: p.xKm, y: p.yKm });
    } else if (p.type === 'waypoint') {
      if (!setLosEnd({ wp: p.id })) standAt(p.id);
    }
  }));

  // Height under the cursor: read through pickAt, at most once a frame.
  if (terrain && view.webgl !== false && typeof view.pickAt === 'function') {
    let pending = null, probeRaf = 0;
    const probe = () => {
      probeRaf = 0;
      const e = pending;
      pending = null;
      if (!e || !e.canvas.isConnected) return;
      showCursor(view.pickAt(e.clientX, e.clientY));
    };
    const onMove = (e) => {
      if (e.buttons !== 0 || e.pointerType === 'touch' || !e.target.classList?.contains('tv__canvas')) return;
      pending = { canvas: e.target, clientX: e.clientX, clientY: e.clientY };
      if (!probeRaf) probeRaf = requestAnimationFrame(probe);
    };
    const onLeave = () => { pending = null; showCursor(undefined); };
    terrainHost.addEventListener('pointermove', onMove);
    terrainHost.addEventListener('pointerleave', onLeave);
    disposers.push(() => {
      cancelAnimationFrame(probeRaf);
      terrainHost.removeEventListener('pointermove', onMove);
      terrainHost.removeEventListener('pointerleave', onLeave);
    });
  }

  // ---------- wiring ----------
  // The terrain view has no camera-change event, so the pose is read once a frame and the
  // readouts are rewritten only when a shown figure changes.
  let raf = 0;
  const tick = () => { updateCamera(); raf = requestAnimationFrame(tick); };
  disposers.push(() => cancelAnimationFrame(raf));

  disposers.push(store.subscribe((next, prev) => {
    if (next.now !== prev.now) buildDay();
    if (next.weatherScenario !== prev.weatherScenario) { showWeather(); player.show(); }
    if (next.cloudLook !== prev.cloudLook || next.hostClouds !== prev.hostClouds || next.hostWeather !== prev.hostWeather || next.weatherPlay !== prev.weatherPlay) { showCloud(); showWeather(); }
    // A sun this control did not set came from the 3D host or another page: show it as given.
    const sun = next.sun;
    if (sun !== prev.sun && sun && (sun.azimuthDeg !== state.ownSun?.azimuthDeg || sun.elevationDeg !== state.ownSun?.elevationDeg)) {
      state.followClock = false;
      ro.sun.value.textContent = L.sunText(sun.elevationDeg);
      ro.sun.sub.textContent = `set outside this page \u00b7 in the ${L.compassWord(sun.azimuthDeg)} at ${fmtNum(sun.azimuthDeg)}\u00b0`;
      for (const b of presetBtns.values()) b.setAttribute('aria-pressed', 'false');
      if (!embedded) view.setSun(sun);
      sunSetElsewhere = true;
      showLights();
    }
    if (next.sampleData !== prev.sampleData) dateChip.hidden = !next.sampleData;
  }));
  dateChip.hidden = !st.sampleData;

  buildDay();
  seg.show('light');
  showCloud();
  showCursor(undefined);
  // These panels lie over the terrain; the opening view is fitted to the part they leave clear.
  // The heading is written first so that its panel is measured at about its final height.
  updateCamera(true);
  float.frame();
  updateCamera(true);
  openShared(st.sharedView);
  if (view.webgl !== false) raf = requestAnimationFrame(tick);

  // A link to a view (../share.js), taken once: where the camera was, which layers and what time of day.
  function openShared(link) {
    if (!link) return;
    store.set({ sharedView: null });
    if (link.routeId !== route.id) return;
    if (link.layers && placement.mapped) setRouteLine(link.layers.route);
    if (link.minutes !== null) { state.followClock = false; setMinutes(link.minutes); }
    if (view.webgl === false) return;
    if (link.camera) view.setCamera(link.camera);
    else if (link.stand && poly.some((w) => w.id === link.stand.waypointId)) {
      state.standId = standSelect.value = link.stand.waypointId;
      view.setCamera({ preset: 'standHere', ...link.stand });
    }
    updateCamera(true);
  }
}

export default {
  id: 'view3d',
  title: '3D view',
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
