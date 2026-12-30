// What Live, Weather and Plan say about a forecast, in the same words: whose wind limit it is, how old the forecast is,
// which model fell silent, which windows are over, and what on the screen is still sample data. No DOM.
import { OLD_AFTER_HOURS, canonicalModelId, coverageOver, valueIndexAt } from '../../core/weather.js';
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
export const sampleOnScreen = (state) => Boolean(state.scenario) && (sampleParts(state.scenario, state.weatherSeries).any || limitOf(state).sample);

/** "The plan, 2 team positions and the clock are still sample data." or '' when nothing is. The forecast is not named. */
export function stillSample(state) {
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
  const groups = new Map();
  for (const d of result.dropouts) { const k = `${d.startIndex}:${d.endIndex}`; groups.set(k, [...(groups.get(k) ?? []), d]); }
  for (const g of groups.values()) {
    const { fromMs, toMs, untilEnd } = g[0], hides = g.some((d) => d.hidesWindow);
    const span = untilEnd ? `from ${when(fromMs)} on` : fromMs === toMs ? `for ${when(fromMs)}` : `from ${when(fromMs)} to ${when(toMs)}`;
    const last = g.map((d) => `${g.length > 1 ? `${modelName(d.model)} ` : ''}${Math.round(d.lastValueKmh)} km/h for ${when(d.lastValueMs)}`).join(', ');
    out.push(`${list(g.map((d) => modelName(d.model)))} ${g.length > 1 ? 'have' : 'has'} no data ${span}, so no candidate window is given there${hides ? ', although the other models are at or below the limit' : ''}. Last value before that: ${last}.`);
  }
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
