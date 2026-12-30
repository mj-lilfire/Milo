// Where the page's glass is, for a 3D host that draws the scene behind it (unreal/EMBED.md,
// section 9). The host blurs its picture under the shells and gives the pointer to the page only
// over the rectangles sent here, so every clickable area has to be in one of them.
// Only the overlay layout uses this.

import { LIMITS } from './bridge.js';

const SHELLS = '.glass';
// Plates and menus: clickable, no blur. A plate inside a shell or another plate is already covered,
// unless it hangs outside it (a menu above the tab bar, the strip above the sheet).
const PLATES = '.glass-plate, .glass-chip, .topbar__select.is-open, .topbar__more.is-open, .strip > summary, .strip[open] > .strip__panel, .credits, dialog[open], [role="dialog"]';
const CONTROLS = 'button, a[href], input, select, textarea, summary, label, [tabindex]:not([tabindex="-1"])';
const NOTES = Object.freeze({ edge: 24, height: 140, widths: [900, 620, 360] }); // what the host's notes ask for
const INTERVAL_MS = 120; // under ten a second
const POLL_MS = 300;     // catches a move that changes no attribute, such as the end of a slide

const right = (r) => r.x + r.width, bottom = (r) => r.y + r.height;
const holds = (a, b, slack = 1) => b.x >= a.x - slack && b.y >= a.y - slack && right(b) <= right(a) + slack && bottom(b) <= bottom(a) + slack;
const meets = (a, b) => a.x < right(b) && b.x < right(a) && a.y < bottom(b) && b.y < bottom(a);
const union = (a, b) => {
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, width: Math.max(right(a), right(b)) - x, height: Math.max(bottom(a), bottom(b)) - y, radius: 0, blur: false };
};

/** A computed border-radius (first corner) in pixels, never more than half the shorter side. */
export function radiusPx(value, width, height) {
  const n = parseFloat(value) || 0;
  return Math.min(Math.max(0, String(value).trim().split(' ')[0].endsWith('%') ? (n / 100) * width : n), Math.min(width, height) / 2);
}

/** At most `max` rectangles: the two unblurred ones that lose least by it become one, until they fit. */
export function limitRects(rects, max = LIMITS.glassRects) {
  const out = [...rects];
  while (out.length > max) {
    let best = null;
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
      if (out[i].blur || out[j].blur) continue;
      const u = union(out[i], out[j]);
      const waste = u.width * u.height - out[i].width * out[i].height - out[j].width * out[j].height;
      if (!best || waste < best.waste) best = { i, j, u, waste };
    }
    if (!best) { out.length = max; break; }
    out.splice(best.j, 1);
    out[best.i] = best.u;
  }
  return out;
}

/**
 * Bottom left corner for the host's notes: as low as it can go in `area` with `height` px above it
 * clear of every rectangle. The widest clear strip wins; with none, the corner of the area.
 */
export function notesCorner(rects, area, { edge = NOTES.edge, height = NOTES.height, widths = NOTES.widths } = {}) {
  const x = area.x + Math.min(edge, area.width / 2), lowest = bottom(area) - Math.min(edge, area.height / 2);
  for (const width of [...new Set(widths.map((w) => Math.min(w, area.width - 2 * edge)))]) {
    if (width <= 0) continue;
    for (let y = lowest; y - height >= area.y;) {
      const box = { x, y: y - height, width, height };
      const hit = rects.filter((r) => meets(r, box));
      if (!hit.length) return { x, y };
      y = Math.min(...hit.map((r) => r.y)) - 8;
    }
  }
  return { x, y: lowest };
}

/** The four strips of `outer` round `hole`; all of it when there is no hole. */
export function around(outer, hole) {
  const rect = (x, y, r, b) => ({ x, y, width: r - x, height: b - y, radius: 0, blur: false });
  if (!hole || !meets(outer, hole)) return [rect(outer.x, outer.y, right(outer), bottom(outer))];
  const l = Math.max(outer.x, hole.x), t = Math.max(outer.y, hole.y), r = Math.min(right(outer), right(hole)), b = Math.min(bottom(outer), bottom(hole));
  return [rect(outer.x, outer.y, right(outer), t), rect(outer.x, b, right(outer), bottom(outer)), rect(outer.x, t, l, b), rect(r, t, right(outer), b)]
    .filter((q) => q.width > 0.5 && q.height > 0.5);
}

/** The whole message for the page as it stands. hole: the element the host's picture shows through, or null. */
export function measureGlass(doc, hole = null) {
  const win = doc.defaultView;
  const page = { x: 0, y: 0, width: win.innerWidth, height: win.innerHeight };
  const boxOf = (n) => { const r = n.getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; };
  const shown = (n) => {
    const b = boxOf(n);
    if (b.width < 1 || b.height < 1 || !meets(b, page) || win.getComputedStyle(n).visibility === 'hidden') return null;
    return n.closest('details:not([open])') && !n.closest('summary') ? null : b;
  };
  // The globe, or the wait for a peak chosen on it: the page is opaque all over. Nothing to blur, and every click is the page's.
  if (doc.documentElement.dataset.cover) {
    const all = [{ ...page, radius: 0, blur: false }];
    return { windowWidth: page.width, windowHeight: page.height, rects: all, notes: notesCorner([], page) };
  }
  const rects = [];
  const add = (n, box, blur) => rects.push({ ...box, radius: radiusPx(win.getComputedStyle(n).borderTopLeftRadius, box.width, box.height), blur });
  for (const n of doc.querySelectorAll(SHELLS)) { const b = shown(n); if (b) add(n, b, true); }
  // A view that is an ordinary page is clickable all over, except where it leaves the hole.
  const holeBox = hole ? shown(hole) : null;
  if (doc.documentElement.dataset.immersive !== 'true') {
    const view = doc.getElementById('view'), b = view && shown(view);
    if (b) rects.push(...around(b, holeBox));
  }
  // What shows of an element inside the boxes that scroll or cut it, or null.
  const visible = (n) => {
    let clip = win.getComputedStyle(n).pointerEvents === 'none' ? null : shown(n);
    for (let p = n.parentElement; clip && p && p !== doc.body; p = p.parentElement) {
      if (!/auto|scroll|hidden|clip/.test(win.getComputedStyle(p).overflow)) continue;
      const q = boxOf(p), x = Math.max(clip.x, q.x), y = Math.max(clip.y, q.y);
      clip = { x, y, width: Math.min(right(clip), right(q)) - x, height: Math.min(bottom(clip), bottom(q)) - y };
      if (clip.width < 1 || clip.height < 1) return null;
    }
    return clip && meets(clip, page) ? clip : null;
  };
  // Plates first, then whatever else can be pressed, such as a control laid straight on the host's picture.
  for (const list of [PLATES, CONTROLS]) for (const n of doc.querySelectorAll(list)) {
    const b = visible(n);
    if (b && !rects.some((r) => holds(r, b))) add(n, b, false);
  }
  const area = holeBox ?? page;
  return { windowWidth: page.width, windowHeight: page.height, rects: limitRects(rects), notes: notesCorner(rects, area) };
}

/**
 * Sends the message now and after every change of it, at most every INTERVAL_MS. The bridge keeps
 * the newest and sends it again to a host that joins. Returns a function that stops.
 */
export function observeGlassRects(send, { hole = () => null, document: doc = document } = {}) {
  const win = doc.defaultView;
  let last = '', lastAt = -Infinity, timer = null;
  const measure = () => {
    timer = null;
    const message = measureGlass(doc, hole());
    const key = JSON.stringify(message);
    if (key === last) return;
    last = key;
    lastAt = win.performance.now();
    send(message);
  };
  const soon = () => { timer ??= win.setTimeout(measure, Math.max(16, lastAt + INTERVAL_MS - win.performance.now())); };
  const watch = new win.MutationObserver(soon);
  watch.observe(doc.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'open', 'data-layout', 'data-height', 'data-table', 'data-view', 'data-cover'] });
  win.addEventListener('resize', soon);
  doc.addEventListener('scroll', soon, true);
  const poll = win.setInterval(soon, POLL_MS);
  measure();
  return () => {
    watch.disconnect();
    win.clearTimeout(timer);
    win.clearInterval(poll);
    win.removeEventListener('resize', soon);
    doc.removeEventListener('scroll', soon, true);
  };
}
