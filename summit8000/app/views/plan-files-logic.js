// Saving plans to a file and loading them: the file format, the checks, and what a load does to
// the plans that are kept. Pure: no DOM, no storage, no clock.
//
// A file comes from anywhere, so nothing in it is used until it has been read into a fresh object
// by strictPlan: known keys, known types, limits on size and count. Its text is only ever shown
// as text. Wording of the tool's own (the template label) is never taken from a file.

import * as L from './plan-logic.js';
import { validatePlan, NAME_MAX } from './plan-logic.js';

export const KIND = 'summit8000-plans', OLD_KIND = 'summit8000-plan', VERSION = 2;
export const LIMITS = Object.freeze({ bytes: 2_000_000, plans: 60, nights: 366, team: 50, bottles: 60, note: 160, name: NAME_MAX, id: 60 });
export const VERDICT_NOTE = 'A rehearsal of plans: the entries made on the Plan screen, no results. It gives no go/no-go verdict and does not say that any plan is safe or advisable.';
export const PLACE_NOTE = 'Plans are kept in this browser at this address. Save a file to move them.';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// Control characters and the marks that turn the direction of text round have no place in a name.
const clean = (s) => s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, ' ').trim();
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// ---------- saving ----------

const ownName = (label) => !/^(member \d+( \(template\))?)?$/i.test(String(label ?? '').trim());
/** The names of team members in a list of plans, those the tool made up left out. */
export const namesIn = (plans) => plans.reduce((n, p) => n + p.plan.team.filter((m) => ownName(m.label)).length, 0);

/** A plan without the names of its members and without the notes the user wrote. */
export function withoutNames(plan) {
  return {
    ...plan,
    itinerary: plan.itinerary.map((e) => (/^template:/.test(e.note ?? '') ? e : { ...e, note: '' })),
    team: plan.team.map((m, i) => ({ ...m, id: `member-${i + 1}`, label: ownName(m.label) ? `Member ${i + 1}` : m.label })),
  };
}

/** The text of a file. plans: [{ route, name, plan }]. */
export function plansFile(plans, { savedAt, thresholdKmh = null, names = true, routeName = () => null }) {
  return JSON.stringify({
    kind: KIND, version: VERSION, savedAt, note: VERDICT_NOTE,
    names: names ? 'included as entered' : 'left out',
    ...(Number.isFinite(thresholdKmh) ? { thresholdKmh } : {}),
    plans: plans.map((p) => ({ route: p.route, routeName: routeName(p.route) ?? p.route, name: p.name, plan: names ? L.storedPlan(p.plan) : withoutNames(L.storedPlan(p.plan)) })),
  }, null, 2);
}

/** summit8000-plans-everest-south-col-2027-05-20.json, or -all-routes-. */
export const plansFileName = (routeId, savedAt) => `summit8000-plans-${routeId ?? 'all-routes'}-${savedAt.slice(0, 10)}.json`;

// ---------- reading ----------

class Bad extends Error {}
const bad = (words) => { throw new Bad(words); };

function str(v, what, max, { empty = true } = {}) {
  if (v === undefined || v === null) { if (empty) return ''; bad(`${what} is missing`); }
  if (typeof v !== 'string') bad(`${what} is not text`);
  if (v.length > max) bad(`${what} is longer than ${max} characters`);
  const out = clean(v);
  if (!out && !empty) bad(`${what} is empty`);
  return out;
}
function num(v, what, lo = -1e6, hi = 1e6) {
  if (v === undefined || v === null) return null;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) bad(`${what} is not a number this tool can use`);
  return v;
}
function time(v, what) {
  if (v === undefined || v === null || v === '') return '';
  if (typeof v !== 'string' || !L.HHMM_RE.test(v)) bad(`${what} is not a time like 23:30`);
  return v;
}
const list = (v, what, max) => { if (!Array.isArray(v)) bad(`it has no list of ${what}`); if (v.length > max) bad(`it has ${v.length.toLocaleString('en-GB')} ${what}, more than the ${max} this tool takes`); return v; };
const obj = (v, what) => (isObj(v) ? v : bad(`${what} is not in the form expected`));
const pair = (v, what) => { const o = obj(v, what); return { min: num(o.min, what), max: num(o.max, what) }; };

/** A plan of a file as a new object, or an error in plain words. Entries left empty stay empty: the form reports them. */
export function strictPlan(raw, route, peak = null) {
  obj(raw, 'the plan');
  const ids = new Set(route.waypoints.map((w) => w.id));
  const place = (v, what, empty) => { const id = str(v, what, LIMITS.id, { empty }); if (id && !ids.has(id)) bad(`${what} is not a place on this route`); return id; };
  const date = str(raw.startDate, 'the start date', 10);
  if (date && L.dayDate(date, 0) !== date) bad('the start date is not a date');
  const offset = raw.utcOffsetMinutes;
  if (offset !== undefined && offset !== null && !(Number.isInteger(offset) && offset >= -720 && offset <= 840)) bad('the UTC offset is not one that exists');
  const itinerary = list(raw.itinerary, 'nights', LIMITS.nights).map((e, i) => {
    const o = obj(e, `night ${i + 1}`), high = place(o.highWaypointId, `the high point of night ${i + 1}`, true);
    return { sleepWaypointId: place(o.sleepWaypointId, `the sleeping point of night ${i + 1}`, true), ...(high ? { highWaypointId: high } : {}), note: str(o.note, `the note of night ${i + 1}`, LIMITS.note) };
  });
  let summitPush = null;
  if (raw.summitPush !== null && raw.summitPush !== undefined) {
    const o = obj(raw.summitPush, 'the summit push');
    if (!(Number.isInteger(o.dayIndex) && o.dayIndex >= 0 && o.dayIndex < Math.max(1, itinerary.length))) bad('the day of the summit push is not a day of the plan');
    summitPush = { fromWaypointId: place(o.fromWaypointId, 'the start of the summit push', true), startTimeLocal: time(o.startTimeLocal, 'the push start'), turnaroundTimeLocal: time(o.turnaroundTimeLocal, 'the turnaround') || null, dayIndex: o.dayIndex };
  }
  const seen = new Set();
  const team = list(raw.team, 'team members', LIMITS.team).map((m, i) => {
    const o = obj(m, `team member ${i + 1}`);
    let id = str(o.id, `the id of team member ${i + 1}`, LIMITS.id) || `member-${i + 1}`;
    while (seen.has(id)) id = `${id.slice(0, 40)}-${i + 1}`;
    seen.add(id);
    const prior = o.priorAcclimatisation ?? 'none';
    if (!L.PRIOR_ACCLIMATISATION.includes(prior)) bad(`the acclimatisation of team member ${i + 1} is not one of the choices`);
    let oxygen = null;
    if (o.oxygen !== null && o.oxygen !== undefined) {
      const x = obj(o.oxygen, `the oxygen of team member ${i + 1}`);
      oxygen = {
        bottles: list(x.bottles, 'oxygen bottles', LIMITS.bottles).map((b) => ({ litres: num(obj(b, 'a bottle').litres, 'a bottle') })),
        flowLpmClimb: num(x.flowLpmClimb, 'the oxygen flow'), flowLpmSleep: num(x.flowLpmSleep, 'the oxygen flow'), startAtWaypointId: place(x.startAtWaypointId, 'the place oxygen is used from', true),
      };
    }
    return { id, label: str(o.label, `the name of team member ${i + 1}`, LIMITS.name), residenceAltM: num(o.residenceAltM, `the residence altitude of team member ${i + 1}`), priorAcclimatisation: prior, oxygen };
  });
  const plan = { route: route.id, peak: route.peakId, startDate: date, ...(Number.isInteger(offset) ? { utcOffsetMinutes: offset } : {}), itinerary, summitPush, team };
  if (raw.options !== null && raw.options !== undefined) {
    const o = obj(raw.options, 'the optional assumptions'), options = {};
    if (isObj(o.assumedVerticalRateMPerHour)) options.assumedVerticalRateMPerHour = { up: pair(o.assumedVerticalRateMPerHour.up, 'the vertical rate'), down: pair(o.assumedVerticalRateMPerHour.down, 'the vertical rate') };
    if (isObj(o.paceScaling)) {
      options.paceScaling = {};
      for (const k of ['ascentFactor', 'descentFactor']) if (has(o.paceScaling, k)) options.paceScaling[k] = pair(o.paceScaling[k], 'the pace factor');
    }
    if (Object.keys(options).length) plan.options = options;
  }
  // The template label is rebuilt from this tool's own words; a file only says that there was one.
  if (isObj(raw.template)) {
    const at = typeof raw.template.startDate === 'string' && L.dayDate(raw.template.startDate, 0) === raw.template.startDate ? raw.template.startDate : null;
    const own = L.newPlan(route, peak, at ? { startDate: at } : {});
    const bare = (nights) => nights.map(({ note, ...e }) => e); // a note is a comment, not a change of the night
    const unedited = raw.template.isTemplate === true && same(bare(itinerary), bare(own.itinerary));
    plan.template = unedited ? own.template : { ...own.template, isTemplate: false, edited: true };
  }
  return plan;
}

/**
 * Reads the text of a file. routes: { id: route }; peakOf(route).
 * Returns { ok: false, error } or { ok: true, savedAt, thresholdKmh, plans: [{ route, name, plan, problems }], refused: [{ name, why }] }.
 */
export function readPlansFile(text, { routes, peakOf = () => null }) {
  const no = (error) => ({ ok: false, error: `${error} Nothing was loaded.` });
  if (typeof text !== 'string' || !text.trim()) return no('There is nothing in it.');
  if (text.length > LIMITS.bytes) return no(`It is larger than ${LIMITS.bytes / 1e6} MB, far more than plans take.`);
  let data;
  try { data = JSON.parse(text); } catch { return no('It is not a Summit 8000 plan file: the text cannot be read as one.'); }
  if (!isObj(data) || (data.kind !== KIND && data.kind !== OLD_KIND)) return no('It is not a Summit 8000 plan file.');
  if (typeof data.version === 'number' && data.version > VERSION) return no('It was made by a newer version of this tool, which this one cannot read. Open it in the newer version.');
  const old = data.kind === OLD_KIND;
  if (data.version !== (old ? 1 : VERSION)) return no('Its version is not one this tool knows.');
  const rows = old ? [{ route: isObj(data.plan) ? (isObj(data.plan.route) ? data.plan.route.id : data.plan.route) : null, name: data.name, plan: data.plan }] : data.plans;
  if (!Array.isArray(rows) || !rows.length) return no('It holds no plans.');
  if (rows.length > LIMITS.plans) return no(`It holds ${rows.length.toLocaleString('en-GB')} plans, more than the ${LIMITS.plans} this tool takes from one file.`);
  const plans = [], refused = [];
  rows.forEach((row, i) => {
    const shown = isObj(row) && typeof row.name === 'string' && clean(row.name) ? clean(row.name).slice(0, LIMITS.name) : `Plan ${i + 1} of the file`;
    try {
      obj(row, 'the plan');
      const name = row.name === undefined || row.name === null || row.name === '' ? 'Loaded plan' : str(row.name, 'its name', LIMITS.name, { empty: false });
      const id = typeof row.route === 'string' ? row.route : '';
      if (!id || !has(routes, id)) bad(id ? `its route, \u201c${clean(id).slice(0, 60)}\u201d, is not one this tool has` : 'it names no route');
      const route = routes[id], inner = isObj(row.plan) ? row.plan.route : undefined;
      if (inner !== undefined && (isObj(inner) ? inner.id : inner) !== id) bad('it names two different routes');
      const plan = strictPlan(row.plan, route, peakOf(route));
      plans.push({ route: id, name, plan, problems: validatePlan(plan, route).length });
    } catch (err) {
      if (!(err instanceof Bad)) console.warn('A plan of the file could not be read.', err);
      refused.push({ name: shown, why: err instanceof Bad ? err.message : 'it could not be read' });
    }
  });
  const at = typeof data.savedAt === 'string' && data.savedAt.length <= 40 ? Date.parse(data.savedAt) : NaN;
  const limit = data.thresholdKmh;
  return { ok: true, plans, refused, savedAt: Number.isFinite(at) ? new Date(at).toISOString() : null, thresholdKmh: typeof limit === 'number' && limit >= 0 && limit <= 500 ? limit : null };
}

// ---------- what a load does ----------

/**
 * What each plan of a file can do. kept: { routeId: [{ name, plan }] }.
 * Returns [{ ...plan, clash, same, full, choices: ['add' | 'both' | 'replace' | 'replace:0'... | 'skip'], choice }].
 * choice is null where the reader has to answer: nothing that is kept is replaced without that.
 */
export function loadChoices(plans, kept) {
  return plans.map((p) => {
    const have = kept[p.route] ?? [], at = have.findIndex((v) => v.name === p.name);
    const same_ = at >= 0 && same(L.storedPlan(have[at].plan), p.plan);
    const full = have.length >= L.MAX_VARIANTS;
    if (at >= 0) return { ...p, clash: at, same: same_, full, choices: ['both', 'replace', 'skip'], choice: same_ ? 'skip' : null };
    return { ...p, clash: null, same: false, full, choices: full ? [...have.map((_, i) => `replace:${i}`), 'skip'] : ['add', 'skip'], choice: full ? null : 'add' };
  });
}

/**
 * The plans kept after a load: { ok: true, kept: { routeId: variants } (changed routes only), added, replaced, skipped, first }
 * or { ok: false, error }. Nothing given is changed. first: { route, index } of the first plan loaded, the open route's before others.
 */
export function applyChoices(items, kept, { openRoute = null, label = (id) => id } = {}) {
  if (items.some((it) => !it.choice)) return { ok: false, error: `${plural(items.filter((it) => !it.choice).length, 'plan still needs', 'plans still need')} an answer.` };
  const out = {}, taken = new Set();
  let added = 0, replaced = 0, skipped = 0;
  const loaded = [];
  const of = (id) => (out[id] ??= (kept[id] ?? []).slice());
  const slotOf = (it) => (it.choice === 'replace' ? it.clash : /^replace:\d$/.test(it.choice) ? Number(it.choice.slice(8)) : null);
  // Replacements first: they keep their places, and names given to the others then keep clear of them.
  for (const it of items) {
    const slot = slotOf(it);
    if (slot === null) continue;
    const key = `${it.route}|${slot}`;
    if (taken.has(key)) return { ok: false, error: `Two plans of the file would replace the same plan on ${label(it.route)}. Choose one of them.` };
    taken.add(key);
    of(it.route)[slot] = { name: it.name, plan: it.plan };
    loaded.push({ route: it.route, index: slot });
    replaced++;
  }
  for (const it of items) {
    if (it.choice === 'skip') { skipped++; continue; }
    if (slotOf(it) !== null) continue;
    const have = of(it.route);
    have.push({ name: L.uniqueName(it.name, have.map((v) => v.name)).slice(0, LIMITS.name + 4), plan: it.plan });
    loaded.push({ route: it.route, index: have.length - 1 });
    added++;
  }
  for (const [id, have] of Object.entries(out)) {
    if (have.length > L.MAX_VARIANTS) return { ok: false, error: `${label(id)} would have ${have.length} plans; this tool keeps ${L.MAX_VARIANTS} for a route. Skip or replace ${have.length - L.MAX_VARIANTS === 1 ? 'one' : have.length - L.MAX_VARIANTS} of them.` };
  }
  return { ok: true, kept: out, added, replaced, skipped, first: loaded.find((x) => x.route === openRoute) ?? loaded[0] ?? null };
}
