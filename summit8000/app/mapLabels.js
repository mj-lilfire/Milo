// The labels on the globe and on the flat map: HTML plates laid out by globe-math.js, with the
// thin lines that join them to their dots. The dots themselves are the map's.

import { layoutLabels } from './globe-math.js';
import { el, svg } from './ui.js';

const ROW_H = 44;
const heightWords = (r) => `${Math.round(r.heightM).toLocaleString('en-GB')} m`;

/** lines: an <svg>, labels: a <div>, both over the map. */
export function createMapLabels({ lines, labels, rows, onPick, onSpread, onHover }) {
  const pen = document.createElement('canvas').getContext('2d');
  const pool = new Map(), widths = new Map(), byId = new Map(rows.map((r) => [r.id, r]));
  let withHeights = true, last = { groups: [], labels: [], rest: [] };
  const keyOf = (l) => (l.kind === 'group' ? `g:${l.id}` : l.id);
  const clearPool = () => { widths.clear(); for (const n of pool.values()) n.remove(); pool.clear(); };

  function width(r) {
    if (!widths.has(r.id)) {
      const css = getComputedStyle(document.documentElement);
      pen.font = `600 13px ${css.getPropertyValue('--font-text')}`;
      let w = pen.measureText(r.name).width + 24;
      if (withHeights) { pen.font = `500 12px ${css.getPropertyValue('--font-mono')}`; w += pen.measureText(heightWords(r)).width + 9; }
      widths.set(r.id, Math.ceil(w));
    }
    return widths.get(r.id);
  }

  function make(l, r) {
    const n = el('button', { type: 'button', class: 'globe-label', tabindex: '-1' }, el('span', { class: 'globe-label__plate' },
      el('span', { class: 'globe-label__name' }, r.name), withHeights && el('span', { class: 'globe-label__m' }, heightWords(r)), l.kind === 'group' && el('span', { class: 'globe-label__plus' })));
    n.addEventListener('click', () => { const now = last.labels.find((q) => pool.get(keyOf(q)) === n); if (!now) return; if (now.ids.length > 1) onSpread(now.ids); else onPick(now.id); });
    n.addEventListener('pointerenter', () => onHover(l.id));
    n.addEventListener('pointerleave', () => onHover(null));
    labels.append(n);
    return n;
  }

  /** points: [{ id, x, y, rank, w }] in the picture, or null for none. Returns layoutLabels' result. */
  function draw(points, { width: w, height: h, blocked, selectedId, mergePx, open }) {
    const used = new Set();
    lines.replaceChildren();
    last = points ? layoutLabels(points, { width: w, height: h, blocked, rowH: ROW_H, mergePx, selectedId, max: w < 500 ? 14 : 32, open }) : { groups: [], labels: [], rest: [] };
    for (const l of last.labels) {
      const key = keyOf(l), r = byId.get(l.id);
      used.add(key);
      if (!pool.has(key)) pool.set(key, make(l, r));
      const n = pool.get(key);
      if (l.kind === 'group') { n.querySelector('.globe-label__plus').textContent = `+${l.ids.length - 1}`; n.title = `${r.name} and ${l.ids.length - 1} more close by. Press to move closer.`; }
      n.dataset.kind = l.kind;
      n.dataset.ids = l.ids.join(' ');
      n.classList.toggle('is-selected', l.ids.length === 1 && l.id === selectedId);
      n.style.transform = `translate(${Math.round(l.box[0])}px, ${Math.round(l.box[1])}px)`;
      n.style.width = `${l.box[2] - l.box[0]}px`;
      n.style.height = `${l.box[3] - l.box[1]}px`;
      let points2 = null;
      if (l.stem) points2 = [[l.stem[0], l.stem[1]], [l.stem[2], l.stem[3]]];
      if (l.from) {
        const y = (l.box[1] + l.box[3]) / 2, x = l.left ? l.box[2] : l.box[0];
        points2 = [l.from, [x + (l.left ? 12 : -12), y], [x, y]];
      }
      if (points2) for (const cls of ['globe__line globe__line--under', 'globe__line']) lines.append(svg('polyline', { class: cls, points: points2.map((p) => p.map((v) => v.toFixed(1)).join()).join(' ') }));
    }
    for (const [key, n] of pool) if (!used.has(key)) { n.remove(); pool.delete(key); }
    return last;
  }

  return {
    width, draw,
    setHeights(on) { if (on !== withHeights) { withHeights = on; clearPool(); } },
    remeasure() { widths.clear(); },
  };
}
