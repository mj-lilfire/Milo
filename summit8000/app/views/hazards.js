// Hazard review: terrain with a geometry-derived overlay (core/hazard.js) beside the route's
// documented sections. The two sources are shown next to each other and never added up.
//
// Two headings are always on screen: Terrain, which does not change from day to day, and
// Conditions, which would carry dates. The tool holds no dated conditions and says so.

import { el, svg, clear, fill, limitsDetails, waypointStatusList, fmtNum, fmtRange, NO_VALUE } from '../ui.js';
import { icon, fold, segments, layout, onLayout, createSheet, creditStrip } from '../glass.js';
import { shiftIntoClear } from '../camera.js';
import { fromSummitText } from './view3d-logic.js';
import {
  NO_SOURCED_VALUE, OVERLAY_CLASSES, compassPoint, normaliseDeg, hoursText, fixedRopeText, severityText,
  sectionAltRange, shareText, sectionMidpoint, sectionPose, corridorPoints, classesOf, overlayCells,
  sectionMarks, listedProfile, profileGeometry, sectionPath, upperRoute, profileOverRuns, listedOnProfile, HAZARD_NOTE, HAZARD_COLOUR, HAZARD_KEY, HAZARD_SAY, hazardWords, hostHazardState, uncheckedMarks, classLevel, outlineFor, hazardSourcing,
} from './hazards-logic.js';
import { NO_HEIGHT, hasHeight } from '../../core/height.js';
import { hazardCoverage, hazardLines, hazardLineText } from '../../core/coverage.js';

const CSS_ID = 'hazards-view-css';
const CORRIDOR_HALF_WIDTH_KM = 0.45;
const OVERLAY_GRID = 512; // matches the terrain view's hazard texture, so one sample = one texel
const DEFAULT_WIND_FROM_DEG = 270;
const NO_HAZARD_RECORDED = 'No recorded hazard here'; // the route data lists none: never worded as a statement about the ground
const FALL_WORDS = { 'not-indicated': 'not indicated', moderate: 'moderate', high: 'high', 'very-high': 'very high' };

let s = null; // per-mount state

function ensureCss() {
  if (document.getElementById(CSS_ID)) return;
  document.head.append(el('link', { id: CSS_ID, rel: 'stylesheet', href: new URL('./hazards.css', import.meta.url).href }));
}

// "3.5%" below 10%, where a whole number would hide the figure; "40%" from there up.
const sharePct = (share) => (share >= 0.1 ? `${Math.round(share * 100)}%` : `${(share * 100).toFixed(1)}%`);
const deg = (v, digits = 0) => `${fmtNum(v, digits)}\u00b0`;
const shortName = (name) => String(name ?? '').replace(/\s*\(.*\)\s*$/, '');

// ---------- computation (all classes come from core/hazard.js) ----------

function computeDerived() {
  const { core, terrain, poly, route } = s;
  const opts = { sections: route.sections, windFromDeg: s.windFromDeg, placement: s.placement };
  s.along = core.hazard.hazardAlongRoute(terrain, poly, opts);
  s.merged = core.hazard.mergeWithRouteHazards(s.along, route.sections);
  const cellKm = (terrain.x1Km - terrain.x0Km) / OVERLAY_GRID;
  if (!s.corridor) {
    // Along the mapped line, or a straight line between placed waypoints; never next to one that is not placed.
    s.corridor = corridorPoints(hazardLines(s.placement), {
      halfWidthKm: CORRIDOR_HALF_WIDTH_KM, cellKm, originX: terrain.x0Km, originY: terrain.y0Km,
      bounds: { x0: terrain.x0Km, x1: terrain.x1Km, y0: terrain.y0Km, y1: terrain.y1Km },
    });
  }
  s.cellKm = cellKm;
  // Finer terrain only: how many sampled points have filled terrain within reach of their
  // figures, and how many of those sit at a join step and are left untinted.
  let filledNear = 0, atJoins = 0;
  s.samples = s.corridor.map((p) => {
    const h = core.hazard.terrainHazardAt(terrain, p.x, p.y, { windFromDeg: s.windFromDeg });
    if (h.gapFill?.filledNearby) filledNear++;
    if (h.gapFill?.join) atJoins++;
    return { x: p.x, y: p.y, classes: classesOf(h) };
  });
  s.filledNear = terrain.gapFill ? filledNear : null;
  s.atJoins = terrain.gapFill ? atJoins : null;
  if (!s.profile) s.profile = profileOverRuns(core.terrain.profileAlong, terrain, s.placement);
}

function applyOverlay() {
  if (!s.samples) return;
  const out = overlayCells(s.samples, s.enabled, s.cellKm);
  s.counts = out.counts;
  s.anyClass = Object.values(s.enabled).some(Boolean);
  if (!s.anyClass) setOverlay({ status: 'working', reason: 'no hazard class is switched on' });
  else if (!out.sampled) setOverlay({ status: 'failed', reason: s.coverage.reason ?? 'no part of the line lies on the terrain, so no ground was checked' });
  else setOverlay({ status: 'ready', sent: out.cells.length }, out.cells);
  for (const c of OVERLAY_CLASSES) {
    const node = s.dom.counts[c.id];
    node.textContent = s.enabled[c.id] ? `${fmtNum(out.counts[c.id])} of ${fmtNum(out.sampled)} sampled cells` : 'off';
    s.dom.toggles[c.id].setAttribute('aria-label', `${c.label}: ${node.textContent}`);
  }
  if (s.dom.filledNote) {
    const byMask = s.terrain.gapFill?.mode === 'mask';
    s.dom.filledNote.textContent = s.filledNear
      ? (byMask
        ? `Filled terrain: ${fmtNum(s.filledNear)} of ${fmtNum(out.sampled)} sampled cells have terrain within reach that is not measured 8 m data (filled from the 30 m model, or altered). ${s.atJoins ? `${fmtNum(s.atJoins)} of them sit where filled and measured terrain meet at a height step the slope does not explain; those are not tinted and are left out of the counts above. ` : ''}The tints do not show which cells are filled. Click a cell to see.`
        : `Filled terrain: ${fmtNum(s.filledNear)} of ${fmtNum(out.sampled)} sampled cells are in or beside a block that holds terrain filled from the 30 m model. The tints do not show which; a class there may come from a step at a filled patch that is not on the mountain. Click a cell to see whether it is marked.`)
      : (s.filledNear === 0 ? (byMask ? 'Filled terrain: every sampled cell is on measured 8 m data.' : 'Filled terrain: none of the sampled cells is in or beside a block that holds terrain filled from the 30 m model.') : '');
  }
}

// The overlay as it stands: the cells go to the view (and through it to a 3D host), and the page
// says in words when there is nothing to see. The two lines carry the same sentence: one in the
// side panel, one over the map where the panels are in a sheet.
function setOverlay(own, cells = []) {
  s.overlay = own;
  s.view.setHazardCells(cells, own);
  sayOverlay();
}

function overlayState() {
  const own = s.overlay;
  if (!s.anyClass) return { say: null }; // every class switched off by the reader: each button shows it
  if (s.view.embedded) {
    const st = s.store.get();
    return hostHazardState({ own, refused: st.hazardRefused, viewer: st.viewerPresent === true, 
      // A host that lists hazardNotes draws what this tab sends whatever the layer says; an older one does not.
      layerOn: Boolean(st.layers?.hazards) || st.hazardNotesByHost === true });
  }
  if (own?.status !== 'failed' && (s.view.webgl === false || s.glLost)) return { say: 'failed', why: 'This browser cannot draw the terrain (no WebGL)' };
  return hostHazardState({ own, viewer: true });
}

function sayOverlay() {
  if (!s?.view) return;
  const state = overlayState();
  const over = [state.say && HAZARD_SAY[state.say], !s.coverage.all && s.coverage.count].filter(Boolean).join(' ');
  for (const [node, words] of [[s.dom.say, hazardWords(state)], [s.dom.sayOver, over]]) {
    node.hidden = !words;
    if (node.textContent !== words) node.textContent = words;
  }
}

function overlayFailed(err) {
  console.warn('Hazard overlay could not be computed.', err);
  for (const c of OVERLAY_CLASSES) s.dom.counts[c.id].textContent = 'not computed';
  s.samples = null; // the class buttons have nothing to switch
  setOverlay({ status: 'failed', reason: `the cells could not be computed (${err?.message ?? err})` });
}

// ---------- side panel ----------

// Drawn as the area is on the map: a flat fill and the outline of its level. Fall has three.
const swatch = (id) => el('span', { class: 'hz-swatches', 'aria-hidden': 'true' }, (id === 'fall' ? [3, 2, 1] : [1]).map((v) => el('span', { class: `hz-swatch hz-swatch--${outlineFor(classLevel(id, v))}` })));
// HAZARD_KEY word for word, with each outline drawn before its name.
const outlineKey = () => el('p', { class: 'fine hz-outline' }, HAZARD_KEY.split(/(?=\b(?:solid|dashed|dotted)\b)/).map((t) => {
  const kind = t.match(/^(solid|dashed|dotted)\b/)?.[1];
  return el('span', {}, kind && el('span', { class: `hz-swatch hz-swatch--${kind}`, 'aria-hidden': 'true' }), t);
}));

function classDescription(c, P) {
  if (c.id === 'avalanche') return `Ground slope within ${P.releaseMinDeg}\u2013${P.releaseMaxDeg}\u00b0. A slope-angle band only.`;
  if (c.id === 'runout') return `A single-path trace from a ${P.releaseMinDeg}\u2013${P.releaseMaxDeg}\u00b0 cell passes through (alpha cut-off ${P.alphaMinDeg}\u00b0).`;
  if (c.id === 'fall') return `Steep ground at or within ${Math.round(P.fallSearchKm * 1000)} m. Outline: solid very high, dashed high, dotted moderate.`;
  return `Aspect within ${P.leeHalfWidthDeg}\u00b0 of downwind for the wind direction set below.`;
}

function buildSidePanel() {
  const { core, route, peak, terrain } = s;
  const H = core.hazard;
  const how = fold('How this is worked out');
  const limits = terrain ? H.limitsFor(terrain) : H.LIMITS;
  // The basis names the grid in hand: 30 m terrain, or a finer grid averaged to 30 m cells.
  how.region.append(el('p', { class: 'hz-basis__text' }, limits.basis));

  const well = el('div', { class: 'glass-well-thick hz-well' },
    el('div', { class: 'hz-kindhead' }, el('h2', { class: 'ptitle' }, 'Terrain'), el('span', { class: 'fine' }, 'does not change daily')));
  s.dom.say = el('p', { class: 'hz-say', role: 'status', hidden: true });
  s.dom.sayOver = el('p', { class: 'hazard-say glass-plate', 'aria-hidden': 'true', hidden: true });
  // How many sections were not checked, or not along the climbed line, then which and why. Always in view.
  const cover = s.coverage.count && !s.coverage.all ? el('div', { class: 'hz-cover', role: 'note' }, el('p', {}, el('strong', {}, s.coverage.count)), s.coverage.lines.map((l) => el('p', { 'data-group': l.group }, l.text))) : null;
  well.append(s.dom.say, ...(cover ? [cover] : []));
  s.dom.classes = null;
  if (terrain) {
    const fs = el('fieldset', { class: 'hz-classes' }, el('legend', { class: 'sr' }, 'Overlay classes, geometry-derived'));
    s.dom.counts = {};
    s.dom.toggles = {};
    const key = el('dl', { class: 'hz-classkey' });
    for (const c of OVERLAY_CLASSES) {
      s.dom.counts[c.id] = el('span', { class: 'hz-class__count num' }, 'computing\u2026');
      const btn = el('button', {
        type: 'button', class: 'glass-chip hz-toggle', 'aria-pressed': String(s.enabled[c.id]), 'data-class': c.id, title: c.label,
        onClick: () => {
          s.enabled = { ...s.enabled, [c.id]: !s.enabled[c.id] };
          btn.setAttribute('aria-pressed', String(s.enabled[c.id]));
          applyOverlay();
          showWind();
        },
      }, el('span', { class: 'hz-toggle__key', style: { color: c.color } }, swatch(c.id)), el('span', { class: 'hz-toggle__label' }, c.short));
      s.dom.toggles[c.id] = btn;
      fs.append(btn);
      key.append(el('div', { 'data-class': c.id }, el('dt', {}, c.label), el('dd', {}, s.dom.counts[c.id], el('span', {}, classDescription(c, H.PARAMS)))));
    }
    s.dom.classes = fs;
    how.region.append(key, el('p', {},
      `Sampled within ${Math.round(CORRIDOR_HALF_WIDTH_KM * 1000)} m of ${hazardLineText(s.placement) ?? 'the route (no two consecutive waypoints are placed, so nothing is sampled)'}${s.placement.hasGaps ? '; nothing else is sampled next to a waypoint that is not placed' : ''}. A cell shows one class: where several apply, the first one switched on in this list. The table gives every class separately. ${HAZARD_COLOUR}`));
    if (terrain.gapFill) {
      s.dom.filledNote = el('p', { class: 'hz-filled-note', role: 'note' }, '');
      how.region.append(s.dom.filledNote);
    }
    well.append(fs);
  } else {
    well.append(el('div', { class: 'hz-notice', role: 'status' }, el('span', { class: 'nodata' }, 'no data'),
      el('p', { class: 'fine' }, el('strong', {}, 'Terrain overlay unavailable. '), `There is no terrain file for ${peak.name} yet, so no slope, runout, fall or lee indicators are computed and the view shows a schematic of the route. The documented sections come from the route data file and do not depend on terrain.`)));
  }
  how.region.append(el('p', {}, H.LIMITS.use));

  // The wind direction only bears on the lee class, so its control comes with it.
  const windOut = el('output', { class: 'num hz-wind__out', for: 'hz-wind', 'aria-live': 'off' });
  const setOut = () => { windOut.textContent = `${Math.round(s.windFromDeg)}\u00b0 \u00b7 ${compassPoint(s.windFromDeg)}`; };
  setOut();
  const slider = el('input', {
    id: 'hz-wind', class: 'range', type: 'range', min: '0', max: '355', step: '5', value: String(s.windFromDeg),
    'aria-describedby': 'hz-wind-note',
    onInput: (e) => {
      s.windFromDeg = normaliseDeg(Number(e.target.value));
      setOut();
      clearTimeout(s.windTimer);
      s.windTimer = setTimeout(onWindChanged, 140);
    },
  });
  const wind = el('div', { class: 'hz-wind' },
    el('div', { class: 'hz-wind__row' }, el('label', { for: 'hz-wind' }, 'Wind from, for lee loading'), windOut),
    slider,
    el('p', { id: 'hz-wind-note', class: 'fine' },
      `Your input, one direction for the whole route; it starts at ${DEFAULT_WIND_FROM_DEG}\u00b0 as a placeholder and is not a forecast.`));
  const showWind = () => { wind.hidden = !(terrain && s.enabled.lee); };
  showWind();
  s.dom.classHome = well; // where the class buttons live when they are not over the map
  well.append(
    wind,
    terrain?.loadNote ? el('p', { class: 'hz-terrain-note', role: 'status' }, terrain.loadNote) : '',
    terrain ? outlineKey() : '',
    el('p', { class: 'fine hz-basis', role: 'note' }, el('strong', {}, HAZARD_NOTE), ` ${HAZARD_COLOUR} Cannot see ${H.LIMITS.cannotSee.map((c) => c.feature).join(', ')}.`),
    how.button, how.region);

  const conditions = el('div', { class: 'glass-well-thick hz-well hz-conditions' },
    el('div', { class: 'hz-kindhead' }, el('h2', { class: 'ptitle' }, 'Conditions'), el('span', { class: 'fine' }, 'dated')),
    el('p', { class: 'hz-conditions__none' }, 'No dated conditions are loaded.'),
    el('p', { class: 'fine hz-conditions__why' }, 'No snow, avalanche or icefall report for any date is held in this tool.'));
  s.dom.conditions = conditions;
  s.dom.terrainWell = well;

  // Point readout: opens when a point is chosen.
  s.dom.inspector = el('div', { class: 'hz-inspect', 'aria-live': 'polite' });
  s.dom.inspectWrap = el('section', { class: 'hz-inspect-wrap', 'aria-label': 'Point readout', hidden: true },
    el('div', { class: 'glass-well-thick hz-well scroll' }, s.dom.inspector));
  s.dom.hint = el('p', { class: 'fine hz-hint' }, 'Press a waypoint or the ground to read it.');
  well.append(s.dom.hint);

  return el('aside', { class: 'hz-side', 'aria-label': `Hazard review, ${peak.name}, ${route.name}` }, well, conditions);
}

function onWindChanged() {
  if (!s || !s.terrain) return;
  try {
    computeDerived();
    applyOverlay();
  } catch (err) { overlayFailed(err); }
  renderTable();
  s.view.setWind?.({ fromDeg: s.windFromDeg, label: 'Lee-loading input: wind' });
  if (s.inspected) inspect(s.inspected);
}

function row(k, v, note) {
  return el('div', { class: 'hz-kv' }, el('dt', {}, k), el('dd', {}, el('span', { class: 'hz-kv__v' }, v), note && el('span', { class: 'hz-kv__note' }, note)));
}

// What the range beside one measured height is; filled ground says its own in the next row.
function heightWhy(h) {
  const why = h.gapFill?.mode === 'mask' && !h.gapFill.heightFilled ? s.core.terrain.terrainWording(s.terrain).heightNote : null;
  return why ? ` \u00b7 ${why}` : '';
}

function renderInspector(h, title, status = null) {
  const box = clear(s.dom.inspector);
  s.dom.inspectWrap.hidden = !h;
  s.left.classList.toggle('has-point', Boolean(h));
  s.dom.hint.hidden = Boolean(h);
  if (!h) return;
  box.append(el('div', { class: 'hz-inspect__head' }, el('h3', { class: 'hz-inspect__title' }, title),
    el('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Close the point readout', onClick: () => { s.inspected = null; renderInspector(null); s.root.querySelector('canvas')?.focus({ preventScroll: true }); } }, icon('close', 16))));
  if (status) box.append(el('p', { class: 'fine hz-inspect__status' }, status));
  if (!h.inBounds) { box.append(el('p', { class: 'fine' }, el('span', { class: 'nodata' }, 'no data'), ' ', h.note)); return; }
  const fc = h.fallConsequence, ro = h.runout, wl = h.windLoading;
  box.append(
    el('dl', { class: 'hz-dl' },
      row('Elevation (DEM)', `${fmtNum(h.elevM)} m`, h.elevRangeM && `range ${fmtRange(h.elevRangeM.min, h.elevRangeM.max, 'm')}${heightWhy(h)}`),
      // Finer terrain only. With the fill mask: what the nodes within reach of this point are.
      // Without it: a block at or beside the point holds nodes filled from the 30 m model.
      h.gapFill?.mode === 'mask' && h.gapFill.heightFilled && row('Height here', 'filled terrain', h.gapFill.heightLabel),
      h.gapFill?.mode === 'mask' && h.gapFill.note && row(h.gapFill.join ? 'Join step' : 'Filled terrain',
        h.gapFill.join ? 'left out of section figures' : `${fmtNum(h.gapFill.filledNodes)} of ${fmtNum(h.gapFill.nodes)} nodes in reach`, h.gapFill.note),
      h.gapFill?.mode === 'mask' && !h.gapFill.note && row('Terrain here', 'measured', `every grid node within ${Math.round(h.gapFill.reachKm * 1000)} m of this point is measured 8 m data`),
      h.gapFill?.mode !== 'mask' && h.gapFill?.note && row('Filled terrain', `up to ${sharePct(h.gapFill.nearShare)}`, `of the terrain in the blocks within ${Math.round(h.gapFill.reachKm * 1000)} m of this point is filled from the 30 m model, where the finer data has gaps. The fill mask is not in use, so which nodes are filled is not known. A filled patch can meet the finer data at a step that is not on the mountain, so the slope, fall and runout figures here may come from such a step`),
      row('Ground slope', deg(h.slopeDeg), `range ${fmtRange(h.slopeDegRange.min, h.slopeDegRange.max)}\u00b0 across the cell${h.slopeGrid?.averaged ? ` of ${h.slopeGrid.words}` : ''}${h.aspectDeg === null ? '' : ` \u00b7 faces ${compassPoint(h.aspectDeg)}`}`),
      row('Avalanche slope band', h.avalancheSlope.class.replaceAll('-', ' '),
        `band ${h.avalancheSlope.bandDeg.min}\u2013${h.avalancheSlope.bandDeg.max}\u00b0${h.avalancheSlope.rangeTouchesBand && !h.avalancheSlope.inReleaseBand ? ' \u00b7 the slope range touches the band' : ''}`),
      row('Runout', ro.class.replaceAll('-', ' '),
        ro.exposed ? `${fmtNum(ro.releaseTracesThrough)} traces \u00b7 largest drop from a release cell ${fmtNum(ro.maxReleaseDropM)} m (single-path trace)` : 'real flows spread and can run further'),
      row('Fall consequence', FALL_WORDS[fc.class] ?? fc.class,
        fc.class === 'not-indicated'
          ? `nothing steep found within ${Math.round(fc.searchRadiusKm * 1000)} m; not a statement that a fall is harmless`
          : `drop below ${fmtRange(fc.dropBelowM.min, fc.dropBelowM.max, 'm')}${fc.dropTruncated ? ' (trace cut short)' : ''}`),
      row('Wind loading', wl.class.replaceAll('-', ' '),
        wl.angleFromLeeDeg === null ? wl.note : `${deg(wl.angleFromLeeDeg)} from the lee direction for wind from ${deg(wl.windFromDeg)}`)));
}

function inspect(point) {
  if (!s.terrain) return;
  s.inspected = point;
  const h = s.core.hazard.terrainHazardAt(s.terrain, point.xKm, point.yKm, { windFromDeg: s.windFromDeg });
  renderInspector(h, point.title, point.status);
  if (layout() === 'phone' && s.sheet.height === 'low') s.sheet.set('half');
}

// ---------- table ----------

function hazardList(hazards) {
  if (!hazards.length) return el('span', { class: 'hz-nsv' }, NO_HAZARD_RECORDED);
  return el('ul', { class: 'hz-hazards' }, hazards.map((h) => el('li', {},
    el('span', { class: 'hz-hazards__type' }, h.type),
    el('span', { class: `hz-sev hz-sev--${h.severity}` },
      el('span', { class: 'hz-sev__pips', 'aria-hidden': 'true' }, '\u25a0'.repeat(h.severity) + '\u25a1'.repeat(3 - h.severity)),
      severityText(h.severity)),
    h.note && el('span', { class: 'hz-hazards__note' }, h.note))));
}

const LINE_WORDS = {
  mapped: 'the mapped route line',
  mixed: 'the mapped route line in part, and a straight line between waypoints elsewhere, which is not the route',
  straight: 'a straight line between waypoints, not the route',
};
function derivedCell(entry) {
  const none = (text) => el('p', { class: 'fine' }, el('span', { class: 'nodata' }, 'no data'), ' ', text);
  const left = notCheckedWord(entry);
  if (left) return el('p', { class: 'fine' }, el('span', { class: 'nodata' }, left), ' ', entry.terrainDerived?.note ?? '');
  if (!s.terrain) return none('Not computed: no terrain for this peak');
  const d = entry.terrainDerived;
  if (!d) return s.along ? none('Not computed for this section') : el('span', { class: 'fine' }, 'Computing\u2026');
  if (!d.resolved || !d.samples) return none(d.note ?? 'No samples inside the terrain for this section');
  const fc = d.fallConsequence, wl = d.windLoading, P = s.core.hazard.PARAMS;
  const blind = entry.documented.notVisibleInTerrain;
  const fs = d.fillSamples;
  // Finer terrain with a fill mask: how much of the line is filled, and what was left out at join steps.
  const fillRow = d.gapFill && (d.gapFill.mode === 'mask'
    ? (d.gapFill.crossesFilled || fs?.filledNearby
      ? row('Filled terrain', `${fmtNum(d.gapFill.filledKm, 2)} km of ${fmtNum(d.gapFill.totalKm, 2)} km`,
        `of the line is on terrain that is not measured 8 m data; heights there carry the 30 m model\u2019s allowance. ${fmtNum(fs?.filledNearby ?? 0)} of ${fmtNum(fs?.sampled ?? 0)} samples have filled terrain within reach of their figures${fs?.leftOutAtJoins ? `, and ${fmtNum(fs.leftOutAtJoins)} of those sit at a join step and are left out of the figures above` : ''}`)
      : row('Filled terrain', 'none', 'every sample of this section is on measured 8 m data'))
    : (d.gapFill.crossesFilled && row('Filled terrain', `${fmtNum(d.gapFill.filledKm, 2)} km of ${fmtNum(d.gapFill.totalKm, 2)} km`,
      `of the line is in blocks where up to ${sharePct(d.gapFill.maxShare)} of the terrain is filled from the 30 m model. Filled terrain is beside the line: slope, fall and runout figures for this section may include steps at filled patches that are not on the mountain`)));
  // Every sample of the section sits at a join step: there is nothing to give figures from.
  if (!d.slopeDeg || !fc) {
    return el('dl', { class: 'hz-dl hz-dl--cell' },
      row('Geometry figures', 'not given', `all ${fmtNum(d.samples)} samples of this section sit where filled and measured terrain meet at a height step the slope does not explain, so no slope, runout or fall figure is given for it`),
      fillRow,
      blind.length > 0 && row('Not visible to this layer', blind.join(', ')));
  }
  return el('dl', { class: 'hz-dl hz-dl--cell' },
    row('Ground slope', `${fmtRange(d.slopeDeg.min, d.slopeDeg.max)}\u00b0`, `mean ${deg(d.slopeDeg.mean)} \u00b7 ${fmtNum(fs?.counted ?? d.samples)} samples over ${fmtNum(d.distanceKm, 1)} km${fs?.leftOutAtJoins ? ` (${fmtNum(fs.leftOutAtJoins)} more left out at join steps)` : ''}`),
    row(`In ${P.releaseMinDeg}\u2013${P.releaseMaxDeg}\u00b0 band`, shareText(d.avalancheSlope.fractionInReleaseBand), 'of samples'),
    row('Beneath a release slope', shareText(d.runout.fractionExposed), 'of samples (single-path trace)'),
    row('Fall consequence', FALL_WORDS[fc.worstClass] ?? fc.worstClass,
      fc.worstClass === 'not-indicated'
        ? 'highest class on the line; nothing steep found nearby, not a statement that a fall is harmless'
        : `highest class on the line \u00b7 drop below ${fmtRange(fc.largestDropBelowM.min, fc.largestDropBelowM.max, 'm')}${fc.dropTruncated ? ' (trace cut short)' : ''}`),
    row(`Lee to wind from ${deg(wl.windFromDeg)}`, shareText(wl.fractionLee), `cross ${shareText(wl.fractionCross)} \u00b7 windward ${shareText(wl.fractionWindward)}`),
    row('Sampled along', LINE_WORDS[d.line] ?? LINE_WORDS.straight, d.lineJoins),
    fillRow,
    blind.length > 0 && row('Not visible to this layer', blind.join(', ')));
}

// 'not checked' where a waypoint that is not placed is the reason; null where there is another, or none.
function notCheckedWord(entry) {
  const q = s.terrain ? s.coverage.sections[s.merged.sections.indexOf(entry)] : null;
  return q?.group === 'notChecked' ? (q.part ? 'checked in part' : 'not checked') : null;
}

// The three shares and classes the compact table gives per section, or null where there are none.
function derivedBrief(entry) {
  const d = entry.terrainDerived;
  if (!s.along) return s.terrain ? 'pending' : null;
  if (!d?.resolved || !d.samples || !d.slopeDeg || !d.fallConsequence) return null;
  return { band: shareText(d.avalancheSlope.fractionInReleaseBand), runout: shareText(d.runout.fractionExposed), fall: FALL_WORDS[d.fallConsequence.worstClass] ?? d.fallConsequence.worstClass };
}
const hazardBrief = (hazards) => (hazards.length ? hazards.map((h) => `${String(h.type).charAt(0).toUpperCase()}${String(h.type).slice(1)}\u00a0${h.severity ?? '(severity not given)'}`).join(' \u00b7 ') : NO_HAZARD_RECORDED);

function renderTable() {
  const { route } = s;
  const body = clear(s.dom.tbody);
  const list = clear(s.dom.list);
  s.dom.rowButtons = new Map();
  s.dom.listButtons = new Map();
  s.merged.sections.forEach((entry, i) => {
    const sec = route.sections[i];
    const alt = sectionAltRange(route, sec);
    const selected = s.selectedId === sec.id;
    const brief = derivedBrief(entry);
    const bare = [sec.from, sec.to].map((id) => route.waypoints.find((w) => w.id === id)).filter((w) => w && !hasHeight(w));
    const altText = () => (alt ? fmtRange(alt.min, alt.max, 'm') : bare.length ? NO_HEIGHT : NO_SOURCED_VALUE);

    // ----- the short list -----
    const item = el('button', {
      type: 'button', class: 'hz-item', 'aria-pressed': String(selected),
      'aria-label': `Section ${i + 1}, ${sec.name}, ${altText()}. Documented: ${hazardBrief(entry.documented.hazards)}. Show in the terrain view`,
      onClick: () => selectSection(sec.id, { focus: 'list' }),
    }, el('span', { class: 'hz-tag', 'aria-hidden': 'true' }, `S${i + 1}`),
      el('span', { class: 'hz-item__name' }, shortName(sec.name)), el('span', { class: 'hz-item__alt num' }, altText()),
      el('span', { class: 'hz-item__doc' }, hazardBrief(entry.documented.hazards), brief === null && el('span', { class: 'nodata' }, notCheckedWord(entry) ?? 'terrain: no data')));
    s.dom.listButtons.set(sec.id, item);
    list.append(el('li', { class: selected && 'is-selected' }, item));

    // ----- the table: one row of figures, and the whole of them under the row when it is chosen -----
    const btn = el('button', {
      type: 'button', class: 'hz-rowbtn', 'aria-pressed': String(selected), 'aria-expanded': String(selected),
      'aria-label': `Section ${i + 1}, ${sec.name}: show in the terrain view, with every figure`,
      onClick: (e) => { e.stopPropagation(); selectSection(sec.id, { focus: 'table' }); },
    }, el('span', { class: 'hz-tag', 'aria-hidden': 'true' }, `S${i + 1}`), el('span', { class: 'hz-rowbtn__name' }, sec.name));
    s.dom.rowButtons.set(sec.id, btn);
    const missing = () => el('td', { role: 'cell', colspan: '3', class: 'hz-td-nodata', 'data-label': 'Terrain indicators' }, el('span', { class: 'nodata' }, notCheckedWord(entry) ?? 'no data'));
    body.append(
      el('tr', { role: 'row', class: selected && 'is-selected', dataset: { section: sec.id }, onClick: () => selectSection(sec.id, { focus: 'table' }) },
        el('th', { scope: 'row', role: 'rowheader' }, btn),
        el('td', { role: 'cell', class: 'num', 'data-label': 'Altitude, listed', title: bare.length ? `No height given for ${bare.map((w) => shortName(w.name)).join(' and ')}` : null }, bare.length ? NO_VALUE : altText()),
        el('td', { role: 'cell', 'data-label': 'Documented hazards', class: ['hz-doc', !entry.documented.hazards.length && 'hz-nsv'] }, hazardBrief(entry.documented.hazards)),
        brief === null ? missing() : [
          el('td', { role: 'cell', class: 'num hz-td-derived', 'data-label': 'In slope band' }, brief === 'pending' ? '\u2026' : brief.band),
          el('td', { role: 'cell', class: 'num', 'data-label': 'In runout' }, brief === 'pending' ? '\u2026' : brief.runout),
          el('td', { role: 'cell', 'data-label': 'Fall class' }, brief === 'pending' ? '\u2026' : brief.fall)]),
      el('tr', { role: 'row', class: 'hz-more', hidden: !selected, dataset: { more: sec.id } },
        el('td', { role: 'cell', colspan: '6' }, el('div', { class: 'hz-more__cols' },
          el('div', {}, el('h4', {}, `Documented \u00b7 ${hazardSourcing(s.route).label.toLowerCase()}`), hazardList(entry.documented.hazards),
            el('dl', { class: 'hz-dl' },
              row('Hours up', valueOrNsv(hoursText(sec.hoursUp))), row('Hours down', valueOrNsv(hoursText(sec.hoursDown))),
              row('Fixed rope', valueOrNsv(fixedRopeText(entry.documented.fixedRope))))),
          el('div', {}, el('h4', {}, 'Terrain indicators, geometry-derived'), derivedCell(entry))))));
  });
}

// "30 m terrain", or "16 m terrain averaged to 30 m cells" on a finer grid (core/hazard.js).
function hazardGridWords(terrain) {
  const H = s.core.hazard, T = s.core.terrain;
  const sg = H.slopeGridFor(terrain);
  const own = T.terrainWording(terrain).terrainShort;
  return sg.averaged ? `${own} averaged to ${T.terrainWording(sg.grid).grid} cells` : own;
}

function valueOrNsv(text) {
  return text === NO_SOURCED_VALUE ? el('span', { class: 'hz-nsv' }, text) : text;
}

function buildTablePanel() {
  const { route, core } = s;
  s.dom.tbody = el('tbody', { role: 'rowgroup' });
  const th = (text, cls) => el('th', { scope: 'col', role: 'columnheader', class: cls }, text);
  const note = fold('How to read this table',
    el('p', { id: 'hz-table-note' },
      s.merged.note, ' Severity 1\u20133 is an editorial ordinal reading of the source wording, not a probability. ',
      `\u201c${NO_HAZARD_RECORDED}\u201d means the route data lists no hazard for the section; it says nothing about the ground. \u201c${NO_SOURCED_VALUE}\u201d means the route data holds null for that field. Slope band and runout are shares of the samples along the line. Select a section to move the terrain view to it and open every figure.`),
    el('p', {}, `Origin of documented values: route data file, from research notes. ${hazardSourcing(route).text} `, core.hazard.FLAGS[3]));
  const table = el('table', { class: 't hz-table', role: 'table', 'aria-describedby': 'hz-table-note' },
    el('caption', { class: 'sr' }, `Sections of ${route.name}: documented values from the route data file beside geometry-derived terrain indicators`),
    el('colgroup', {}, ['28%', '16%', '22%', '11%', '10%', '13%'].map((w) => el('col', { style: { width: w } }))),
    el('thead', { role: 'rowgroup' },
      el('tr', { role: 'row', class: 'hz-table__groups' },
        el('th', { scope: 'colgroup', role: 'columnheader', colspan: '3' }, 'Documented \u00b7 route data file, ', el('span', { class: 'text-accent' }, hazardSourcing(route).label.toLowerCase())),
        el('th', { scope: 'colgroup', role: 'columnheader', colspan: '3', class: 'hz-td-derived' }, `Geometry-derived \u00b7 ${s.terrain ? hazardGridWords(s.terrain) : 'no terrain'}`)),
      el('tr', { role: 'row' },
        th('Section'), th('Altitude, listed'), th('Hazards, severity 1\u20133'), th('In slope band', 'hz-td-derived'), th('In runout'), th('Fall class'))),
    s.dom.tbody);
  return el('div', { class: 'glass-well-thick hz-well hz-tablepanel' },
    el('div', { class: 'hz-tablewrap' }, table), note.button, note.region);
}

// ---------- profile ----------

function drawProfile() {
  const host = s.dom.profile;
  if (!host) return;
  if (!host.clientWidth) return; // the panel is closed; drawn when it opens
  const width = Math.max(280, Math.floor(host.clientWidth));
  if (width === s.profileWidth && !s.profileDirty) return;
  s.profileWidth = width;
  s.profileDirty = false;
  const narrow = width < 560;
  // With terrain: the waypoints on the profiled stretches. Without: every listed altitude by chord distance.
  const listed = s.profile ? listedOnProfile(s.profile) : (s.terrain ? [] : listedProfile(s.poly));
  const samples = s.profile?.samples ?? [];
  const g = profileGeometry({ samples, listed, width, elevH: narrow ? 120 : 112, slopeH: narrow ? 56 : 52, padL: 46 });
  const marks = samples.length
    ? sectionMarks(samples, s.profile.polyline, s.route.sections.filter((sec) => sectionPath(s.placement, sec))).map((mk) => ({ ...mk, number: s.route.sections.findIndex((sec) => sec.id === mk.id) + 1 }))
    : s.route.sections.map((sec, i) => {
      const a = listed.find((p) => p.id === sec.from), b = listed.find((p) => p.id === sec.to);
      return { id: sec.id, name: sec.name, number: i + 1, startKm: a && b ? Math.min(a.distKm, b.distKm) : null, endKm: a && b ? Math.max(a.distKm, b.distKm) : null };
    });
  const P = s.core.hazard.PARAMS;
  const bottom = g.hasSlope ? g.slopeTop + g.slopeH : g.padT + g.elevH;
  const root = svg('svg', {
    class: 'hz-profile__svg', viewBox: `0 0 ${width} ${g.height}`, width, height: g.height, role: 'img',
    'aria-label': samples.length
      ? `Elevation and ground slope along ${fmtNum(s.profile.totalDistKm, 1)} km of ${s.core.routes.sampledLineText(s.placement)}${s.profile.stretches.length > 1 ? `, in ${s.profile.stretches.length} separate stretches with a break between them` : ''}, with ${marks.length} sections marked. DEM elevation is drawn with its allowance band; listed waypoint altitudes are marked for comparison.`
      : `Listed waypoint altitudes along the ${fmtNum(g.totalKm, 1)} km route line, with ${marks.length} sections marked. No terrain profile is available for this peak.`,
  });

  // Missing data is hatched and named, never left as an empty stretch.
  root.append(svg('defs', {}, svg('pattern', { id: 'hz-nodata', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' },
    svg('line', { x1: 0, y1: 0, x2: 0, y2: 6, stroke: '#CDD6DF', 'stroke-width': 1.6 }))));
  for (const m of marks) {
    if (m.startKm === null) continue;
    const xa = g.x(m.startKm), xb = g.x(m.endKm), sel = m.id === s.selectedId;
    root.append(
      svg('rect', { x: xa, y: g.padT, width: Math.max(0, xb - xa), height: bottom - g.padT, class: ['hz-pf__sec', m.number % 2 ? 'is-odd' : null, sel && 'is-selected'] }),
      svg('line', { x1: xa, x2: xa, y1: g.padT - 4, y2: bottom, class: 'hz-pf__secline' }));
    if (xb - xa >= 20 || sel) {
      root.append(svg('text', { x: (xa + xb) / 2, y: g.padT - 5, 'text-anchor': 'middle', class: ['hz-pf__text', 'hz-pf__secnum', sel && 'is-selected'] }, `S${m.number}`));
    }
  }
  // A break between two stretches: the ground between them is not profiled.
  for (const km of s.profile?.breaksKm ?? []) {
    root.append(
      svg('rect', { x: g.x(km) - 8, y: g.padT, width: 16, height: bottom - g.padT, fill: 'url(#hz-nodata)', class: 'hz-pf__break' }),
      svg('text', { x: g.x(km), y: g.padT + 14, 'text-anchor': 'middle', class: 'hz-pf__text hz-pf__breaktext' }, 'no data'));
  }
  for (const v of g.elevTicks) {
    root.append(
      svg('line', { x1: g.padL, x2: width - g.padR, y1: g.yElev(v), y2: g.yElev(v), class: 'hz-pf__grid' }),
      svg('text', { x: g.padL - 6, y: g.yElev(v) + 4, 'text-anchor': 'end', class: 'hz-pf__text' }, fmtNum(v)));
  }
  root.append(svg('text', { x: 0, y: 10, class: 'hz-pf__text' }, 'm'));
  if (g.elevBandPath) root.append(svg('path', { d: g.elevBandPath, class: 'hz-pf__band' }));
  if (g.elevPath) root.append(svg('path', { d: g.elevPath, class: 'hz-pf__elev' }));
  if (!samples.length && g.listedPath) root.append(svg('path', { d: g.listedPath, class: 'hz-pf__listedline' }));
  let lastLabelX = -Infinity;
  for (const p of listed) {
    if (!Number.isFinite(p.altM)) continue; // no height given: named in the list of waypoints, not drawn at one
    const px = g.x(p.distKm), py = g.yElev(p.altM);
    if (p.altMaxM > p.altMinM) root.append(svg('line', { x1: px, x2: px, y1: g.yElev(p.altMaxM), y2: g.yElev(p.altMinM), class: 'hz-pf__whisker' }));
    root.append(svg('circle', { cx: px, cy: py, r: 4, class: 'hz-pf__listed' }, svg('title', {}, `${p.name}: listed ${fmtRange(p.altMinM, p.altMaxM, 'm')}`)));
    const text = shortName(p.name).replace(/^.*Base Camp.*$/i, 'BC');
    const w = text.length * 6.4;
    if (!narrow && px - lastLabelX > w + 10 && px - w - 8 > g.padL) {
      // Near the top edge the label drops below the point, clear of the section numbers.
      root.append(svg('text', { x: px - 8, y: py - 8 < g.padT + 12 ? py + 16 : py - 8, 'text-anchor': 'end', class: 'hz-pf__text hz-pf__wp' }, text));
      lastLabelX = px;
    }
  }
  if (g.hasSlope) {
    const y0 = g.ySlope(P.releaseMaxDeg), y1 = g.ySlope(P.releaseMinDeg);
    root.append(
      svg('rect', { x: g.padL, y: y0, width: g.plotW, height: y1 - y0, class: 'hz-pf__relband' }),
      svg('line', { x1: g.padL, x2: width - g.padR, y1: y0, y2: y0, class: 'hz-pf__relline' }),
      svg('line', { x1: g.padL, x2: width - g.padR, y1: y1, y2: y1, class: 'hz-pf__relline' }),
      svg('line', { x1: g.padL, x2: width - g.padR, y1: g.ySlope(0), y2: g.ySlope(0), class: 'hz-pf__grid' }));
    for (const v of [0, P.releaseMinDeg, P.releaseMaxDeg, g.slopeMaxDeg]) {
      root.append(svg('text', { x: g.padL - 6, y: g.ySlope(v) + 4, 'text-anchor': 'end', class: 'hz-pf__text' }, `${v}\u00b0`));
    }
    root.append(
      svg('path', { d: g.slopePath, class: 'hz-pf__slope' }),
      // A bar along the foot of the chart where the slope is worked out with filled terrain.
      ...g.slopeFilledSpans.map(([a, b]) => svg('rect', { x: a, y: g.ySlope(0) - 3, width: b - a, height: 3, fill: '#FFD166', 'data-slope-filled': '' })),
      svg('text', { x: g.padL + 6, y: y0 + 12, class: 'hz-pf__text hz-pf__reltext' }, `${P.releaseMinDeg}\u2013${P.releaseMaxDeg}\u00b0 band`));
  }
  for (const v of g.distTicks) {
    root.append(
      svg('line', { x1: g.x(v), x2: g.x(v), y1: bottom, y2: bottom + 4, class: 'hz-pf__tick' }),
      svg('text', { x: g.x(v), y: bottom + 16, 'text-anchor': v === 0 ? 'start' : 'middle', class: 'hz-pf__text' }, v === 0 ? '0 km' : fmtNum(v, v % 1 ? 1 : 0)));
  }
  fill(host, root);
}

function buildProfilePanel() {
  const { terrain, core } = s;
  s.dom.profile = el('div', { class: 'hz-profile' });
  s.dom.profileFacts = el('p', { class: 'fine' });
  s.dom.profileMissing = el('p', { class: 'fine hz-profile__missing', hidden: true });
  const legend = el('ul', { class: 'hz-legend' },
    terrain && el('li', {}, el('span', { class: 'hz-key hz-key--elev', 'aria-hidden': 'true' }), 'Model elevation and its allowance'),
    el('li', {}, el('span', { class: 'hz-key hz-key--listed', 'aria-hidden': 'true' }), 'Listed altitude and its sourced spread'),
    terrain && el('li', {}, el('span', { class: 'hz-key hz-key--slope', 'aria-hidden': 'true' }), `Ground slope, averaged over ${core.terrain.terrainWording(terrain).slopeBaseline}${terrain.gapFill?.mode === 'mask' ? '; a yellow bar under it marks slope worked out with filled terrain' : ''}`));
  const how = fold('How this is worked out', s.dom.profileFacts,
    terrain
      ? limitsDetails('Limits of the terrain profile', [...core.terrain.flagsFor(terrain), ...core.terrain.FLAGS, ...terrain.credits.map((c) => `${c.label}: ${c.text}.`)])
      : el('p', {}, 'Points are the altitudes listed in the route data, joined by straight lines for reading only; the ground between them is not known here. Distances are straight lines between the listed waypoint positions.'));
  return el('section', { class: 'glass-well-thick hz-well hz-profilepanel', 'aria-labelledby': 'hz-profile-h' },
    el('div', { class: 'hz-profile__head' },
      el('h3', { id: 'hz-profile-h', class: 'hz-h3' }, terrain ? 'Elevation and slope' : 'Altitude, route data only'),
      el('span', { class: 'fine' }, terrain ? `${profileHead()} \u00b7 ${core.terrain.terrainWording(terrain).terrainShort}` : 'No terrain profile. Listed altitudes along the route line')),
    s.dom.profileMissing,
    s.dom.profile,
    legend, how.button, how.region);
}

// The panel's label names what the profile runs along: the mapped line, straight lines, or both.
function profileHead() {
  const kinds = new Set(s.placement.legs.map((l) => l.kind));
  return kinds.has('mapped') ? (kinds.has('chord') ? 'Profile along the mapped line and straight lines between waypoints' : 'Profile along the mapped route line')
    : 'Profile along straight lines between waypoints, not the route';
}

function renderProfileFacts() {
  const node = s.dom.profileFacts;
  if (!s.terrain) {
    const len = s.core.routes.routeLengthKm(s.route, s.peak);
    fill(node, `Chord length at least ${fmtNum(len.horizontalKm, 1)} km (lower bound: ${len.uncertainty}).`);
    return;
  }
  if (!s.profile) { fill(node, 'Computing the profile\u2026'); return; }
  const p = s.profile, u = p.elevUncertainty, terrain = s.terrain;
  // What the profile leaves out stays in view; how the rest is worked out opens on a tap.
  s.dom.profileMissing.hidden = !p.missing.length;
  if (p.missing.length) fill(s.dom.profileMissing, el('span', { class: 'nodata' }, 'no data'), ' ', p.missing.join(' '));
  if (!p.stretches.length) {
    fill(node, el('strong', {}, 'No profile: '), `no two consecutive waypoints of this route are placed on the terrain, so there is nothing to profile. ${p.missing.join(' ')}`);
    return;
  }
  const names = p.stretches.map((t) => `${shortName(t.fromName)} to ${shortName(t.toName)} (${fmtNum(t.lengthKm, 1)} km)`);
  // Which part of the route the profile covers, and which it leaves out and why.
  const cover = p.missing.length
    ? [el('strong', {}, `The profile covers ${names.join(' and ')} only. `), el('span', { class: 'hz-profile__missing' }, `Missing: ${p.missing.join(' ')} `)]
    : [];
  fill(node,
    ...cover,
    `${fmtNum(p.totalDistKm, 1)} km of ${s.core.routes.sampledLineText(s.placement)}, sampled every ${fmtNum(p.stepKm * 1000)} m`,
    p.outOfBounds ? `, ${fmtNum(p.outOfBounds)} samples outside the terrain (gaps in the line)` : '',
    u ? `. Elevation allowance \u00b1${fmtNum(u.plusMinusM)} m (${u.basis}; not a confidence interval)` : '',
    // Finer terrain only: how much of the line lies in blocks filled from the 30 m model.
    p.gapFill?.crossesFilled
      ? (p.gapFill.mode === 'mask'
        ? `. ${fmtNum(p.gapFill.filledKm, 2)} km of the line is on terrain that is not measured 8 m data (filled from the 30 m model, or altered); the allowance there is \u00b1${fmtNum(p.elevAllowanceMaxM)} m. The other ${fmtNum(p.gapFill.measuredKm, 2)} km is measured`
        : `. ${fmtNum(p.gapFill.filledKm, 2)} km of the line is in blocks that hold terrain filled from the 30 m model, where the finer data has gaps (the most filled block on the line is ${sharePct(p.gapFill.maxShare)} filled${p.gapFill.crossesNotable ? `; ${fmtNum(p.gapFill.notableKm, 2)} km is in blocks at or above ${Math.round(terrain.gapFill.notableShare * 100)}%` : ''}). The fill mask is not in use, so which nodes are filled is not known and the allowance there is \u00b1${fmtNum(p.elevAllowanceMaxM)} m`)
      : (p.gapFill ? (p.gapFill.mode === 'mask' ? '. Every sample of the line is on measured 8 m data' : '. No part of the line is in a block that holds terrain filled from the 30 m model') : ''),
    p.gapFill?.slopeFilledSamples ? `. The slope at ${fmtNum(p.gapFill.slopeFilledSamples)} of ${fmtNum(p.samples.filter((q) => q.elevM !== null).length)} samples is worked out with filled terrain beside the sample` : '',
    // Ranges from core/terrain, never the single sums: the sums move with DEM noise and step size.
    p.ascentRangeM && p.descentRangeM
      ? `. Ascent along what was sampled ${fmtRange(p.ascentRangeM.min, p.ascentRangeM.max, 'm')}, descent ${fmtRange(p.descentRangeM.min, p.descentRangeM.max, 'm')}: the spread the elevation allowance gives, indicative and not a confidence bound`
      : '. Ascent and descent along these legs cannot be given: no two neighbouring samples have terrain data',
    '. The climbed line can differ from these legs by hundreds of metres.');
}

// ---------- limits ----------

function buildLimitsRow() {
  const { core, route, terrain } = s;
  const H = core.hazard;
  const b = H.LIMITS.bulletin;
  const limits = terrain ? H.limitsFor(terrain) : H.LIMITS;
  const hazardLimits = el('section', { class: 'glass-well-thick hz-well', 'aria-labelledby': 'hz-limits-h' },
    el('h3', { id: 'hz-limits-h', class: 'hz-h3' }, 'What the geometry layer cannot tell you'),
    el('p', { class: 'fine' }, limits.basis),
    el('dl', { class: 'hz-cannot' }, limits.cannotSee.map((c) => el('div', {}, el('dt', {}, c.feature), el('dd', {}, c.why)))),
    limitsDetails('Further limits', limits.other),
    el('p', { class: 'fine' }, `Unconfirmed: \u201c${b.quote}\u201d. ${b.caveat}`),
    limitsDetails('Unsourced parameters and flags', H.FLAGS));
  // Two context figures on the concept board (share of deaths on summit day, helicopter rescue
  // ceiling) have no sourced value in the route data, so they are named as absent, not shown.
  const notShown = el('p', { class: 'fine' },
    'Not shown here: a share of deaths on summit day and a helicopter rescue ceiling. The route data file holds no sourced value for either, so this view gives no figure and no rescue information.');
  const routeFlags = el('section', { class: 'glass-well-thick hz-well', 'aria-labelledby': 'hz-flags-h' },
    el('h3', { id: 'hz-flags-h', class: 'hz-h3' }, `${route.flags.length} flags on this route file`),
    el('ul', { class: 'hz-flags' }, route.flags.map((f) => {
      const i = f.indexOf(':');
      return i > 0 && i < 48
        ? el('li', {}, el('strong', {}, f.slice(0, i)), f.slice(i))
        : el('li', {}, f);
    })),
    limitsDetails('Dataset-wide caveats', core.routes.FLAGS),
    notShown,
    !terrain && el('p', { class: 'fine' }, 'No terrain file for this peak: every terrain-derived column and the overlay are empty by design, not because nothing was found.'));
  return el('div', { class: 'hz-limitsrow hz-pane scroll' }, hazardLimits, routeFlags);
}

// ---------- the panel at the right: a short list at rest, the table when it is opened ----------

function buildRight() {
  const { route, core } = s;
  s.dom.list = el('ol', { class: 'hz-list glass-well-thick' });
  s.dom.tbody = el('tbody', { role: 'rowgroup' });
  const tablePane = el('div', { class: 'hz-pane scroll' }, buildTablePanel(), buildProfilePanel());
  const limitsPane = buildLimitsRow();
  const wpPane = el('div', { class: 'hz-pane scroll hz-waypoints' }, el('div', { class: 'glass-well-thick hz-well' },
    waypointStatusList(s.placement, { statusLine: core.routes.waypointStatusLine, notes: core.routes.placementNotes(s.placement).slice(1) })));
  wpPane.querySelector('details').open = true;
  const seg = segments([
    { id: 'table', label: 'Table', pane: tablePane }, { id: 'limits', label: 'Limits', pane: limitsPane }, { id: 'waypoints', label: 'Waypoints', pane: wpPane },
  ], { label: 'Section table, limits and waypoints', onChange: () => { if (s) { s.profileDirty = true; drawProfile(); } } });
  s.seg = seg;
  const openBtn = el('button', { type: 'button', class: 'glass-button hz-open', 'aria-expanded': 'false', onClick: () => setTable(true) }, 'Open table');
  const closeBtn = el('button', { type: 'button', class: 'glass-button hz-close', onClick: () => { setTable(false); openBtn.focus({ preventScroll: true }); } }, icon('close', 16), 'Close');
  Object.assign(s.dom, { openBtn, closeBtn });
  const full = el('div', { class: 'hz-full', hidden: true },
    el('div', { class: 'hz-full__bar' }, seg.bar, el('div', { class: 'glass-well-thick hz-full__close' }, closeBtn)), tablePane, limitsPane, wpPane);
  s.dom.full = full;
  // What the route file itself says about how far these hazards were checked.
  const sourcing = hazardSourcing(route), sourced = fold('What was checked', el('p', {}, sourcing.text),
    sourcing.open.length ? el('details', { class: 'limits' }, el('summary', {}, `Listed in the route file as not checked (${sourcing.open.length})`), el('ul', {}, sourcing.open.map((t) => el('li', {}, t)))) : null);
  sourced.button.className = 'iconbtn';
  sourced.button.replaceChildren(icon('info'));
  sourced.button.setAttribute('aria-label', 'What was checked at its source');
  sourced.button.title = 'What was checked at its source';
  const brief = el('div', { class: 'hz-brief' },
    el('div', { class: 'glass-well-thick hz-well hz-brief__head' },
      el('div', { class: 'hz-brief__titles' },
        el('h2', { class: 'ptitle' }, `${route.sections.length} sections`),
        el('span', { class: 'glass-label-safety hz-sourcing', 'data-sourcing': sourcing.level }, sourcing.label)),
      sourced.button, openBtn),
    el('div', { class: 'glass-well-thick hz-well hz-sourced' }, sourced.region),
    el('div', { class: 'hz-brief__scroll scroll' }, s.dom.list),
    el('div', { class: 'glass-well-thick hz-well hz-brief__foot' }, el('p', { class: 'fine' }, 'Severity as listed, 1 to 3. Not combined into a score.')));
  s.dom.brief = brief;
  seg.show('table');
  return el('aside', { class: 'hz-right', 'aria-label': 'Sections of the route' }, brief, full);
}

function setTable(open) {
  if (!s) return;
  s.tableOpen = open;
  s.root.dataset.table = open ? 'open' : 'closed';
  s.dom.full.hidden = !open;
  s.dom.brief.hidden = open && layout() !== 'phone';
  s.dom.openBtn.setAttribute('aria-expanded', String(open));
  s.dom.openBtn.hidden = open;
  if (open) {
    s.profileDirty = true;
    drawProfile();
    if (layout() === 'phone') { s.sheet.set('full'); s.dom.full.scrollIntoView({ block: 'start' }); }
    s.dom.closeBtn.focus({ preventScroll: true });
  }
  frameMap();
  focusMap();
}

// With the table open on a desk the map is a narrow gap: the whole route would be small in it and
// the picture so far out that the terrain model ends in view. It shows the chosen section, or
// the upper part of the route, and the whole route again when the table closes.
function focusMap() {
  if (!s?.view?.setFocus) return;
  const narrow = s.tableOpen && layout() === 'desk';
  if (!narrow && !s.focused) return;
  s.focused = narrow;
  const sec = s.route.sections.find((q) => q.id === s.selectedId);
  if (narrow) s.view.setFocus((sec && sectionPath(s.placement, sec)) || upperRoute(s.placement));
  else { s.view.setFocus(null); if (sec) poseSection(sec); }
}

// The same nodes in every layout: floating shells on a desk, wells inside one sheet on a phone,
// where the class buttons stand over the map.
function arrange() {
  if (!s) return;
  const { root, sheet, strip, left, right, dom } = s;
  const desk = layout() === 'desk';
  for (const n of [dom.side, right, dom.inspectWrap]) n.classList.toggle('glass', desk);
  if (dom.classes) {
    if (layout() === 'phone') root.append(dom.classes); else dom.terrainWell.insertBefore(dom.classes, dom.terrainWell.children[1]);
  }
  if (desk) {
    dom.side.append(dom.terrainWell, dom.conditions);
    left.append(dom.side, dom.inspectWrap);
    root.append(left, right);
    if (strip) root.append(strip);
  } else {
    sheet.head.append(dom.conditions);
    sheet.body.append(dom.inspectWrap, right, dom.side);
    if (strip) sheet.over.append(strip);
    sheet.over.append(dom.sayOver);
  }
  dom.brief.hidden = s.tableOpen && layout() !== 'phone';
}

function frameMap() {
  if (!s?.view) return;
  const bar = document.getElementById('topbar');
  if (layout() === 'desk') s.view.setFurniture?.([s.dom.side, s.right, s.strip, bar]);
  else if (s.sheet.height !== 'full' || layout() === 'side') s.view.setFurniture?.([s.sheet.root, s.strip, layout() === 'phone' ? s.dom.classes : null, bar]);
}

// ---------- selection and terrain view ----------

function sectionMarkers() {
  // Over a raised sheet there is no room for a tag on every section: the list has them, the map keeps the chosen one.
  const few = layout() === 'phone' && s.sheet && s.sheet.height !== 'low';
  const gaps = s.terrain && layout() !== 'phone' ? uncheckedMarks(s.coverage, s.placement, s.terrain) : [];
  return [...gaps, ...s.route.sections.map((sec, i) => {
    if (few && sec.id !== s.selectedId) return null;
    // A section that runs to a waypoint that is not placed has no marker: there is no line to put it on.
    const path = sectionPath(s.placement, sec);
    const mid = path ? sectionMidpoint(path, sec) : null;
    if (!mid) return null;
    const ground = s.terrain ? s.terrain.elevationAt(mid.x, mid.y) : NaN;
    return {
      id: `sec:${sec.id}`, xKm: mid.x, yKm: mid.y, altM: Number.isFinite(ground) ? ground : mid.altM,
      label: `S${i + 1}`, title: `Section ${i + 1}, ${sec.name}`, kind: sec.id === s.selectedId ? 'selected' : 'section',
    };
  }).filter(Boolean)];
}

// Aimed at the middle of what the panels leave clear, not of the whole window.
function poseSection(sec) {
  const path = sectionPath(s.placement, sec);
  const pose = path ? sectionPose(path, sec) : null;
  if (pose) {
    const box = s.dom.map.getBoundingClientRect();
    const insets = s.view.routeInView?.()?.insets ?? null;
    s.view.setCamera(shiftIntoClear(pose, { insets, aspect: box.width / Math.max(1, box.height) }));
  }
  return pose;
}

function selectSection(id, { focus = null } = {}) {
  const idx = s.route.sections.findIndex((sec) => sec.id === id);
  if (idx < 0) return;
  const sec = s.route.sections[idx];
  s.selectedId = id;
  renderTable();
  // The row was rebuilt; keep keyboard focus on the same control.
  if (focus) (focus === 'list' ? s.dom.listButtons : s.dom.rowButtons).get(id)?.focus({ preventScroll: true });
  else (s.tableOpen ? s.dom.rowButtons : s.dom.listButtons).get(id)?.scrollIntoView({ block: 'nearest' });
  s.view.setMarkers(sectionMarkers());
  const pose = s.focused ? sectionPath(s.placement, sec) : poseSection(sec);
  if (s.focused && pose) focusMap();
  s.profileDirty = true;
  drawProfile();
  s.dom.status.textContent = pose
    ? `Terrain view moved to section ${idx + 1}, ${sec.name}.`
    : `Section ${idx + 1}, ${sec.name}, is not shown on the terrain: it runs to a waypoint that is not placed on it.`;
}

function onPick(hit) {
  if (!s) return;
  if (hit.type === 'marker' && String(hit.id).startsWith('gap:')) { selectSection(s.route.sections[Number(String(hit.id).slice(4))]?.id); return; }
  if (hit.type === 'marker' && String(hit.id).startsWith('sec:')) { selectSection(String(hit.id).slice(4)); return; }
  if (hit.type === 'waypoint') {
    const w = s.poly.find((p) => p.id === hit.id);
    const pw = s.placement.waypoints.find((p) => p.id === hit.id);
    inspect({ xKm: hit.xKm, yKm: hit.yKm, title: `At ${shortName(w?.name ?? hit.id)}`, status: pw ? `Camp mark: ${s.core.routes.waypointStatusText(pw)}` : 'Listed position' });
  } else if (hit.type === 'terrain') {
    inspect({ xKm: hit.xKm, yKm: hit.yKm, title: `At ${fromSummitText(hit.xKm, hit.yKm, s.core.routes.summitKm(s.peak))}` });
  }
}

export default {
  id: 'hazards',
  title: 'Hazards',
  mount(container, ctx) {
    ensureCss();
    const st = ctx.store.get();
    if (!st.route || !st.peak) throw new Error('no route is loaded');
    const core = ctx.core;
    s = {
      core, store: ctx.store, anyClass: true, overlay: null, glLost: false, route: st.route, peak: st.peak, terrain: st.terrain ?? null,
      poly: core.routes.routePolylineKm(st.route, st.peak),
      // Which waypoints are placed on this terrain, and the line figures are measured on.
      placement: core.routes.routePlacement(st.route, st.peak, st.terrain ?? null),
      enabled: { avalanche: true, runout: true, fall: false, lee: false },
      windFromDeg: DEFAULT_WIND_FROM_DEG,
      selectedId: null, inspected: null,
      along: null, samples: null, corridor: null, profile: null,
      merged: core.hazard.mergeWithRouteHazards([], st.route.sections),
      dom: {}, view: null, timers: [], windTimer: null, ro: null, offPick: null, profileWidth: 0, profileDirty: true,
    };
    const mine = s;
    s.coverage = hazardCoverage(s.placement, { peakName: s.peak.name });

    s.dom.map = el('div', { class: 'hz-map immersive__map' });
    s.dom.status = el('p', { class: 'sr', role: 'status', 'aria-live': 'polite' });
    s.tableOpen = false;
    s.left = el('div', { class: 'hz-left' });
    s.dom.side = buildSidePanel();
    s.right = buildRight();
    s.sheet = createSheet({ label: 'Hazard panels', onHeight: () => { s?.view?.setMarkers(sectionMarkers()); frameMap(); } });
    s.root = el('section', { class: 'hz immersive', 'aria-label': 'Hazard review', 'data-table': 'closed' }, s.dom.map, s.dom.status, s.sheet.root);
    container.append(s.root);
    renderTable();
    renderProfileFacts();

    s.view = ctx.createTerrainView(s.dom.map, { terrain: s.terrain, route: s.route, peak: s.peak });
    // Local layer choice: this view always shows its overlay and its section markers and
    // leaves the shared layer settings alone.
    s.view.setLayers({ ...st.layers, route: true, camps: true, tracks: true, hazards: true, wind: false });
    s.view.setMarkers(sectionMarkers());
    for (const type of ['webglcontextlost', 'webglcontextrestored']) s.dom.map.addEventListener(type, () => { if (s === mine) { s.glLost = type === 'webglcontextlost'; sayOverlay(); } }, true);
    setOverlay(s.terrain ? { status: 'working' } : { status: 'failed', reason: `there is no terrain model for ${s.peak.name}` });
    s.offStore = ctx.store.subscribe((now, prev) => { if (s === mine && ['viewerPresent', 'hazardRefused', 'hazardNotesByHost', 'layers'].some((k) => now[k] !== prev[k])) sayOverlay(); });
    s.offPick = s.view.onPick(onPick);
    s.strip = creditStrip(s.view.embedded ? null : s.dom.map.querySelector('.tv__caption'), s.terrain,
      { hostNote: s.view.embedded ? 'Terrain is drawn by the 3D host. This page sends it the route and the hazard cells.' : null });
    s.offLayout = onLayout(() => { arrange(); s.profileDirty = true; drawProfile(); requestAnimationFrame(frameMap); });
    arrange();
    frameMap();

    if (typeof ResizeObserver === 'function') {
      s.ro = new ResizeObserver(() => { if (s === mine) drawProfile(); });
      s.ro.observe(s.dom.profile);
    }
    drawProfile();

    if (s.terrain) {
      // The first runout grid takes about a second; let the page paint before starting it. On
      // a finer grid the averaging and the runout trace run in a step of their own, so the
      // work is two shorter blocks with a paint between them instead of one long one.
      s.timers.push(setTimeout(() => {
        if (s !== mine) return;
        try { mine.core.hazard.computeRunout(mine.terrain); } catch (err) { overlayFailed(err); return; }
        s.timers.push(setTimeout(() => {
          if (s !== mine) return;
          try {
            computeDerived();
            applyOverlay();
            renderTable();
            renderProfileFacts();
            s.profileDirty = true;
            drawProfile();
          } catch (err) { overlayFailed(err); }
        }, 30));
      }, 60));
    }
  },
  unmount() {
    if (!s) return;
    const old = s;
    s = null;
    for (const t of old.timers) clearTimeout(t);
    clearTimeout(old.windTimer);
    old.ro?.disconnect();
    old.offLayout?.();
    old.offStore?.();
    try { old.offPick?.(); } catch { /* view already gone */ }
    old.view?.dispose();
    old.root?.remove();
  },
};
