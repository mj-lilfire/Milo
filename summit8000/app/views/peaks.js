// The opening view: a globe with every mountain and a list beside it. Choosing one opens its
// card; "Open" flies down to it and hands over to the Live view. The list works without the
// globe. Rows, search and readiness are in peaks-logic.js; the globe is in ../globe.js,
// and ../flatMap.js stands in for it without WebGL.

import { el, fill, errorPanel } from '../ui.js';
import { icon, layout, onLayout, createSheet, creditStrip } from '../glass.js';
import * as P from './peaks-logic.js';

const PAGE = 120; // rows drawn at once; the rest follow on request
const still = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
let data = null; // kept while the page is open
let s = null;

async function loadData() {
  const get = async (rel) => {
    const res = await fetch(new URL(`../../${rel}`, import.meta.url).href);
    if (!res.ok) throw new Error(`${rel}: HTTP ${res.status}`);
    return res.json();
  };
  const soft = (rel) => get(rel).catch((err) => { console.warn(`${rel} could not be loaded; what it says is left out.`, err); return null; });
  const [index, peaks, terrainIndex, readiness] = await Promise.all([get('data/mountains.json'), get('data/peaks.json'), soft('terrain/index.json'), soft('data/readiness.json')]);
  const { rows, problems } = P.mountainRows(index, peaks);
  if (problems.length) console.warn('Rows left out of the globe:', problems);
  return { rows, index, terrainIndex, readiness };
}

const partsOf = (row) => P.readyParts(row, { terrainIndex: data.terrainIndex, readiness: data.readiness, team: P.peaksWithRealTeam(s.store.get()) });
const tags = (row) => el('span', { class: 'pk-tags' }, partsOf(row).map((p) => el('span', { class: `pk-tag pk-tag--${p.id}`, title: p.title }, p.text)));
const spoken = (row) => `${row.name}, ${Math.round(row.heightM).toLocaleString('en-GB')} metres, ${[row.range, row.countries.join(' and ')].filter(Boolean).join(', ')}. ${partsOf(row).map((p) => p.text).join('. ')}.`;

// ---------- list ----------

function buildList() {
  const search = el('input', { type: 'search', id: 'pk-search', class: 'pk-search', placeholder: 'Search', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Search mountains by name, range or country' });
  const range = el('select', { id: 'pk-range', class: 'pk-range', 'aria-label': 'Range' },
    el('option', { value: '' }, 'All ranges'), P.rangesOf(data.rows).map((r) => el('option', { value: r.range }, `${r.range} (${r.count})`)));
  const count = el('p', { class: 'pk-count', role: 'status' });
  const list = el('ul', { class: 'pk-list', 'aria-label': 'Mountains, highest first' });
  const more = el('button', { type: 'button', class: 'glass-button pk-more', hidden: true, onClick: () => { s.shown += PAGE; drawList(); } }, 'Show more');
  const find = el('div', { class: 'glass-well-thick pk-find' },
    el('div', { class: 'pk-find__head' }, el('h1', { class: 'ptitle' }, 'Peaks'), count),
    el('div', { class: 'pk-find__row' }, search, el('span', { class: 'pk-rangebox' }, range)));
  const well = el('div', { class: 'pk-scroll scroll' }, el('div', { class: 'glass-well-thick pk-well' }, list, more));
  search.addEventListener('input', () => { s.shown = PAGE; drawList(); });
  // On a phone the list is below the fold of the sheet: searching brings it up.
  search.addEventListener('focus', () => { if (layout() === 'phone' && s.sheet.height === 'low') s.sheet.set('full'); });
  range.addEventListener('change', () => { s.shown = PAGE; if (layout() === 'phone' && s.sheet.height === 'low') s.sheet.set('half'); drawList(); });
  search.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { list.querySelector('.pk-row')?.focus(); e.preventDefault(); }
    if (e.key === 'Enter' && s.found.length) { choose(s.found[0].id); e.preventDefault(); }
  });
  list.addEventListener('click', (e) => { const b = e.target.closest('.pk-row'); if (b) choose(b.dataset.id); });
  list.addEventListener('dblclick', (e) => { const b = e.target.closest('.pk-row'); if (b) open(); });
  list.addEventListener('keydown', (e) => {
    const all = [...list.querySelectorAll('.pk-row')], i = all.indexOf(document.activeElement);
    if (i < 0) return;
    const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: all.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    if (to < 0) search.focus(); else all[Math.min(to, all.length - 1)].focus();
  });
  list.addEventListener('pointerover', (e) => s?.globe?.hover(e.target.closest('.pk-row')?.dataset.id ?? null));
  list.addEventListener('pointerleave', () => s?.globe?.hover(null));
  // One stop for the Tab key, however long the list is.
  list.addEventListener('focusin', (e) => { for (const b of list.querySelectorAll('.pk-row[tabindex="0"]')) b.tabIndex = -1; if (e.target.classList.contains('pk-row')) e.target.tabIndex = 0; });
  return { search, range, count, list, more, find, well };
}

function drawList() {
  const { search, range, count, list, more } = s.dom;
  s.found = P.findRows(data.rows, search.value, range.value);
  fill(list, s.found.slice(0, s.shown).map((r) => el('li', {}, el('button', { type: 'button', class: ['pk-row', r.id === s.id && 'is-selected'], 'data-id': r.id, tabindex: '-1', 'aria-pressed': String(r.id === s.id), 'aria-label': spoken(r) },
    el('span', { class: 'pk-row__name' }, r.name), el('span', { class: 'pk-row__m' }, P.heightText(r.heightM)),
    el('span', { class: 'pk-row__where' }, [r.range, r.countries.join(', ')].filter(Boolean).join(' \u00b7 ')), tags(r)))));
  if (!s.found.length) list.append(el('li', { class: 'pk-none' }, 'No mountain matches. Clear the search or choose all ranges.'));
  const first = list.querySelector('.pk-row.is-selected') ?? list.querySelector('.pk-row');
  if (first) first.tabIndex = 0;
  more.hidden = s.found.length <= s.shown;
  const n = data.rows.length;
  count.textContent = s.found.length === n ? `${n} mountains` : `${s.found.length} of ${n}`;
}

// ---------- card ----------

function drawCard() {
  const row = data.rows.find((r) => r.id === s.id) ?? null;
  const { card } = s.dom;
  card.hidden = !row;
  s.root.dataset.card = String(Boolean(row));
  if (!row) { card.replaceChildren(); return; }
  const parts = partsOf(row), planned = parts[0].id === 'planned';
  const routes = row.routes.map((id) => data.readiness?.peaks?.[row.id]?.find((r) => r.id === id)).filter(Boolean);
  s.routeId = row.routes.includes(s.routeId) ? s.routeId : row.routes[0] ?? null;
  const short = (t) => t.replace(/\s*\(.*\)\s*$/, '').split(' / ')[0];
  const line = (r) => [el('span', { class: 'pk-route__name' }, short(r.name)), el('span', { class: 'pk-route__state' }, P.routeText(r))];
  const pick = (r) => el('button', { type: 'button', class: 'pk-route', 'data-route': r.id, 'aria-pressed': String(r.id === s.routeId), onClick: () => { s.routeId = r.id; for (const b of card.querySelectorAll('[data-route]')) b.setAttribute('aria-pressed', String(b.dataset.route === r.id)); } }, line(r));
  s.dom.openBtn = row.built && s.routeId ? el('button', { type: 'button', class: 'glass-button-primary pk-open', onClick: () => open() }, `Open ${row.name}`) : null;
  fill(card, el('div', { class: 'glass-well-thick pk-card__well' },
    el('div', { class: 'pk-card__head' }, el('h2', { class: 'pk-card__name' }, row.name),
      el('button', { type: 'button', class: 'iconbtn', 'aria-label': `Close ${row.name}`, onClick: () => choose(null) }, icon('close'))),
    el('p', { class: 'pk-card__m' }, P.heightText(row.heightM)),
    el('p', { class: 'pk-card__where' }, row.range && el('span', {}, row.range), row.countries.length > 0 && el('span', {}, row.countries.join(', '))),
    planned ? el('p', { class: 'pk-card__planned' }, tags(row), el('span', {}, 'No terrain or route files are built for this mountain yet, so there is nothing to open.')) : tags(row),
    routes.length > 0 && el('div', { class: 'pk-routes', role: 'group', 'aria-label': routes.length > 1 ? 'Choose a route' : 'Route' },
      routes.length > 1 ? routes.map(pick) : el('div', { class: 'pk-route pk-route--only' }, line(routes[0]))),
    s.dom.openBtn));
}

function choose(id) {
  if (!s || s.busy) return;
  const back = s.id;
  s.id = id === s.id ? s.id : id;
  for (const b of s.dom.list.querySelectorAll('.pk-row')) { const on = b.dataset.id === s.id; b.classList.toggle('is-selected', on); b.setAttribute('aria-pressed', String(on)); }
  const had = s.dom.card.contains(document.activeElement), within = s.root.contains(document.activeElement);
  drawCard();
  arrange();
  if (layout() === 'phone') s.sheet.set('low');
  frame();
  if (s.globe) { s.globe.select(s.id); kinds(); if (!s.id) s.globe.reset(); }
  const r = data.rows.find((q) => q.id === s.id);
  s.dom.said.textContent = r ? `${r.name} chosen. ${s.dom.openBtn ? 'Its card has a button to open it.' : 'Planned: nothing to open yet.'}` : 'No mountain chosen.';
  const row = s.dom.list.querySelector(`[data-id="${CSS.escape(s.id ?? back ?? '')}"]`);
  // On a phone the row or the search just used has gone below the card.
  if (s.id && within && !document.activeElement?.getClientRects().length) (s.dom.openBtn ?? s.dom.card.querySelector('button')).focus({ preventScroll: true });
  if (s.id) row?.scrollIntoView({ block: 'nearest' }); else if (had && back) (row?.getClientRects().length ? row : s.dom.search).focus();
}

const kinds = () => s.globe?.setKinds((r) => (partsOf(r)[0].id === 'planned' ? 0 : 1));

// ---------- the flight ----------

/** Opens the chosen peak in the Live view, by a flight unless motion is unwanted or there is no globe. */
async function open() {
  if (!s?.id || s.busy || !s.dom.openBtn) return;
  const mine = s, row = data.rows.find((r) => r.id === s.id), routeId = s.routeId;
  s.busy = true;
  // Inside a 3D host the picture stays up while the host opens the mountain, also without a flight.
  if (!s.globe?.state.ready || (still() && !s.ctx.covers())) {
    s.dom.openBtn.textContent = `Opening ${row.name}\u2026`;
    s.dom.openBtn.setAttribute('aria-disabled', 'true');
    try { await s.ctx.openRoute(routeId); } finally { mine.busy = false; }
    return;
  }
  const { globe, ctx } = s, quiet = still();
  const doc = document.documentElement;
  const said = el('span', { class: 'flight__said', role: 'status' }, quiet ? `Opening ${row.name}\u2026` : `Flying to ${row.name}`);
  const skip = el('button', { type: 'button', class: 'glass-chip flight__skip' }, 'Skip');
  const layer = el('div', { class: 'flight' }, el('div', { class: 'flight__foot' },
    el('p', { class: 'flight__plate glass-plate' }, el('span', { class: 'flight__name' }, row.name), el('span', { class: 'flight__m' }, P.heightText(row.heightM)), said), skip));
  mine.flying = true; // from here the layer owns the globe, not the view
  layer.prepend(globe.root);
  document.body.append(layer);
  doc.dataset.flight = 'on';
  skip.focus({ preventScroll: true });
  ctx.loadTerrain(row.id); // on its way while the camera is
  const flight = quiet ? { over: Promise.resolve(true), skip() {} } : globe.fly(row.id);
  let over = false, left = false, letGo;
  const gone = new Promise((r) => { letGo = r; });
  const end = (e) => {
    if (e.type === 'keydown' && ['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
    e.preventDefault(); e.stopPropagation();
    if (!over) flight.skip();
  };
  const leave = () => { left = true; flight.skip(); letGo(); };
  window.addEventListener('keydown', end, true);
  layer.addEventListener('pointerdown', end, true);
  skip.addEventListener('click', end); // a press by a screen reader sends no pointer event
  window.addEventListener('hashchange', leave);
  const finish = (ms) => {
    window.removeEventListener('hashchange', leave);
    window.removeEventListener('keydown', end, true);
    delete doc.dataset.flight;
    layer.classList.add('is-over');
    setTimeout(() => { globe.dispose(); layer.remove(); }, ms);
  };
  await flight.over;
  over = true;
  window.removeEventListener('keydown', end, true); // what follows may have buttons of its own
  if (left) { finish(0); return; }
  skip.hidden = true;
  said.textContent = `Loading the terrain of ${row.name}`;
  try {
    // The last picture of the flight stays up until the Live view has drawn its first one.
    // Leaving for another view during the wait takes it down at once.
    const opened = ctx.openRoute(routeId);
    await Promise.race([opened, gone]);
    if (left) { opened?.catch((err) => console.warn('The peak could not be opened.', err)); return; }
    await new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); });
  } finally { finish(left ? 0 : 450); }
  document.getElementById('view')?.focus({ preventScroll: true });
}

// ---------- layout ----------

function buildStrip() {
  const strip = creditStrip(null, null);
  const parts = s.globe?.flat ? ['Map made with Natural Earth', 'High Asia from Copernicus GLO-90', 'Snow drawn from height, not observed']
    : s.globe
    ? ['Globe made with Natural Earth', 'High Asia from Copernicus GLO-90', 'Heights drawn taller than they are', 'Snow drawn from height, not observed']
    : ['Heights and positions as listed in the route data'];
  strip.querySelector('.strip__line').prepend(...parts.map((t) => el('span', { class: 'strip__part' }, t)));
  const notes = el('div', { class: 'pk-notes' });
  strip.querySelector('.strip__panel').prepend(notes);
  const say = (credits) => fill(notes, [
    ...(s?.globe?.flat ? ['A flat map in place of the globe. Pale ground is ground above about 5,500 m, not observed snow. The colours are drawn from height and steepness, and the light is a low morning sun from the east; it is not a photograph.', 'No borders are drawn. Where a peak stands on a border, both countries are named.'] : s?.globe ? ['The relief is drawn taller than it is so that it shows from this far away, by about 5 times over the whole region and less close up. Pale ground is ground above about 5,500 m, not observed snow. The colours of the ground are drawn from height and steepness, and the light is a low morning sun from the east; it is not a photograph. The Live view is at true vertical scale.', 'No borders are drawn. Where a peak stands on a border, both countries are named.'] : []),
    ...[...credits, ...(data.index.credits ?? [])].map((c) => `${c.label}: ${c.text}.`),
  ].map((t) => el('p', {}, t)));
  say([]);
  if (s.globe) fetch(new URL('../../data/globe/globe.json', import.meta.url).href).then((r) => r.json()).then((g) => say(g.credits)).catch(() => {});
  return strip;
}

// Puts nodes in a place in order, touching nothing that is there already: moving a node would drop the keyboard focus and the scroll position in it.
function place(parent, ...nodes) {
  if (nodes.length === parent.children.length && nodes.every((n, i) => parent.children[i] === n)) return;
  parent.replaceChildren(...nodes);
}

function arrange() {
  const { dom, sheet, root, strip } = s;
  const desk = layout() === 'desk', phone = layout() === 'phone';
  dom.side.classList.toggle('glass', desk);
  dom.card.classList.toggle('glass', desk);
  if (desk) {
    place(dom.side, dom.find, dom.well);
    for (const n of [dom.side, dom.card, strip]) if (n.parentElement !== root) root.append(n);
  } else {
    // One thing at a time in the part of the sheet that is always in view: the search, or the chosen peak.
    dom.side.remove();
    if (phone && s.id) { place(sheet.head, dom.card); place(sheet.body, dom.find, dom.well); }
    else if (phone) { place(sheet.head, dom.find); place(sheet.body, dom.card, dom.well); }
    else { place(sheet.head); place(sheet.body, dom.card, dom.find, dom.well); }
    place(sheet.over, strip);
  }
}

function frame() {
  if (!s?.globe || s.flying) return;
  const bar = document.getElementById('topbar'), desk = layout() === 'desk';
  s.globe.setFurniture([bar, ...(desk ? [s.dom.side, s.dom.card] : [s.sheet.root]), s.strip, s.dom.hud]);
}

async function mount(container, ctx) {
  const root = el('section', { class: 'pk immersive', 'aria-label': 'Peaks' });
  container.append(root);
  const mine = { ctx, store: ctx.store, root, id: null, routeId: null, shown: PAGE, found: [], globe: null, off: [], dom: {}, busy: false, flying: false };
  s = mine;
  const mapHost = el('div', { class: 'immersive__map' });
  const wait = el('p', { class: 'pk-wait', role: 'status' }, 'Loading the mountains\u2026');
  root.append(mapHost, wait);
  let globeModule = null;
  try {
    [data, globeModule] = await Promise.all([data ?? loadData(), ctx.flatGlobe ? null : import('../globe.js').catch((err) => { console.warn('The globe could not be loaded; the list stands alone.', err); return null; })]);
  } catch (err) {
    if (s !== mine) return;
    fill(root, errorPanel('The list of mountains could not be loaded', `${err?.message ?? err}. The other views are not affected.`));
    return;
  }
  if (s !== mine) return;
  wait.remove();

  s.dom = { ...buildList(), side: el('aside', { class: 'pk-side', 'aria-label': 'List of mountains' }), card: el('aside', { class: 'pk-card', 'aria-label': 'Chosen mountain', hidden: true }), said: el('p', { class: 'sr', role: 'status' }) };
  s.sheet = createSheet({ label: 'Mountains', onHeight: () => frame() });
  root.append(s.dom.said, s.sheet.root);
  const bare = () => { root.dataset.globe = 'none'; s.dom.hud?.remove(); s.strip?.remove(); s.strip = buildStrip(); arrange(); if (layout() === 'phone') s.sheet.set('full'); };
  const failed = (err) => { // not even the pictures: the list takes over
    console.warn('The map could not be drawn; the list stands alone.', err);
    if (s !== mine || !s.globe || s.flying) return;
    s.globe.dispose();
    s.globe = null;
    bare();
  };
  const opts = { rows: data.rows, onPick: (id) => choose(id), reducedMotion: still };
  const goFlat = async () => {
    try {
      const { createFlatMap } = await import('../flatMap.js');
      if (s !== mine || s.flying) return;
      s.globe = createFlatMap(mapHost, opts);
      root.dataset.globe = 'flat';
      s.globe.ready.catch(failed);
    } catch (err) { console.warn('The flat map could not start; the list stands alone.', err); }
  };
  const lost = async (err) => { // WebGL went away after it had started
    console.warn('The globe was lost; the flat map takes its place.', err);
    if (s !== mine || !s.globe || s.flying) return;
    s.globe.dispose();
    s.globe = null;
    await goFlat();
    if (s !== mine) return;
    s.strip?.remove(); s.strip = buildStrip();
    if (!s.globe) { bare(); return; }
    arrange(); frame(); kinds();
    if (s.id) s.globe.select(s.id);
  };
  if (!ctx.flatGlobe) try {
    s.globe = globeModule?.createGlobe(mapHost, { ...opts, home: globeModule.highAsia, onLost: lost }) ?? null;
    if (s.globe) { root.dataset.globe = 'on'; s.globe.ready.catch(failed); }
  } catch (err) { console.warn('The globe could not start; the flat map takes its place.', err); mapHost.replaceChildren(); }
  if (!s.globe) await goFlat();
  if (s !== mine) return;
  if (s.globe) {
    const btn = (label, text, fn) => el('button', { type: 'button', class: 'tv__btn', 'aria-label': label, title: label, onClick: fn }, text);
    s.dom.hud = el('div', { class: 'tv__hud pk-hud' }, btn('Zoom in', '+', () => s.globe.zoom(0.7)), btn('Zoom out', '\u2212', () => s.globe.zoom(1.4)), btn('Back to High Asia', '\u2302', () => s.globe.reset()));
    root.append(s.dom.hud);
    s.strip = buildStrip();
  }
  drawList();
  drawCard();
  if (s.globe) arrange(); else bare();
  kinds();
  frame();
  s.off.push(onLayout(() => { arrange(); requestAnimationFrame(frame); }));
  const ro = new ResizeObserver(() => frame());
  for (const n of [s.dom.side, s.dom.card, s.sheet.root]) ro.observe(n);
  s.off.push(() => ro.disconnect());
  s.off.push(ctx.store.subscribe((st, prev) => { if (st.scenario !== prev.scenario || st.routeSessions !== prev.routeSessions) { drawList(); drawCard(); } }));
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && s?.id && !e.defaultPrevented) choose(null); });
  // For the browser checks: the view that owns this element.
  Object.defineProperty(root, 'peaksView', { value: { get globe() { return mine.globe; }, choose, open, get rows() { return data.rows; } }, configurable: true });
}

function unmount() {
  if (!s) return;
  for (const f of s.off) f();
  if (!s.flying) s.globe?.dispose();
  s = null;
}

export default { id: 'peaks', title: 'Peaks', mount(c, ctx) { mount(c, ctx).catch((err) => { console.warn('The Peaks view failed.', err); fill(c, errorPanel('The Peaks view could not be shown', `${err?.message ?? err}. The other views are not affected.`)); }); }, unmount };
