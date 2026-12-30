// Live operations view: team rail, shared terrain view with member markers, turnaround,
// forecast-now table, professional forecast slot, decision log, summit wind band and the
// scenario-clock scrubber. It shows facts, ranges and the user's own threshold; it never
// states a verdict.

import {
  el, clear, fill, chip, sampleChip, barRow, bandChart, limitsDetails, waypointStatusList,
  fmtNum, fmtRange, fmtClock, fmtDate, fmtDayNear, fmtDuration, NO_VALUE, MINUS,
} from '../ui.js';
import * as L from './live-logic.js';
import { routeHazardCells, ROUTE_HAZARD_LAYER as HAZARD_LAYER } from './hazards-logic.js';

const MIN_MS = 60000;
const HOUR_MS = 3600000;
const CSS_ID = 'live-view-css';
const LAYER_BUTTONS = [['route', 'Route'], ['tracks', 'Tracks'], ['hazards', 'Hazards'], ['wind', 'Wind'], ['camps', 'Camps']];
const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

let m = null; // everything belonging to the mounted instance

function ensureCss() {
  if (document.getElementById(CSS_ID)) return;
  document.head.append(el('link', { id: CSS_ID, rel: 'stylesheet', href: new URL('./live.css', import.meta.url).href }));
}

const heading = (text, ...extra) => el('h2', { class: 'label live__h' }, text, ...extra);
const signedMin = (v) => (Number.isFinite(v) ? `${v < 0 ? MINUS : '+'}${fmtNum(Math.abs(Math.round(v)))}` : NO_VALUE);
const litresRange = (lo, hi) => (lo < 0 || hi < 0 ? `${fmtNum(lo)} to ${fmtNum(hi)} L` : fmtRange(lo, hi, 'L'));
const degC = (v) => (Number.isFinite(v) ? `${fmtNum(v)}\u00b0` : NO_VALUE);

function mount(container, ctx) {
  ensureCss();
  const { store, core } = ctx;
  const st0 = store.get();
  const root = el('section', { class: 'live', 'aria-label': 'Live operations' });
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
  const day = (t) => fmtDayNear(t, m.store.get().scenario.now, off);
  const when = (t) => `${day(t)} ${fmtClock(t, off)}`;
  m.when = when;
  // Clock time, with the day when it is not the scenario clock's day.
  m.clockAt = (t) => (day(t) === day(m.store.get().now) ? fmtClock(t, off) : when(t));

  // ----- left rail -----
  const teamHead = el('span', { class: 'live__h-note' });
  const teamList = el('ul', { class: 'live-team' });
  // Docked panels are separate pages that share only the protocol's keys, so fixes imported in
  // one would not reach the others: the import is offered where one page holds the whole screen.
  const importBox = ctx.embed?.mode === 'panel'
    ? el('p', { class: 'live__small' }, 'Tracker import is not offered in docked panels: each panel is its own page and imported fixes would not reach the others. Use the overlay layout or the standalone page.')
    : buildImport();
  const sourceText = el('p', { class: 'live__small' });
  const rail = el('aside', { class: 'live__rail', 'aria-label': 'Team' },
    el('div', { class: 'live__block live__block--head' }, heading(`Team \u00b7 ${scenario.team.length} tracked`), teamHead),
    teamList,
    el('div', { class: 'live__block' },
      heading('Tracking source'), sourceText, importBox,
      limitsDetails('Sample data notes', scenario.flags ?? []),
      limitsDetails('Tracking limits', [
        ...core.tracking.FLAGS,
        ...core.routes.placementNotes(placement0),
        'A team position is never taken from a waypoint that is not placed on the terrain. Where no line is mapped, progress is measured along a straight line between two placed waypoints, which is not the route. A fix on a stretch next to a waypoint that is not placed is shown where the tracker reported it, with no progress along the route.',
      ])),
    el('div', { class: 'live__block live__block--waypoints' },
      waypointStatusList(placement0, {
        statusLine: core.routes.waypointStatusLine,
        notes: core.routes.placementNotes(placement0).slice(1),
      })));

  // ----- centre -----
  const mapHost = el('div', { class: 'live__mapview' });
  const layerBar = el('div', { class: 'live__layers', role: 'group', 'aria-label': 'Map layers' },
    LAYER_BUTTONS.map(([key, text]) => el('button', {
      type: 'button', class: 'btn', 'data-layer': key, 'aria-pressed': 'false',
      onClick: () => {
        const layers = store.get().layers;
        store.set({ layers: { ...layers, [key]: !layers[key] } });
      },
    }, text)));
  const hazardNote = el('p', { class: 'live__hazard-note', role: 'status', hidden: true });
  const inPanel = ctx.embed?.mode === 'panel';
  const map = el('div', { class: 'live__map' }, mapHost, inPanel ? null : layerBar);

  // ----- right panel -----
  const turnBox = el('div', { class: 'live__dyn' });
  const fcBox = el('div', { class: 'live__dyn' });
  const logList = el('ol', { class: 'live-log', 'aria-label': 'Decision log entries' });
  const side = el('aside', { class: 'live__side', 'aria-label': 'Turnaround, forecast and decision log' },
    el('section', { class: 'live__block' }, turnBox,
      limitsDetails('Projection and oxygen limits', core.plan.FLAGS)),
    el('section', { class: 'live__block' }, fcBox,
      limitsDetails('Forecast limits', [...core.weather.FLAGS, core.physiology.FLAGS.WIND_CHILL_VALIDITY])),
    buildProfessional(),
    buildLog(logList));

  // ----- bottom band -----
  const chartBox = el('div', { class: 'live__chart' });
  const bandNote = el('p', { class: 'live__small', role: 'status' });
  const bandHead = heading('Summit wind');
  // Shown only while the clock is outside the forecast series.
  const toSeriesBtn = el('button', {
    type: 'button', class: 'btn', hidden: true,
    onClick: () => { const t = m.store.get().weatherSeries?.timesMs?.[0]; if (Number.isFinite(t)) jumpClock(t); },
  }, 'Set clock to first forecast step');
  const bandChips = el('span', { class: 'live__chips' });
  const thresholdInput = el('input', { id: 'live-threshold', type: 'number', min: '0', max: '300', step: '1', inputmode: 'numeric' });
  thresholdInput.addEventListener('change', () => {
    const v = Number(thresholdInput.value);
    if (thresholdInput.value !== '' && Number.isFinite(v) && v >= 0) store.set({ thresholdKmh: v });
    else thresholdInput.value = store.get().thresholdKmh ?? '';
  });
  const slider = el('input', { id: 'live-clock', type: 'range', class: 'live-clock__range' });
  slider.addEventListener('input', () => setClock(Number(slider.value)));
  const clockOut = el('output', { class: 'live-clock__out', for: 'live-clock' });
  const stepBtn = (text, name, minutes) => el('button', {
    type: 'button', class: 'btn', 'aria-label': name, onClick: () => setClock(Date.parse(store.get().now) + minutes * MIN_MS),
  }, text);
  const band = el('section', { class: 'live__band', 'aria-label': 'Summit wind and scenario clock' },
    inPanel ? layerBar : null, // a docked band has no map above it to carry the layer buttons
    hazardNote, // directly under the map, so it never covers a label on it
    el('div', { class: 'live__band-head' },
      bandHead, bandChips,
      el('div', { class: 'live__threshold' },
        el('label', { for: 'live-threshold' }, 'Your wind limit, km/h'), thresholdInput)),
    chartBox,
    el('div', { class: 'live-clock' },
      slider,
      el('div', { class: 'live-clock__row' },
        el('label', { for: 'live-clock', class: 'label' }, 'Scenario clock'),
        stepBtn(`${MINUS}1 h`, 'Clock back one hour', -60), stepBtn(`${MINUS}10 min`, 'Clock back ten minutes', -10),
        clockOut,
        stepBtn('+10 min', 'Clock forward ten minutes', 10), stepBtn('+1 h', 'Clock forward one hour', 60),
        el('button', { type: 'button', class: 'btn', onClick: () => jumpClock(Date.parse(store.get().scenario.now)) }, 'Reset clock'),
        toSeriesBtn)),
    bandNote);

  root.append(rail, map, side, band);
  Object.assign(m, { teamHead, teamList, sourceText, turnBox, fcBox, logList, chartBox, bandNote, bandChips, bandHead, toSeriesBtn, hazardNote, thresholdInput, slider, clockOut, layerBar, mapHost });

  try {
    m.view = ctx.createTerrainView(mapHost, { terrain: st0.terrain, route, peak });
    m.unsub.push(m.view.onPick((p) => { if (p?.type === 'marker') store.set({ selectedMemberId: p.id }); }));
  } catch (err) {
    console.warn('Live view: the terrain view could not start.', err);
    mapHost.append(el('p', { class: 'live__empty', role: 'status' }, `The terrain view could not start (${err?.message ?? err}). Team, forecast and log are still shown.`));
  }

  m.unsub.push(store.subscribe((st, prev) => {
    if (!m || !m.alive) return;
    if (st.route !== prev.route) return; // the shell remounts the view on a route change
    if (st.layers !== prev.layers || st.hazardScene !== prev.hazardScene) renderLayers(st);
    if (st.now !== prev.now || st.scenario !== prev.scenario || st.selectedMemberId !== prev.selectedMemberId
      || st.weatherSeries !== prev.weatherSeries || st.thresholdKmh !== prev.thresholdKmh || st.layers !== prev.layers) schedule();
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
  }
  renderLayers(st0);
  render();
}

function schedule() {
  if (!m || m.raf) return;
  m.raf = requestAnimationFrame(() => { if (m) { m.raf = 0; render(); } });
}

function setClock(ms) {
  if (!m || !Number.isFinite(ms)) return;
  const range = currentClockRange(m.store.get());
  m.store.set({ now: new Date(L.clampClock(ms, range)).toISOString() });
}

// A jump to a named instant (reset, first forecast step, last imported fix) is not held to the
// slider's present range; the slider then re-centres on the new clock.
function jumpClock(ms) {
  if (!m || !Number.isFinite(ms)) return;
  m.store.set({ now: new Date(ms).toISOString() });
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
function renderHazardLayer(st) {
  const on = Boolean(st.layers?.hazards);
  const btn = m.layerBar.querySelector('[data-layer="hazards"]');
  m.hazardNote.hidden = !on;
  if (!on) return;
  if (m.ctx.embed?.embedded) {
    // The 3D host draws the cells; the shell computes and sends them and reports here.
    const info = st.hazardScene;
    const tail = 'It cannot see seracs, crevasses, snowpack or current conditions. Classes and limits are on the Hazards tab of the full page.';
    m.hazardNote.textContent = info?.error ? `Hazards layer: ${info.error}`
      : info?.counts ? `Hazards layer, from terrain geometry only: ${fmtNum(info.sent)} cells sent to the 3D host (avalanche slope band ${fmtNum(info.counts.avalanche)}, runout exposure ${fmtNum(info.counts.runout)}) within ${Math.round(HAZARD_LAYER.halfWidthKm * 1000)} m of ${sampledWords(st)}. ${tail}`
        : `Hazards layer: geometry-derived cells are computed and sent to the 3D host by the page that sends scene data. ${tail}`;
    return;
  }
  if (!st.terrain || !m.view) {
    m.hazardNote.textContent = `Hazards layer: no terrain model for ${st.peak.name}, so no geometry-derived overlay can be drawn. Documented section hazards are on the Hazards tab.`;
    return;
  }
  if (!m.hazardCells) {
    try {
      m.hazardCells = routeHazardCells(m.core.hazard, st.terrain, m.core.routes.routeLines(m.core.routes.routePlacement(st.route, st.peak, st.terrain)));
      m.view.setHazardCells(m.hazardCells.cells);
    } catch (err) {
      console.warn('Live view: hazard overlay not computed.', err);
      m.hazardNote.textContent = `Hazards layer could not be computed (${err?.message ?? err}).`;
      btn?.setAttribute('aria-pressed', 'false');
      return;
    }
  }
  const c = m.hazardCells.counts;
  m.hazardNote.textContent = `Hazards layer, from terrain geometry only: avalanche slope band (red, ${fmtNum(c.avalanche)} cells) and runout exposure (yellow, ${fmtNum(c.runout)} cells) within ${Math.round(HAZARD_LAYER.halfWidthKm * 1000)} m of ${sampledWords(st)}. It cannot see seracs, crevasses, snowpack or current conditions. Classes, limits and documented hazards are on the Hazards tab.`;
}

// What the Hazards layer is sampled along, in words.
function sampledWords(st) {
  const pl = placementNow(st);
  const along = m.core.routes.sampledLineText(pl);
  return `${along ?? 'the route (no two consecutive waypoints are placed, so nothing is sampled)'}${along && pl.hasGaps ? '; nothing is sampled next to a waypoint that is not placed' : ''}`;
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
    try { return { place: p, band: L.altitudeBand(series, p.altM) }; } catch (err) { return { place: p, band: null, error: err }; }
  });
  m.bands = { series, rows };
  return m.bands;
}

function render() {
  if (!m || !m.alive) return;
  const st = m.store.get();
  if (!st.route || !st.scenario || !st.now) return;
  const nowMs = Date.parse(st.now);
  let team = [];
  try {
    team = L.teamView({ scenario: st.scenario, route: st.route, peak: st.peak, now: st.now, placement: placementNow(st) });
  } catch (err) {
    console.warn('Live view: team state could not be computed.', err);
    fill(m.teamList, el('li', { class: 'live__empty', role: 'alert' }, `Team state could not be computed: ${err?.message ?? err}`));
  }
  const bands = bandsFor(st);
  const rows = bands ? bands.rows.map((r) => ({ ...r, now: r.band ? L.forecastRow(r.band, nowMs) : null })) : [];

  if (team.length) renderTeam(st, team);
  renderMarkers(st, team, rows[0]);
  renderTurnaround(st, team, nowMs);
  renderForecast(st, rows, nowMs);
  if (m.lastLog !== st.scenario.log) renderLog(st);
  renderBand(st, rows[0], nowMs);
}

// ---------- team rail ----------

function paceText(v, target) {
  if (v.status === 'holding') return { text: 'holding', tone: 'muted' };
  if (!v.progress.hasFix) return { text: 'no fix', tone: 'muted' };
  if (v.reached) return { text: `reached ${target}`, tone: 'muted' };
  if (v.noProjection) return { text: 'no projection', tone: 'muted' };
  if (!v.projection) return { text: NO_VALUE, tone: 'muted' };
  if (!v.projection.ascentProjection) return { text: 'moving down-route', tone: 'muted' };
  const d = L.planDeltaText(v);
  return d ? { text: d.text, range: d.rangeText, tone: d.tone } : { text: NO_VALUE, tone: 'muted' };
}

function memberRow(st, v, off) {
  const selected = st.selectedMemberId === v.id;
  const target = L.shortName(st.route.waypoints.find((w) => w.id === st.scenario.plan.targetWaypointId)?.name ?? 'target');
  const pace = paceText(v, target);
  const shape = v.tracker.inEmergency || v.offRoute || v.stale ? 'stale' : v.status === 'holding' ? 'holding' : 'member';
  const alt = Number.isFinite(v.altitudeM)
    ? ` \u00b7 ${fmtNum(v.altitudeM)} m${v.altitudeNoiseM ? ` \u00b1${fmtNum(v.altitudeNoiseM)}` : ''}` : '';
  const head = el('button', {
    type: 'button', class: 'live-member__head', 'aria-pressed': String(selected), 'data-member-id': v.id,
    onClick: () => m.store.set({ selectedMemberId: selected ? null : v.id }),
  },
    el('span', { class: `live-member__num live-member__num--${shape}`, 'aria-hidden': 'true' }, v.number ?? ''),
    el('span', { class: 'live-member__name' }, v.name),
    el('span', { class: `live-member__pace live-member__pace--${pace.tone}` }, pace.text,
      pace.range && el('span', { class: 'live-member__pace-range' }, pace.range)),
    el('span', { class: 'live-member__src' }, v.sample ? sampleChip('Sample') : chip('Imported', { title: 'Fixes parsed from the text or file you supplied.' })));

  const lines = [];
  const tr = v.tracker;
  if (tr.inEmergency) {
    lines.push(el('p', { class: 'live-member__alert' },
      chip('Tracker reports emergency', { tone: 'alert', title: L.FLAG_FIELD_NOTE }),
      el('span', {}, ` flag set since ${m.clockAt(tr.emergencySince)} in the feed. This tool does not alert anyone.`)));
  } else if (tr.emergencyLastFlagged) {
    lines.push(el('p', { class: 'live-member__fix' }, `Tracker emergency flag was set until ${m.clockAt(tr.emergencyLastFlagged)}; it is not set on the latest fix.`));
  }
  if (tr.noFlagNote) lines.push(el('p', { class: 'live-member__fix', 'data-no-flag-note': '' }, tr.noFlagNote));
  if (tr.message) {
    lines.push(el('p', { class: 'live-member__msg' },
      el('span', { class: 'live-member__k' }, `Tracker message ${m.clockAt(tr.message.time)}: `),
      [tr.message.event, tr.message.text].filter(Boolean).join(' \u00b7 ')));
  }
  if (v.offRoute) {
    lines.push(el('p', { class: 'live-member__alert' },
      chip('Off the route line', { tone: 'alert', title: `More than ${v.offRouteThresholdKm} km from the mapped line, or from the straight line between waypoints where none is mapped; a tool convention.` })));
  }
  lines.push(el('p', { class: 'live-member__where' }, `${v.words}${v.status === 'holding' && v.note && !v.holdingAway && !v.offRoute ? ` \u00b7 ${v.note}` : ''}${alt}`));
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
    if (v.stale) fixBits.push(chip(`Stale \u00b7 over ${v.progress.staleAfterMinutes} min`, { tone: 'alert', title: 'The last valid fix is older than the stale threshold, a tool convention.' }));
    if (v.position?.note) {
      // core/tracking no longer dead-reckons from a stale fix: the marker stays where the fix was.
      fixBits.push(el('span', { class: 'live-member__held' }, `Marker stays at the last fix; ${v.position.note.replace(/^.*?: /, '')}.`));
    }
    if (v.position?.estimated) {
      fixBits.push(chip(`Est. position \u00b1${fmtNum(v.position.uncertaintyKm, 2)} km${v.position.capped ? ' \u00b7 capped' : ''}`, {
        tone: 'weather', title: 'Dead-reckoned from the last two fixes by core/tracking; the member may equally have stopped at the last fix.',
      }));
    }
    if (!v.offRoute && Number.isFinite(v.crossTrackKm) && v.crossTrackKm > L.CROSS_TRACK_NOTE_KM) {
      fixBits.push(el('span', {}, `${fmtNum(v.crossTrackKm, 1)} km from the ${v.onMappedLine ? 'mapped route line' : 'straight line between waypoints'}`));
    }
  } else {
    fixBits.push(el('span', {}, 'No valid fix at or before the clock'));
  }
  lines.push(el('p', { class: 'live-member__fix' }, fixBits));

  if (v.noProjection && !v.offRoute) {
    lines.push(el('p', { class: 'live-member__eta' }, `No arrival projection: ${v.noProjection.text}.`));
  }
  if (v.reached) {
    lines.push(el('p', { class: 'live-member__eta' }, `Reached ${target} at ${m.clockAt(v.reached.time)} (first fix within ${Math.round(L.REACHED_TARGET_KM * 1000)} m of its listed position).`));
  }
  const pr = v.projection;
  if (pr?.ascentProjection) {
    lines.push(el('p', { class: 'live-member__eta' },
      el('span', { class: 'live-member__k' }, `${target} arrival, projected `),
      el('span', { class: 'num' }, m.clockAt(pr.expected)),
      el('span', { class: 'live-member__range' }, ` earliest ${m.clockAt(pr.earliest)} \u00b7 latest ${m.clockAt(pr.latest)}`)));
    const u = pr.uncertainty;
    lines.push(el('p', { class: 'live-member__fix', 'data-pace-source': u.paceSource },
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

  if (v.oxygen?.usesOxygen) {
    // Ranges from core/plan: low and high take 10 % and 5 % of the supply off the ideal arithmetic.
    const ox = v.oxygen;
    const lr = ox.litresRemainingRange;
    const hrs = ox.hoursRemainingRange.atClimbFlow;
    const mg = ox.planned?.litresMarginRange;
    const noteBits = [`${litresRange(lr.low, lr.high)} of ${fmtNum(ox.litresStart)} L (ideal arithmetic ${fmtNum(lr.ideal)} L)`];
    if (hrs) noteBits.push(`${fmtRange(hrs.low, hrs.high, 'h', 1)} at ${ox.flowLpmClimb} L/min`);
    if (ox.depletedAt) noteBits.push(`arithmetic reaches zero at ${fmtClock(ox.depletedAt, off)}`);
    const note = el('span', { class: 'bar-row__note', title: ox.uncertainty.rangeBasis }, noteBits.join(' \u00b7 '),
      mg && el('span', { class: 'live-member__margin' },
        `Left after projected climb${ox.planned.descentIncluded ? ' and planned descent' : ''}: ${litresRange(mg.low, mg.high)}`),
      el('span', { class: 'live-member__margin' }, 'The low end is not a guaranteed floor.'),
      ox.sample && !v.sample && el('span', { class: 'live-member__margin' }, 'Oxygen flow log is still sample data'));
    const fr = ox.fractionRange;
    const row = barRow({
      label: 'O\u2082', fraction: fr.high, valueText: `${fmtNum(fr.low * 100)}\u2013${fmtNum(fr.high * 100)} %`,
      tone: ox.planned?.exceedsSupplyRange.atLow ? 'accent' : null,
    });
    row.append(note);
    lines.push(row);
  } else if (v.oxygen === null && v.status === 'climbing') {
    lines.push(el('p', { class: 'live-member__fix' }, 'No oxygen configured in the plan'));
  }

  return el('li', { class: ['live-member', selected && 'is-selected'] }, head, el('div', { class: 'live-member__body' }, lines));
}

function renderTeam(st, team) {
  const off = m.tz.utcOffsetMinutes;
  const focused = m.teamList.contains(document.activeElement) ? document.activeElement.dataset.memberId : null;
  fill(m.teamList, ...team.map((v) => memberRow(st, v, off)));
  if (focused) m.teamList.querySelector(`[data-member-id="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });

  const ages = team.map((v) => v.fixAgeMinutes).filter((a) => Number.isFinite(a) && a >= 0);
  m.teamHead.textContent = ages.length ? `newest fix ${fmtNum(Math.min(...ages))} min` : 'no fixes';
  const sampleN = team.filter((v) => v.sample).length;
  const interval = st.scenario.tracking?.intervalMinutes;
  m.sourceText.textContent = [
    sampleN === team.length ? `Sample tracker fixes${interval ? ` every ${interval} minutes` : ''}.`
      : `${team.length - sampleN} member(s) on fixes you imported; ${sampleN} still on sample fixes.`,
    'Only fixes at or before the scenario clock are used.',
    `A marker later than its last fix is dead-reckoned and tagged est.; a fix older than ${m.core.tracking.DEFAULTS.staleAfterMinutes} min is marked stale and its marker stays at the last fix (tool convention).`,
  ].join(' ');
}

function renderMarkers(st, team, summitRow) {
  if (!m.view) return;
  const markers = L.markersFor(team);
  m.view.setMarkers(markers);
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
    ? { fromDeg: now.fromDeg, kmh: now.wind.median, rangeKmh: [now.wind.min, now.wind.max], label: `Summit wind${st.weatherSeries?.sample ? ' (sample)' : ''}` }
    : null);
}

// ---------- turnaround ----------

function renderTurnaround(st, team, nowMs) {
  const off = m.tz.utcOffsetMinutes;
  const plan = st.scenario.plan;
  const cd = L.turnaroundCountdown(plan, nowMs);
  const target = L.shortName(st.route.waypoints.find((w) => w.id === plan.targetWaypointId)?.name ?? 'target');
  const climbers = team.filter((v) => v.status === 'climbing' && v.progress.hasFix);
  const tbody = climbers.map((v) => {
    const pr = v.projection;
    const rowClass = v.id === st.selectedMemberId ? 'is-selected' : null;
    const plain = (text) => el('tr', { class: rowClass }, el('th', { scope: 'row' }, v.name), el('td', { colspan: '2', class: 'live-turn__na' }, text));
    if (v.reached) return plain(`reached ${target} at ${m.clockAt(v.reached.time)}; no ascent projection`);
    if (v.noProjection) return plain(`no projection: ${v.noProjection.text}`);
    if (!pr) return plain('no projection');
    if (!pr.ascentProjection) return plain('lower on the route than an earlier fix; no ascent projection');
    const r = pr.marginMinutesRange;
    return el('tr', { class: rowClass },
      el('th', { scope: 'row' }, v.name),
      el('td', {}, m.clockAt(pr.expected), el('span', { class: 'live-cell__range' }, `${m.clockAt(pr.earliest)} to ${m.clockAt(pr.latest)}`)),
      el('td', {}, `${signedMin(pr.marginMinutes)} ${pr.projectedAfterTurnaround ? 'after' : 'before'}`,
        el('span', { class: 'live-cell__range' }, `${signedMin(r.min)} to ${signedMin(r.max)}`)));
  });
  // Days, not a five-digit hour count, when the clock is far from the plan date.
  const farDays = Math.abs(cd.minutes) > 48 * 60 ? Math.abs(cd.minutes) / 1440 : null;
  fill(m.turnBox,
    heading('Turnaround \u00b7 set by expedition leader', plan.sample && sampleChip()),
    el('p', { class: 'live-turn__count' },
      el('span', { class: 'live-turn__big num' }, farDays ? fmtNum(farDays, farDays < 10 ? 1 : 0) : fmtDuration(Math.abs(cd.minutes))),
      el('span', { class: 'live-turn__unit' }, farDays
        ? `days ${cd.passed ? 'past' : 'until'} ${fmtDate(plan.turnaroundTime, off)} ${fmtClock(plan.turnaroundTime, off)} ${m.tz.label}; the scenario clock is not on the plan\u2019s date`
        : `h:min ${cd.passed ? 'past' : 'until'} ${fmtClock(plan.turnaroundTime, off)} ${m.tz.label}`)),
    climbers.length
      ? el('table', { class: 't live-turn__table' },
        el('caption', { class: 'live__caption' }, `Projected arrival at ${target} against turnaround`),
        el('thead', {}, el('tr', {},
          el('th', { scope: 'col' }, 'Member'), el('th', { scope: 'col' }, 'Arrival (range)'), el('th', { scope: 'col' }, 'Margin, min (range)'))),
        el('tbody', {}, tbody))
      : el('p', { class: 'live__small' }, 'No climbing member has a position fix at or before the clock.'),
    el('p', { class: 'live__small' },
      `Margin is turnaround minus projected arrival: + is before turnaround, \u2212 is after. Projection is remaining planned hours, counted from the last fix position, at the pace core/plan derives from each member\u2019s progress (planned hours covered over the time taken, measured from the last fix at the start of the plan\u2019s first leg, or the first fix on the route, to the last fix; stops count as pace). A pace measured over less than half an hour, or outside 0.5 to 3 \u00d7 planned time, is not used: planned pace stands in and the member\u2019s line says why. The range is a tool convention, not a measured spread; it always includes arrival at planned pace, and its early end allows for movement since the last fix. No projection is given once a fix is stale (over ${m.core.tracking.DEFAULTS.staleAfterMinutes} min), off the route line, or lower than an earlier one.`));
}

// ---------- forecast now ----------

function cell(mid, lo, hi, fmt = fmtNum) {
  if (!Number.isFinite(mid)) return el('td', {}, NO_VALUE);
  return el('td', {}, fmt(mid), el('span', { class: 'live-cell__range' }, `${fmt(lo)} to ${fmt(hi)}`));
}

// Sample chip, or where a loaded series came from. Never empty while a series is shown.
function provenanceChip(series) {
  if (!series) return null;
  const p = L.forecastProvenance(series);
  return p.sample ? sampleChip() : chip(p.label, { tone: 'weather', title: p.title });
}

// Open-Meteo asks for this link beside every place its data is shown.
function attributionLink(series) {
  const a = L.dataAttribution(series);
  return a ? el('a', { class: 'live__attribution', href: a.href, target: '_blank', rel: 'noopener noreferrer' }, a.text) : null;
}

function renderForecast(st, rows, nowMs) {
  const off = m.tz.utcOffsetMinutes;
  const series = st.weatherSeries;
  const head = heading('Forecast now \u00b7 median and range', provenanceChip(series));
  if (!series) {
    fill(m.fcBox, head, el('p', { class: 'live__small' }, 'No forecast series is loaded.'));
    return;
  }
  const first = rows[0]?.now;
  const inRange = first && first.index >= 0;
  const body = rows.map(({ place, now, error }) => el('tr', {},
    el('th', { scope: 'row' }, place.name, el('span', { class: 'live-cell__range' }, `${fmtNum(place.altM)} m`)),
    ...(now && now.wind
      ? [el('td', {}, fmtNum(now.wind.median), el('span', { class: 'live-cell__range' }, fmtRange(now.wind.min, now.wind.max))),
        now.temp ? cell(now.temp.median, now.temp.min, now.temp.max, degC) : el('td', {}, NO_VALUE),
        now.chill ? cell(now.chill.median, now.chill.min, now.chill.max, degC) : el('td', {}, NO_VALUE)]
      : [el('td', { colspan: '3', class: 'live-turn__na' }, error ? 'not computable' : inRange ? 'outside the series\u2019 pressure levels' : 'no data at this time')])));
  const models = first?.models ?? 0;
  fill(m.fcBox,
    head,
    el('table', { class: 't live-fc' },
      el('caption', { class: 'live__caption' }, inRange
        ? `Forecast step ${fmtClock(first.stepMs, off)} ${m.tz.label}, nearest the clock \u00b7 ${models} model${models === 1 ? '' : 's'}`
        : `The scenario clock (${m.when(nowMs)}) is outside the forecast series, ${m.when(series.timesMs[0])} to ${m.when(series.timesMs[series.timesMs.length - 1])} ${m.tz.label}`),
      el('thead', {}, el('tr', {},
        el('th', { scope: 'col' }, 'Place'), el('th', { scope: 'col' }, 'Wind km/h'), el('th', { scope: 'col' }, 'Temp \u00b0C'), el('th', { scope: 'col' }, 'Chill \u00b0C'))),
      el('tbody', {}, body)),
    attributionLink(series) && el('p', { class: 'live__small' }, attributionLink(series)),
    el('p', { class: 'live__small' },
      'Free-air values interpolated between pressure levels; ridge gusts can exceed them. Range is lowest to highest model. Wind chill uses the sea-level index, which overstates heat loss at altitude.'));
}

// ---------- professional forecast ----------

function buildProfessional() {
  const { store } = m;
  const routeId = store.get().route.id;
  const saved = store.get().professionalForecast?.[routeId];
  const status = el('p', { class: 'live__small', role: 'status' }, saved?.text ? 'Kept in this session.' : 'Nothing pasted yet.');
  const ta = el('textarea', { id: 'live-pro', rows: '4', placeholder: 'Paste the forecast text you received' });
  ta.value = saved?.text ?? '';
  ta.addEventListener('input', () => {
    const all = store.get().professionalForecast ?? {};
    store.set({ professionalForecast: { ...all, [routeId]: { text: ta.value, clockAtEdit: store.get().now, source: 'user' } } });
    status.textContent = ta.value.trim()
      ? `Kept in this session (${ta.value.length} characters). Reloading the page clears it.` : 'Nothing pasted yet.';
  });
  return el('section', { class: 'live__block' },
    heading('Professional forecast'),
    el('div', { class: 'field' },
      el('label', { for: 'live-pro' }, 'Text from your paid forecaster, shown exactly as pasted'), ta),
    status,
    el('p', { class: 'live__small' }, 'This tool does not read, check or interpret the pasted text.'));
}

// ---------- decision log ----------

function buildLog(logList) {
  const { store, core } = m;
  const status = el('p', { class: 'live__small', role: 'status' });
  const author = el('input', { id: 'live-log-author', type: 'text', autocomplete: 'off', value: 'Expedition leader' });
  const text = el('input', { id: 'live-log-text', type: 'text', autocomplete: 'off' });
  const form = el('form', { class: 'live-log__form', novalidate: true },
    el('div', { class: 'field' }, el('label', { for: 'live-log-text' }, 'New entry'), text),
    el('div', { class: 'field' }, el('label', { for: 'live-log-author' }, 'Author'), author),
    el('button', { type: 'submit', class: 'btn btn--primary' }, 'Add log entry'),
    el('button', {
      type: 'button', class: 'btn', onClick: () => {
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
        status.textContent = `Exported ${st.scenario.log.length} entries as JSON (scenario-clock times in UTC with ${m.tz.label} display times; sample entries and the clock source are flagged in the file).`;
      },
    }, 'Export log (JSON)'));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const st = store.get();
    try {
      const log = L.appendUserLogEntry(st.scenario.log, {
        time: st.now, author: author.value.trim(), text: text.value.trim(),
        wallClockTime: new Date().toISOString(), clockIsSample: st.scenario.sample === true,
      });
      store.set({ scenario: { ...st.scenario, log } });
      text.value = '';
      status.textContent = `Entry ${log.length} added at ${fmtClock(st.now, m.tz.utcOffsetMinutes)} ${m.tz.label} (scenario clock).`;
    } catch (err) {
      status.textContent = /author/.test(err.message) ? 'Not added: enter an author.' : 'Not added: enter the entry text.';
      (/author/.test(err.message) ? author : text).focus();
    }
  });
  return el('section', { class: 'live__block' },
    heading('Decision log', store.get().scenario.sample === true && sampleChip()), logList, form, status,
    el('p', { class: 'live__small' }, 'Entries are stamped with the scenario clock, which is the sample scenario\u2019s clock and not the real time; the real time you typed an entry is kept beside it in the export. Entries are never edited or removed, and they stay with this route while the page is open.'));
}

function renderLog(st) {
  const off = m.tz.utcOffsetMinutes;
  m.lastLog = st.scenario.log;
  const entries = [...st.scenario.log].sort((a, b) => Date.parse(a.time) - Date.parse(b.time) || a.seq - b.seq);
  fill(m.logList, ...(entries.length ? entries.map((e) => el('li', {},
    el('time', { class: 'num', datetime: e.time, title: m.when(e.time) }, fmtClock(e.time, off)),
    el('span', { class: 'live-log__text' }, e.text, el('span', { class: 'live-log__author' }, e.author, e.enteredBy === 'user' ? ' \u00b7 typed here' : ''))))
    : [el('li', { class: 'live__small' }, 'No entries yet.')]));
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
  m.bandHead.textContent = series
    ? `Summit wind \u00b7 ${L.seriesSpanText(series.timesMs)} \u00b7 band shows model spread`
    : 'Summit wind \u00b7 no forecast loaded';
  const outside = Boolean(series?.timesMs?.length) && L.stepIndexAt(series.timesMs, nowMs) < 0;
  m.toSeriesBtn.hidden = !outside;
  if (document.activeElement !== m.thresholdInput) m.thresholdInput.value = st.thresholdKmh ?? '';

  const range = currentClockRange(st);
  m.slider.min = String(range.minMs);
  m.slider.max = String(range.maxMs);
  m.slider.step = String(range.stepMs);
  if (Number(m.slider.value) !== nowMs) m.slider.value = String(nowMs);
  const nowText = `${m.when(nowMs)} ${m.tz.label}`;
  m.slider.setAttribute('aria-valuetext', nowText);
  m.clockOut.textContent = nowText;
  m.slider.classList.toggle('is-aligned', range.alignedWithSeries);

  if (!summit?.band) {
    fill(m.chartBox, el('p', { class: 'live__small' }, series ? 'Summit wind could not be computed from this series.' : 'No forecast series is loaded.'));
    m.bandNote.textContent = '';
    return;
  }
  const b = summit.band;
  const thr = st.thresholdKmh;
  let win = { periods: [], result: null, leadMeasuredFrom: null };
  try { win = L.windowPeriods(series, summit.place.altM, thr); } catch (err) { console.warn('Live view: candidate windows not computed.', err); }
  fill(m.chartBox, bandChart({
    timesMs: b.timesMs, median: b.wind.median, min: b.wind.min, max: b.wind.max,
    threshold: Number.isFinite(thr) ? { value: thr, label: `your limit ${fmtNum(thr)} km/h` } : null,
    nowMs, periods: win.periods, dayTicks: { utcOffsetMinutes: off }, unit: 'km/h', height: 84, width: Math.max(320, Math.round(m.chartBox.clientWidth) || 1140),
    ariaLabel: `Summit wind over ${Math.round((b.timesMs[b.timesMs.length - 1] - b.timesMs[0]) / HOUR_MS)} hours: median line with the lowest-to-highest model band${Number.isFinite(thr) ? `, and your limit of ${fmtNum(thr)} km/h as a dashed line` : ''}.`,
  }));

  const now = summit.now;
  const parts = [];
  if (now?.wind) parts.push(`At the clock: summit wind median ${fmtNum(now.wind.median)} km/h, range ${fmtRange(now.wind.min, now.wind.max)} across ${now.models} model${now.models === 1 ? '' : 's'}.`);
  else parts.push(`The scenario clock is outside the forecast series (${m.when(b.timesMs[0])} to ${m.when(b.timesMs[b.timesMs.length - 1])} ${m.tz.label}).`);
  if (win.result) {
    const n = win.periods.length;
    parts.push(n === 0
      ? `No candidate window: no period where every model is at or below your ${fmtNum(thr)} km/h limit.`
      : `${n} candidate window${n === 1 ? '' : 's'} (every model at or below your ${fmtNum(thr)} km/h limit): ${win.periods.slice(0, 3).map((p) => `${p.singleStep ? `${m.when(p.startMs)} (one forecast step)` : `${m.when(p.startMs)} to ${m.when(p.endMs)}`}, model agreement ${p.agreement ?? 'not rated'}`).join('; ')}${n > 3 ? '; more on the Weather tab' : ''}.`);
    parts.push(`Model agreement is not confidence that a window will occur${win.leadMeasuredFrom ? `; lead time is counted from ${win.leadMeasuredFrom}, as on the Weather tab` : ''}.`);
  } else {
    parts.push('Enter your own wind limit to mark candidate windows; no authoritative threshold exists.');
  }
  m.bandNote.textContent = parts.join(' ');
}

// ---------- tracker import ----------

function buildImport() {
  const { store } = m;
  const scenario = store.get().scenario;
  const member = el('select', { id: 'live-imp-member' }, scenario.team.map((t) => el('option', { value: t.id }, t.name)));
  const text = el('textarea', { id: 'live-imp-text', rows: '3', spellcheck: 'false', placeholder: '<kml>\u2026 or {"type":"FeatureCollection"\u2026' });
  const file = el('input', { id: 'live-imp-file', type: 'file', accept: '.kml,.xml,.geojson,.json,application/vnd.google-earth.kml+xml,application/geo+json,application/json' });
  const url = el('input', { id: 'live-imp-url', type: 'url', inputmode: 'url', placeholder: 'https://\u2026', autocomplete: 'off' });
  const status = el('div', { class: 'live-import__status', role: 'status' });
  const say = (...nodes) => { fill(status, ...nodes.filter(Boolean)); };
  const fail = (err) => say(el('p', { class: 'live-import__err' }, el('strong', {}, 'Not imported. '), err?.message ?? String(err)));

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
    const st = store.get();
    const who = st.scenario.team.find((t) => t.id === member.value);
    const next = L.withImportedFixes(st.scenario, member.value, parsed.fixes);
    // The top-bar chip is one flag for the whole screen: it clears only when nothing shown is sample.
    const still = L.sampleParts(next, st.weatherSeries);
    store.set({ scenario: next, sampleData: still.any, selectedMemberId: member.value });
    const nowMs = Date.parse(store.get().now);
    const outside = nowMs < parsed.firstMs || nowMs > parsed.lastMs + 30 * MIN_MS;
    const stillBits = [still.plan && 'plan and oxygen', still.forecast && 'forecast', still.trackerMembers.length && `${still.trackerMembers.length} other tracker(s)`].filter(Boolean);
    say(
      el('p', {}, el('strong', {}, `${parsed.timedCount} fixes imported for ${who?.name ?? member.value}`),
        ` from ${sourceName} (${parsed.format}), ${m.when(parsed.firstMs)} to ${m.when(parsed.lastMs)} ${m.tz.label}.`,
        parsed.untimedCount ? ` ${parsed.untimedCount} without a usable time are ignored.` : ''),
      stillBits.length ? el('p', {}, `Still sample data: ${stillBits.join(', ')}. The Sample data chip stays until none is shown.`) : null,
      outside ? el('p', {}, 'The scenario clock is outside the imported track. ',
        el('button', { type: 'button', class: 'btn', onClick: () => { jumpClock(parsed.lastMs); } }, 'Set clock to last imported fix')) : null,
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
    el('button', { type: 'submit', class: 'btn btn--primary' }, 'Import fixes'),
    el('div', { class: 'field' }, el('label', { for: 'live-imp-url' }, 'or fetch a feed address (needs network access and a host that allows web requests)'), url),
    el('button', {
      type: 'button', class: 'btn', onClick: async (e) => {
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
