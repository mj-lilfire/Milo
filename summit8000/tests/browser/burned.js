// Reads the burned-in words back out of a saved picture or video frame (18-flyover.js, 20-picture-notes.js).
import { check } from './lib.js';

/**
 * Whether the words are in the pixels of a saved picture or video frame: each line is drawn again by itself, and the
 * saved pixels under the middle of its strokes are compared with those just round them. The same is done for a
 * line of other words, which must not be found.
 */
export const burned = (page, { b64, type, at = 0, routeOn = true }) => page.evaluate(async ({ b64: data, type: mime, at: sec, routeOn: on }) => {
  const C = await import(new URL('./app/capture.js', location.href).href);
  const st = window.__summit.store.get(), f = document.querySelector('.v3d').flyover;
  const blob = await (await fetch(`data:${mime};base64,${data}`)).blob();
  let img, w, h;
  if (mime.startsWith('video')) {
    img = document.createElement('video'); img.muted = true; img.src = URL.createObjectURL(blob);
    await new Promise((r, j) => { img.onloadeddata = r; img.onerror = () => j(new Error('the video does not play')); });
    img.currentTime = sec; await new Promise((r) => { img.onseeked = r; });
    w = img.videoWidth; h = img.videoHeight;
  } else { img = await createImageBitmap(blob); w = img.width; h = img.height; }
  const mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', { willReadFrequently: true }); };
  const g = mk(); g.drawImage(img, 0, 0, w, h);
  // On a busy machine "seeked" can come before the frame is there to draw: the canvas then stays transparent (seen once in
  // 144 videos, right 0.4 s later). Drawn again until there is a frame; a frame that is really black is opaque and fails.
  for (let i = 0; i < 40 && g.getImageData(0, 0, 1, 1).data[3] === 0; i++) { await new Promise((r) => { setTimeout(r, 50); }); g.drawImage(img, 0, 0, w, h); }
  const words = f.video.wordsFor(on), cap = C.layoutCaption(g, w, h, words), got = g.getImageData(0, 0, w, h).data;
  const lin = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }, lum = (k) => 0.2126 * lin(got[k]) + 0.7152 * lin(got[k + 1]) + 0.0722 * lin(got[k + 2]);
  const look = (it, text) => {
    const m = mk(); m.font = it.font; m.fillStyle = '#fff'; m.fillText(text, it.x, it.y);
    const size = parseFloat(it.font.match(/([\d.]+)px/)[1]), x0 = Math.max(0, Math.floor(it.x)), y0 = Math.floor(it.y - size), W = Math.ceil(m.measureText(text).width), H = Math.ceil(size * 1.3), d = m.getImageData(x0, y0, W, H).data;
    let ink = 0, ni = 0, out = 0, no = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const a = d[(y * W + x) * 4 + 3], k = ((y0 + y) * w + x0 + x) * 4;
      if (a > 250) { ink += lum(k); ni++; } else if (a === 0) { out += lum(k); no++; }
    }
    return (ink / ni + 0.05) / (out / no + 0.05);
  };
  const lines = cap.items.filter((i) => i.text.length > 1).map((i) => ({ text: i.text, ratio: look(i, i.text), wrong: look(i, [...i.text].reverse().join('')) }));
  return { w, h, share: cap.share, minPx: cap.minPx, all: lines.map((l) => l.text).join(' '), worst: lines.reduce((a, b) => (b.ratio < a.ratio ? b : a)), confused: lines.filter((l) => l.wrong > l.ratio * 0.75).length, n: lines.length, credits: st.terrain.credits.map((c) => c.text), words };
}, { b64, type, at, routeOn });
export function checkBurned(name, r, { route = true } = {}) {
  check(`${name}: every line of words is in the saved pixels, light on dark`, r.worst.ratio >= 4.5 && r.confused === 0 && r.n >= 6, `${r.w} x ${r.h}, ${r.n} lines, worst ${r.worst.ratio.toFixed(1)} on "${r.worst.text.slice(0, 40)}", smallest text ${r.minPx.toFixed(1)} px`);
  const has = (t) => r.all.includes(t), flat = (t) => r.all.replace(/\s+/g, '').includes(t.replace(/\s+/g, ''));
  check(`${name}: they are the name and height, the notes and the credits as the app has them`, has(r.words.name) && has(r.words.height) && r.words.notes.every(flat) && ['Drawn from elevation data, not a photograph', 'Snow drawn from slope, not observed', 'Not for navigation'].every(flat) && r.credits.every(flat) && flat('\u00a9 OpenStreetMap contributors') === route, r.all.slice(0, 160));
}
