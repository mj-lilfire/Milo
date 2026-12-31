// Behaviour of the glass shell (app/glass.css, app/shell.css): the reader setting, the page
// layout (desk, side sheet, phone), the bottom sheet, folds, segments and the credit strip.
// No data and no wording about the mountain is decided here.

import { el, svg, fill } from './ui.js';

// ---------- icons ----------

const ICONS = {
  peaks: '<circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8M12 3c-5 5-5 13 0 18M12 3c5 5 5 13 0 18"/>',
  live: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',
  hazards: '<path d="M12 4 21 20H3Z"/><path d="M12 10v5M12 17.4v.1"/>',
  weather: '<path d="M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3M3 19h6"/>',
  view3d: '<path d="m3 19 6-11 4 6 2-3 6 8Z"/>',
  plan: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  replay: '<path d="M4 5v5h5"/><path d="M4.6 10A8 8 0 1 1 4 13.5"/>',
  history: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3Z"/><path d="M5 17a3 3 0 0 1 3-3h11M9 8h6"/>',
  references: '<path d="M7 3h7l4 4v14H7Z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>',
  more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.4v.1"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  panels: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 0 0 16Z" fill="currentColor"/>',
};
export function icon(name, size = 18) {
  const n = svg('svg', { viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'icon' });
  n.innerHTML = ICONS[name] ?? '';
  return n;
}

// ---------- reader setting ----------

const READER = Object.freeze({
  clear: { glass: 'full', label: 'Clear', note: 'Frosted glass: the mountain shows softly in the panel edges.' },
  tinted: { glass: 'lite', label: 'Tinted', note: 'No blur, darker panel edges. Lighter work for a slow machine.' },
  solid: { glass: 'solid', label: 'Solid', note: 'Nothing shows through the panels.' },
});
const defaultReader = (mode) => (mode === 'panel' ? 'solid' : mode === 'overlay' ? 'tinted' : 'clear');
// Kept per kind of page: a choice made in the browser is not carried into a docked panel.
const readerKey = (mode) => `summit8000.panels.${mode}`;

function readStored(key) { try { return window.localStorage.getItem(key); } catch { return null; } }
function writeStored(key, v) { try { window.localStorage.setItem(key, v); return true; } catch { return false; } }

/** Applies the saved setting to <html data-glass> and fills the popover #reader-pop. */
export function initReader(mode) {
  const root = document.documentElement;
  const key = readerKey(mode);
  // In the overlay the page cannot blur the host's picture, so "Clear" is not offered there,
  // unless the host says it draws the blur itself (setHostBlur).
  let hostBlur = false;
  const options = Object.keys(READER);
  const offered = (k) => options.includes(k) && !(mode === 'overlay' && k === 'clear' && !hostBlur);
  const valid = (v) => (offered(v) ? v : offered('clear') && mode === 'overlay' ? 'clear' : defaultReader(mode));
  let chosen = readStored(key); // what the reader picked, or null: a host never overrides it
  let current = valid(chosen);
  const note = el('p', { class: 'reader__note', role: 'status' });
  const buttons = options.map((k) => el('button', { type: 'button', class: 'glass-tab', 'data-reader': k, onClick: () => set(k, true) }, READER[k].label));
  function set(k, save) {
    current = k;
    root.dataset.glass = READER[k].glass;
    for (const b of buttons) { b.setAttribute('aria-pressed', String(b.dataset.reader === k)); b.hidden = !offered(b.dataset.reader); }
    if (save) chosen = k;
    const saved = save ? writeStored(key, k) : true;
    note.textContent = `${READER[k].note}${saved ? '' : ' This browser does not allow saving, so the choice lasts until the page closes.'}`;
  }
  const pop = document.getElementById('reader-pop');
  if (pop) fill(pop, el('p', { class: 'pop__title', id: 'reader-title' }, 'Panels'), el('div', { class: 'seg seg--line', role: 'group', 'aria-labelledby': 'reader-title' }, buttons), note);
  set(current, false);
  window.addEventListener('storage', (e) => { if (e.key === key) { chosen = e.newValue; set(valid(chosen), false); } });
  return {
    get: () => current,
    /** The 3D host blurs its picture under the shells (its capability "glassBlur"), or no longer does. */
    setHostBlur(on) { if (hostBlur === on) return; hostBlur = on; set(valid(chosen), false); },
  };
}

// ---------- popovers ----------

const openPops = new Set();
/** A button that shows and hides a plate. Escape and a press elsewhere close it; focus returns to the button. */
export function bindPopover(button, pop, { fallback = null } = {}) {
  const close = (refocus = false) => {
    if (pop.hidden) return;
    pop.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    openPops.delete(close);
    if (refocus) (button.getClientRects().length ? button : fallback ?? button).focus();
  };
  const open = () => {
    for (const c of [...openPops]) c();
    pop.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    openPops.add(close);
    pop.querySelector('a, button, select')?.focus({ preventScroll: true });
  };
  button.setAttribute('aria-expanded', 'false');
  button.addEventListener('click', () => (pop.hidden ? open() : close(true)));
  for (const n of [button, pop]) n.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !pop.hidden) { e.stopPropagation(); close(true); } });
  document.addEventListener('pointerdown', (e) => { if (!pop.hidden && !pop.contains(e.target) && !button.contains(e.target)) close(); }, true);
  return { open, close };
}

// ---------- layout ----------

// phone: map with a bottom sheet and a tab bar. side: the same sheet docked at the right, for
// tablets and short landscape screens. desk: floating panels. dock: one docked panel page.
export const PHONE_MAX = 760;
const DESK_MIN = 1120, SHORT_MAX = 520;
let mode = null;
const layoutListeners = new Set();
export function layoutFor(width, height, embedMode = 'standalone') {
  if (embedMode === 'panel') return 'dock';
  if (width <= PHONE_MAX) return 'phone';
  return width < DESK_MIN || height <= SHORT_MAX ? 'side' : 'desk';
}
export function initLayout(embedMode) {
  const apply = () => {
    const next = layoutFor(window.innerWidth, window.innerHeight, embedMode);
    if (next === mode) return;
    mode = next;
    document.documentElement.dataset.layout = mode;
    for (const fn of [...layoutListeners]) fn(mode);
  };
  apply();
  window.addEventListener('resize', apply);
}
/** The room for the panels has changed though the layout has not: every view places itself again, and the focus stays. */
export function relayout() {
  const at = document.activeElement;
  for (const fn of [...layoutListeners]) fn(mode);
  if (at && at !== document.activeElement && at.isConnected) at.focus({ preventScroll: true });
}
export const layout = () => mode;
export function onLayout(fn) { layoutListeners.add(fn); return () => layoutListeners.delete(fn); }

// ---------- folds ----------

/**
 * Text that opens on a tap. Returns { button, region }: the button keeps its state while the
 * figures around it are redrawn, because neither node is rebuilt.
 */
let foldSeq = 0;
export function fold(text, ...children) {
  const region = el('div', { class: 'fold', id: `fold-${++foldSeq}`, hidden: true }, children);
  const button = el('button', { type: 'button', class: 'foldbtn', 'aria-expanded': 'false', 'aria-controls': region.id }, icon('info', 16), el('span', {}, text), icon('down', 16));
  button.addEventListener('click', () => setFold(button, region, region.hidden));
  return { button, region };
}
function setFold(button, region, open) {
  region.hidden = !open;
  button.setAttribute('aria-expanded', String(open));
}

/** A row of segments over a set of panes; one is shown. items: [{ id, label, pane }]. */
export function segments(items, { label, onChange = null } = {}) {
  const buttons = items.map((it) => el('button', { type: 'button', class: 'glass-tab', 'data-seg': it.id, onClick: () => show(it.id) }, it.label));
  const bar = el('div', { class: 'seg glass-well-thin', role: 'group', 'aria-label': label }, buttons);
  let current = null;
  function show(id) {
    current = id;
    items.forEach((it, i) => { buttons[i].setAttribute('aria-pressed', String(it.id === id)); it.pane.hidden = it.id !== id; });
    onChange?.(id);
  }
  return { bar, show, get current() { return current; }, setLabel(id, text) { const i = items.findIndex((it) => it.id === id); if (i >= 0 && buttons[i].textContent !== text) buttons[i].textContent = text; } };
}

// ---------- bottom sheet ----------

const HEIGHTS = ['low', 'half', 'full'];
const HEIGHT_WORDS = { low: 'low', half: 'half height', full: 'full height' };

/**
 * The sheet that holds a view's panels on a phone. Three heights, set by dragging the bar, by
 * the two arrow buttons, or with the grip focused by the arrow keys, Home and End. In the side
 * layout it is a column at the right and always whole.
 */
export function createSheet({ label, onHeight = null } = {}) {
  const head = el('div', { class: 'sheet__head' });
  const body = el('div', { class: 'sheet__body', tabindex: '-1' });
  const over = el('div', { class: 'sheet__over' });
  const lower = el('button', { type: 'button', class: 'sheet__step', 'aria-label': 'Lower the panel', onClick: () => step(-1) }, icon('down'));
  const raise = el('button', { type: 'button', class: 'sheet__step', 'aria-label': 'Raise the panel', onClick: () => step(1) }, icon('up'));
  const grip = el('button', { type: 'button', class: 'sheet__grip' }, el('span', { class: 'sheet__gripbar', 'aria-hidden': 'true' }));
  const bar = el('div', { class: 'sheet__bar glass-well-thick' }, lower, grip, raise);
  const root = el('section', { class: 'sheet glass', 'aria-label': label }, over, bar, head, body);
  let height = 'low';

  function set(next, { animate = true } = {}) {
    const before = root.getBoundingClientRect().height;
    const changed = next !== height;
    height = next;
    root.style.height = '';
    root.dataset.height = height;
    document.documentElement.dataset.sheet = height; // the map's own buttons go while the sheet is over it
    const i = HEIGHTS.indexOf(height);
    lower.setAttribute('aria-disabled', String(i === 0));
    raise.setAttribute('aria-disabled', String(i === HEIGHTS.length - 1));
    grip.setAttribute('aria-label', `Panel at ${HEIGHT_WORDS[height]}. Drag it, or use the up and down arrow keys.`);
    // The height is set at once and only the position is animated: the blur is never resized frame by frame.
    const delta = root.getBoundingClientRect().height - before;
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (changed) onHeight?.(height); // before the slide, while the sheet's box is where it will end
    if (animate && !still && before > 0 && Math.abs(delta) > 4 && root.animate) {
      const slide = root.animate([{ transform: `translateY(${delta}px)` }, { transform: 'none' }], { duration: 200, easing: 'cubic-bezier(.2,.8,.3,1)' });
      // Labels of the map placed during the slide kept clear of where the sheet was: once more, at rest.
      slide.onfinish = () => { if (root.isConnected && root.dataset.height === next) onHeight?.(height); };
    }
  }
  const step = (d) => set(HEIGHTS[Math.min(2, Math.max(0, HEIGHTS.indexOf(height) + d))]);

  grip.addEventListener('keydown', (e) => {
    const d = { ArrowUp: 1, ArrowDown: -1 }[e.key];
    if (d) step(d); else if (e.key === 'Home') set('low'); else if (e.key === 'End') set('full'); else return;
    e.preventDefault();
  });
  let drag = null, dragged = false;
  grip.addEventListener('click', (e) => { if (dragged && e.detail) { dragged = false; return; } set(HEIGHTS[(HEIGHTS.indexOf(height) + 1) % 3]); });
  bar.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    drag = { y: e.clientY, h: root.getBoundingClientRect().height, moved: false, id: e.pointerId };
    dragged = false;
    // Followed on the window: a quick pull leaves the bar at once.
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  });
  function move(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const dy = drag.y - e.clientY;
    if (!drag.moved && Math.abs(dy) < 6) return;
    if (!drag.moved) { drag.moved = true; root.dataset.height = 'drag'; }
    root.style.height = `${Math.max(60, Math.min(window.innerHeight * 0.86, drag.h + dy))}px`;
  }
  function end(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);
    if (!d.moved) return;
    dragged = e.type === 'pointerup'; // the click that follows a drag is not a tap
    const h = root.getBoundingClientRect().height, dy = d.y - e.clientY;
    const start = HEIGHTS.indexOf(height), share = h / window.innerHeight;
    let i = share > 0.64 ? 2 : share > 0.33 ? 1 : 0;
    if (i === start && Math.abs(dy) > 50) i = Math.min(2, Math.max(0, start + Math.sign(dy))); // a clear pull always moves a step
    height = null;
    set(HEIGHTS[i]);
  }
  set('low', { animate: false });
  return { root, head, body, over, set, get height() { return height; } };
}

// ---------- credit strip ----------

/**
 * The terrain view's own caption, turned into a slim strip: what the picture is made of in one
 * line, and everything the caption said, whole, when it is opened, followed by the page's
 * credits. The position counts are taken from the caption, so their wording is core's.
 * caption is the .tv__caption element of a terrain view, or null inside a 3D host.
 */
export function creditStrip(caption, terrain, { hostNote = null } = {}) {
  const box = caption ?? el('details', { class: 'tv__caption' }, el('summary'));
  box.classList.add('strip', 'strip--shell');
  const said = (cls) => box.querySelector(`.${cls}`)?.textContent ?? '';
  const parts = [];
  if (caption) {
    parts.push(terrain
      ? ['terrain', `Terrain ${terrain.sourceKind === 'glo30' ? 'Copernicus GLO-30' : 'NASA High Mountain Asia'}, ${Math.round(terrain.spacingM)} m grid`]
      : ['terrain', 'No terrain model for this peak']);
    if (terrain) parts.push(['snow', 'Snow drawn from slope, not observed']);
    const line = said('tv__caption-line');
    if (line) parts.push(['route', /^Route line mapped/.test(line) ? line.replace(/^Route line mapped in OpenStreetMap \u00b7 /, 'Route mapped, ') : line]);
    const pos = said('tv__caption-positions').replace(/^Waypoint positions: /, '').replace(' (dashed ring)', '');
    if (pos) parts.push(['positions', `Positions ${pos.replaceAll(' \u00b7 ', ', ')}`]);
    // On a phone the line is one short button; what is not sure about the positions stays on it.
    const unsure = pos.split(' \u00b7 ').filter((t) => /unverified|derived|not placed/.test(t)).join(', ');
    if (unsure) parts.push(['unsure', unsure]);
  }
  const warnings = [...box.querySelectorAll('.tv__caption-fallback, .tv__caption-low')].map((n) => n.textContent);
  const summary = box.querySelector('summary');
  const full = [...summary.childNodes];
  fill(summary, el('span', { class: 'strip__line glass-plate' },
    parts.map(([k, t]) => el('span', { class: 'strip__part', 'data-part': k }, t)),
    warnings.map((t) => el('span', { class: 'strip__part strip__part--warn' }, t)),
    el('span', { class: 'strip__open' }, el('span', { class: 'strip__openword' }, 'Sources'), icon('up', 14))));
  const credits = document.querySelector('#credits ul')?.cloneNode(true) ?? null;
  credits?.querySelector('.credits__all')?.remove(); // it stands at the top of the panel instead
  const inner = el('div', { class: 'strip__panel glass-plate', tabindex: '0', role: 'region', 'aria-label': 'Sources and credits' });
  const rest = [...box.childNodes].filter((n) => n !== summary);
  inner.append(el('p', { class: 'strip__all' }, el('a', { href: '#/references' }, 'All references, credits and licences')), ...full, ...rest);
  if (hostNote) inner.append(el('p', {}, hostNote));
  if (credits) inner.append(el('p', { class: 'tv__wplist-head' }, 'Sources and credits'), credits);
  box.append(inner);
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape' && box.open) { box.open = false; summary.focus(); } });
  return box;
}
