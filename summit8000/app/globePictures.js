// The pictures of data/globe/ (tools/build_globe.py) as numbers, for the globe and for the flat map.

import { clamp } from './globe-math.js';

const BASE = new URL('../data/globe/', import.meta.url).href;

/** { meta, land, shade, relief }: globe.json and its three pictures. Fails when one cannot be had. */
export async function loadPictures() {
  const res = await fetch(`${BASE}globe.json`);
  if (!res.ok) throw new Error(`globe.json: HTTP ${res.status}`);
  const meta = await res.json();
  const [land, shade, relief] = await Promise.all([meta.land, meta.shade, meta.relief].map((m) => bitmap(BASE + m.file)));
  return { meta, land, shade, relief };
}

async function bitmap(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  // The values are numbers, so no colour profile may touch them.
  return createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
}

/** The red channel of a picture, optionally made smaller. */
export function readRed(image, w = image.width, h = image.height) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(image, 0, 0, w, h);
  image.close?.();
  const px = g.getImageData(0, 0, w, h).data, out = new Uint8Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = px[i * 4];
  return out;
}

/** Heights in km from the picture, north row first. */
export function readHeights(image, stepM) {
  const { width: w, height: h } = image;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(image, 0, 0);
  image.close?.();
  const px = g.getImageData(0, 0, w, h).data, out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = (px[i * 4] * 256 + px[i * 4 + 1]) * stepM / 1000;
  return out;
}

// Mean over a square, by running sums: how far a place stands above its surroundings.
export function blurred(src, w, h, r) {
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length), n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    let s = 0;
    for (let k = -r; k <= r; k++) s += src[y * w + clamp(k, 0, w - 1)];
    for (let x = 0; x < w; x++) { tmp[y * w + x] = s / n; s += src[y * w + Math.min(w - 1, x + r + 1)] - src[y * w + Math.max(0, x - r)]; }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let k = -r; k <= r; k++) s += tmp[clamp(k, 0, h - 1) * w + x];
    for (let y = 0; y < h; y++) { out[y * w + x] = s / n; s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; }
  }
  return out;
}
