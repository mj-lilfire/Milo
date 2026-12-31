// Live operations view: team rail, shared terrain view with member markers, turnaround,
// forecast-now table, professional forecast slot, decision log, summit wind band and the
// scenario-clock scrubber. It shows facts, ranges and the user's own threshold; it never
// states a verdict.

import { faultNote } from '../known-faults.js';
import {
  el, clear, fill, chip, sampleChip, barRow, bandChart, limitsDetails, waypointStatusList,
  fmtNum, fmtRange, fmtClock, fmtDate, fmtDayNear, fmtDuration, NO_VALUE, MINUS,
} from '../ui.js';
import { icon, fold, segments, layout, onLayout, createSheet, creditStrip } from '../glass.js';
import * as L from './live-logic.js';
import { limitOf, ownLimit, NO_LIMIT, SAMPLE_LIMIT, forecastAge, silentText, narrowText, fewerAt, shareAt, namesAt, fewModelsText, splitWindows, overText, rowAt, seriesGapText } from './wind-words.js';
import { NO_HEIGHT } from '../../core/height.js';
import * as tracking from '../../core/tracking.js';
import { createOwnPanel, setByText, readingText, sumText } from './live-own.js';
import { takeKept } from '../alertbar.js';
import { raiseAlerts, raiseSos, raiseDrops, isSos, isDrop, isFit, isTop, isMention, isCalledOff, alertOrder, spanWords, flagShort, dropWords, dropFacts, afterWords, oneReadingWords, NOT_CAUGHT, NOBODY_SAID, LASTING_SAID, SMALL_FALLS, flagWords, flagSays, newestSays, endedWords, unreadWords, dismissAlert, restoreAlert, alertKey, aboutWords, openAlerts, misfitWords, offWords, beforeWords, SOS_WORDS, sectionWords, lastFitWords, CHECK_WORDS, ONE_SO_FAR, earlierGroup, dismissedGroup, withholds, earlierWords } from '../fit-alerts.js';
import { emptyOwn, touched, withOwn, keepOwn, OWN_LIMITS, teamMix, missingForProjection, GAUGE_NOTE } from '../own-team.js';
import { routeHazardCells, ROUTE_HAZARD_LAYER as HAZARD_LAYER, HAZARD_NOTE, HAZARD_COLOUR, HAZARD_KEY, HAZARD_SAY, hazardWords, hostHazardState, uncheckedMarks } from './hazards-logic.js';
import { hazardCoverage, coverageTextOfFields, hazardLines, hazardLineText } from '../../core/coverage.js';

const MIN_MS = 60000;
const HOUR_MS = 3600000;
const CSS_ID = 'live-view-css';
const LAYER_BUTTONS = [['route', 'Route'], ['tracks', 'Tracks'], ['hazards', 'Hazards'], ['wind', 'Wind'], ['camps', 'Camps']];
const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

let windOpen = false; // whether the wind strip is opened to its chart; kept while the page is open
let m = null; // everything belonging to the mounted instance

function ensureCss() {
  if (document.getElementById(CSS_ID)) return;
  document.head.append(el('link', { id: CSS_ID, rel: 'stylesheet', href: new URL('./live.css', import.meta.url).href }));
}

const heading = (text, ...extra) => el('h2', { class: 'eyebrow live__h' }, el('span', {}, text), ...extra);
const storage = () => { try { return window.localStorage; } catch { return null; } };
const enteredLabel = () => el('span', { class: 'live-entered' }, 'Entered by you');
const sampleLabel = () => el('span', { class: 'glass-label-safety', title: 'Synthetic values for rehearsal and demonstration; not observations.' }, 'Sample data');
// Minutes against the turnaround as words: 46..157 -> "46 to 157 before", -118..103 -> "118 after to 103 before".
function marginText(min, max) {
  const n = (v) => fmtNum(Math.abs(Math.round(v)));
  if (!Number.isFinite(min) || !Number.isFinite(max)) return NO_VALUE;
  if (min >= 0) return `${n(min)} to ${n(max)} before`;
  if (max < 0) return `${n(max)} to ${n(min)} after`;
  return `${n(min)} after to ${n(max)} before`;
}
const litresRange = (lo, hi) => (lo < 0 || hi < 0 ? `${fmtNum(lo)} to ${fmtNum(hi)} L` : fmtRange(lo, hi, 'L'));
const degC = (v) => (Number.isFinite(v) ? `${fmtNum(v)}\u00b0` : NO_VALUE);

// A caution that stays in view, with the button that opens how the figures are worked out beside it.
function cautionRow(text, { button }) {
  button.className = 'iconbtn';
  button.setAttribute('aria-label', 'How this is worked out');
  button.title = 'How this is worked out';
  button.replaceChildren(icon('info'));
  return el('div', { class: 'live__caution' }, el('p', { class: 'fine' }, text), button);
}

function mount(container, ctx) {
  ensureCss();
  const { store, core } = ctx;
  takeKept(store, storage()); // what another page has raised or dismissed since
  const st0 = store.get();
  const root = el('section', { class: 'live immersive', 'aria-label': 'Live operations' });
  container.append(root);
  m = { root, store, core, ctx, view: null, raf: 0, alive: true, bands: null, pendingImport: null, lastLog: null, unsub: [] };

  if (!st0.route || !st0.peak || !st0.scenario) {
    root.append(el('p', { class: 'live__empty' }, 'No route is loaded yet.'));
    return;
  }
  const { route, peak, scenario } = st0;
  const placement0 = core.routes.routePlacement(route, peak, st0.terrain ?? null);
  const tz = scenario.localTime;
  const off = tz.utcOffsetMinutes;
  m.tz = tz;
  // Day and time; the month and year are added when the time is far from the scenario's own date.
  const day = (t) => fmtDayNear(t, m.store.get().clockReal ? m.store.get().now : m.store.get().scenario.now, off);
  const when = (t) => `${day(t)} ${fmtClock(t, off)}`;
  m.when = when;
  // Clock time, with the day when it is not the scenario clock's day.
  m.clockAt = (t) => (day(t) === day(m.store.get().now) ? fmtClock(t, off) : when(t));

  const inPanel = ctx.embed?.mode === 'panel';

  // ----- team -----
  const teamHead = el('span', { class: 'live__h-note' });
  const teamList = el('ul', { class: 'live-team' });
  // Docked panels are separate pages that share only the protocol's keys, so fixes imported in
  // one would not reach the others: the import is offered where one page holds the whole screen.
  const importBox = inPanel
    ? el('p', { class: 'fine' }, 'Tracker import is not offered in docked panels: each panel is its own page and imported fixes would not reach the others. Use the overlay layout or the standalone page.')
    : buildImport();
  const sourceText = el('p', { class: 'fine' });
  const teamSample = el('span', {}, sampleLabel());
  const teamTitle = el('h2', { class: 'eyebrow' });
  const ownBtn = el('button', { type: 'button', class: 'glass-button', 'aria-haspopup': 'dialog', onClick: () => m.ownPanel?.open('team', ownBtn) }, 'Team and turnaround');
  const importBtn = el('button', { type: 'button', class: 'glass-button', onClick: () => openImport() }, 'Import tracker');
  const track = fold('Tracking, import and waypoints');
  track.button.className = 'iconbtn live__trackbtn';
  track.button.replaceChildren(icon('info'));
  track.button.setAttribute('aria-label', 'Tracking, import and waypoints');
  track.button.title = 'Tracking, import and waypoints';
  track.region.append(sourceText, importBox,
    limitsDetails('Sample data notes', scenario.flags ?? []),
    limitsDetails('Tracking limits', [
      ...core.tracking.FLAGS,
      ...core.routes.placementNotes(placement0),
      'A team position is never taken from a waypoint that is not placed on the terrain. Where no line is mapped, progress is measured along a straight line between two placed waypoints, which is not the route. A fix on a stretch next to a waypoint that is not placed is shown where the tracker reported it, with no progress along the route.',
    ]),
    waypointStatusList(placement0, {
      statusLine: core.routes.waypointStatusLine,
      notes: core.routes.placementNotes(placement0).slice(1),
    }));
  // A docked panel page has no strip and no foot: the credits are read here.
  if (inPanel) track.region.append(el('details', { class: 'limits' }, el('summary', {}, 'Sources and credits'), document.querySelector('#credits ul').cloneNode(true)));
  track.region.querySelector('.wp-status').open = false; // the not-placed count is in its closed line
  const trackWell = el('div', { class: 'glass-well-thick live__well live__well--fold', hidden: true }, track.region);
  track.button.addEventListener('click', () => { trackWell.hidden = track.region.hidden; if (!trackWell.hidden) trackWell.scrollIntoView({ block: 'nearest' }); });
  const faults = faultNote(store, { tracks: true });
  m.unsub.push(faults.stop);
  const alertFold = fold('How alerts are found', el('p', {}, core.tracking.DROP_NOTE), el('p', {}, `${NOT_CAUGHT} ${NOBODY_SAID}`), el('p', {}, core.tracking.STILL_NOTE), el('p', {}, 'Every limit is in the user guide, in one table.'));
  alertFold.button.className = 'iconbtn'; alertFold.button.setAttribute('aria-label', 'How alerts are found, and what is not'); alertFold.button.title = 'How alerts are found, and what is not'; alertFold.button.replaceChildren(icon('info'));
  // Said as soon as anybody is real: the sample team has no alerts.
  const nobody = el('div', { class: 'live__nobodybox', hidden: true }, el('div', { class: 'live__nobody' }, el('p', { class: 'fine' }, LASTING_SAID), alertFold.button), alertFold.region);
  m.nobody = nobody;
  const rail = el('aside', { class: 'live__rail', 'aria-label': 'Team' },
    el('div', { class: 'glass-well-thick live__teamwrap' },
      el('div', { class: 'live__teamhead' }, teamTitle, teamHead, teamSample, track.button),
      !inPanel && el('div', { class: 'live__teamacts' }, ownBtn, importBtn)),
    el('div', { class: 'live__railscroll scroll' },
      el('div', { class: 'glass-well-thick live__teamwell' },
        el('div', { class: 'live-team__cols', 'aria-hidden': 'true' }, el('span', {}, 'Member'), el('span', {}, 'O\u2082 left'), el('span', {}, 'Height'), el('span', {}, 'Last fix')),
        teamList,
        nobody),
      trackWell));

  // ----- map -----
  const mapHost = el('div', { class: 'live__mapview immersive__map' });
  const layerBar = el('div', { class: 'live__layers', role: 'group', 'aria-label': 'Map layers' },
    LAYER_BUTTONS.map(([key, text]) => el('button', {
      type: 'button', class: 'glass-chip', 'data-layer': key, 'aria-pressed': 'false',
      onClick: () => {
        const layers = store.get().layers;
        store.set({ layers: { ...layers, [key]: !layers[key] } });
      },
    }, text)));
  // In the overlay the note is one short line with the rest behind a button (renderHazardBox).
  const hazardBox = ctx.embed?.mode === 'overlay' ? buildHazardBox() : null;
  const hazardNote = hazardBox?.root ?? el('p', { class: 'live__hazard-note glass-plate', role: 'status', hidden: true });
  // The same sentence over the map where the note itself is inside a sheet that can be lowered.
  const hazardSay = el('p', { class: 'hazard-say glass-plate', 'aria-hidden': 'true', hidden: true });

  // ----- turnaround, forecast, forecaster, log -----
  const turnHead = el('div', { class: 'live-turn__head glass-well-thick' });
  const turnCount = el('div', { class: 'live-turn__headtext' });
  const addBtn = el('button', { type: 'button', class: 'glass-button-primary', onClick: () => openLogEntry() }, 'Add log entry');
  turnHead.append(turnCount, addBtn);
  const turnBox = el('div', { class: 'live__dyn' });
  // An emergency flag from a tracker file: over the team, whole, until it is dismissed.
  const sosBox = el('div', { class: 'live-sos', hidden: true });
  rail.prepend(sosBox);
  m.sosBox = sosBox;
  const fcBox = el('div', { class: 'live__dyn' });
  const logList = el('ol', { class: 'live-log', 'aria-label': 'Decision log entries' });
  const turnFold = fold('How this is worked out',
    el('p', {}, `Margin is turnaround minus projected arrival. Projection is remaining planned hours, counted from the last fix position, at the pace core/plan derives from each member\u2019s progress (planned hours covered over the time taken, measured from the last fix at the start of the plan\u2019s first leg, or the first fix on the route, to the last fix; stops count as pace). A pace measured over less than half an hour, or outside 0.5 to 3 \u00d7 planned time, is not used: planned pace stands in and the member\u2019s line says why. The range is a tool convention, not a measured spread; it always includes arrival at planned pace, and its early end allows for movement since the last fix. No projection is given once a fix is stale (over ${core.tracking.DEFAULTS.staleAfterMinutes} min), off the route line, at a height that does not fit the route, not moving for ${core.tracking.DEFAULTS.stoppedMinutes} min or more, or lower than an earlier one.`),
    limitsDetails('Projection and oxygen limits', core.plan.FLAGS));
  const fcFold = fold('How this is worked out',
    el('p', {}, 'Free-air values interpolated between pressure levels; ridge gusts can exceed them. Range is lowest to highest model. Wind chill uses the sea-level index, which overstates heat loss at altitude.'),
    limitsDetails('Forecast limits', [...core.weather.FLAGS, core.physiology.FLAGS.WIND_CHILL_VALIDITY]));
  const paneTurn = el('section', { class: 'live__pane scroll', 'aria-label': 'Turnaround' },
    el('div', { class: 'glass-well-thick live__well' }, turnBox,
      cautionRow('Projected from pace, not measured. The early end is not a guaranteed floor.', turnFold), turnFold.region));
  const paneForecast = el('section', { class: 'live__pane scroll', 'aria-label': 'Forecast now' },
    el('div', { class: 'glass-well-thick live__well' }, fcBox,
      cautionRow('Free-air values; ridge gusts can exceed them.', fcFold), fcFold.region));
  const panePro = buildProfessional();
  const paneLog = buildLog(logList);
  // The turnaround is the user's to set; the real clock is offered once something here is the user's own.
  const setTurnBtn = el('button', { type: 'button', class: 'glass-button', 'aria-haspopup': 'dialog', onClick: () => m.ownPanel?.open('turn', setTurnBtn) }, 'Set the turnaround');
  const clockBtn = el('button', { type: 'button', class: 'glass-button', hidden: true, onClick: () => useRealClock(!m.store.get().clockReal) });
  if (!inPanel) paneTurn.append(el('div', { class: 'glass-well-thick live__well live__own' }, el('div', { class: 'live__teamacts' }, setTurnBtn, clockBtn)));
  const tabs = segments([
    { id: 'turn', label: 'Turnaround', pane: paneTurn }, { id: 'forecast', label: 'Forecast', pane: paneForecast },
    { id: 'pro', label: 'Forecaster', pane: panePro }, { id: 'log', label: 'Log', pane: paneLog },
  ], {
    label: 'Turnaround, forecast and log',
    // One primary button on screen: the head's gives way to the form's own on the log tab.
    onChange: (id) => { side.dataset.tab = id; if (m) { m.tab = id; addBtn.hidden = id === 'log'; } },
  });
  const side = el('aside', { class: 'live__side', 'aria-label': 'Turnaround, forecast and decision log' }, tabs.bar, turnHead, paneTurn, paneForecast, panePro, paneLog);

  // ----- wind band and clock -----
  const chartBox = el('div', { class: 'live__chart' });
  const bandNote = el('p', { class: 'live__bandnote' });
  const bandShort = el('span', { role: 'status' });
  const bandHead = el('h2', { class: 'live__bandtitle' }, 'Summit wind');
  const bandNow = el('span', { class: 'live__bandnow num' });
  const bandAt = el('span', { class: 'live__bandat' });
  // Shown only while the clock is outside the forecast series.
  const toSeriesBtn = el('button', {
    type: 'button', class: 'glass-button', hidden: true,
    onClick: () => { const t = m.store.get().weatherSeries?.timesMs?.[0]; if (Number.isFinite(t)) jumpClock(t); },
  }, 'Set clock to first forecast step');
  const resetBtn = el('button', { type: 'button', class: 'glass-button', onClick: () => jumpClock(Date.parse(store.get().scenario.now)) }, 'Reset');
  resetBtn.setAttribute('aria-label', 'Reset clock');
  const bandChips = el('span', { class: 'live__chips' });
  const limitWord = el('span', {}, 'Wind limit,');
  const thresholdInput = el('input', { id: 'live-threshold', type: 'number', min: '0', max: '300', step: '1', inputmode: 'numeric' });
  thresholdInput.addEventListener('change', () => {
    const v = Number(thresholdInput.value);
    if (thresholdInput.validity.badInput || v < 0) thresholdInput.value = store.get().thresholdKmh ?? '';
    else store.set(ownLimit(thresholdInput.value === '' ? null : v)); // left empty: no limit, and it stays so
  });
  const slider = el('input', { id: 'live-clock', type: 'range', class: 'live-clock__range range', 'aria-label': 'Scenario clock' });
  slider.addEventListener('input', () => setClock(Number(slider.value)));
  const clockOut = el('output', { class: 'live-clock__out', for: 'live-clock' });
  const stepBtn = (text, name, minutes) => el('button', {
    type: 'button', class: 'glass-button num', 'aria-label': name, onClick: () => setClock(Date.parse(store.get().now) + minutes * MIN_MS),
  }, text);
  const bandFoldRegion = el('div', { class: 'fold live__bandfold', id: 'live-band-fold', hidden: true }, bandNote);
  const bandInfo = el('button', { type: 'button', class: 'iconbtn', 'aria-label': 'How this is worked out', title: 'How this is worked out', 'aria-expanded': 'false', 'aria-controls': 'live-band-fold',
    onClick: () => { bandFoldRegion.hidden = !bandFoldRegion.hidden; bandInfo.setAttribute('aria-expanded', String(!bandFoldRegion.hidden)); } }, icon('info'));
  const plot = el('div', { class: 'live__plot' }, chartBox, slider);
  const bandMore = el('div', { class: 'live__bandmore', id: 'live-band-more' },
    el('div', { class: 'live__clockline' }, clockOut, toSeriesBtn, resetBtn),
    plot,
    el('div', { class: 'live__bandfoot' }, el('p', { class: 'live__bandshort' }, bandAt, bandShort),
      el('div', { class: 'live__threshold' },
        el('label', { for: 'live-threshold' }, limitWord, el('span', { class: 'live__unit' }, 'km/h')), thresholdInput),
      bandInfo),
    bandFoldRegion);
  const bandToggle = el('button', { type: 'button', class: 'iconbtn live__bandtoggle', 'aria-controls': 'live-band-more', onClick: () => { setWind(!windOpen); render(); frameMap(); } }, icon('up'));
  const band = el('section', { class: 'live__band', 'aria-label': 'Summit wind and scenario clock' },
    el('div', { class: 'glass-well-thick live__bandwell' },
      el('div', { class: 'live__band-head' },
        el('div', { class: 'live__bandtext' }, el('div', { class: 'live__bandtitlerow' }, bandHead, bandChips), bandNow),
        el('div', { class: 'live-clock__row', role: 'group', 'aria-label': 'Move the scenario clock' },
          stepBtn(`${MINUS}1 h`, 'Clock back one hour', -60), stepBtn(`${MINUS}10 min`, 'Clock back ten minutes', -10),
          stepBtn('+10 min', 'Clock forward ten minutes', 10), stepBtn('+1 h', 'Clock forward one hour', 60)),
        bandToggle),
      bandMore));
  function setWind(open) {
    windOpen = open;
    const shown = open || layout() !== 'desk'; // the strip is for the desk; a sheet and a docked band show the chart
    bandMore.hidden = !shown;
    bandToggle.setAttribute('aria-expanded', String(open));
    bandToggle.setAttribute('aria-label', open ? 'Close the wind chart' : 'Open the wind chart');
    if (shown) schedule();
  }

  const dockCol = el('div', { class: 'live__dock' });
  const sheet = createSheet({ label: 'Live panels', onHeight: () => { placeHead(); frameMap(); } });
  root.append(mapHost, rail, side, dockCol, sheet.root);
  Object.assign(m, { faults: faults.node, teamTitle, clockBtn, importBox, trackWell, track, setWind, teamSample, rail, side, band, dockCol, sheet, tabs, hazardBox, hazardSay, turnHead, turnCount, teamHead, teamList, sourceText, turnBox, fcBox, logList, chartBox, bandNote, bandShort, bandNow, bandAt, bandChips, bandHead, toSeriesBtn, resetBtn, hazardNote, thresholdInput, limitWord, slider, plot, clockOut, layerBar, mapHost, addBtn, tab: 'turn' });
  tabs.show('turn');
  if (!inPanel) {
    m.ownPanel = createOwnPanel({
      root, route, tz,
      get: () => { const st = store.get(); return { own: st.scenario.own ?? emptyOwn(), scenario: st.scenario }; },
      set: (own) => setOwn(own),
      clock: () => ({ ms: store.get().clockReal ? Date.now() : Date.parse(store.get().now), real: store.get().clockReal === true }),
      routeName: (id) => { const r = ctx.allRoutes?.()[id]; return r ? `${store.get().peaks?.find((p) => p.id === r.peakId)?.name ?? r.peakId}, ${L.shortName(r.name)}` : null; },
    });
  }

  const mine = m; // releasing the context on unmount raises the same event
  // A lost WebGL context takes the picture with it; the browser may give it back.
  for (const type of ['webglcontextlost', 'webglcontextrestored']) mapHost.addEventListener(type, () => { if (m === mine) { m.glLost = type === 'webglcontextlost'; renderHazardLayer(m.store.get()); } }, true);
  try {
    m.view = ctx.createTerrainView(mapHost, { terrain: st0.terrain, route, peak, sky: true });
    m.unsub.push(m.view.onPick((p) => { if (p?.type === 'marker' && !String(p.id).startsWith('gap:')) store.set({ selectedMemberId: p.id }); }));
  } catch (err) {
    console.warn('Live view: the terrain view could not start.', err);
    mapHost.append(el('p', { class: 'live__empty', role: 'status' }, `The terrain view could not start (${err?.message ?? err}). Team, forecast and log are still shown.`));
  }

  const ageTimer = setInterval(() => { if (forecastAge(store.get().weatherSeries, Date.now())) schedule(); }, 60000); // a loaded forecast ages in real time
  m.unsub.push(() => clearInterval(ageTimer));
  m.unsub.push(store.subscribe((st, prev) => {
    if (!m || !m.alive) return;
    if (st.route !== prev.route) return; // the shell remounts the view on a route change
    if (st.showPerson && st.showPerson !== prev.showPerson) requestAnimationFrame(showAsked);
    if (st.layers !== prev.layers || ['hazardScene', 'hazardRefused', 'hazardClassesShown', 'hazardNotesByHost', 'scenePlacement', 'viewerPresent'].some((k) => st[k] !== prev[k])) renderLayers(st);
    if (st.now !== prev.now || st.clockReal !== prev.clockReal || st.scenario !== prev.scenario || st.selectedMemberId !== prev.selectedMemberId
      || st.weatherSeries !== prev.weatherSeries || st.thresholdKmh !== prev.thresholdKmh || st.thresholdIsSample !== prev.thresholdIsSample || st.layers !== prev.layers) schedule();
  }));
  if (typeof ResizeObserver === 'function') {
    // The chart is drawn at the container's pixel width so its labels keep their size.
    let lastW = 0;
    const ro = new ResizeObserver(() => {
      const w = Math.round(chartBox.clientWidth);
      if (w !== lastW) { lastW = w; schedule(); }
    });
    ro.observe(chartBox);
    m.unsub.push(() => ro.disconnect());
    if (hazardBox) {
      // The side panel ends above the hazard line, however much of it is open (live.css).
      const room = new ResizeObserver(() => root.style.setProperty('--dock-h', hazardNote.hidden ? '0px' : `${Math.ceil(dockCol.offsetHeight)}px`));
      room.observe(dockCol);
      m.unsub.push(() => room.disconnect());
    }
  }
  if (!inPanel) {
    m.strip = creditStrip(m.view?.embedded ? null : mapHost.querySelector('.tv__caption'), st0.terrain,
      { hostNote: m.view?.embedded ? 'Terrain is drawn by the 3D host. This page sends it the route, the team markers and the hazard cells.' : null });
  }
  m.unsub.push(onLayout(() => { arrange(); schedule(); requestAnimationFrame(frameMap); }));
  arrange();
  renderLayers(st0);
  render();
  frameMap();
  requestAnimationFrame(showAsked);
}

// Puts the panels where the page layout wants them. They are the same nodes in every layout:
// floating shells on a desk, wells inside one sheet on a phone, one shell in a docked panel.
function arrange() {
  if (!m) return;
  const { root, rail, side, band, dockCol, sheet, turnHead, layerBar, hazardNote, strip } = m;
  m.setWind(windOpen);
  const floating = layout() === 'desk' || layout() === 'dock';
  for (const n of [rail, side, band]) n.classList.toggle('glass', floating);
  if (layout() === 'dock') {
    side.insertBefore(turnHead, side.children[1] ?? null);
    band.prepend(el('div', { class: 'live__docklayers' }, layerBar, hazardNote));
    // Each docked panel is a page of its own: the alert stands whole in every one that has room for it.
    ({ right: side, bottom: band }[document.documentElement.dataset.panel] ?? rail).prepend(m.sosBox, m.faults);
    root.append(rail, side, band);
  } else if (floating) {
    side.insertBefore(turnHead, side.children[1] ?? null);
    dockCol.append(hazardNote, layerBar, band);
    root.append(rail, side, dockCol);
    rail.prepend(m.sosBox, m.faults);
    if (strip) root.append(strip);
  } else {
    sheet.body.append(rail, side, layerBar, hazardNote, band);
    turnHead.remove();
    placeHead();
    if (strip) sheet.over.append(strip);
    sheet.over.append(m.hazardSay);
  }
}

/** On a phone the turnaround stays over the panels. While an alert is open and the sheet is raised it goes under the team: the room is for reading and ending the alert. */
function placeHead() {
  if (!m?.sheet || !['phone', 'side'].includes(layout())) return;
  const { sheet, faults, turnHead, rail } = m, under = layout() === 'phone' && sheet.height !== 'low' && (m.store.get().scenario.own?.alerts ?? []).some((a) => !a.dismissed);
  if (under === (turnHead.parentNode === sheet.body) && turnHead.isConnected && faults.isConnected) return;
  if (under) { sheet.body.prepend(faults); rail.after(turnHead); } else sheet.head.append(faults, turnHead);
}

// The opening camera is fitted to the part of the map the panels leave clear.
function frameMap() {
  if (!m?.view || layout() === 'dock') return;
  const { rail, side, dockCol, sheet, strip } = m;
  if (layout() === 'desk') m.view.setFurniture?.([rail, side, dockCol, strip, document.getElementById('topbar')]);
  else if (sheet.height !== 'full' || layout() === 'side') m.view.setFurniture?.([sheet.root, strip, document.getElementById('topbar')]);
}

/** Keeps the user's entries and puts them in place of the sample. Returns an error text or null. */
function setOwn(own, { mergeLog = false, dropLog = false, more = {} } = {}) {
  const st = m.store.get();
  const before = st.scenario.own?.clock === 'real';
  const people = new Set(withOwn(st.scenario, own, st.route).team.map((x) => x.id));
  const kept = keepOwn(storage(), st.route, own, { mergeLog, dropLog, people });
  const scenario = withOwn(st.scenario, kept.own, st.route);
  // Clearing the user's own team gives the sample's clock back with it.
  const clock = before && kept.own.clock !== 'real' && !('now' in more) ? { clockReal: false, now: scenario.now } : !before && kept.own.clock === 'real' ? { clockReal: true, now: new Date().toISOString() } : {};
  m.store.set({ scenario, ownError: null, sampleData: L.sampleParts(scenario, st.weatherSeries).any,
    selectedMemberId: scenario.team.some((x) => x.id === st.selectedMemberId) ? st.selectedMemberId : null, ...clock, ...more });
  return kept.error;
}

// ---------- positions that do not fit the route ----------

const alertClock = (st) => { const wall = new Date().toISOString(); return { now: st.clockReal ? wall : st.now, real: st.clockReal === true, wall }; };

/** Names, with the number on the map where two people have the same one. */
function labelsOf(team) {
  const n = new Map(), key = (t) => t.name.trim().toLowerCase();
  for (const t of team) n.set(key(t), (n.get(key(t)) ?? 0) + 1);
  return new Map(team.map((t) => [t.id, n.get(key(t)) > 1 ? `${t.name} (${t.number})` : t.name]));
}

/** Raises what is new at the clock, keeps it and logs it. */
function watchFits(st) {
  const own = st.scenario.own ?? emptyOwn();
  const labels = labelsOf(st.scenario.team), people = st.scenario.team.map((t) => ({ id: t.id, name: labels.get(t.id) })), clock = alertClock(st);
  const sos = raiseSos(own, { team: people, reportOf: (t) => st.scenario.trackerFiles?.[t.id] ?? null, clock, tz: m.tz, maxLog: OWN_LIMITS.log });
  const drops = raiseDrops(sos, { team: people, dropsOf: (t) => { const f = st.scenario.fixes?.[t.id]; return f?.length && f[0]?.sample !== true ? L.dropsOf(f, Date.parse(clock.now)) : null; }, importedOf: (t) => st.scenario.trackerFiles?.[t.id]?.imported ?? '', newestOf: (t) => L.newestFix(st.scenario.fixes?.[t.id], Date.parse(clock.now)), clock, tz: m.tz, maxLog: OWN_LIMITS.log });
  const next = raiseAlerts(drops, { team: people, fixesOf: (t) => st.scenario.fixes?.[t.id] ?? null, route: st.route, origin: L.originOf(st.peak), placement: placementNow(st), offRouteThresholdKm: L.OFF_ROUTE_KM, clock, tz: m.tz, maxLog: OWN_LIMITS.log });
  if (next !== own) m.fitError = setOwn(next, { mergeLog: true });
}

// ---------- ending an alert, and bringing it back ----------
//
// Two presses, the second of which names the person. For a second after anything in the place has changed no
// button there does anything, and a held key does nothing at all: a double click or a held Enter must not end
// an alert nobody has read. The focus goes to the words, never to such a button.
const QUIET_MS = 1000;

/** Notes a change of what stands in a place ('sos' or 'fit'); its buttons wait. */
function hush(place, key) {
  m.quiet ??= {};
  if (m.quiet[place]?.key === key) return;
  m.quiet[place] = { key, at: performance.now() };
  setTimeout(() => { for (const b of m?.root.querySelectorAll(`[data-quiet="${place}"]`) ?? []) b.toggleAttribute('data-waiting', isQuiet(place)); }, QUIET_MS + 20);
}
const isQuiet = (place) => performance.now() - (m.quiet?.[place]?.at ?? -Infinity) < QUIET_MS;
const calmButton = (place, text, attrs, act) => el('button', { type: 'button', class: 'glass-button', 'data-quiet': place, 'data-waiting': isQuiet(place) ? '' : null, ...attrs,
  onKeydown: (e) => { if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); }, onClick: () => { if (!isQuiet(place)) act(); } }, text);

function endAlert(key, name) {
  const st = m.store.get();
  m.asking = null;
  m.undo = { key, name };
  m.fitError = setOwn(dismissAlert(st.scenario.own ?? emptyOwn(), key, name, { clock: alertClock(st), tz: m.tz, maxLog: OWN_LIMITS.log }), { mergeLog: true });
  render();
  m.root.querySelector('[data-undo-words]')?.focus({ preventScroll: true });
}
function bringBack(key, name) {
  const st = m.store.get();
  m.undo = null;
  m.fitError = setOwn(restoreAlert(st.scenario.own ?? emptyOwn(), key, name, { clock: alertClock(st), tz: m.tz, maxLog: OWN_LIMITS.log }), { mergeLog: true });
  render();
  [...m.root.querySelectorAll('[data-alert-h]')].find((n) => n.dataset.alertH === key)?.focus({ preventScroll: true });
}
const stampOf = (t) => `${m.when(t)} ${m.tz.label}`;
/** "Dismiss", then the question that names the person and the signal. */
function endButtons(place, a, name) {
  const key = alertKey(a), kind = a.kind ?? 'fit';
  if (m.asking !== key) return calmButton(place, 'Dismiss', { [`data-${kind}-dismiss`]: a.member, 'data-keep': `ask ${key}`, 'aria-label': `Dismiss ${aboutWords(a, name, stampOf)}` }, () => { m.asking = key; render(); [...m.root.querySelectorAll('[data-keep]')].find((n) => n.dataset.keep === `q ${key}`)?.focus({ preventScroll: true }); });
  return el('div', { class: 'live-end', role: 'group', 'aria-label': 'Dismiss it?' }, el('p', { tabindex: -1, 'data-keep': `q ${key}`, 'data-end-question': '' }, el('strong', {}, `Dismiss ${aboutWords(a, name, stampOf)}?`)),
    el('div', { class: 'live__teamacts' }, calmButton(place, 'Yes, dismiss it', { [`data-${kind}-yes`]: a.member, 'data-keep': `yes ${key}` }, () => endAlert(key, name)), calmButton(place, 'Keep it', { 'data-keep': `no ${key}` }, () => { m.asking = null; render(); [...m.root.querySelectorAll('[data-alert-h]')].find((n) => n.dataset.alertH === key)?.focus({ preventScroll: true }); })));
}
/** The last alert ended here, with the way back. */
function undoLine() {
  const kept = m.store.get().scenario.own?.alerts ?? [], a = m.undo && (dismissedGroup(kept, m.undo.key) ?? kept.find((x) => alertKey(x) === m.undo.key && x.dismissed));
  return a ? el('div', { class: 'live-sos__undo glass-well-thick' }, el('p', { tabindex: -1, 'data-undo-words': '', 'data-keep': 'undo' }, `Dismissed: ${aboutWords(a, m.undo.name, stampOf)}.`), calmButton('sos', 'Bring it back', { 'data-undo': '', 'data-keep': 'undo button' }, () => bringBack(m.undo.key, m.undo.name))) : null;
}
/** Redraws a place and puts the focus back on what had it. */
function keepFocus(box, draw) {
  const was = box.contains(document.activeElement) ? document.activeElement.dataset.keep : null;
  draw();
  if (was) [...box.querySelectorAll('[data-keep]')].find((n) => n.dataset.keep === was)?.focus({ preventScroll: true });
}

/** The alert in the row of its person: the facts, what to do, what it may be, and the only way to end it. */
function fitAlert(v, a) {
  const when = (t) => `${m.when(t)} ${m.tz.label}`, age = (Date.parse(m.store.get().now) - Date.parse(a.fixTime)) / MIN_MS;
  const same = v.misfit && v.progress.lastFixTime === a.fixTime;
  const other = a.latest && a.latest.fixTime !== a.fixTime ? a.latest : null;
  const latest = same ? null : !v.progress.hasFix ? null : v.misfit ? `The latest fix, ${when(v.progress.lastFixTime)}, does not fit either: ${offWords(v.misfit)}.`
    : v.offRoute ? 'The latest fix is off the route line.' : v.progressUnavailable ? 'The latest fix is on a stretch where progress cannot be measured.' : v.byMapOnly ? 'The latest fix has no height, so it cannot be checked.' : v.alert && isDrop(v.alert) ? null : 'The latest fix fits the route again.';
  return el('div', { class: 'live-member__fit', 'data-fit-alert': v.id },
    el('p', { tabindex: -1, 'data-alert-h': alertKey(a), 'data-keep': `h ${alertKey(a)}` }, el('strong', {}, misfitWords(a)), ` ${CHECK_WORDS}${a.keys.length === 1 && v.progress.lastFixTime === a.fixTime ? ` ${ONE_SO_FAR}` : ''}`),
    el('p', {}, `Fix: ${when(a.fixTime)}${age >= 0 ? `, ${L.fmtAge(age)} before the clock` : ', later than the clock'}. Height ${fmtNum(a.altM)} m. Section: ${sectionWords(a)}. ${lastFitWords(a, when)}`),
    other && el('p', { 'data-fit-other': '' }, `This is the largest of ${a.keys.length} that do not fit. The latest of them: ${when(other.fixTime)}, height ${fmtNum(other.altM)} m, ${offWords(other)}.`),
    latest && el('p', { 'data-fit-latest': '' }, latest),
    (a.notLogged || m.fitError) && el('p', {}, [a.notLogged ? 'Not in the decision log: the log is full.' : null, m.fitError].filter(Boolean).join(' ')),
    endButtons('fit', a, v.label));
}

/** What every alert ends with: whether it was kept and logged, and the buttons. */
const alertEnd = (place, a, name) => [(a.notLogged || m.fitError) && el('p', { 'data-not-kept': '' }, [a.notLogged ? 'Not in the decision log: the log is full.' : null, m.fitError].filter(Boolean).join(' ')), endButtons(place, a, name)];
/** The words of a drop: the size, the heights and times, and what the fixes after it show. No cause is known or named. */
function dropLines(a, v, age = null) {
  // The fixes that are loaded can say by now that it was the reading that was odd.
  const now = v?.drops?.length ? v.drops.some((d) => d.kind === 'drop' && d.fromTime < a.toTime && a.fromTime < d.toTime) : null;
  const odd = now === false && v.drops.some((d) => d.kind === 'odd-reading' && d.fromTime <= a.toTime && a.fromTime <= d.toTime);
  return [el('p', { 'data-drop': '' }, el('strong', {}, `${dropFacts(a, stampOf)} ${afterWords(a, stampOf)}`), age),
    odd && el('p', { 'data-drop-odd': '' }, 'Later readings came back up: with them it counts as an odd height reading.'),
    a.before && el('p', { 'data-sos-before': '' }, beforeWords(a, stampOf, m.store.get().clockReal === true)),
    el('p', {}, 'Check with the climber. This tool does not alert anyone.')];
}

/** Emergency flags, then drops with no movement after them, over the team, each by itself; then all messages that mention an emergency behind one button. */
function renderSos(team, open) {
  if (!open.some(isMention)) m.wordsOpen = null;
  const nowMs = Date.parse(m.store.get().now), timeOf = (a) => (isDrop(a) ? a.toTime : a.time), t0 = (a) => (timeOf(a) === null ? Infinity : Date.parse(timeOf(a)));
  // One of somebody who has been taken out of the team is still there until it is dismissed.
  const list = open.filter((a) => isTop(a) || (isDrop(a) && !team.some((v) => v.id === a.member))).map((a) => { const v = team.find((q) => q.id === a.member) ?? null; return { a, v, name: v?.label ?? `${a.name || 'Somebody'} (no longer in the team)` }; })
    .sort((p, q) => alertOrder(p.a, q.a));
  // One alone stands open; several, or one beside something graver, open on a press.
  const words = list.filter(({ a }) => isMention(a) && !isCalledOff(a)), wordsOpen = m.wordsOpen ?? list.length === 1;
  if (m.asking && !m.asking.startsWith('fit') && !open.some((a) => alertKey(a) === m.asking || (a.old && m.asking === `earlier ${a.member} drops`))) m.asking = null;
  const age = (a) => (timeOf(a) === null || t0(a) > nowMs ? '' : ` ${L.fmtAge((nowMs - Date.parse(a.lastTime ?? timeOf(a))) / MIN_MS)} before the clock.`);
  // The ages move with the clock and are written in place. Anything else is a change of what stands there.
  const key = JSON.stringify([list.map(({ a, v, name }) => [name, a, t0(a) > nowMs, isDrop(a) ? v?.drops : null]), m.asking, wordsOpen, m.undo?.key ?? null, m.fitError ?? null, (m.store.get().scenario.own?.alerts ?? []).filter((a) => a.dismissed).length]);
  if (key === m.sosKey) { for (const n of m.sosBox.querySelectorAll('[data-age]')) { const one = list.find(({ a }) => alertKey(a) === n.dataset.age); if (one && n.textContent !== age(one.a)) n.textContent = age(one.a); } return; }
  m.sosKey = key;
  hush('sos', key);
  const undo = undoLine(), head = (a, words) => el('h2', { class: 'live-sos__h', tabindex: -1, 'data-alert-h': alertKey(a), 'data-keep': `h ${alertKey(a)}` }, words), ages = (a) => el('span', { 'data-age': alertKey(a) }, age(a));
  keepFocus(m.sosBox, () => {
    m.sosBox.hidden = !list.length && !undo;
    const one = ({ a, v, name }) => (isDrop(a)
      ? el('section', { class: 'live-sos__one glass-well-thick', 'data-drop-alert': a.member, 'aria-label': `Drop: ${name}` }, head(a, `${name}: ${dropWords(a)}`), dropLines(a, v, ages(a)), alertEnd('sos', a, name))
      : el('section', { class: 'live-sos__one glass-well-thick', 'data-sos-alert': a.member, 'aria-label': `Emergency: ${name}` }, head(a, isCalledOff(a) ? `${name}: \u201c${a.ended.words}\u201d in the tracker file` : `${name}: ${a.mention ? 'possible emergency' : a.said ? 'SOS' : 'emergency flag'} in the tracker file`),
        el('p', { 'data-sos-flag': '' }, el('strong', {}, flagWords(a, stampOf, nowMs)), ages(a), ` ${flagSays(a)}`),
        a.before && el('p', { 'data-sos-before': '' }, beforeWords(a, stampOf, m.store.get().clockReal === true)),
        el('p', { 'data-sos-newest': '' }, newestSays(a, stampOf)),
        a.ended && !isCalledOff(a) && el('p', { 'data-sos-ended': '' }, endedWords(a, stampOf)),
        a.unread > 0 && el('p', {}, unreadWords(a.unread, a.entries)),
        el('p', {}, `${SOS_WORDS} This tool does not alert anyone.`), alertEnd('sos', a, name)));
    const flip = () => { m.wordsOpen = !wordsOpen; render(); };
    fill(m.sosBox, undo, ...list.filter(({ a }) => !isMention(a)).map(one), !words.length ? null : words.length === 1 && wordsOpen ? one(words[0]) : el('section', { class: 'live-sos__words glass-well-thick', 'aria-label': 'Messages that mention an emergency' },
      el('button', { type: 'button', class: 'foldbtn', 'aria-expanded': String(wordsOpen), 'aria-controls': 'live-sos-words', 'data-keep': 'words', 'data-words': String(words.length), onClick: flip }, el('span', {}, `${words.length === 1 ? 'Message that mentions' : 'Messages that mention'} an emergency (${words.length})`), icon('down', 16)),
      el('div', { id: 'live-sos-words', class: 'fold', hidden: !wordsOpen }, words.map(one))), ...list.filter(({ a }) => isCalledOff(a)).map(one));
  });
}

/** The bar at the top of the page asks for a person (app/alertbar.js): their alert, or their row, with the focus on it. */
function showAsked() {
  const ask = m?.store.get().showPerson;
  if (!ask || ask.routeId !== m.store.get().route?.id) return;
  const { store } = m;
  store.set({ showPerson: null, selectedMemberId: store.get().scenario.team.some((t) => t.id === ask.member) ? ask.member : store.get().selectedMemberId });
  if (layout() === 'phone') m.sheet.set('full', { animate: false });
  if (ask.kind === 'mention') m.wordsOpen = true;
  render();
  const id = CSS.escape(ask.member), spot = (['sos', 'mention', 'over'].includes(ask.kind) && m.sosBox.querySelector(`[data-sos-alert="${id}"]`)) || (ask.kind === 'earlier' && m.root.querySelector(`[data-earlier-alert="${id}"]`)) || (ask.kind === 'drop' && m.root.querySelector(`[data-drop-alert="${id}"]`)) || (ask.kind === 'fit' && m.teamList.querySelector(`[data-fit-alert="${id}"]`)) || m.teamList.querySelector(`[data-member-id="${id}"]`);
  spot?.scrollIntoView({ block: 'nearest' });
  (spot?.querySelector('[data-alert-h]') ?? spot)?.focus({ preventScroll: true });
}

function useRealClock(on) {
  const own = m.store.get().scenario.own ?? emptyOwn();
  setOwn({ ...own, clock: on ? 'real' : 'scenario' });
}

/** Opens the tracker import, which stands under the team. */
function openImport() {
  if (m.track.region.hidden) m.track.button.click();
  m.importBox.open = true;
  m.importBox.scrollIntoView({ block: 'nearest' });
  m.importBox.querySelector('select')?.focus({ preventScroll: true });
}

function openLogEntry() {
  if (!m) return;
  m.tabs.show('log');
  if (layout() === 'phone') m.sheet.set('full');
  const input = m.root.querySelector('#live-log-text');
  input?.scrollIntoView({ block: 'nearest' });
  input?.focus({ preventScroll: layout() !== 'phone' });
}

function schedule() {
  if (!m || m.raf) return;
  m.raf = requestAnimationFrame(() => { if (m) { m.raf = 0; render(); } });
}

function setClock(ms) {
  if (!m || !Number.isFinite(ms)) return;
  const range = currentClockRange(m.store.get());
  moveClock(new Date(L.clampClock(ms, range)).toISOString());
}

// Moving the clock by hand leaves the real time: from then on it is the scenario clock again.
function moveClock(now) {
  const st = m.store.get();
  if (st.clockReal) setOwn({ ...(st.scenario.own ?? emptyOwn()), clock: 'scenario' }, { more: { clockReal: false, now } });
  else m.store.set({ now });
}

// A jump to a named instant (reset, first forecast step, last imported fix) is not held to the
// slider's present range; the slider then re-centres on the new clock.
function jumpClock(ms) {
  if (!m || !Number.isFinite(ms)) return;
  moveClock(new Date(ms).toISOString());
}

function currentClockRange(st) {
  const fixTimes = [];
  for (const list of Object.values(st.scenario.fixes ?? {})) {
    for (const f of [list[0], list[list.length - 1]]) {
      const t = f?.time ? Date.parse(f.time) : NaN;
      if (Number.isFinite(t)) fixTimes.push(t);
    }
  }
  return L.clockRange({ seriesTimesMs: st.weatherSeries?.timesMs ?? null, nowMs: Date.parse(st.now), fixTimesMs: fixTimes });
}

function renderLayers(st) {
  for (const b of m.layerBar.querySelectorAll('button')) b.setAttribute('aria-pressed', String(Boolean(st.layers?.[b.dataset.layer])));
  renderHazardLayer(st);
  m.view?.setLayers(st.layers);
}

// Geometry-derived hazard cells along the route, computed the first time the layer is switched on.
// Whenever it is on and nothing is drawn, the note opens with one of the HAZARD_SAY sentences.
function renderHazardLayer(st) {
  const on = Boolean(st.layers?.hazards);
  if (m.hazardBox) { renderHazardBox(st, on); return; }
  const { state, text, count = '' } = on ? hazardLayerState(st) : { state: { say: null }, text: '' };
  const words = [hazardWords(state), text].filter(Boolean).join(' ');
  m.hazardNote.hidden = !on;
  const over = [state.say && HAZARD_SAY[state.say], count].filter(Boolean).join(' ');
  m.hazardSay.hidden = !over;
  if (m.hazardNote.textContent !== words) m.hazardNote.textContent = words;
  if (m.hazardSay.textContent !== over) m.hazardSay.textContent = over;
}

function buildHazardBox() {
  const line = el('p', { class: 'live__hazard-line', role: 'status' });
  const warn = el('p', { class: 'live__hazard-warn' });
  const cover = el('p', { class: 'live__hazard-cover' });
  const more = fold('About the hazard areas');
  more.button.className = 'iconbtn';
  more.button.replaceChildren(icon('info'));
  more.button.setAttribute('aria-label', 'About the hazard areas: method, limits and classes');
  more.button.title = 'Method, limits and classes';
  more.region.classList.add('live__hazard-more', 'scroll');
  return { line, warn, cover, more, root: el('div', { class: 'live__hazard-note live__hazard-note--short glass-plate', hidden: true }, el('div', { class: 'live__hazard-row' }, line, more.button), cover, warn, more.region) };
}

// Overlay: the 3D host writes the two warning lines on its own picture when it says so in its hello
// (hazardNotes). In every other case, no host included, they stand here.
function renderHazardBox(st, on) {
  const { root, line, warn, cover, more } = m.hazardBox;
  const info = st.hazardScene, c = info?.counts, classed = st.hazardClassesShown !== false;
  const { say, why } = hostHazardState({ own: info, refused: st.hazardRefused, viewer: st.viewerPresent === true });
  const along = sampledWords(st), radius = Math.round(HAZARD_LAYER.halfWidthKm * 1000);
  const plain = along.startsWith('the mapped route line') && !along.includes('where nothing is mapped');
  const put = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  const warning = st.hazardNotesByHost === true ? '' : `${HAZARD_NOTE} ${classed ? HAZARD_COLOUR : 'Redder and solid outline: more serious ground, not more likely.'} ${HAZARD_KEY}`;
  put(line, say ? hazardWords({ say, why }) : `${fmtNum(info.sent)} cells within ${radius} m of ${plain ? 'the route' : 'the line sampled'}`);
  put(warn, warning);
  warn.hidden = !warning;
  // How many sections were not checked, or not along the climbed line: in view. Which and why: behind the button.
  const coverage = info?.status === 'ready' ? hazardCoverage(placementNow(st), { peakName: st.peak.name }) : null;
  const count = coverage?.count ?? '';
  put(cover, count);
  cover.hidden = !count;
  const parts = [
    ...(count ? [['Sections', coverage.lines.map((l) => l.text).join(' ')]] : []),
    ['Method', `${info?.basis ? `${info.basis.charAt(0).toUpperCase()}${info.basis.slice(1)}. ` : ''}Sampled within ${radius} m of ${along}.`],
    ['Limits', 'It cannot see seracs, crevasses, snowpack or current conditions.'],
    ['Classes', `Avalanche slope band (${classed ? 'red, ' : ''}solid outline${c && !say ? `, ${fmtNum(c.avalanche)} cells` : ''}). Runout exposure (${classed ? 'yellow, ' : ''}dashed outline${c && !say ? `, ${fmtNum(c.runout)} cells` : ''}). More on the Hazards tab.`],
  ];
  if (more.region.textContent !== parts.flat().join('')) fill(more.region, ...parts.map(([name, text]) => el('p', {}, el('strong', {}, name), el('span', {}, text))));
  root.hidden = !on;
  if (!on) m.root.style.setProperty('--dock-h', '0px');
  // Over the map while a sheet hides the box: the state, and the warning when no host shows it.
  put(m.hazardSay, [say && HAZARD_SAY[say], count, warning].filter(Boolean).join(' '));
  m.hazardSay.hidden = !on || !m.hazardSay.textContent;
}

function hazardLayerState(st) {
  const about = `${HAZARD_NOTE} ${HAZARD_COLOUR} ${HAZARD_KEY}`;
  const within = `within ${Math.round(HAZARD_LAYER.halfWidthKm * 1000)} m of ${sampledWords(st)}`;
  const cannot = 'The layer cannot see seracs, crevasses, snowpack or current conditions.';
  if (m.ctx.embed?.embedded) {
    // The 3D host draws the cells; the scene page computes and sends them and reports here.
    const info = st.hazardScene, c = info?.counts;
    const state = hostHazardState({ own: info, refused: st.hazardRefused, viewer: st.viewerPresent === true });
    // A viewer that does not read the class colours the cells by level: its own words for that.
    const basis = st.hazardClassesShown === false ? `${HAZARD_NOTE} Redder and solid outline: more serious ground, not more likely.` : about;
    const sent = info?.sent ? `${fmtNum(info.sent)} cells sent to the 3D host${c ? ` (avalanche slope band, solid, ${fmtNum(c.avalanche)}; runout exposure, dashed, ${fmtNum(c.runout)})` : ''} ${within}.` : '';
    return { state, text: [state.say === 'failed' ? '' : basis, info?.status === 'ready' ? coverageTextOfFields(info) : '', state.say === 'failed' ? '' : sent, `${cannot} Classes and limits are on the Hazards tab of the full page.`].filter(Boolean).join(' ') };
  }
  const elsewhere = 'Documented section hazards are on the Hazards tab.';
  const failed = (why) => ({ state: { say: 'failed', why }, text: elsewhere });
  if (!m.view) return failed('The terrain view could not start');
  if (m.view.webgl === false || m.glLost) return failed('This browser cannot draw the terrain (no WebGL)');
  if (!st.terrain) return failed(`There is no terrain model for ${st.peak.name}`);
  if (m.hazardError) return failed(m.hazardError);
  const coverage = hazardCoverage(placementNow(st), { peakName: st.peak.name });
  if (coverage.all) return failed(coverage.reason);
  if (!m.hazardCells) {
    // Worked out after a paint: it takes about a second, and until then the note says so.
    const mine = m;
    m.hazardTimer ??= setTimeout(() => { if (m === mine && m.alive) computeHazardCells(); }, 60);
    return { state: { say: 'working' }, text: `${about} ${coverage.text}`.trim(), count: coverage.count };
  }
  if (m.hazardCells.sampled === 0) return failed('No part of the line lies on the terrain, so no ground was checked');
  const c = m.hazardCells.counts;
  return {
    state: { say: m.hazardCells.cells.length ? null : 'none' },
    count: coverage.count,
    text: `${about} ${coverage.text ? `${coverage.text} ` : ''}Avalanche slope band (red, solid, ${fmtNum(c.avalanche)} cells) and runout exposure (yellow, dashed, ${fmtNum(c.runout)} cells) ${within}. ${cannot} Classes, limits and documented hazards are on the Hazards tab.`,
  };
}

function computeHazardCells() {
  const st = m.store.get();
  try {
    const out = routeHazardCells(m.core.hazard, st.terrain, hazardLines(m.core.routes.routePlacement(st.route, st.peak, st.terrain)));
    m.view.setHazardCells(out.cells);
    m.hazardCells = out;
  } catch (err) {
    console.warn('Live view: hazard overlay not computed.', err);
    m.hazardError = `The cells could not be computed (${err?.message ?? err})`;
  }
  renderHazardLayer(m.store.get());
}

// What the Hazards layer is sampled along, in words.
function sampledWords(st) {
  const pl = placementNow(st);
  const along = hazardLineText(pl);
  return `${along ?? 'the route (no two consecutive waypoints are placed, so nothing is sampled)'}${along && pl.hasGaps ? '; nothing else is sampled next to a waypoint that is not placed' : ''}`;
}

// Which waypoints are placed: checked against this page's terrain, or, inside a 3D host where
// the page loads none, the result the scene-sending page left in the store.
function placementNow(st) {
  if (!st.terrain && st.scenePlacement?.routeId === st.route.id) return st.scenePlacement;
  return m.core.routes.routePlacement(st.route, st.peak, st.terrain ?? null);
}

// Forecast bands are recomputed only when the series changes, not on every clock tick.
function bandsFor(st) {
  const series = st.weatherSeries;
  if (!series) return null;
  if (m.bands && m.bands.series === series) return m.bands;
  const places = L.forecastPlaces(st.route);
  const rows = places.map((p) => {
    if (p.altM === null) return { place: p, band: null, noHeight: true };
    try { return { place: p, band: L.altitudeBand(series, p.altM) }; } catch (err) { return { place: p, band: null, error: err }; }
  });
  m.bands = { series, rows };
  return m.bands;
}

function render() {
  if (!m || !m.alive) return;
  let st = m.store.get();
  if (!st.route || !st.scenario || !st.now) return;
  try { watchFits(st); st = m.store.get(); } catch (err) { console.warn('Live view: the heights of the fixes could not be checked.', err); }
  const nowMs = Date.parse(st.now);
  let team = [];
  try {
    team = L.teamView({ scenario: st.scenario, route: st.route, peak: st.peak, now: st.now, placement: placementNow(st) });
  } catch (err) {
    console.warn('Live view: team state could not be computed.', err);
    fill(m.teamList, el('li', { class: 'live__empty', role: 'alert' }, `Team state could not be computed: ${err?.message ?? err}`));
  }
  const bands = bandsFor(st);
  const rows = bands ? bands.rows.map((r) => ({ ...r, now: r.band ? rowAt(r.band, nowMs) : null })) : [];

  const open = openAlerts(st.scenario.own);
  m.alerts = new Map(open.filter(isFit).map((a) => [a.member, a]));
  m.rowDrops = open.filter((a) => isDrop(a) && !a.old && !isTop(a)); // with movement after them, or nothing known yet: in the person's row
  m.sosOpen = new Set(open.filter(isSos).map((a) => a.member));
  placeHead();
  renderTeam(st, team);
  renderSos(team, open);
  renderMarkers(st, team, rows[0]);
  renderTurnaround(st, team, nowMs);
  renderForecast(st, rows, nowMs);
  if (m.lastLog !== st.scenario.log) renderLog(st);
  m.logStamp.textContent = st.clockReal ? 'Stamped with the real time. Kept in this browser.' : 'Stamped with the scenario clock, not the real time. Kept in this browser.';
  renderBand(st, rows[0], nowMs);
}

// ---------- team rail ----------

const ageOf = (t) => L.fmtAge((Date.parse(m.store.get().now) - Date.parse(t)) / MIN_MS);
const dayClock = (v, t) => (v.reached?.anyDay ? `${fmtDate(t, m.tz.utcOffsetMinutes)} ${fmtClock(t, m.tz.utcOffsetMinutes)}` : m.clockAt(t));
/** Reached is said of a recent fix only. An older one is the last fix there, with its age and distance. */
function reachedText(v, target) {
  const r = v.reached, recent = Date.parse(m.store.get().now) - Date.parse(r.lastTime) <= tracking.DEFAULTS.staleAfterMinutes * MIN_MS;
  const where = r.past ? 'past it' : `${Math.round(r.distanceM)} m from it on the map`;
  return recent ? `Reached ${target} at ${dayClock(v, r.time)}. Last fix there ${dayClock(v, r.lastTime)}, ${ageOf(r.lastTime)} ago, ${where}.` : `Last fix near ${target}: ${dayClock(v, r.lastTime)}, ${ageOf(r.lastTime)} ago, ${where}.`;
}
const nearLine = (v, target) => `${L.nearText(v.near, target).replace(/^l/, 'L')}, at ${m.when(v.near.lastTime)} ${m.tz.label}, ${ageOf(v.near.lastTime)} ago.`;

function paceText(v, target) {
  if (v.status === 'holding') return { text: 'Holding', tone: 'muted' };
  if (v.status === 'down') return { text: 'Going down', tone: 'muted' };
  if (!v.progress.hasFix) return { text: 'no fix', tone: 'muted' };
  if (v.longStill && !(v.longStill.camp && v.projection?.ascentProjection)) return { text: L.longStillWords(v.longStill, m.clockAt, Date.parse(m.store.get().now)).replace(/^./, (c) => c.toLowerCase()), tone: 'muted' };
  if (v.reached && v.stoppedSince) return { text: v.stoppedText, tone: 'muted' };
  if (v.reached) return { text: reachedText(v, target).replace(/\.$/, ''), tone: 'muted' };
  if (v.stoppedSince && v.noProjection?.code === 'stopped') return { text: `${v.stoppedSure ? 'not moving' : 'little or no movement'} since ${m.clockAt(v.stoppedSince)}`, tone: 'muted' };
  if (v.noProjection) return { text: ['alarm', 'one-reading'].includes(v.noProjection.code) ? 'arrival not given' : 'no projection', tone: 'muted' };
  if (!v.projection) return { text: NO_VALUE, tone: 'muted' };
  if (!v.projection.ascentProjection) return { text: 'moving down-route', tone: 'muted' };
  const d = L.planDeltaText(v);
  return d ? { text: d.text, range: d.rangeText, tone: d.tone } : { text: NO_VALUE, tone: 'muted' };
}

const figureCell = (key, label, value, missing) => el('span', { class: ['live-member__cell', `live-member__cell--${key}`, (value === null || value === 'No fix') && 'live-member__cell--none'] },
  el('span', { class: 'sr' }, label), value ?? [el('span', { 'aria-hidden': 'true' }, '\u2013'), el('span', { class: 'sr' }, missing)]);

function memberRow(st, v, off) {
  const selected = st.selectedMemberId === v.id;
  const target = L.shortName(st.route.waypoints.find((w) => w.id === (v.entered ? st.scenario.own?.push?.target : st.scenario.plan.targetWaypointId))?.name ?? 'target');
  const pace = paceText(v, target);
  // The number is a filled circle at a reported fix, hollow where the position is estimated.
  const shape = v.tracker.inEmergency || v.tracker.file?.flags.length || m.sosOpen?.has(v.id) || v.alarm || v.longStill || v.otherPlace || v.oneReading || v.offRoute || v.misfit || v.stale ? 'stale' : v.position?.estimated ? 'estimated' : v.position ? 'member' : 'none';
  const holding = v.status === 'holding';
  const alt = Number.isFinite(v.altitudeM) && v.heightInFix
    ? ` \u00b7 ${fmtNum(v.altitudeM)} m${v.altitudeNoiseM ? ` \u00b1${fmtNum(v.altitudeNoiseM)}` : ''}` : '';
  const ofr = v.oxygen?.usesOxygen ? v.oxygen.fractionRange : null;
  // With no number and size of bottles entered there is no share of a full supply, only litres.
  const o2 = ofr ? `${fmtNum(ofr.low * 100)}\u2013${fmtNum(ofr.high * 100)}%` : v.oxygen?.figure ? fmtRange(v.oxygen.litresRemainingRange.low, v.oxygen.litresRemainingRange.high, 'L') : null;
  const ageText = (min) => (min < 90 ? `${Math.round(min)} min` : L.fmtAge(min));
  const head = el('button', {
    type: 'button', class: 'live-member__head', 'aria-pressed': String(selected), 'aria-expanded': String(selected), 'data-member-id': v.id,
    onClick: () => m.store.set({ selectedMemberId: selected ? null : v.id }),
  },
    el('span', { class: `live-member__num live-member__num--${shape}`, 'aria-hidden': 'true' }, v.number ?? ''),
    el('span', { class: 'live-member__name' }, v.label),
    // One line: oxygen left, height and age of the last fix. The rest opens with the row.
    // Every row has all three figures: a missing one keeps its place, or the next would stand under its heading.
    figureCell('o2', 'oxygen left ', o2, v.oxygen && !v.oxygen.usesOxygen ? (v.entered ? 'climbs without' : 'none entered') : v.oxygen?.missing ?? 'not known'),
    v.progress.hasFix
      ? [el('span', { class: 'live-member__cell live-member__cell--alt' }, el('span', { class: 'sr' }, 'height '), Number.isFinite(v.altitudeM) ? `${fmtNum(v.altitudeM)} m` : [el('span', { 'aria-hidden': 'true' }, '\u2013'), el('span', { class: 'sr' }, 'no height from tracker')]),
        el('span', { class: ['live-member__cell', 'live-member__cell--age', v.stale && 'is-stale'] }, el('span', { class: 'sr' }, 'last fix '), ageText(v.fixAgeMinutes), v.position?.estimated && el('span', { class: 'live-member__est' }, 'est.'))]
      : [figureCell('alt', 'height ', null, 'not known'), figureCell('age', 'last fix ', v.sampleWithheld ? null : 'No fix', 'sample position not shown')],
    v.sampleWithheld && !v.progress.hasFix && el('span', { class: 'live-member__held' }, 'Sample position not shown'),
    // Said on every row when the team is a mix; when every row is sample the heading says it once.
    el('span', { class: ['live-member__src', (m.allSample || (m.allEntered && !v.progress.hasFix)) && 'sr'] }, v.sample ? sampleChip('Sample') : v.entered && enteredLabel(), !v.sample && (v.progress.hasFix || v.fixSource) && chip('Imported', { title: 'Fixes parsed from the text or file you supplied.' })));

  const how = []; // pace basis and the oxygen arithmetic, opened on a tap
  // Shown whether or not the row is open: trouble with the fix, and what a feed does not say. The gravest first.
  const always = { list: [], push(node, rank = 9) { this.list.push({ node, rank }); } }, RANK = { flag: 0, drop: 1, otherDrop: 2, still: 3, old: 3.5, words: 4, oneReading: 5, fit: 6, off: 7 };
  const dropped = openAlerts(st.scenario.own).some((a) => a.member === v.id && isDrop(a) && withholds(a)); // nothing that comforts beside it
  const lines = [];
  const tr = v.tracker;
  if (tr.inEmergency) {
    always.push(el('p', { class: 'live-member__alert' },
      chip('Tracker reports emergency', { tone: 'alert', title: L.FLAG_FIELD_NOTE }),
      el('span', {}, ` flag set since ${m.clockAt(tr.emergencySince)} in the feed. This tool does not alert anyone.`)), RANK.flag);
  } else if (tr.emergencyLastFlagged) {
    always.push(el('p', { class: 'live-member__alert' }, `Tracker emergency flag was set until ${m.clockAt(tr.emergencyLastFlagged)}. A later fix says it is off.`), RANK.flag);
  }
  if (tr.file?.flags.length) {
    // Said whether or not the clock has reached it, and after the alert has been dismissed.
    const f = tr.file.flags.filter((q) => !q.mention).at(-1) ?? tr.file.flags.at(-1), n = tr.file.flags.length;
    always.push(el('p', { class: 'live-member__alert', 'data-file-flag': '' }, `${flagWords(f, stampOf, Date.parse(st.now))}${n > 1 ? ` ${n - 1} more ${n === 2 ? 'signal' : 'signals'} in the file.` : ''}${m.sosOpen?.has(v.id) ? '' : ' Dismissed.'}`), f.mention ? RANK.words : RANK.flag);
  } else if (m.sosOpen?.has(v.id)) always.push(el('p', { class: 'live-member__alert', 'data-file-flag': '' }, 'An emergency flag was in the tracker file loaded before. See the alert over the team.'), RANK.flag);
  else if (tr.noFlagNote && !dropped) always.push(el('p', { class: 'live-member__fix', 'data-no-flag-note': '' }, tr.noFlagNote));
  for (const a of (st.scenario.own?.alerts ?? []).filter((x) => x.member === v.id && x.dismissed).slice(-3)) {
    lines.push(el('div', { class: 'live-member__fix live-member__back', 'data-dismissed': '' }, el('p', {}, `Dismissed: ${aboutWords(a, v.label, stampOf)}.`), el('button', { type: 'button', class: 'glass-button', 'data-keep': `back ${alertKey(a)}`, onClick: () => bringBack(alertKey(a), v.label) }, 'Bring it back')));
  }
  if (tr.unread > 0) always.push(el('p', { class: 'live-member__fix', 'data-unread': String(tr.unread) }, unreadWords(tr.unread, tr.entries)));
  if (v.laterFixes) always.push(el('p', { class: 'live-member__fix', 'data-later': String(v.laterFixes.count) }, `${v.laterFixes.count} ${v.laterFixes.count === 1 ? 'fix is' : 'fixes are'} later than the clock and not used, the first at ${m.when(v.laterFixes.first)} ${m.tz.label}.`));
  if (v.progress.hasFix && !v.heightInFix) always.push(el('p', { class: 'live-member__fix' }, 'No height from tracker.'));
  if (v.stillSince && !v.stoppedSince && !v.longStill) always.push(el('p', { class: 'live-member__fix', 'data-still': '' }, `${v.stillSure ? 'No movement measured' : 'Little or no movement'} since ${m.clockAt(v.stillSince)} (${L.hoursMinutes((Date.parse(v.progress.lastFixTime) - Date.parse(v.stillSince)) / MIN_MS)}).`));
  if (v.longStill) always.push(el('p', { class: 'live-member__alert', 'data-long-still': '' }, el('strong', {}, `${L.longStillWords(v.longStill, m.clockAt, Date.parse(st.now))}.`), v.longStill.camp ? ` At ${v.longStill.camp.name}.` : ' Check with the climber.'), RANK.still);
  else if (v.stoppedSince) always.push(el('p', { class: 'live-member__alert', 'data-stopped': '' }, `${v.stoppedText.replace(/^./, (c) => c.toUpperCase())}.`), RANK.still);
  if (tr.message) {
    always.push(el('p', { class: 'live-member__msg' },
      el('span', { class: 'live-member__k' }, `Tracker message ${m.clockAt(tr.message.time)}: `),
      [tr.message.event, tr.message.text].filter(Boolean).join(' \u00b7 ')));
  }
  for (const a of (m.rowDrops ?? []).filter((x) => x.member === v.id)) {
    always.push(el('div', { class: 'live-member__fit', 'data-drop-alert': v.id }, el('p', { tabindex: -1, 'data-alert-h': alertKey(a), 'data-keep': `h ${alertKey(a)}` }, el('strong', {}, `${dropWords(a)}.`)), dropLines(a, v), alertEnd('fit', a, v.label)), RANK.otherDrop);
  }
  const topDrops = openAlerts(st.scenario.own).filter((a) => a.member === v.id && isDrop(a) && isTop(a));
  if (topDrops.length) always.push(el('p', { class: 'live-member__alert' }, `${topDrops.map(dropWords).join('. ')}. See the alert over the team.`), RANK.drop);
  if (v.oneReading) always.push(el('p', { class: 'live-member__alert', 'data-one-reading': '' }, el('strong', {}, oneReadingWords(v.oneReading)), ` ${dropFacts(v.oneReading, stampOf)} The next reading will show more.`), RANK.oneReading);
  const group = earlierGroup(st.scenario.own?.alerts, v.id);
  if (group) {
    // Drops of more than a day ago after which they went on: one low box for all of them.
    const open = m.earlier?.has(v.id) === true, id = `earlier-${v.id}`, flip = () => { m.earlier ??= new Set(); if (!m.earlier.delete(v.id)) m.earlier.add(v.id); render(); [...m.teamList.querySelectorAll('[data-keep]')].find((n) => n.dataset.keep === id)?.focus({ preventScroll: true }); };
    always.push(el('div', { class: 'live-member__fit live-member__old', 'data-earlier-alert': v.id, 'data-earlier': String(group.drops.length) },
      el('p', { tabindex: -1, 'data-alert-h': alertKey(group), 'data-keep': `h ${alertKey(group)}` }, el('strong', {}, `${earlierWords(group.drops, (t) => m.when(t).replace(/\s*\d\d:\d\d.*$/, ''))}.`), ' They moved within 2 hours after. The cause is not known. Check with the climber.'),
      el('button', { type: 'button', class: 'foldbtn', 'aria-expanded': String(open), 'aria-controls': id, 'data-keep': id, 'data-earlier-list': '', onClick: flip }, el('span', {}, group.drops.length > 1 ? 'All of them' : 'Heights and times'), icon('down', 16)),
      el('ul', { id, class: 'live-member__fix live-member__earlier', hidden: !open }, group.drops.map((d) => el('li', {}, `${dropWords(d)}. ${dropFacts(d, stampOf)} ${afterWords(d, stampOf)}`))),
      alertEnd('fit', group, v.label)), RANK.old);
  }
  const odd = v.drops.filter((d) => d.kind === 'odd-reading'), odds = odd.reduce((n, d) => n + d.readings, 0), gap = v.drops.filter((d) => d.kind === 'gap').at(-1);
  if (odds) { const d = odd.at(-1); always.push(el('p', { class: 'live-member__fix', 'data-odd': String(odds) }, `${odds === 1 ? 'One odd height reading' : `${odds} odd height readings, the latest`}: ${fmtNum(d.toM)} m at ${stampOf(d.toTime)}, ${fmtNum(Math.abs(d.dropM))} m ${d.dropM > 0 ? 'too low' : 'too high'} beside those before and after.`)); }
  if (gap) always.push(el('p', { class: 'live-member__fix', 'data-gap': '' }, `Height ${fmtNum(gap.dropM)} m lower after ${L.hoursMinutes(gap.minutes)} without a height: ${dropFacts(gap, stampOf)}`));
  const fit = m.alerts?.get(v.id);
  if (fit) always.push(fitAlert(v, fit), RANK.fit);
  else if (v.misfit) always.push(el('p', { class: 'live-member__alert' }, chip('Position does not fit the route', { tone: 'alert' }), el('span', {}, `${misfitWords(v.misfit).replace(/^.*?: /, '')} Alert dismissed.`)), RANK.fit);
  if (v.heightOff) always.push(el('p', { class: 'live-member__fix', 'data-height-off': '' }, L.heightOffWords(v.heightOff)));
  if (v.heightChange) always.push(el('p', { class: 'live-member__fix', 'data-height-jump': '' }, `Height changed by ${v.heightChange.changeM < 0 ? MINUS : '+'}${fmtNum(Math.abs(v.heightChange.changeM))} m in ${fmtNum(Math.max(1, Math.round(v.heightChange.minutes)))} min, ${m.clockAt(v.heightChange.fromTime)} to ${m.clockAt(v.heightChange.toTime)}.`));
  if (v.offRoute) {
    always.push(el('p', { class: 'live-member__alert' },
      chip('Off the route line', { tone: 'alert', title: `More than ${v.offRouteThresholdKm} km from the mapped line, or from the straight line between waypoints where none is mapped; a tool convention.` }), el('span', { 'data-off-question': '' }, ` ${L.offRouteQuestion(v, st.peak, st.peaks) ?? ''}`)), RANK.off);
  } else if (v.otherPlace) always.push(el('p', { class: 'live-member__alert', 'data-off-question': '' }, L.offRouteQuestion(v, st.peak, st.peaks)), RANK.off);
  lines.push(el('p', { class: `live-member__pace live-member__pace--${pace.tone}` }, pace.range ? `Median ${pace.text.replace('behind of', 'behind')}, ${pace.range}` : pace.text));
  lines.push(el('p', { class: 'live-member__where' }, `${v.words}${v.status === 'holding' && v.note && !v.holdingAway && !v.offRoute && !v.misfit ? ` \u00b7 ${v.note}` : ''}${alt}`));
  if (v.offRoute) {
    lines.push(el('p', { class: 'live-member__fix' },
      `The fix is more than ${v.offRouteThresholdKm} km (tool convention) from the route line, so no section, plan comparison or arrival projection is given. Check the coordinates and the selected route.`));
  }
  if (v.sampleWithheld) lines.push(el('p', { class: 'live-member__fix', 'data-withheld': String(v.sampleWithheld.count) }, v.sampleWithheld.text));
  if (v.heldNotPlaced && v.progress.hasFix) lines.push(el('p', { class: 'live-member__fix' }, `${v.heldName} is not placed on the terrain, so the fixes are not compared with it.`));
  if (v.holdingAway) {
    lines.push(el('p', { class: 'live-member__fix' }, `Plan status is still \u201cholding at ${v.heldName}\u201d; the fixes are not at that camp.`));
  }

  const fixBits = [];
  if (v.progress.hasFix) {
    fixBits.push(el('span', {}, `Last fix ${m.clockAt(v.progress.lastFixTime)}, ${L.fmtAge(v.fixAgeMinutes)} before the clock`));
    if (v.stale) always.push(el('p', { class: 'live-member__alert' }, chip(`Stale \u00b7 over ${v.progress.staleAfterMinutes} min`, { tone: 'alert', title: 'The last valid fix is older than the stale threshold, a tool convention.' })));
    if (v.position?.note) {
      // core/tracking no longer dead-reckons from a stale fix: the marker stays where the fix was.
      fixBits.push(el('span', { class: 'live-member__held' }, `Marker stays at the last fix; ${v.position.note.replace(/^.*?: /, '')}.`));
    }
    if (v.position?.estimated) {
      fixBits.push(chip(`Est. position \u00b1${fmtNum(v.position.uncertaintyKm, 2)} km${v.position.capped ? ' \u00b7 capped' : ''}`, {
        title: 'Dead-reckoned from the last two fixes by core/tracking; the member may equally have stopped at the last fix.',
      }));
    }
    if (!v.offRoute && Number.isFinite(v.crossTrackKm) && v.crossTrackKm > L.CROSS_TRACK_NOTE_KM) {
      fixBits.push(el('span', {}, `${fmtNum(v.crossTrackKm, 1)} km from the ${v.onMappedLine ? 'mapped route line' : 'straight line between waypoints'}`));
    }
  } else {
    fixBits.push(el('span', {}, v.laterFixes || v.fixSource ? 'No fix at or before the clock. The imported track is not used until the clock reaches it.' : v.entered ? 'No fix. Import a tracker file to see a place and a height.' : st.scenario.realClock && v.sample ? 'The sample has no positions in real time.' : 'No valid fix at or before the clock'));
  }
  lines.push(el('p', { class: 'live-member__fix' }, fixBits));

  if (v.noProjection && !v.offRoute) {
    lines.push(el('p', { class: 'live-member__eta' }, ['alarm', 'one-reading'].includes(v.noProjection.code) ? `Arrival not given: ${v.noProjection.text}.` : `No arrival projection: ${v.noProjection.text}.`));
  }
  if (v.lastArrival) {
    lines.push(el('p', { class: 'live-member__eta', 'data-last-arrival': '' }, lastArrivalText(v)));
  }
  if (v.reached) {
    lines.push(el('p', { class: 'live-member__eta', 'data-reached': '' }, `${reachedText(v, target)} ${v.reached.anyDay ? 'No planned start is entered, so this may be from an earlier day.' : `Only fixes from the planned start on count; a fix there lies within ${Math.round(L.REACHED_TARGET_KM * 1000)} m on the map and ${L.REACHED_HEIGHT_M} m in height (tool convention).`}`));
  } else if (v.near) {
    lines.push(el('p', { class: 'live-member__eta', 'data-near': '' }, nearLine(v, target)));
  }
  const pr = v.projection;
  if (pr?.ascentProjection) {
    lines.push(el('p', { class: 'live-member__eta' },
      el('span', { class: 'live-member__k' }, `${target} arrival, projected `),
      el('span', { class: 'num' }, m.clockAt(pr.expected)),
      el('span', { class: 'live-member__range' }, ` earliest ${m.clockAt(pr.earliest)} \u00b7 latest ${m.clockAt(pr.latest)}`),
      v.byMapOnly && el('span', {}, `, ${L.MAP_ONLY}`), v.heightOff && el('span', {}, `, ${L.IF_ON_ROUTE}`)));
    const u = pr.uncertainty;
    how.push(el('p', { class: 'live-member__fix', 'data-pace-source': u.paceSource },
      u.paceSource === 'derived-from-progress'
        ? `Pace from progress since ${u.paceDerivation.measuredFromSource === 'plan.startTime' ? 'the plan start' : `the fix at ${m.clockAt(u.paceDerivation.measuredFrom)}`}: ${fmtNum(u.paceRatio, 2)} \u00d7 planned time (${fmtNum(u.paceDerivation.plannedHoursCovered, 1)} planned h covered in ${fmtNum(u.paceDerivation.elapsedHours, 1)} h; stops count as pace).`
        : u.paceSource === 'supplied' ? `Pace supplied: ${fmtNum(u.paceRatio, 2)} \u00d7 planned time.`
          : `Planned pace used (${u.assumptions[0] ?? 'no observed pace'}).`));
  } else if (pr) {
    const d = pr.descent?.plannedHoursRemaining;
    const lead = v.reached ? 'No ascent projection.' : 'Lower on the route than an earlier fix: no ascent projection.';
    lines.push(el('p', { class: 'live-member__eta' }, d
      ? `${lead} Planned descent still to go: ${fmtRange(d.min, d.max, 'h', 1)} (not adjusted for pace).`
      : `${lead} No planned descent hours cover this stretch.`));
  }

  if (v.oxygen?.entered && v.oxygen.usesOxygen) {
    const ox = v.oxygen;
    if (ox.lastReading) lines.push(el('p', { class: 'live-member__fix' }, `Last oxygen reading: ${readingText(ox.lastReading)}, at ${m.clockAt(ox.lastReading.time)}. Entered by you in ${ox.lastReading.unit === 'bar' ? 'bar' : 'litres'}.`));
    if (ox.laterReadings) lines.push(el('p', { class: 'live-member__fix' }, `${ox.laterReadings} reading${ox.laterReadings === 1 ? ' is' : 's are'} later than the clock and not used.`));
    if (!ox.figure) lines.push(el('p', { class: 'live-member__fix' }, `What is left now is not worked out: ${ox.missing}.`));
    else how.push(el('p', { class: 'live-member__fix' }, `Oxygen is counted from ${ox.basis === 'reading' ? 'that reading' : `full bottles turned on at ${m.clockAt(ox.basisTime)}`} at the ${fmtNum(ox.flowLpmClimb, 1)} L/min you entered.`));
    if (ox.unit === 'bar' || ox.lastReading?.unit === 'bar') how.push(el('p', { class: 'live-member__fix' }, [sumText(ox), GAUGE_NOTE, 'The range then takes off 5 to 10 % of all the oxygen entered, as an unverified planning allowance for gas that cannot be used. It is not a measure of the cold. The time left is never longer than the plain sum gives.'].filter(Boolean).join(' ')));
  }
  if (v.oxygen?.usesOxygen && v.oxygen.figure !== false) {
    // Ranges from core/plan: low and high take 10 % and 5 % of the supply off the ideal arithmetic.
    const ox = v.oxygen;
    const lr = ox.litresRemainingRange;
    const hrs = ox.hoursRemainingRange.atClimbFlow;
    const mg = ox.planned?.litresMarginRange;
    const noteBits = [];
    how.push(el('p', { class: 'live-member__fix' }, `Oxygen now: ${litresRange(lr.low, lr.high)}${ox.litresStart ? ` of ${fmtNum(ox.litresStart)} L` : ''} (ideal arithmetic ${fmtNum(lr.ideal)} L).`));
    if (hrs) noteBits.push(`${fmtRange(hrs.low, hrs.high, 'h', 1)} at ${ox.flowLpmClimb} L/min`);
    if (ox.depletedAt) noteBits.push(`arithmetic reaches zero at ${fmtClock(ox.depletedAt, off)}`);
    const note = el('span', { class: 'bar-row__note', title: ox.uncertainty.rangeBasis }, `Oxygen left now${noteBits.length ? `: ${noteBits.join(' \u00b7 ')}` : ''}`,
      mg && el('span', { class: 'live-member__margin' },
        `Left after projected climb${ox.planned.descentIncluded ? ' and planned descent' : ''}: ${litresRange(mg.low, mg.high)}`),
      el('span', { class: 'live-member__margin' }, 'The low end is not a guaranteed floor.'),
      ox.sample && !v.sample && el('span', { class: 'live-member__margin' }, 'Oxygen flow log is still sample data'));
    const fr = ox.fractionRange;
    const row = !fr ? el('div', { class: 'bar-row' }, el('span', { class: 'bar-row__label' }, 'O\u2082 '), el('span', { class: 'bar-row__value' }, litresRange(lr.low, lr.high))) : barRow({
      label: 'O\u2082', fraction: fr.high, valueText: `${fmtNum(fr.low * 100)}\u2013${fmtNum(fr.high * 100)} %`,
    });
    // The bar spans the range, not a level.
    const bar = row.querySelector('.bar-row__fill');
    if (bar && fr) {
      bar.style.marginLeft = `${(fr.low * 100).toFixed(1)}%`;
      bar.style.width = `${Math.max(2, (fr.high - fr.low) * 100).toFixed(1)}%`;
    }
    row.append(note);
    lines.push(row);
  } else if (v.oxygen === null && v.status === 'climbing') {
    lines.push(el('p', { class: 'live-member__fix' }, v.entered ? 'No oxygen entered' : 'No oxygen configured in the plan'));
  }

  if (tr.noFlagNote === L.NO_FLAG_NOTE && !dropped) how.push(el('p', { class: 'live-member__fix' }, L.NO_FLAG_WHY));
  if (how.length) {
    // The row is redrawn with the clock, so whether this is open is kept outside it.
    lines.push(el('button', { type: 'button', class: 'foldbtn', 'aria-expanded': String(Boolean(m.memberHow)), 'data-member-how': v.id,
      onClick: () => { m.memberHow = !m.memberHow; render(); m.teamList.querySelector('[data-member-how]')?.focus({ preventScroll: true }); } },
    icon('info', 16), el('span', {}, 'How this is worked out'), icon('down', 16)));
    if (m.memberHow) lines.push(...how);
  }
  return el('li', { class: ['live-member', selected && 'is-selected', holding && 'live-member--holding'] }, head,
    always.list.length ? el('div', { class: 'live-member__always' }, always.list.sort((a, b) => a.rank - b.rank).map((q) => q.node)) : null,
    selected && el('div', { class: 'live-member__body' }, lines));
}

function renderTeam(st, team) {
  const off = m.tz.utcOffsetMinutes;
  const active = m.teamList.contains(document.activeElement) ? document.activeElement : null, focused = active?.dataset.memberId, onKeep = active?.dataset.keep;
  if (m.asking?.startsWith('fit') && ![...m.alerts.values()].some((a) => alertKey(a) === m.asking)) m.asking = null;
  hush('fit', JSON.stringify([[...m.alerts.values()].map((a) => [alertKey(a), a.fixTime, a.latest?.fixTime]), m.rowDrops.map((a) => [alertKey(a), a.toTime, a.after]), openAlerts(st.scenario.own).filter((a) => a.old).map(alertKey), m.asking]));
  m.allSample = team.every((v) => v.sample);
  m.allEntered = team.length > 0 && team.every((v) => v.entered);
  m.teamTitle.textContent = `Team \u00b7 ${team.length}`;
  m.nobody.hidden = !team.some((v) => v.entered || (v.fixSource && !v.sample));
  fill(m.teamList, ...team.map((v) => memberRow(st, v, off)));
  if (focused) m.teamList.querySelector(`[data-member-id="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  if (onKeep) [...m.teamList.querySelectorAll('[data-keep]')].find((n) => n.dataset.keep === onKeep)?.focus({ preventScroll: true });

  const ages = team.map((v) => v.fixAgeMinutes).filter((a) => Number.isFinite(a) && a >= 0);
  // When only some are sample the heading says it is a mix, and each row says which it is.
  const mix = teamMix(st.scenario);
  if (m.mixKey !== `${m.allSample}|${m.allEntered}`) { m.mixKey = `${m.allSample}|${m.allEntered}`; fill(m.teamSample, m.allSample ? sampleLabel() : m.allEntered ? enteredLabel() : null); }
  m.teamHead.textContent = mix.entered && mix.sample ? `Mix: ${mix.entered} yours, ${mix.sample} sample` : !team.length ? 'nobody entered' : ages.length || mix.entered ? '' : 'no fixes';
  if (m.importTeam !== st.scenario.team) {
    m.importTeam = st.scenario.team;
    const pick = m.importBox.querySelector?.('#live-imp-member');
    if (pick) { const was = pick.value; fill(pick, st.scenario.team.map((t) => el('option', { value: t.id }, `${labelsOf(st.scenario.team).get(t.id)}${t.entered ? '' : ' (sample)'}`))); if (st.scenario.team.some((t) => t.id === was)) pick.value = was; }
  }
  const sampleN = team.filter((v) => v.sample).length;
  const interval = st.scenario.tracking?.intervalMinutes;
  m.sourceText.textContent = [
    mix.entered ? `${mix.entered} entered by you, ${mix.sample} sample. A position comes from an imported tracker file only.` : sampleN === team.length ? `Sample tracker fixes${interval ? ` every ${interval} minutes` : ''}.`
      : `${team.length - sampleN} member(s) on fixes you imported; ${sampleN} still on sample fixes.`,
    `Only fixes at or before the ${st.clockReal ? 'real time' : 'scenario clock'} are used.`,
    `A marker later than its last fix is dead-reckoned and tagged est.; a fix older than ${m.core.tracking.DEFAULTS.staleAfterMinutes} min is marked stale and its marker stays at the last fix (tool convention).`,
  ].join(' ');
}

function renderMarkers(st, team, summitRow) {
  if (!m.view) return;
  const markers = L.markersFor(team);
  // With the Hazards layer on, stretches that were not checked are named on the map.
  const pl = placementNow(st), gaps = st.layers?.hazards && st.terrain && !m.view.embedded && layout() !== 'phone' ? uncheckedMarks(hazardCoverage(pl), pl, st.terrain) : [];
  m.view.setMarkers([...markers, ...gaps]);
  // The shared view takes one kind per marker, so selection is marked here on its buttons.
  const btns = m.mapHost.querySelectorAll('.tv-mk');
  markers.forEach((mk, i) => {
    const b = btns[i];
    if (!b) return;
    b.classList.toggle('is-selected', mk.id === st.selectedMemberId);
    b.setAttribute('aria-pressed', String(mk.id === st.selectedMemberId));
  });
  const now = summitRow?.now;
  m.view.setWind?.(now?.wind && Number.isFinite(now.fromDeg)
    ? { fromDeg: now.fromDeg, kmh: now.wind.median, rangeKmh: [now.wind.min, now.wind.max], label: ['Summit wind for ' + fmtClock(now.stepMs, m.tz.utcOffsetMinutes), shareAt(st.weatherSeries, summitRow.place.altM, now.index)].filter(Boolean).join(', ') + (st.weatherSeries?.sample ? ' (sample)' : '') }
    : null);
}

// ---------- turnaround ----------

const sameDay = (a, b, off) => fmtDate(a, off) === fmtDate(b, off);
/** What was shown before the arrival became unknown, so that somebody late does not turn into nothing. */
function lastArrivalText(v) {
  const p = v.lastArrival.projection, r = p.marginMinutesRange;
  return `At the fix of ${m.clockAt(v.lastArrival.time)} it was ${m.clockAt(p.earliest)}\u2013${m.clockAt(p.latest)}, ${marginText(r.min, r.max)} the turnaround, in minutes.`;
}

function renderTurnaround(st, team, nowMs) {
  const off = m.tz.utcOffsetMinutes;
  // Once anything of the team is the user's own, the sample's turnaround time is not shown or used.
  const mine = touched(st.scenario.own), push = st.scenario.own?.push ?? null;
  const plan = mine ? { sample: false, turnaroundTime: push?.turnaroundAt ?? null, targetWaypointId: push?.target ?? null } : st.scenario.plan;
  const placeName = (id) => L.shortName(st.route.waypoints.find((w) => w.id === id)?.name ?? 'the target');
  const cd = plan.turnaroundTime ? L.turnaroundCountdown(plan, nowMs) : null;
  const target = placeName(plan.targetWaypointId);
  const climbers = team.filter((v) => v.status === 'climbing');
  let unknown = 0;
  // Somebody with an open flag or drop, or not moving for hours, has a row whatever they are said to be doing.
  const tbody = team.filter((v) => v.status === 'climbing' || (v.alert && !isMention(v.alert)) || v.longStill).map((v) => {
    const pr = v.projection;
    const rowClass = v.id === st.selectedMemberId ? 'is-selected' : null;
    const plain = (text) => el('tr', { class: rowClass }, el('th', { scope: 'row' }, v.label), el('td', { colspan: '2', class: 'live-turn__na' }, text));
    // What is wrong comes first, whatever was reached.
    const still = v.longStill ? `${L.longStillWords(v.longStill, m.clockAt, nowMs)}.` : v.stoppedSince ? `${v.stoppedText.replace(/^./, (c) => c.toUpperCase())}.` : null, reached = v.reached ? ` ${reachedText(v, target)}` : '';
    if (v.alert) {
      if (v.status === 'climbing') unknown++;
      const a = v.alert, first = isDrop(a) ? `${dropWords(a)}, ${spanWords(m.clockAt(a.fromTime), m.clockAt(a.toTime))}. ${afterWords(a, m.clockAt)}` : isMention(a) && !isCalledOff(a) ? `A message mentions an emergency: ${flagShort(a, m.clockAt, nowMs)}` : flagShort(a, m.clockAt, nowMs);
      return plain([el('strong', {}, first), `${still && !a.restSince && (v.longStill || a.after !== 'still') ? ` ${still}` : ''}${v.status === 'climbing' ? ' Arrival not given.' : ''}${reached}`]);
    }
    const given = v.longStill?.camp && pr?.ascentProjection; // a night at a camp: the arrival stands, with that said
    if (still && !given && (v.longStill || v.reached)) {
      if (v.status === 'climbing' && !v.reached) unknown++;
      return plain([el('strong', {}, still), `${v.otherPlace ? ` ${L.offRouteQuestion(v, st.peak, st.peaks)}` : ''}${v.reached ? reached : v.status === 'climbing' ? ` Arrival not given.${v.lastArrival ? ` ${lastArrivalText(v)}` : ''}` : ''}`]);
    }
    if (v.reached) return plain(`${reachedText(v, target)} No ascent projection.`);
    if (v.otherPlace) { unknown++; return plain([el('strong', {}, L.offRouteQuestion(v, st.peak, st.peaks)), ` Arrival not known. Last fix ${ageOf(v.progress.lastFixTime)} old.`]); }
    if (!v.progress.hasFix || v.noProjection || !pr) {
      unknown++;
      if (v.noProjection?.code === 'one-reading') return plain(`arrival not given: ${v.noProjection.text}`);
      return plain(`arrival not known: ${!v.progress.hasFix ? (v.sampleWithheld ? 'sample position not shown' : v.laterFixes ? 'no fix at or before the clock' : 'no fix') : v.noProjection?.text ?? 'no projection'}${v.progress.hasFix && v.noProjection?.code !== 'stale' && (v.noProjection?.code !== 'stopped' || v.stale) ? `. Last fix ${ageOf(v.progress.lastFixTime)} old` : ''}${v.lastArrival ? `. ${lastArrivalText(v)}` : ''}`);
    }
    if (!pr.ascentProjection) return plain(`lower on the route than an earlier fix, by the fix of ${m.clockAt(v.progress.lastFixTime)}, ${ageOf(v.progress.lastFixTime)} old; no ascent projection`);
    const r = pr.marginMinutesRange;
    return el('tr', { class: rowClass },
      el('th', { scope: 'row' }, v.label, el('span', { class: 'live-cell__range live-turn__fix' }, `fix ${ageOf(v.progress.lastFixTime)} old`), given && el('span', { class: 'live-cell__range' }, `at ${v.longStill.camp.name}, ${still.replace(/^./, (c) => c.toLowerCase()).replace(/\.$/, '')}`)),
      el('td', {}, `${m.clockAt(pr.earliest)}\u2013${m.clockAt(pr.latest)}`, el('span', { class: 'live-cell__range' }, `median ${m.clockAt(pr.expected)}`), v.byMapOnly && el('span', { class: 'live-cell__range' }, L.MAP_ONLY), v.heightOff && el('span', { class: 'live-cell__range', 'data-if-on-route': '' }, L.IF_ON_ROUTE)),
      el('td', { class: 'live-turn__margin' }, marginText(r.min, r.max),
        el('span', { class: 'live-cell__range' }, `median ${fmtNum(Math.abs(Math.round(pr.marginMinutes)))} ${pr.projectedAfterTurnaround ? 'after' : 'before'}`)));
  });
  // Days, not a five-digit hour count, when the clock is far from the plan date.
  const farDays = cd && Math.abs(cd.minutes) > 48 * 60 ? Math.abs(cd.minutes) / 1440 : null;
  fill(m.turnCount,
    el('h2', { class: 'eyebrow live-turn__eyebrow' }, 'Turnaround', plan.sample ? sampleLabel() : plan.turnaroundTime && enteredLabel()),
    !cd ? el('p', { class: 'live-turn__none' }, 'No turnaround time entered') : el('p', { class: 'live-turn__count' },
      el('span', { class: 'live-turn__big', title: 'hours and minutes' }, farDays ? fmtNum(farDays, farDays < 10 ? 1 : 0) : fmtDuration(Math.abs(cd.minutes))),
      el('span', { class: ['live-turn__unit', farDays && 'is-far'] }, farDays
        ? `days ${cd.passed ? 'past' : 'until'} ${fmtDate(plan.turnaroundTime, off)} ${fmtClock(plan.turnaroundTime, off)} ${m.tz.label}; the ${st.clockReal ? 'real time' : 'scenario clock'} is not on that date`
        : el('span', { class: 'live-turn__until' }, `${cd.passed ? 'past' : 'until'} ${fmtClock(plan.turnaroundTime, off)} ${m.tz.label}`),
        !farDays && !sameDay(plan.turnaroundTime, nowMs, off) && el('span', { class: 'live-turn__day' }, fmtDate(plan.turnaroundTime, off).replace(/ \d{4}$/, '')),
        !farDays && el('span', { class: 'live-turn__utc' }, `${fmtClock(plan.turnaroundTime, 0)} UTC`))));
  m.clockBtn.hidden = !st.clockReal && !mine && !Object.values(st.scenario.fixSources ?? {}).includes('user');
  m.clockBtn.textContent = st.clockReal ? 'Go back to the scenario clock' : 'Use the time now';
  const setBy = mine && push?.turnaroundAt ? [setByText(push, m.clockAt), push.place === 'anywhere' ? 'It applies wherever the team is.' : push.place ? `It applies at ${placeName(push.place)}.` : null].filter(Boolean).join(' ') : null;
  const lacks = mine && team.some((v) => v.entered) ? missingForProjection(push) : null;
  fill(m.turnBox,
    st.ownError && el('p', { class: 'fine', role: 'alert' }, st.ownError),
    st.clockReal && el('p', { class: 'fine' }, el('strong', {}, 'The clock is the real time. '), st.weatherSeries?.sample ? 'The forecast is still the sample, for other dates.' : null),
    setBy && el('p', { class: 'fine' }, setBy),
    lacks && el('p', { class: 'fine' }, `No arrival times are worked out for your people: ${lacks}.`),
    unknown > 0 && el('p', { class: 'fine live-turn__unknown', 'data-unknown': String(unknown) }, el('strong', {}, `Arrival not known for ${unknown} of ${climbers.length} climbing.`), unknown < climbers.length ? ' The times of the others say nothing about them.' : null),
    tbody.length
      ? el('table', { class: 't live-turn__table' },
        el('caption', { class: 'sr' }, `Projected arrival at ${target} against the turnaround`),
        el('thead', {}, el('tr', {},
          el('th', { scope: 'col' }, 'Member'), el('th', { scope: 'col' }, 'Arrival, range'), el('th', { scope: 'col' }, 'Margin in min, range'))),
        el('tbody', {}, tbody))
      : el('p', { class: 'fine' }, 'Nobody in the team is marked as climbing.'));
}

// ---------- forecast now ----------

function cell(mid, lo, hi, fmt = fmtNum) {
  if (!Number.isFinite(mid)) return el('td', {}, NO_VALUE);
  return el('td', {}, `${fmt(lo)} to ${fmt(hi)}`, el('span', { class: 'live-cell__range' }, fmt(mid)));
}

// Sample chip, or where a loaded series came from. Never empty while a series is shown.
function provenanceChip(series) {
  if (!series) return null;
  const p = L.forecastProvenance(series);
  return p.sample ? sampleLabel() : chip(p.label, { title: p.title });
}

// Open-Meteo asks for this link beside every place its data is shown.
function attributionLink(series) {
  const a = L.dataAttribution(series);
  return a ? el('a', { class: 'live__attribution', href: a.href, target: '_blank', rel: 'noopener noreferrer' }, a.text) : null;
}

function renderForecast(st, rows, nowMs) {
  const off = m.tz.utcOffsetMinutes;
  const series = st.weatherSeries;
  const head = heading('Forecast now', provenanceChip(series));
  if (!series) {
    fill(m.fcBox, head, el('p', { class: 'fine' }, 'No forecast series is loaded.'));
    return;
  }
  const first = rows.map((r) => r.now).find((n) => n?.index >= 0) ?? rows[0]?.now;
  const inRange = first && first.index >= 0;
  const age = forecastAge(series, Date.now());
  const body = rows.map(({ place, now, error }) => el('tr', {},
    el('th', { scope: 'row' }, place.name, el('span', { class: 'live-cell__range' }, place.altM === null ? NO_VALUE : `${fmtNum(place.altM)} m`)),
    ...(now && now.wind
      ? [el('td', {}, fmtRange(now.wind.min, now.wind.max), el('span', { class: 'live-cell__range' }, fmtNum(now.wind.median))),
        now.temp ? cell(now.temp.median, now.temp.min, now.temp.max, degC) : el('td', {}, NO_VALUE),
        now.chill ? cell(now.chill.median, now.chill.min, now.chill.max, degC) : el('td', {}, NO_VALUE)]
      : [el('td', { colspan: '3', class: 'live-turn__na' }, place.altM === null ? NO_HEIGHT : error ? 'not computable' : 'No data')])));
  const models = first?.models ?? 0;
  fill(m.fcBox,
    head,
    el('table', { class: 't live-fc' },
      el('caption', { class: 'live__caption live__caption--long' }, inRange
        ? `Forecast step ${fmtClock(first.stepMs, off)} ${m.tz.label} (${fmtClock(first.stepMs, 0)} UTC), nearest the clock. ${modelText(series, models, namesAt(series, rows.find((r) => r.now === first).place.altM, first.index))}. ${issueText(series)}`
        : first?.insideSeries ? `No data for ${m.when(nowMs)} ${m.tz.label}: the forecast has a gap there. ${issueText(series)}`
        : `The ${st.clockReal ? 'time now' : 'scenario clock'} (${m.when(nowMs)}) is outside the forecast series, ${m.when(series.timesMs[0])} to ${m.when(series.timesMs[series.timesMs.length - 1])} ${m.tz.label}`),
      el('thead', {}, el('tr', {},
        el('th', { scope: 'col' }, 'Place, height'), el('th', { scope: 'col' }, 'Wind km/h'), el('th', { scope: 'col' }, 'Temp \u00b0C'), el('th', { scope: 'col' }, 'Chill \u00b0C'))),
      el('tbody', {}, body)),
    el('p', { class: 'fine' }, 'Range across models first, median under it.'),
    inRange && fewerAt(series, rows.map((r) => r.place), first.index, `${fmtClock(first.stepMs, off)} ${m.tz.label}`).map((t) => el('p', { class: 'live__old', role: 'note' }, el('strong', {}, t))),
    age?.warning && el('p', { class: 'live__old', role: 'note' }, el('strong', {}, age.warning), age.why && ` ${age.why}`),
    attributionLink(series) && el('p', { class: 'fine' }, attributionLink(series)));
}

const isSample = (series) => L.forecastProvenance(series).sample;
// Which models a figure rests on, and when they were issued: said, or said to be missing.
function modelText(series, n, names) {
  const count = `${n} model${n === 1 ? '' : 's'}`;
  if (isSample(series)) return `${count}, synthetic`;
  return names.length ? `${count}: ${names.join(', ')}` : count;
}
function issueText(series) {
  if (isSample(series)) return 'Sample series: it has no issue time.';
  return `The service gives no issue time; ${forecastAge(series, Date.now())?.text ?? 'a replay, not a forecast'}.`;
}

// ---------- professional forecast ----------

function buildProfessional() {
  const { store } = m;
  const routeId = store.get().route.id;
  const saved = store.get().professionalForecast?.[routeId];
  const status = el('p', { class: 'fine', role: 'status' }, saved?.text ? 'Kept in this session.' : 'Nothing pasted yet.');
  const ta = el('textarea', { id: 'live-pro', rows: '4', placeholder: 'Paste the forecast text you received' });
  ta.value = saved?.text ?? '';
  ta.addEventListener('input', () => {
    const all = store.get().professionalForecast ?? {};
    store.set({ professionalForecast: { ...all, [routeId]: { text: ta.value, clockAtEdit: store.get().now, source: 'user' } } });
    status.textContent = ta.value.trim()
      ? `Kept in this session (${ta.value.length} characters). Reloading the page clears it.` : 'Nothing pasted yet.';
  });
  return el('section', { class: 'live__pane scroll', 'aria-label': 'Professional forecast' },
    el('div', { class: 'glass-well-thick live__well' },
      heading('Professional forecast'),
      el('div', { class: 'field' },
        el('label', { for: 'live-pro' }, 'Text from your paid forecaster, shown exactly as pasted'), ta),
      status,
      el('p', { class: 'fine' }, 'This tool does not read, check or interpret the pasted text.')));
}

// ---------- decision log ----------

function buildLog(logList) {
  const { store, core } = m;
  const status = el('p', { class: 'fine live-log__status', role: 'status' });
  const author = el('input', { id: 'live-log-author', type: 'text', maxlength: 80, autocomplete: 'off', value: 'Expedition leader' });
  const text = el('input', { id: 'live-log-text', type: 'text', autocomplete: 'off', maxlength: 1000 });
  const form = el('form', { class: 'live-log__form', novalidate: true },
    el('div', { class: 'field' }, el('label', { for: 'live-log-text' }, 'New entry'), text),
    el('div', { class: 'field' }, el('label', { for: 'live-log-author' }, 'Author'), author),
    el('button', { type: 'submit', class: 'glass-button-primary' }, 'Add log entry'),
    el('button', {
      type: 'button', class: 'glass-button', onClick: () => {
        const st = store.get();
        const json = L.exportDecisionLog(st.scenario.log, {
          utcOffsetMinutes: m.tz.utcOffsetMinutes, scenarioIsSample: st.scenario.sample === true, exportedAt: new Date().toISOString(),
        });
        const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        const a = el('a', { href: url, download: `decision-log-${st.route.id}.json`, hidden: true });
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        status.textContent = `Exported ${st.scenario.log.length} entries as JSON (times in UTC with ${m.tz.label} beside them; the clock of each entry and the sample entries are marked in the file).`;
      },
    }, 'Export log (JSON)'));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const st = store.get();
    try {
      const log = L.appendUserLogEntry(st.scenario.log, {
        time: st.clockReal ? new Date().toISOString() : st.now, author: author.value.trim(), text: text.value.trim(),
        wallClockTime: new Date().toISOString(), clockIsSample: st.scenario.sample === true, clockReal: st.clockReal === true,
      });
      const own = st.scenario.own ?? emptyOwn();
      if (own.log.length >= 2000) { status.textContent = 'Not added: the log is full. Export it and clear it first.'; return; }
      const { seq, ...entry } = log.at(-1);
      const err = setOwn({ ...own, log: [...own.log, entry] }, { mergeLog: true });
      text.value = '';
      status.textContent = `Entry ${log.length} added at ${fmtClock(entry.time, m.tz.utcOffsetMinutes)} ${m.tz.label} (${st.clockReal ? 'real time' : 'scenario clock'}).${err ? ` ${err}` : ''}`;
    } catch (err) {
      status.textContent = /author/.test(err.message) ? 'Not added: enter an author.' : 'Not added: enter the entry text.';
      (/author/.test(err.message) ? author : text).focus();
    }
  });
  // Clearing asks first, and names what goes.
  const ask = el('div', { class: 'live-log__ask', hidden: true, role: 'group', 'aria-label': 'Clear the log' });
  const clearBtn = el('button', { type: 'button', class: 'glass-button', hidden: true, onClick: () => {
    const n = store.get().scenario.own?.log.length ?? 0;
    const shut = (words) => { ask.hidden = true; status.textContent = words; (clearBtn.hidden ? text : clearBtn).focus({ preventScroll: true }); };
    fill(ask, el('p', {}, `Clear ${n === 1 ? 'the 1 entry' : `the ${n} entries`} kept on this route, by you and by the tool? This cannot be undone. Export the log first if you want to keep it.`),
      el('div', { class: 'live__teamacts' },
        el('button', { type: 'button', class: 'glass-button', onClick: () => shut('The log is as it was.') }, 'Keep the log'),
        el('button', { type: 'button', class: 'glass-button', 'data-log-clear': '', onClick: () => { const err = setOwn({ ...(store.get().scenario.own ?? emptyOwn()), log: [] }, { dropLog: true }); shut(`Your entries are cleared.${err ? ` ${err}` : ''}`); } }, `Clear ${n} ${n === 1 ? 'entry' : 'entries'}`)));
    ask.hidden = false;
    ask.querySelector('button').focus();
  } }, 'Clear the log');
  form.append(clearBtn);
  m.logClear = clearBtn;
  m.logStamp = el('p', { class: 'fine' });
  m.logSample = el('span', {}, sampleLabel());
  const how = fold('How entries are kept', el('p', {}, 'Your entries are kept in this browser, at this address, for this route. They are not sent anywhere. The scenario clock is not the real time; each entry says which of the two it was stamped with, and the real time you typed it is kept beside it in the export. Entries are never edited one by one.'));
  return el('section', { class: 'live__pane scroll', 'aria-label': 'Decision log' },
    el('div', { class: 'glass-well-thick live__well' },
      heading('Decision log', m.logSample), logList),
    el('div', { class: 'glass-well-thick live__well' }, form, ask, status, m.logStamp, how.button, how.region));
}

function renderLog(st) {
  const off = m.tz.utcOffsetMinutes;
  m.lastLog = st.scenario.log;
  m.tabs.setLabel('log', `Log \u00b7 ${st.scenario.log.length}`);
  const real = (e) => e.clockKind === 'real';
  // Two clocks are two lists: a time of one says nothing about a time of the other.
  const entries = [...st.scenario.log].sort((a, b) => Number(real(a)) - Number(real(b)) || Date.parse(a.time) - Date.parse(b.time) || a.seq - b.seq);
  const kept = (e) => e.enteredBy === 'user' || e.enteredBy === 'tool';
  m.logSample.hidden = entries.every(kept);
  m.logClear.hidden = !entries.some(kept);
  fill(m.logList, ...(entries.length ? entries.map((e) => el('li', { 'data-clock': real(e) ? 'real' : 'scenario' },
    el('time', { class: 'num', datetime: e.time, title: m.when(e.time) }, fmtClock(e.time, off)),
    el('span', { class: 'live-log__text' }, e.text, el('span', { class: 'live-log__author' }, e.author,
      kept(e) ? ` \u00b7 ${e.enteredBy === 'tool' ? 'Entered by the tool' : 'entered by you'} \u00b7 ${real(e) ? `real time, ${fmtDate(e.time, off)}` : 'scenario clock'}` : ' \u00b7 sample'))))
    : [el('li', { class: 'fine' }, 'No entries yet.')]));
  m.logList.scrollTop = m.logList.scrollHeight;
}

// ---------- wind band and clock ----------

function renderBand(st, summit, nowMs) {
  const off = m.tz.utcOffsetMinutes;
  const series = st.weatherSeries;
  const chipNode = provenanceChip(series);
  clear(m.bandChips);
  if (chipNode) m.bandChips.append(chipNode);
  const credit = attributionLink(series);
  if (credit) m.bandChips.append(credit);
  m.bandHead.textContent = series ? ['Summit wind', L.seriesSpanText(series.timesMs), summit?.band && seriesGapText(series.timesMs, summit.band.wind.count)].filter(Boolean).join(' \u00b7 ') : 'Summit wind \u00b7 no forecast loaded';
  const outside = Boolean(series?.timesMs?.length) && L.stepIndexAt(series.timesMs, nowMs) < 0;
  m.toSeriesBtn.hidden = !outside;
  m.resetBtn.hidden = st.clockReal || nowMs === Date.parse(st.scenario.now);
  const limit = limitOf(st), age = forecastAge(series, Date.now());
  if (document.activeElement !== m.thresholdInput) m.thresholdInput.value = limit.kmh ?? '';
  m.limitWord.textContent = `${limit.kmh === null ? 'Wind limit' : limit.Whose},`;

  const range = currentClockRange(st);
  m.slider.min = String(range.minMs);
  m.slider.max = String(range.maxMs);
  m.slider.step = String(range.stepMs);
  if (Number(m.slider.value) !== nowMs) m.slider.value = String(nowMs);
  const nowText = `${m.when(nowMs)} ${m.tz.label}${st.clockReal ? ' \u00b7 time now' : ''}`;
  m.slider.setAttribute('aria-label', st.clockReal ? 'Clock, at the real time. Moving it goes back to the scenario clock' : 'Scenario clock');
  m.slider.setAttribute('aria-valuetext', nowText);
  fill(m.clockOut, el('span', {}, nowText), el('span', { class: 'live-clock__utc' }, `${fmtClock(nowMs, 0)} UTC`));
  // Drawn over the chart while both cover the same hours; under it when they do not.
  m.plot.classList.toggle('is-aligned', range.alignedWithSeries && Boolean(summit?.band));

  if (!summit?.band) {
    fill(m.chartBox, el('p', { class: 'fine' }, series ? 'Summit wind could not be computed from this series.' : 'No forecast series is loaded.'));
    m.bandNote.textContent = '';
    m.bandShort.textContent = '';
    m.bandNow.textContent = '';
    m.bandAt.textContent = '';
    return;
  }
  const b = summit.band;
  const thr = limit.kmh;
  let win = { periods: [], result: null, leadMeasuredFrom: null };
  try { win = L.windowPeriods(series, summit.place.altM, thr, { sample: limit.sample }); } catch (err) { console.warn('Live view: candidate windows not computed.', err); }
  const { open: periods, over } = splitWindows(win.periods, nowMs), silent = silentText(win.result, (ms) => `${m.when(ms)} ${m.tz.label}`);
  const narrow = narrowText(series, summit.place.altM, win.result, (ms) => `${m.when(ms)} ${m.tz.label}`);
  const fewer = summit.now?.wind ? fewerAt(series, [summit.place], summit.now.index, `${fmtClock(summit.now.stepMs, off)} ${m.tz.label}`) : [];
  const few = win.result?.windows.some((w) => w.minModels < 2) ? fewModelsText(1) : '';
  fill(m.chartBox, bandChart({
    timesMs: b.timesMs, median: b.wind.median, min: b.wind.min, max: b.wind.max,
    threshold: Number.isFinite(thr) ? { value: thr, label: `${limit.whose.replace(/^the /, '')} ${fmtNum(thr)} km/h` } : null,
    nowMs, periods, dayTicks: { utcOffsetMinutes: off }, unit: 'km/h', height: 46, tickGap: 18, width: Math.max(280, Math.round(m.chartBox.clientWidth) || 1140),
    ariaLabel: `Summit wind over ${Math.round((b.timesMs[b.timesMs.length - 1] - b.timesMs[0]) / HOUR_MS)} hours: median line with the lowest-to-highest model band${Number.isFinite(thr) ? `, and ${limit.whose} of ${fmtNum(thr)} km/h as a dashed line` : ''}.`,
  }));

  const now = summit.now;
  const parts = [];
  if (now?.wind) parts.push(`For ${m.when(now.stepMs)} ${m.tz.label}, the forecast step at the clock: summit wind median ${fmtNum(now.wind.median)} km/h, range ${fmtRange(now.wind.min, now.wind.max)} across ${now.models} model${now.models === 1 ? '' : 's'}.`, ...fewer);
  else if (now?.insideSeries) parts.push(`No data for ${m.when(nowMs)} ${m.tz.label}: the forecast has a gap there.`);
  else parts.push(`The ${st.clockReal ? 'time now' : 'scenario clock'} is outside the forecast series (${m.when(b.timesMs[0])} to ${m.when(b.timesMs[b.timesMs.length - 1])} ${m.tz.label}).`);
  if (win.result) {
    const n = periods.length;
    parts.push(n === 0
      ? `No candidate window ahead: no period where every model is at or below ${limit.whose} of ${fmtNum(thr)} km/h.`
      : `${n} candidate window${n === 1 ? '' : 's'} (every model at or below ${limit.whose} of ${fmtNum(thr)} km/h): ${periods.slice(0, 3).map((p) => `${p.singleStep ? `${m.when(p.startMs)} (one forecast step)` : `${m.when(p.startMs)} to ${m.when(p.endMs)}`}, model agreement ${p.agreement ?? 'not rated'}`).join('; ')}${n > 3 ? '; more on the Weather tab' : ''}.`);
    parts.push(`Model agreement is not confidence that a window will occur${win.leadMeasuredFrom ? `; lead time is counted from ${win.leadMeasuredFrom}, as on the Weather tab` : ''}.`);
    parts.push(...silent, ...[few, overText(over.length), limit.sample && SAMPLE_LIMIT].filter(Boolean));
  } else parts.push(NO_LIMIT);
  parts.push(...narrow);
  if (age) parts.push([`This forecast was ${age.text}.`, age.warning, age.why].filter(Boolean).join(' '));
  m.bandNote.textContent = `The band shows the spread between models, lowest to highest; the line is their median. ${parts.join(' ')}`;
  m.bandNow.textContent = now?.wind
    ? `${fmtRange(now.wind.min, now.wind.max, 'km/h')}, median ${fmtNum(now.wind.median)}, for ${fmtClock(now.stepMs, off)}${fewer.length ? ` \u00b7 ${shareAt(series, summit.place.altM, now.index)}` : ''}` : `No data for ${fmtClock(nowMs, off)}`;
  m.bandAt.textContent = `Free-air wind at ${fmtNum(summit.place.altM)} m. ${modelText(series, now?.models || b.modelCount, namesAt(series, summit.place.altM, now?.wind ? now.index : -1))}.${age ? ` ${age.text[0].toUpperCase()}${age.text.slice(1)}.` : ''} `;
  // The short line under the chart. The whole of it opens with the information button.
  const first = periods[0];
  m.bandShort.textContent = [
    !now?.wind ? parts[0] : null,
    age?.warning, ...fewer,
    !win.result ? NO_LIMIT.split('. ')[0] + '.' // the rest is in the note behind the information button
      : !first ? `No candidate window ahead: no period where every model is at or below ${limit.whose} of ${fmtNum(thr)} km/h.`
        : `${periods.length} candidate window${periods.length === 1 ? '' : 's'} under ${limit.whose}, ${m.when(first.startMs)} to ${m.when(first.endMs)}. Model agreement ${first.agreement ?? 'not rated'}, not confidence.`,
    few, ...silent, ...narrow,
  ].filter(Boolean).join(' ');
}

// ---------- tracker import ----------

function buildImport() {
  const { store } = m;
  const scenario = store.get().scenario;
  const member = el('select', { id: 'live-imp-member' }, scenario.team.map((t) => el('option', { value: t.id }, `${labelsOf(scenario.team).get(t.id)}${t.entered ? '' : ' (sample)'}`)));
  const text = el('textarea', { id: 'live-imp-text', rows: '3', spellcheck: 'false', placeholder: '<kml>\u2026 or {"type":"FeatureCollection"\u2026' });
  const file = el('input', { id: 'live-imp-file', type: 'file', accept: '.kml,.xml,.geojson,.json,application/vnd.google-earth.kml+xml,application/geo+json,application/json' });
  const url = el('input', { id: 'live-imp-url', type: 'url', inputmode: 'url', placeholder: 'https://\u2026', autocomplete: 'off' });
  const status = el('div', { class: 'live-import__status', role: 'status' });
  const say = (...nodes) => { fill(status, ...nodes.filter(Boolean)); };
  const flagNodes = (r, who, dropped = false) => (!r ? [] : [
    ...r.flags.slice(-5).map((f) => el('p', { class: 'live-import__err', 'data-import-flag': '' }, el('strong', {}, flagWords(f, stampOf, Date.parse(store.get().now))), ` ${flagSays(f)}`)),
    r.flags.length > 0 && el('p', {}, `${r.flags.length > 5 ? `${r.flags.length} signals are in the file; the last five are given here. ` : ''}It is at the top of Live for ${who} until it is dismissed. ${newestSays(r, (t) => `${m.when(t)} ${m.tz.label}`)}`),
    !r.flags.length && !(r.clear && dropped) && el('p', { 'data-import-flag-state': r.clear ? 'clear' : 'unsaid' }, r.clear ? L.NO_FLAG_NOTE : L.NOT_SAID_NOTE),
    r.unread > 0 && el('p', {}, unreadWords(r.unread, r.entries)),
  ]);
  const fail = (err) => say(el('p', { class: 'live-import__err' }, el('strong', {}, 'Not imported. '), err?.message ?? String(err)), ...(err?.report?.flags.length ? flagOnly(err.report) : []));
  // Nothing could be imported, but the text holds an emergency flag: that is taken all the same.
  function flagOnly(report) {
    const st = store.get(), who = labelsOf(st.scenario.team).get(member.value) ?? 'this person';
    store.set({ scenario: { ...st.scenario, trackerFiles: { ...(st.scenario.trackerFiles ?? {}), [member.value]: { ...report, imported: new Date().toISOString() } } } });
    return flagNodes(report, who);
  }

  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    m.pendingImport = null;
    if (!f) return;
    if (f.size > MAX_IMPORT_BYTES) { fail(new Error(`${f.name} is larger than 5 MB.`)); file.value = ''; return; }
    const owner = m;
    try {
      const body = await f.text();
      if (m !== owner) return;
      m.pendingImport = { name: f.name, body };
      say(el('p', {}, `${f.name} read (${fmtNum(f.size / 1024, 1)} kB). Choose the member and press Import.`));
    } catch (err) { if (m === owner) fail(err); }
  });

  const apply = (parsed, sourceName) => {
    const st = store.get(), to = member.value;
    const who = { name: labelsOf(st.scenario.team).get(to) ?? to };
    parsed.report = { ...parsed.report, imported: new Date().toISOString() }; // a dismissal holds for the file it was made on
    // Heights that came without a unit and fit the ground only as feet are not used until the user has said which they are.
    const pl = placementNow(st), origin = L.originOf(st.peak);
    const feet = tracking.looksLikeFeet(parsed.fixes, (lat, lon) => { const q = tracking.toLocalKm(lat, lon, origin); return pl.groundAt?.(q.x, q.y) ?? null; });
    const next = L.withImportedFixes(st.scenario, to, feet ? tracking.readHeightsAs(parsed.fixes, null) : parsed.fixes, parsed.report);
    const answer = el('p', { role: 'status' });
    const readAs = (unit) => { const now = store.get(); store.set({ scenario: L.withImportedFixes(now.scenario, to, tracking.readHeightsAs(parsed.fixes, unit), parsed.report) }); answer.textContent = unit === 'feet' ? 'Read as feet and turned into metres, as you said.' : 'Read as metres, as you said.'; };
    // The top-bar chip is one flag for the whole screen: it clears only when nothing shown is sample.
    const still = L.sampleParts(next, st.weatherSeries);
    store.set({ scenario: next, sampleData: still.any, selectedMemberId: to });
    const nowMs = Date.parse(store.get().now);
    const outside = nowMs < parsed.firstMs || nowMs > parsed.lastMs + 30 * MIN_MS;
    const stillBits = [still.plan && 'plan and oxygen', still.forecast && 'forecast', still.trackerMembers.length && `${still.trackerMembers.length} other tracker(s)`].filter(Boolean);
    say(
      ...flagNodes(parsed.report, who.name, L.dropsOf(next.fixes[to], Date.parse(store.get().now)).some((d) => d.kind === 'drop')), // nothing that comforts beside a drop
      el('p', {}, el('strong', {}, `${parsed.timedCount} fixes imported for ${who.name}`),
        ` from ${sourceName} (${parsed.format}), ${m.when(parsed.firstMs)} to ${m.when(parsed.lastMs)} ${m.tz.label}.`,
        parsed.untimedCount ? ` ${parsed.untimedCount} without a usable time are ignored.` : ''),
      feet ? el('div', { class: 'live-import__feet', role: 'group', 'aria-label': 'Unit of the heights' },
        el('p', {}, el('strong', {}, 'The heights look like feet. '), 'They have no unit, are all far above the ground as metres, and fit it as feet. No height is used until you say which they are.'),
        el('div', { class: 'live__teamacts' }, el('button', { type: 'button', class: 'glass-button', 'data-feet': 'feet', onClick: () => readAs('feet') }, 'They are feet'), el('button', { type: 'button', class: 'glass-button', 'data-feet': 'metres', onClick: () => readAs('metres') }, 'They are metres')), answer) : null,
      stillBits.length ? el('p', {}, `Still sample data: ${stillBits.join(', ')}. The Sample data chip stays until none is shown.`) : null,
      outside ? el('p', {}, 'The clock is outside the imported track. ',
        el('button', { type: 'button', class: 'glass-button', onClick: () => { jumpClock(parsed.lastMs); } }, 'Set clock to last imported fix')) : null,
      parsed.warnings.length ? el('details', { class: 'limits' },
        el('summary', {}, `${parsed.warnings.length} parser warning${parsed.warnings.length === 1 ? '' : 's'}`),
        el('ul', {}, parsed.warnings.slice(0, 20).map((w) => el('li', {}, w)),
          parsed.warnings.length > 20 ? el('li', {}, `and ${parsed.warnings.length - 20} more`) : null)) : null,
      parsed.emergencyNote ? el('p', { 'data-emergency-note': '' }, el('strong', {}, 'Emergency flag: '), parsed.emergencyNote) : null,
      parsed.note ? el('p', {}, parsed.note) : null);
    text.value = '';
    file.value = '';
    m.pendingImport = null;
  };

  const form = el('form', { class: 'live-import__form', novalidate: true },
    el('div', { class: 'field' }, el('label', { for: 'live-imp-member' }, 'Replace fixes for'), member),
    el('div', { class: 'field' }, el('label', { for: 'live-imp-text' }, 'Paste inReach KML or GeoJSON'), text),
    el('div', { class: 'field' }, el('label', { for: 'live-imp-file' }, 'or choose a .kml / .geojson file'), file),
    el('button', { type: 'submit', class: 'glass-button' }, 'Import fixes'),
    el('div', { class: 'field' }, el('label', { for: 'live-imp-url' }, 'or fetch a feed address (needs network access and a host that allows web requests)'), url),
    el('button', {
      type: 'button', class: 'glass-button', onClick: async (e) => {
        const btn = e.currentTarget;
        const owner = m;
        btn.disabled = true;
        say(el('p', {}, 'Fetching feed\u2026'));
        try {
          const parsed = await L.fetchTrackerFeed(url.value, { fetch: window.fetch.bind(window) });
          if (m === owner) apply(parsed, 'the feed');
        } catch (err) { if (m === owner) fail(err); }
        btn.disabled = false;
      },
    }, 'Fetch feed'));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    try {
      const pasted = text.value.trim();
      const body = pasted || m.pendingImport?.body || '';
      apply(L.parseTrackerText(body), pasted ? 'pasted text' : (m.pendingImport?.name ?? 'pasted text'));
    } catch (err) { fail(err); }
  });

  return el('details', { class: 'limits live-import' },
    el('summary', {}, 'Import tracker data'),
    el('p', { class: 'fine', 'data-import-limits': '' }, `${SMALL_FALLS} Words of an emergency are looked for in English only. This tool has not yet read a file from a real current tracker.`),
    form, status);
}

// ---------- lifecycle ----------

function unmount() {
  if (!m) return;
  const inst = m;
  m = null;
  inst.alive = false;
  if (inst.raf) cancelAnimationFrame(inst.raf);
  for (const off of inst.unsub) { try { off(); } catch { /* already gone */ } }
  try { inst.view?.dispose(); } catch (err) { console.warn('Live view: terrain view did not close cleanly.', err); }
  inst.root.remove();
}

export default { id: 'live', title: 'Live', mount, unmount };
