// The bar at the top of every view: an emergency flag nobody has dismissed, a position that does not fit
// the route, and who is missing from the picture and why. One press leads to the person in Live, and only
// there can an alert be ended. noticesOf is pure; the rest needs a document.

import { el, fill } from './ui.js';
import { relayout } from './glass.js';
import { openAlerts, mergeAlerts, isSos, flagShort, fitKey, misfitWords, CHECK_WORDS, SOS_WORDS } from './fit-alerts.js';
import { readOwn, withOwn, emptyOwn, OWN_KEY } from './own-team.js';

/** Views with the mountain in them. The others show the emergency flags alone. */
export const PICTURE_VIEWS = new Set(['live', 'view3d', 'hazards', 'plan', 'weather']);
const MAX_SOS = 3; // lines of their own; the rest are counted
const isNum = Number.isFinite;
const short = (t) => String(t ?? '').replace(/\s*\(.*\)\s*$/, '').split(' / ')[0];

/**
 * People of the user's own, or with an imported track, who are not in the picture: [{ id, label, why }].
 * team: live-logic teamView rows. sent: ids of the markers a 3D host was sent, or null where this page draws them.
 * onTerrain(xKm, yKm): false off the terrain, null when nobody knows.
 */
export function notDrawn(team, { sent = null, onTerrain = () => null } = {}) {
  return team.filter((v) => v.entered || (v.fixSource && !v.sample)).flatMap((v) => {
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
 * What the bar says, first things first: [{ kind: 'sos'|'fit'|'missing', key, lead, rest, say, routeId, member }].
 * sos: [{ routeId, routeName (null for the route on screen), alert, label }]; fits: [{ alert, label }]; missing: notDrawn().
 */
export function noticesOf({ sos, fits = [], missing = [], routeId, when, nowMs }) {
  const out = [], people = new Map(); // a person's signals are one line, the latest in words
  for (const s of sos) { const k = `${s.routeId} ${s.alert.member}`; if (!people.has(k)) people.set(k, []); people.get(k).push(s); }
  const at = (s) => (s.alert.time === null ? Infinity : Date.parse(s.alert.time)), all = [...people].map(([k, list]) => ({ k, list: list.sort((a, b) => at(b) - at(a)) }));
  const keyOf = ({ k, list }) => `${k} ${list.map((s) => `${s.alert.id} ${s.alert.imported}`).sort().join('|')}`;
  for (const one of all.slice(0, MAX_SOS)) {
    const s = one.list[0], n = one.list.length;
    out.push({ kind: 'sos', key: keyOf(one), lead: `${s.label}${s.routeName ? `, ${s.routeName}` : ''}`, rest: `${flagShort(s.alert, (t) => when(t, s.routeId), nowMs)}${n > 1 ? ` And ${n - 1} more.` : ''}`, say: SOS_WORDS, routeId: s.routeId, member: s.alert.member });
  }
  const more = all.slice(MAX_SOS);
  if (more.length) out.push({ kind: 'sos', key: `more ${more.map(keyOf).join()}`, lead: `${more.length} more with an emergency flag`, rest: more.map((q) => q.list[0].label).join(', '), say: '', routeId: more[0].list[0].routeId, member: more[0].list[0].alert.member });
  if (fits.length) out.push({ kind: 'fit', key: fits.map((q) => `${q.alert.member} ${fitKey(q.alert)}`).join('|'), lead: fits.length === 1 ? fits[0].label : `${fits.length} people: ${fits.map((q) => q.label).join(', ')}`, rest: fits.length === 1 ? misfitWords(fits[0].alert).replace('Position does not fit the route: ', 'Does not fit the route: ') : 'Do not fit the route.', say: CHECK_WORDS, routeId, member: fits[0].alert.member });
  if (missing.length) { const w = notDrawnWords(missing); out.push({ kind: 'missing', key: JSON.stringify(missing), ...w, say: '', routeId, member: missing[0].id }); }
  return out;
}

/** Every emergency flag not dismissed, on any route: what is on screen first, then what this browser keeps. */
export function openSos({ state, routes, keptOwn }) {
  const out = [];
  for (const id of new Set([state.route?.id, ...Object.keys(routes)].filter(Boolean))) {
    const here = id === state.route?.id, kept = here ? null : keptOwn(routes[id]), session = here ? state.scenario?.own : state.routeSessions?.[id]?.scenario?.own, own = session ?? kept;
    for (const alert of openAlerts({ alerts: here ? own?.alerts : mergeAlerts(session?.alerts, kept?.alerts) }).filter(isSos)) {
      const person = here ? state.scenario?.team.find((t) => t.id === alert.member) : own.members.find((t) => t.id === alert.member);
      out.push({ routeId: id, routeName: here ? null : short(routes[id].name), alert, label: alert.name || person?.name || 'Somebody' });
    }
  }
  return out;
}

/**
 * The bar itself. Options: store, routes() by id, view() the id of the open view, embed, teamOf(state) rows of teamView,
 * sentIds(state, team) or null, onTerrain(state), when(iso, routeId), speaks() whether this page reads alerts out, open(notice).
 */
export function createAlertBar({ store, storage, routes, view, embed, teamOf, sentIds, onTerrain, when, speaks, watches, open }) {
  const node = el('div', { class: 'alertbar glass', id: 'alertbar', role: 'region', 'aria-label': 'Alerts', hidden: true });
  const say = el('p', { class: 'sr', id: 'alert-say', role: 'alert' });
  document.body.append(say);
  const header = document.getElementById('topbar');
  // A docked panel has no top bar of its own, but for the one that is it.
  if (embed.mode === 'panel' && embed.panel !== 'top') document.getElementById('view').before(node); else header.append(node);
  const said = new Set();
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
    const st = store.get(), all = routes(), at = view();
    if (!all) return [];
    // A docked panel with room for it has the whole alert at its top.
    let sos = openSos({ state: st, routes: all, keptOwn });
    if (embed.mode === 'panel' && embed.panel !== 'top') sos = sos.filter((s) => s.routeName !== null);
    let fits = [], missing = [];
    if (st.route && st.scenario && PICTURE_VIEWS.has(at)) {
      const team = teamOf(st);
      fits = openAlerts(st.scenario.own).filter((a) => !isSos(a)).flatMap((alert) => { const v = team.find((t) => t.id === alert.member); return v ? [{ alert, label: v.label }] : []; });
      if (watches()) missing = notDrawn(team, { sent: sentIds(st, team), onTerrain: onTerrain(st) });
    }
    return noticesOf({ sos, fits, missing, routeId: st.route?.id ?? null, when, nowMs: st.now ? Date.parse(st.now) : Date.now() });
  }

  function room() {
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
    const words = JSON.stringify(notices.map((n) => [n.key, n.lead, n.rest]));
    if (words === shown) { room(); return; }
    shown = words;
    const focused = node.contains(document.activeElement) ? document.activeElement.dataset.notice : null;
    node.hidden = !notices.length;
    fill(node, notices.length ? el('div', { class: 'glass-well-thick alertbar__well' }, notices.map((n) => el('button', { type: 'button', class: `alertbar__go alertbar__go--${n.kind}`, 'data-notice': n.kind, 'data-member': n.member, title: 'Show this person in Live', onClick: () => open(n) },
      el('strong', {}, n.lead), ' ', el('span', {}, n.rest)))) : null);
    if (focused) node.querySelector(`[data-notice="${focused}"]`)?.focus({ preventScroll: true });
    const fresh = notices.filter((n) => n.kind !== 'missing' && !said.has(n.key));
    for (const n of fresh) said.add(n.key);
    if (fresh.length && speaks()) say.textContent = fresh.map((n) => `${n.lead}. ${n.rest} ${n.say}`).join(' '); else if (!notices.length) say.textContent = '';
    header.classList.toggle('has-alert', notices.length > 0);
    room();
  }
  const update = () => { raf ||= requestAnimationFrame(draw); };
  // Another page of this tool (a second tab, a docked panel) has raised or dismissed one.
  window.addEventListener('storage', (e) => { if (e.key === OWN_KEY) { takeKept(store, storage()); update(); } });
  new ResizeObserver(room).observe(node);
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
  const alerts = mergeAlerts(own.alerts, kept.alerts).filter((a) => ids.has(a.member) || (isSos(a) && !a.dismissed)), log = [...own.log, ...kept.log.filter((e) => e.enteredBy === 'tool' && !have.has(e.text))];
  if (log.length === own.log.length && JSON.stringify(alerts) === JSON.stringify(own.alerts ?? [])) return;
  store.set({ scenario: withOwn(st.scenario, { ...own, alerts, log }, st.route) });
}
