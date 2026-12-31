// The user's own team, turnaround and decision log for a route, in place of the sample ones.
//
// Nothing here is filled in for the user: a turnaround time, a start, planned hours or an oxygen
// figure that was not entered stays missing, and what would need it is not worked out. A sample
// person and an entered one never lend each other a figure. Kept in this browser only.
// Pure but for the storage handed in: no DOM, no clock of its own.

import { mergeAlerts, isFit, signalId, fitKey } from './fit-alerts.js';
import { ATTACHES } from '../core/tracking.js';
import { createPlan, toMs } from '../core/plan.js';

export const OWN_KEY = 'summit8000.expedition.v1';
export const OWN_KIND = 'summit8000-expedition', OWN_VERSION = 2; // 2: oxygen in bar. A file without it is written as 1, which older copies of the tool read
export const OWN_LIMITS = Object.freeze({ members: 40, readings: 60, name: 60, role: 40, log: 2000, logText: 1000, bytes: 2_000_000, bottles: 20, litresEach: 5000, sizeL: Object.freeze([0.5, 15]), fullBar: Object.freeze([50, 500]), flow: 15, hours: 72 });
export const STATUSES = Object.freeze([{ id: 'climbing', label: 'Climbing' }, { id: 'holding', label: 'Holding at' }, { id: 'down', label: 'Going down' }]);
export const KEPT_NOTE = 'Kept in this browser at this address, for this route. Never sent anywhere, and not part of a link or a picture. Tracker positions are not kept: import them again after a reload.';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const clean = (s) => s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, ' ').trim();

export const emptyOwn = () => ({ members: [], removed: [], push: null, clock: 'scenario', log: [], alerts: [] });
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

/**
 * Litres of gas in all the bottles when full, or null where a figure for it was not entered. In bar it is
 * bottles x size x full pressure: the plain sum, which is approximate (GAUGE_NOTE).
 */
export function supplyOf({ unit, bottles, litresEach, sizeL, fullBar }) {
  const each = unit === 'bar' ? (sizeL ?? null) !== null && (fullBar ?? null) !== null ? sizeL * fullBar : null : litresEach ?? null;
  return bottles !== null && each !== null ? bottles * each : null;
}
/** Litres a reading stands for: as entered, or for a gauge size x (this bottle + the full ones). null while the size, or a full pressure that is needed, is not entered. */
export function litresOf(r, { sizeL = null, fullBar = null }) {
  if (r.unit !== 'bar') return r.litres;
  if (sizeL === null || (r.fullLeft > 0 && fullBar === null)) return null;
  return sizeL * (r.bar + (r.fullLeft > 0 ? r.fullLeft * fullBar : 0));
}
export const GAUGE_NOTE = 'Litres are size times pressure. That is approximate: a gauge reads lower in the cold for the same oxygen, and gas at high pressure does not follow the rule exactly. The sum is not corrected for either.';

// Readings keep the unit they were entered in. What only the user can know is asked, never assumed: how many
// full bottles there are besides the one on the gauge, and why a reading is higher than the one before.
// asks: false for what was kept or saved before a rise in litres was asked about; it still loads.
function checkReadings(list, { bottles, supply, fullBar, sizeL, asks }) {
  const L = (v) => v.toLocaleString('en-GB'), stop = (message, row, ask = null) => { const e = new NotUsable(message, 'readings'); e.row = row; e.ask = ask; throw e; };
  const at = (fn, row) => { try { return fn(); } catch (e) { if (e instanceof NotUsable) e.row = row; throw e; } };
  const out = list.map((r, row) => at(() => {
    const when = time(r?.time, 'The time of a reading', 'readings'), flags = { ...(r?.changed === true ? { changed: true } : {}), ...(r?.added === true ? { added: true } : {}) };
    if (r?.unit === 'bar') {
      const bar = num(r.bar, 'A gauge reading', 0, OWN_LIMITS.fullBar[1], 'readings'), fullLeft = num(r.fullLeft, 'The number of full bottles left', 0, OWN_LIMITS.bottles, 'readings', true);
      if (when === null || bar === null) bad('A reading needs its time and what the gauge shows.', 'readings');
      if (fullLeft === null) bad('A gauge shows one bottle only. Enter how many full bottles are left besides it, or 0.', 'readings');
      if (fullBar !== null && bar > fullBar) bad(`A reading of ${L(bar)} bar is above the full pressure you entered (${L(fullBar)} bar).`, 'readings');
      if (bottles !== null && fullLeft + 1 > bottles && !flags.added) stop(`This bottle and ${fullLeft} full ones make ${fullLeft + 1}, more than the ${bottles} entered. Did they get another bottle?`, row, 'added');
      return { row, r: { unit: 'bar', time: when, bar, fullLeft, ...flags } };
    }
    const litres = num(r?.litres, 'A reading', 0, OWN_LIMITS.bottles * OWN_LIMITS.litresEach, 'readings');
    if (when === null || litres === null) bad('A reading needs its time and the litres left.', 'readings');
    if (supply !== null && litres > supply && !flags.added) stop(`A reading of ${L(litres)} L is more than the bottles hold (${L(supply)} L). Did they get another bottle?`, row, 'added');
    return { row, r: { unit: 'litres', time: when, litres, ...flags } };
  }, row)).sort((a, b) => toMs(a.r.time) - toMs(b.r.time));
  for (let i = 1; i < out.length; i++) {
    const b = out[i], prior = out[i - 1].r;
    if (asks && prior.unit !== b.r.unit && !b.r.added) {
      // One in bar and one in litres: held against each other as litres, where the bar one can be turned into litres.
      const was = litresOf(prior, { sizeL, fullBar }), is = litresOf(b.r, { sizeL, fullBar }), say = (r, v) => (r.unit === 'bar' ? `about ${L(Math.round(v))} L (${L(r.bar)} bar)` : `${L(v)} L`);
      if (was !== null && is !== null && is > was) stop(`The readings rise from ${say(prior, was)} to ${say(b.r, is)}. Did they get another bottle?`, b.row, 'added');
    }
    const before = out.slice(0, i).map((x) => x.r).filter((x) => x.unit === b.r.unit).at(-1);
    if (!before) continue;
    if (b.r.unit === 'litres') { if (asks && b.r.litres > before.litres && !b.r.added) stop(`The readings rise from ${L(before.litres)} to ${L(b.r.litres)} L. Did they get another bottle?`, b.row, 'added'); continue; }
    if (b.r.bar > before.bar && !b.r.changed) stop(`The gauge rises from ${L(before.bar)} to ${L(b.r.bar)} bar. Was the bottle changed?`, b.row, 'changed');
    // A full bottle put on is no longer one of the full ones left.
    if (!b.r.added && (b.r.fullLeft > before.fullLeft || (b.r.changed && b.r.fullLeft === before.fullLeft))) stop(b.r.fullLeft > before.fullLeft ? `The full bottles left rise from ${before.fullLeft} to ${b.r.fullLeft}. Did they get another bottle?`
      : `The bottle was changed, but the full bottles left are still ${b.r.fullLeft}. If a full one was put on, there is one fewer. Did they get another bottle?`, b.row, 'added');
  }
  return out.map((x) => x.r);
}

/** A person as entered, checked. Throws NotUsable with plain words and the field they are about. */
export function checkMember(raw, route, { asks = true } = {}) {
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
      const formLimit = (v, what, [lo, hi], unit, hint, field) => { if (isNum(v) && (v < lo || v > hi)) bad(`This form takes ${what} from ${lo} to ${hi} ${unit}. ${hint}`, field); return num(v, what, lo, hi, field); };
      const sizeL = formLimit(o.sizeL, 'a bottle size', OWN_LIMITS.sizeL, 'litres', 'Check the number: it is the water volume marked on the bottle, not the litres of gas.', 'sizeL');
      const fullBar = formLimit(o.fullBar, 'a full pressure', OWN_LIMITS.fullBar, 'bar', 'Check the number and its unit.', 'fullBar');
      const unit = o.unit === 'bar' ? 'bar' : 'litres';
      if (o.readings !== undefined && !Array.isArray(o.readings)) bad('The readings are not a list.', 'readings');
      if ((o.readings ?? []).length > OWN_LIMITS.readings) bad(`At most ${OWN_LIMITS.readings} readings are kept for a person.`, 'readings');
      const readings = checkReadings(o.readings ?? [], { bottles, supply: supplyOf({ unit, bottles, litresEach, sizeL, fullBar }), fullBar, sizeL, asks });
      oxygen = { unit, bottles, litresEach, sizeL, fullBar, flowLpm: num(o.flowLpm, 'The flow', 0, OWN_LIMITS.flow, 'flowLpm'), startedAt: time(o.startedAt, 'The time the oxygen was turned on', 'startedAt'), readings };
      if ([bottles, litresEach, sizeL, fullBar, oxygen.flowLpm, oxygen.startedAt].every((v) => v === null) && !readings.length) oxygen = null;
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
    enteredBy: e.enteredBy === 'tool' ? 'tool' : 'user', clockKind: e.clockKind === 'real' ? 'real' : 'scenario', clockSource: e.clockKind === 'real' ? 'real time' : 'scenario clock', wallClockTime: time(e.wallClockTime, 'The time of a log entry'),
  });
}

/** An alert (app/fit-alerts.js) as kept, as a list: an emergency alert of an earlier version held several signals. */
function checkAlert(a) {
  if (!isObj(a) || typeof a.member !== 'string' || a.member.length > 40) bad('An alert is not in the form expected.');
  const n = (v, what = 'An alert') => num(v, what, -20000, 20000), at = (v) => time(v, 'The time of an alert') ?? bad('An alert has no time.'), when = (v) => (v === null || v === undefined ? null : at(v)), words = (v, max = 200) => (typeof v === 'string' ? v.slice(0, max) : null);
  const kind = (v) => (v === 'real' ? 'real' : 'scenario'), keys = (v) => (Array.isArray(v) ? v : []).filter((k) => typeof k === 'string' && k.length <= 300).slice(-5000);
  const base = {
    member: a.member, raisedAt: at(a.raisedAt), clockKind: kind(a.clockKind), notLogged: a.notLogged === true, changed: words(a.changed, 40) ?? '',
    // What an earlier version set aside by itself no person has dismissed.
    dismissed: isObj(a.dismissed) && a.dismissed.by !== 'tool' ? { at: at(a.dismissed.at), clockKind: kind(a.dismissed.clockKind) } : null,
  };
  if (a.kind === 'drop') {
    const drop = { fromTime: at(a.fromTime), toTime: at(a.toTime), fromM: n(a.fromM), toM: n(a.toM), dropM: n(a.dropM), minutes: n(a.minutes) };
    if (Object.values(drop).some((v) => v === null)) bad('An alert has no height.');
    return [Object.freeze({ kind: 'drop', ...base, name: words(a.name, 80) ?? '', id: words(a.id, 60) ?? drop.fromTime, imported: words(a.imported, 40) ?? '', ...drop, after: ['still', 'moving'].includes(a.after) ? a.after : 'unknown', confirmed: a.confirmed === true, parts: Number.isInteger(a.parts) && a.parts > 1 ? a.parts : null, movedAt: when(a.movedAt), old: a.old === true, restSince: when(a.restSince), restMinutes: n(a.restMinutes ?? null), restAtLeast: a.restAtLeast === true ? true : a.restAtLeast === false ? false : null, before: isObj(a.before) ? { at: at(a.before.at), clockKind: kind(a.before.clockKind) } : null })];
  }
  if (a.kind === 'sos') {
    const count = (v, least = 0) => (Number.isInteger(v) && v >= least ? v : least), deg = (v) => num(v, 'An alert', -180, 180);
    const says = (v) => (Array.isArray(v) ? v : []).slice(-6).map((q) => ({ event: words(q?.event), text: words(q?.text, 1000) }));
    const list = Array.isArray(a.flags) ? a.flags.slice(-40) : [a];
    if (!list.length) bad('An alert has no flag.');
    return list.map((f) => {
      const lat = deg(f?.lat), lon = deg(f?.lon), one = { time: when(f?.time), lastTime: when(f?.lastTime) ?? when(f?.time), count: count(f?.count, 1), mention: words(f?.mention, 300), event: words(f?.event), text: words(f?.text, 1000), says: says(f?.says), ...(typeof f?.said === 'string' ? { said: words(f.said, 300), field: f.field === false ? false : null } : {}), ...(isObj(f?.ended) && (typeof f.mention === 'string' || ATTACHES.has(f.ended.kind)) ? { ended: { time: when(f.ended.time), words: words(f.ended.words, 300) ?? '', text: words(f.ended.text, 1000), kind: ATTACHES.has(f.ended.kind) || f.ended.kind === 'deactivated' ? f.ended.kind : 'marked as a test' } } : {}), placed: f?.placed === true && lat !== null && lon !== null, lat, lon };
      return Object.freeze({ kind: 'sos', ...base, name: words(a.name, 80) ?? '', id: signalId(one), imported: words(a.imported, 40) ?? '', ...one, says: one.says.length ? one.says : [{ event: one.event, text: one.text }],
        before: isObj(a.before) ? { at: at(a.before.at), clockKind: kind(a.before.clockKind) } : null, unread: count(a.unread), entries: count(a.entries), newest: isObj(a.newest) ? { time: at(a.newest.time), flag: typeof a.newest.flag === 'boolean' ? a.newest.flag : null, ...(a.newest.said === true ? { said: true } : {}) } : null });
    });
  }
  const facts = (f) => {
    const byM = n(f?.byM), altM = n(f?.altM);
    if (byM === null || altM === null) bad('An alert has no height.');
    return { fixTime: at(f.fixTime), altM, byM, by: f.by === 'section' ? 'section' : 'point', section: words(f.section), loM: n(f.loM), hiM: n(f.hiM), lastFit: isObj(f.lastFit) ? { time: at(f.lastFit.time), altM: n(f.lastFit.altM) ?? bad('An alert has no height.'), place: words(f.lastFit.place) } : null };
  };
  const own = facts(a), mine = Array.isArray(a.keys) ? keys(a.keys) : [fitKey(own)];
  // Kept before keys were: what an open alert had covered was called handled though nobody had dismissed it.
  return [Object.freeze({ ...base, ...own, latest: isObj(a.latest) ? facts(a.latest) : own, keys: mine, handled: keys(a.handled).filter((k) => Array.isArray(a.keys) || base.dismissed || !mine.includes(k)), loggedM: Math.abs(n(a.loggedM) ?? own.byM) })];
}

/** Two log entries are the same one. The tool writes a thing once, whichever page wrote it. */
export const logKey = (e) => (e.enteredBy === 'tool' ? `tool|${e.text}` : `${e.wallClockTime}|${e.time}|${e.text}`);

/** Everything of a route, checked, as a new object. */
export function checkOwn(raw, route) {
  if (!isObj(raw)) bad('It is not in the form expected.');
  const list = (v, what, max) => { if (v === undefined || v === null) return []; if (!Array.isArray(v)) bad(`The ${what} are not a list.`); if (v.length > max) bad(`There are ${v.length.toLocaleString('en-GB')} ${what}, more than the ${max.toLocaleString('en-GB')} this tool takes.`); return v; };
  const members = list(raw.members, 'people', OWN_LIMITS.members).map((m) => checkMember(m, route, { asks: false }));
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
    alerts: list(raw.alerts, 'alerts', 2000).flatMap(checkAlert),
  };
}

/** An id nobody has. fixes: the imported tracks by id, so that a new person never gets the track of one taken out. */
export const newId = (own, fixes = {}) => { for (let n = own.members.length + 1; ; n++) if (!own.members.some((m) => m.id === `own-${n}`) && !(own.alerts ?? []).some((a) => a.member === `own-${n}`) && !Object.hasOwn(fixes, `own-${n}`)) return `own-${n}`; };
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
/** Keeps a route's entries. With mergeLog, entries another tab added meanwhile are taken in. Alerts of someone not in people (a set of ids) go, but for an emergency flag nobody has dismissed. Returns { own, error }. */
export function keepOwn(storage, route, own, { mergeLog = false, people = null, dropLog = false } = {}) {
  let out = own;
  if (!storage) return { own: out, error: 'This browser does not keep anything here, so it lasts until the page closes.' };
  const all = readAll(storage);
  if (mergeLog && all[route.id]) {
    try {
      const key = logKey, have = new Set(own.log.map(key)), other = checkOwn(all[route.id], route).log.filter((e) => !have.has(key(e)));
      if (other.length) out = { ...own, log: [...own.log, ...other].sort((a, b) => toMs(a.wallClockTime ?? a.time) - toMs(b.wallClockTime ?? b.time)) };
    } catch { /* not readable: ours replaces it */ }
  }
  // What another page has raised, dismissed or logged by the tool is joined, whatever is being kept here.
  if (all[route.id]) try {
    const kept = checkOwn(all[route.id], route), have = new Set(out.log.filter((e) => e.enteredBy === 'tool').map((e) => e.text)), more = dropLog ? [] : kept.log.filter((e) => e.enteredBy === 'tool' && !have.has(e.text));
    if (kept.alerts.length) out = { ...out, alerts: mergeAlerts(out.alerts, kept.alerts) };
    if (more.length) out = { ...out, log: [...out.log, ...more].slice(0, OWN_LIMITS.log) };
  } catch { /* not readable: ours replaces it */ }
  if (people) out = { ...out, alerts: (out.alerts ?? []).filter((a) => people.has(a.member) || (!isFit(a) && !a.dismissed)) };
  const routes = { ...all };
  // The real clock goes with the user's own team; on the sample alone it is not kept.
  if (touched(out) || out.log.length || out.alerts?.length) routes[route.id] = touched(out) ? out : { ...out, clock: 'scenario' }; else delete routes[route.id];
  try { storage.setItem(OWN_KEY, JSON.stringify({ version: 1, routes })); return { own: out, error: null }; } catch (err) { return { own: out, error: `It could not be kept in this browser (${err?.message ?? err}). It lasts until the page closes.` }; }
}

// ---------- a file ----------

const FILE_NOTE = 'A team, a turnaround and a decision log as entered on the Live screen. No results. It gives no go/no-go verdict.';
const usesBar = (o) => Boolean(o && !o.none && (o.unit === 'bar' || o.sizeL !== null || o.fullBar !== null || o.readings.some((r) => r.unit === 'bar')));
export function ownFile(own, route, { savedAt, names = true }) {
  const members = names ? own.members : own.members.map((m, i) => ({ ...m, name: `Member ${i + 1}`, role: '' }));
  return JSON.stringify({ kind: OWN_KIND, version: members.some((m) => usesBar(m.oxygen)) ? OWN_VERSION : 1, savedAt, note: FILE_NOTE, route: route.id, names: names ? 'included as entered' : 'left out, and the log with them',
    members, removed: own.removed, push: own.push && !names ? { ...own.push, setBy: '' } : own.push, log: names ? own.log : [], ...(own.alerts?.length ? { alerts: names ? own.alerts : own.alerts.map((a) => (a.kind === 'drop' ? { ...a, name: '' } : a.kind === 'sos' ? { ...a, name: '', id: '', text: null, says: [], mention: a.mention === null ? null : 'words left out of this file' } : a)) } : {}) }, null, 2);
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
  if (d.version !== 1 && d.version !== OWN_VERSION) return no('Its version is not one this tool knows.');
  if (d.route !== route.id) { const n = typeof d.route === 'string' ? routeName(d.route) : null; return no(n ? `It is for ${n}. Choose that route first, then load it again.` : 'Its route is not one this tool has.'); }
  try { return { ok: true, own: checkOwn({ ...d, clock: 'scenario' }, route), savedAt: time(d.savedAt, 'The time it was saved') }; } catch (err) { return no(err instanceof NotUsable ? err.message : 'It could not be read.'); }
}
