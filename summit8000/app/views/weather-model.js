// Pure logic for the Weather view: everything here turns core results into display rows and
// never touches the DOM, so it runs under node:test. Numbers come from core/weather.js and
// core/physiology.js; nothing here invents a threshold or a verdict.

import {
  atAltitude, ensembleStats, findWindows, summitPressure, valueIndexAt, LICENCE_NOTES,
} from '../../core/weather.js';
import { typicalM } from '../../core/height.js';
import { windChillDetail, frostbiteTimeBand } from '../../core/physiology.js';

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const HOUR_MS = 3.6e6;
const MINUS = '\u2212';
const DASH = '\u2013';

/** The user's threshold from a text field. Blank, non-numeric and negative entries give null. */
export function parseThreshold(text) {
  if (typeof text === 'number') return isNum(text) && text >= 0 ? text : null;
  if (typeof text !== 'string' || text.trim() === '') return null;
  const v = Number(text.trim().replace(',', '.'));
  return isNum(v) && v >= 0 ? v : null;
}

/** The step that stands for nowMs, or index -1: a series has nothing to say about a time outside it or in a gap of its own. */
export function nearestIndex(timesMs, nowMs) {
  const n = timesMs?.length ?? 0;
  if (!n || !isNum(nowMs) || nowMs < timesMs[0] || nowMs > timesMs[n - 1]) return { index: -1, inRange: false };
  return { index: valueIndexAt(timesMs, () => true, nowMs), inRange: true };
}

/** A, B, ... Z, AA, AB ... */
export function windowLetter(i) {
  let s = '';
  for (let k = i; k >= 0; k = Math.floor(k / 26) - 1) s = String.fromCharCode(65 + (k % 26)) + s;
  return s;
}

const signed = (v, digits = 0) => {
  const r = Number(v.toFixed(digits));
  return (r < 0 ? MINUS : '') + Math.abs(r).toLocaleString('en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits });
};

/** "28–46 km/h", or "−32 to −27 °C" when a bound is negative (a dash next to a minus sign is unreadable). */
export function fmtSpan(min, max, unit = '', digits = 0) {
  if (!isNum(min) || !isNum(max)) return '\u2014';
  const a = signed(Math.min(min, max), digits), b = signed(Math.max(min, max), digits);
  const body = a === b ? a : (min < 0 || max < 0 ? `${a} to ${b}` : `${a}${DASH}${b}`);
  return unit ? `${body} ${unit}` : body;
}

export function fmtHours(h) {
  if (!isNum(h)) return '\u2014';
  return `${Number.isInteger(h) ? h : h.toFixed(1)} h`;
}

/** "Thu 20 May 04:45" at a fixed UTC offset. */
export function fmtLocal(ms, utcOffsetMinutes = 0) {
  if (!isNum(ms)) return '\u2014';
  const d = new Date(ms + utcOffsetMinutes * 60000);
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()];
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()];
  return `${day} ${d.getUTCDate()} ${mon} ${d.toISOString().slice(11, 16)}`;
}

/** True when at least one model has wind interpolated to altM at some step. */
export function hasUsableWind(series, altM) {
  if (!series || !Array.isArray(series.times) || series.times.length < 2) return false;
  const at = atAltitude(series, altM);
  return Object.values(at.models).some((m) => m.windKmh.some(isNum));
}

const OPEN_METEO = Object.freeze({ text: 'Weather data by Open-Meteo.com', href: 'https://open-meteo.com/' });

/**
 * The attribution link Open-Meteo's CC BY 4.0 terms ask for beside every place its data is
 * shown (core/weather.js LICENCE_NOTES.openMeteoData). Null for sample and replay series.
 */
export function dataAttribution(series) {
  if (!series || series.sample === true || series.meta?.sample === true) return null;
  return series.meta?.source === 'open-meteo' ? OPEN_METEO : null;
}

/**
 * What lead time is counted from, as findWindows options. A series that records when it was
 * fetched uses that time; for any other series core counts from the first step and says so.
 */
export function leadReference(series) {
  const at = series?.meta?.fetchedAt;
  const ms = typeof at === 'string' ? Date.parse(at) : (isNum(at) ? at : NaN);
  return isNum(ms) ? { referenceTimeMs: ms, referenceLabel: 'the time the forecast was fetched' } : {};
}

/**
 * Summit-level wind: per-model values at altM, ensemble median/min/max, and candidate windows
 * when a threshold is given. windows is null without a threshold (the tool supplies none).
 */
export function summitWind(series, altM, thresholdKmh, { sample = false } = {}) {
  // Same lead-time reference on every tab: see leadReference.
  const at = atAltitude(series, altM);
  const wind = Object.fromEntries(Object.entries(at.models).map(([k, m]) => [k, m.windKmh]));
  const stats = ensembleStats(wind);
  const modelNames = Object.keys(at.models).filter((k) => at.models[k].windKmh.some(isNum));
  const windows = isNum(thresholdKmh) && thresholdKmh >= 0 ? findWindows(at, { maxWindKmh: thresholdKmh, thresholdSource: sample ? 'sample value' : 'user input', ...leadReference(series) }) : null;
  return { at, wind, stats, modelNames, windows, timesMs: at.timesMs };
}

/**
 * Display fields for one candidate window. Wording of the label, the agreement level, its
 * reasons, caveat and basis is passed through from the core unchanged.
 */
export function windowDisplay(w, i, { utcOffsetMinutes = 0, zoneLabel = '' } = {}) {
  const letter = windowLetter(i);
  const openEnded = w.touchesSeriesStart || w.touchesSeriesEnd;
  const edge = w.touchesSeriesStart && w.touchesSeriesEnd ? 'runs past both ends of the data'
    : w.touchesSeriesEnd ? 'runs to the end of the data' : w.touchesSeriesStart ? 'begins at or before the start of the data' : null;
  const ag = w.modelAgreement;
  const startMs = Date.parse(w.start), endMs = Date.parse(w.end);
  const zone = zoneLabel ? ` ${zoneLabel}` : '';
  return {
    letter,
    title: `${w.label} ${letter}`,
    startMs, endMs,
    when: `${fmtLocal(startMs, utcOffsetMinutes)} to ${fmtLocal(endMs, utcOffsetMinutes)}${zone}`,
    length: openEnded ? `at least ${fmtHours(w.hours)}` : fmtHours(w.hours),
    lengthNote: edge ? `${edge}, so its true length is unknown` : null,
    agreementLevel: ag.level,
    agreementText: ag.level ? `model agreement: ${ag.level}` : 'model agreement: not applicable',
    chartLabel: `${letter} \u00b7 ${openEnded ? '\u2265 ' : ''}${fmtHours(w.hours)} \u00b7 agreement ${ag.level ?? 'n/a'}`,
    wind: `${fmtSpan(w.windKmh.min, w.windKmh.max, 'km/h')} across models`,
    headroom: `${signed(w.headroomKmh, Math.abs(w.headroomKmh) < 10 ? 1 : 0)} km/h below the limit at the highest forecast value`,
    spread: `largest model spread ${signed(w.maxSpreadKmh, 0)} km/h`,
    models: w.minModels < 2 ? 'from one model only: nothing checks it' : `${w.minModels} models with data throughout`,
    lead: isNum(w.leadHours) && ag.components?.leadMeasuredFrom
      ? `starts ${fmtHours(Math.round(w.leadHours))} after ${ag.components.leadMeasuredFrom}` : null,
    reasons: ag.reasons,
    caveat: ag.caveat,
    basis: ag.basis,
  };
}

export const CELL_CLASSES = Object.freeze({
  under: { glyph: '\u2013', text: 'at or below the limit for the whole cell' },
  crosses: { glyph: '~', text: 'crosses the limit within the cell' },
  over: { glyph: '\u00d7', text: 'above the limit for the whole cell' },
  part: { glyph: '?', text: 'at or below the limit where there is data, but some hours have none' },
  nodata: { glyph: '?', text: 'no data' },
});

/** A cell is classed on the lowest and highest value inside it, so no extra margin is invented. */
export function classifyCell(min, max, thresholdKmh) {
  if (!isNum(min) || !isNum(max) || !isNum(thresholdKmh)) return 'nodata';
  if (max <= thresholdKmh) return 'under';
  if (min > thresholdKmh) return 'over';
  return 'crosses';
}

/** Cell length in hours: the series step when it is coarse, otherwise the step count that keeps a row near maxCells. */
export function chooseBinHours(timesMs, maxCells = 24) {
  const n = timesMs.length;
  if (n < 2) return 1;
  const steps = [];
  for (let i = 1; i < n; i++) steps.push(timesMs[i] - timesMs[i - 1]);
  steps.sort((a, b) => a - b);
  const stepH = steps[Math.floor(steps.length / 2)] / HOUR_MS;
  const spanH = (timesMs[n - 1] - timesMs[0]) / HOUR_MS + stepH;
  for (const h of [1, 3, 6, 12, 24]) if (h >= stepH && spanH / h <= maxCells) return h;
  return 24;
}

/**
 * Model-agreement strip: one row per model, one cell per binHours block, each classed against
 * the user's threshold. Bins are anchored on local midnight so cells line up with the day ticks.
 */
export function agreementStrip(windByModel, timesMs, thresholdKmh, { binHours = null, utcOffsetMinutes = 0, maxCells = 24 } = {}) {
  const bh = binHours ?? chooseBinHours(timesMs, maxCells);
  const binMs = bh * HOUR_MS;
  const off = utcOffsetMinutes * 60000;
  const first = Math.floor((timesMs[0] + off) / binMs) * binMs - off;
  const count = Math.max(1, Math.floor((timesMs[timesMs.length - 1] - first) / binMs) + 1);
  const bins = Array.from({ length: count }, (_, b) => ({ startMs: first + b * binMs, endMs: first + (b + 1) * binMs }));
  const rows = Object.entries(windByModel).map(([model, values]) => {
    const cells = bins.map((bin) => ({ ...bin, min: null, max: null, cls: 'nodata', steps: 0, withData: 0 }));
    timesMs.forEach((t, i) => {
      const v = values[i];
      const c = cells[Math.floor((t - first) / binMs)];
      if (c) c.steps++;
      if (!c || !isNum(v)) return;
      c.withData++;
      c.min = c.min === null ? v : Math.min(c.min, v);
      c.max = c.max === null ? v : Math.max(c.max, v);
    });
    // Hours without data are not calm hours: a cell is under the limit only when every step in it is.
    for (const c of cells) { c.cls = classifyCell(c.min, c.max, thresholdKmh); if (c.cls === 'under' && c.withData < c.steps) c.cls = 'part'; }
    const counts = { under: 0, crosses: 0, over: 0, part: 0, nodata: 0 };
    for (const c of cells) counts[c.cls]++;
    return { model, cells, counts };
  });
  return { binHours: bh, bins, rows };
}

/** Sentence for a strip row, for readers who cannot see the cells. */
export function stripRowSummary(row, binHours) {
  const { counts } = row;
  const part = (n, text) => (n ? `${n} ${text}` : null);
  const parts = [
    part(counts.under, 'at or below'), part(counts.crosses, 'crossing'), part(counts.over, 'above'), part(counts.part, 'with data for some hours only'), part(counts.nodata, 'with no data'),
  ].filter(Boolean);
  return `${row.model}: of ${row.cells.length} ${binHours}-hour cells, ${parts.join(', ')} (against the limit).`;
}

const BAND_TEXT = {
  'above-freezing-no-frostbite-time': 'no frostbite time (wind chill above freezing)',
  'over-30-min': 'over 30 min',
  '7-to-30-min': '7\u201330 min',
  '1-to-7-min': '1\u20137 min',
  'under-1-min': 'under 1 min',
};

/** Frostbite-time band for a wind-chill range; when the range spans bands both ends are named, shortest first. */
export function frostbiteSpan(chillMinC, chillMaxC) {
  if (!isNum(chillMinC) || !isNum(chillMaxC)) return null;
  const cold = frostbiteTimeBand(Math.min(chillMinC, chillMaxC));
  const mild = frostbiteTimeBand(Math.max(chillMinC, chillMaxC));
  const text = cold.band === mild.band ? BAND_TEXT[cold.band] : `${BAND_TEXT[cold.band]} to ${BAND_TEXT[mild.band]}`;
  return { text, bands: [cold.band, mild.band], flags: cold.flags, exposedSkinOnly: true };
}

/**
 * Conditions at each waypoint altitude at one time step, as ranges across models. Wind chill is
 * computed per model from that model's own wind and temperature, then the range is taken.
 * Rows come back highest first (in route order from the top down where a height is missing). A waypoint no
 * model level reaches has available:false; so has one with no height given, whose altM is null.
 */
export function routeProfile(series, waypoints, index) {
  const rows = waypoints.map((wp) => {
    const altM = isNum(wp.altM) ? wp.altM : typicalM(wp);
    const base = { id: wp.id, name: wp.name, kind: wp.kind, altM, available: false };
    if (!isNum(altM) || index < 0) return base;
    const at = atAltitude(series, altM);
    const winds = [], temps = [], chills = [];
    let extrapolated = false, inIndexRange = true, bias = null, chillFlags = [];
    for (const m of Object.values(at.models)) {
      const w = m.windKmh[index], t = m.tempC[index];
      if (isNum(w)) winds.push(w);
      if (isNum(t)) temps.push(t);
      if (isNum(w) && isNum(t)) {
        const d = windChillDetail(t, w, { altM });
        chills.push(d.valueC);
        inIndexRange &&= d.withinIndexRange;
        bias = d.biasAtAltitude;
        chillFlags = d.flags;
      }
      extrapolated ||= Boolean(m.extrapolated[index]);
    }
    if (!winds.length) return base;
    const range = (a) => {
      if (!a.length) return null;
      const s = [...a].sort((x, y) => x - y);
      const k = s.length;
      return { min: s[0], max: s[k - 1], median: k % 2 ? s[(k - 1) / 2] : (s[k / 2 - 1] + s[k / 2]) / 2 };
    };
    const chill = range(chills);
    return {
      ...base, available: true, modelCount: winds.length, extrapolated,
      windKmh: range(winds), tempC: range(temps), windChillC: chill,
      windChillWithinIndexRange: chills.length ? inIndexRange : null,
      windChillBias: bias, windChillFlags: chillFlags,
      frostbite: chill ? frostbiteSpan(chill.min, chill.max) : null,
    };
  });
  return rows.every((r) => isNum(r.altM)) ? rows.sort((a, b) => b.altM - a.altM) : rows.reverse();
}

/** Pressure and West-equivalent altitude at altM for one step, as ranges across models. */
export function apparentAltitude(series, altM, index) {
  const sp = summitPressure(series, altM);
  const eq = sp.equivalentAltitudeM[index] ?? null;
  const p = sp.pressureHpa[index] ?? null;
  return {
    altM, available: Boolean(eq && isNum(eq.median)),
    pressureHpa: p, equivalentAltitudeM: eq,
    shiftM: eq && isNum(eq.min) ? { min: eq.min - altM, max: eq.max - altM } : null,
    trend24hHpa: sp.trend24hHpa[index] ?? null,
    westClimatologyHpa: sp.westClimatologyHpa,
    modelCount: sp.modelCount[index] ?? 0,
    missingModels: Object.entries(atAltitude(series, altM).models).filter(([, m]) => !isNum(m.pressureHpa[index])).map(([k]) => k),
    notes: sp.notes, verified: sp.verified,
  };
}

const LICENCE_TITLES = {
  openMeteoHostedApi: 'Open-Meteo hosted API',
  openMeteoData: 'Open-Meteo data',
  openMeteoSelfHosted: 'Self-hosting',
  ecmwfOpenData: 'ECMWF open data',
  gfs: 'NOAA GFS',
  era5: 'ERA5',
  note: 'Before sharing',
};

/** LICENCE_NOTES as a list for display; the text is the core's, unchanged. */
export function licenceItems(notes = LICENCE_NOTES) {
  return Object.entries(notes)
    .filter(([, v]) => typeof v === 'string')
    .map(([key, text]) => ({ key, title: LICENCE_TITLES[key] ?? key, text }));
}

/** Request parameters for a peak's live forecast. */
export function forecastParams(peak, { days = 7 } = {}) {
  return { lat: peak.lat, lon: peak.lon, elevationM: peak.elevationM, days };
}

/** Message for a failed live load, in plain words, keeping the underlying error text. */
export function loadErrorMessage(err, { online = true } = {}) {
  const detail = err?.message ? String(err.message) : String(err);
  const lead = online === false
    ? 'This device reports that it is offline, so the live forecast could not be requested.'
    : 'The request did not succeed. The forecast service may be unreachable from this network, or it answered in a form this tool does not recognise.';
  return { lead, detail };
}
