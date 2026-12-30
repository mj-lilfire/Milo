// The user's own team, turnaround and decision log for a route, in place of the sample ones.
//
// Nothing here is filled in for the user: a turnaround time, a start, planned hours or an oxygen
// figure that was not entered stays missing, and what would need it is not worked out. A sample
// person and an entered one never lend each other a figure. Kept in this browser only.
// Pure but for the storage handed in: no DOM, no clock of its own.

import { createPlan, toMs } from '../core/plan.js';

export const OWN_KEY = 'summit8000.expedition.v1';
export const OWN_KIND = 'summit8000-expedition', OWN_VERSION = 1;
export const OWN_LIMITS = Object.freeze({ members: 40, readings: 60, name: 60, role: 40, log: 2000, logText: 1000, bytes: 2_000_000, bottles: 20, litresEach: 5000, flow: 15, hours: 72 });
export const STATUSES = Object.freeze([{ id: 'climbing', label: 'Climbing' }, { id: 'holding', label: 'Holding at' }, { id: 'down', label: 'Going down' }]);
export const KEPT_NOTE = 'Kept in this browser at this address, for this route. Never sent anywhere, and not part of a link or a picture. Tracker positions are not kept: import them again after a reload.';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const clean = (s) => s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, ' ').trim();

export const emptyOwn = () => ({ members: [], removed: [], push: null, clock: 'scenario', log: [] });
/** Whether anything of the team or the turnaround is the user's own. The log alone does not count. */
export const touched = (own) => Boolean(own && (own.members.length || own.removed.length || own.push));

// ---------- checking ----------

export class NotUsable extends Error { constructor(message, field = null) { super(message); this.field = field; } }
const bad = (message, field) => { throw new NotUsable(message, field); };

function text(v, what, max, field, { need = false } = {}) {
  if (v === null || v === undefined || v === '') { if (need) bad(`${what} is needed.`, field); return ''; }
  if (typeof v !== 'string') bad(`${what} is not text.`, field);
  const out = clean(v);
  if (!out && need) bad(`${what} is needed.`, field);
  if (out.length > max) bad(`${what} is longer than ${max} characters.`, field);
  return out;
}
/** null stays null: a figure left out is a figure not known. */
function num(v, what, lo, hi, field, whole = false) {
  if (v === null || v === undefined || v === '') return null;
  if (!isNum(v) || v < lo || v > hi || (whole && !Number.isInteger(v))) bad(`${what} has to be ${whole ? 'a whole number' : 'a number'} from ${lo} to ${hi.toLocaleString('en-GB')}.`, field);
  return v;
}
function time(v, what, field) {
  if (v === null || v === undefined || v === '') return null;
  try { if (typeof v !== 'string') throw new TypeError(); return new Date(toMs(v)).toISOString(); } catch { return bad(`${what} is not a date and time.`, field); }
}
const wpOf = (route, id, what, field) => {
  if (id === null || id === undefined || id === '') return null;
  if (typeof id !== 'string' || !route.waypoints.some((w) => w.id === id)) bad(`${what} is not a place on this route.`, field);
  return id;
};

/** A person as entered, checked. Throws NotUsable with plain words and the field they are about. */
export function checkMember(raw, route) {
  if (!isObj(raw)) bad('A person is not in the form expected.');
  const status = raw.status ?? null;
  if (!STATUSES.some((s) => s.id === status)) bad('Choose what the person is doing.', 'status');
  const holdingAt = status === 'holding' ? wpOf(route, raw.holdingAt, 'The place', 'holdingAt') ?? bad('Choose where the person is holding.', 'holdingAt') : null;
  let oxygen = null;
  if (raw.oxygen !== null && raw.oxygen !== undefined) {
    const o = isObj(raw.oxygen) ? raw.oxygen : bad('The oxygen is not in the form expected.');
    if (o.none === true) oxygen = { none: true };
    else {
      const bottles = num(o.bottles, 'The number of bottles', 1, OWN_LIMITS.bottles, 'bottles', true);
      const litresEach = num(o.litresEach, 'The gas in a full bottle', 1, OWN_LIMITS.litresEach, 'litresEach');
      const supply = bottles !== null && litresEach !== null ? bottles * litresEach : null;
      if (o.readings !== undefined && !Array.isArray(o.readings)) bad('The readings are not a list.', 'readings');
      if ((o.readings ?? []).length > OWN_LIMITS.readings) bad(`At most ${OWN_LIMITS.readings} readings are kept for a person.`, 'readings');
      const readings = (o.readings ?? []).map((r) => {
        const at = time(r?.time, 'The time of a reading', 'readings'), litres = num(r?.litres, 'A reading', 0, OWN_LIMITS.bottles * OWN_LIMITS.litresEach, 'readings');
        if (at === null || litres === null) bad('A reading needs its time and the litres left.', 'readings');
        if (supply !== null && litres > supply) bad(`A reading of ${litres.toLocaleString('en-GB')} L is more than the bottles hold (${supply.toLocaleString('en-GB')} L).`, 'readings');
        return { time: at, litres };
      }).sort((a, b) => toMs(a.time) - toMs(b.time));
      oxygen = { bottles, litresEach, flowLpm: num(o.flowLpm, 'The flow', 0, OWN_LIMITS.flow, 'flowLpm'), startedAt: time(o.startedAt, 'The time the oxygen was turned on', 'startedAt'), readings };
      if (bottles === null && litresEach === null && oxygen.flowLpm === null && !oxygen.startedAt && !readings.length) oxygen = null;
    }
  }
  return {
    id: typeof raw.id === 'string' && /^own-[a-z0-9]{1,20}$/.test(raw.id) ? raw.id : bad('A person has no id this tool gave.'),
    name: text(raw.name, 'A name', OWN_LIMITS.name, 'name', { need: true }), role: text(raw.role, 'The role', OWN_LIMITS.role, 'role'),
    number: num(raw.number, 'The number', 1, 99, 'number', true) ?? bad('A number is needed: it is the mark on the map.', 'number'),
    replaces: typeof raw.replaces === 'string' && raw.replaces.length <= 40 ? raw.replaces : null,
    status, holdingAt, oxygen,
  };
}

/** The turnaround and the plan of the push, checked. A field left empty stays empty. */
export function checkPush(raw, route) {
  if (!isObj(raw)) bad('The turnaround is not in the form expected.');
  const at = (id) => route.waypoints.findIndex((w) => w.id === id);
  const out = {
    turnaroundAt: time(raw.turnaroundAt, 'The turnaround time', 'turnaroundAt'),
    place: raw.place === 'anywhere' ? 'anywhere' : wpOf(route, raw.place, 'The place of the turnaround', 'place'),
    setBy: text(raw.setBy, 'The name of who set it', OWN_LIMITS.name, 'setBy'),
    setAt: time(raw.setAt, 'The time it was set', 'setBy'), setClock: raw.setClock === 'real' ? 'real' : 'scenario',
    startAt: time(raw.startAt, 'The planned start', 'startAt'), startPlace: wpOf(route, raw.startPlace, 'The place of the start', 'startPlace'),
    target: wpOf(route, raw.target, 'The target', 'target'), plannedHours: num(raw.plannedHours, 'The planned hours', 0.1, OWN_LIMITS.hours, 'plannedHours'),
  };
  if (out.startPlace && out.target && at(out.target) <= at(out.startPlace)) bad('The target has to be higher on the route than the start.', 'target');
  if (out.startAt && out.turnaroundAt && toMs(out.turnaroundAt) <= toMs(out.startAt)) bad('The turnaround time has to be after the planned start.', 'turnaroundAt');
  if (!out.turnaroundAt && !out.startAt && !out.startPlace && !out.target && out.plannedHours === null && !out.place && !out.setBy) return null;
  return out;
}

function checkLogEntry(e) {
  if (!isObj(e)) bad('A log entry is not in the form expected.');
  const at = time(e.time, 'The time of a log entry') ?? bad('A log entry has no time.');
  return Object.freeze({
    time: at, author: text(e.author, 'The author of a log entry', 80, null, { need: true }), text: text(e.text, 'A log entry', OWN_LIMITS.logText, null, { need: true }),
    enteredBy: 'user', clockKind: e.clockKind === 'real' ? 'real' : 'scenario', clockSource: e.clockKind === 'real' ? 'real time' : 'scenario clock', wallClockTime: time(e.wallClockTime, 'The time of a log entry'),
  });
}

/** Everything of a route, checked, as a new object. */
export function checkOwn(raw, route) {
  if (!isObj(raw)) bad('It is not in the form expected.');
  const list = (v, what, max) => { if (v === undefined || v === null) return []; if (!Array.isArray(v)) bad(`The ${what} are not a list.`); if (v.length > max) bad(`There are ${v.length.toLocaleString('en-GB')} ${what}, more than the ${max.toLocaleString('en-GB')} this tool takes.`); return v; };
  const members = list(raw.members, 'people', OWN_LIMITS.members).map((m) => checkMember(m, route));
  const ids = new Set(), numbers = new Set();
  for (const m of members) {
    if (ids.has(m.id)) bad('Two people have the same id.');
    if (numbers.has(m.number)) bad(`Two people have the number ${m.number}.`, 'number');
    ids.add(m.id); numbers.add(m.number);
  }
  return {
    members, removed: list(raw.removed, 'sample people taken out', 40).filter((x) => typeof x === 'string' && x.length <= 40),
    push: raw.push === null || raw.push === undefined ? null : checkPush(raw.push, route),
    clock: raw.clock === 'real' ? 'real' : 'scenario', log: list(raw.log, 'log entries', OWN_LIMITS.log).map(checkLogEntry),
  };
}

export const newId = (own) => { for (let n = own.members.length + 1; ; n++) if (!own.members.some((m) => m.id === `own-${n}`)) return `own-${n}`; };
/** The lowest number nobody in the team shown has. */
export const freeNumber = (team) => { for (let n = 1; ; n++) if (!team.some((m) => m.number === n)) return n; };

// ---------- putting it in place of the sample ----------

/** What a projection of the user's own people still lacks, in words, or null when nothing. */
export function missingForProjection(push) {
  const lacks = [!push?.turnaroundAt && 'turnaround time', !push?.startAt && 'planned start', !push?.startPlace && 'start place', !push?.target && 'target', (push?.plannedHours ?? null) === null && 'planned hours'].filter(Boolean);
  return lacks.length ? `no ${lacks.length > 1 ? `${lacks.slice(0, -1).join(', ')} or ${lacks.at(-1)}` : lacks[0]} entered` : null;
}

function ownPlanOf(push, route) {
  if (missingForProjection(push)) return null;
  return Object.freeze({ ...createPlan({ route, startTime: push.startAt, turnaroundTime: push.turnaroundAt, legs: [{ from: push.startPlace, to: push.target, plannedHours: push.plannedHours }], team: [] }), entered: true });
}

/**
 * The scenario with the user's entries in it. The sample's team and log are kept beside it, so that
 * the same call with nothing of the user's gives the sample back. Imported fixes stay with their people.
 */
export function withOwn(scenario, own, route) {
  const sampleTeam = scenario.sampleTeam ?? scenario.team, sampleLog = scenario.sampleLog ?? scenario.log, mine = touched(own);
  const entered = (m) => ({ id: m.id, number: m.number, name: m.name, role: m.role, status: m.status, holdingAt: m.holdingAt, note: null, usesOxygen: m.oxygen ? m.oxygen.none !== true : null, oxygen: m.oxygen, entered: true, sample: false });
  const placed = new Set();
  const team = sampleTeam.flatMap((s) => {
    const by = own.members.find((m) => m.replaces === s.id);
    if (by) { placed.add(by.id); return [entered(by)]; }
    return own.removed.includes(s.id) ? [] : [s];
  });
  for (const m of own.members) if (!placed.has(m.id)) team.push(entered(m));
  // The sample log is about the sample team: it goes when the team or the turnaround is no longer only that.
  const log = [...(mine ? [] : sampleLog), ...own.log].map((e, i) => Object.freeze({ ...e, seq: i + 1 }));
  return { ...scenario, own, sampleTeam, sampleLog, team, log: Object.freeze(log), ownPlan: ownPlanOf(own.push, route), realClock: own.clock === 'real' };
}

/** How many of the team shown are entered and how many are sample. */
export const teamMix = (scenario) => { const entered = scenario.team.filter((m) => m.entered).length; return { entered, sample: scenario.team.length - entered }; };

// ---------- keeping ----------

function readAll(storage) {
  try { const d = JSON.parse(storage.getItem(OWN_KEY)); return isObj(d) && isObj(d.routes) ? d.routes : {}; } catch { return {}; }
}
/** What is kept for a route: { own, error }. Nothing kept gives own: null; what cannot be read is said, not guessed at. */
export function readOwn(storage, route) {
  if (!storage) return { own: null, error: null };
  const raw = readAll(storage)[route.id];
  if (!raw) return { own: null, error: null };
  try { return { own: checkOwn(raw, route), error: null }; } catch (err) { return { own: null, error: `What was kept in this browser for this route could not be read (${err.message}) It is left as it is until you enter something new.` }; }
}
/** Keeps a route's entries. With mergeLog, entries another tab added meanwhile are taken in. Returns { own, error }. */
export function keepOwn(storage, route, own, { mergeLog = false } = {}) {
  let out = own;
  if (!storage) return { own: out, error: 'This browser does not keep anything here, so it lasts until the page closes.' };
  const all = readAll(storage);
  if (mergeLog && all[route.id]) {
    try {
      const key = (e) => `${e.wallClockTime}|${e.time}|${e.text}`, have = new Set(own.log.map(key)), other = checkOwn(all[route.id], route).log.filter((e) => !have.has(key(e)));
      if (other.length) out = { ...own, log: [...own.log, ...other].sort((a, b) => toMs(a.wallClockTime ?? a.time) - toMs(b.wallClockTime ?? b.time)) };
    } catch { /* not readable: ours replaces it */ }
  }
  const routes = { ...all };
  // The real clock goes with the user's own team; on the sample alone it is not kept.
  if (touched(out) || out.log.length) routes[route.id] = touched(out) ? out : { ...out, clock: 'scenario' }; else delete routes[route.id];
  try { storage.setItem(OWN_KEY, JSON.stringify({ version: 1, routes })); return { own: out, error: null }; } catch (err) { return { own: out, error: `It could not be kept in this browser (${err?.message ?? err}). It lasts until the page closes.` }; }
}

// ---------- a file ----------

const FILE_NOTE = 'A team, a turnaround and a decision log as entered on the Live screen. No results. It gives no go/no-go verdict.';
export function ownFile(own, route, { savedAt, names = true }) {
  const members = names ? own.members : own.members.map((m, i) => ({ ...m, name: `Member ${i + 1}`, role: '' }));
  return JSON.stringify({ kind: OWN_KIND, version: OWN_VERSION, savedAt, note: FILE_NOTE, route: route.id, names: names ? 'included as entered' : 'left out, and the log with them',
    members, removed: own.removed, push: own.push && !names ? { ...own.push, setBy: '' } : own.push, log: names ? own.log : [] }, null, 2);
}
/** { ok, own, savedAt } or { ok: false, error }. routeName(id) names a route the tool has, or gives null. */
export function readOwnFile(body, route, { routeName = () => null } = {}) {
  const no = (error) => ({ ok: false, error: `${error} Nothing was loaded.` });
  if (typeof body !== 'string' || !body.trim()) return no('There is nothing in it.');
  if (body.length > OWN_LIMITS.bytes) return no(`It is larger than ${OWN_LIMITS.bytes / 1e6} MB.`);
  let d;
  try { d = JSON.parse(body); } catch { return no('It is not an expedition file of this tool.'); }
  if (isObj(d) && /^summit8000-plans?$/.test(d.kind)) return no('It is a file of plans. Load it on the Plan screen.');
  if (!isObj(d) || d.kind !== OWN_KIND) return no('It is not an expedition file of this tool.');
  if (typeof d.version === 'number' && d.version > OWN_VERSION) return no('It was made by a newer version of this tool, which this one cannot read.');
  if (d.version !== OWN_VERSION) return no('Its version is not one this tool knows.');
  if (d.route !== route.id) { const n = typeof d.route === 'string' ? routeName(d.route) : null; return no(n ? `It is for ${n}. Choose that route first, then load it again.` : 'Its route is not one this tool has.'); }
  try { return { ok: true, own: checkOwn({ ...d, clock: 'scenario' }, route), savedAt: time(d.savedAt, 'The time it was saved') }; } catch (err) { return no(err instanceof NotUsable ? err.message : 'It could not be read.'); }
}
