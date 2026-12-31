// What Live, Weather and Plan say about a forecast, in the same words: whose wind limit it is, how old the forecast is,
// which model fell silent, which windows are over, and what on the screen is still sample data. No DOM.
import { OLD_AFTER_HOURS, atAltitude, canonicalModelId, coverageOver, modelGaps, valueIndexAt } from '../../core/weather.js';
import { hoursKnownText } from '../../core/simulate.js';
import { sampleParts, forecastRow } from './live-logic.js';

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

// Display names, keyed by the identifiers core/weather.js asks for; an older identifier is mapped first.
const MODEL_NAMES = {
  ecmwf_ifs025: 'ECMWF IFS 0.25\u00b0', ecmwf_aifs025_single: 'ECMWF AIFS 0.25\u00b0',
  ncep_gfs_seamless: 'NOAA GFS', dwd_icon_seamless: 'DWD ICON', era5: 'ERA5 reanalysis',
};
export const modelName = (id) => MODEL_NAMES[canonicalModelId(id)] ?? id;
const list = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0]);

// ---------- the wind limit ----------

/** Store patch for a limit the person has set, or has left empty (null). Either way it is theirs from then on. */
export const ownLimit = (kmh) => ({ thresholdKmh: isNum(kmh) && kmh >= 0 ? kmh : null, thresholdIsSample: false });

/** { kmh, sample, whose: 'your limit' | 'the sample limit', Whose } ; kmh null when there is none. */
export function limitOf(state) {
  const kmh = isNum(state?.thresholdKmh) && state.thresholdKmh >= 0 ? state.thresholdKmh : null, sample = kmh !== null && state.thresholdIsSample === true;
  return { kmh, sample, whose: sample ? 'the sample limit' : 'your limit', Whose: sample ? 'Sample limit' : 'Your limit' };
}
export const NO_LIMIT = 'No wind limit is set, so no candidate windows are looked for. Enter your own; no authoritative limit exists.';
export const SAMPLE_LIMIT = 'The limit is a sample value, not yours, until you enter one.';

/** True while anything on the screen is sample data: plan, team, forecast, or a wind limit nobody has set. */
// A team that cannot be read is not known to be the person's own, so the sign stays on.
export const sampleOnScreen = (state) => Boolean(state.scenario) && (!Array.isArray(state.scenario.team) || sampleParts(state.scenario, state.weatherSeries).any || limitOf(state).sample);

/** "The plan, 2 team positions and the clock are still sample data." or '' when nothing is. The forecast is not named. */
export function stillSample(state) {
  if (!Array.isArray(state.scenario?.team)) return '';
  const p = sampleParts(state.scenario, state.weatherSeries), n = p.trackerMembers.length;
  const bits = [p.plan && 'plan', n > 0 && `${n} team position${n === 1 ? '' : 's'}`, limitOf(state).sample && 'wind limit', p.plan && !state.clockReal && 'clock'].filter(Boolean);
  if (!bits.length) return '';
  return `Still sample data: ${list(bits)}.`;
}

// ---------- age ----------

/**
 * { known, old, text, warning, why } for a loaded forecast; null for the sample. realMs is the device's time, not the
 * scenario clock: a forecast ages in real time. "fetched 18 May 04:00 UTC, 3 days ago".
 */
export function forecastAge(series, realMs) {
  if (!series || series.sample === true || series.meta?.sample === true || series.meta?.kind === 'reanalysis') return null;
  const at = typeof series.meta?.fetchedAt === 'number' ? series.meta.fetchedAt : Date.parse(series.meta?.fetchedAt ?? '');
  if (!isNum(at)) return { known: false, old: true, text: 'date of the fetch not known', warning: 'Nobody can say how old this forecast is.', why: null };
  const d = new Date(at), mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()];
  const min = Math.round((realMs - at) / 60000), h = Math.floor(min / 60), n = (v, w) => `${v} ${w}${v === 1 ? '' : 's'}`;
  const age = min < -1 ? 'after the time this device shows' : min < 1 ? 'just now' : min < 60 ? `${n(min, 'minute')} ago` : h < 48 ? `${n(h, 'hour')} ago` : `${n(Math.floor(h / 24), 'day')} ago`;
  const old = min > OLD_AFTER_HOURS * 60 || min < -1;
  const year = d.getUTCFullYear() === new Date(realMs).getUTCFullYear() ? '' : ` ${d.getUTCFullYear()}`;
  return {
    known: true, old, text: `fetched ${d.getUTCDate()} ${mon}${year} ${d.toISOString().slice(11, 16)} UTC, ${age}`,
    warning: min < -1 ? 'The clock of this device or the date of this forecast is wrong.' : old ? 'Old forecast. It is not the weather as now expected: load it again.' : null,
    why: old && min >= -1 ? `Older than ${OLD_AFTER_HOURS} hours counts as old here: a convention of this tool, with no source.` : null,
  };
}

// ---------- models that fell silent ----------

/** Sentences on models without data, [] when every model reports throughout. when(ms) writes a time. */
export function silentText(result, when) {
  if (!result) return [];
  const out = [];
  if (result.absentModels.length) out.push(`${list(result.absentModels.map(modelName))} gave no wind at all in this forecast.`);
  // Models silent over the same stretch are named together.
  const groups = new Map(), many = new Set(result.dropouts.map((d) => d.model).filter((k) => result.dropouts.filter((d) => d.model === k).length > 3));
  for (const k of many) {
    const own = result.dropouts.filter((d) => d.model === k);
    out.push(`${modelName(k)} has no data in ${own.length} stretches, the first from ${when(own[0].fromMs)}, so no candidate window is given in any of them${own.some((d) => d.hidesWindow) ? ', although the other models are at or below the limit in some' : ''}.`);
  }
  for (const d of result.dropouts.filter((x) => !many.has(x.model))) { const k = `${d.startIndex}:${d.endIndex}`; groups.set(k, [...(groups.get(k) ?? []), d]); }
  for (const g of groups.values()) {
    const { fromMs, toMs, untilEnd } = g[0], hides = g.some((d) => d.hidesWindow);
    const late = g[0].fromStart;
    const span = late ? `up to ${when(toMs)}` : untilEnd ? `from ${when(fromMs)} on` : fromMs === toMs ? `for ${when(fromMs)}` : `from ${when(fromMs)} to ${when(toMs)}`;
    const last = late ? '' : g.map((d) => `${g.length > 1 ? `${modelName(d.model)} ` : ''}${Math.round(d.lastValueKmh)} km/h for ${when(d.lastValueMs)}`).join(', ');
    out.push(`${list(g.map((d) => modelName(d.model)))} ${g.length > 1 ? 'have' : 'has'} no data ${span}, so no candidate window is given there${hides ? ', although the other models are at or below the limit' : ''}. ${late ? 'Before that hour it is not known what it would have shown.' : `Last value before that: ${last}.`}`);
  }
  return out;
}

// Values per model at one height, worked out once for a series: { timesMs, wind: { model: [] }, temp: { model: [] } }.
const kept = new WeakMap();
export function modelsAt(series, altM) {
  if (!kept.has(series)) kept.set(series, new Map());
  const byAlt = kept.get(series);
  if (!byAlt.has(altM)) {
    const at = atAltitude(series, altM), of = (k) => Object.fromEntries(Object.entries(at.models).map(([id, v]) => [id, v[k]]));
    byAlt.set(altM, { timesMs: at.timesMs, wind: of('windKmh'), temp: of('tempC') });
  }
  return byAlt.get(altM);
}

const missingAt = (perModel, i) => (Object.values(perModel).some((v) => isNum(v[i])) ? Object.keys(perModel).filter((k) => !isNum(perModel[k][i])) : []);

/** "Range from 2 of 3 models: NOAA GFS has no data for 09:00." or '' when every model has a value. */
export function fewerText(missing, total, hour, what = 'Range') {
  if (!missing.length) return '';
  const left = total - missing.length;
  return `${what === 'Range' && left === 1 ? 'Figure' : what} from ${left} of ${total} models: ${list(missing.map(modelName))} ${missing.length > 1 ? 'have' : 'has'} no data for ${hour}.`;
}

/**
 * The same for a table of places at one step. places: [{ name, altM }]. One sentence for each set of missing models,
 * naming the places only where they differ; temperature and wind chill apart where their models are not those of the wind.
 */
export function fewerAt(series, places, index, hour) {
  if (index < 0) return [];
  const groups = new Map(), known = places.filter((p) => isNum(p.altM));
  let shown = 0;
  for (const p of known) {
    const at = modelsAt(series, p.altM), wind = missingAt(at.wind, index), temp = missingAt(at.temp, index), total = Object.keys(at.wind).length;
    if (total === wind.length || !Object.values(at.wind).some((v) => isNum(v[index]))) continue;
    shown++;
    for (const [what, miss] of [['Range', wind], ['Temperature and wind chill', temp.join() === wind.join() ? [] : temp]]) {
      const text = fewerText(miss, total, hour, what);
      if (text) groups.set(text, [...(groups.get(text) ?? []), p.name]);
    }
  }
  return [...groups].map(([text, names]) => (names.length === shown ? text : `${list(names)}: ${text[0].toLowerCase()}${text.slice(1)}`));
}

/** How many of the models a figure rests on: "2 of 3 models", or '' when it is all of them. */
export function shareAt(series, altM, index) {
  if (index < 0) return '';
  const { wind } = modelsAt(series, altM), miss = missingAt(wind, index), total = Object.keys(wind).length;
  return miss.length ? `${total - miss.length} of ${total} models` : '';
}
/** The models that have a wind figure at a step (every model of the series for index -1). */
export function namesAt(series, altM, index) {
  const { wind } = modelsAt(series, altM);
  return Object.keys(wind).filter((k) => index < 0 || isNum(wind[k][index]));
}

/**
 * The hours in which the chart rests on fewer models, whether or not a limit is set. result: what findWindows gave,
 * or null; the stretches silentText names from it are not named again.
 */
export function narrowText(series, altM, result, when) {
  const { timesMs, wind } = modelsAt(series, altM), { total, absent, gaps } = modelGaps(timesMs, wind), out = [];
  if (absent.length === total) return out;
  if (absent.length && !result) out.push(`${list(absent.map(modelName))} gave no wind at all in this forecast: every range and median is from ${total - absent.length} of ${total} models.`);
  const said = (g) => result?.dropouts.some((d) => d.model === g.model && d.startIndex <= g.startIndex && d.endIndex >= g.endIndex);
  const groups = new Map();
  for (const model of new Set(gaps.map((g) => g.model))) {
    const own = gaps.filter((g) => g.model === model && !said(g));
    if (!own.length) continue;
    const steps = own.reduce((n, g) => n + g.endIndex - g.startIndex + 1, 0);
    const span = (g) => (g.untilEnd ? `from ${when(g.fromMs)} on` : g.fromStart ? `before ${when(timesMs[g.endIndex + 1])}` : g.fromMs === g.toMs ? `for ${when(g.fromMs)}` : `from ${when(g.fromMs)} to ${when(g.toMs)}`);
    const text = own.length > 3 ? `in ${own.length} stretches, ${steps} forecast steps in all, the first ${span(own[0])}` : own.map(span).join(' and ');
    groups.set(text, [...(groups.get(text) ?? []), model]);
  }
  for (const [text, models] of groups) out.push(`${list(models.map(modelName))} ${models.length > 1 ? 'have' : 'has'} no data ${text}: the range and median there are from the other models.`);
  return out;
}

/** "Every model that reports" has a different weight when there is one. '' for two or more. */
export const fewModelsText = (minModels) => (minModels < 2 ? 'From one model only: nothing checks it.' : '');

// ---------- windows ----------

/** Splits windows (with endMs) at the clock: those that ended before it are over and are not offered. */
export function splitWindows(windows, nowMs) {
  const over = windows.filter((w) => isNum(nowMs) && w.endMs < nowMs);
  return { open: windows.filter((w) => !over.includes(w)), over };
}
export const overText = (n) => (n ? `${n} earlier window${n === 1 ? ' is' : 's are'} over and not listed.` : '');

// ---------- values at a time ----------

/** The Live table row for the clock, or one without values where the forecast has none for that time. band: altitudeBand(). */
export function rowAt(band, nowMs) {
  const i = valueIndexAt(band.timesMs, (k) => band.wind.count[k] > 0, nowMs);
  if (i >= 0) return forecastRow(band, band.timesMs[i]);
  const t = band.timesMs, inside = t.length > 0 && nowMs >= t[0] && nowMs <= t[t.length - 1];
  return { index: -1, models: 0, wind: null, temp: null, chill: null, fromDeg: null, stepMs: null, insideSeries: inside };
}

/** '' for a series with wind at every hour; else "wind for 45 of 96 hours; the rest is not known". */
export function seriesGapText(timesMs, count) {
  if (!Array.isArray(timesMs) || timesMs.length < 2) return '';
  const c = coverageOver(timesMs, (i) => count[i] > 0, timesMs[0], timesMs[timesMs.length - 1]);
  return c.coverage === 'full' ? '' : c.coverage === 'none' ? 'no wind data' : hoursKnownText('wind', c);
}
