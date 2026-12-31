// Alerts of the Live screen: an emergency flag in a tracker file, and a position that does not fit the route.
// An alert is raised once, stays until somebody dismisses it, can be brought back, and is kept with the
// route's other entries (app/own-team.js), so that a reload does not lose it. Raising, dismissing and
// bringing back are written to the decision log by the tool. No DOM.
//
// A signal (kind 'sos') is one alert for one person: { kind, member, name, id, imported, ...what the file says }.
// id is what the signal is, whatever file it came in; imported names the import that brought it. A dismissal
// holds for that import only, so a new file raises an emergency flag again (a drop only if it is worse by then). A position that does not fit (no kind) is one
// alert for a person, about every fix in keys, and names the largest and the latest difference. A height lost
// faster than on foot (kind 'drop', core/movement.js) is one alert for each, and names no cause.
// changed is the device's time of the last thing done to an alert: of two copies the later one counts.

import { misfitsOf, isPlainSos } from '../core/tracking.js';
import { formatLocal } from '../core/plan.js';

export const TOOL_AUTHOR = 'Summit 8000, the tool';
export const CHECK_WORDS = 'Check with the climber.';
export const ONE_SO_FAR = 'One reading so far.';
export const SOS_WORDS = 'Check with the climber and with the tracker\u2019s own service.';
const MAX_KEYS = 5000, MAX_SIGNALS = 40; // signals kept for a person
const LARGER_M = 100; // a difference larger by this than the one logged is logged again
const m0 = (v) => `${Math.round(v).toLocaleString('en-GB')} m`;
const short = (name) => String(name ?? '').replace(/\s*\(.*\)\s*$/, '');
const clip = (v, n) => (typeof v === 'string' ? v.slice(0, n) : null);
export const fitKey = (f) => `${f.fixTime ?? f.time}|${Math.round(f.altM)}`;
export const isSos = (a) => a.kind === 'sos';
export const isDrop = (a) => a.kind === 'drop';
export const isFit = (a) => !isSos(a) && !isDrop(a);
/** What stands at the top of Live: an emergency flag, and a drop after which nobody seems to have moved, or whose person has not moved now for 2 h or more. */
export const isTop = (a) => isSos(a) || (isDrop(a) && !a.old && (a.after === 'still' || Boolean(a.restSince)));
/** Whether an open alert keeps an arrival, and what was reached, from being said: all of them but drops of more than a day ago after which they went on. */
export const withholds = (a) => isSos(a) || (isDrop(a) && !a.old);
/** Words of an emergency where the file has no flag: chat, or a field the tool does not know. */
export const isMention = (a) => isSos(a) && Boolean(a.mention);
/** What comes first, everywhere: a flag, a drop with no movement after it, another drop, (RANK_STILL: somebody who has not moved for hours), a drop of more than a day ago after which they moved; then words alone, what was called off, a misfit. */
export const alertRank = (a, nowMs = -Infinity) => (isSos(a) ? (isCalledOff(a) ? 5 : isMention(a) ? 4 : 0) : isDrop(a) ? (a.old ? 3.6 : isTop(a) ? 1 : a.after === 'moving' && nowMs - Date.parse(a.toTime) > EARLIER_HOURS * 3600000 ? 3.5 : 2) : 6);
/** An SOS the file gives only as cancelled, ended or a test. */
export const isCalledOff = (a) => isMention(a) && Boolean(a.ended);
export const RANK_STILL = 3;
const timeOf = (a) => { const t = isDrop(a) ? a.toTime : isSos(a) ? a.time : a.fixTime; return t === null || t === undefined ? Infinity : Date.parse(t); };
/** The order of two alerts: by rank, then the latest first. */
export const alertOrder = (a, b, nowMs) => { const x = timeOf(a), y = timeOf(b); return alertRank(a, nowMs) - alertRank(b, nowMs) || (x === y ? 0 : y > x ? 1 : -1); };
/** Two times as one: "15:00 to 15:06 NPT, TUE 18" on one day, else both whole. a, b: "TUE 18 15:00 NPT". */
export function spanWords(a, b, join = ' to ') {
  const [p, q] = [a, b].map((t) => /^(.*?)\s*(\d\d:\d\d)(?:\s+(\S.*))?$/.exec(t));
  return p && q && p[1] === q[1] && p[3] === q[3] ? `${p[2]}${join}${q[2]}${p[3] ? ` ${p[3]}` : ''}${p[1] ? `, ${p[1]}` : ''}` : `${a}${join}${b}`;
}
export const openAlerts = (own) => (own?.alerts ?? []).filter((a) => !a.dismissed);

const stamper = (tz) => (t) => `${formatLocal(t, tz.utcOffsetMinutes).slice(0, 16).replace('T', ' ')} ${tz.label}`;
const utc = (wall) => `${wall.slice(0, 19).replace('T', ' ')} UTC`;
const entry = (text, { now, real, wall }) => Object.freeze({ time: now, author: TOOL_AUTHOR, text, enteredBy: 'tool', clockKind: real ? 'real' : 'scenario', clockSource: real ? 'real time' : 'scenario clock', wallClockTime: wall });
function logged(log, text, clock, max) {
  if (log.some((e) => e.enteredBy === 'tool' && e.text === text)) return { log, full: false };
  return log.length >= max ? { log, full: true } : { log: [...log, entry(text.slice(0, 1000), clock)], full: false };
}
const same = (own, alerts, log) => (alerts === (own.alerts ?? alerts) && log === own.log ? own : { ...own, alerts, log });

// ---------- a position that does not fit the route ----------

/** "Position does not fit the route: 1,200 m below this section." */
export const misfitWords = (a) => `Position does not fit the route: ${offWords(a)}.`;
export const offWords = (a) => `${m0(Math.abs(a.byM))} ${a.byM < 0 ? 'below' : 'above'} ${a.by === 'section' ? 'this section' : 'the route at this point'}`;
export const sectionWords = (a) => (a.section ? `${short(a.section)}${a.loM !== null ? `, listed ${Math.round(a.loM).toLocaleString('en-GB')} to ${m0(a.hiM)}` : ', no listed range'}` : 'not known');
/** when(iso) gives a time in words. */
export const lastFitWords = (a, when) => (a.lastFit ? `The last fix that did fit: ${when(a.lastFit.time)}, ${m0(a.lastFit.altM)}, ${short(a.lastFit.place) || 'place not known'}.` : 'No earlier fix fits.');

const cache = new WeakMap(); // fixes -> what does not fit, for one route and placement
function misfits(fixes, route, opts) {
  const hit = cache.get(fixes);
  if (hit && hit.route === route && hit.placement === opts.placement) return hit.list;
  const list = misfitsOf(fixes, route, opts);
  cache.set(fixes, { route, placement: opts.placement, list });
  return list;
}

const factsOf = (f) => ({ fixTime: f.fixTime ?? f.time, altM: f.altM, byM: f.byM, by: f.by, section: f.section, loM: f.loM, hiM: f.hiM, lastFit: f.lastFit });
const larger = (a, b) => (Math.abs(b.byM) > Math.abs(a.byM) ? b : a), newer = (a, b) => (Date.parse(b.fixTime) > Date.parse(a.fixTime) ? b : a);

/**
 * The user's entries with any new alert in them, or the same object when there is nothing new.
 * A fix is new when no alert of that person has covered it. clock: { now, real, wall }.
 */
export function raiseAlerts(own, { team, fixesOf, route, origin, placement, offRouteThresholdKm, clock, tz, maxLog = 2000 }) {
  let alerts = own.alerts ?? [], log = own.log;
  const nowMs = Date.parse(clock.now), stamp = stamper(tz);
  for (const who of team) {
    const fixes = fixesOf(who);
    if (!fixes?.length) continue;
    const bad = misfits(fixes, route, { origin, placement, offRouteThresholdKm }).filter((f) => Date.parse(f.time) <= nowMs);
    if (!bad.length) continue;
    const was = alerts.find((a) => isFit(a) && a.member === who.id) ?? null, open = was && !was.dismissed;
    const known = new Set([...(was?.handled ?? []), ...(open ? was.keys : [])]), fresh = bad.filter((f) => !known.has(fitKey(f))).map(factsOf);
    if (!fresh.length) continue;
    const largest = fresh.reduce(larger, open ? factsOf(was) : fresh[0]), latest = fresh.reduce(newer, open ? was.latest : fresh[0]);
    const next = { member: who.id, ...largest, latest, keys: [...(open ? was.keys : []), ...fresh.map(fitKey)].slice(-MAX_KEYS), handled: was?.handled ?? [], loggedM: open ? was.loggedM : 0,
      raisedAt: open ? was.raisedAt : clock.now, clockKind: open ? was.clockKind : clock.real ? 'real' : 'scenario', changed: clock.wall, dismissed: null, notLogged: open ? was.notLogged : false };
    if (!open || Math.abs(largest.byM) >= next.loggedM + LARGER_M) {
      const other = fitKey(latest) === fitKey(largest) ? '' : ` The latest that does not fit: fix ${stamp(latest.fixTime)}, height ${m0(latest.altM)}, ${offWords(latest)}.`;
      const newest = fixes.reduce((t, f) => { const ms = f?.validGpsFix === false ? NaN : Date.parse(f?.time); return ms <= nowMs && ms > t ? ms : t; }, -Infinity), alone = next.keys.length === 1 && Date.parse(largest.fixTime) === newest;
      const put = logged(log, `${who.name}: ${misfitWords(largest)}${alone ? ` ${ONE_SO_FAR}` : ''} Fix ${stamp(largest.fixTime)}, height ${m0(largest.altM)}. Section: ${sectionWords(largest)}. ${lastFitWords(largest, stamp)}${other} ${CHECK_WORDS}`, clock, maxLog);
      log = put.log; next.notLogged = put.full; next.loggedM = Math.abs(largest.byM);
    }
    alerts = [...alerts.filter((a) => a !== was), Object.freeze(next)];
  }
  return same(own, alerts, log);
}

// ---------- an emergency flag in a tracker file ----------

/** What a signal is, whatever file it is in: when it starts, or where and what words when it has no time. */
export const signalId = (f) => `${f.time ?? 'no time'}|${f.mention ?? ''}${f.time === null ? `|${f.lat === null ? '' : f.lat.toFixed(4)}|${f.event ?? ''}|${f.text ?? ''}` : ''}`.slice(0, 300);

/**
 * "This file has an emergency flag at 09:48 (later than the clock, without a position)."
 * "Possible emergency: the file says “Status: SOS pending”, at 09:48."
 */
export function flagWords(f, when, nowMs) {
  const lacks = [f.time !== null && Date.parse(f.time) > nowMs && 'later than the clock', !f.placed && 'without a position', f.time === null && 'without a readable time'].filter(Boolean);
  const more = f.count > 1 && f.lastTime !== f.time, at = f.time === null ? '' : more ? ` from ${spanWords(when(f.time), when(f.lastTime))}, in ${f.count} entries` : ` at ${when(f.time)}`, tail = `${lacks.length ? ` (${lacks.join(', ')})` : ''}.`;
  if (f.mention && f.ended) return `The file says ${quoted(f.ended)}${at ? `,${at}` : ''}${tail}`;
  return f.mention ? `Possible emergency: the file says \u201c${f.mention}\u201d${at ? `,${at}` : ''}${tail}` : f.said ? `This file says SOS${at}${tail} ${saidWords(f)}` : `This file has an emergency flag${at}${tail}`;
}
/** The same for a line with little room. */
export function flagShort(f, when, nowMs) {
  if (f.ended) return `${calledOffLine(f, when)}.${f.said ? ` ${saidWords(f)}` : ''}`;
  if (f.said) return flagWords({ ...f, said: null }, when, nowMs).replace('This file has an emergency flag', 'SOS in the file').replace(/\.$/, '') + (messageOf(f) ? `: \u201c${messageOf(f)}\u201d` : '') + `. ${saidWords(f)}`;
  if (f.mention) return `\u201c${f.mention}\u201d${flagWords({ ...f, mention: null }, when, nowMs).replace('This file has an emergency flag', '')}`;
  const said = messageOf(f);
  return `${flagWords(f, when, nowMs).replace('This file has an emergency flag', 'Emergency flag').replace(/\.$/, '')}${said ? `: \u201c${said}\u201d` : ''}.`;
}
/** "Event: SOS. The emergency field says False." */
const saidWords = (f) => `${f.said}. The emergency field says ${f.field === false ? 'False' : 'nothing'}.`;
const cut = (t) => { const s = String(t ?? '').replace(/\s+/g, ' ').trim(); return s.length <= MESSAGE_CHARS + 5 ? s : `${s.slice(0, MESSAGE_CHARS).replace(/\s+\S*$/, '')}\u2026`; };
/** “SOS cancelled”, “all fine, sorry”: the words of the entry itself, for the reader to judge. */
const quoted = (e) => [e.words, e.text].filter((t) => t).map((t) => `\u201c${cut(t)}\u201d`).join(', ');
const endedAt = (f, when) => (f.ended.time === null ? 'without a readable time' : `at ${when(f.ended.time)}`);
const upper = (t) => t.replace(/^./, (c) => c.toUpperCase());
/** What the file says later of an SOS, word for word. It ends nothing; null where nothing is said. */
export const endedWords = (f, when) => (f.ended ? `${upper(endedAt(f, when))} the file says ${quoted(f.ended)}. That does not end this alert.` : null);
/** 'SOS sent TUE 18 09:05 NPT “two buried”; at 09:15 the file says “SOS cancelled”, “all fine, sorry”', with the day once. */
export function calledOffLine(f, when) {
  if (f.mention) return `${upper(endedAt(f, when))} the file says ${quoted(f.ended)}`;
  const day = (t) => (t === null ? null : when(t).replace(/\d\d:\d\d.*$/, '')), said = messageOf(f);
  const off = f.time !== null && f.ended.time !== null && day(f.time) === day(f.ended.time) ? `at ${/\d\d:\d\d/.exec(when(f.ended.time))?.[0] ?? when(f.ended.time)}` : endedAt(f, when);
  return `SOS sent ${f.time === null ? 'without a readable time' : when(f.time)}${said ? ` \u201c${said}\u201d` : ''}; ${off} the file says ${quoted(f.ended)}`;
}
const MESSAGE_CHARS = 60;
/** Whether the words of a field are an SOS and no more, so that nothing is lost when they are left out. */
export const isPlainSaid = (f) => isPlainSos(String(f.said).replace(/^.*?: /, ''));
/** What came with a flag, in up to about 60 characters, or null. "SOS" alone adds nothing to it. */
export function messageOf(f) {
  const said = [f.text, f.event].map((t) => String(t ?? '').replace(/\s+/g, ' ').trim()).find((t) => t && !isPlainSos(t) && ![f.said, f.mention].some((q) => q?.endsWith(`: ${t}`)));
  return said ? cut(said) : null;
}
const say1 = (s, said) => [s.event && said !== `Event: ${s.event}` && `Event: ${s.event}.`, s.text && `Message: \u201c${s.text}\u201d.`].filter(Boolean).join(' ');
export const flagSays = (f) => [(f.says ?? [f]).map((s) => say1(s, f.said)).filter(Boolean).join(' ') || (f.mention || f.said ? null : 'No event and no message given.'), f.placed ? `Position ${f.lat.toFixed(5)}, ${f.lon.toFixed(5)}.` : null].filter(Boolean).join(' ');
/** What the entry with the latest time says. It does not end the alert. */
export const newestSays = (a, when) => (a.newest?.said ? `The newest fix, ${when(a.newest.time)}, says SOS too.` : a.newest && a.said && a.newest.flag === false ? `The newest fix, ${when(a.newest.time)}, does not say SOS. Its emergency field says False${a.field === false ? ', as it did beside the SOS' : ''}.` : !a.newest ? 'No entry of the file has a readable time.' : `The newest fix, ${when(a.newest.time)}, ${a.newest.flag === null ? 'does not say whether a flag is on' : `says the flag is ${a.newest.flag ? 'still on' : 'off'}`}.`);
export const unreadWords = (n, of) => (!n ? null : of < 1 || n > of ? 'The rest of the file could not be read.' : `${n} of ${of} ${of === 1 ? 'entry' : 'entries'} of the file could not be read whole.`);

/** Whether two are one signal to the letter: time, place and words. A run of entries that has gone on is not. */
const PLAIN = ['time', 'lastTime', 'count', 'mention', 'event', 'text', 'placed', 'lat', 'lon', 'says', 'said', 'field', 'ended'];
const identical = (a, b) => PLAIN.every((k) => JSON.stringify(a[k] ?? null) === JSON.stringify(b[k] ?? null));
/** "Dismissed before, at 09:50, for an earlier import." when(iso) gives a time; realNow: whether the clock shown is the real one. */
export const beforeWords = (a, when, realNow = a.before?.clockKind === 'real') => (a.before ? `Dismissed before, at ${when(a.before.at)}${(a.before.clockKind === 'real') === realNow ? '' : a.before.clockKind === 'real' ? ' (real time)' : ' (scenario clock)'}, for an earlier import.` : null);

/**
 * The user's entries with an alert for every signal not alerted before, or the same object. reportOf(person): what
 * the person's file says (core/tracking.js emergencyOf), with `imported`, the time of the import.
 */
export function raiseSos(own, { team, reportOf, clock, tz, maxLog = 2000 }) {
  let alerts = own.alerts ?? [], log = own.log;
  const stamp = stamper(tz);
  for (const who of team) {
    const r = reportOf(who);
    if (!r?.flags.length) continue;
    const imported = r.imported ?? '';
    for (const f of r.flags.slice(-MAX_SIGNALS)) {
      const id = signalId(f), was = alerts.find((a) => isSos(a) && a.member === who.id && a.id === id) ?? null;
      if (was?.dismissed && was.imported >= imported) continue; // dismissed, and this is no newer file
      const facts = { id, imported, time: f.time, lastTime: f.lastTime ?? f.time, count: f.count ?? 1, mention: clip(f.mention, 300), event: clip(f.event, 200), text: clip(f.text, 1000), says: (f.says ?? [f]).slice(-6).map((s) => ({ event: clip(s.event, 200), text: clip(s.text, 1000) })), placed: f.placed === true, lat: f.lat, lon: f.lon, newest: r.newest, unread: r.unread, entries: r.entries, ...(f.said ? { said: clip(f.said, 300), field: f.field ?? null } : {}), ...(f.ended ? { ended: { time: f.ended.time, words: clip(f.ended.words, 300), text: clip(f.ended.text, 1000), kind: f.ended.kind } } : {}) };
      if (was && !was.dismissed) {
        if (was.imported > imported || Object.keys(facts).every((k) => JSON.stringify(was[k] ?? null) === JSON.stringify(facts[k] ?? null))) continue;
        alerts = alerts.map((a) => (a === was ? Object.freeze({ ...was, ...facts, before: identical(was, facts) ? was.before ?? null : null, changed: clock.wall }) : a));
        continue;
      }
      const before = was && identical(was, facts) ? was.dismissed : null;
      const put = logged(log, `${who.name}: ${flagWords(facts, stamp, Date.parse(clock.now))} ${flagSays(facts)} ${[newestSays(facts, stamp), endedWords(facts, stamp), unreadWords(r.unread, r.entries), beforeWords({ before }, stamp, clock.real)].filter(Boolean).join(' ')}${f.time === null || was ? ` Imported ${imported ? utc(imported) : 'before'}.` : ''}`, clock, maxLog);
      log = put.log;
      alerts = [...alerts.filter((a) => a !== was), Object.freeze({ kind: 'sos', member: who.id, name: who.name, ...facts, before, raisedAt: clock.now, clockKind: clock.real ? 'real' : 'scenario', changed: clock.wall, dismissed: null, notLogged: put.full })];
    }
  }
  return same(own, alerts, log);
}

// ---------- a height lost faster than on foot ----------

/** What is not found, for the page and the guide. */
export const SMALL_FALLS = 'With a fix every 10 minutes, falls under about 300 m may be missed.';
export const NOT_CAUGHT = `${SMALL_FALLS} Most of 150 m are. With fixes 30 minutes apart most of 400 m are too. The more often the tracker reports, the smaller the fall it can show.`;
export const NOBODY_SAID = 'No alert does not mean that nobody has fallen.';
/** The sentences that always stand once where the alerts are. */
export const LASTING_SAID = `${NOBODY_SAID} Not a safety device. Emergency words are looked for in English only.`;
const minutesWords = (min) => { const m = Math.max(1, Math.round(min)); return `${m} minute${m === 1 ? '' : 's'}`; };
/** "Dropped 412 m in 10 minutes" */
export const dropWords = (d) => `Dropped ${m0(d.dropM)} in ${minutesWords(d.minutes)}`;
/** How long somebody was at the place where a drop ended before a fix shows movement, in minutes, or null where no such fix is known. */
const lay = (d) => (d.after === 'moving' && d.movedAt ? (Date.parse(d.movedAt) - Date.parse(d.toTime)) / 60000 : null);
/** Who moved on within this time after a drop went on; who lay still for longer may have been carried. */
export const MOVED_ON_HOURS = 2;
/** when(iso), where given, names the fix that shows the movement. */
export function afterWords(d, when = null) {
  if (d.restSince) { const min = Math.round(d.restMinutes), h = Math.floor(min / 60); return `Little or no movement since${when ? ` ${d.restAtLeast ? 'at least ' : ''}${when(d.restSince)}` : ''} (${h} h${min % 60 ? ` ${min % 60} min` : ''}).`; }
  if (d.after !== 'moving') return d.after === 'still' ? 'Little or no movement since.' : 'What came after is not known yet.';
  const at = d.movedAt && when ? ` ${when(d.movedAt)}` : '';
  return `${lay(d) > MOVED_ON_HOURS * 60 ? 'Moved again' : 'Movement since'}${at}.`;
}
/** "From 7,079 m to 6,667 m, 05:33 to 05:43 NPT, TUE 18." when(iso) gives a time. */
export const dropFacts = (d, when) => `From ${m0(d.fromM)} to ${m0(d.toM)}, ${spanWords(when(d.fromTime), when(d.toTime))}${partsOf(d) ? `, in ${partsOf(d)} parts` : ''}.`;
const partsOf = (d) => { const n = Array.isArray(d.parts) ? d.parts.length : d.parts ?? null; return n > 1 ? n : null; };
export const oneReadingWords = (d) => `Newest height ${m0(d.dropM)} lower than ${Math.max(1, Math.round(d.minutes))} min before: one reading so far.`;
const overlaps = (a, b) => a.fromTime < b.toTime && b.fromTime < a.toTime;
const DROP_FACTS = ['fromTime', 'toTime', 'fromM', 'toM', 'dropM', 'minutes', 'after', 'confirmed', 'parts', 'movedAt', 'restSince', 'restMinutes', 'restAtLeast'];
const factOf = (d, k) => (k === 'parts' ? partsOf(d) : d[k] ?? null);
const GREW_M = 100; // a dismissed drop that has become this much larger is not the one that was dismissed
/** Whether what is known now is worse than what somebody dismissed: nobody has moved since, or it went on down. */
const worseDrop = (d, known) => (d.after === 'still' && known.every((a) => a.after !== 'still')) || d.dropM > known.reduce((sum, a) => sum + a.dropM, 0) + GREW_M;

/** A drop that ended longer than this before the newest fix, and after which they moved on within MOVED_ON_HOURS, is old when it is first seen, unless they lie still now: all of those of a person are one low alert. The tool cannot tell skis from somebody being carried, so none goes without a person saying so. */
export const EARLIER_HOURS = 24;
const wentOn = (d) => lay(d) !== null && lay(d) <= MOVED_ON_HOURS * 60;
export const isEarlier = (d, newest) => d.kind === 'drop' && wentOn(d) && !d.restSince && Boolean(newest) && Date.parse(newest) - Date.parse(d.toTime) > EARLIER_HOURS * 3600000;
/** The open old drops of a person as one: { kind: 'earlier', member, id, drops }, oldest first, or null. It has a key and is dismissed like an alert. */
export function earlierGroup(alerts, member) {
  const drops = (alerts ?? []).filter((a) => isDrop(a) && a.old && !a.dismissed && a.member === member).sort((a, b) => Date.parse(a.toTime) - Date.parse(b.toTime));
  return drops.length ? { kind: 'earlier', member, id: 'drops', drops } : null;
}
/** "3 earlier drops, the latest TUE 18 MAY 412 m in 10 min". day(iso) gives a date. */
export function earlierWords(list, day) {
  const d = list[list.length - 1], n = list.length, last = `${day(d.toTime)} ${m0(d.dropM)} in ${Math.max(1, Math.round(d.minutes))} min`;
  return n === 1 ? `1 earlier drop, ${last}` : `${n} earlier drops, the latest ${last}`;
}

/** The user's entries with an alert for every drop not alerted before, or the same object. One that was dismissed stays so in later files too, unless it is worse by then. dropsOf(person): core fastDrops up to the clock; importedOf(person): the time of the import; newestOf(person): that of the newest fix. */
export function raiseDrops(own, { team, dropsOf, importedOf = () => '', newestOf = () => null, clock, tz, maxLog = 2000 }) {
  let alerts = own.alerts ?? [], log = own.log;
  const stamp = stamper(tz);
  for (const who of team) {
    const imported = importedOf(who) ?? '', drops = dropsOf(who) ?? [], newest = newestOf(who), past = drops.filter((d) => isEarlier(d, newest) && !alerts.some((a) => isDrop(a) && a.member === who.id && overlaps(a, d)));
    // All that are old are one entry for a file, whatever the clock does afterwards.
    if (past.length) {
      const file = `File imported ${imported ? utc(imported) : 'before'}.`;
      if (!log.some((e) => e.enteredBy === 'tool' && e.text.startsWith(`${who.name}: `) && e.text.includes(' earlier drop') && e.text.endsWith(file))) log = logged(log, `${who.name}: ${earlierWords(past, (t) => stamp(t).slice(0, 10))}. ${file}`, clock, maxLog).log;
    }
    for (const d of drops.filter((x) => x.kind === 'drop').slice(-MAX_SIGNALS)) {
      // A later fix can make a drop longer: it is the same one while the two share time.
      const known = alerts.filter((a) => isDrop(a) && a.member === who.id && overlaps(a, d)), was = known.find((a) => !a.dismissed) ?? known[0] ?? null, facts = { imported, ...Object.fromEntries(DROP_FACTS.map((k) => [k, factOf(d, k)])), old: was ? was.old === true && wentOn(d) && !d.restSince : isEarlier(d, newest) };
      if (was?.dismissed && !worseDrop(d, known)) continue;
      if (was && !was.dismissed) {
        // With the clock put back less is known: what was found stays.
        if (was.imported > imported || (was.imported === imported && was.confirmed && !d.confirmed) || Object.keys(facts).every((k) => (was[k] ?? (k === 'old' ? false : null)) === facts[k])) continue;
        if (was.old && !facts.old) log = logged(log, `${who.name}: ${dropWords(d)}. ${dropFacts(d, stamp)} ${afterWords(d, stamp)} Check with the climber.`, clock, maxLog).log;
        alerts = alerts.map((a) => (a === was ? Object.freeze({ ...was, ...facts, changed: clock.wall }) : a));
        continue;
      }
      const before = was?.dismissed ?? null;
      const put = facts.old ? { log, full: false } : logged(log, `${who.name}: ${dropWords(d)}. ${dropFacts(d, stamp)} ${afterWords(d, stamp)} ${[beforeWords({ before }, stamp, clock.real), 'Check with the climber.'].filter(Boolean).join(' ')}${was ? ` Imported ${imported ? utc(imported) : 'before'}.` : ''}`, clock, maxLog);
      log = put.log;
      alerts = [...alerts.filter((a) => !known.includes(a)), Object.freeze({ kind: 'drop', member: who.id, name: who.name, id: d.fromTime, ...facts, before, raisedAt: clock.now, clockKind: clock.real ? 'real' : 'scenario', changed: clock.wall, dismissed: null, notLogged: put.full })];
    }
  }
  return same(own, alerts, log);
}

// ---------- dismissing, and bringing back ----------

/** The key of an alert among all of a route. */
export const alertKey = (a) => (a.kind === 'earlier' ? `earlier ${a.member} drops` : isFit(a) ? `fit ${a.member}` : `${a.kind} ${a.member} ${a.id}`);
/** What an alert is about, to ask and to log: "the emergency flag of Anna, 2027-05-20 09:48 NPT". stamp(iso) gives a time. */
export const aboutWords = (a, name, stamp) => (a.kind === 'earlier' ? `the ${a.drops.length > 1 ? `${a.drops.length} earlier drops of ${name}, the latest` : `earlier drop of ${name},`} ${stamp(a.drops.at(-1).toTime)}` : isDrop(a) ? `the drop of ${m0(a.dropM)} of ${name}, ${stamp(a.toTime)}` : isSos(a) ? `the ${isCalledOff(a) ? `entry \u201c${a.ended.words}\u201d` : a.mention ? `possible emergency (\u201c${a.mention}\u201d)` : a.said ? 'SOS' : 'emergency flag'} of ${name}, ${a.time === null ? 'without a readable time' : stamp(a.time)}` : `the alert that the position of ${name} does not fit the route, ${stamp(a.fixTime)}`);
const change = (own, a, next, text, clock, maxLog) => ({ ...own, log: logged(own.log, text, clock, maxLog).log, alerts: own.alerts.map((x) => (x === a ? Object.freeze(next) : x)) });

/** Dismisses one alert, and records it. */
export function dismissAlert(own, key, name, { clock, tz, maxLog = 2000 }) {
  const group = key.startsWith('earlier ') ? earlierGroup(own.alerts, key.split(' ')[1]) : null, shut = { changed: clock.wall, dismissed: { at: clock.now, clockKind: clock.real ? 'real' : 'scenario' } };
  if (group) return { ...own, log: logged(own.log, `Dismissed at ${utc(clock.wall)}: ${aboutWords(group, name, stamper(tz))}.`, clock, maxLog).log, alerts: own.alerts.map((a) => (group.drops.includes(a) ? Object.freeze({ ...a, ...shut }) : a)) };
  const a = (own.alerts ?? []).find((x) => alertKey(x) === key && !x.dismissed);
  if (!a) return own;
  const next = { ...a, changed: clock.wall, dismissed: { at: clock.now, clockKind: clock.real ? 'real' : 'scenario' }, ...(!isFit(a) ? {} : { handled: [...new Set([...a.handled, ...a.keys])].slice(-MAX_KEYS) }) };
  return change(own, a, next, `Dismissed at ${utc(clock.wall)}: ${aboutWords(a, name, stamper(tz))}.`, clock, maxLog);
}

/** The old drops of a person that were dismissed together last, as one, or null when the key is of something else. */
export function dismissedGroup(alerts, key) {
  if (!key.startsWith('earlier ')) return null;
  const member = key.split(' ')[1], shut = (alerts ?? []).filter((a) => isDrop(a) && a.old && a.dismissed && a.member === member), last = shut.map((a) => String(a.changed)).sort().at(-1), drops = shut.filter((a) => String(a.changed) === last).sort((a, b) => Date.parse(a.toTime) - Date.parse(b.toTime));
  return drops.length ? { kind: 'earlier', member, id: 'drops', drops } : null;
}
/** Brings a dismissed alert back, as it was, and records it. */
export function restoreAlert(own, key, name, { clock, tz, maxLog = 2000 }) {
  const group = dismissedGroup(own.alerts, key);
  if (group) return { ...own, log: logged(own.log, `Brought back at ${utc(clock.wall)}: ${aboutWords(group, name, stamper(tz))}.`, clock, maxLog).log, alerts: own.alerts.map((a) => (group.drops.includes(a) ? Object.freeze({ ...a, changed: clock.wall, dismissed: null }) : a)) };
  const a = (own.alerts ?? []).find((x) => alertKey(x) === key && x.dismissed);
  if (!a) return own;
  const mine = new Set(a.keys ?? []), next = { ...a, changed: clock.wall, dismissed: null, ...(!isFit(a) ? {} : { handled: a.handled.filter((k) => !mine.has(k)) }) };
  return change(own, a, next, `Brought back at ${utc(clock.wall)}: ${aboutWords(a, name, stamper(tz))}.`, clock, maxLog);
}

// ---------- two pages ----------

const later = (a, b) => (String(b.changed ?? '') > String(a.changed ?? '') ? b : a);

function joinFits(a, b) {
  const last = later(a, b), open = [a, b].filter((x) => !x.dismissed);
  if (!open.length) return Object.freeze({ ...last, handled: [...new Set([...a.handled, ...b.handled])].slice(-MAX_KEYS) });
  // Handled is only what somebody dismissed. What the later of the two has open again is not.
  const handled = new Set([...a.handled, ...b.handled].filter((k) => last.dismissed || !last.keys.includes(k)));
  const keys = [...new Set(open.flatMap((x) => x.keys))].filter((k) => !handled.has(k));
  if (!keys.length) return Object.freeze({ ...(a.dismissed ? a : b.dismissed ? b : last), handled: [...handled].slice(-MAX_KEYS) });
  const facts = open.flatMap((x) => [factsOf(x), x.latest]).filter((f) => !handled.has(fitKey(f))), from = facts.length ? facts : [factsOf(last)];
  const first = open.reduce((x, y) => (Date.parse(y.raisedAt) < Date.parse(x.raisedAt) ? y : x));
  return Object.freeze({ ...last, dismissed: null, ...from.reduce(larger), latest: from.reduce(newer), keys: keys.slice(-MAX_KEYS), handled: [...handled].slice(-MAX_KEYS), loggedM: Math.max(...open.map((x) => x.loggedM ?? 0)), raisedAt: first.raisedAt, clockKind: first.clockKind });
}
function joinSignals(a, b) {
  if (isDrop(a) && Boolean(a.dismissed) !== Boolean(b.dismissed)) {
    // A dismissed drop stays so for later files: only what is worse, or was brought back after it, is open again.
    const [open, shut] = a.dismissed ? [b, a] : [a, b];
    return worseDrop(open, [shut]) ? open : later(shut, open);
  }
  if (a.imported !== b.imported && Boolean(a.dismissed) !== Boolean(b.dismissed)) {
    // A dismissal holds for the file it was made on, and for older ones.
    const [open, shut] = a.dismissed ? [b, a] : [a, b];
    return open.imported > shut.imported ? open : shut;
  }
  return later(a, b);
}
/** Two copies of a route's alerts, from two pages: every alert of either, and of one that both have the later state. */
export function mergeAlerts(mine = [], other = []) {
  const out = new Map(mine.map((a) => [alertKey(a), a]));
  for (const b of other) {
    // Two pages can give one drop two beginnings: drops of a person that share time are one.
    const k = isDrop(b) && !out.has(alertKey(b)) ? [...out].find(([, x]) => isDrop(x) && x.member === b.member && overlaps(x, b))?.[0] ?? alertKey(b) : alertKey(b), a = out.get(k);
    if (!a) out.set(k, b); else if (JSON.stringify(a) !== JSON.stringify(b)) out.set(k, isFit(a) ? joinFits(a, b) : joinSignals(a, b));
  }
  return [...out.values()];
}
