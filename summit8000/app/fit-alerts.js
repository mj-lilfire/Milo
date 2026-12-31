// Alerts for positions that do not fit the route, and for an emergency flag anywhere in a tracker file. An
// alert is raised once for a person, stays until it is
// dismissed, and is kept with the route's other entries (app/own-team.js), so that a reload does not lose
// it. Raising and dismissing are written to the decision log by the tool. No DOM.

import { misfitsOf } from '../core/tracking.js';
import { formatLocal } from '../core/plan.js';

export const TOOL_AUTHOR = 'Summit 8000, the tool';
export const CHECK_WORDS = 'Check with the climber. This may be a fall, a poor fix or a wrong match.';
const MAX_HANDLED = 5000;
const m0 = (v) => `${Math.round(v).toLocaleString('en-GB')} m`;
const short = (name) => String(name ?? '').replace(/\s*\(.*\)\s*$/, '');
export const fitKey = (f) => `${f.fixTime ?? f.time}|${Math.round(f.altM)}`;

/** "Position does not fit the route: 1,200 m below this section." The number is never rounded away to nothing. */
export const misfitWords = (a) => `Position does not fit the route: ${m0(Math.abs(a.byM))} ${a.byM < 0 ? 'below' : 'above'} ${a.by === 'section' ? 'this section' : 'the route at this point'}.`;
export const sectionWords = (a) => (a.section ? `${short(a.section)}${a.loM !== null ? `, listed ${Math.round(a.loM).toLocaleString('en-GB')} to ${m0(a.hiM)}` : ', no listed range'}` : 'not known');
/** when(iso) gives a time in words. */
export const lastFitWords = (a, when) => (a.lastFit ? `The last fix that did fit: ${when(a.lastFit.time)}, ${m0(a.lastFit.altM)}, ${short(a.lastFit.place) || 'place not known'}.` : 'No earlier fix fits.');

let cache = new WeakMap(); // fixes -> what does not fit, for one route and placement
function misfits(fixes, route, opts) {
  const hit = cache.get(fixes);
  if (hit && hit.route === route && hit.placement === opts.placement) return hit.list;
  const list = misfitsOf(fixes, route, opts);
  cache.set(fixes, { route, placement: opts.placement, list });
  return list;
}

const entry = (text, { now, real, wall }) => Object.freeze({ time: now, author: TOOL_AUTHOR, text, enteredBy: 'tool', clockKind: real ? 'real' : 'scenario', clockSource: real ? 'real time' : 'scenario clock', wallClockTime: wall });
function logged(log, text, clock, max) {
  if (log.some((e) => e.enteredBy === 'tool' && e.text === text)) return { log, full: false };
  return log.length >= max ? { log, full: true } : { log: [...log, entry(text, clock)], full: false };
}

/**
 * The user's entries with any new alert in them, or the same object when there is nothing new.
 * A fix is new when no alert of that person has covered it. clock: { now, real, wall }.
 */
export function raiseAlerts(own, { team, fixesOf, route, origin, placement, offRouteThresholdKm, clock, tz, maxLog = 2000 }) {
  let alerts = own.alerts ?? [], log = own.log;
  const nowMs = Date.parse(clock.now), stamp = (t) => `${formatLocal(t, tz.utcOffsetMinutes).slice(0, 16).replace('T', ' ')} ${tz.label}`;
  for (const who of team) {
    const fixes = fixesOf(who);
    if (!fixes?.length) continue;
    const bad = misfits(fixes, route, { origin, placement, offRouteThresholdKm }).filter((f) => Date.parse(f.time) <= nowMs);
    if (!bad.length) continue;
    const was = alerts.find((a) => !isSos(a) && a.member === who.id) ?? null, handled = new Set(was?.handled ?? []);
    const fresh = bad.filter((f) => !handled.has(fitKey(f)));
    if (!fresh.length) continue;
    const keys = [...handled, ...fresh.map(fitKey)].slice(-MAX_HANDLED);
    if (was && !was.dismissed) { alerts = alerts.map((a) => (a === was ? Object.freeze({ ...was, handled: keys }) : a)); continue; }
    const f = fresh[fresh.length - 1];
    const next = { member: who.id, fixTime: f.time, altM: f.altM, byM: f.byM, by: f.by, section: f.section, loM: f.loM, hiM: f.hiM, lastFit: f.lastFit, raisedAt: clock.now, clockKind: clock.real ? 'real' : 'scenario', dismissed: null, handled: keys };
    const put = logged(log, `${who.name}: ${misfitWords(next)} Fix ${stamp(f.time)}, height ${m0(f.altM)}. Section: ${sectionWords(next)}. ${lastFitWords(next, stamp)} ${CHECK_WORDS}`, clock, maxLog);
    log = put.log; next.notLogged = put.full;
    alerts = [...alerts.filter((a) => a !== was), Object.freeze(next)];
  }
  return alerts === (own.alerts ?? alerts) && log === own.log ? own : { ...own, alerts, log };
}

// ---------- an emergency flag in a tracker file ----------

export const isSos = (a) => a.kind === 'sos';
const MAX_FLAGS = 20;
export const flagKey = (f) => `sos|${f.time ?? 'no time'}|${f.lat === null ? '' : f.lat.toFixed(4)}|${f.event ?? ''}|${f.text ?? ''}`.slice(0, 200);
/** "This file has an emergency flag at 09:48 (later than the clock, without a position)." when(iso) gives a time in words. */
export function flagWords(f, when, nowMs) {
  const lacks = [f.time !== null && Date.parse(f.time) > nowMs && 'later than the clock', !f.placed && 'without a position', f.time === null && 'without a readable time'].filter(Boolean);
  return `an emergency flag${f.time === null ? '' : ` at ${when(f.time)}`}${lacks.length ? ` (${lacks.join(', ')})` : ''}`;
}
export const flagSays = (f) => [f.event ? `Event: ${f.event}.` : 'No event given.', f.text ? `Message: \u201c${f.text}\u201d.` : 'No message given.', f.placed ? `Position ${f.lat.toFixed(5)}, ${f.lon.toFixed(5)}.` : null].filter(Boolean).join(' ');
/** What the entry with the latest time says. It does not end the alert. */
export const newestWords = (a, when) => (a.newest === null ? 'No entry of the file has a readable time.' : `The newest fix, ${when(a.newest.time)}, says the flag is ${a.newest.flag === true ? 'still on' : 'off'}.`);
export const newestSays = (a, when) => (a.newest !== null && a.newest.flag === null ? `The newest fix, ${when(a.newest.time)}, does not say whether the flag is on.` : newestWords(a, when));
export const unreadWords = (n, of) => (n ? `${n} of ${of} ${of === 1 ? 'entry' : 'entries'} of the file could not be read whole.` : null);

/** The user's entries with an alert for every emergency flag not alerted before, or the same object. reportOf(person): what the person's file says. */
export function raiseSos(own, { team, reportOf, clock, tz, maxLog = 2000 }) {
  let alerts = own.alerts ?? [], log = own.log;
  const stamp = (t) => `${formatLocal(t, tz.utcOffsetMinutes).slice(0, 16).replace('T', ' ')} ${tz.label}`;
  for (const who of team) {
    const r = reportOf(who);
    if (!r?.flags.length) continue;
    const was = alerts.find((a) => isSos(a) && a.member === who.id) ?? null, handled = new Set(was?.handled ?? []);
    const fresh = r.flags.filter((f) => !handled.has(flagKey(f)));
    const now = { newest: r.newest, unread: r.unread, entries: r.entries };
    if (!fresh.length) {
      if (was && !was.dismissed && JSON.stringify({ newest: was.newest, unread: was.unread, entries: was.entries }) !== JSON.stringify(now)) alerts = alerts.map((a) => (a === was ? Object.freeze({ ...was, ...now }) : a));
      continue;
    }
    // While one is open the flags it already names stay in it.
    const all = [...(was && !was.dismissed ? was.flags : []), ...fresh].sort((a, b) => (a.time === null ? 1 : b.time === null ? -1 : a.time < b.time ? -1 : a.time > b.time ? 1 : 0));
    const next = { kind: 'sos', member: who.id, name: who.name, flags: all.slice(-MAX_FLAGS), total: (was && !was.dismissed ? was.total : 0) + fresh.length, ...now, raisedAt: clock.now, clockKind: clock.real ? 'real' : 'scenario', dismissed: null, handled: [...handled, ...fresh.map(flagKey)].slice(-MAX_HANDLED) };
    const some = fresh.slice(0, 2).map((f) => `This file has ${flagWords(f, stamp, Date.parse(clock.now))}. ${flagSays(f)}`.slice(0, 320));
    const put = logged(log, `${who.name}: ${some.join(' ')}${fresh.length > 2 ? ` And ${fresh.length - 2} more entries with the flag, the last ${fresh.at(-1).time === null ? 'without a readable time' : `at ${stamp(fresh.at(-1).time)}`}.` : ''} ${[newestSays(next, stamp), unreadWords(r.unread, r.entries)].filter(Boolean).join(' ')}`, clock, maxLog);
    log = put.log; next.notLogged = put.full;
    alerts = [...alerts.filter((a) => a !== was), Object.freeze(next)];
  }
  return alerts === (own.alerts ?? alerts) && log === own.log ? own : { ...own, alerts, log };
}

/** Dismisses the alert of a person: nothing is asked, and it is recorded. */
export function dismissAlert(own, memberId, name, { clock, tz, maxLog = 2000, sos = false }) {
  const a = (own.alerts ?? []).find((x) => x.member === memberId && isSos(x) === sos && !x.dismissed);
  if (!a) return own;
  const at = sos ? a.flags.findLast((f) => f.time !== null)?.time ?? null : a.fixTime, stamp = at === null ? 'without a readable time' : `${formatLocal(at, tz.utcOffsetMinutes).slice(0, 16).replace('T', ' ')} ${tz.label}`;
  const put = logged(own.log, sos ? `${name}: the alert for the emergency flag ${at === null ? stamp : `of ${stamp}`} in the tracker file was dismissed (raised ${formatLocal(a.raisedAt, tz.utcOffsetMinutes).slice(0, 16).replace('T', ' ')}).` : `${name}: the alert \u201cPosition does not fit the route\u201d for the fix of ${stamp}, height ${m0(a.altM)}, was dismissed.`, clock, maxLog);
  return { ...own, log: put.log, alerts: own.alerts.map((x) => (x === a ? Object.freeze({ ...a, dismissed: { at: clock.now, clockKind: clock.real ? 'real' : 'scenario' } }) : x)) };
}

/** Two copies of a route's alerts, from two pages: what either has covered or dismissed stays so. */
export function mergeAlerts(mine = [], other = []) {
  const slot = (a) => `${a.kind ?? 'fit'} ${a.member}`, keys = (a) => (isSos(a) ? a.flags.map(flagKey) : [fitKey(a)]), time = (a) => Date.parse(isSos(a) ? a.raisedAt : a.fixTime);
  const out = new Map(mine.map((a) => [slot(a), a]));
  for (const b of other) {
    const a = out.get(slot(b));
    if (!a) { out.set(slot(b), b); continue; }
    const handled = [...new Set([...a.handled, ...b.handled])];
    // One is open and the other dismissed: the dismissal counts if it covered that fix. Else the later fix.
    const later = time(b) > time(a) ? b : a;
    const [open, shut] = !a.dismissed && b.dismissed ? [a, b] : a.dismissed && !b.dismissed ? [b, a] : [null, null];
    const pick = open ? (keys(open).every((k) => shut.handled.includes(k)) ? shut : open) : later;
    out.set(slot(b), handled.length === pick.handled.length ? pick : Object.freeze({ ...pick, handled: handled.slice(-MAX_HANDLED) }));
  }
  return [...out.values()];
}
export const openAlerts = (own) => (own?.alerts ?? []).filter((a) => !a.dismissed);
