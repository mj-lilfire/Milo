// History view: every route of the selected peak, who climbed it first, when routes were climbed,
// the notable events, and what the sources dispute or leave open. Everything shown comes from
// data/history (tools/build_history.mjs) and has its sources one tap away. The view states what
// sources say; where they differ it lists every version and chooses none.

import { el, svg, fill } from '../ui.js';
import { icon, segments, layout, onLayout } from '../glass.js';
import * as H from './history-logic.js';

const CSS_ID = 'history-view-css', DATA_URL = new URL('../../data/', import.meta.url).href;
const NO_FILTER = Object.freeze({ q: '', status: '', season: '', style: '' });
let m = null; // the mounted view
// Kept while the page is open, so another tab or peak does not lose the place.
const kept = { tab: null, kind: '', filters: { ...NO_FILTER }, peakId: null, open: null, showNames: null, refocus: false };

const storage = () => { try { return window.localStorage; } catch { return null; } };
function ensureCss() {
  if (document.getElementById(CSS_ID)) return Promise.resolve();
  return new Promise((done) => {
    const link = el('link', { id: CSS_ID, rel: 'stylesheet', href: new URL('./history.css', import.meta.url).href });
    link.addEventListener('load', done); link.addEventListener('error', done);
    document.head.append(link);
  });
}

// ---------- small parts ----------

const disputedLabel = (text = 'Disputed') => el('span', { class: 'glass-label-safety' }, text);
const line = (cls, ...c) => el('p', { class: cls }, c);

/** The sources of one statement: a button with their number, and the list it opens. */
let listSeq = 0;
function sourceNodes(ids) {
  const { data } = m, out = [];
  if (!data.names) {
    const n = new Map();
    for (const i of ids) n.set(data.src[i], (n.get(data.src[i]) ?? 0) + 1);
    for (const [site, k] of n) out.push(el('li', { class: 'hs-src' }, el('p', { class: 'hs-src__site' }, data.urls[site], k > 1 && `, ${k} passages`)));
    return out;
  }
  for (const i of ids) {
    const [u, quote, about] = data.src[i], url = data.urls[u], t = H.sourceTitle(url);
    out.push(el('li', { class: 'hs-src' },
      quote ? el('blockquote', { class: 'hs-src__quote' }, `\u201c${quote}\u201d`) : line('hs-src__used', about ? `Used for: ${about}` : 'Used for this entry. The research has no note on the part it supports.'),
      el('a', { class: 'hs-src__link', href: url, target: '_blank', rel: 'noopener noreferrer' }, el('span', {}, t.site, t.page && `: ${t.page}`), el('span', { class: 'sr' }, ' (opens in a new tab)')),
      quote && about && line('hs-src__about', `Supports: ${about}`)));
  }
  return out;
}
function sources(ids, { open = false, named = null, of = null } = {}) {
  if (!ids?.length) return named?.length ? line('hs-named', `Source named in the text: ${named.join(', ')}. No link was recorded with this note.`) : null;
  const list = el('ul', { class: 'hs-srcs', id: `hs-src-${++listSeq}`, hidden: !open });
  if (open) list.append(...sourceNodes(ids));
  const b = el('button', { type: 'button', class: 'hs-srcbtn', 'aria-expanded': String(open), 'aria-controls': list.id, 'aria-label': of ? `${H.plural(ids.length, 'source')} for ${of}` : null }, H.plural(ids.length, 'source'), icon('down', 14));
  b.addEventListener('click', () => {
    if (!list.childElementCount) list.append(...sourceNodes(ids));
    list.hidden = !list.hidden;
    b.setAttribute('aria-expanded', String(!list.hidden));
  });
  return el('div', { class: 'hs-srcwrap' }, b, list);
}

const factList = (rows) => { const r = rows.filter(([, v]) => v); return r.length ? el('dl', { class: 'hs-facts' }, r.map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, v)))) : null; };
const dated = (e) => el('span', { class: 'hs-date' }, H.dateText(e.date));

/** One climb in full: date, who, how, and its sources. */
function eventBlock(e, title, { open = false, bare = false } = {}) {
  const who = H.partyText(e.people, { max: 99, nations: true });
  return el('div', { class: 'hs-event' },
    (!bare || e.disputed) && el('div', { class: 'hs-event__head' }, !bare && el('h4', {}, title), e.disputed && disputedLabel()),
    line('hs-event__when', dated(e), e.season && !/^(spring|summer|autumn|winter)$/.test(title.toLowerCase()) && el('span', { class: 'hs-season' }, e.season)),
    e.what && line('hs-body', e.what),
    who && line('hs-who', who),
    factList([['Reached', e.top && `the ${e.top} summit, not the main summit`], ['High point', e.high], ['Team', e.team], ['Leader', e.leader && e.leader !== who ? e.leader : null], ['Style', e.style]]),
    e.why && line('hs-note', e.why), (e.notes ?? []).map((n) => line('hs-note', n)),
    e.other && eventBlock(e.other, 'Another version'),
    sources(e.s, { open, of: title }));
}
const statement = (x) => el('li', {}, x.d && el('strong', { class: 'hs-date' }, `${H.dateText(x.d)}. `), x.t, (x.n ?? []).map((n) => line('hs-note', n)), sources(x.s, { of: 'this statement' }));
function block(title, ...children) {
  const c = children.flat(Infinity).filter(Boolean);
  return c.length ? el('section', { class: 'hs-block' }, el('h3', {}, title), c) : null;
}

// ---------- the peak's firsts ----------

function firstsPane() {
  const { data } = m;
  const cards = data.firsts.map((f) => {
    const label = H.FIRST_LABELS[f.kind];
    if (f.none) {
      return el('li', { class: 'hs-first hs-first--none' }, el('div', { class: 'hs-first__head' }, el('h3', {}, label)),
        line('hs-first__none', el('span', { class: 'nodata' }, H.NOT_FOUND)), (f.gap ?? []).map((g) => line('hs-note', g)), sources(f.s, { of: label }));
    }
    const who = H.partyText(f.people, { max: 12 }), more = el('div', { class: 'hs-first__more', hidden: true });
    const srcs = sources(f.s, { of: label });
    if (f.style || f.notes || f.why || f.team || f.leader) {
      more.append(...[factList([['Team', f.team], ['Leader', f.leader], ['How', f.style]]), f.why && line('hs-note', f.why), ...(f.notes ?? []).map((n) => line('hs-note', n))].filter(Boolean));
      more.id = `hs-more-${++listSeq}`;
      const b = el('button', { type: 'button', class: 'hs-srcbtn', 'aria-expanded': 'false', 'aria-controls': more.id, 'aria-label': `How, team and notes: ${label}` }, 'Details', icon('down', 14));
      b.addEventListener('click', () => { more.hidden = !more.hidden; b.setAttribute('aria-expanded', String(!more.hidden)); });
      srcs?.prepend(b);
    }
    if (f.disputed) srcs?.append(el('button', { type: 'button', class: 'hs-srcbtn', onClick: () => { m.seg.show('disputes'); m.seg.bar.querySelector('[data-seg="disputes"]').focus(); } }, 'See Disputes'));
    return el('li', { class: 'hs-first' },
      el('div', { class: 'hs-first__head' }, el('h3', {}, label), f.disputed && disputedLabel()),
      line('hs-first__date', H.dateText(f.date)), who && line('hs-who', who),
      srcs, more);
  });
  const other = data.other.length ? el('details', { class: 'hs-other' }, el('summary', {}, `${H.plural(data.other.length, 'other first')} on this mountain`)) : null;
  // Built when opened: some peaks have twenty of them.
  other?.addEventListener('toggle', () => {
    if (other.open && other.childElementCount === 1) other.append(el('ol', { class: 'hs-otherlist' }, [...data.other].sort((a, b) => (a.date ?? '9').localeCompare(b.date ?? '9')).map((o) => el('li', {},
      el('div', { class: 'hs-event__head' }, el('span', { class: 'hs-date' }, H.dateText(o.date)), o.disputed && disputedLabel()),
      line('hs-otherlist__what', o.what), line('hs-who', H.partyText(o.people, { max: 6 }) ?? ''), o.style && line('hs-note', o.style), (o.notes ?? []).map((n) => line('hs-note', n)), o.why && line('hs-note', o.why), sources(o.s, { of: o.what })))));
  });
  return el('div', { class: 'hs-firsts glass-well-thick scroll', tabindex: '0', role: 'region', 'aria-label': `Firsts on ${m.peak.name}` },
    el('ul', { class: 'hs-firstlist' }, cards), other);
}

// ---------- routes ----------

const statusTag = (r) => (r.status === 'disputed' ? disputedLabel() : el('span', { class: ['hs-status', `hs-status--${r.status}`] }, H.STATUS_LABELS[r.status]));
function routeRow(r) {
  const e = H.mainEvent(r), party = e ? H.partyText(e.people) : null, y = H.yearOf(e?.date) ?? (r.fa ? null : H.yearOf(r.name));
  const what = r.fa ? party ?? e.team ?? 'Party not named in the sources read' : r.down ? `Ski descent: ${party ?? 'party not named'}` : e ? `Attempt${party ? `: ${party}` : e.team ? `: ${e.team}` : ''}` : 'No ascent found in the sources read';
  return el('li', { class: 'hs-row', 'data-route': r.id },
    el('button', { type: 'button', class: 'hs-row__btn', 'aria-expanded': 'false', onClick: () => openRoute(r.id) },
      el('span', { class: 'hs-row__year' }, y ?? el('span', { 'aria-label': 'no year' }, '\u2013')),
      el('span', { class: 'hs-row__main' }, el('span', { class: 'hs-row__name' }, r.name), el('span', { class: 'hs-row__who' }, what)),
      el('span', { class: 'hs-row__tags' }, r.live && r.normal && el('span', { class: 'hs-status hs-status--live' }, 'In Live'), r.status !== 'disputed' && r.anyDisputed && disputedLabel(), statusTag(r)),
      r.grade && el('span', { class: 'hs-row__grade' }, H.gradeText(r))));
}

function select(key, label, options) {
  const counts = new Map(H.optionCounts(m.data.routes, key, options.map(([v]) => v)));
  const id = `hs-f-${key}`;
  return el('div', { class: 'hs-field' }, el('label', { for: id }, label),
    el('select', { id, onChange: (e) => { kept.filters[key] = e.target.value; drawRoutes(); } }, el('option', { value: '' }, 'All'),
      options.filter(([v]) => counts.get(v) || kept.filters[key] === v).map(([v, t]) => el('option', { value: v, selected: kept.filters[key] === v }, `${t} (${counts.get(v)})`))));
}
function routesPane() {
  const search = el('input', { type: 'search', id: 'hs-q', value: kept.filters.q, placeholder: m.data.names ? 'Route, climber, year\u2026' : 'Route, country, year\u2026', autocomplete: 'off', spellcheck: 'false' });
  let timer = 0;
  search.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { if (m) { kept.filters.q = search.value; drawRoutes(); } }, 120); });
  const selects = el('div', { class: 'hs-selects', id: 'hs-selects' },
    select('status', 'Status', Object.entries(H.STATUS_LABELS)), select('season', 'Season', Object.entries(H.SEASON_LABELS)), select('style', 'First ascent style', H.STYLE_FILTERS));
  const toggle = el('button', { type: 'button', class: 'glass-button hs-filterbtn', 'aria-expanded': 'false', 'aria-controls': 'hs-selects' }, 'Filters');
  toggle.addEventListener('click', () => { const on = selects.classList.toggle('is-open'); toggle.setAttribute('aria-expanded', String(on)); });
  if (kept.filters.status || kept.filters.season || kept.filters.style) { selects.classList.add('is-open'); toggle.setAttribute('aria-expanded', 'true'); }
  m.count = el('p', { class: 'hs-count', role: 'status' });
  m.list = el('div', { class: 'hs-list' });
  m.clearBtn = el('button', { type: 'button', class: 'hs-srcbtn', onClick: () => { kept.filters = { ...NO_FILTER }; m.panes.routes.replaceWith(m.panes.routes = routesPane()); m.seg.show('routes'); m.panes.routes.querySelector('#hs-q').focus(); } }, 'Clear filters');
  const pane = el('div', { class: 'hs-pane glass-well-thick scroll' },
    el('div', { class: 'hs-filters' }, el('div', { class: 'hs-field hs-field--q' }, el('label', { for: 'hs-q' }, 'Search'), search), toggle, selects),
    el('div', { class: 'hs-countrow' }, m.count, m.clearBtn), m.list);
  drawRoutes();
  return pane;
}
function drawRoutes() {
  const all = m.data.routes, hit = H.filterRoutes(all, kept.filters), on = Object.values(kept.filters).some(Boolean);
  m.count.textContent = on ? `${hit.length} of ${H.plural(all.length, 'route')}` : `${H.plural(all.length, 'route')}: ${H.statusSummary(all)}`;
  m.clearBtn.hidden = !on;
  fill(m.list, hit.length ? H.groupRoutes(hit).map((g) => el('section', { class: 'hs-group' },
    el('h3', { class: 'hs-group__head' }, g.label, el('span', {}, String(g.routes.length))), el('ul', { class: 'hs-rows' }, g.routes.map(routeRow))))
    : line('hs-empty', 'No route fits these filters.'));
  markOpen();
}
function markOpen() {
  for (const li of m.list?.querySelectorAll('.hs-row') ?? []) {
    const on = li.dataset.route === kept.open;
    li.classList.toggle('is-open', on);
    li.firstElementChild.setAttribute('aria-expanded', String(on));
  }
}

function openRoute(id) {
  kept.open = id;
  const r = m.data.routes.find((x) => x.id === id);
  fill(m.detail, routeDetail(r));
  m.detail.hidden = false;
  m.root.classList.add('has-detail');
  markOpen();
  m.list.querySelector('.is-open')?.scrollIntoView({ block: 'nearest' });
  m.detail.querySelector('h2').focus({ preventScroll: true });
}
function closeRoute({ focus = true } = {}) {
  const id = kept.open;
  kept.open = null;
  m.detail.hidden = true;
  m.detail.replaceChildren();
  m.root.classList.remove('has-detail');
  markOpen();
  if (focus && id) m.list.querySelector(`[data-route="${id}"] button`)?.focus();
}
/** To Live, on the tool's own route: the top bar's list does the choosing. */
function toLive(routeId) {
  const pick = document.getElementById('route-select');
  window.location.hash = '#/live';
  if (pick && pick.value !== routeId) { pick.value = routeId; pick.dispatchEvent(new Event('change')); }
}

function routeDetail(r) {
  const drawn = r.live && r.normal, twins = drawn ? m.data.routes.filter((x) => x.live === r.live && x.normal).length : 0;
  const seasonal = [r.winter && eventBlock(r.winter, 'First winter ascent'), ...(r.seasons ?? []).map((e) => eventBlock(e, e.key ? H.SEASON_LABELS[e.key] : 'Season not settled'))];
  const later = (r.repeats ?? []);
  return [
    el('div', { class: 'hs-dhead glass-well-thick' },
      el('button', { type: 'button', class: 'iconbtn hs-close', 'aria-label': 'Close the route', onClick: () => closeRoute() }, icon('close')),
      line('eyebrow', r.group), el('h2', { tabindex: '-1' }, r.name),
      el('div', { class: 'hs-dtags' }, statusTag(r), r.status !== 'disputed' && r.anyDisputed && disputedLabel('An ascent is disputed'), r.summit && el('span', { class: 'hs-status' }, r.summit)),
      drawn ? el('div', { class: 'hs-drawn' }, el('button', { type: 'button', class: 'glass-button-primary', 'data-live': r.live, onClick: () => toLive(r.live) }, 'See it in Live'),
        twins > 1 && line('hs-note', `The tool draws one normal route here. ${twins} entries of this history are variants of it, and only that one line is drawn.`))
        : line('hs-note hs-notdrawn', `${H.NOT_DRAWN}.`)),
    el('div', { class: 'hs-dbody glass-well-thick scroll', tabindex: '0', role: 'region', 'aria-label': `${r.name}: details` },
      r.statusText && line('hs-body', `Status: ${r.statusText}.`), r.statusNote && line('hs-note', r.statusNote),
      r.fa && block('First ascent', eventBlock(r.fa, 'First ascent', { open: true, bare: true })),
      r.claim && block('Earlier claim', eventBlock(r.claim, 'Earlier claim', { bare: true })),
      r.down && block('First descent', eventBlock(r.down, 'First descent', { open: true, bare: true })),
      block('The line', r.side && line('hs-side', r.side), r.desc && line('hs-body', r.desc), sources(r.s, { of: 'the line, repeats and notable points' }),
        r.more && el('ul', { class: 'hs-points' }, r.more.map(statement))),
      block('Grade', r.grade ? [H.SCOPE_LABELS[r.scope] && line('hs-scope', H.SCOPE_LABELS[r.scope]), line('hs-body', r.grade)] : line('hs-body', 'No grade found in the sources read.'),
        (r.gradeAlso ?? []).map((g) => line('hs-note', `Also given as: ${g}`)), r.gradeNote && line('hs-note', r.gradeNote)),
      block('In each season', seasonal, r.winterNote && line('hs-note', r.winterNote)),
      r.attempts && block('Attempts', r.attempts.map((e) => eventBlock(e, 'Attempt', { bare: true }))),
      later.length ? block('Repeats', el('ul', { class: 'hs-points' }, later.map(statement))) : null,
      r.points && block('Notable points', el('ul', { class: 'hs-points' }, r.points.map(statement))),
      r.variations && block('Variations', r.variations.map((v) => el('div', { class: 'hs-event' }, el('h4', {}, v.name), line('hs-event__when', dated(v)), line('hs-who', H.partyText(v.people, { max: 99 }) ?? ''),
        v.n && line('hs-note', `${H.plural(v.n, 'ascent')} counted by 8000ers.com.`), (v.notes ?? []).map((n) => line('hs-note', n)), sources(v.s, { of: v.name })))),
      r.aka && block('Also known as', line('hs-body', r.aka.join('; ')))),
  ];
}

// ---------- seasons ----------

function seasonsPane() {
  const s = m.data.seasons, g = H.seasonGrid(m.data.routes), max = Math.max(1, ...g.rows.flatMap((r) => r.months.map((x) => x.length)));
  const dot = (n) => { const r = 5 + 8 * Math.sqrt(n / max); return svg('svg', { viewBox: '0 0 30 30', width: 30, height: 30, 'aria-hidden': 'true' }, svg('circle', { cx: 15, cy: 15, r, class: 'hs-dot' })); };
  const cell = (list) => el('td', {}, list.length ? el('span', { class: 'hs-cell', title: list.map((r) => r.name).join('\n') }, dot(list.length), el('span', { class: 'hs-cell__n' }, String(list.length))) : el('span', { class: 'sr' }, '0'));
  const sumText = Object.entries(g.seasons).filter(([, n]) => n).map(([k, n]) => `${n} in ${k}`).join(', ');
  const chart = el('figure', { class: 'hs-chart' },
    el('table', {}, el('caption', { class: 'sr' }, 'Number of routes first climbed, by decade and month'),
      el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, el('span', { class: 'sr' }, 'Decade')), H.MONTHS_SHORT.map((x) => el('th', { scope: 'col', 'aria-label': x }, el('span', { class: 'hs-mlong' }, x), el('span', { class: 'hs-mshort' }, x[0]))))),
      el('tbody', {}, g.rows.map((r) => el('tr', {}, el('th', { scope: 'row' }, `${r.decade}s`), r.months.map(cell)))),
      el('tfoot', {}, el('tr', {}, el('th', { scope: 'row' }, 'All'), g.byMonth.map((n) => el('td', {}, n || el('span', { class: 'hs-zero' }, '0')))))),
    el('figcaption', { class: 'hs-note' }, `Each circle counts routes by the month of their first ascent. ${H.plural(g.total, 'route')} of ${m.data.routes.length} have one: ${sumText}, as the sources name the season.${g.noMonth ? ` ${g.noMonth} give no month and ${g.noMonth === 1 ? 'is' : 'are'} not in the picture.` : ''}${g.disputed ? ` ${g.disputed} of them ${g.disputed === 1 ? 'is' : 'are'} disputed and still counted.` : ''} It shows when new routes were climbed, not how often the mountain is climbed.`));
  const top = Math.max(1, ...Object.values(g.seasons));
  const bySeason = el('div', { class: 'hs-byseason' }, el('h4', {}, 'By season'), el('dl', {}, Object.entries(g.seasons).map(([k, n]) => el('div', {}, el('dt', {}, H.SEASON_LABELS[k]), el('dd', {}, n > 0 && el('span', { class: 'hs-bar', style: { width: `${n / top * 120}px` }, 'aria-hidden': 'true' }), String(n))))),
    g.noSeason > 0 && line('hs-note', `${g.noSeason} with no season settled.`));
  return el('div', { class: 'hs-pane glass-well-thick scroll' },
    block('When routes were first climbed', el('div', { class: 'hs-when' }, chart, bySeason)),
    block('Usual seasons', el('ul', { class: 'hs-usual' }, s.usual.map((u) => el('li', {}, el('div', {}, el('h4', {}, u.season[0].toUpperCase() + u.season.slice(1)), line('hs-months', u.months)), el('div', {}, line('hs-body', u.note), sources(u.s, { of: u.season })))))),
    block('Winter', s.winter && line('hs-body', s.winter.t), s.winter && sources(s.winter.s, { named: s.winter.named, of: 'winter' }), s.winterMore && el('ul', { class: 'hs-points' }, s.winterMore.map(statement))),
    s.notes && block('Notes on the seasons', el('ul', { class: 'hs-points' }, s.notes.map((n) => el('li', {}, n.t, sources(n.s, { named: n.named, of: 'this note' }))))));
}

// ---------- timeline ----------

const KIND_MARKS = { first: 'M8 2l1.8 4 4.2.4-3.2 2.8 1 4.3L8 11.3 4.2 13.5l1-4.3L2 6.400l4.200-.4Z', record: 'M3 13V9h3v4M7 13V3h3v10M11 13V6h3v7', accident: 'M4 4l8 8M12 4l-8 8', rescue: 'M8 3v10M3 8h10', dispute: 'M3 5h7l-2-2M13 11H6l2 2', access: 'M4 14V3h8v11M9.500 8.500v.1', other: 'M8 5.500a2.500 2.500 0 1 0 .01 0Z' };
const kindMark = (k) => svg('svg', { viewBox: '0 0 16 16', width: 16, height: 16, class: 'hs-mark', 'aria-hidden': 'true' }, svg('path', { d: KIND_MARKS[k] }));
function timelinePane() {
  const counts = H.kindCounts(m.data.timeline);
  if (kept.kind && !counts.some(([k]) => k === kept.kind)) kept.kind = '';
  const list = el('div', { class: 'hs-timeline' }), status = el('p', { class: 'hs-count', role: 'status' });
  const buttons = [['', 'All', m.data.timeline.length], ...counts.map(([k, n]) => [k, H.KIND_LABELS[k], n])].map(([k, t, n]) => el('button', { type: 'button', class: 'glass-chip hs-kind', 'data-kind': k, onClick: () => { kept.kind = k; draw(); } }, k && kindMark(k), t, el('span', { class: 'hs-kind__n' }, String(n))));
  function draw() {
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.kind === kept.kind));
    const shown = kept.kind ? m.data.timeline.filter((t) => t.kind === kept.kind).length : m.data.timeline.length;
    status.textContent = kept.kind ? `${shown} of ${H.plural(m.data.timeline.length, 'item')}` : H.plural(shown, 'item');
    fill(list, H.timelineDecades(m.data.timeline, kept.kind).map((d) => el('section', { class: 'hs-decade' }, el('h3', {}, d.label),
      el('ol', {}, d.items.map((t) => el('li', { class: ['hs-item', `hs-item--${t.kind}`] },
        el('div', { class: 'hs-item__when' }, el('span', { class: 'hs-date' }, H.dateText(t.date)), el('span', { class: 'hs-item__kind' }, kindMark(t.kind), H.KIND_LABELS[t.kind])),
        el('div', { class: 'hs-item__what' }, el('h4', {}, t.title, t.disputed && disputedLabel()), line('hs-body', t.text), t.people && m.data.names && line('hs-who', H.partyText(t.people, { max: 12 })), (t.notes ?? []).map((n) => line('hs-note', n)), sources(t.s, { of: t.title }))))))));
  }
  draw();
  return el('div', { class: 'hs-pane glass-well-thick scroll' }, el('div', { class: 'hs-kinds', role: 'group', 'aria-label': 'Kind of item' }, buttons), status, list);
}

// ---------- disputes and gaps ----------

function disputesPane() {
  const { disputes } = m.data;
  return el('div', { class: 'hs-pane glass-well-thick scroll' },
    el('p', { class: 'hs-lead' }, `${H.plural(disputes.length, 'point')} on which the sources differ. Every version is listed with its source. This tool does not choose between them.`),
    el('ol', { class: 'hs-disputes' }, disputes.map((d) => el('li', { class: 'hs-dispute' }, el('h3', {}, d.what), d.note && line('hs-note', d.note),
      el('ul', { class: ['hs-versions', d.versions.length > 4 && 'hs-versions--many'] }, d.versions.map((v, i) => el('li', {}, line('hs-vno', `Version ${i + 1}`), line('hs-body', v.c), v.n && line('hs-note', v.n), sources(v.s, { of: `version ${i + 1}` }))))))),
    el('div', { class: 'hs-gapsbelow' }, gapsBody()));
}
const gapsBody = () => [
  el('h3', { class: 'hs-gapshead' }, 'What could not be found'),
  el('p', { class: 'hs-lead' }, 'Questions the research asked and the sources read do not answer. A gap here does not mean that a thing never happened.'),
  el('ul', { class: 'hs-gaps' }, m.data.gaps.map((g) => el('li', {}, el('p', { class: 'hs-body' }, g.t), g.a && el('p', { class: 'hs-note' }, el('strong', {}, 'What a later reading added: '), g.a), sources(g.s, { of: 'this question' })))),
];

// ---------- the ground ----------

/** Shaded relief of the terrain in hand, very dark: a sense of place, no information. */
export function drawGround(canvas, terrain) {
  if (!terrain) return;
  const w = Math.min(960, Math.round(window.innerWidth / 1.6)), h = Math.round(w * window.innerHeight / window.innerWidth);
  const { shades } = H.reliefShades(terrain, w, h, 13);
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d'), img = g.createImageData(w, h);
  for (let i = 0; i < shades.length; i++) {
    const v = Math.min(1, shades[i] * 1.05), k = i * 4;
    img.data[k] = 16 + 82 * v; img.data[k + 1] = 23 + 93 * v; img.data[k + 2] = 34 + 106 * v; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}

// ---------- mount ----------

const TABS = [['firsts', 'Firsts'], ['routes', 'Routes'], ['seasons', 'Seasons'], ['timeline', 'Timeline'], ['disputes', 'Disputes'], ['gaps', 'Not found']];

function build() {
  const { data, root } = m;
  const names = el('button', { type: 'button', class: 'hs-names', id: 'hs-names', role: 'switch', 'aria-checked': String(m.showNames), 'aria-describedby': 'hs-names-note', onClick: () => setShowNames(!m.showNames) },
    el('span', { class: 'hs-names__box', 'aria-hidden': 'true' }), 'Show names');
  m.panes = { firsts: el('div', { class: 'hs-pane hs-pane--firsts' }, firstsPane()), routes: routesPane(), seasons: seasonsPane(), timeline: timelinePane(), disputes: disputesPane(), gaps: el('div', { class: 'hs-pane glass-well-thick scroll' }, gapsBody()) };
  for (const [id, label] of TABS) if (id !== 'firsts') Object.entries({ tabindex: '0', role: 'region', 'aria-label': `${label}, ${m.peak.name}` }).forEach(([k, v]) => m.panes[id].setAttribute(k, v));
  const built = {};
  const items = TABS.map(([id, label]) => ({ id, label, pane: { set hidden(v) { m.panes[id].hidden = v; built[id] = !v; } } }));
  m.seg = segments(items, { label: 'History', onChange: (id) => { if (m.chosen) kept.tab = id; if (id !== 'routes' && kept.open) closeRoute({ focus: false }); } });
  m.seg.bar.classList.add('hs-tabs');
  const head = el('div', { class: 'hs-head glass-well-thick' },
    el('div', { class: 'hs-head__title' }, el('h1', {}, m.peak.name, el('span', { class: 'hs-word' }, ': history')), line('hs-head__sub', `${Math.round(m.peak.elevationM).toLocaleString('en-GB')} m \u00b7 ${H.plural(data.routes.length, 'route')}`, el('span', { class: 'hs-word' }, ` \u00b7 ${H.plural(data.urls.length, data.names ? 'source page' : 'source site')}`))),
    names, el('p', { class: 'sr', id: 'hs-names-note' }, m.showNames ? H.NAMES_ON_NOTE : H.NAMES_OFF_NOTE),
    !m.showNames && line('hs-note hs-head__note', H.NAMES_OFF_NOTE));
  m.detail = el('section', { class: 'hs-detail glass', 'aria-label': 'Route', hidden: true });
  m.detail.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeRoute(); } });
  m.side = el('section', { class: 'hs-side glass', 'aria-label': 'Firsts' });
  const main = el('section', { class: 'hs-main glass', 'aria-label': 'History' }, head, m.seg.bar, Object.values(m.panes));
  fill(m.body, m.side, main, m.detail);
  place();
  m.chosen = false; // the first tab shown is not a choice: another width may start elsewhere
  m.seg.show(tabFor(kept.tab));
  m.chosen = true;
  if (kept.open && tabFor(kept.tab) === 'routes' && data.routes.some((r) => r.id === kept.open)) { const id = kept.open; openRoute(id); if (kept.refocus) names.focus(); }
  if (kept.refocus) { kept.refocus = false; names.focus({ preventScroll: true }); }
  root.dataset.ready = 'true';
}
// On a wide screen the firsts stand beside the lists; elsewhere they are the first tab.
const wide = () => layout() === 'desk';
const tabFor = (id) => (id === null ? (wide() ? 'routes' : 'firsts') : (wide() && id === 'firsts') || (!wide() && layout() === 'phone' && id === 'gaps') ? (id === 'gaps' ? 'disputes' : 'routes') : id);
function place() {
  const inner = m.root.querySelector('.hs-firsts');
  (wide() ? m.side : m.panes.firsts).append(inner);
  if (!wide()) m.panes.firsts.classList.remove('is-empty');
}

function setShowNames(on) {
  kept.showNames = on;
  kept.refocus = true;
  H.writeShowNames(storage(), on);
  // The Replay view reads its own copy first when it has been open in this visit.
  const { replay } = m.store.get();
  if (replay) m.store.set({ replay: { ...replay, showNames: on } });
  load();
}

async function load() {
  const inst = m;
  // The choice made in this visit, else the one kept from an earlier visit, else names shown: as in Replay.
  inst.showNames = kept.showNames ?? H.readShowNames(storage()) ?? true;
  delete inst.root.dataset.ready;
  try {
    const [data] = await Promise.all([H.loadHistory(window.fetch.bind(window), DATA_URL, inst.peak.id, inst.showNames), inst.css]);
    if (m !== inst) return;
    inst.data = data;
    build();
  } catch (err) {
    if (m !== inst) return;
    console.warn('History view: the history could not be loaded.', err);
    fill(inst.body, el('div', { class: 'error-panel', role: 'alert' }, el('h2', {}, 'The history of this peak could not be shown'), el('p', {}, `${err?.message ?? err}`)));
  }
}

export default {
  mount(container, ctx) {
    const st = ctx.store.get();
    if (kept.peakId !== st.peak.id) { kept.peakId = st.peak.id; kept.open = null; kept.filters = { ...NO_FILTER }; kept.kind = ''; }
    // Replay or References may have changed the switch since this view was last open.
    kept.showNames = H.readShowNames(storage()) ?? st.replay?.showNames ?? kept.showNames;
    const ground = el('canvas', { class: 'hist__ground', 'aria-hidden': 'true' }), body = el('div', { class: 'hist__body' }, el('p', { class: 'view__loading', role: 'status' }, 'Loading the history\u2026'));
    const root = el('div', { class: 'immersive hist' }, ground, el('div', { class: 'hist__shade', 'aria-hidden': 'true' }), body);
    container.append(root);
    m = { root, body, store: ctx.store, peak: st.peak, css: ensureCss(), data: null };
    m.off = onLayout(() => { if (m?.data && m.root.dataset.ready) { place(); m.chosen = false; m.seg.show(tabFor(kept.tab)); m.chosen = true; } });
    load();
    // After the first paint: the panels do not wait for the picture behind them.
    requestAnimationFrame(() => setTimeout(() => { if (m?.root === root) drawGround(ground, st.terrain); }, 0));
  },
  unmount() { m?.off?.(); m?.root.remove(); m = null; },
};
