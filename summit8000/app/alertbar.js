// The bar at the top of every view: an emergency flag nobody has dismissed, a position that does not fit
// the route, and who is missing from the picture and why. One press leads to the person in Live, and only
// there can an alert be ended. noticesOf is pure; the rest needs a document.

import { el, fill } from './ui.js';
import { relayout } from './glass.js';
import { openAlerts, mergeAlerts, isDrop, isFit, isTop, withholds, isMention, isCalledOff, calledOffLine, isPlainSaid, earlierWords, alertRank, alertOrder, RANK_STILL, spanWords, messageOf, dropWords, afterWords, oneReadingWords, flagShort, fitKey, misfitWords, offWords, CHECK_WORDS, SOS_WORDS } from './fit-alerts.js';
import { readOwn, withOwn, emptyOwn, OWN_KEY } from './own-team.js';

/** Views with the mountain in them. The others show who needs somebody: flags, drops, hours without movement, and who may be on another mountain. */
export const PICTURE_VIEWS = new Set(['live', 'view3d', 'hazards', 'plan', 'weather']);
const isNum = Number.isFinite;
const short = (t) => String(t ?? '').replace(/\s*\(.*\)\s*$/, '').split(' / ')[0];

/**
 * People of the user's own, or with an imported track, who are not in the picture: [{ id, label, why }].
 * team: live-logic teamView rows. sent: ids of the markers a 3D host was sent, or null where this page draws them.
 * onTerrain(xKm, yKm): false off the terrain, null when nobody knows.
 */
export function notDrawn(team, { sent = null, onTerrain = () => null } = {}) {
  // Of somebody no tracker file was ever loaded for nobody expects a place in the picture.
  return team.filter((v) => (v.fixSource && !v.sample) || (v.entered && (v.position || v.laterFixes || v.tracker?.file))).flatMap((v) => {
    const why = !v.position ? (v.laterFixes ? 'no fix at or before the clock' : 'no fix')
      : onTerrain(v.position.xKm, v.position.yKm) === false ? 'the fix is off the terrain'
        : sent && !isNum(v.position.altM) ? 'tracker gives no height'
          : sent && !sent.has(v.id) ? 'the marker could not be sent' : null;
    return why ? [{ id: v.id, label: v.label, why }] : [];
  });
}

/** "1 person not drawn: tracker gives no height. Anna" */
export function notDrawnWords(list) {
  const n = `${list.length} ${list.length === 1 ? 'person' : 'people'} not drawn: `;
  return new Set(list.map((p) => p.why)).size === 1 ? { lead: `${n}${list[0].why}.`, rest: list.map((p) => p.label).join(', ') } : { lead: n.trim(), rest: list.map((p) => `${p.label} (${p.why})`).join(', ') };
}

/**
 * What the bar says, first things first: [{ kind, key, lead, rest, say, routeId, member, people }]. kind: 'sos', 'drop', 'still', 'earlier', 'mention', 'over',
 * 'watch', 'fit', 'off' or 'missing'. A person with a flag, a drop or hours without movement always has a line of their own; words
 * of an emergency without a flag are one line for all. people: [{ id, label, brief }], the same in few words, for a small screen.
 * sos: emergency flags and drops, [{ routeId, routeName (null for the route on screen), alert, label }]; still and off: [{ id, label, text, brief }], not moving for hours,
 * and off the route; watch: [{ id, label, reading }], one low reading waiting for the next; fits: [{ alert, label }]; missing: notDrawn(). at(iso, routeId): a time with little room.
 */
export function noticesOf({ sos, still = [], off = [], watch = [], fits = [], missing = [], routeId, when, at = when, nowMs }) {
  const out = [], people = new Map(), order = (a, b) => alertOrder(a.alert, b.alert, nowMs), words = sos.filter((s) => isMention(s.alert) && !isCalledOff(s.alert)).sort(order);
  // A person's signals of one kind are one line: the gravest whole, and when the others were.
  for (const s of sos.filter((q) => !isMention(q.alert)).sort(order)) { const k = `${s.routeId} ${s.alert.member} ${s.alert.old ? 'earlier' : s.alert.kind}`; if (!people.has(k)) people.set(k, []); people.get(k).push(s); }
  const keyOf = (k, list) => `${k} ${list.map((s) => `${s.alert.id} ${s.alert.imported}`).sort().join('|')}`, named = (s) => `${s.label}${s.routeName ? `, ${s.routeName}` : ''}`;
  for (const [k, list] of people) {
    const s = list[0], a = s.alert, drop = isDrop(a), t = (iso) => when(iso, s.routeId), few = (iso) => at(iso, s.routeId), others = list.slice(1);
    if (a.old) { // drops of more than a day ago, all of a person as one
      const text = (time) => earlierWords([...list.map((q) => q.alert)].reverse(), (x) => time(x).replace(/\s*\d\d:\d\d.*$/, ''));
      out.push({ rank: alertRank(a), kind: 'earlier', key: keyOf(k, list), lead: named(s), rest: `${text(t)}.`, say: 'Check with the climber.', routeId: s.routeId, member: a.member, people: [{ id: a.member, label: named(s), brief: text(t) }] });
      continue;
    }
    const each = (q) => (drop ? `${Math.round(q.alert.dropM).toLocaleString('en-GB')} m at ${few(q.alert.toTime)}` : q.alert.ended ? calledOffLine(q.alert, few) : q.alert.time === null ? 'one without a time' : few(q.alert.time));
    const also = !others.length ? '' : others.length <= 3 ? ` Also ${others.map(each).join(', ')}.` : ` ${list.length} ${drop ? 'drops' : 'flags'} in all, this one the ${alertRank(a, nowMs) === alertRank(list.at(-1).alert, nowMs) ? 'latest' : 'gravest'}.`;
    const brief = drop ? `dropped ${Math.round(a.dropM).toLocaleString('en-GB')} m, ${few(a.toTime)}${a.restSince ? `, little or no movement since ${few(a.restSince)}` : a.after === 'still' ? ', little or no movement since' : ''}` : a.ended ? calledOffLine(a, few) : a.said ? `SOS${a.time === null ? '' : ` ${few(a.time)}`}${messageOf(a) ? ` \u201c${messageOf(a)}\u201d` : ''}${isPlainSaid(a) ? '' : `; ${a.said}`}` : `SOS flag${a.time === null ? '' : ` ${few(a.time)}`}${messageOf(a) ? `: \u201c${messageOf(a)}\u201d` : ''}`;
    out.push({ rank: alertRank(a, nowMs), kind: drop ? 'drop' : 'sos', key: keyOf(k, list), lead: named(s), rest: `${drop ? `${dropWords(a)}, ${spanWords(t(a.fromTime), t(a.toTime))}. ${afterWords(a, t)}` : flagShort(a, t, nowMs)}${also}`, say: drop ? 'Check with the climber.' : SOS_WORDS, alert: a, routeId: s.routeId, member: a.member, long: Boolean(a.ended), people: [{ id: a.member, label: named(s), brief }] });
  }
  const grave = new Set(sos.filter((s) => s.routeName === null && withholds(s.alert)).map((s) => s.alert.member)); // nobody with an alert is counted among those who rest
  // Several people at one camp for half a day or more: a rest, most likely, and one line for all of them.
  const camps = new Map(); for (const q of still) if (q.camp && !grave.has(q.id)) camps.set(q.camp.id, [...(camps.get(q.camp.id) ?? []), q]);
  const alone = still.filter((q) => grave.has(q.id) || !(camps.get(q.camp?.id)?.length > 1));
  for (const q of alone.sort((a, b) => Number(Boolean(a.camp)) - Number(Boolean(b.camp)))) out.push({ rank: RANK_STILL, kind: 'still', key: `still ${q.id} ${q.key ?? ''}`, lead: q.label, rest: `${q.text}.`, say: q.camp && !grave.has(q.id) ? '' : 'Check with the climber.', routeId, member: q.id, people: [{ id: q.id, label: q.label, brief: q.brief }] });
  for (const list of camps.values()) if (list.length > 1) out.push({ rank: RANK_STILL, kind: 'still', key: `still ${list.map((q) => q.id).join()}`, lead: `${list.length} people at ${list[0].camp.name}`, rest: `not moving for 12 h or more: ${list.map((q) => q.label).join(', ')}${longest(list)}.`, say: '', routeId, member: list[0].id, people: null, who: list });
  out.sort((a, b) => a.rank - b.rank); // stable: within a rank the latest stays first
  if (words.length) {
    const s = words[0], who = [...new Set(words.map(named))];
    out.push({ kind: 'mention', key: keyOf('mention', words), lead: words.length === 1 ? `Message that mentions an emergency: ${who[0]}` : `Messages that mention an emergency (${words.length}): ${who.join(', ')}`, rest: words.length === 1 ? flagShort(s.alert, (iso) => when(iso, s.routeId), nowMs) : '', say: '', routeId: s.routeId, member: s.alert.member, people: null, who: words.map((q) => ({ id: q.alert.member })) });
  }
  for (const s of sos.filter((q) => isCalledOff(q.alert)).sort(order)) out.push({ kind: 'over', key: keyOf('over', [s]), lead: named(s), rest: flagShort(s.alert, (iso) => when(iso, s.routeId), nowMs), say: '', routeId: s.routeId, member: s.alert.member, people: [{ id: s.alert.member, label: named(s), brief: calledOffLine(s.alert, (iso) => at(iso, s.routeId)) }], long: true });
  for (const w of watch) out.push({ kind: 'watch', key: `watch ${w.id} ${w.reading.toTime}`, lead: w.label, rest: oneReadingWords(w.reading), say: '', routeId, member: w.id, people: [{ id: w.id, label: w.label, brief: `newest height ${Math.round(w.reading.dropM).toLocaleString('en-GB')} m lower, one reading` }] });
  if (fits.length) out.push({ kind: 'fit', key: fits.map((q) => `${q.alert.member} ${fitKey(q.alert)}`).join('|'), lead: fits.length === 1 ? fits[0].label : `${fits.length} people: ${fits.map((q) => q.label).join(', ')}`, rest: fits.length === 1 ? misfitWords(fits[0].alert).replace('Position does not fit the route: ', 'Does not fit the route: ') : 'Do not fit the route.', say: CHECK_WORDS, routeId, member: fits[0].alert.member, people: fits.map((q) => ({ id: q.alert.member, label: q.label, brief: `does not fit the route, ${offWords(q.alert)}` })) });
  for (const q of off) out.push({ kind: 'off', key: `off ${q.id} ${q.key ?? ''}`, lead: q.label, rest: q.text, say: '', routeId, member: q.id, people: [{ id: q.id, label: q.label, brief: q.brief }] });
  if (missing.length) { const w = notDrawnWords(missing); out.push({ kind: 'missing', key: JSON.stringify(missing), ...w, say: '', routeId, member: missing[0].id, people: null, who: missing }); }
  return out.map(({ rank, ...n }) => n);
}

const longest = (list) => { const top = list.reduce((a, b) => ((b.minutes ?? 0) > (a.minutes ?? 0) ? b : a)); return top.minutes ? `; longest: ${top.label} ${Math.floor(top.minutes / 60)} h` : ''; };
/** The same for a small screen: one short line for a person, with all there is about them, in the same order. */
export function briefly(notices) {
  const out = [], at = new Map();
  for (const n of notices) for (const p of n.people ?? [null]) {
    if (!p) { out.push({ ...n, full: `${n.lead} ${n.rest}` }); continue; }
    const k = n.kind === 'over' ? n.key : `${n.routeId} ${p.id}`, was = at.get(k); // a test or a cancellation never runs into the line of a real SOS
    if (was) { if (was.kind === 'watch' && n.kind === 'fit') was.kind = 'fit'; /* a press leads to what can be dismissed */ was.rest = `${was.rest.replace(/\.$/, '')}; ${p.brief}`; was.full = `${was.full} ${n.rest}`; continue; }
    const line = { ...n, lead: p.label, member: p.id, rest: p.brief.replace(/^[a-z]/, (c) => c.toUpperCase()), full: `${n.lead}: ${n.rest}` };
    at.set(k, line); out.push(line);
  }
  return out;
}
/** What stands beside lines that do not all fit: "3 people: scroll". */
export const scrollWords = (notices) => { const n = new Set(notices.flatMap((q) => (q.people ?? q.who ?? []).map((p) => `${q.routeId} ${p.id}`))).size; return n > 1 ? `${n} people: scroll` : 'More: scroll'; };

/** Every emergency flag and every drop not dismissed, on any route: what is on screen first, then what this browser keeps. */
export function openSos({ state, routes, keptOwn }) {
  const out = [];
  for (const id of new Set([state.route?.id, ...Object.keys(routes)].filter(Boolean))) {
    const here = id === state.route?.id, kept = here ? null : keptOwn(routes[id]), session = here ? state.scenario?.own : state.routeSessions?.[id]?.scenario?.own, own = session ?? kept;
    for (const alert of openAlerts({ alerts: here ? own?.alerts : mergeAlerts(session?.alerts, kept?.alerts) }).filter((a) => !isFit(a))) {
      const person = here ? state.scenario?.team.find((t) => t.id === alert.member) : own.members.find((t) => t.id === alert.member);
      out.push({ routeId: id, routeName: here ? null : short(routes[id].name), alert, label: alert.name || person?.name || 'Somebody' });
    }
  }
  return out;
}

/**
 * The bar itself. Options: store, routes() by id, view() the id of the open view, embed, teamOf(state) rows of teamView,
 * aside(state, team): { still, off } for noticesOf, at(iso, routeId) a short time, sentIds(state, team) or null, onTerrain(state), when(iso, routeId), speaks() whether this page reads alerts out, open(notice),
 * fresh(notices): those not shown before.
 */
export function createAlertBar({ store, storage, routes, view, embed, teamOf, sentIds, onTerrain, when, at = when, aside = () => ({ still: [], off: [] }), speaks, watches, open, fresh: tell = () => {} }) {
  const node = el('div', { class: 'alertbar glass', id: 'alertbar', role: 'region', 'aria-label': 'Alerts', hidden: true });
  const say = el('p', { class: 'sr', id: 'alert-say', role: 'alert' });
  document.body.append(say);
  const header = document.getElementById('topbar');
  // More lines than there is room for scroll inside the bar, and this says so and scrolls on.
  const well = el('div', { class: 'glass-well-thick alertbar__well' });
  const more = el('button', { type: 'button', class: 'alertbar__more', hidden: true, onClick: () => { const end = well.scrollTop + well.clientHeight >= well.scrollHeight - 4; well.scrollTo({ top: end ? 0 : well.scrollTop + well.clientHeight }); } });
  node.append(well, more);
  // A docked panel has no top bar of its own, but for the one that is it.
  if (embed.mode === 'panel' && embed.panel !== 'top') document.getElementById('view').before(node); else header.append(node);
  const said = new Set(), waiting = [];
  let speak = null;
  let shown = null, raf = 0, cache = new Map(), raw = null;

  // Read again only when what is kept has changed.
  const keptOwn = (route) => {
    let now = null;
    try { now = storage()?.getItem(OWN_KEY) ?? null; } catch { /* nothing kept */ }
    if (now !== raw) { raw = now; cache = new Map(); }
    if (now === null) return null;
    if (!cache.has(route.id)) cache.set(route.id, now.includes(`"${route.id}"`) ? readOwn(storage(), route).own : null);
    return cache.get(route.id);
  };

  function list() {
    const st = store.get(), all = routes(), shown = view();
    if (!all) return [];
    // A docked panel with room for it has the whole alert at its top.
    let sos = openSos({ state: st, routes: all, keptOwn });
    if (embed.mode === 'panel' && embed.panel !== 'top') sos = sos.filter((s) => s.routeName !== null || !isTop(s.alert));
    let fits = [], missing = [], watch = [], still = [], off = [];
    if (st.route && st.scenario) {
      const team = teamOf(st);
      watch = team.filter((v) => v.oneReading && !v.alarm).map((v) => ({ id: v.id, label: v.label, reading: v.oneReading }));
      ({ still, off } = aside(st, team));
      if (PICTURE_VIEWS.has(shown)) fits = openAlerts(st.scenario.own).filter(isFit).flatMap((alert) => { const v = team.find((t) => t.id === alert.member); return v ? [{ alert, label: v.label }] : []; });
      if (PICTURE_VIEWS.has(shown) && watches()) missing = notDrawn(team, { sent: sentIds(st, team), onTerrain: onTerrain(st) });
    }
    return noticesOf({ sos, still, off, watch, fits, missing, routeId: st.route?.id ?? null, when, at, nowMs: st.now ? Date.parse(st.now) : Date.now() });
  }

  // Little room: a phone, or a window as low as one; the docked top bar, one row high, with more than two lines to show.
  const small = (n) => (embed.mode === 'panel' && embed.panel === 'top' ? n > 2 : window.innerWidth < 700 || window.innerHeight < 500);
  function room() {
    more.hidden = node.hidden || well.scrollHeight <= well.clientHeight + 4;
    const h = node.hidden || !header.contains(node) ? 0 : node.offsetHeight + 8;
    const css = `${h}px`;
    if (document.documentElement.style.getPropertyValue('--alert-h') === css) return;
    document.documentElement.style.setProperty('--alert-h', css);
    relayout(); // the panels start lower: the views fit their picture again
  }

  function draw() {
    raf = 0;
    let notices;
    try { notices = list(); } catch (err) { console.warn('Alert bar: the alerts could not be worked out.', err); return; }
    const few = small(notices.length), lines = few ? briefly(notices) : notices, words = JSON.stringify([few, lines.map((n) => [n.key, n.lead, n.rest])]);
    if (words === shown) { room(); return; }
    shown = words;
    const focused = node.contains(document.activeElement) ? `${document.activeElement.dataset.notice} ${document.activeElement.dataset.member}` : null;
    const top = well.scrollTop, first = lines[0]?.key, stay = first === draw.first; // a new first line is shown
    draw.first = first;
    node.hidden = !notices.length;
    node.classList.toggle('alertbar--small', few);
    fill(more, scrollWords(notices));
    fill(well, ...lines.map((n) => el('button', { type: 'button', class: `alertbar__go alertbar__go--${n.kind}${n.long ? ' alertbar__go--long' : ''}`, 'data-notice': n.kind, 'data-member': n.member, 'aria-label': n.full ?? null, title: n.kind === 'mention' ? 'Show the messages in Live' : 'Show this person in Live', onClick: () => open(n) },
      el('span', { class: 'alertbar__line' }, el('strong', {}, n.lead), ' ', el('span', {}, n.rest)))));
    well.scrollTop = stay ? top : 0;
    if (focused) [...node.querySelectorAll('[data-notice]')].find((b) => focused === `${b.dataset.notice} ${b.dataset.member}`)?.focus({ preventScroll: true });
    const fresh = notices.filter((n) => n.kind !== 'missing' && !said.has(n.key));
    for (const n of fresh) said.add(n.key);
    if (fresh.length) tell(fresh);
    // What comes within a moment is said together: a second text would cut the first one off.
    if (fresh.length && speaks()) { waiting.push(...fresh.map((n) => `${n.lead}. ${n.rest} ${n.say}`.trim())); clearTimeout(speak); speak = setTimeout(() => { say.textContent = waiting.splice(0).join(' '); }, 300); } else if (!notices.length) say.textContent = '';
    header.classList.toggle('has-alert', notices.length > 0);
    room();
  }
  const update = () => { raf ||= requestAnimationFrame(draw); };
  // Another page of this tool (a second tab, a docked panel) has raised or dismissed one.
  window.addEventListener('storage', (e) => { if (e.key === OWN_KEY) { takeKept(store, storage()); update(); } });
  new ResizeObserver(room).observe(node);
  window.addEventListener('resize', update);
  store.subscribe((st, prev) => { if (['route', 'scenario', 'now', 'terrain', 'scenePlacement', 'routeSessions', 'peaks'].some((k) => st[k] !== prev[k])) update(); });
  return { update, node };
}

/** Takes in the alerts, and the tool's own log entries, that another page has kept for the open route. */
export function takeKept(store, storage) {
  const st = store.get();
  if (!st.route || !st.scenario) return;
  const kept = readOwn(storage, st.route).own;
  if (!kept) return;
  const own = st.scenario.own ?? emptyOwn(), ids = new Set(st.scenario.team.map((t) => t.id)), have = new Set(own.log.filter((e) => e.enteredBy === 'tool').map((e) => e.text));
  const alerts = mergeAlerts(own.alerts, kept.alerts).filter((a) => ids.has(a.member) || (!isFit(a) && !a.dismissed)), log = [...own.log, ...kept.log.filter((e) => e.enteredBy === 'tool' && !have.has(e.text))];
  if (log.length === own.log.length && JSON.stringify(alerts) === JSON.stringify(own.alerts ?? [])) return;
  store.set({ scenario: withOwn(st.scenario, { ...own, alerts, log }, st.route) });
}
