// Shared DOM helpers and SVG chart primitives for the views. No state, no styles of its own
// beyond class names defined in style.css.

import { summitKm } from '../core/routes.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function applyAttrs(node, attrs) {
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') node.setAttribute('class', Array.isArray(v) ? v.filter(Boolean).join(' ') : v);
    else if (k === 'text') node.textContent = String(v);
    else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
    else node.setAttribute(k, v === true ? '' : String(v));
  }
}

function appendChildren(node, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

/** el('button', { class: 'btn', onClick: fn, 'aria-pressed': 'true' }, 'Label') */
export function el(tag, attrs, ...children) {
  const node = document.createElement(tag);
  applyAttrs(node, attrs);
  appendChildren(node, children);
  return node;
}

export function svg(tag, attrs, ...children) {
  const node = document.createElementNS(SVG_NS, tag);
  applyAttrs(node, attrs);
  appendChildren(node, children);
  return node;
}

export function clear(node) {
  node.replaceChildren();
  return node;
}

/**
 * Replaces a node's children with the same rules as el(): null, undefined and false are
 * skipped. The DOM's own append() writes them out as the words "null" and "false".
 */
export function fill(node, ...children) {
  node.replaceChildren();
  appendChildren(node, children);
  return node;
}

// ---------- formatting (pure) ----------

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
export const DASH = '\u2013'; // en dash for ranges
export const MINUS = '\u2212';
export const NO_VALUE = '\u2014';

/** 8848.86 -> "8,849"; null -> em dash. */
export function fmtNum(v, digits = 0) {
  if (!isNum(v)) return NO_VALUE;
  const s = Math.abs(v).toLocaleString('en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return (v < 0 && Number(v.toFixed(digits)) !== 0 ? MINUS : '') + s;
}

/** "28–46 km/h"; a single value when both ends round the same. */
export function fmtRange(min, max, unit = '', digits = 0) {
  if (!isNum(min) || !isNum(max)) return NO_VALUE;
  const a = fmtNum(min, digits), b = fmtNum(max, digits);
  const body = a === b ? a : `${a}${DASH}${b}`;
  return unit ? `${body} ${unit}` : body;
}

/** Clock time "06:48" of an instant at a fixed UTC offset. */
export function fmtClock(time, utcOffsetMinutes = 0) {
  const ms = typeof time === 'number' ? time : Date.parse(time);
  if (!isNum(ms)) return NO_VALUE;
  return new Date(ms + utcOffsetMinutes * 60000).toISOString().slice(11, 16);
}

/** "MON 19" for day ticks. */
export function fmtDay(time, utcOffsetMinutes = 0) {
  const ms = typeof time === 'number' ? time : Date.parse(time);
  if (!isNum(ms)) return NO_VALUE;
  const d = new Date(ms + utcOffsetMinutes * 60000);
  return `${['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][d.getUTCDay()]} ${d.getUTCDate()}`;
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/** "MON 19 MAY 2027": the day with month and year, for times far from the scenario date. */
export function fmtDate(time, utcOffsetMinutes = 0) {
  const ms = typeof time === 'number' ? time : Date.parse(time);
  if (!isNum(ms)) return NO_VALUE;
  const d = new Date(ms + utcOffsetMinutes * 60000);
  return `${fmtDay(ms, utcOffsetMinutes)} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** Days apart beyond which a time is shown with its month and year. */
export const FAR_DATE_DAYS = 7;

/** fmtDay near the reference instant, fmtDate when more than FAR_DATE_DAYS from it. */
export function fmtDayNear(time, referenceTime, utcOffsetMinutes = 0) {
  const ms = typeof time === 'number' ? time : Date.parse(time);
  const ref = typeof referenceTime === 'number' ? referenceTime : Date.parse(referenceTime);
  if (!isNum(ms)) return NO_VALUE;
  return isNum(ref) && Math.abs(ms - ref) <= FAR_DATE_DAYS * 86400000 ? fmtDay(ms, utcOffsetMinutes) : fmtDate(ms, utcOffsetMinutes);
}

/** Minutes as "4:12", signed when asked ("+0:10", "−0:35"). */
export function fmtDuration(minutes, { signed = false } = {}) {
  if (!isNum(minutes)) return NO_VALUE;
  const m = Math.round(Math.abs(minutes));
  const body = `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
  if (!signed) return (minutes < 0 && m !== 0 ? MINUS : '') + body;
  return (minutes < 0 && m !== 0 ? MINUS : '+') + body;
}

// ---------- small components ----------

/** Uppercase mono section label, as on the boards. */
export function label(text, attrs = {}) {
  return el('div', { ...attrs, class: ['label', attrs.class] }, text);
}

export function chip(text, { tone = null, title = null } = {}) {
  return el('span', { class: ['chip', tone && `chip--${tone}`], title }, text);
}

/** The marker every sample-derived figure sits under. */
export function sampleChip(text = 'Sample data') {
  return chip(text, { tone: 'sample', title: 'Synthetic values for rehearsal and demonstration; not observations.' });
}

/**
 * Labelled figure. range is shown next to the value because every estimate carries one:
 * stat({ label: 'Summit wind', value: '34', unit: 'km/h', range: '28–46', note: 'median of 3 models' })
 */
export function stat({ label: lab, value, unit = null, range = null, note = null, tone = null } = {}) {
  return el('div', { class: ['stat', tone && `stat--${tone}`] },
    el('div', { class: 'label' }, lab),
    el('div', { class: 'stat__row' },
      el('span', { class: 'stat__value' }, value ?? NO_VALUE),
      unit && el('span', { class: 'stat__unit' }, unit),
      range && el('span', { class: 'stat__range' }, `range ${range}`)),
    note && el('div', { class: 'stat__note' }, note));
}

/**
 * Horizontal bar with its value in text, so the reading never depends on the bar or its colour.
 * fraction 0..1 (null draws an empty track). tone: null | 'accent' | 'weather' | 'alert' | 'positive'.
 */
export function barRow({ label: lab, fraction, valueText, tone = null, note = null } = {}) {
  const f = isNum(fraction) ? Math.min(1, Math.max(0, fraction)) : 0;
  return el('div', { class: ['bar-row', tone && `bar-row--${tone}`] },
    el('span', { class: 'bar-row__label' }, lab),
    el('span', { class: 'bar-row__track', 'aria-hidden': 'true' },
      el('span', { class: 'bar-row__fill', style: { width: `${(f * 100).toFixed(1)}%` } })),
    el('span', { class: 'bar-row__value' }, valueText ?? NO_VALUE),
    note && el('span', { class: 'bar-row__note' }, note));
}

/** Collapsible list of data limits (core FLAGS / LIMITS strings). */
export function limitsDetails(summary, items, { open = false } = {}) {
  return el('details', { class: 'limits', open },
    el('summary', {}, summary),
    el('ul', {}, (items || []).map((t) => el('li', {}, t))));
}

export function errorPanel(title, message) {
  return el('div', { class: 'error-panel', role: 'alert' },
    el('h2', {}, title),
    message && el('p', {}, message));
}

// ---------- band chart ----------

// Path through the points, broken wherever a value is missing.
function linePath(xs, ys) {
  let d = '', pen = false;
  for (let i = 0; i < xs.length; i++) {
    if (!isNum(ys[i])) { pen = false; continue; }
    d += `${pen ? 'L' : 'M'}${xs[i].toFixed(1)},${ys[i].toFixed(1)} `;
    pen = true;
  }
  return d.trim();
}

// Closed area between upper and lower, one polygon per run of complete steps.
function bandPath(xs, upper, lower) {
  let d = '', run = [];
  const flush = () => {
    if (run.length > 1) {
      d += 'M' + run.map((i) => `${xs[i].toFixed(1)},${upper[i].toFixed(1)}`).join(' L')
        + ' L' + run.slice().reverse().map((i) => `${xs[i].toFixed(1)},${lower[i].toFixed(1)}`).join(' L') + ' Z ';
    }
    run = [];
  };
  for (let i = 0; i < xs.length; i++) {
    if (isNum(upper[i]) && isNum(lower[i])) run.push(i); else flush();
  }
  flush();
  return d.trim();
}

/** Geometry of the band chart, separate from the DOM so it can be unit tested. */
export function bandChartGeometry({ timesMs, median, min, max, threshold = null, yMax = null, width = 1140, height = 96, padTop = 6, padBottom = 6 }) {
  const n = timesMs.length;
  const t0 = timesMs[0], t1 = timesMs[n - 1];
  const top = yMax ?? Math.max(10, ...[...(max || []), ...(median || []), threshold].filter(isNum)) * 1.08;
  const x = (ms) => (t1 === t0 ? 0 : ((ms - t0) / (t1 - t0)) * width);
  const y = (v) => height - padBottom - (Math.min(Math.max(v, 0), top) / top) * (height - padTop - padBottom);
  const xs = timesMs.map(x);
  const ys = (arr) => (arr || []).map((v) => (isNum(v) ? y(v) : null));
  return {
    x, y, yMax: top,
    medianPath: linePath(xs, ys(median)),
    bandPath: min && max ? bandPath(xs, ys(max), ys(min)) : '',
  };
}

let patternSeq = 0;

/**
 * Median line with a min-max band (model spread), an optional dashed threshold line, a
 * "now" marker and shaded periods. Statuses are labelled in text, never by colour alone.
 *   timesMs, median, min, max: equal-length arrays (null = no data at that step)
 *   threshold: { value, label }   e.g. { value: 50, label: 'your limit 50 km/h' }
 *   nowMs: scenario clock; periods: [{ startMs, endMs, label }] e.g. candidate windows
 *   dayTicks: { utcOffsetMinutes } draws local-midnight ticks with day labels
 */
export function bandChart({
  timesMs, median, min = null, max = null, threshold = null, nowMs = null, periods = [],
  yMax = null, width = 1140, height = 96, ariaLabel = 'Median and range over time', unit = '',
  dayTicks = null, tone = 'weather', tickGap = 0, // tickGap: room between the plot and the day labels, for a slider
} = {}) {
  const tickH = dayTicks ? 18 + tickGap : 0;
  const root = svg('svg', {
    class: ['band-chart', `band-chart--${tone}`], viewBox: `0 0 ${width} ${height + tickH}`, role: 'img', 'aria-label': ariaLabel,
  });
  if (!Array.isArray(timesMs) || timesMs.length < 2) {
    root.append(svg('text', { x: 8, y: height / 2, class: 'band-chart__text' }, 'No data'));
    return root;
  }
  const g = bandChartGeometry({ timesMs, median, min, max, threshold: threshold?.value ?? null, yMax, width, height });
  const t0 = timesMs[0], t1 = timesMs[timesMs.length - 1];

  if (periods.length) {
    const id = `bc-hatch-${++patternSeq}`;
    root.append(svg('defs', {},
      svg('pattern', { id, width: 8, height: 8, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' },
        svg('line', { x1: 0, y1: 0, x2: 0, y2: 8, class: 'band-chart__hatch' }))));
    for (const p of periods) {
      const xa = g.x(Math.max(t0, p.startMs)), xb = g.x(Math.min(t1, p.endMs));
      if (!(xb > xa)) continue;
      root.append(
        svg('rect', { x: xa, y: 4, width: xb - xa, height: height - 8, class: 'band-chart__period' }),
        svg('rect', { x: xa, y: 4, width: xb - xa, height: height - 8, fill: `url(#${id})` }),
        p.label && svg('text', { x: xa + 6, y: 16, class: 'band-chart__text band-chart__text--period' }, p.label));
    }
  }
  if (g.bandPath) root.append(svg('path', { d: g.bandPath, class: 'band-chart__band' }));
  if (g.medianPath) root.append(svg('path', { d: g.medianPath, class: 'band-chart__median', 'vector-effect': 'non-scaling-stroke' }));
  if (threshold && isNum(threshold.value)) {
    const ty = g.y(threshold.value);
    root.append(
      svg('line', { x1: 0, x2: width, y1: ty, y2: ty, class: 'band-chart__threshold', 'vector-effect': 'non-scaling-stroke' }),
      svg('text', { x: width - 4, y: ty + 18 < height ? ty + 15 : ty - 6, 'text-anchor': 'end', class: 'band-chart__text band-chart__text--threshold' },
        threshold.label ?? `${fmtNum(threshold.value)} ${unit}`.trim()));
  }
  if (isNum(nowMs) && nowMs >= t0 && nowMs <= t1) {
    const nx = g.x(nowMs);
    root.append(
      svg('line', { x1: nx, x2: nx, y1: 0, y2: height, class: 'band-chart__now', 'vector-effect': 'non-scaling-stroke' }),
      svg('text', { x: nx + 5, y: height - 4, class: 'band-chart__text band-chart__text--now' }, 'now'));
  }
  if (dayTicks) {
    const off = (dayTicks.utcOffsetMinutes ?? 0) * 60000;
    const DAY = 86400000;
    for (let ms = Math.ceil((t0 + off) / DAY) * DAY - off; ms <= t1; ms += DAY) {
      const dx = g.x(ms);
      root.append(
        svg('line', { x1: dx, x2: dx, y1: height - 4, y2: height + 3 + tickGap, class: 'band-chart__tick' }),
        svg('text', { x: dx + 4, y: height + 14 + tickGap, class: 'band-chart__text' }, fmtDay(ms + 1, dayTicks.utcOffsetMinutes ?? 0)));
    }
  }
  return root;
}

// ---------- text shared by the terrain view and the views around it ----------

export const CONTROLS_HELP = 'Drag to orbit, Shift-drag or right-drag to pan, scroll to zoom. '
  + 'Keys: arrows orbit, Shift+arrows pan, plus and minus zoom, Home resets the view.';

/**
 * Listed summit height against the terrain model's, where data/peaks.json carries demSummit.
 * With a terrain in hand the figure is its highest point within 300 m of where the summit is
 * drawn. Without one it is demSummit, found near the centre of the terrain tile; where a peak is
 * on a finer file, demSummit.glo30 keeps the 30 m model's figure.
 * demSummit.fill, where present, is a sentence saying the finer file's high point is filled
 * terrain (30 m data), not measured 8 m data.
 * summit ({ x, y }) is where the summit is drawn; by default the peak's own summit position.
 * What the sources say of that position (peak.summit.note) follows.
 * Null when the peak has none.
 */
export function summitHeightNote(peak, terrain = null, summit = peak?.summit ? summitKm(peak) : null) {
  let d = peak?.demSummit;
  if (d && terrain && terrain.sourceKind === 'glo30' && d.glo30) d = d.glo30;
  if (!d || !isNum(d.elevM) || !isNum(peak.elevationM)) return null;
  const m = (v) => Math.round(v).toLocaleString('en-GB');
  const near = terrain?.highestNear && isNum(summit?.x) && isNum(summit?.y) ? terrain.highestNear(SUMMIT_NEAR_KM, summit.x, summit.y) : null;
  const onFill = near && terrain.filledAt ? terrain.filledAt(near.xKm, near.yKm) !== false : true;
  const highM = near ? Math.floor(near.elevM) : d.elevM, diff = Math.round(highM - peak.elevationM);
  return `Summit height: listed ${m(peak.elevationM)} m; the terrain model\u2019s nearest high point reads ${m(highM)} m`
    + ` (${diff === 0 ? 'the same' : `${m(Math.abs(diff))} m ${diff < 0 ? 'lower' : 'higher'}`}).`
    // A finer file whose high point is not measured data says so (demSummit.fill, from the file's fill mask).
    + `${onFill && typeof d.fill === 'string' && d.fill ? ` ${d.fill}` : ''}`
    + drawnSummitText(terrain, summit)
    + ' Labels and readouts keep the listed height.'
    + (peak.summit?.dispute ? ` ${peak.summit.dispute}` : '')
    + (peak.summit?.note ? ` ${peak.summit.note}` : '');
}

// How far around the drawn summit the terrain is searched, and from what distance between the two
// places the note says that the terrain does not settle which is the summit. Tool conventions.
const SUMMIT_NEAR_KM = 0.3, SUMMIT_APART_M = 50;

function drawnSummitText(terrain, summit) {
  if (!terrain?.highestNear || !isNum(summit?.x) || !isNum(summit?.y)) return '';
  const top = terrain.highestNear(SUMMIT_NEAR_KM, summit.x, summit.y), here = terrain.elevationAt(summit.x, summit.y);
  if (!top || !isNum(here)) return '';
  const m = (v) => Math.round(v).toLocaleString('en-GB');
  return ` The summit is drawn ${m(top.offsetM)} m from the terrain\u2019s highest point within ${SUMMIT_NEAR_KM * 1000} m of it: the terrain reads ${m(here)} m where it is drawn and ${m(top.elevM)} m at that point.`
    + (top.offsetM >= SUMMIT_APART_M ? ' The terrain does not settle which of the two places is the summit.' : '');
}

/**
 * Every waypoint of the route with its listed altitude and how its position stands: sourced,
 * derived, unverified, or not placed on the terrain and why. placement is core/routes.js
 * routePlacement(). Open when a waypoint is not placed, so the reason is on the page.
 */
export function waypointStatusList(placement, { statusLine, notes = [], title = 'Waypoints on the terrain' } = {}) {
  const c = placement.counts;
  const box = el('details', { class: 'wp-status', 'data-not-placed': String(c.notPlaced) });
  if (c.notPlaced) box.open = true;
  box.append(
    el('summary', {}, `${title} \u00b7 ${c.total - c.notPlaced} of ${c.total} placed${c.notPlaced ? ` \u00b7 ${c.notPlaced} not placed` : ''}`),
    el('ul', { class: 'wp-status__list' }, placement.waypoints.map((w) => el('li', { 'data-wp': w.id, 'data-state': w.placed ? w.mark : 'not-placed' }, statusLine(w)))),
    notes.length ? el('ul', { class: 'wp-status__notes' }, notes.map((t) => el('li', {}, t))) : null);
  return box;
}
