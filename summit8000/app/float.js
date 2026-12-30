// The floating layout shared by the 3D view, Weather, Plan and Replay: the same nodes stand in
// glass columns over the scene on a desk, and in the bottom sheet (or the side column) on a
// smaller screen. Live and Hazards do the same by hand. Styles are in float.css.

import { el } from './ui.js';
import { layout, onLayout, createSheet, creditStrip } from './glass.js';

/**
 * floating({ root, map, label, columns, sheet, ... }) adds the columns or the sheet to root.
 *   columns: [{ name: 'left'|'right'|'main'|'dock', shells: [{ node, wells: [node] }] }]
 *   sheet: { head: [node], body: [node], start: 'low'|'half'|'full' }
 *     Every well of the columns has to be in one of the two lists. headScrolls: on a raised phone
 *     sheet the head goes with the rest instead of keeping its height.
 *   strip: the credit strip, or null.
 *   onHeight(): the sheet has another height; before onFrame.
 *   onFrame(elements): what lies over the scene, whenever that changes.
 * Returns { sheet, frame(), stop() }.
 */
export function floating({ root, label, columns, sheet: parts, strip = null, onFrame = () => {}, onHeight = () => {}, onArrange = () => {} }) {
  let stopped = false;
  const sheet = createSheet({ label, onHeight: () => { onHeight(); frame(); } });
  const boxes = columns.map((c) => ({ ...c, box: el('div', { class: `fl-${c.name}` }) }));
  // Moved only when it changes sides, so nothing in it is rebuilt.
  const placeHead = () => {
    const up = parts.headScrolls && layout() === 'phone' && sheet.height !== 'low';
    const home = up ? sheet.body : sheet.head;
    if (parts.head[0]?.parentElement !== home) home.prepend(...parts.head);
  };
  const frame = () => {
    if (stopped) return;
    if (layout() !== 'desk') placeHead();
    const bar = document.getElementById('topbar');
    if (layout() === 'desk') onFrame([...boxes.flatMap((b) => b.shells.map((s) => s.node)).filter((n) => !n.hidden), strip, bar]);
    else if (sheet.height !== 'full' || layout() === 'side') onFrame([sheet.root, strip, bar]);
  };
  const arrange = () => {
    if (stopped) return;
    const desk = layout() === 'desk';
    for (const b of boxes) {
      for (const s of b.shells) {
        s.node.classList.toggle('glass', desk);
        if (desk) { s.node.append(...s.wells); b.box.append(s.node); }
      }
      if (desk) root.append(b.box); else b.box.remove();
    }
    if (desk) {
      sheet.root.remove();
      if (strip) root.append(strip);
    } else {
      sheet.head.append(...parts.head);
      sheet.body.append(...parts.body);
      root.append(sheet.root);
      if (strip) sheet.over.append(strip);
    }
    onArrange(desk);
  };
  arrange();
  if (parts.start && parts.start !== 'low') sheet.set(parts.start, { animate: false });
  const off = onLayout(() => { arrange(); requestAnimationFrame(frame); });
  return { sheet, frame, stop() { stopped = true; off(); } };
}

/** The credit strip of a terrain view, with the caption it replaces. */
export function stripFor(view, map, terrain, hostNote) {
  return creditStrip(view?.embedded ? null : map.querySelector('.tv__caption'), terrain, { hostNote: view?.embedded ? hostNote : null });
}

/** A button of a set that is chosen or not: a name, and a second line where there is one. */
export function option(main, sub = null, attrs = {}) {
  return el('button', { type: 'button', 'aria-pressed': 'false', ...attrs, class: ['opt', attrs.class] },
    el('span', { class: 'opt__main' }, main), sub && el('span', { class: 'opt__sub' }, sub));
}
