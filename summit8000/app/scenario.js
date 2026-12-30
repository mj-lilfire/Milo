// Deterministic sample expedition for a route: plan, team, tracker fixes, oxygen log,
// decision log and a synthetic multi-model forecast. Everything here is invented for
// rehearsal and demonstration and is flagged sample:true; none of it is observed data.

import { createPlan, createLog, appendLog } from '../core/plan.js';
import { sectionForWaypointPair, routeUtcOffsetMinutes } from '../core/routes.js';
import { DEFAULT_MODELS } from '../core/weather.js';
import { BOTTLES } from '../core/physiology.js';
import { sunDayLandmarks } from './solar.js';
import { hasHeight, typicalM } from '../core/height.js';

const MIN_MS = 60000;
const HOUR_MS = 3600000;

export const SAMPLE_LABEL = 'Sample data';

// Invented values that shape the sample. None is sourced; none is a recommendation.
export const SAMPLE_ASSUMPTIONS = Object.freeze({
  openAfterSunriseMinutes: 45, // the clock opens in daylight: this long after sunrise on a flat horizon there (app/solar.js)
  startLocalMinutes: 23 * 60 + 40, // the push leaves the high camp at 23:40 the evening before ...
  startKeptUpToShare: 0.76, // ... unless the plan would then have more than this share of the ascent behind it at the opening (with fixesPastClockShare: nobody nears the top),
  clockShare: 0.72, // in which case it leaves later that night, so that this share is behind it
  climbRateMPerHour: 110, // used only where the route has no sourced hoursUp for a stretch
  descentShareOfAscentHours: 0.5,
  trackerIntervalMinutes: 10,
  lastFixAgeMinutes: 2, // age of the newest fix at the default clock
  fixesPastClockShare: 0.17, // fixes run on for this share of the planned ascent hours
  thresholdKmh: 50, // starting value for the user's own wind threshold
  forecastHours: 120,
});

export const SAMPLE_FLAGS = Object.freeze([
  'Sample data: the plan, team, tracker fixes, oxygen figures, decision log and forecast are synthetic and deterministic. They are not observations and not a forecast.',
  'Sample leg times use the route\'s sourced hoursUp midpoint where one exists; elsewhere an invented climb rate of 110 m per hour.',
  'Sample tracker fixes are placed on straight lines between listed waypoint positions, not on the mapped route line; some of those positions are unverified.',
  'The local time zone is the route data\'s utcOffsetMinutes (standard civil time for the country of the route\'s base camp). A route without that field falls back to a tool convention from the approach side.',
  'The clock opens 45 minutes after sunrise at the mountain on a flat horizon; the ground around it is not counted. The sample push leaves the high camp at 23:40, or later that night where a team leaving then would be close to the top by sunrise.',
  'The 50 km/h wind threshold is a starting value for the sample only. The threshold is the user\'s own input; no authoritative value exists.',
]);

// Fallback for a route file without utcOffsetMinutes: routes approached from the Tibetan side.
const TIBET_SIDE_ROUTES = new Set(['everest-north-col', 'cho-oyu-nw-ridge', 'shishapangma-north']);

const ZONES = {
  345: { label: 'NPT', name: 'Nepal Time (UTC+5:45)' },
  480: { label: 'CST', name: 'China Standard Time (UTC+8)' },
  300: { label: 'PKT', name: 'Pakistan Standard Time (UTC+5)' },
};

function utcLabel(minutes) {
  const a = Math.abs(minutes);
  return `UTC${minutes < 0 ? '\u2212' : '+'}${Math.floor(a / 60)}${a % 60 ? `:${String(a % 60).padStart(2, '0')}` : ''}`;
}

/**
 * Display time zone for a route: the route data's utcOffsetMinutes (core routeUtcOffsetMinutes),
 * or, for a route file without one, the older tool convention from the approach side.
 */
export function localTimeFor(route, peak) {
  const stated = routeUtcOffsetMinutes(route);
  if (stated !== null) {
    const zone = ZONES[stated] ?? { label: utcLabel(stated), name: utcLabel(stated) };
    return { utcOffsetMinutes: stated, ...zone, source: 'route-data', basis: 'utcOffsetMinutes in the route data: standard civil time for the country of the route\u2019s base camp' };
  }
  const basis = 'tool convention from the approach side; the route data states no UTC offset';
  if (TIBET_SIDE_ROUTES.has(route?.id) || (peak?.countries?.length === 1 && peak.countries[0] === 'China')) {
    return { utcOffsetMinutes: 480, label: 'CST', name: 'China Standard Time (UTC+8)', source: 'convention', basis };
  }
  if (peak?.countries?.includes('Pakistan')) {
    return { utcOffsetMinutes: 300, label: 'PKT', name: 'Pakistan Standard Time (UTC+5)', source: 'convention', basis };
  }
  return { utcOffsetMinutes: 345, label: 'NPT', name: 'Nepal Time (UTC+5:45)', source: 'convention', basis };
}

function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// mulberry32: small seeded generator so the sample is identical on every load.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round = (v, step) => Math.round(v / step) * step;

// Climb hours for a stretch with no sourced time. A waypoint without a height gives none: the climb between the
// nearest waypoints that have one is shared equally by the stretches between them. No height is made up for it.
function inventedHours(wps, i) {
  let a = i, b = i + 1;
  while (a > 0 && !hasHeight(wps[a])) a--;
  while (b < wps.length - 1 && !hasHeight(wps[b])) b++;
  if (!hasHeight(wps[a]) || !hasHeight(wps[b])) return 1;
  return Math.abs(wps[b].altM.typical - wps[a].altM.typical) / SAMPLE_ASSUMPTIONS.climbRateMPerHour / (b - a);
}

function sampleLegs(route) {
  const wps = route.waypoints;
  const top = wps.length - 1;
  let high = 0;
  for (let i = top - 1; i >= 0; i--) {
    if (wps[i].kind === 'camp' || wps[i].kind === 'basecamp') { high = i; break; }
  }
  const legs = [];
  for (let i = high; i < top; i++) {
    const a = wps[i], b = wps[i + 1];
    const sec = sectionForWaypointPair(route, a.id, b.id)?.section ?? null;
    const sourced = sec?.hoursUp ? (sec.hoursUp.min + sec.hoursUp.max) / 2 : null;
    const hours = sourced ?? Math.max(0.5, inventedHours(wps, i));
    const plannedHours = Math.max(0.25, round(hours, 0.05));
    legs.push({
      from: a.id, to: b.id,
      plannedHours: Number(plannedHours.toFixed(2)),
      plannedHoursDown: Number(Math.max(0.25, round(plannedHours * SAMPLE_ASSUMPTIONS.descentShareOfAscentHours, 0.05)).toFixed(2)),
      hoursSourced: sourced !== null,
    });
  }
  return { legs, highIndex: high };
}

// Position after `hours` of planned-pace climbing along the plan legs.
function positionAt(route, legs, hours) {
  let left = Math.max(0, hours);
  const byId = new Map(route.waypoints.map((w) => [w.id, w]));
  for (let i = 0; i < legs.length; i++) {
    const leg = legs[i];
    if (left <= leg.plannedHours || i === legs.length - 1) {
      const t = Math.min(1, left / leg.plannedHours);
      const a = byId.get(leg.from), b = byId.get(leg.to);
      return {
        lat: a.lat + (b.lat - a.lat) * t,
        lon: a.lon + (b.lon - a.lon) * t,
        elevM: hasHeight(a) && hasHeight(b) ? a.altM.typical + (b.altM.typical - a.altM.typical) * t : null,
        legIndex: i, t, basis: [a.id, b.id],
      };
    }
    left -= leg.plannedHours;
  }
  return null;
}

function sampleForecast({ route, peak, startMs, nowMs, seed }) {
  const n = SAMPLE_ASSUMPTIONS.forecastHours;
  const t0 = Math.floor((startMs - 24 * HOUR_MS) / HOUR_MS) * HOUR_MS;
  const timesMs = Array.from({ length: n }, (_, i) => t0 + i * HOUR_MS);
  // Level heights follow West's model atmosphere, the reference core/weather.js uses for
  // equivalent altitude, so the sample pressure at a summit sits near West's figure for it
  // instead of inventing a low-pressure day. The wind factor makes wind rise with height.
  // The levels are core/weather.js DEFAULT_PRESSURE_LEVELS_HPA, the set a live fetch asks for.
  const LEVELS = [
    { hpa: 250, zM: 10970, wind: 1.28, tempC: -43 },
    { hpa: 300, zM: 9680, wind: 1.1, tempC: -34 },
    { hpa: 400, zM: 7580, wind: 0.74, tempC: -20 },
    { hpa: 500, zM: 5880, wind: 0.44, tempC: -8 },
    { hpa: 600, zM: 4440, wind: 0.26, tempC: 0 },
    { hpa: 700, zM: 3185, wind: 0.16, tempC: 8 }, // below the lowest base camp in the dataset
  ];
  const nowTau = (nowMs - t0) / (n * HOUR_MS);
  const lullTau = nowTau + 0.07; // the quiet spell is centred a few hours after the scenario clock
  const models = {};
  DEFAULT_MODELS.forEach((name, k) => {
    const rand = rng(seed + 101 * (k + 1));
    const offset = k - (DEFAULT_MODELS.length - 1) / 2; // -1, 0, 1
    const noise = Array.from({ length: n }, () => rand() - 0.5);
    const levels = {};
    for (const L of LEVELS) {
      const windKmh = [], windDirDeg = [], tempC = [], geopotentialM = [];
      for (let i = 0; i < n; i++) {
        const tau = i / (n - 1);
        const lead = Math.max(0, tau - nowTau);
        const base = 78 - 52 * Math.exp(-(((tau - lullTau) / 0.14) ** 2)) + 18 * tau + 5 * Math.sin(tau * 9 + 3);
        // Models drift apart with lead time, which is what the spread band shows.
        const drift = 1 + offset * (0.07 + 0.3 * lead);
        const smooth = (noise[i] + noise[Math.max(0, i - 1)] + noise[Math.min(n - 1, i + 1)]) / 3;
        windKmh.push(Number(Math.max(2, base * L.wind * drift + smooth * 8 * L.wind).toFixed(1)));
        windDirDeg.push(Number(((280 + 18 * Math.sin(tau * 7 + k) + offset * 8 + 360) % 360).toFixed(0)));
        const localHour = ((timesMs[i] + peak.lon / 15 * HOUR_MS) / HOUR_MS) % 24;
        tempC.push(Number((L.tempC + 2 * Math.sin((localHour - 9) / 24 * 2 * Math.PI) + offset * 0.8 - 3 * tau).toFixed(1)));
        geopotentialM.push(Number((L.zM + 25 * Math.sin(tau * 5 + k) + offset * 6).toFixed(0)));
      }
      levels[L.hpa] = { windKmh, windDirDeg, tempC, geopotentialM };
    }
    models[name] = { levels, surface: {} };
  });
  return {
    sample: true,
    times: timesMs.map((ms) => new Date(ms).toISOString()),
    timesMs,
    models,
    meta: {
      kind: 'forecast', source: 'sample-synthetic', sample: true, verifiedShape: false,
      lat: peak.lat, lon: peak.lon, responseElevationM: null,
      routeId: route.id,
    },
    flags: ['Sample data: synthetic three-model series generated in the browser. It is not a forecast for any real date.'],
  };
}

/**
 * Sample scenario for a route. Pure and deterministic: same route and peak, same output.
 * Shapes: plan is a core/plan.js plan; fixes[memberId] are core/tracking.js fixes;
 * oxygenLog[memberId] is a core/plan.js usage log; forecast is the parsed series shape of
 * core/weather.js (parseOpenMeteo); log is a core/plan.js decision log.
 */
export function buildSampleScenario(route, peak) {
  if (!route || !Array.isArray(route.waypoints) || route.waypoints.length < 2) throw new TypeError('buildSampleScenario: route with waypoints is required');
  if (!peak || !Number.isFinite(peak.lat) || !Number.isFinite(peak.lon)) throw new TypeError('buildSampleScenario: peak with lat and lon is required');
  const seed = hashString(route.id);
  const localTime = localTimeFor(route, peak);
  const { legs, highIndex } = sampleLegs(route);
  const totalHours = legs.reduce((s, l) => s + l.plannedHours, 0);

  // The clock opens in the morning of the 20th. The push left the high camp at 23:40 the evening
  // before, or later in the night where that would have it near the top already; turnaround is on
  // the next half hour after 113 % of the planned ascent.
  const month = localTime.utcOffsetMinutes === 300 ? 6 : 4; // July in the Karakoram, May elsewhere
  const A = SAMPLE_ASSUMPTIONS;
  const dayMs = Date.UTC(2027, month, 20) - localTime.utcOffsetMinutes * MIN_MS; // local midnight
  const nowMs = dayMs + (sunDayLandmarks(dayMs, peak.lat, peak.lon).sunriseMin + A.openAfterSunriseMinutes) * MIN_MS;
  const evening = dayMs - (24 * 60 - A.startLocalMinutes) * MIN_MS;
  const startMs = (nowMs - evening) / HOUR_MS <= totalHours * A.startKeptUpToShare ? evening
    : dayMs + round((nowMs - dayMs) / MIN_MS - totalHours * A.clockShare * 60, 10) * MIN_MS;
  const halfHour = 30 * MIN_MS;
  const turnaroundMs = Math.ceil((startMs + totalHours * 1.13 * HOUR_MS + localTime.utcOffsetMinutes * MIN_MS) / halfHour) * halfHour
    - localTime.utcOffsetMinutes * MIN_MS;

  const bottle = BOTTLES['summit-oxygen-4l'];
  const oxygen = (flowLpmClimb) => ({ bottles: [{ litres: bottle.litres }, { litres: bottle.litres }], flowLpmClimb, flowLpmSleep: 0.5 });
  const wps = route.waypoints;
  const highCamp = wps[highIndex];
  const lowCamp = wps[Math.max(0, highIndex - 2)];
  const roster = [
    { id: 'lead', number: 1, name: 'Lead guide', role: 'guide', status: 'climbing', pace: 1.04, oxygen: oxygen(2) },
    { id: 'climber-a', number: 2, name: 'Climber A', role: 'climber', status: 'climbing', pace: 1.01, oxygen: oxygen(2.5) },
    { id: 'climber-b', number: 3, name: 'Climber B', role: 'climber', status: 'climbing', pace: 0.82, oxygen: oxygen(3.5) },
    { id: 'support', number: 4, name: 'Sherpa support', role: 'support', status: 'holding', holdingAt: highCamp.id, note: 'reserve oxygen', oxygen: oxygen(2) },
    { id: 'base', number: 5, name: 'Radio relay', role: 'coordination', status: 'holding', holdingAt: lowCamp.id, note: 'holding at a low camp', oxygen: null },
  ];

  const plan = Object.freeze({
    ...createPlan({
      route,
      startTime: startMs,
      turnaroundTime: turnaroundMs,
      legs: legs.map(({ from, to, plannedHours, plannedHoursDown }) => ({ from, to, plannedHours, plannedHoursDown })),
      team: roster.map(({ id, name, role, oxygen: o }) => ({ id, name, role, oxygen: o })),
    }),
    sample: true,
  });

  const interval = SAMPLE_ASSUMPTIONS.trackerIntervalMinutes * MIN_MS;
  const lastFixMs = nowMs - SAMPLE_ASSUMPTIONS.lastFixAgeMinutes * MIN_MS;
  const fixTimes = [];
  for (let t = lastFixMs; t >= startMs; t -= interval) fixTimes.unshift(t);
  // Fixes continue past the default clock so the clock can be scrubbed forward in rehearsal.
  // Views use only fixes at or before the clock.
  const lastSampleMs = nowMs + totalHours * SAMPLE_ASSUMPTIONS.fixesPastClockShare * HOUR_MS;
  for (let t = lastFixMs + interval; t <= lastSampleMs; t += interval) fixTimes.push(t);

  const fixes = {};
  const oxygenLog = {};
  for (const m of roster) {
    const rand = rng(seed ^ hashString(m.id));
    const held = m.holdingAt ? wps.find((w) => w.id === m.holdingAt) : null;
    fixes[m.id] = fixTimes.map((t) => {
      // Never past 97 % of the plan, so nobody in the sample has reached the top.
      const p = held
        ? { lat: held.lat, lon: held.lon, elevM: typicalM(held), basis: [held.id] }
        : positionAt(route, legs, Math.min(totalHours * 0.97, (t - startMs) / HOUR_MS * m.pace));
      return {
        time: new Date(t).toISOString(),
        lat: Number((p.lat + (rand() - 0.5) * 0.00006).toFixed(6)), // about +/- 3 m
        lon: Number((p.lon + (rand() - 0.5) * 0.00006).toFixed(6)),
        elevM: p.elevM === null ? null : Number((p.elevM + (rand() - 0.5) * 6).toFixed(1)), // null: no height is given there
        velocityKmh: null, courseDeg: null, event: null, text: null,
        validGpsFix: true, inEmergency: false,
        source: 'sample', sample: true,
        // The waypoints whose listed positions this fix was generated from. A view that does
        // not place one of them on the terrain leaves the fix out (live-logic withholdSampleFixes).
        basisWaypointIds: p.basis,
      };
    });
    oxygenLog[m.id] = m.oxygen && m.status === 'climbing'
      ? [{ time: new Date(startMs).toISOString(), flowLpm: m.oxygen.flowLpmClimb, sample: true }]
      : [];
  }

  const author = 'Expedition leader (sample)';
  const clock = (ms) => new Date(ms + localTime.utcOffsetMinutes * MIN_MS).toISOString().slice(11, 16);
  const short = (w) => w.name.replace(/\s*\(.*\)\s*$/, '');
  let log = createLog();
  log = appendLog(log, { time: startMs, author, text: `Left ${short(highCamp)}, three climbers` });
  if (legs.length > 1) {
    const firstStop = wps.find((w) => w.id === legs[0].to);
    log = appendLog(log, { time: startMs + legs[0].plannedHours / roster[0].pace * HOUR_MS, author, text: `${short(firstStop)}, oxygen checked` });
  }
  log = appendLog(log, { time: nowMs - 18 * MIN_MS, author, text: `Leader confirms ${clock(turnaroundMs)} turnaround` });

  return {
    sample: true,
    label: SAMPLE_LABEL,
    id: `sample-${route.id}`,
    routeId: route.id,
    peakId: peak.id,
    title: 'Summit push, day 2',
    localTime,
    now: new Date(nowMs).toISOString(),
    plan,
    legs: legs.map((l) => ({ ...l, sample: true })),
    team: roster.map(({ pace, oxygen: o, ...m }) => ({ ...m, holdingAt: m.holdingAt ?? null, note: m.note ?? null, usesOxygen: o !== null, sample: true })),
    fixes,
    oxygenLog,
    log,
    forecast: sampleForecast({ route, peak, startMs, nowMs, seed }),
    thresholdKmh: SAMPLE_ASSUMPTIONS.thresholdKmh,
    tracking: { intervalMinutes: SAMPLE_ASSUMPTIONS.trackerIntervalMinutes, source: 'sample', sample: true },
    assumptions: SAMPLE_ASSUMPTIONS,
    flags: SAMPLE_FLAGS,
  };
}
