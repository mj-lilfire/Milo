// Pictures and videos of the 3D view, with their words burned in: the mountain's name and height,
// what the picture is made of, and the credits the data asks for. The scene is drawn by the
// terrain view (openShot); everything here is what goes over it, the recorder, and the saving.
//
// A saved picture is seen without the app round it. So it carries every note the app keeps on
// screen for what it shows, and drawFrame refuses to draw where one of them is missing.

import { OSM_CREDIT } from '../core/routes.js';
import { terrainWording } from '../core/terrain.js';
import { hazardCoverage } from '../core/coverage.js';
import { routeNotes } from './flyover-path.js';
import { IMPORT_LABEL } from './gpx.js';
import { HAZARD_NOTE, HAZARD_COLOUR } from './views/hazards-logic.js';

export const SHAPES = Object.freeze([
  { id: '16x9', label: 'Wide', ratio: '16:9', aspect: 16 / 9, picture: [3840, 2160], video: [1920, 1080] },
  { id: '1x1', label: 'Square', ratio: '1:1', aspect: 1, picture: [2880, 2880], video: [1080, 1080] },
  { id: '9x16', label: 'Tall', ratio: '9:16', aspect: 9 / 16, picture: [2160, 3840], video: [1080, 1920] },
]);
export const shapeOf = (id) => SHAPES.find((s) => s.id === id) ?? SHAPES[0];

export const NOT_A_PHOTO = 'Drawn from elevation data, not a photograph';
export const SNOW_NOTE = 'Snow drawn from slope, not observed';
export const NOT_FOR_NAVIGATION = 'Not for navigation';
export const SAMPLE_NOTE = 'SAMPLE DATA';
export const LOOK_NOTE = 'Cloud and weather illustrative, not a forecast';
export const IMPORT_NOTE = `${IMPORT_LABEL} (white dashes)`;
export const MIN_TEXT_PX = 12, MAX_BAND_SHARE = 0.46; // a size whose words would be smaller, or fill more of it, is not offered

const FONT = { head: '"Space Grotesk", Inter, "Segoe UI", system-ui, sans-serif', text: 'Inter, "Segoe UI", system-ui, sans-serif', mono: '"JetBrains Mono", ui-monospace, Menlo, Consolas, monospace' };
const INK = '10, 14, 20', LIGHT = '#F4F7FA', SOFT = '#CDD6DF', AMBER = '#FFA23A';

// ---------- the words ----------

/** What a picture says of the route line: how far it goes, and in few words how it was drawn. */
export const lineNotes = (placement, opts) => [...routeNotes(placement, opts), ...(placement?.mapped?.made ? [placement.mapped.made.short] : [])];

/**
 * The notes a picture must carry for what is drawn in it.
 *   drawn: { light, route, dashed, imported, hazards, sample, look, warnings }: the light, in words; the route line and the camps, and so how far the
 *   mapped line goes; a dashed line among them; a track from a file; hazard areas; anything sample (climbers, a sample forecast or its
 *   cloud); a chosen cloud or weather look; warnings: what the terrain view keeps on screen about its
 *   own model (low at the summit, a finer file that did not load).  placement: the route's, for how much of it was checked
 */
export function requiredNotes(drawn = {}, placement = null) {
  if (!drawn.light) throw new Error('No picture is made without saying what light is drawn.');
  if (drawn.hazards && !placement) throw new Error('Hazard areas are not drawn in a picture without the words that belong to them.');
  if (drawn.route && !placement) throw new Error('The route is not drawn in a picture without the words that belong to it.');
  return [
    ...(drawn.sample ? [SAMPLE_NOTE] : []),
    NOT_A_PHOTO, SNOW_NOTE,
    drawn.light,
    ...(drawn.route ? lineNotes(placement, { dashed: drawn.dashed }) : []),
    ...(drawn.imported ? [IMPORT_NOTE] : []),
    ...(drawn.warnings ?? []),
    ...(drawn.look ? [LOOK_NOTE] : []),
    ...(drawn.hazards ? [HAZARD_NOTE, HAZARD_COLOUR, hazardCoverage(placement).count].filter(Boolean) : []),
    NOT_FOR_NAVIGATION,
  ];
}

/** Throws unless the words hold every note that what is drawn asks for. */
export function assertSaid(words, drawn, placement) {
  const missing = requiredNotes(drawn, placement).filter((n) => !words?.notes?.includes(n));
  if (missing.length) throw new Error(`The picture was not made: it would not say \u201c${missing[0]}\u201d`);
  if (!words.credits) throw new Error('The picture was not made: it would not carry its credits.');
}

/**
 * The words of a picture. withRoute: the route line and the camps are drawn on it, so how sure their
 * positions are is said, and OpenStreetMap is credited where either comes from there. The terrain
 * credits are the file's own, whole.
 */
export function captionWords({ peak, route = null, terrain, placement = null, withRoute = true, drawn = {} }) {
  const mapped = withRoute && Boolean(placement?.mapped);
  const osmCamps = withRoute && !mapped && Boolean(placement?.placed.some((w) => w.usesOsm));
  const n = placement?.counts;
  const made = placement?.mapped?.made ?? null;
  const positions = withRoute && n ? [n.sourced && `${n.sourced} sourced`, n.derived && `${n.derived} derived`, n.unverifiedDrawn && `${n.unverifiedDrawn} with no source`, n.notPlaced && `${n.notPlaced} not placed`].filter(Boolean).join(', ') : '';
  return {
    name: peak.name,
    height: `${Math.round(peak.elevationM).toLocaleString('en-GB')} m`,
    route: withRoute && route ? String(route.name).replace(/\s*\(.*\)\s*$/, '') : null,
    notes: requiredNotes({ ...drawn, route: withRoute }, placement),
    optional: withRoute && made && !made.stretches.some((q) => q.kind === 'estimated') ? [made.short] : [], // layoutCaption may leave these out
    plain: [NOT_A_PHOTO, SNOW_NOTE, drawn.light, ...(withRoute ? lineNotes(placement, { dashed: drawn.dashed }) : [])], // said in white; the rest are warnings
    credits: [
      `Terrain ${terrain.sourceKind === 'glo30' ? 'Copernicus GLO-30' : 'NASA High Mountain Asia'}, ${terrainWording(terrain).grid} grid.`,
      ...terrain.credits.map((c) => `${c.label}: ${c.text}.`),
      ...(positions ? [`Positions approximate, not surveyed: ${positions}.`] : []),
      ...(mapped ? [`Route line mapped in OpenStreetMap, ${OSM_CREDIT}.`] : osmCamps ? [`Some positions from OpenStreetMap, ${OSM_CREDIT}.`] : []),
    ].join(' '),
  };
}

function wrap(ctx, text, max) {
  const lines = [];
  let line = '';
  for (const word of text.replace(/\u00a9 /g, '\u00a9\u00a0').split(' ')) { // the sign stays with its holder
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > max) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Lays the words out in a dark band at the foot of a w x h picture. Returns { top, share, minPx, draw(ctx) }:
 * where the band starts, the share of the height it takes (the mountain is framed above it), and its smallest text.
 */
export function layoutCaption(ctx, w, h, words) {
  const u = Math.min(w, h) / 1080, pad = 44 * u, wide = w / h > 1.3;
  const items = []; // { text, x, y, font, color }
  const say = (text, x, y, font, color) => items.push({ text, x, y, font, color });
  const creditPx = 18.2 * u;
  const nameFont = `700 ${(wide ? 50 : 56) * u}px ${FONT.head}`, heightFont = `500 ${(wide ? 30 : 34) * u}px ${FONT.mono}`, routeFont = `500 ${24 * u}px ${FONT.text}`;
  const noteFont = `600 ${(wide ? 23 : 24.5) * u}px ${FONT.text}`, creditFont = `400 ${creditPx}px ${FONT.text}`;
  const colX = wide ? Math.round(w * 0.31) : pad, colW = w - colX - pad;

  // The notes, side by side where they fit; a long one is broken over lines of its own.
  const strongFont = noteFont.replace('600', '700'); // "not a photograph" stands first and strongest
  const gap = 34 * u, rows = [[]];
  for (const n of words.notes) {
    const color = words.plain.includes(n) ? LIGHT : AMBER, font = n === NOT_A_PHOTO ? strongFont : noteFont;
    ctx.font = font;
    const lines = wrap(ctx, n, colW);
    for (const part of lines) {
      const tw = ctx.measureText(part).width;
      // A short note goes into the first line with room for it; the parts of a long one stay together.
      let row = lines.length > 1 ? null : rows.find((r) => !r.long && (r.end ? r.end + gap : 0) + tw <= colW);
      if (!row) { row = rows.at(-1).length ? [] : rows.pop(); rows.push(row); row.long = lines.length > 1; }
      const x = row.end ? row.end + gap : 0;
      row.push({ n: part, x, color, font });
      row.end = x + tw;
    }
  }
  ctx.font = creditFont;
  const credit = wrap(ctx, words.credits, colW);
  const noteH = (wide ? 33 : 35) * u, creditH = 24.5 * u;
  const notesH = rows.length * noteH + 6 * u + credit.length * creditH;
  const nameH = wide ? 0 : 82 * u;
  const inner = Math.max(wide ? 100 * u : 0, notesH) + nameH;
  const top = Math.round(h - pad * 1.2 - inner);
  // In a shape whose band would grow too tall, the words on how the line was drawn give way; an estimated line always says so.
  if ((h - top) / h > MAX_BAND_SHARE && words.optional?.some((n) => words.notes.includes(n))) return layoutCaption(ctx, w, h, { ...words, notes: words.notes.filter((n) => !words.optional.includes(n)) });
  let y = top + pad * 0.55;
  if (wide) {
    say(words.name, pad, y + 44 * u, nameFont, LIGHT);
    say(words.height, pad, y + 88 * u, heightFont, LIGHT);
  } else {
    say(words.name, pad, y + 54 * u, nameFont, LIGHT);
    ctx.font = nameFont;
    const nw = ctx.measureText(words.name).width;
    say(words.height, pad + nw + 26 * u, y + 54 * u, heightFont, LIGHT);
    y += nameH;
  }
  if (words.route) {
    ctx.font = heightFont;
    const hw = ctx.measureText(words.height).width;
    ctx.font = routeFont;
    const rw = ctx.measureText(words.route).width;
    if (wide) { if (pad + hw + 22 * u + rw < colX - 20 * u) say(words.route, pad + hw + 22 * u, y + 88 * u, routeFont, SOFT); }
    else if (items[1].x + hw + 24 * u + rw < w - pad) say(words.route, w - pad - rw, items[0].y, routeFont, SOFT);
  }
  for (const row of rows) {
    for (const { n, x: nx, color, font } of row) {
      if (nx > 0) say('\u00b7', colX + nx - gap / 2 - 3 * u, y + 24 * u, noteFont, SOFT);
      say(n, colX + nx, y + 24 * u, font, color);
    }
    y += noteH;
  }
  y += 6 * u;
  for (const line of credit) { say(line, colX, y + 17 * u, creditFont, SOFT); y += creditH; }

  const fade = 90 * u;
  return {
    top, u, items, share: (h - top) / h, minPx: creditPx,
    draw(c) {
      const g = c.createLinearGradient(0, top - fade, 0, top);
      g.addColorStop(0, `rgba(${INK}, 0)`); g.addColorStop(0.5, `rgba(${INK}, 0.34)`); g.addColorStop(1, `rgba(${INK}, 0.93)`);
      c.fillStyle = g; c.fillRect(0, top - fade, w, fade);
      c.fillStyle = `rgba(${INK}, 0.93)`; c.fillRect(0, top, w, h - top);
      c.textBaseline = 'alphabetic'; c.textAlign = 'left';
      for (const it of items) { c.font = it.font; c.fillStyle = it.color; c.fillText(it.text, it.x, it.y); }
    },
  };
}

/** Whether the words can be read in a picture of this size: large enough, and leaving room for the mountain. */
export function legible(ctx, w, h, words) {
  const cap = layoutCaption(ctx, w, h, words);
  return cap.minPx >= MIN_TEXT_PX && cap.share <= MAX_BAND_SHARE;
}

/** The sizes of a shape that are offered, largest first: kind 'picture' or 'video'. */
export function sizesFor(ctx, shape, kind, words, maxSide = Infinity) {
  const [fw, fh] = shape[kind], full = Math.max(fw, fh);
  const sides = kind === 'picture' ? [full, 2560, 1920, 1440] : [full, full * 2 / 3];
  return sides.filter((s) => s <= Math.min(full, maxSide)).map((s) => [Math.round(fw * s / full / 2) * 2, Math.round(fh * s / full / 2) * 2])
    .filter(([w, h]) => legible(ctx, w, h, words));
}

// ---------- names and sentences over the scene ----------

function plate(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

const MARK_NOTE = { derived: 'derived', unverified: 'no source' };
const RANK = { summit: 0, camp: 1, basecamp: 1, feature: 2 };
/**
 * The camps and the summit over a picture: a dot for each, and its name and listed height where there
 * is room. list: openShot().waypoints(). show(w): how strongly to write a name, 0 to 1 (a video fades
 * them). sides: a Map a video keeps between frames, so that a name stays on the side it began on.
 * status(w): a second line saying how the position stands.
 */
export function drawNames(c, list, { w, h, top, u, show = () => 1, sides = null, status = null }) {
  const boxes = [], order = [...list].filter((p) => p.inside && !p.hidden && p.y < top - 6 * u)
    .sort((a, b) => RANK[a.kind] - RANK[b.kind] || b.index - a.index);
  c.save();
  c.lineJoin = 'round';
  for (const p of [...order].reverse()) {
    const small = p.kind === 'feature', r = (small ? 6 : 10) * u, turned = p.kind === 'summit' || small;
    c.save();
    c.translate(p.x, p.y);
    if (turned) c.rotate(Math.PI / 4);
    plate(c, -r, -r, 2 * r, 2 * r, (turned ? 2 : 5) * u);
    c.strokeStyle = `rgba(${INK}, 0.95)`; c.lineWidth = 7 * u; c.stroke();
    c.fillStyle = p.mark === 'sourced' ? AMBER : `rgb(${INK})`; c.fill();
    if (p.mark !== 'sourced') { c.strokeStyle = AMBER; c.lineWidth = 3 * u; if (p.mark === 'unverified') c.setLineDash([5 * u, 4 * u]); c.stroke(); }
    c.restore();
    boxes.push([p.x - r, p.y - r, p.x + r, p.y + r]);
  }
  const hits = (a) => boxes.some((b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]);
  for (const p of order) {
    const a = show(p);
    if (!(a > 0.01)) continue;
    const nameFont = `600 ${25 * u}px ${FONT.text}`, altFont = `500 ${22 * u}px ${FONT.mono}`, noteFont = `500 ${20 * u}px ${FONT.text}`;
    const second = status?.(p) ?? p.gap ?? null, note = status ? null : MARK_NOTE[p.mark] ?? null;
    const alt = `${p.altText}${note ? ` \u00b7 ${note}` : ''}`;
    c.font = nameFont; const nw = c.measureText(p.name).width;
    c.font = altFont; const aw = c.measureText(alt).width;
    c.font = noteFont; const sw = second ? c.measureText(second).width : 0;
    const px = 15 * u, W = Math.max(nw + 13 * u + aw, sw) + 2 * px, H = (second ? 76 : 45) * u, off = 22 * u;
    const spots = [[p.x + off, p.y - H / 2], [p.x - off - W, p.y - H / 2], [p.x + off * 0.4, p.y - H - off], [p.x - W - off * 0.4, p.y - H - off], [p.x + off * 0.4, p.y + off], [p.x - W - off * 0.4, p.y + off]];
    const fits = ([x, y]) => x > 8 * u && y > 8 * u && x + W < w - 8 * u && y + H < top - 4 * u && !hits([x, y, x + W, y + H]);
    let k = sides?.get(p.id);
    if (k === undefined || !fits(spots[k])) k = spots.findIndex(fits);
    if (k < 0) continue;
    sides?.set(p.id, k);
    const [x, y] = spots[k];
    boxes.push([x, y, x + W, y + H]);
    c.globalAlpha = a;
    plate(c, x, y, W, H, 11 * u);
    c.fillStyle = `rgba(${INK}, 0.88)`; c.fill();
    c.strokeStyle = 'rgba(255, 255, 255, 0.22)'; c.lineWidth = 1.5 * u; c.stroke();
    c.textBaseline = 'alphabetic';
    c.fillStyle = LIGHT; c.font = nameFont; c.fillText(p.name, x + px, y + 31 * u);
    c.fillStyle = SOFT; c.font = altFont; c.fillText(alt, x + px + nw + 13 * u, y + 31 * u);
    if (second) { c.font = noteFont; c.fillText(second, x + px, y + 61 * u); }
    c.globalAlpha = 1;
  }
  c.restore();
}

/** A sentence on a plate just above the band: where the mapped line starts, stops or breaks. */
export function drawSaying(c, text, alpha, { w, top, u }) {
  if (!(alpha > 0.01) || !text) return;
  c.save();
  c.globalAlpha = alpha;
  c.font = `500 ${26 * u}px ${FONT.text}`;
  const lines = wrap(c, text, Math.min(w - 130 * u, 900 * u)), W = Math.max(...lines.map((t) => c.measureText(t).width)) + 36 * u, H = lines.length * 35 * u + 22 * u;
  const x = 44 * u, y = top - H - 24 * u;
  plate(c, x, y, W, H, 11 * u);
  c.fillStyle = `rgba(${INK}, 0.88)`; c.fill();
  c.fillStyle = LIGHT; c.textBaseline = 'alphabetic';
  lines.forEach((t, i) => c.fillText(t, x + 18 * u, y + (37 + i * 35) * u));
  c.restore();
}

// ---------- one frame ----------

/**
 * Every picture and every frame of a video is drawn here, and nowhere else: the scene, the names,
 * and the band with its words. Throws where the words do not cover what is drawn.
 *   drawn: what the view shows now, from its drawn(); shot: from openShot; cap: layoutCaption
 *   scene: what openShot().draw takes; names: options of drawNames, or null for none; saying: { text, alpha }
 */
export function drawFrame(c, { shot, cap, words, drawn, placement, w, h, scene, withRoute = true, names = {}, saying = null }) {
  assertSaid(words, { ...drawn, route: withRoute }, placement);
  shot.draw(c, { ...scene, route: withRoute, lineScale: cap.u * 1.5 });
  cap.draw(c); // under the names: its soft edge must not dim one that stands low
  if (withRoute && names) drawNames(c, shot.waypoints(), { w, h, top: cap.top, u: cap.u, ...names });
  if (saying) drawSaying(c, saying.text, saying.alpha, { w, top: cap.top, u: cap.u });
}

/**
 * The window of the picture plane that shows what the clear part of the page shows (win, from
 * clearWindow()), whole, in another shape and above the band. The camera does not move, so the view is the same one.
 */
export function windowFor(win, aspect, bandShare, airShare = 0.03) {
  const cx = (win.left + win.right) / 2, cy = (win.top + win.bottom) / 2;
  const free = 1 - bandShare - airShare; // the share of the height above the band
  const H = Math.max((win.right - win.left) / aspect, (win.top - win.bottom) / free);
  const top = cy + H * (free / 2 + airShare);
  return { left: cx - H * aspect / 2, right: cx + H * aspect / 2, top, bottom: top - H };
}

const toBlob = (canvas, type, quality) => new Promise((resolve) => { try { canvas.toBlob(resolve, type, quality); } catch { resolve(null); } });
/** A drawing area to measure words on. */
export const measurer = () => document.createElement('canvas').getContext('2d');

/**
 * One picture of the view as it stands. win: the part to show, when it is not the clear part now. Tries the full size and then smaller ones, and says which it got.
 * Returns { blob, width, height }.
 */
export async function takePicture(view, { shape, words, placement = null, withRoute = true, maxSide = Infinity, win = null }) {
  win ??= view.clearWindow();
  const drawn = view.drawn();
  let last = new Error('the words of the picture could not be read at any size');
  for (const [w, h] of sizesFor(measurer(), shape, 'picture', words, maxSide)) {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    let shot = null;
    try {
      const c = canvas.getContext('2d');
      if (!c) throw new Error('no drawing area');
      const cap = layoutCaption(c, w, h, words);
      shot = view.openShot({ width: w, height: h });
      drawFrame(c, { shot, cap, words, drawn, placement, w, h, withRoute, scene: { window: windowFor(win, w / h, cap.share) } });
      shot.close(); shot = null;
      const blob = await toBlob(canvas, 'image/jpeg', 0.92);
      if (!blob || blob.size < 2000) throw new Error('the browser could not make a file of this size');
      return { blob, width: w, height: h };
    } catch (err) { last = err; } finally { shot?.close(); canvas.width = canvas.height = 1; }
  }
  throw last;
}

// ---------- video ----------

const TYPES = ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.4d0028', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
/** The recording formats this browser says it can write, best to share first; [] where it cannot record a canvas at all. */
export function recordTypes(win = globalThis) {
  const R = win.MediaRecorder, C = win.HTMLCanvasElement;
  if (typeof R !== 'function' || typeof C?.prototype?.captureStream !== 'function') return [];
  return TYPES.filter((t) => { try { return R.isTypeSupported(t); } catch { return false; } });
}
export const CANNOT_RECORD = 'This browser cannot record video. A current Chrome, Edge, Firefox or Safari can. Pictures still work.';

/** "MP4 (H.264)" or "WebM (VP9)" from a recorder's type. */
export function formatName(mime) {
  const m = String(mime).toLowerCase(), box = m.includes('mp4') ? 'MP4' : m.includes('webm') ? 'WebM' : 'video';
  const codec = /avc1|h264/.test(m) ? 'H.264' : /vp0?9/.test(m) ? 'VP9' : /vp0?8/.test(m) ? 'VP8' : /av01|av1/.test(m) ? 'AV1' : /hvc1|hev1/.test(m) ? 'H.265' : null;
  return `${box}${codec ? ` (${codec})` : ''}`;
}
export const extensionOf = (mime) => (String(mime).includes('mp4') ? 'mp4' : 'webm');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export class Stopped extends Error {}

/**
 * Records a canvas for a fixed number of seconds.
 *   sizes: [[w, h]] largest first; make(w, h): { canvas, draw(t), close() } drawing the moment t (seconds)
 *   signal: AbortSignal; onProgress({ share, slow, leftS }); onCanvas(canvas)
 * A machine that cannot draw fast enough is recorded step by step instead: the recorder is held
 * while each frame is drawn, so the video keeps its length and stays smooth, and only making it takes longer.
 * Returns { blob, mime, width, height, seconds, slow }.
 */
export async function recordVideo({ sizes, make, seconds, signal, onProgress = () => {}, onCanvas = () => {}, types = recordTypes(), hold = 0.6 }) {
  if (!types.length) throw new Error(CANNOT_RECORD);
  if (!sizes.length) throw new Error('the words of the video could not be read at any size');
  const check = () => { if (signal?.aborted) throw new Stopped(String(signal.reason ?? 'cancelled')); };
  let scene = null, w = 0, h = 0, slow = false;
  try {
    for (const [sw, sh] of sizes) {
      scene?.close();
      [w, h] = [sw, sh];
      scene = make(w, h);
      onCanvas(scene.canvas);
      // Timed with a pixel read back, so that work left to the graphics card counts.
      const ctx = scene.canvas.getContext('2d'), times = [];
      for (let i = 0; i < 4; i++) { const t0 = performance.now(); scene.draw(i * 0.04); ctx.getImageData(0, 0, 1, 1); times.push(performance.now() - t0); await wait(0); check(); }
      slow = Math.min(...times.slice(1)) > 24;
      if (!slow) break;
    }
    const total = seconds + hold;
    const stream = scene.canvas.captureStream(slow ? 0 : 30), track = stream.getVideoTracks()[0];
    let rec = null, mime = '';
    for (const t of types) {
      try { rec = new MediaRecorder(stream, { mimeType: t, videoBitsPerSecond: Math.round(w * h * 5.2) }); mime = t; break; } catch { rec = null; }
    }
    if (!rec) throw new Error(CANNOT_RECORD);
    const chunks = [];
    let failed = null, stopped = null;
    rec.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
    const ended = new Promise((resolve) => { stopped = resolve; });
    rec.onstop = () => stopped();
    rec.onerror = (e) => { failed = e.error ?? new Error('the recorder stopped'); stopped(); };
    try {
      scene.draw(0);
      rec.start(1000);
      const t0 = performance.now();
      if (slow && typeof rec.pause === 'function' && typeof track.requestFrame === 'function') {
        // The next frame shows the moment the recording has reached: a hold that ran long on a busy machine
        // makes the video neither longer nor jerky.
        const fps = 25, step = 1000 / fps, ctx = scene.canvas.getContext('2d');
        rec.pause();
        for (let recorded = 0; recorded < total && !failed;) {
          check();
          scene.draw(Math.min(seconds, recorded));
          ctx.getImageData(0, 0, 1, 1); // the frame is finished before the clock runs
          rec.resume();
          const from = performance.now();
          track.requestFrame();
          await wait(step - 6);
          while (performance.now() - from < step) { /* to the millisecond: a timer alone is late by a few */ }
          rec.pause();
          recorded += (performance.now() - from) / 1000;
          await wait(0);
          const done = Math.min(1, recorded / total);
          onProgress({ share: done, slow: true, leftS: (performance.now() - t0) / 1000 * (1 - done) / done });
        }
        if (!failed) rec.resume();
      } else {
        await new Promise((resolve, reject) => {
          const tick = () => {
            if (signal?.aborted) { reject(new Stopped(String(signal.reason ?? 'cancelled'))); return; }
            const t = (performance.now() - t0) / 1000;
            if (failed || t >= total) { resolve(); return; }
            try { scene.draw(Math.min(seconds, t)); } catch (err) { reject(err); return; }
            if (slow) track.requestFrame?.();
            onProgress({ share: t / total, slow: false, leftS: total - t });
            requestAnimationFrame(tick);
          };
          tick();
        });
      }
    } finally {
      if (rec.state !== 'inactive') rec.stop(); else stopped();
    }
    await Promise.race([ended, wait(20000)]);
    for (const t of stream.getTracks()) t.stop();
    if (failed) throw failed;
    const type = rec.mimeType || mime, blob = new Blob(chunks, { type: type.split(';')[0] });
    if (blob.size < 2000) throw new Error('the recorder gave an empty file');
    return { blob, mime: type, width: w, height: h, seconds: total, slow };
  } finally { scene?.close(); }
}

// ---------- saving ----------

/** Hands a file to the browser to save. What becomes of it cannot be seen from here (app/share.js canSave). */
export function handToBrowser(blob, name) {
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; a.hidden = true;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export const sizeText = (bytes) => (bytes >= 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} kB`);
