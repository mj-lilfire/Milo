// The flat map: what the opening view shows where the globe cannot be drawn (no WebGL, or its
// context was lost) or is not wanted (?globe=flat). The same pictures, dots, labels and actions as
// app/globe.js, drawn once into a 2D canvas and then only moved, so it costs almost nothing.
// createFlatMap returns the same functions as createGlobe.

import { clamp, smooth } from './globe-math.js';
import { loadPictures, readRed, readHeights, blurred } from './globePictures.js';
import { createMapLabels } from './mapLabels.js';
import { el, svg } from './ui.js';

const DEG = Math.PI / 180, KM = 111.2;
const NEAR = 0.12, FAR = 40; // kilometres to a pixel
const GLIDE_MS = 700, FLIGHT_MS = 1600;
const WORLD_W = 1536;

export const FLAT_HELP = 'Drag to move the map, scroll or pinch to zoom. Keys: arrows move, plus and minus zoom, Home returns to High Asia. The list has every mountain.';

// The globe's ground colours (app/globe.js groundColour), as screen values for level ground in the sun.
function ground(h, steep) {
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), step = (a, b, v) => smooth(clamp((v - a) / (b - a), 0, 1));
  let low = mix([104, 100, 74], [181, 153, 116], step(0.25, 0.9, h) * (1 - step(0.03, 0.16, steep)));
  low = mix(low, [82, 91, 60], step(0.05, 0.22, steep) * (1 - step(2.2, 3.4, h)));
  return mix(low, mix([146, 117, 90], [186, 154, 123], step(3.6, 5, h)), step(1.9, 3.7, h));
}

async function draw(meta, land, shade, relief) {
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  // The whole Earth.
  const w = WORLD_W, h = w / 2, d = readRed(land, w, h), s = readRed(shade, w, h);
  const [world, wg] = canvas(w, h), wi = wg.createImageData(w, h);
  for (let i = 0; i < d.length; i++) {
    const on = d[i] >= 128, l = clamp(1 - (s[i] / 206 - 1) * 1.5, 0.35, 1.5);
    const c = on ? [146 * l, 128 * l, 98 * l] : [24, 52, 84];
    wi.data.set([c[0], c[1], c[2], 255], i * 4);
  }
  wg.putImageData(wi, 0, 0);
  await new Promise((r) => { setTimeout(r); }); // let the page answer between the two halves
  // High Asia, half as fine as the file, its edge fading into the plain picture.
  const m = meta.relief, z = readHeights(relief, m.stepM), rw = m.width >> 1, rh = m.height >> 1, q = new Float32Array(rw * rh);
  for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) { const k = (y * 2) * m.width + x * 2; q[y * rw + x] = (z[k] + z[k + 1] + z[k + m.width] + z[k + m.width + 1]) / 4; }
  const around = blurred(q, rw, rh, 5), [high, hg] = canvas(rw, rh), hi = hg.createImageData(rw, rh), kmY = KM / (m.nodesPerDegree / 2);
  for (let y = 0; y < rh; y++) {
    const kmX = kmY * Math.cos((m.north - (y + 0.5) / (m.nodesPerDegree / 2)) * DEG);
    for (let x = 0; x < rw; x++) {
      const k = y * rw + x, e = q[k];
      const gx = (q[y * rw + Math.min(rw - 1, x + 1)] - q[y * rw + Math.max(0, x - 1)]) / (2 * kmX), gy = (q[Math.max(0, y - 1) * rw + x] - q[Math.min(rh - 1, y + 1) * rw + x]) / (2 * kmY);
      const rel = e - around[k], steep = Math.hypot(gx, gy);
      // The same low morning sun, from the east-south-east.
      const n = Math.hypot(gx * 3.2, gy * 3.2, 1), lit = clamp((-gx * 3.2 * 0.83 + gy * 3.2 * 0.33 + 0.45) / n / 0.45, 0.12, 1.75);
      const snow = smooth(clamp((e + rel * 0.6 - 5) / 0.75, 0, 1)), base = ground(e, steep), f = (0.38 + 0.62 * lit) * clamp(1 + rel * 0.3, 0.6, 1.2);
      const u = x / rw * (m.east - m.west), v = y / rh * (m.north - m.south), edge = Math.min(u, m.east - m.west - u, v, m.north - m.south - v) / 2.5;
      hi.data.set([0, 1, 2].map((i) => (base[i] + ([240, 243, 247][i] - base[i]) * snow) * f).concat(255 * smooth(clamp(edge, 0, 1)) * (e > 0.02 ? 1 : 0)), k * 4);
    }
  }
  hg.putImageData(hi, 0, 0);
  return { world, high };
}

export function createFlatMap(container, { rows = [], onPick = () => {}, reducedMotion = () => false } = {}) {
  const root = el('div', { class: 'globe globe--flat' });
  const canvas = el('canvas', { class: 'globe__canvas', tabindex: '0', role: 'img', 'aria-label': `Map in relief with a dot for each mountain. ${FLAT_HELP}` });
  const lines = svg('svg', { class: 'globe__lines', 'aria-hidden': 'true' }), labels = el('div', { class: 'globe__labels', 'aria-hidden': 'true' });
  root.append(canvas, lines, labels);
  container.append(root);
  const g = canvas.getContext('2d', { alpha: false }), ratio = Math.min(window.devicePixelRatio || 1, 2);

  let width = 1, height = 1, blocked = [], selected = null, hovered = null, kindOf = () => 1;
  let pose = { lat: 31.5, lon: 81.5, km: 2 }, move = null, raf = 0, dirty = false, dead = false, touched = false, flying = false, picture = null, region = null, haze = 0, frames = 0, frameMs = 0;
  let last = { groups: [], labels: [], rest: [] };
  const plates = createMapLabels({ lines, labels, rows, onPick, onSpread: spread, onHover: hover });

  // ---------- where things are ----------
  function clearBox() {
    let l = 0, r = width, t = 0, b = height;
    for (const [x0, y0, x1, y1] of blocked) {
      const w = x1 - x0, h = y1 - y0;
      if (w < width * 0.6 && h > w * 0.8 && h > height * 0.3) { if (x0 < width / 2) l = Math.max(l, x1); else r = Math.min(r, x0); }
      else if (w > width * 0.5 && y1 < height * 0.4) t = Math.max(t, y1); else if (y0 > height * 0.3 && w > width * 0.6) b = Math.min(b, y0);
    }
    return r - l > 120 && b - t > 120 ? { l, r, t, b } : { l: 0, r: width, t: 0, b: height };
  }
  const scaleX = () => KM * Math.cos(pose.lat * DEG) / pose.km, scaleY = () => KM / pose.km;
  const spot = (lat, lon) => { const k = clearBox(); return [(k.l + k.r) / 2 + (lon - pose.lon) * scaleX(), (k.t + k.b) / 2 - (lat - pose.lat) * scaleY()]; };
  function home() {
    const ps = rows.filter((r) => r.built), k = clearBox();
    if (!ps.length) return { lat: 31.5, lon: 81.5, km: 2.4 };
    const lat = ps.map((p) => p.lat), lon = ps.map((p) => p.lon), a = [Math.min(...lat), Math.max(...lat)], o = [Math.min(...lon), Math.max(...lon)], mid = (a[0] + a[1]) / 2;
    const side = width < 760 ? 70 : 170, room = Math.max(80, k.r - k.l - 2 * side), tall = Math.max(80, k.b - k.t - 170);
    return { lat: mid, lon: (o[0] + o[1]) / 2, km: Math.max((o[1] - o[0]) * KM * Math.cos(mid * DEG) / room, (a[1] - a[0]) * KM / tall) };
  }

  // ---------- drawing ----------
  const requestRender = () => { dirty = true; if (!raf && !dead && document.visibilityState !== 'hidden') raf = requestAnimationFrame(frame); };
  const onVisible = () => { if (document.visibilityState === 'hidden') { cancelAnimationFrame(raf); raf = 0; } else if (dirty || move) requestRender(); };
  document.addEventListener('visibilitychange', onVisible);
  function frame(now) {
    raf = 0;
    if (dead) return;
    if (move) {
      const m = move;
      m.t0 ??= now;
      const t = clamp((now - m.t0) / m.ms, 0, 1), e = m.fly ? smooth(t) : 1 - (1 - t) ** 3, mix = (a, b) => a + (b - a) * e;
      pose = { lat: mix(m.from.lat, m.to.lat), lon: mix(m.from.lon, m.to.lon), km: Math.exp(mix(Math.log(m.from.km), Math.log(m.to.km))) };
      if (m.fly) haze = 0.9 * smooth(clamp((t - 0.6) / 0.4, 0, 1));
      dirty = true;
      if (t >= 1) { move = null; m.after?.(true); }
    }
    if (dirty) { dirty = false; const t0 = performance.now(); paint(); frames += 1; frameMs += performance.now() - t0; }
    if (move && !raf) requestRender();
  }
  function paint() {
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.fillStyle = '#0B1522';
    g.fillRect(0, 0, width, height);
    if (picture) {
      const box = (img, west, east, south, north) => { const [x0, y0] = spot(north, west), [x1, y1] = spot(south, east); g.drawImage(img, x0, y0, x1 - x0, y1 - y0); };
      for (const turn of [-360, 0, 360]) box(picture.world, turn - 180, turn + 180, -90, 90);
      box(picture.high, region.west, region.east, region.south, region.north);
    }
    if (haze) { g.fillStyle = `rgba(153, 179, 209, ${haze})`; g.fillRect(0, 0, width, height); }
    if (!flying && picture) {
      const big = (r) => r.id === selected || r.id === hovered;
      for (const r of [...rows].sort((a, b) => big(a) - big(b) || b.rank - a.rank)) {
        const [x, y] = spot(r.lat, r.lon);
        if (x < -20 || y < -20 || x > width + 20 || y > height + 20) continue;
        const disc = (rad, fill) => { g.beginPath(); g.arc(x, y, rad, 0, 7); g.fillStyle = fill; g.fill(); };
        if (big(r)) { g.beginPath(); g.arc(x, y, 14, 0, 7); g.lineWidth = 6; g.strokeStyle = 'rgba(5,8,13,0.8)'; g.stroke(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); }
        disc(big(r) ? 9.8 : 8, '#05080D');
        disc(big(r) ? 7.2 : 5.2, '#fff');
        if (kindOf(r) === 0) disc(2.6, '#05080D');
      }
    }
    if (picture) last = plates.draw(flying ? null : onScreen(), { width, height, blocked, selectedId: selected, mergePx: pose.km < 0.8 ? 64 : 30, open: (ids) => ids.length <= 6 && (ids.includes(selected) || pose.km < 0.8) });
  }
  function onScreen() {
    const out = [];
    for (const r of rows) {
      const [x, y] = spot(r.lat, r.lon);
      if (r.id !== selected && blocked.some((b) => x > b[0] && x < b[2] && y > b[1] && y < b[3])) continue;
      if (x > -20 && y > -20 && x < width + 20 && y < height + 20) out.push({ id: r.id, x, y, rank: r.rank, w: plates.width(r) });
    }
    return out;
  }

  // ---------- moving ----------
  function glide(to, { ms = GLIDE_MS, fly = false, after = null } = {}) {
    if (reducedMotion() && !fly) { move = null; pose = to; requestRender(); after?.(true); return; }
    move = { from: { ...pose }, to, ms, fly, after, t0: null };
    requestRender();
  }
  const nudge = (next) => { move = null; touched = true; pose = { lat: clamp(next.lat, -80, 80), lon: ((next.lon + 540) % 360) - 180, km: clamp(next.km, NEAR, FAR) }; requestRender(); };
  const zoom = (f) => nudge({ ...pose, km: pose.km * f });
  const drag = (dx, dy) => nudge({ ...pose, lon: pose.lon - dx / scaleX(), lat: pose.lat + dy / scaleY() });
  function reset() { touched = false; glide(home()); }
  function spread(ids) {
    const rs = rows.filter((r) => ids.includes(r.id));
    touched = true;
    glide({ lat: rs.reduce((s, r) => s + r.lat, 0) / rs.length, lon: rs.reduce((s, r) => s + r.lon, 0) / rs.length, km: clamp(pose.km * 0.4, 0.3, 0.7) });
  }
  function hover(id) { if (id !== hovered) { hovered = id; requestRender(); } }

  // ---------- input ----------
  const fingers = new Map();
  let hold = null;
  function nearest(e, reach) {
    const o = canvas.getBoundingClientRect(), x = e.clientX - o.left, y = e.clientY - o.top;
    return onScreen().map((p) => ({ id: p.id, rank: p.rank, d: Math.hypot(p.x - x, p.y - y) })).filter((p) => p.d <= reach).sort((a, b) => (Math.abs(a.d - b.d) > 2 ? a.d - b.d : a.rank - b.rank))[0]?.id ?? null;
  }
  canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture?.(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); hold = { x: e.clientX, y: e.clientY, moved: false, gap: null }; });
  canvas.addEventListener('pointermove', (e) => {
    const p = fingers.get(e.pointerId);
    if (!p || !hold) { if (e.pointerType === 'mouse') { const id = nearest(e, 14); canvas.style.cursor = id ? 'pointer' : ''; hover(id); } return; }
    const dx = e.clientX - p[0], dy = e.clientY - p[1];
    p[0] = e.clientX; p[1] = e.clientY;
    if (Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 5) hold.moved = true;
    if (!hold.moved) return;
    if (fingers.size > 1) { const [a, b] = [...fingers.values()], gap = Math.hypot(a[0] - b[0], a[1] - b[1]); if (hold.gap) zoom(hold.gap / Math.max(1, gap)); hold.gap = gap; drag(dx / 2, dy / 2); } else drag(dx, dy);
  });
  const up = (e) => {
    fingers.delete(e.pointerId);
    if (hold && !hold.moved && e.type === 'pointerup') { const id = nearest(e, e.pointerType === 'mouse' ? 14 : 22); if (id) onPick(id); }
    if (!fingers.size) hold = null; else if (hold) hold.gap = null;
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', () => hover(null));
  root.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(clamp(e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0014), -0.6, 0.6))); }, { passive: false });
  canvas.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const s = 60, k = { ArrowLeft: () => drag(s, 0), ArrowRight: () => drag(-s, 0), ArrowUp: () => drag(0, s), ArrowDown: () => drag(0, -s), '+': () => zoom(0.8), '=': () => zoom(0.8), '-': () => zoom(1.25), _: () => zoom(1.25), Home: reset, 0: reset }[e.key];
    if (k) { k(); e.preventDefault(); }
  });

  function resize() {
    const w = Math.max(1, Math.round(root.clientWidth)), h = Math.max(1, Math.round(root.clientHeight));
    if (w === width && h === height) return;
    width = w; height = h;
    canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
    plates.setHeights(w >= 760);
    lines.setAttribute('viewBox', `0 0 ${w} ${h}`);
    if (!touched && !flying) { move = null; pose = home(); }
    requestRender();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(root);
  resize();
  document.fonts?.ready.then(() => { plates.remeasure(); if (!dead) requestRender(); });
  const ready = (async () => {
    const { meta, land, shade, relief } = await loadPictures();
    if (dead) return;
    const made = await draw(meta, land, shade, relief);
    if (dead) return;
    region = meta.relief;
    picture = made;
    if (document.visibilityState !== 'visible') root.classList.add('is-instant');
    root.classList.add('is-ready');
    requestRender();
  })();

  return {
    root, canvas, ready, flat: true, hover, zoom, reset, render: requestRender,
    setFurniture(elements) {
      const o = root.getBoundingClientRect();
      const next = elements.filter((e) => e?.isConnected && !e.hidden).map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.height).map((r) => [r.left - o.left, r.top - o.top, r.right - o.left, r.bottom - o.top].map(Math.round));
      if (JSON.stringify(next) === JSON.stringify(blocked)) return;
      blocked = next;
      if (!touched && !flying && !selected) { move = null; pose = home(); }
      if (!flying) requestRender();
    },
    setKinds(fn) { kindOf = fn; requestRender(); },
    select(id) {
      selected = id;
      const r = rows.find((q) => q.id === id);
      if (r) { touched = true; glide({ lat: r.lat, lon: r.lon, km: Math.min(pose.km, 0.6) }); }
      requestRender();
    },
    fly(id) {
      const r = rows.find((q) => q.id === id);
      let done;
      const over = new Promise((res) => { done = res; });
      flying = true;
      blocked = [];
      glide({ lat: r.lat, lon: r.lon, km: NEAR }, { ms: FLIGHT_MS, fly: true, after: done });
      return { over, skip() { if (move) { const m = move; move = null; m.after?.(true); } } };
    },
    get state() { return { pose: { ...pose, distKm: pose.km * 1000 }, ready: Boolean(picture), moving: Boolean(move), selected, width, height, labels: last.labels, rest: last.rest, groups: last.groups.length, flat: true, frames, frameMs }; },
    screenPoints: () => rows.map((r) => { const [x, y] = spot(r.lat, r.lon); return { id: r.id, x, y }; }),
    dispose() {
      dead = true;
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisible);
      ro.disconnect();
      canvas.width = canvas.height = 1;
      if (picture) picture.world.width = picture.high.width = 1;
      root.remove();
    },
  };
}
