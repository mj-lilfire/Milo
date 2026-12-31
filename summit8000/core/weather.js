// Forecast layer for Summit 8000. Works offline on parsed JSON; fetching is optional and injected.
// Source for every constant: research_notes/.../weather_sources.md ("WS") and physiology_models.md ("PM").
// All figures in those notes are unverified at source; that status is carried in FLAGS and `verified` fields.
// This module describes conditions. It never issues a go/no-go verdict.

export const DEFAULT_BASE_URL = 'https://api.open-meteo.com/v1/forecast';
// 250-500 hPa bracket 7000-8850 m (WS s1 inference); 600 and 700 hPa are added so base camps below about
// 5,300 m are interpolated rather than left null. All six are documented forecast-API levels; 350 hPa is not.
export const DEFAULT_PRESSURE_LEVELS_HPA = [250, 300, 400, 500, 600, 700];
// Identifiers as read from the Open-Meteo docs model selector on 2026-12-29 (see FLAGS); not tested live.
// WS s1: Open-Meteo's ECMWF IFS 9 km product has no pressure levels, so the 0.25 degree model is used.
export const DEFAULT_MODELS = ['ecmwf_ifs025', 'ncep_gfs_seamless', 'dwd_icon_seamless'];
// Not requested by default: AIFS is 6-hourly at source and only interpolated to hourly.
export const OPTIONAL_MODELS = ['ecmwf_aifs025_single'];
// Identifiers this module sent before 2026-12-29, as they appear in stored series. parseOpenMeteo keeps
// whatever key the data carries; use canonicalModelId to compare or label old and new data together.
export const LEGACY_MODEL_IDS = Object.freeze({ gfs_seamless: 'ncep_gfs_seamless', icon_seamless: 'dwd_icon_seamless' });
export const canonicalModelId = (id) => (Object.hasOwn(LEGACY_MODEL_IDS, id) ? LEGACY_MODEL_IDS[id] : id);
export const SURFACE_VARIABLES = [
  'temperature_2m', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m',
  'surface_pressure', 'pressure_msl', 'precipitation', 'snowfall', 'cloud_cover', 'freezing_level_height',
];
const LEVEL_VARIABLES = ['wind_speed', 'wind_direction', 'temperature', 'geopotential_height'];
const LEVEL_FIELD = {
  wind_speed: 'windKmh', windspeed: 'windKmh',
  wind_direction: 'windDirDeg', winddirection: 'windDirDeg',
  temperature: 'tempC', geopotential_height: 'geopotentialM',
};
const LEVEL_FIELDS = ['windKmh', 'windDirDeg', 'tempC', 'geopotentialM'];

export const CANDIDATE_LABEL = 'candidate window';

// Open-Meteo and ECMWF entries were read on their terms/licence pages on 2026-12-29. The GFS and ERA5 entries
// are still from search-result extracts, so `verified` stays false for the set.
export const LICENCE_NOTES = Object.freeze({
  verified: false,
  openMeteoHostedApi: 'Free hosted API: non-commercial use only, no service guarantee. Stated caps: under 10,000 calls/day, 5,000/hour, 600/minute, applied per IP address and application.',
  openMeteoData: "Data licensed CC BY 4.0. A link must be shown next to any place the data is displayed, for example 'Weather data by Open-Meteo.com' linking to https://open-meteo.com/.",
  openMeteoSelfHosted: 'Server source is AGPLv3 and can be self-hosted; pass baseUrl to buildForecastUrl to use a self-hosted instance.',
  ecmwfOpenData: 'ECMWF open data (IFS at 0.25 and, since 20 October 2026, 0.1 degree; AIFS at 0.25 degree): CC-BY-4.0 plus the ECMWF Terms of Use; redistribution and commercial use allowed with attribution. Portal keeps only the most recent 12 runs (about 2-3 days).',
  gfs: 'NOAA GFS: freely distributed via NOMADS and the AWS open-data registry. US-government public-domain status was not confirmed by any retrieved source.',
  era5: 'ERA5: described in an ECMWF/C3S metadata record as "CC BY (only attribution requested)"; exact wording on the CDS dataset page was not read. CDS needs a free account and API key.',
  note: 'Re-check every term on the primary licence page before sharing or selling anything built on these feeds.',
});

/** How far the reading of the forecast service's answers has been checked. Two answers for Everest, 7 days, 3 models: 504 values and the times of the first agreed with a calculation by hand; the second was loaded by the page itself in the Unreal app, and six hours at three heights agreed. */
export const SHAPE_CHECK = 'checked against two real answers, 31 Dec 2026; missing hours in a real answer not yet seen';

export const FLAGS = Object.freeze([
  'Open-Meteo request parameters (latitude, longitude, elevation, hourly, models, forecast_days 0-16, wind_speed_unit, temperature_unit, timezone) and the pressure-level variable names were checked against the documentation pages on 2026-12-29. The way an answer is read was checked against two real answers, 31 Dec 2026 (Everest, 7 days): 504 values and the times agreed with a calculation by hand. Missing hours in a real answer were not yet seen.',
  'Open-Meteo model identifiers read from the docs model selector on 2026-12-29: ecmwf_ifs025, ecmwf_aifs025_single, ncep_gfs_seamless, dwd_icon_seamless. The older gfs_seamless and icon_seamless no longer appear in the docs; whether the API still accepts them was not tested.',
  'The per-model key suffix convention (<variable>_<model>) in multi-model responses is the one a real answer used on 31 Dec 2026, for ecmwf_ifs025, ncep_gfs_seamless and dwd_icon_seamless.',
  '350 hPa is not a documented level of the Open-Meteo forecast API (levels: 1000...500, 400, 300, 250...30) or of ECMWF open data; it is listed only on the GFS API page. Whether requesting an unlisted level returns nulls or an error was not tested.',
  "ECMWF models reach Open-Meteo as 3-hourly data (6-hourly after 144 h; AIFS 6-hourly throughout) and are interpolated to hourly, so short wind peaks can be smoothed. ECMWF's 06 and 18 UTC open-data runs stop at 144 h.",
  'Values at altitude are free-air estimates interpolated between pressure levels. Ridge-crest speed-up and lee effects mean real gusts can exceed them.',
  'Global models at about 0.25 degree cannot represent an 8000 m summit; local wind, convection and snowfall amounts are not reliably captured.',
  'No authoritative go/no-go wind threshold exists. The window threshold is a user input and windows are candidates only.',
  'Each window carries modelAgreement: how closely the models agree with each other, from AGREEMENT_HEURISTIC (a design assumption with no source). It is not confidence that the window will occur: models that agree can all be wrong at an 8000 m summit, and a season is recorded where forecasts suggested a long window and the winds won.',
  'Lead time is measured from the reference time the caller supplies (the model run time or the current time), otherwise from the first timestamp of the series; the model run time is not read from the response.',
  'Units: wind and temperature are converted from the units the response declares; a missing unit is assumed to be the one buildForecastUrl requests and is flagged; an unrecognised wind or temperature unit is stored as null and flagged.',
  'West pressure equation constants are as quoted in the research notes (unverified at source); its inverse is worked out from them. West was fitted to low-latitude atmospheres and is not validated for the Karakoram.',
  'ERA5 CSV parsing is a stub: the notes do not describe the Copernicus point time-series CSV columns.',
  'No station ground truth exists above base camp on thirteen of the fourteen peaks; model output there is unvalidated.',
]);

// Design assumption, not sourced. Exposed so a reviewer can see and change it.
export const AGREEMENT_HEURISTIC = Object.freeze({
  verified: false,
  source: 'design assumption (the research notes suggest spread, model agreement and lead time as the inputs; no numbers are given)',
  minModelsForHigher: 3,
  higherMaxSpreadFraction: 0.2, // max model spread as a fraction of the user threshold
  lowSpreadFraction: 0.5,
  higherMaxLeadHours: 72,
  lowLeadHours: 120,
  // 'higher' also needs the highest forecast wind to sit this fraction of the threshold below it,
  // and by at least the model spread: free-air values understate ridge gusts (WS s6).
  higherMinHeadroomFraction: 0.2,
});

export const AGREEMENT_CAVEAT = 'Agreement between models is not confidence that the window will occur. Global models share the same blind spots at an 8000 m summit, and real ridge gusts can exceed the free-air value.';

/** The longest gap between two values that is bridged. Never used beyond the last value or before the first. Tool convention. */
export const MAX_BRIDGE_HOURS = 1.5;
/** A forecast fetched longer ago than this is called old. Tool convention, with no source. */
export const OLD_AFTER_HOURS = 12;

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const HOUR = 3.6e6;

/**
 * The step whose value stands for the time t, or -1 when there is none: a value at t itself, or values on both
 * sides of it no more than MAX_BRIDGE_HOURS apart (then the nearer one). has(i): whether step i has a value.
 */
export function valueIndexAt(timesMs, has, t) {
  if (!Array.isArray(timesMs) || !isNum(t)) return -1;
  let a = -1, b = -1;
  for (let i = 0; i < timesMs.length; i++) {
    if (!isNum(timesMs[i]) || !has(i)) continue;
    if (timesMs[i] <= t && (a < 0 || timesMs[i] >= timesMs[a])) a = i;
    if (timesMs[i] >= t && (b < 0 || timesMs[i] < timesMs[b])) b = i;
  }
  if (a < 0 || b < 0 || timesMs[b] - timesMs[a] > MAX_BRIDGE_HOURS * HOUR) return -1;
  return t - timesMs[a] <= timesMs[b] - t ? a : b;
}

/**
 * How much of the time from t0 to t1 has values: { totalHours, knownHours, coverage: 'full'|'partial'|'none', known: [{ fromMs, toMs }] }.
 * Time counts as known between two values no more than MAX_BRIDGE_HOURS apart, and nowhere else.
 */
export function coverageOver(timesMs, has, t0, t1) {
  const at = timesMs.filter((t, i) => isNum(t) && has(i)).sort((p, q) => p - q);
  const known = [];
  for (let i = 1; i < at.length; i++) {
    if (at[i] - at[i - 1] > MAX_BRIDGE_HOURS * HOUR) continue;
    const a = Math.max(t0, at[i - 1]), b = Math.min(t1, at[i]);
    if (b <= a) continue;
    const last = known[known.length - 1];
    if (last && last.toMs === a) last.toMs = b; else known.push({ fromMs: a, toMs: b });
  }
  const ms = known.reduce((s, k) => s + k.toMs - k.fromMs, 0), total = t1 - t0;
  const any = ms > 0 || at.some((t) => t >= t0 && t <= t1);
  return { totalHours: total / HOUR, knownHours: ms / HOUR, coverage: !any ? 'none' : ms >= total ? 'full' : 'partial', known };
}

/**
 * Where a range over several models rests on fewer of them, whatever the wind limit. perModel: { name: values }.
 * Returns { total, absent: [name], gaps: [{ model, startIndex, endIndex, fromMs, toMs, fromStart, untilEnd }] }.
 * Only steps where some other model has a value count: where none has, there is no figure to narrow.
 */
export function modelGaps(timesMs, perModel) {
  const names = Object.keys(perModel), n = timesMs.length;
  const some = (i) => names.some((k) => isNum(perModel[k]?.[i]));
  const absent = names.filter((k) => !perModel[k]?.some(isNum)), gaps = [];
  for (const model of names) {
    if (absent.includes(model)) continue;
    let from = -1, to = -1;
    for (let i = 0; i <= n; i++) {
      if (i < n && !isNum(perModel[model][i])) { if (some(i)) { if (from < 0) from = i; to = i; } continue; }
      if (from >= 0) gaps.push({ model, startIndex: from, endIndex: to, fromMs: timesMs[from], toMs: timesMs[to], fromStart: !perModel[model].slice(0, from).some(isNum), untilEnd: i === n });
      from = -1;
    }
  }
  return { total: names.length, absent, gaps };
}

const numOrNull = (v) => (isNum(v) ? v : null);

// ---------------------------------------------------------------------------------------------
// Request
// ---------------------------------------------------------------------------------------------

export function buildForecastUrl({
  lat, lon, elevationM, models = DEFAULT_MODELS, pressureLevelsHpa = DEFAULT_PRESSURE_LEVELS_HPA,
  days = 7, baseUrl = DEFAULT_BASE_URL, surfaceVariables = SURFACE_VARIABLES,
} = {}) {
  if (!isNum(lat) || !isNum(lon)) throw new TypeError('buildForecastUrl: lat and lon must be finite numbers');
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) throw new RangeError('buildForecastUrl: lat/lon out of range');
  const hourly = [...surfaceVariables];
  for (const hpa of pressureLevelsHpa) for (const v of LEVEL_VARIABLES) hourly.push(`${v}_${hpa}hPa`);
  const p = [`latitude=${lat}`, `longitude=${lon}`];
  // WS s1: `elevation` drives Open-Meteo's surface downscaling; 'nan' returns the grid-cell average height.
  if (elevationM === 'nan' || (typeof elevationM === 'number' && Number.isNaN(elevationM))) p.push('elevation=nan');
  else if (isNum(elevationM)) p.push(`elevation=${elevationM}`);
  p.push(`hourly=${hourly.join(',')}`);
  if (models && models.length) p.push(`models=${models.join(',')}`);
  // forecast_days is documented as Integer (0-16), default 7.
  p.push(`forecast_days=${Math.min(16, Math.max(1, Math.round(days)))}`);
  p.push('wind_speed_unit=kmh', 'temperature_unit=celsius', 'timezone=GMT');
  return `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}${p.join('&')}`;
}

// Thin optional fetch. `fetch` must be injected so core code never touches the network on its own.
export async function fetchForecast(params, { fetch } = {}) {
  if (typeof fetch !== 'function') throw new TypeError('fetchForecast: pass { fetch } explicitly');
  const url = buildForecastUrl(params);
  const res = await fetch(url);
  if (!res || !res.ok) throw new Error(`fetchForecast: HTTP ${res ? res.status : 'no response'}`);
  const series = parseOpenMeteo(await res.json());
  series.meta.url = url;
  return series;
}

// ---------------------------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------------------------

function toMs(t, utcOffsetSeconds = 0) {
  if (isNum(t)) return t < 1e11 ? t * 1000 : t; // unix seconds or ms
  if (typeof t !== 'string') return null;
  const hasZone = /(Z|[+-]\d\d:?\d\d)$/.test(t);
  const ms = Date.parse(hasZone ? t : `${t}Z`);
  if (Number.isNaN(ms)) return null;
  return hasZone ? ms : ms - utcOffsetSeconds * 1000;
}

// Unit handling. Each returns { f, add } to convert to the internal unit, or null when the unit is not
// recognised. A missing unit is not the same as an unrecognised one: the caller assumes and flags it.
function windConv(unit) {
  const u = String(unit).trim().toLowerCase();
  if (u === 'km/h' || u === 'kmh' || u === 'kph') return { f: 1, add: 0 };
  if (u === 'm/s' || u === 'ms') return { f: 3.6, add: 0 };
  if (u === 'mp/h' || u === 'mph') return { f: 1.609344, add: 0 };
  if (u === 'kn' || u === 'kt' || u === 'knots') return { f: 1.852, add: 0 };
  return null;
}
function tempConv(unit) {
  const u = String(unit).trim().toLowerCase().replace(/^°/, '');
  if (u === 'c' || u === 'celsius') return { f: 1, add: 0 };
  if (u === 'f' || u === 'fahrenheit') return { f: 5 / 9, add: -160 / 9 };
  if (u === 'k' || u === 'kelvin') return { f: 1, add: -273.15 };
  return null;
}
function heightConv(unit) {
  const u = String(unit).trim().toLowerCase();
  if (u === 'm' || u === 'gpm') return { f: 1, add: 0 };
  if (u === 'ft') return { f: 0.3048, add: 0 };
  return null;
}
// Which converter applies to a variable name, and the unit assumed when the response declares none.
function unitRule(variable) {
  if (/^(wind_speed|windspeed|wind_gusts)/.test(variable)) return { conv: windConv, assumed: 'km/h' };
  if (/^temperature/.test(variable)) return { conv: tempConv, assumed: '°C' };
  if (/^(geopotential_height|freezing_level_height)/.test(variable)) return { conv: heightConv, assumed: 'm' };
  return null;
}

const LEVEL_KEY_RE = /^(wind_speed|windspeed|wind_direction|winddirection|temperature|geopotential_height)_(\d+)hPa(?:_(.+))?$/;

// Normalises an Open-Meteo style response. Missing models, missing variables and null values are tolerated:
// absent arrays become all-null arrays of the right length.
export function parseOpenMeteo(json, { defaultModel = 'unspecified', kind = 'forecast' } = {}) {
  if (!json || typeof json !== 'object') throw new TypeError('parseOpenMeteo: expected an object');
  if (json.error) throw new Error(`parseOpenMeteo: API error: ${json.reason || 'unknown'}`);
  const hourly = json.hourly;
  if (!hourly || !Array.isArray(hourly.time)) throw new TypeError('parseOpenMeteo: missing hourly.time');
  const units = json.hourly_units || {};
  const n = hourly.time.length;
  const offset = isNum(json.utc_offset_seconds) ? json.utc_offset_seconds : 0;
  const timesMs = hourly.time.map((t) => toMs(t, offset));
  const times = timesMs.map((ms, i) => (ms === null ? String(hourly.time[i]) : new Date(ms).toISOString()));
  const models = {};
  const flags = [];
  const model = (name) => (models[name] ||= { levels: {}, surface: {} });
  const column = (arr, f = 1, add = 0) => Array.from({ length: n }, (_, i) => (isNum(arr[i]) ? arr[i] * f + add : null));
  const assumedUnits = [];
  // Converts one variable's array using the unit the response declares for it. Level and surface
  // variables go through the same path, so they cannot be treated differently.
  const converted = (key, variable, arr) => {
    const rule = unitRule(variable);
    if (!rule) return column(arr);
    const unit = units[key];
    if (unit === undefined || unit === null || unit === '') {
      assumedUnits.push(key);
      return column(arr);
    }
    const c = rule.conv(unit);
    if (!c) {
      flags.push(`${key}: unrecognised unit "${unit}"; values dropped (stored as null) rather than guessed`);
      return new Array(n).fill(null);
    }
    return column(arr, c.f, c.add);
  };

  for (const [key, arr] of Object.entries(hourly)) {
    if (key === 'time' || !Array.isArray(arr)) continue;
    const lm = key.match(LEVEL_KEY_RE);
    if (lm) {
      const lvl = (model(lm[3] || defaultModel).levels[Number(lm[2])] ||= {});
      lvl[LEVEL_FIELD[lm[1]]] = converted(key, lm[1], arr);
      continue;
    }
    const sv = SURFACE_VARIABLES.find((v) => key === v || key.startsWith(`${v}_`));
    if (sv) {
      const name = key === sv ? defaultModel : key.slice(sv.length + 1);
      model(name).surface[sv] = converted(key, sv, arr);
    }
  }
  if (assumedUnits.length) {
    flags.push(`no unit declared for ${assumedUnits.length} variable(s) (${assumedUnits.slice(0, 4).join(', ')}${assumedUnits.length > 4 ? ', ...' : ''}); assumed km/h, °C and m as buildForecastUrl requests`);
  }
  const empty = () => new Array(n).fill(null);
  for (const [name, m] of Object.entries(models)) {
    for (const lvl of Object.values(m.levels)) for (const f of LEVEL_FIELDS) lvl[f] ||= empty();
    const hasLevelData = Object.values(m.levels).some((l) => l.geopotentialM.some(isNum));
    if (!hasLevelData) flags.push(`model ${name}: no usable pressure-level geopotential height; it cannot be interpolated to altitude`);
  }
  if (!Object.keys(models).length) flags.push('no recognised variables in response');
  if (timesMs.some((t) => t === null)) flags.push('some timestamps could not be parsed');

  return {
    times, timesMs, models,
    meta: {
      kind, source: 'open-meteo', verifiedShape: kind === 'forecast', // see SHAPE_CHECK; an answer of the archive was not checked
      lat: numOrNull(json.latitude), lon: numOrNull(json.longitude),
      // With an explicit or default `elevation` this is the downscaling height, not model terrain (WS s1).
      responseElevationM: numOrNull(json.elevation),
    },
    flags,
  };
}

// ---------------------------------------------------------------------------------------------
// Interpolation to altitude
// ---------------------------------------------------------------------------------------------

function lerpDir(a, b, f) {
  if (!isNum(a) || !isNum(b)) return null;
  const d = ((b - a + 540) % 360) - 180; // shortest arc
  return (((a + d * f) % 360) + 360) % 360;
}
const lerp = (a, b, f) => (isNum(a) && isNum(b) ? a + (b - a) * f : null);

function median(sorted) {
  const k = sorted.length;
  if (!k) return null;
  return k % 2 ? sorted[(k - 1) / 2] : (sorted[k / 2 - 1] + sorted[k / 2]) / 2;
}

// Interpolates each model to altM between the two pressure levels whose geopotential heights bracket it.
// Wind and temperature are linear in geopotential height (which is close to linear in ln p); pressure is
// log-linear in height. Outside the level range it extrapolates at most maxExtrapolationM and marks the step.
export function atAltitude(series, altM, { maxExtrapolationM = 300 } = {}) {
  if (!isNum(altM)) throw new TypeError('atAltitude: altM must be a finite number');
  const n = series.times.length;
  const out = {
    altM, times: series.times, timesMs: series.timesMs || series.times.map((t) => toMs(t)), models: {},
    method: 'linear in geopotential height between bracketing pressure levels; pressure log-linear in height',
    gap: null, meta: series.meta ?? null, flags: [...(series.flags || [])],
  };
  for (const [name, m] of Object.entries(series.models || {})) {
    const r = { windKmh: [], windDirDeg: [], tempC: [], pressureHpa: [], bracketHpa: [], extrapolated: [], nearestLevelGapM: [] };
    const lv = Object.entries(m.levels || {}).map(([hpa, d]) => ({ hpa: Number(hpa), d }));
    for (let i = 0; i < n; i++) {
      const pts = lv.filter((l) => isNum(l.d.geopotentialM?.[i])).map((l) => ({ hpa: l.hpa, z: l.d.geopotentialM[i], d: l.d }))
        .sort((a, b) => a.z - b.z);
      let lo = null, hi = null, extra = false;
      for (let k = 0; k + 1 < pts.length; k++) if (pts[k].z <= altM && altM <= pts[k + 1].z) { lo = pts[k]; hi = pts[k + 1]; break; }
      if (!lo && pts.length >= 2) {
        const below = altM < pts[0].z;
        const dist = below ? pts[0].z - altM : altM - pts[pts.length - 1].z;
        if (dist <= maxExtrapolationM) { [lo, hi] = below ? [pts[0], pts[1]] : [pts[pts.length - 2], pts[pts.length - 1]]; extra = true; }
      }
      r.nearestLevelGapM.push(pts.length ? Math.min(...pts.map((p) => Math.abs(p.z - altM))) : null);
      if (!lo || hi.z === lo.z) {
        r.windKmh.push(null); r.windDirDeg.push(null); r.tempC.push(null); r.pressureHpa.push(null);
        r.bracketHpa.push(null); r.extrapolated.push(false);
        continue;
      }
      const f = (altM - lo.z) / (hi.z - lo.z);
      const w = lerp(lo.d.windKmh?.[i], hi.d.windKmh?.[i], f);
      r.windKmh.push(w === null ? null : Math.max(0, w));
      r.windDirDeg.push(lerpDir(lo.d.windDirDeg?.[i], hi.d.windDirDeg?.[i], f));
      r.tempC.push(lerp(lo.d.tempC?.[i], hi.d.tempC?.[i], f));
      r.pressureHpa.push(Math.exp(Math.log(lo.hpa) + f * (Math.log(hi.hpa) - Math.log(lo.hpa))));
      r.bracketHpa.push({ lower: lo.hpa, upper: hi.hpa }); // lower/upper in altitude
      r.extrapolated.push(extra);
    }
    r.medianNearestLevelGapM = median(r.nearestLevelGapM.filter(isNum).sort((a, b) => a - b));
    r.anyExtrapolated = r.extrapolated.some(Boolean);
    out.models[name] = r;
    if (r.anyExtrapolated) out.flags.push(`model ${name}: some steps extrapolated beyond the available pressure levels`);
  }
  const elev = series.meta?.responseElevationM ?? null;
  out.gap = {
    responseElevationM: elev,
    altMinusResponseElevationM: isNum(elev) ? altM - elev : null,
    perModelMedianNearestLevelGapM: Object.fromEntries(Object.entries(out.models).map(([k, v]) => [k, v.medianNearestLevelGapM])),
    note: 'Values are free-air estimates between pressure levels, not surface values. responseElevationM is the height the API reported for its surface fields (model grid-cell height only when downscaling is disabled); model terrain sits far below real 8000 m summits.',
  };
  return out;
}

// ---------------------------------------------------------------------------------------------
// Ensemble statistics
// ---------------------------------------------------------------------------------------------

function columns(perModelValues) {
  const arrays = Array.isArray(perModelValues) ? perModelValues : Object.values(perModelValues || {});
  const list = arrays.filter(Array.isArray);
  return { list, n: list.reduce((a, b) => Math.max(a, b.length), 0) };
}

// perModelValues: { model: number[] } or number[][]. Nulls are skipped per time step.
// spread = max - min across models; null where no model has a value.
export function ensembleStats(perModelValues) {
  const { list, n } = columns(perModelValues);
  const out = { count: [], median: [], min: [], max: [], spread: [] };
  for (let i = 0; i < n; i++) {
    const v = list.map((a) => a[i]).filter(isNum).sort((a, b) => a - b);
    out.count.push(v.length);
    out.median.push(median(v));
    out.min.push(v.length ? v[0] : null);
    out.max.push(v.length ? v[v.length - 1] : null);
    out.spread.push(v.length ? v[v.length - 1] - v[0] : null);
  }
  return out;
}

// Per time step: share of models at or below the threshold, and agreement = size of the majority side (0.5..1).
// agreement is null with fewer than two models, because one model cannot agree with itself.
export function modelAgreement(perModelValues, threshold) {
  if (!isNum(threshold)) throw new TypeError('modelAgreement: threshold must be a finite number');
  const { list, n } = columns(perModelValues);
  const out = { count: [], fractionAtOrBelow: [], agreement: [] };
  for (let i = 0; i < n; i++) {
    const v = list.map((a) => a[i]).filter(isNum);
    const frac = v.length ? v.filter((x) => x <= threshold).length / v.length : null;
    out.count.push(v.length);
    out.fractionAtOrBelow.push(frac);
    out.agreement.push(v.length >= 2 ? Math.max(frac, 1 - frac) : null);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Candidate windows
// ---------------------------------------------------------------------------------------------

// Describes how well the models agree with each other over a window. This is deliberately not called
// confidence: it says nothing about whether the models are right. 'higher' needs headroom under the
// threshold as well as agreement, so models clustered just below the line never read as 'higher'.
function describeAgreement({ minModels, maxSpread, minAgreement, leadHours, leadMeasuredFrom, leadReference, threshold, headroom, extrapolated, kind }) {
  const H = AGREEMENT_HEURISTIC;
  const sf = threshold > 0 && isNum(maxSpread) ? maxSpread / threshold : null;
  const hf = threshold > 0 && isNum(headroom) ? headroom / threshold : null;
  const components = {
    minModels, maxSpreadKmh: isNum(maxSpread) ? maxSpread : null, spreadFraction: sf, minAgreement,
    headroomKmh: isNum(headroom) ? headroom : null, headroomFraction: hf,
    leadHours: kind === 'reanalysis' ? null : leadHours, leadMeasuredFrom: kind === 'reanalysis' ? null : leadMeasuredFrom,
    leadReference: kind === 'reanalysis' ? null : leadReference,
    extrapolated,
  };
  const base = { components, notConfidenceInOutcome: true, verified: false };
  if (kind === 'reanalysis') {
    // A replay has no lead time and one reconstruction cannot agree with itself: no forecast level applies.
    return {
      ...base, level: null, kind: 'reanalysis',
      reasons: ['reanalysis replay: a reconstruction of past conditions, not a forecast, so no forecast agreement level applies'],
      caveat: 'Replayed values are reanalysis reconstructions, not observations; local wind in complex terrain is not captured.',
      basis: 'not applicable to reanalysis',
    };
  }
  const reasons = [];
  let low = false, higher = true;
  if (minModels < 2) { low = true; reasons.push('only one model has data in this period; agreement cannot be assessed'); }
  else if (minModels < H.minModelsForHigher) { higher = false; reasons.push(`only ${minModels} models available`); }
  if (isNum(minAgreement) && minAgreement < 1) { low = true; reasons.push('models disagree about whether wind is under the threshold'); }
  if (sf !== null && sf > H.lowSpreadFraction) { low = true; reasons.push('model spread is large relative to the threshold'); }
  else if (sf !== null && sf > H.higherMaxSpreadFraction) { higher = false; reasons.push('moderate model spread'); }
  if (isNum(leadHours) && leadHours > H.lowLeadHours) { low = true; reasons.push(`starts more than ${H.lowLeadHours} h after ${leadMeasuredFrom}`); }
  else if (isNum(leadHours) && leadHours > H.higherMaxLeadHours) { higher = false; reasons.push(`starts more than ${H.higherMaxLeadHours} h after ${leadMeasuredFrom}`); }
  if (extrapolated) { higher = false; reasons.push('some values extrapolated beyond the available pressure levels'); }
  const needHeadroom = Math.max(H.higherMinHeadroomFraction * threshold, isNum(maxSpread) ? maxSpread : 0);
  if (!(isNum(headroom) && headroom > 0 && headroom >= needHeadroom)) {
    higher = false;
    reasons.push(`highest forecast wind is within ${Math.round(H.higherMinHeadroomFraction * 100)} % of the threshold (or within the model spread of it); little headroom for gusts above the free-air value`);
  }
  const level = low ? 'low' : higher ? 'higher' : 'moderate';
  if (!reasons.length) reasons.push('small spread across at least three models at short lead time, with headroom under the threshold');
  return {
    ...base, level, kind: 'forecast', reasons, caveat: AGREEMENT_CAVEAT,
    basis: 'heuristic from model spread, agreement, headroom and lead time; unverified design assumption',
  };
}

// Finds periods where forecast wind stays at or below the user's threshold.
// series: an atAltitude() result, or a parsed series together with opts.altM.
// criterion 'all' (default): every model must be at or below the threshold. 'median': the median must be.
// Every model that reports anywhere in the forecast has to have a value at every step of a window, its start and end
// included: where one has none, before its first value too, there is no window, however calm the others are. dropouts
// names each such stretch (fromStart: before its first value), and hidesWindow says that the rest were under the threshold
// there; absentModels names the models that never reported. An irregular time gap ends a period too.
// thresholdSource: 'user input' (default) or 'sample value', carried into the result.
// hours = time from first to last qualifying sample, so one isolated sample counts as 0 h.
// referenceTimeMs: the time lead is measured from (model run or "now"); defaults to the first timestamp.
// referenceLabel: optional plain-language name for that time (e.g. 'now', 'the model run time') used in reasons.
// Each window's modelAgreement describes agreement between models, not confidence in the outcome; for a
// reanalysis replay (meta.kind 'reanalysis') it carries no level and no lead time.
export function findWindows(series, { maxWindKmh, minHours = 0, altM, criterion = 'all', referenceTimeMs, referenceLabel, thresholdSource = 'user input' } = {}) {
  if (!isNum(maxWindKmh) || maxWindKmh < 0) throw new TypeError('findWindows: maxWindKmh is a required user input (no authoritative threshold exists)');
  if (!isNum(minHours) || minHours < 0) throw new TypeError('findWindows: minHours must be >= 0');
  if (criterion !== 'all' && criterion !== 'median') throw new TypeError("findWindows: criterion must be 'all' or 'median'");
  if (referenceTimeMs !== undefined && !isNum(referenceTimeMs)) throw new TypeError('findWindows: referenceTimeMs must be a finite number');
  let s = series;
  if (Object.values(series.models || {}).some((m) => m && m.levels)) {
    if (!isNum(altM)) throw new TypeError('findWindows: pass altM with a pressure-level series, or pass an atAltitude() result');
    s = atAltitude(series, altM);
  }
  const names = Object.keys(s.models || {});
  const wind = Object.fromEntries(names.map((k) => [k, s.models[k].windKmh || []]));
  const n = s.times.length;
  const timesMs = s.timesMs || s.times.map((t) => toMs(t));
  const kind = s.meta?.kind === 'reanalysis' ? 'reanalysis' : 'forecast';
  const leadFrom = isNum(referenceTimeMs) ? referenceTimeMs : timesMs[0];
  // Plain language: this string is shown to users inside reasons. leadReference is the machine-readable form.
  const leadReference = isNum(referenceTimeMs) ? 'supplied' : 'series-start';
  const leadMeasuredFrom = leadReference === 'series-start' ? 'the first timestamp of the series'
    : (typeof referenceLabel === 'string' && referenceLabel.trim() ? referenceLabel.trim() : 'the reference time supplied');
  const stats = ensembleStats(wind);
  const agree = modelAgreement(wind, maxWindKmh);
  const steps = [];
  for (let i = 1; i < n; i++) if (isNum(timesMs[i]) && isNum(timesMs[i - 1])) steps.push(timesMs[i] - timesMs[i - 1]);
  const stepMs = median(steps.sort((a, b) => a - b));
  const first = Object.fromEntries(names.map((k) => [k, wind[k].findIndex(isNum)]));
  const silent = (i) => names.filter((k) => first[k] >= 0 && !isNum(wind[k][i]));
  const calm = (i) => stats.count[i] > 0 && (criterion === 'all' ? stats.max[i] : stats.median[i]) <= maxWindKmh;
  const ok = (i) => silent(i).length === 0 && calm(i);
  const contiguous = (i) => stepMs === null || (isNum(timesMs[i]) && isNum(timesMs[i - 1]) && timesMs[i] - timesMs[i - 1] <= stepMs * 1.5);

  const windows = [];
  let start = -1;
  const close = (end) => {
    const idx = []; for (let i = start; i <= end; i++) idx.push(i);
    const hours = isNum(timesMs[end]) && isNum(timesMs[start]) ? (timesMs[end] - timesMs[start]) / 3.6e6 : null;
    if (hours === null || hours < minHours) return;
    const pick = (a) => idx.map((i) => a[i]).filter(isNum);
    const maxWind = Math.max(...pick(stats.max));
    const maxSpread = Math.max(...pick(stats.spread));
    const ag = pick(agree.agreement);
    const minModels = Math.min(...idx.map((i) => stats.count[i]));
    const leadHours = kind === 'forecast' && isNum(leadFrom) ? (timesMs[start] - leadFrom) / 3.6e6 : null;
    const minAgreement = ag.length ? Math.min(...ag) : null;
    const headroom = maxWindKmh - maxWind;
    const extrapolated = names.some((k) => idx.some((i) => s.models[k].extrapolated?.[i]));
    windows.push({
      label: CANDIDATE_LABEL, startIndex: start, endIndex: end, start: s.times[start], end: s.times[end], hours,
      // A period touching either edge may continue beyond the data, so its true length is unknown.
      touchesSeriesStart: start === 0 || !contiguous(start) || stats.count[start - 1] === 0 || silent(start - 1).length > 0,
      touchesSeriesEnd: end === n - 1 || !contiguous(end + 1) || stats.count[end + 1] === 0 || silent(end + 1).length > 0,
      windKmh: { min: Math.min(...pick(stats.min)), max: maxWind, medianMax: Math.max(...pick(stats.median)) },
      headroomKmh: headroom,
      maxSpreadKmh: maxSpread, minModels, minAgreement, leadHours,
      modelAgreement: describeAgreement({ minModels, maxSpread, minAgreement, leadHours, leadMeasuredFrom, leadReference, threshold: maxWindKmh, headroom, extrapolated, kind }),
    });
  };
  for (let i = 0; i < n; i++) {
    const good = ok(i);
    if (start >= 0 && (!good || !contiguous(i))) { close(i - 1); start = -1; }
    if (good && start < 0) start = i;
  }
  if (start >= 0) close(n - 1);

  const dropouts = [];
  for (const model of names) {
    let from = -1;
    for (let i = 0; i <= n; i++) {
      if (i < n && silent(i).includes(model)) { if (from < 0) from = i; continue; }
      if (from < 0) continue;
      let hides = false;
      for (let j = from; j < i; j++) hides ||= calm(j);
      dropouts.push({
        model, startIndex: from, endIndex: i - 1, fromMs: timesMs[from], toMs: timesMs[i - 1], untilEnd: i === n, hidesWindow: hides,
        // Its last value before it fell silent, for the explanation only: it stands for no later time.
        // Null for a model that starts late: it had none.
        fromStart: from <= first[model], lastValueKmh: from > first[model] ? wind[model][from - 1] : null, lastValueMs: from > first[model] ? timesMs[from - 1] : null,
      });
      from = -1;
    }
  }

  return {
    label: 'candidate windows', thresholdKmh: maxWindKmh, thresholdSource, minHours, criterion,
    altM: s.altM ?? null, stepHours: stepMs === null ? null : stepMs / 3.6e6, modelsConsidered: names,
    kind,
    windows, dropouts, absentModels: names.filter((k) => first[k] < 0),
    caveats: [
      ...(kind === 'reanalysis' ? ['Reanalysis replay: periods are reconstructions of past conditions, not forecasts and not observations.'] : []),
      AGREEMENT_CAVEAT,
      `Candidate windows are periods where forecast free-air wind is at or below ${thresholdSource === 'user input' ? 'the threshold you entered' : 'a sample threshold, not one of yours'}. They are not a verdict on whether to climb.`,
      'No authoritative wind threshold exists; season reporting uses roughly 30 km/h as a good day and about 50 km/h as an upper limit (unverified).',
      'Real ridge-crest gusts can exceed the free-air estimate; temperature, precipitation, snow conditions and route state are not considered here.',
    ],
  };
}

// ---------------------------------------------------------------------------------------------
// Pressure helpers (plain numbers). These take hPa and say so in their names: core/physiology.js has
// equivalentAltitudeM / inspiredPO2Torr that take Torr, and a shared name hid a silent unit mix-up.
// ---------------------------------------------------------------------------------------------

export const HPA_PER_TORR = 1.3332237;
export const hPaToTorr = (hpa) => (isNum(hpa) ? hpa / HPA_PER_TORR : null);
export const torrToHPa = (torr) => (isNum(torr) ? torr * HPA_PER_TORR : null);

// West model atmosphere, PM s1: PB(Torr) = exp(6.63268 - 0.1112 h - 0.00149 h^2), h in km. Fallback climatology only.
const WEST = { a: 6.63268, b: 0.1112, c: 0.00149 };
export function westPressureHpa(altM) {
  if (!isNum(altM)) return null;
  const h = altM / 1000;
  return torrToHPa(Math.exp(WEST.a - WEST.b * h - WEST.c * h * h));
}

// Inverse of West's equation (PM s1, marked [my calculation] there): the altitude at which the model
// atmosphere has this pressure. A way to express pressure change as metres, not a physiological prediction.
export function equivalentAltitudeFromHpaM(pressureHpa) {
  if (!isNum(pressureHpa) || pressureHpa <= 0) return null;
  const disc = WEST.b * WEST.b + 4 * WEST.c * (WEST.a - Math.log(hPaToTorr(pressureHpa)));
  if (disc < 0) return null;
  return ((-WEST.b + Math.sqrt(disc)) / (2 * WEST.c)) * 1000;
}

// PM s1 [my calculation]: PIO2 = 0.2093 x (PB - 47) Torr, 47 Torr = saturated water vapour at 37 C.
export function inspiredPO2TorrFromHpa(pressureHpa) {
  const pb = hPaToTorr(pressureHpa);
  return pb === null ? null : 0.2093 * (pb - 47);
}

// Pressure change over a trailing interval, per time step (negative = falling). WS s4 infers that a fall of
// several hPa at summit height is a storm precursor worth flagging; no threshold is sourced, so none is applied.
export function pressureTrend(pressureHpa, timesMs, hours = 24) {
  return pressureHpa.map((p, i) => {
    if (!isNum(p) || !isNum(timesMs[i])) return null;
    const target = timesMs[i] - hours * 3.6e6;
    for (let j = i - 1; j >= 0; j--) {
      if (!isNum(timesMs[j]) || timesMs[j] > target) continue;
      return timesMs[j] === target && isNum(pressureHpa[j]) ? p - pressureHpa[j] : null;
    }
    return null;
  });
}

// Ensemble pressure at altM with the derived quantities physiology needs, all as min/median/max ranges.
export function summitPressure(series, altM) {
  const at = series.models && Object.values(series.models).some((m) => m && m.levels) ? atAltitude(series, altM) : series;
  const st = ensembleStats(Object.fromEntries(Object.entries(at.models).map(([k, v]) => [k, v.pressureHpa || []])));
  const range = (fn, flip = false) => st.median.map((_, i) => (st.count[i] ? {
    min: fn(flip ? st.max[i] : st.min[i]), median: fn(st.median[i]), max: fn(flip ? st.min[i] : st.max[i]),
  } : null));
  const id = (x) => x;
  return {
    altM: at.altM ?? altM, times: at.times, timesMs: at.timesMs, modelCount: st.count,
    pressureHpa: range(id),
    pressureTorr: range(hPaToTorr),
    inspiredPO2Torr: range(inspiredPO2TorrFromHpa),
    equivalentAltitudeM: range(equivalentAltitudeFromHpaM, true), // lower pressure = higher equivalent altitude
    westClimatologyHpa: westPressureHpa(at.altM ?? altM),
    // Only between steps with the same number of models: a model that comes or goes would show as a change of pressure.
    trend24hHpa: pressureTrend(st.median, at.timesMs, 24).map((v, i) => (v !== null && st.count[at.timesMs.indexOf(at.timesMs[i] - 24 * HOUR)] === st.count[i] ? v : null)),
    verified: false,
    notes: [
      'Range is across models only; it understates true uncertainty.',
      'Equivalent altitude uses the inverse West equation (unverified; not validated for the Karakoram).',
    ],
  };
}

// ---------------------------------------------------------------------------------------------
// ERA5 / historical replay
// ---------------------------------------------------------------------------------------------

// A historical loader must produce exactly the normalised series shape, with a single model key (e.g. "era5")
// and meta.kind "reanalysis". The same atAltitude / ensembleStats / findWindows / summitPressure then apply.
export const REPLAY_SERIES_SHAPE = Object.freeze({
  times: 'string[] ISO-8601 UTC, ascending',
  timesMs: 'number[] epoch milliseconds, same length',
  models: '{ <model>: { levels: { <hPa>: { windKmh: (number|null)[], windDirDeg: (number|null)[], tempC: (number|null)[], geopotentialM: (number|null)[] } }, surface: {} } }',
  meta: '{ kind: "reanalysis", source: string, lat, lon, responseElevationM: number|null }',
  flags: 'string[]',
  units: 'wind km/h, direction degrees the wind blows from, temperature C, geopotential HEIGHT in metres (ERA5 geopotential in m2/s2 must be divided by 9.80665 first)',
  caveat: 'Replayed values are reanalysis reconstructions, not observations. Pressure is the most trustworthy replayed variable; ridge gusts and local snowfall the least.',
});

// Builds a replay series from already-decoded arrays, validating lengths. levels: { <hPa>: { windKmh, windDirDeg, tempC, geopotentialM } }.
export function makeReplaySeries({ times, levels, model = 'era5', source = 'era5', lat = null, lon = null, responseElevationM = null }) {
  if (!Array.isArray(times) || !levels || typeof levels !== 'object') throw new TypeError('makeReplaySeries: times[] and levels{} are required');
  const n = times.length;
  const timesMs = times.map((t) => toMs(t));
  if (timesMs.some((t) => t === null)) throw new TypeError('makeReplaySeries: unparseable timestamp');
  const out = {};
  for (const [hpa, d] of Object.entries(levels)) {
    if (!isNum(Number(hpa))) throw new TypeError(`makeReplaySeries: bad pressure level "${hpa}"`);
    out[Number(hpa)] = {};
    for (const f of LEVEL_FIELDS) {
      const a = d[f];
      if (a !== undefined && (!Array.isArray(a) || a.length !== n)) throw new RangeError(`makeReplaySeries: ${hpa} hPa ${f} length does not match times`);
      out[Number(hpa)][f] = a ? a.map(numOrNull) : new Array(n).fill(null);
    }
  }
  return {
    times: timesMs.map((ms) => new Date(ms).toISOString()), timesMs,
    models: { [model]: { levels: out, surface: {} } },
    meta: { kind: 'reanalysis', source, lat, lon, responseElevationM },
    flags: ['reanalysis reconstruction, not observation; local wind in complex terrain is not captured'],
  };
}

// Adapter stub. WS s2 says the CDS ERA5 pressure-level point time-series product exists but neither it nor the
// verified technical notes (checked 2026-12-29) describe its CSV columns, so no parser is written from guesswork. Decode the file elsewhere and call makeReplaySeries.
export function parseCdsTimeseriesCsv() {
  throw new Error('not implemented: Copernicus CDS point time-series CSV columns are not documented in the research notes');
}
