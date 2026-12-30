// Measuring helpers shared by the scripts that check the glass panels (14-glass.js, 15-peaks.js).
import { settle } from './lib.js';

// ---------- what is on screen ----------

/** Every visible text box: { x, y, w, h, color [r,g,b,a], text, halo }. Clipped to what scrolls. */
export const textBoxes = (page) => page.evaluate(() => {
  const out = [];
  const vw = innerWidth, vh = innerHeight;
  const parse = (c) => { const m = (c.match(/[\d.]+/g) ?? [0, 0, 0, 0]).map(Number); return [m[0], m[1], m[2], m[3] ?? 1]; };
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const el = n.parentElement;
    if (el.closest('details:not([open])') && !el.closest('summary')) continue;
    if (!n.nodeValue.trim() || el.closest('script, style, noscript, option, title, .sr, .skip-link')) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    if (cs.clipPath.startsWith('inset(50')) continue; // for screen readers only
    let clip = { l: 0, t: 0, r: vw, b: vh }, opacity = 1;
    for (let p = el; p; p = p.parentElement) {
      const ps = getComputedStyle(p);
      opacity *= Number(ps.opacity);
      if ((p !== el || ps.textOverflow === 'ellipsis' || (ps.webkitLineClamp ?? 'none') !== 'none') && /auto|scroll|hidden/.test(ps.overflowX + ps.overflowY)) {
        const r = p.getBoundingClientRect();
        clip = { l: Math.max(clip.l, r.left), t: Math.max(clip.t, r.top), r: Math.min(clip.r, r.right), b: Math.min(clip.b, r.bottom) };
      }
    }
    const range = document.createRange();
    range.selectNodeContents(n);
    const svgText = el.closest('svg') !== null;
    for (const r of range.getClientRects()) {
      const x = Math.max(r.left, clip.l), y = Math.max(r.top, clip.t), w = Math.min(r.right, clip.r) - x, h = Math.min(r.bottom, clip.b) - y;
      if (w < 3 || h < 5) continue;
      // Under something else (a panel over a map label): not read, so not measured.
      // Partly under a panel counts as under it. Partly under a marker of the map does not: that is a fault to find.
      // The bare shell between two wells hides a map label as much as a well does.
      const well = (t) => t.closest('.glass-well, .glass-well-thin, .glass-well-thick'); // tabs that stay while text scrolls under them
      const mine = (t) => Boolean(t) && !(well(t) && !well(t).contains(el)) && !(t.closest('.glass') && !t.closest('.glass').contains(el)) && (t === el || el.contains(t) || t.contains(el) || t.parentElement?.contains(el));
      const probe = [[0.5, 0.5], [0.04, 0.03], [0.96, 0.03], [0.04, 0.97], [0.96, 0.97]].map(([fx, fy]) => document.elementFromPoint(x + w * fx, y + h * fy));
      if (!mine(probe[0]) || probe.some((t) => !mine(t) && !t?.closest('.tv__labels'))) continue;
      const c = parse(svgText ? cs.fill : cs.color);
      c[3] *= opacity;
      out.push({ x, y, w, h, color: c, text: n.nodeValue.trim().slice(0, 40), halo: svgText && parseFloat(cs.strokeWidth) > 2 && cs.stroke !== 'none', where: String(el.className?.baseVal ?? el.className).split(' ')[0] || el.tagName.toLowerCase() });
    }
  }
  return out;
});

export const HIDE_TEXT = `*, *::before, *::after, *::placeholder { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; caret-color: transparent !important; transition: none !important }
svg text { fill: transparent !important } .icon, .tv__needle::before { visibility: hidden !important }`;
export const SCENES = {
  terrain: '',
  'white scene': '.tv, .tv--fallback { background: #fff !important } .tv__canvas { visibility: hidden !important } .tv-mk__stem { visibility: hidden !important }',
  'black scene': '.tv { background: #05070a !important } .tv__canvas { visibility: hidden !important }',
};
export const NO_BLUR = '.glass { -webkit-backdrop-filter: none !important; backdrop-filter: none !important }';

/** Worst contrast over every text box for one scene. Chart text is measured on its own dark halo. */
export async function worstContrast(page, boxes, css) {
  const style = await page.addStyleTag({ content: `${HIDE_TEXT}\n${css}` });
  await settle(page, 250);
  const plain = await page.screenshot();
  const mask = await page.addStyleTag({ content: 'svg text { stroke: #f0f !important }' });
  await settle(page, 80);
  const halo = boxes.some((b) => b.halo) ? await page.screenshot() : null;
  await mask.evaluate((n) => n.remove());
  await style.evaluate((n) => n.remove());
  return page.evaluate(async ({ a, m, boxes }) => {
    const read = async (b64) => {
      const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
      const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0);
      return g.getImageData(0, 0, c.width, c.height);
    };
    const img = await read(a), hal = m ? await read(m) : null;
    const f = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    const lum = (r, g, b) => 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    const all = boxes.map((b) => {
      let worst = 99;
      const x1 = Math.min(img.width - 1, Math.ceil(b.x + b.w)), y1 = Math.min(img.height - 1, Math.ceil(b.y + b.h));
      for (let y = Math.max(0, Math.floor(b.y)); y < y1; y++) for (let x = Math.max(0, Math.floor(b.x)); x < x1; x++) {
        const k = (y * img.width + x) * 4;
        if (b.halo && !(hal.data[k] > 200 && hal.data[k + 1] < 60 && hal.data[k + 2] > 200)) continue;
        const [R, G, B] = [img.data[k], img.data[k + 1], img.data[k + 2]], al = b.color[3];
        const l1 = lum(b.color[0] * al + R * (1 - al), b.color[1] * al + G * (1 - al), b.color[2] * al + B * (1 - al)), l2 = lum(R, G, B);
        worst = Math.min(worst, (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05));
      }
      return { ratio: worst, text: b.text, where: b.where };
    }).filter((r) => r.ratio < 99).sort((p, q) => p.ratio - q.ratio);
    return { n: all.length, min: all[0]?.ratio ?? 0, low: all.slice(0, 4) };
  }, { a: plain.toString('base64'), m: halo?.toString('base64') ?? null, boxes });
}

/** Share of the window covered: by glass shells alone, and by everything of ours but the map's own labels. */
export const coverage = (page) => page.evaluate(() => {
  const step = 4, W = Math.ceil(innerWidth / step), H = Math.ceil(innerHeight / step);
  const share = (els) => {
    const g = new Uint8Array(W * H);
    for (const e of els) {
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      for (let y = Math.max(0, Math.floor(r.top / step)); y < Math.min(H, r.bottom / step); y++) for (let x = Math.max(0, Math.floor(r.left / step)); x < Math.min(W, r.right / step); x++) g[y * W + x] = 1;
    }
    return g.reduce((a, b) => a + b, 0) / g.length;
  };
  const q = (s) => [...document.querySelectorAll(s)].filter((e) => !(e.closest('details:not([open])') && !e.closest('summary')));
  return { panels: share(q('.glass')), floating: share(q('.glass').filter((e) => !e.closest('.topbar'))), all: share(q('.glass, .glass-chip, .glass-plate, .tv__hud, .tv__wind')) };
});

export const material = (page) => page.evaluate(() => {
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2; };
  const glass = [...document.querySelectorAll('.glass')].filter(seen);
  const bare = [];
  for (const g of glass) {
    const w = document.createTreeWalker(g, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const e = n.parentElement;
      if (n.nodeValue.trim() && seen(e) && !e.closest('.glass-well, .glass-well-thin, .glass-well-thick, .glass-plate, .glass-chip, .topbar__more')) bare.push(n.nodeValue.trim().slice(0, 30));
    }
  }
  return {
    blurred: [...document.querySelectorAll('body *')].filter((e) => seen(e) && (getComputedStyle(e).backdropFilter ?? 'none') !== 'none').length,
    nested: glass.filter((g) => g.parentElement.closest('.glass')).length, bare,
  };
});

export const smallControls = (page) => page.evaluate(() => [...document.querySelectorAll('button, select, a[href], summary, input:not([type=file]), textarea')].filter((e) => {
  const r = e.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && !e.classList.contains('skip-link') && !(e.closest('details:not([open])') && e.tagName !== 'SUMMARY') && (r.height < 43.5 || r.width < 43.5);
}).map((e) => { const r = e.getBoundingClientRect(); return `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} ${Math.round(r.width)}x${Math.round(r.height)}`; }));

export const sideways = (page) => page.evaluate(() => {
  const wide = [...document.querySelectorAll('#view *, .topbar *')].filter((e) => {
    const r = e.getBoundingClientRect();
    if (!r.width || r.right <= innerWidth + 1) return false;
    for (let p = e.parentElement; p && p.id !== 'view'; p = p.parentElement) if (/auto|scroll|hidden/.test(getComputedStyle(p).overflowX) && !p.classList.contains('immersive')) return false;
    return true;
  }).map((e) => String(e.className?.baseVal ?? e.className).split(' ')[0]);
  return { over: document.documentElement.scrollWidth - innerWidth, wide: [...new Set(wide)].slice(0, 5) };
});
