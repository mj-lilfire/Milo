// Weather window view: summit-level wind with model spread, the user's own threshold, candidate
// windows as the core words them, a per-model strip, conditions up the route and apparent summit
// altitude from pressure. It describes model output; it gives no verdict.

import { faultNote } from '../known-faults.js';
import {
  el, svg, clear, fill, label, stat, limitsDetails, bandChartGeometry,
  fmtNum, fmtClock, fmtDay,
} from '../ui.js';
import {
  parseThreshold, nearestIndex, summitWind, windowDisplay, agreementStrip, stripRowSummary,
  CELL_CLASSES, routeProfile, apparentAltitude, licenceItems, forecastParams, loadErrorMessage,
  hasUsableWind, fmtSpan, fmtLocal, dataAttribution,
} from './weather-model.js';
import { NO_HEIGHT } from '../../core/height.js';
import { modelName, limitOf, ownLimit, NO_LIMIT, SAMPLE_LIMIT, stillSample, forecastAge, silentText, narrowText, fewerAt, fewerText, splitWindows, overText, seriesGapText } from './wind-words.js';
import { segments, layout } from '../glass.js';
import { floating, stripFor } from '../float.js';

// Loaded once and awaited so the first paint is styled; a missing stylesheet must not block the view.
const cssReady = new Promise((resolve) => {
  const href = new URL('./weather.css', import.meta.url).href;
  if ([...document.styleSheets].some((s) => s.href === href)) { resolve(); return; }
  const link = el('link', { rel: 'stylesheet', href });
  link.addEventListener('load', resolve);
  link.addEventListener('error', resolve);
  document.head.append(link);
});
await cssReady;

let licenceAcknowledged = false; // the notes are shown before the first call of a session
let uid = 0;

let state = null;

function summitAltM(route, peak) {
  const s = route?.waypoints?.find((w) => w.kind === 'summit');
  return s?.altM?.typical ?? peak?.elevationM ?? null;
}

// Open-Meteo asks for this link beside every place its data is shown.
function attributionLink(series) {
  const a = dataAttribution(series);
  return a ? el('a', { class: 'wx-attribution', href: a.href, target: '_blank', rel: 'noopener noreferrer' }, a.text) : null;
}

const safety = (text, title = null) => el('span', { class: 'glass-label-safety', title }, text);
const sampleLabel = () => safety('Sample data', 'Synthetic values for rehearsal and demonstration; not observations.');
const isSample = (series) => Boolean(series?.sample || series?.meta?.sample);

function niceStep(max) {
  for (const s of [5, 10, 20, 25, 50, 100]) if (max / s <= 6) return s;
  return 200;
}

// ---------- main chart ----------

function drawChart(host, { model, thresholdKmh, limit, nowMs, tz, windows, narrow: fewer }) {
  clear(host);
  const W = Math.max(280, Math.floor(host.clientWidth || 800));
  const narrow = W < 560;
  const H = narrow ? 230 : layout() === 'desk' ? Math.round(Math.min(400, Math.max(230, window.innerHeight - (document.documentElement.dataset.embed === 'overlay' ? 690 : 618)))) : 300;
  const m = { l: 40, r: 10, t: 26, b: 26 };
  const pw = W - m.l - m.r, ph = H - m.t - m.b;
  const { timesMs, stats } = model;
  const top = Math.max(20, ...stats.max.filter(Number.isFinite), thresholdKmh ?? 0) * 1.1;
  const step = niceStep(top);
  const yMax = Math.ceil(top / step) * step;
  const g = bandChartGeometry({
    timesMs, median: stats.median, min: stats.min, max: stats.max, yMax, width: pw, height: ph, padTop: 0, padBottom: 0,
  });
  const t0 = timesMs[0], t1 = timesMs[timesMs.length - 1];
  const hatchId = `wx-hatch-${++uid}`;
  const summary = `Summit-level wind, median of ${model.modelNames.length} model${model.modelNames.length === 1 ? '' : 's'} with the spread between them, `
    + `${fmtLocal(t0, tz.utcOffsetMinutes)} to ${fmtLocal(t1, tz.utcOffsetMinutes)} ${tz.label}. `
    + (thresholdKmh === null ? 'No wind limit set.' : `${limit.Whose} ${fmtNum(thresholdKmh)} km/h; ${windows.length} candidate window${windows.length === 1 ? '' : 's'}, listed below the chart.`) + (fewer ? ` ${fewer}` : '');
  const root = svg('svg', { class: 'wx-chart__svg', width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': summary });
  root.append(svg('defs', {},
    svg('pattern', { id: hatchId, width: 8, height: 8, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' },
      svg('line', { x1: 0, y1: 0, x2: 0, y2: 8, class: 'wx-chart__hatch' }))));
  const plot = svg('g', { transform: `translate(${m.l},${m.t})` });
  root.append(plot);

  for (let v = 0; v <= yMax; v += step) {
    const y = g.y(v);
    plot.append(
      svg('line', { x1: 0, x2: pw, y1: y, y2: y, class: 'wx-chart__grid' }),
      svg('text', { x: -8, y: y + 4, 'text-anchor': 'end', class: 'wx-chart__text' }, v));
  }
  const DAY = 86400000, off = tz.utcOffsetMinutes * 60000;
  const dayW = (DAY / (t1 - t0)) * pw;
  for (let ms = Math.ceil((t0 + off) / DAY) * DAY - off; ms <= t1; ms += DAY) {
    const x = g.x(ms);
    plot.append(svg('line', { x1: x, x2: x, y1: 0, y2: ph + 5, class: 'wx-chart__daytick' }));
    if (x + 4 + 44 <= pw + m.r) {
      const text = dayW < 52 ? String(new Date(ms + off).getUTCDate()) : fmtDay(ms + 1, tz.utcOffsetMinutes);
      plot.append(svg('text', { x: x + 4, y: ph + 18, class: 'wx-chart__text' }, text));
    }
  }

  // Candidate windows: tinted and hatched, so they do not rely on the tint alone.
  let lastLabelEnd = -Infinity, row = 0;
  windows.forEach((w) => {
    const xa = g.x(Math.max(t0, w.startMs)), xb = Math.max(g.x(Math.min(t1, w.endMs)), xa + 2);
    plot.append(
      svg('rect', { x: xa, y: 0, width: xb - xa, height: ph, class: 'wx-chart__window' }),
      svg('rect', { x: xa, y: 0, width: xb - xa, height: ph, fill: `url(#${hatchId})` }),
      svg('line', { x1: xa, x2: xa, y1: 0, y2: ph, class: 'wx-chart__window-edge' }),
      svg('line', { x1: xb, x2: xb, y1: 0, y2: ph, class: 'wx-chart__window-edge' }));
    const text = narrow ? w.letter : w.chartLabel;
    const tw = text.length * 7.3;
    const x = Math.min(Math.max(xa, 0), pw - tw);
    row = x < lastLabelEnd + 8 ? row + 1 : 0;
    lastLabelEnd = Math.max(lastLabelEnd, x + tw);
    plot.append(svg('text', { x, y: row % 2 ? 14 : -9, class: 'wx-chart__text wx-chart__text--window' }, text));
  });

  if (g.bandPath) plot.append(svg('path', { d: g.bandPath, class: 'wx-chart__band' }));
  if (g.medianPath) plot.append(svg('path', { d: g.medianPath, class: 'wx-chart__median' }));

  if (thresholdKmh !== null) {
    const ty = g.y(thresholdKmh);
    const below = ty < 18;
    plot.append(
      svg('line', { x1: 0, x2: pw, y1: ty, y2: ty, class: 'wx-chart__threshold' }),
      svg('text', { x: pw - 2, y: below ? ty + 15 : ty - 7, 'text-anchor': 'end', class: 'wx-chart__text wx-chart__text--threshold' },
        `${limit.whose.replace(/^the /, '')} ${fmtNum(thresholdKmh)} km/h`));
  }
  if (Number.isFinite(nowMs) && nowMs >= t0 && nowMs <= t1) {
    const nx = g.x(nowMs);
    const flip = nx > pw - 110;
    plot.append(
      svg('line', { x1: nx, x2: nx, y1: 0, y2: ph, class: 'wx-chart__now' }),
      svg('text', { x: flip ? nx - 6 : nx + 6, y: ph - 6, 'text-anchor': flip ? 'end' : 'start', class: 'wx-chart__text wx-chart__text--now' },
        `clock ${fmtClock(nowMs, tz.utcOffsetMinutes)}`));
  }
  host.append(root);
}

// ---------- sections ----------

function windowCard(d) {
  return el('li', { class: 'wx-window' },
    el('div', { class: 'wx-window__head' },
      el('h3', { class: 'fl-h' }, d.title), el('span', { class: 'wx-window__agree' }, d.agreementText)),
    el('p', { class: 'wx-window__when num' }, d.when),
    el('dl', { class: 'wx-window__facts' },
      el('div', {}, el('dt', {}, 'Length'), el('dd', {}, d.length, d.lengthNote && el('span', { class: 'text-2' }, ` (${d.lengthNote})`))),
      el('div', {}, el('dt', {}, 'Wind'), el('dd', {}, d.wind)),
      el('div', {}, el('dt', {}, 'Headroom'), el('dd', {}, d.headroom)),
      el('div', {}, el('dt', {}, 'Spread'), el('dd', {}, `${d.spread}; ${d.models}`)),
      d.lead && el('div', {}, el('dt', {}, 'Lead'), el('dd', {}, d.lead))),
    el('p', { class: 'fine wx-window__caveat' }, d.caveat),
    limitsDetails('Why the agreement reads this way', [...d.reasons, `Basis: ${d.basis}.`]));
}

function renderWind() {
  const s = state;
  const st = s.store.get();
  const tz = st.scenario?.localTime ?? { utcOffsetMinutes: 0, label: 'UTC' };
  const altM = summitAltM(st.route, st.peak);
  const series = st.weatherSeries;
  const limit = limitOf(st), thr = limit.kmh;
  const nowMs = Date.parse(st.now);
  const usable = series && Number.isFinite(altM) && hasUsableWind(series, altM);

  s.limitLabel.textContent = `${limit.sample ? 'Sample wind limit' : thr === null ? 'Wind limit' : 'Your wind limit'} (km/h)`;
  s.limitHelp.textContent = `Set by you and your forecaster. No authoritative limit exists and the tool does not supply one.${limit.sample ? ` The ${fmtNum(thr)} km/h shown is a sample value, not yours, until you enter one.` : ''}`;

  // Source line
  clear(s.sourceEl);
  const age = forecastAge(series, Date.now());
  if (!series) s.sourceEl.append(el('span', {}, 'No forecast series loaded.'));
  else if (isSample(series)) {
    s.sourceEl.append(sampleLabel(), el('span', {}, 'Synthetic series for rehearsal, not a forecast for any real date.'));
  } else {
    s.sourceEl.append(el('strong', {}, 'Live forecast'),
      el('span', { class: 'wx-source__live' }, `Open-Meteo response, ${age.text}. ${stillSample(st)}`.trim()),
      ...(age.warning ? [el('p', { class: 'wx-old', role: 'note' }, el('strong', {}, age.warning), age.why && el('span', { class: 'wx-old__why' }, ` ${age.why}`))] : []),
      attributionLink(series) ?? '',
      el('button', { type: 'button', class: 'glass-button', onClick: () => s.store.set({ weatherSeries: st.scenario?.forecast ?? null }) }, 'Return to sample forecast'));
  }

  clear(s.windowsEl); clear(s.stripEl); clear(s.seriesFlagsEl);
  if (!usable) {
    fill(s.chartEl, el('p', { class: 'wx-empty' }, 'This series has no wind that can be interpolated to summit altitude, so there is nothing to chart.'));
    s.headLabel.textContent = 'No summit wind in this series';
    s.statusEl.textContent = '';
    s.model = null;
    return;
  }
  const model = summitWind(series, altM, thr, { sample: limit.sample });
  const result = model.windows;
  // Windows that ended before the clock are over: they are counted, not offered.
  const split = splitWindows((result?.windows ?? []).map((w) => ({ w, endMs: Date.parse(w.end) })), nowMs);
  const displays = split.open.map(({ w }, i) => windowDisplay(w, i, { utcOffsetMinutes: tz.utcOffsetMinutes, zoneLabel: tz.label }));
  const when = (ms) => `${fmtLocal(ms, tz.utcOffsetMinutes)} ${tz.label}`;
  s.model = { model, thresholdKmh: thr, limit, nowMs, tz, windows: displays };
  const hours = Math.round((model.timesMs[model.timesMs.length - 1] - model.timesMs[0]) / 3.6e6);
  // Which models, when they were issued and for what height: always in view, or said to be missing.
  fill(s.headLabel, [
    `${isSample(series) ? 'Synthetic models' : 'Models'}: ${model.modelNames.map(modelName).join(', ')}`,
    isSample(series) ? 'no issue time (sample)' : 'issue time not given by the service',
    `free-air wind at ${fmtNum(altM)}\u00a0m`, `${hours}\u00a0hours`, seriesGapText(model.timesMs, model.stats.count),
  ].filter(Boolean).map((t) => el('span', {}, t)));
  // Said under the chart itself, whatever the limit and whichever tab is open beside it.
  const narrow = narrowText(series, altM, null, when);
  s.model.narrow = narrow.join(' ');
  drawChart(s.chartEl, s.model);
  const say = (t) => s.windowsEl.append(el('p', { class: 'wx-silent', role: 'note' }, el('strong', {}, t)));

  if (thr === null) {
    s.statusEl.textContent = NO_LIMIT;
  } else {
    const n = displays.length;
    s.statusEl.textContent = `${n === 0 ? 'No' : n} ${s.core.weather.CANDIDATE_LABEL}${n === 1 ? '' : 's'} at or below ${limit.whose} of ${fmtNum(thr)} km/h `
      + `(every model at or below it). ${overText(split.over.length)}${limit.sample ? ` ${SAMPLE_LIMIT}` : ''}`.trimEnd();
    silentText(result, when).forEach(say);
    if (n) s.windowsEl.append(el('ul', { class: 'wx-windows' }, displays.map(windowCard)));
    s.windowsEl.append(limitsDetails('What a candidate window is and is not', result.caveats));
  }
  const legend = el('p', { class: 'wx-legend' },
    el('span', { class: 'wx-legend__item' }, el('span', { class: 'wx-key wx-key--median', 'aria-hidden': 'true' }), 'median of models'),
    el('span', { class: 'wx-legend__item' }, el('span', { class: 'wx-key wx-key--band', 'aria-hidden': 'true' }), 'lowest to highest model'),
    el('span', { class: 'wx-legend__item' }, el('span', { class: 'wx-key wx-key--threshold', 'aria-hidden': 'true' }), thr === null ? 'no wind limit set' : limit.whose.replace(/^the /, '')),
    el('span', { class: 'wx-legend__item' }, el('span', { class: 'wx-key wx-key--window', 'aria-hidden': 'true' }), 'candidate window (hatched)'),
    el('span', { class: 'wx-legend__item' }, `times in ${tz.label}`));
  s.chartEl.append(legend, ...narrow.map((t) => el('p', { class: 'wx-silent wx-chart__fewer', role: 'note' }, el('strong', {}, t))));

  if (model.at.flags.length) s.seriesFlagsEl.append(limitsDetails(`Notes carried by this series (${model.at.flags.length})`, model.at.flags));

  // Model strip
  if (thr === null) {
    s.stripEl.append(el('p', { class: 'wx-empty' }, 'Cells are classed against a wind limit. Enter yours above to fill the strip.'));
    s.stripLabel.textContent = 'Do the models agree?';
    return;
  }
  const strip = agreementStrip(
    Object.fromEntries(model.modelNames.map((k) => [k, model.wind[k]])), model.timesMs, thr,
    { utcOffsetMinutes: tz.utcOffsetMinutes, maxCells: 24 });
  s.stripLabel.textContent = `Do the models agree? \u00b7 each cell is ${strip.binHours} hour${strip.binHours === 1 ? '' : 's'} \u00b7 against ${limit.whose} of ${fmtNum(thr)} km/h`;
  const cols = `repeat(${strip.bins.length}, minmax(0, 1fr))`;
  const rows = strip.rows.map((r) => el('div', { class: 'wx-strip__row' },
    el('div', { class: 'wx-strip__name' }, el('span', {}, modelName(r.model)), el('span', { class: 'wx-strip__id num' }, r.model)),
    el('div', { class: 'wx-strip__cells', role: 'img', 'aria-label': stripRowSummary({ ...r, model: modelName(r.model) }, strip.binHours), style: { gridTemplateColumns: cols } },
      r.cells.map((c) => el('span', {
        class: `wx-cell wx-cell--${c.cls}`,
        title: `${fmtLocal(c.startMs, tz.utcOffsetMinutes)} ${tz.label}: ${c.cls === 'nodata' ? 'no data' : `${fmtSpan(c.min, c.max, 'km/h')}, ${CELL_CLASSES[c.cls].text}`}`,
      }, CELL_CLASSES[c.cls].glyph)))));
  const off = tz.utcOffsetMinutes * 60000;
  const axis = el('div', { class: 'wx-strip__row wx-strip__row--axis', 'aria-hidden': 'true' },
    el('div', { class: 'wx-strip__name' }),
    el('div', { class: 'wx-strip__cells', style: { gridTemplateColumns: cols } },
      strip.bins.map((b) => {
        const midnight = (b.startMs + off) % 86400000 === 0;
        return el('span', { class: ['wx-strip__tick', midnight && 'is-day'] }, midnight ? String(new Date(b.startMs + off).getUTCDate()) : '');
      })));
  const used = new Set(strip.rows.flatMap((r) => r.cells.map((c) => c.cls)));
  s.stripEl.append(
    el('div', { class: 'wx-strip' }, rows, axis),
    el('ul', { class: 'wx-strip__legend' },
      Object.entries(CELL_CLASSES).filter(([k]) => (k !== 'nodata' && k !== 'part') || used.has(k)).map(([k, v]) =>
        el('li', {}, el('span', { class: `wx-cell wx-cell--${k}`, 'aria-hidden': 'true' }, v.glyph), v.text))),
    el('p', { class: 'fine' },
      'Each cell takes one model\u2019s lowest and highest summit-level value inside the cell. Rows that match show models agreeing with each other; that is not confidence that the weather will follow them.'));
}

function metric(name, value) {
  return el('span', { class: 'wx-prof__metric' }, el('span', { class: 'wx-prof__k' }, name), ' ', el('span', { class: 'num' }, value));
}

function renderProfile() {
  const s = state;
  const st = s.store.get();
  const tz = st.scenario?.localTime ?? { utcOffsetMinutes: 0, label: 'UTC' };
  const series = st.weatherSeries;
  clear(s.profileEl); clear(s.pressureEl);
  if (!series || !series.timesMs?.length) {
    s.profileLabel.textContent = 'Wind and temperature up the route';
    s.profileEl.append(el('p', { class: 'wx-empty' }, 'No forecast series loaded.'));
    s.pressureEl.append(el('p', { class: 'wx-empty' }, 'No forecast series loaded.'));
    return;
  }
  const nowMs = Date.parse(st.now);
  const { index, inRange } = nearestIndex(series.timesMs, nowMs);
  if (index < 0) {
    const t = series.timesMs, zone = (ms) => `${fmtLocal(ms, tz.utcOffsetMinutes)} ${tz.label}`;
    const none = `No data for ${zone(nowMs)}: ${inRange ? 'the forecast has a gap there.' : `the forecast runs from ${zone(t[0])} to ${zone(t[t.length - 1])}.`}`;
    s.profileLabel.textContent = 'Wind and temperature up the route';
    s.profileEl.append(el('p', { class: 'wx-notice', role: 'note' }, none));
    s.pressureEl.append(el('p', { class: 'wx-empty' }, none));
    return;
  }
  const stepMs = series.timesMs[index];
  const when = `${fmtLocal(stepMs, tz.utcOffsetMinutes)} ${tz.label}`;
  s.profileLabel.textContent = `Wind and temperature up the route \u00b7 ${when}`;
  s.profileEl.append(el('p', { class: 'wx-note' }, `Forecast step nearest the ${st.clockReal ? 'time now' : 'scenario clock'} (${fmtClock(nowMs, tz.utcOffsetMinutes)} ${tz.label}).`));
  const rows = routeProfile(series, st.route?.waypoints ?? [], index);
  for (const t of fewerAt(series, rows, index, when)) s.profileEl.append(el('p', { class: 'wx-silent', role: 'note' }, el('strong', {}, t)));
  const scale = Math.max(1, ...rows.filter((r) => r.available).map((r) => r.windKmh.max));
  s.profileEl.append(el('ul', { class: 'wx-prof' }, rows.map((r) => el('li', { class: 'wx-prof__row' },
    el('div', { class: 'wx-prof__top' },
      el('span', { class: 'wx-prof__name' }, r.name),
      el('span', { class: 'wx-prof__alt num' }, r.altM === null ? NO_HEIGHT : `${fmtNum(r.altM)} m`),
      el('span', { class: 'wx-prof__track', 'aria-hidden': 'true' },
        r.available && el('span', { class: 'wx-prof__fill', style: { width: `${((r.windKmh.median / scale) * 100).toFixed(1)}%` } })),
      el('span', { class: 'wx-prof__wind num' }, r.available ? `${fmtNum(r.windKmh.median)} km/h` : r.altM === null ? '\u2014' : 'no data')),
    r.available
      ? el('div', { class: 'wx-prof__metrics' },
        metric('wind range', fmtSpan(r.windKmh.min, r.windKmh.max, 'km/h')),
        metric('temp', r.tempC ? fmtSpan(r.tempC.min, r.tempC.max, '\u00b0C') : '\u2014'),
        metric('wind chill', r.windChillC ? fmtSpan(r.windChillC.min, r.windChillC.max, '\u00b0C') : '\u2014'),
        metric('frostbite time', r.frostbite ? r.frostbite.text : '\u2014'),
        r.extrapolated && el('span', { class: 'wx-prof__metric wx-prof__flag' }, 'extrapolated beyond the pressure levels'),
        r.windChillWithinIndexRange === false && el('span', { class: 'wx-prof__metric wx-prof__flag' }, 'outside the wind-chill index range'))
      : el('div', { class: 'wx-prof__metrics' }, el('span', { class: 'wx-prof__metric' }, r.altM === null ? 'No height is given for this camp, so no wind or temperature is worked out for it.' : 'No model has a wind figure at this altitude for this hour, so nothing is shown.'))))));
  const any = rows.find((r) => r.available);
  const flags = [...new Set(rows.flatMap((r) => [...(r.windChillFlags ?? []), ...(r.frostbite?.flags ?? [])]))];
  s.profileEl.append(
    el('p', { class: 'wx-note' },
      `Median and lowest-to-highest across ${any ? any.modelCount : 0} models, as free-air values interpolated to each waypoint\u2019s listed altitude. `
      + 'Local wind on ridges is not resolved by any of these models. Frostbite time is a coarse band for exposed facial skin only.'
      + (any?.windChillBias ? ` Wind chill: ${any.windChillBias}.` : '')),
    flags.length ? limitsDetails(`Limits of the wind-chill and frostbite figures (${flags.length})`, flags) : null);

  // Apparent summit altitude from pressure
  const altM = summitAltM(st.route, st.peak);
  const ap = Number.isFinite(altM) ? apparentAltitude(series, altM, index) : null;
  if (!ap || !ap.available) {
    s.pressureEl.append(el('p', { class: 'wx-empty' }, 'No model pressure can be interpolated to summit altitude at this step.'));
    return;
  }
  const eq = ap.equivalentAltitudeM, p = ap.pressureHpa;
  const gone = ap.missingModels.length ? fewerText(ap.missingModels, ap.modelCount + ap.missingModels.length, when) : '';
  if (gone) s.pressureEl.append(el('p', { class: 'wx-silent', role: 'note' }, el('strong', {}, gone)));
  s.pressureEl.append(
    el('div', { class: 'wx-stats' },
      stat({
        label: 'Apparent summit altitude', value: fmtNum(eq.median), unit: 'm', range: fmtSpan(eq.min, eq.max, 'm'), tone: 'weather',
        note: ap.shiftM.min >= 0 ? `${fmtSpan(ap.shiftM.min, ap.shiftM.max, 'm')} above the listed ${fmtNum(altM)} m`
          : ap.shiftM.max <= 0 ? `${fmtSpan(-ap.shiftM.max, -ap.shiftM.min, 'm')} below the listed ${fmtNum(altM)} m`
            : `${fmtSpan(ap.shiftM.min, ap.shiftM.max, 'm')} relative to the listed ${fmtNum(altM)} m`,
      }),
      stat({
        label: `Model pressure at ${fmtNum(altM)} m`, value: fmtNum(p.median), unit: 'hPa', range: fmtSpan(p.min, p.max, 'hPa'),
        note: `West model-atmosphere value for this altitude: ${fmtNum(ap.westClimatologyHpa)} hPa`
          + (Number.isFinite(ap.trend24hHpa) ? `. Change over the previous 24 h: ${fmtSpan(ap.trend24hHpa, ap.trend24hHpa, 'hPa', 1)}` : ''),
      })),
    el('p', { class: 'wx-note' },
      `${when}, ${ap.modelCount} model${ap.modelCount === 1 ? '' : 's'}. Apparent altitude is the height at which West\u2019s model atmosphere has the forecast pressure: `
      + 'a way to express pressure as metres, not a physiological prediction.'),
    limitsDetails('Limits of the pressure figures', [...ap.notes, 'Unverified at source.']));
}

// ---------- live forecast ----------

function setBusy(busy) {
  const s = state;
  s.loadBtn.disabled = busy;
  s.loadBtn.setAttribute('aria-busy', String(busy));
  if (s.confirmBtn) s.confirmBtn.disabled = busy;
}

async function loadLive() {
  const s = state;
  const token = s.token;
  const st = s.store.get();
  const peak = st.peak;
  licenceAcknowledged = true;
  s.licenceEl.hidden = true;
  s.loadBtn.setAttribute('aria-expanded', 'false');
  fill(s.loadMsg, el('p', { class: 'wx-notice', role: 'status' }, `Requesting the forecast for ${peak.name}\u2026`));
  setBusy(true);
  try {
    const series = await s.core.weather.fetchForecast(forecastParams(peak), { fetch: (url) => window.fetch(url) });
    if (state !== s || s.token !== token || s.store.get().peak !== peak) return;
    const altM = summitAltM(s.store.get().route, peak);
    if (!hasUsableWind(series, altM)) {
      throw new Error(`the response held no wind that can be interpolated to ${fmtNum(altM)} m${series.flags?.length ? ` (${series.flags.join('; ')})` : ''}`);
    }
    fill(s.loadMsg, el('p', { class: 'wx-notice', role: 'status' },
      `Live forecast for ${peak.name} loaded. How its answers are read was ${s.core.weather.SHAPE_CHECK}. See the limits listed under \u201cHow to read this\u201d.`));
    // app/main.js works out from the new series whether anything on screen is still sample data.
    // The fetch time stays with the series: lead times are counted from it on every tab.
    s.store.set({ weatherSeries: { ...series, meta: { ...series.meta, fetchedAt: new Date().toISOString() } } });
  } catch (err) {
    if (state !== s || s.token !== token) return;
    const msg = loadErrorMessage(err, { online: navigator.onLine });
    fill(s.loadMsg, el('div', { class: 'wx-error', role: 'alert' },
      el('p', {}, el('strong', {}, 'Live forecast not loaded. '), msg.lead),
      el('p', { class: 'num wx-error__detail' }, `Reported: ${msg.detail}`),
      el('p', {}, 'The series that was on screen is unchanged. You can try again.')));
  } finally {
    if (state === s) setBusy(false);
  }
}

function buildLicence() {
  const s = state;
  const peak = s.store.get().peak;
  const L = s.core.weather.LICENCE_NOTES;
  s.confirmBtn = el('button', { type: 'button', class: 'glass-button-primary', onClick: loadLive }, `Request forecast for ${peak?.name ?? 'this peak'}`);
  fill(s.licenceEl,
    el('h3', { tabindex: '-1' }, 'Before the request: data licences'),
    el('p', { class: 'wx-note' },
      `${L.verified ? '' : 'These notes are partly unverified: the Open-Meteo and ECMWF entries were read on their licence pages, the GFS and ERA5 entries were not. '}`
      + `The request sends this peak\u2019s coordinates and elevation to ${new URL(s.core.weather.DEFAULT_BASE_URL).host}.`),
    el('dl', { class: 'wx-licence__list' }, licenceItems(L).map((it) => el('div', {}, el('dt', {}, it.title), el('dd', {}, it.text)))),
    el('div', { class: 'wx-licence__actions' },
      s.confirmBtn,
      el('button', { type: 'button', class: 'glass-button', onClick: () => { s.licenceEl.hidden = true; s.loadBtn.setAttribute('aria-expanded', 'false'); s.loadBtn.focus(); } }, 'Cancel')));
}

function onLoadClick() {
  const s = state;
  if (licenceAcknowledged) { loadLive(); return; }
  const open = s.licenceEl.hidden;
  if (open) buildLicence();
  s.licenceEl.hidden = !open;
  s.loadBtn.setAttribute('aria-expanded', String(open));
  if (open) s.licenceEl.querySelector('h3').focus();
}

function replayReason(weather) {
  try { weather.parseCdsTimeseriesCsv(); } catch (err) { return String(err.message); }
  return 'replay adapter state unknown';
}

// ---------- mount ----------

function mount(host, ctx) {
  const { store, core } = ctx;
  const st = store.get();
  const s = state = { store, core, token: ++uid, model: null };
  const id = `wx${s.token}`;

  s.headLabel = el('p', { class: 'fine wx-facts' });
  s.loadBtn = el('button', { type: 'button', class: 'glass-button', 'aria-expanded': 'false', 'aria-controls': `${id}-licence`, onClick: onLoadClick }, 'Load live forecast');
  const reason = replayReason(core.weather);
  const replayBtn = el('button', { type: 'button', class: 'glass-button', disabled: true, 'aria-describedby': `${id}-replay` }, 'Replay a past season');
  s.licenceEl = el('section', { class: 'wx-licence', id: `${id}-licence`, hidden: true, 'aria-label': 'Data licences' });
  s.loadMsg = el('div', { class: 'wx-loadmsg' });
  s.sourceEl = el('div', { class: 'wx-source' });
  s.statusEl = el('p', { class: 'wx-status', role: 'status' });
  s.chartEl = el('div', { class: 'wx-chart' });
  s.windowsEl = el('div', { class: 'wx-stack' });
  s.seriesFlagsEl = el('div', {});
  s.stripLabel = el('h2', { class: 'fl-h' }, 'Do the models agree?');
  s.stripEl = el('div', {});
  s.profileLabel = el('h2', { class: 'fl-h' }, 'Wind and temperature up the route');
  s.profileEl = el('div', { class: 'wx-stack' });
  s.pressureEl = el('div', { class: 'wx-stack' });

  s.thresholdInput = el('input', {
    id: `${id}-thr`, type: 'number', inputmode: 'decimal', min: '0', step: '1', class: 'num',
    'aria-describedby': `${id}-thr-help`, value: parseThreshold(st.thresholdKmh) ?? '',
  });
  // Whatever is entered here is the person's own, an empty field too: then there is no limit.
  s.thresholdInput.addEventListener('input', () => {
    if (!s.thresholdInput.validity.badInput) store.set(ownLimit(parseThreshold(s.thresholdInput.value)));
  });
  s.limitLabel = el('label', { for: `${id}-thr` });
  s.limitHelp = el('p', { class: 'fine wx-threshold__help', id: `${id}-thr-help` });

  const well = (cls, attrs, ...children) => el('section', { ...attrs, class: ['glass-well-thick fl-well', cls] }, children);
  const headWell = well('wx-top', { 'aria-labelledby': `${id}-h` },
    el('div', { class: 'fl-row' }, el('h1', { class: 'ptitle', id: `${id}-h` }, 'Summit wind'), s.sourceEl),
    s.headLabel);
  const chartWell = well('wx-chartwell', { 'aria-label': 'Wind chart and wind limit' },
    el('div', { class: 'wx-controls' },
      el('div', { class: 'field wx-threshold__field' }, s.limitLabel, s.thresholdInput),
      s.limitHelp,
      s.loadBtn),
    s.licenceEl, s.loadMsg, s.chartEl);
  const stripWell = well('wx-stripwell', { 'aria-label': 'Model agreement strip' }, s.stripLabel, s.stripEl);

  const pane = (name, ...children) => el('section', { class: 'fl-pane scroll', 'aria-label': name }, children);
  const paneWindows = pane('Candidate windows', well('wx-windowswell', {}, s.statusEl,
    el('p', { class: 'fine' }, 'Wind at or below the limit, and nothing more. It is not advice to climb.'), s.windowsEl));
  const paneRoute = pane('Conditions up the route', well(null, {}, s.profileLabel, s.profileEl));
  const panePressure = pane('Apparent summit altitude from pressure', well(null, {}, el('h2', { class: 'fl-h' }, 'Apparent summit altitude from pressure'), s.pressureEl));

  const H = core.weather.AGREEMENT_HEURISTIC;
  const paneNotes = pane('How to read this', well('wx-how', {},
    el('h2', { class: 'fl-h' }, 'A cross-check beside your forecaster, not a replacement.'),
    el('p', { class: 'fine' }, 'Read this beside a professional mountain forecaster\u2019s call. The band is the spread between models; a narrow band means the models agree with each other, not that they are right.'),
    el('p', { class: 'fine' }, 'Nothing here says whether to climb. It shows model values, their spread and where they sit against the wind limit.'),
    professionalSlot(store.get()),
    s.seriesFlagsEl,
    limitsDetails(`Limits of the weather data (${core.weather.FLAGS.length})`, core.weather.FLAGS),
    limitsDetails('How the model-agreement level is worked out', [
      `Source: ${H.source}. Unverified.`,
      `\u201chigher\u201d needs at least ${H.minModelsForHigher} models, spread no more than ${H.higherMaxSpreadFraction * 100} % of the limit, a start within ${H.higherMaxLeadHours} h, and headroom of at least ${H.higherMinHeadroomFraction * 100} % of the limit.`,
      `\u201clow\u201d applies when spread exceeds ${H.lowSpreadFraction * 100} % of the limit, the start is more than ${H.lowLeadHours} h out, models disagree about the limit, or only one model has data.`,
      core.weather.AGREEMENT_CAVEAT,
    ]),
    limitsDetails('Data licences (partly unverified wording)', licenceItems(core.weather.LICENCE_NOTES).map((it) => `${it.title}: ${it.text}`))),
  well('wx-replay', {}, replayBtn, el('p', { class: 'fine wx-replay__why', id: `${id}-replay` }, `Unavailable: ${reason}.`)));
  const seg = segments([
    { id: 'windows', label: 'Windows', pane: paneWindows }, { id: 'route', label: 'Up the route', pane: paneRoute },
    { id: 'pressure', label: 'Pressure', pane: panePressure }, { id: 'notes', label: 'Notes', pane: paneNotes },
  ], { label: 'Candidate windows, conditions up the route, pressure and notes' });
  seg.show('windows');

  // The scene is only a backdrop here: dimmed, with none of its labels or buttons.
  const map = el('div', { class: 'immersive__map fl-backdrop', 'aria-hidden': 'true', inert: true });
  s.root = el('div', { class: 'wx fl immersive' }, map, el('div', { class: 'fl-scrim' }));
  host.append(s.root);
  try {
    s.view = ctx.createTerrainView(map, { terrain: st.terrain, route: st.route, peak: st.peak });
    s.view.setLayers({ route: true, camps: false, tracks: false, hazards: false, wind: false });
  } catch (err) { console.warn('Weather: the backdrop could not start.', err); }
  const main = el('div', { class: 'fl-shell wx-col wx-main' }), side = el('aside', { class: 'fl-shell wx-col wx-side', 'aria-label': 'Candidate windows, conditions up the route, pressure and notes' });
  const scroller = el('div', { class: 'fl-pane scroll' }, chartWell, stripWell);
  s.float = floating({
    root: s.root, label: 'Weather panels', strip: stripFor(s.view, map, st.terrain, 'Terrain is drawn by the 3D host.'),
    columns: [
      { name: 'main', shells: [{ node: main, wells: [headWell, scroller] }] },
      { name: 'right', shells: [{ node: side, wells: [seg.bar, paneWindows, paneRoute, panePressure, paneNotes] }] },
    ],
    // The charts are the view, so the sheet opens whole; the scene behind is only a backdrop.
    sheet: { head: [headWell], body: [scroller, seg.bar, paneWindows, paneRoute, panePressure, paneNotes], start: 'full' },
  });

  renderWind();
  renderProfile();

  const faults = faultNote(store, { quiet: true });
  headWell.append(faults.node);
  s.stopFaults = faults.stop;

  s.unsubscribe = store.subscribe((now, prev) => {
    if (state !== s) return;
    const seriesChanged = now.weatherSeries !== prev.weatherSeries;
    if (seriesChanged || now.thresholdKmh !== prev.thresholdKmh || now.thresholdIsSample !== prev.thresholdIsSample || now.now !== prev.now || now.scenario !== prev.scenario || now.clockReal !== prev.clockReal) renderWind();
    if (seriesChanged || now.now !== prev.now) renderProfile();
    // Follow a threshold changed elsewhere without disturbing typing in this field.
    if (now.thresholdKmh !== prev.thresholdKmh && document.activeElement !== s.thresholdInput) {
      s.thresholdInput.value = parseThreshold(now.thresholdKmh) ?? '';
    }
  });

  // The age of a loaded forecast is told in real time, also while nothing else on the page moves.
  s.ageTimer = setInterval(() => { if (state === s && forecastAge(store.get().weatherSeries, Date.now())) renderWind(); }, 60000);

  // The chart is drawn at the container's pixel width so its text stays legible on a phone.
  let lastW = s.chartEl.clientWidth;
  if (typeof ResizeObserver === 'function') {
    s.observer = new ResizeObserver(() => {
      const w = s.chartEl.clientWidth;
      if (state !== s || !s.model || Math.abs(w - lastW) < 2) return;
      lastW = w;
      const legend = s.chartEl.querySelector('.wx-legend');
      drawChart(s.chartEl, s.model);
      if (legend) s.chartEl.append(legend);
    });
    s.observer.observe(s.chartEl);
  }
}

function unmount() {
  const s = state;
  state = null;
  if (!s) return;
  s.unsubscribe?.(); s.stopFaults?.();
  clearInterval(s.ageTimer);
  s.float?.stop();
  try { s.view?.dispose(); } catch { /* already gone */ }
  s.observer?.disconnect();
  s.root?.remove();
}

// The forecaster's text pasted on the Live tab, shown verbatim beside the models.
function professionalSlot(st) {
  const text = st.professionalForecast?.[st.route?.id]?.text?.trim();
  if (!text) {
    return el('div', { class: 'wx-slot' },
      el('p', {}, 'Professional forecast: nothing pasted yet. Paste your forecaster\u2019s text in the Professional forecast box on the Live tab and it is shown here beside the models.'),
      el('p', {}, 'Where it differs from these models, that difference is the thing to discuss.'));
  }
  return el('div', { class: 'wx-slot' },
    label('Professional forecast \u00b7 as you pasted it'),
    el('blockquote', { class: 'wx-slot__text' }, text),
    el('p', { class: 'muted' }, 'Shown exactly as pasted on the Live tab. This tool does not read, check or interpret it. Where it differs from these models, that difference is the thing to discuss.'));
}

export default { id: 'weather', title: 'Weather', mount, unmount };
