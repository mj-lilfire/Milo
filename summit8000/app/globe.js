// The opening globe: the Earth in dark relief with a dot for every mountain. three.js, drawn
// only when something changes. Pictures come from data/globe/ (tools/build_globe.py): Natural
// Earth for the whole planet, Copernicus heights for High Asia, which is real geometry here.
// There are no country borders. Labels are HTML plates laid out by globe-math.js.

import * as THREE from '../../vendor/three-0.160.1.module.min.js';
import { webglAvailable } from './webgl.js';
import { EARTH_R, VIEW, clamp, smooth, unitAt, cameraAt, heightFactor, mixPose, overHorizon, slide, fitPose, layoutLabels } from './globe-math.js';
import { el, svg } from './ui.js';

const DEG = Math.PI / 180;
const FLIGHT_MS = 3000, GLIDE_MS = 950;
const LOW = 0.9975; // the plain sphere lies this much lower, so the relief patch is always over it
const ROW_H = 44;

export const GLOBE_HELP = 'Drag to turn the globe, scroll or pinch to zoom. Keys: arrows turn, plus and minus zoom, Home returns to High Asia. The list has every mountain.';

const COMMON = /* glsl */`
precision highp float;
uniform vec3 uCam; uniform vec3 uSun; uniform float uHaze;
const float R = ${EARTH_R.toFixed(3)};
// Colours are worked out as amounts of light and turned into screen values at the end, as a camera would.
const vec3 SUNLIGHT = vec3(1.00, 0.86, 0.68) * 3.1, SKYLIGHT = vec3(0.30, 0.45, 0.74) * 0.34, AIR = vec3(0.20, 0.42, 0.80);
vec3 finish(vec3 col, vec3 n, vec3 pos) {
  vec3 v = uCam - pos; float far = length(v); v /= far;
  float day = smoothstep(-0.45, 0.55, dot(n, uSun));
  col *= 0.22 + 0.78 * day;
  // Blue air: thicker with distance, thickest where the ground turns away at the edge.
  float rim = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 4.2);
  float air = 1.0 - (1.0 - 0.92 * rim) * exp(-max(far - 2.2, 0.0) * 0.030);
  col = mix(col, AIR * (0.25 + 0.75 * day), air);
  // A photograph's curve: deep shadows, bright snow that does not burn out.
  col *= 1.25;
  col = clamp((col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14), 0.0, 1.0);
  col = pow(col, vec3(1.0 / 2.2));
  return mix(col, vec3(0.60, 0.70, 0.82), uHaze);
}
// Bare ground by height and steepness: olive plains, green slopes, sand-coloured basins, brown high ground.
vec3 groundColour(float h, float steep) {
  vec3 low = mix(vec3(0.047, 0.043, 0.024), vec3(0.140, 0.098, 0.055), smoothstep(0.25, 0.9, h) * (1.0 - smoothstep(0.03, 0.16, steep)));
  low = mix(low, vec3(0.028, 0.034, 0.018), smoothstep(0.05, 0.22, steep) * (1.0 - smoothstep(2.2, 3.4, h)));
  vec3 high = mix(vec3(0.090, 0.057, 0.033), vec3(0.150, 0.100, 0.063), smoothstep(3.6, 5.0, h));
  return mix(low, high, smoothstep(1.9, 3.7, h));
}`;

const WORLD_GLSL = /* glsl */`
uniform sampler2D uLand; uniform sampler2D uShade; uniform float uBand;
vec3 world(vec2 uv, float px) {
  float d = (texture2D(uLand, uv).r * 255.0 - 128.0) / 112.0 * uBand; // texels from the coast
  float land = smoothstep(-px, px, d);
  // The picture is shaded from the north-west; the light here is opposite, so its shading is turned round.
  float s = 1.0 - (texture2D(uShade, uv).r / 0.808 - 1.0) * 1.5;
  float rough = smoothstep(0.02, 0.22, abs(s - 1.0));
  vec3 ground = mix(vec3(0.078, 0.062, 0.036), vec3(0.072, 0.052, 0.032), rough) * (SUNLIGHT * clamp(s, 0.05, 1.7) * 0.42 + SKYLIGHT);
  vec3 sea = mix(vec3(0.006, 0.020, 0.052), vec3(0.016, 0.052, 0.098), smoothstep(-uBand, 0.0, d));
  return mix(sea, ground, land);
}`;

const SPHERE_VERT = /* glsl */`
varying vec3 vPos; varying vec3 vN; varying vec2 vUv;
void main() { vPos = position; vN = normalize(position); vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SPHERE_FRAG = /* glsl */`
${COMMON}
${WORLD_GLSL}
varying vec3 vPos; varying vec3 vN; varying vec2 vUv;
void main() {
  float px = max(length(dFdx(vPos)), length(dFdy(vPos))) / (6.2832 * R) * 3072.0;
  gl_FragColor = vec4(finish(world(vUv, clamp(px, 0.12, 2.0)), normalize(vN), vPos), 1.0);
}`;

const RELIEF_VERT = /* glsl */`
uniform float uTall;
attribute float aH; attribute float aW;
varying vec3 vPos; varying vec3 vN; varying vec2 vUv; varying float vW;
void main() {
  vUv = uv; vW = aW; vN = position;
  vPos = position * (${EARTH_R.toFixed(3)} * mix(${LOW}, 1.0, aW) + aH * aW * uTall * 0.001);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vPos, 1.0);
}`;
const RELIEF_FRAG = /* glsl */`
${COMMON}
${WORLD_GLSL}
uniform sampler2D uRelief; uniform sampler2D uCast; uniform vec3 uLow; uniform vec2 uSize; uniform vec4 uBox; uniform float uSteep;
varying vec3 vPos; varying vec3 vN; varying vec2 vUv; varying float vW;
// Smooth magnification, so a node of the grid never shows as a square.
vec4 soft(vec2 uv) {
  #ifdef SOFT
  vec2 p = uv * uSize - 0.5, f = fract(p); p -= f;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, w1 = 2.0 / 3.0 - 0.5 * f * f * (2.0 - f), w3 = f * f * f / 6.0, w2 = 1.0 - w0 - w1 - w3;
  vec2 a = w0 + w1, b = w2 + w3, ta = (p - 0.5 + w1 / a) / uSize, tb = (p + 1.5 + w3 / b) / uSize;
  vec4 smoothed = a.y * (a.x * texture2D(uRelief, ta) + b.x * texture2D(uRelief, vec2(tb.x, ta.y))) + b.y * (a.x * texture2D(uRelief, vec2(ta.x, tb.y)) + b.x * texture2D(uRelief, tb));
  float mag = clamp(1.6 - length(fwidth(uv * uSize)) * 1.6, 0.0, 1.0);
  return mix(texture2D(uRelief, uv), smoothed, mag);
  #else
  return texture2D(uRelief, uv);
  #endif
}
void main() {
  vec4 t = soft(vUv);
  vec2 e = t.rg * 2.0 - 1.0;
  vec2 slope = e / (1.0 - min(abs(e), 0.98)) * uSteep;
  float h = t.b * 9.0, rel = (t.a - 0.5) * 6.0;
  vec3 n = normalize(vec3(-slope, 1.0));
  float steep = length(slope) / uSteep;
  float lit = max(dot(n, uLow), 0.0) / uLow.z; // 1 on level ground
  float open = 0.12 + 0.88 * texture2D(uCast, vUv).r; // 0 in the shadow of a ridge
  float bounce = max(dot(n, normalize(vec3(-uLow.xy, 0.6))), 0.0);
  float ao = clamp(1.0 + rel * 0.36, 0.45, 1.25);
  vec3 c = groundColour(h, steep);
  float snow = smoothstep(5.0, 5.75, h + rel * 0.6 - steep * 0.25);
  c = mix(c, vec3(0.80, 0.83, 0.87), snow);
  vec3 col = c * (SUNLIGHT * 0.46 * min(lit, 2.2) * open + (SKYLIGHT + vec3(0.06, 0.05, 0.04) * bounce) * ao);
  vec2 ll = vec2(mix(uBox.x, uBox.y, vUv.x), mix(uBox.z, uBox.w, vUv.y));
  vec2 wuv = vec2(ll.x / 360.0 + 0.5, ll.y / 180.0 + 0.5);
  float px = max(length(dFdx(vPos)), length(dFdy(vPos))) / (6.2832 * R) * 3072.0;
  vec3 around = world(wuv, clamp(px, 0.12, 2.0));
  // The sea and the edge of the patch are the plain picture's.
  float land = smoothstep(-0.4, 0.4, (texture2D(uLand, wuv).r * 255.0 - 128.0) / 112.0 * uBand);
  col = mix(around, col, smoothstep(0.0, 1.0, vW) * max(land, smoothstep(0.02, 0.08, h)));
  gl_FragColor = vec4(finish(col, normalize(vN), vPos), 1.0);
}`;

const SKY_VERT = /* glsl */`varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SKY_FRAG = /* glsl */`
precision highp float;
uniform vec3 uCam; uniform vec3 uSun; uniform float uHaze;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float along = -dot(uCam, d);
  vec3 near = uCam + d * max(along, 0.0);
  float over = max(length(near) - ${EARTH_R.toFixed(3)}, 0.0);
  float day = 0.25 + 0.75 * smoothstep(-0.45, 0.55, dot(normalize(near), uSun));
  float air = along > 0.0 ? 0.95 * exp(-over / 0.030) + 0.20 * exp(-over / 0.11) : 0.0;
  vec3 col = pow(1.0 - exp(-vec3(0.17, 0.42, 0.92) * air * day * 1.3), vec3(1.0 / 2.2)) + vec3(0.012, 0.014, 0.020);
  gl_FragColor = vec4(mix(col, vec3(0.60, 0.70, 0.82), uHaze), 1.0);
}`;

const DOT_VERT = /* glsl */`
uniform vec3 uCam; uniform float uPx;
attribute float aKind;
varying float vKind; varying float vShow;
void main() {
  vKind = aKind;
  float c = length(uCam);
  vShow = smoothstep(0.0, 0.02, dot(normalize(position), uCam) / c - ${EARTH_R.toFixed(3)} / c);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = (aKind > 1.5 ? 38.0 : 20.0) * uPx;
}`;
const DOT_FRAG = /* glsl */`
precision highp float;
uniform float uFade;
varying float vKind; varying float vShow;
void main() {
  bool big = vKind > 1.5;
  float r = length(gl_PointCoord - 0.5) * (big ? 38.0 : 20.0), in_ = big ? 7.2 : 5.2, out_ = in_ + (big ? 2.6 : 2.8);
  float core = 1.0 - smoothstep(in_ - 0.5, in_ + 0.5, r);
  if (vKind < 0.5) core *= smoothstep(2.1, 3.0, r); // planned: a ring
  float dark = 1.0 - smoothstep(out_ - 0.5, out_ + 0.6, r);
  // The chosen one: a thin white ring further out, dark on both sides so that it shows on snow.
  float ring = big ? smoothstep(12.2, 12.9, r) * (1.0 - smoothstep(14.4, 15.1, r)) : 0.0;
  float edge = big ? smoothstep(10.6, 11.4, r) * (1.0 - smoothstep(16.6, 17.8, r)) * 0.8 : 0.0;
  float a = max(max(core, dark * 0.95), max(ring, edge));
  if (a * vShow * uFade < 0.01) discard;
  gl_FragColor = vec4(mix(vec3(0.02, 0.03, 0.05), vec3(1.0), max(core, ring)), a * vShow * uFade);
}`;

// ---------- pictures ----------

async function bitmap(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  // The values are numbers, so no colour profile may touch them.
  return createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
}

function pictureTexture(image, { wrap = true } = {}) {
  const c = document.createElement('canvas');
  c.width = image.width; c.height = image.height;
  c.getContext('2d').drawImage(image, 0, 0);
  image.close?.();
  const t = new THREE.CanvasTexture(c);
  if (wrap) t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Heights in km from the picture, north row first. */
function readHeights(image, stepM) {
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
function blurred(src, w, h, r) {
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

function reliefTexture(z, w, h, meta) {
  const around = blurred(z, w, h, 9), px = new Uint8Array(w * h * 4);
  const kmY = 111.2 / meta.nodesPerDegree;
  const enc = (s) => (s / (1 + Math.abs(s)) * 0.5 + 0.5) * 255;
  for (let y = 0; y < h; y++) {
    const kmX = kmY * Math.cos((meta.north - (y + 0.5) / meta.nodesPerDegree) * DEG);
    const n = Math.max(0, y - 1) * w, s = Math.min(h - 1, y + 1) * w, m = y * w, row = (h - 1 - y) * w; // texture row 0 is the south edge
    for (let x = 0; x < w; x++) {
      const a = Math.max(0, x - 1), b = Math.min(w - 1, x + 1), k = (row + x) * 4;
      const gx = (z[n + b] + 2 * z[m + b] + z[s + b] - z[n + a] - 2 * z[m + a] - z[s + a]) / (8 * kmX);
      const gy = (z[n + a] + 2 * z[n + x] + z[n + b] - z[s + a] - 2 * z[s + x] - z[s + b]) / (8 * kmY);
      px[k] = enc(gx); px[k + 1] = enc(gy);
      px[k + 2] = Math.min(255, z[m + x] / 9 * 255);
      px[k + 3] = clamp((z[m + x] - around[m + x]) / 6 + 0.5, 0, 1) * 255;
    }
  }
  const t = new THREE.DataTexture(px, w, h, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// The low sun of the picture: a morning one, from the east-south-east. East, north and up parts.
const SUN_AZ = 112, SUN_EL = 27;
const LOW_SUN = [Math.sin(SUN_AZ * DEG) * Math.cos(SUN_EL * DEG), Math.cos(SUN_AZ * DEG) * Math.cos(SUN_EL * DEG), Math.sin(SUN_EL * DEG)];

// Shadows that ridges cast, in one sweep away from the sun: each column takes over the shadow of
// the one before it, a little lower. tall is how much taller than true the ground is taken to be.
function castTexture(z, w, h, meta, tall = 2.6) {
  const kmY = 111.2 / meta.nodesPerDegree, px = new Uint8Array(w * h);
  let edge = new Float32Array(h), next = new Float32Array(h);
  for (let x = w - 1; x >= 0; x--) {
    for (let y = 0; y < h; y++) {
      const kmX = kmY * Math.cos((meta.north - (y + 0.5) / meta.nodesPerDegree) * DEG);
      const run = kmX / LOW_SUN[0]; // ground covered towards the sun, per unit of its level part
      const from = clamp(y - LOW_SUN[1] * run / kmY, 0, h - 1.001), y0 = from | 0, f = from - y0;
      const line = edge[y0] * (1 - f) + edge[y0 + 1] * f - run * LOW_SUN[2] / tall, here = z[y * w + x];
      next[y] = Math.max(here, line);
      px[(h - 1 - y) * w + x] = 255 * (1 - smooth(clamp((line - here) / 0.22, 0, 1)));
    }
    [edge, next] = [next, edge];
  }
  const t = new THREE.DataTexture(px, w, h, THREE.RedFormat);
  t.unpackAlignment = 1;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

/**
 * createGlobe(container, { rows, home, onPick, onGroup, showHeights })
 *   rows: mountainRows(); home(size): the opening pose; onPick(id): a dot or label was pressed.
 * Returns null when WebGL cannot start. ready resolves once the pictures are on the globe.
 */
export function createGlobe(container, { rows = [], home, onPick = () => {}, onReady = () => {}, reducedMotion = () => false } = {}) {
  const support = webglAvailable();
  if (!support) return null;
  const root = el('div', { class: 'globe' });
  const canvas = el('canvas', { class: 'globe__canvas', tabindex: '0', role: 'img', 'aria-label': `Globe in relief with a dot for each mountain. ${GLOBE_HELP}` });
  const lines = svg('svg', { class: 'globe__lines', 'aria-hidden': 'true' });
  // The list beside the globe names every mountain for the keyboard and for a screen reader.
  const labels = el('div', { class: 'globe__labels', 'aria-hidden': 'true' });
  root.append(canvas, lines, labels);
  container.append(root);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const ratio = support.software ? 1 : Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(ratio);
  renderer.setClearColor('#0A0D10', 1);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(VIEW.fovDeg, 1, 0.01, 60);
  const trash = [];
  const shared = { uCam: { value: camera.position }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uHaze: { value: 0 } };

  const sky = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), new THREE.ShaderMaterial({ vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: shared }));
  sky.renderOrder = -10; sky.frustumCulled = false;
  scene.add(sky);
  trash.push(sky.geometry, sky.material);

  // Dots of all mountains, whatever their number, in one draw.
  const units = rows.map((r) => unitAt(r.lat, r.lon)), ground = new Float32Array(rows.length);
  const dotGeo = new THREE.BufferGeometry(), dotPos = new Float32Array(rows.length * 3), dotKind = new Float32Array(rows.length);
  dotGeo.setAttribute('position', new THREE.BufferAttribute(dotPos, 3));
  dotGeo.setAttribute('aKind', new THREE.BufferAttribute(dotKind, 1));
  const dotMat = new THREE.ShaderMaterial({ vertexShader: DOT_VERT, fragmentShader: DOT_FRAG, transparent: true, depthTest: false, depthWrite: false, uniforms: { uCam: shared.uCam, uPx: { value: ratio }, uFade: { value: 1 } } });
  const dots = new THREE.Points(dotGeo, dotMat);
  dots.frustumCulled = false; dots.renderOrder = 10;
  trash.push(dotGeo, dotMat);

  let width = 1, height = 1, raf = 0, dead = false, dirty = false, move = null, reliefMat = null;
  let selected = null, blocked = [], touched = false, flying = false, isReady = false;
  let pose = { ...home({ width: 1, height: 1, clear: null, rows }) };
  let last = { groups: [], labels: [], rest: [] };

  // ---------- the Earth ----------
  async function build() {
    const base = new URL('../data/globe/', import.meta.url).href;
    const meta = await (await fetch(`${base}globe.json`)).json();
    const [landImg, shadeImg, reliefImg] = await Promise.all([meta.land, meta.shade, meta.relief].map((m) => bitmap(base + m.file)));
    if (dead) return;
    const land = pictureTexture(landImg), shade = pictureTexture(shadeImg);
    const world = { uLand: { value: land }, uShade: { value: shade }, uBand: { value: meta.land.bandPx } };
    const ball = new THREE.SphereGeometry(EARTH_R * LOW, 192, 128, -Math.PI / 2); // u = 0 at 180 W, as on the pictures
    const ballMat = new THREE.ShaderMaterial({ vertexShader: SPHERE_VERT, fragmentShader: SPHERE_FRAG, uniforms: { ...shared, ...world } });
    scene.add(new THREE.Mesh(ball, ballMat));
    trash.push(ball, ballMat, land, shade);

    const m = meta.relief, z = readHeights(reliefImg, m.stepM), w = m.width, h = m.height;
    const nx = support.software ? 272 : 612, ny = support.software ? 160 : 360;
    const pos = new Float32Array((nx + 1) * (ny + 1) * 3), uv = new Float32Array((nx + 1) * (ny + 1) * 2), aH = new Float32Array((nx + 1) * (ny + 1)), aW = new Float32Array(aH.length);
    const at = (u, v) => { // bilinear, u and v from the south-west corner
      const x = clamp(u * w - 0.5, 0, w - 1.001), y = clamp((1 - v) * h - 0.5, 0, h - 1.001), x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, k = y0 * w + x0;
      return (z[k] * (1 - fx) + z[k + 1] * fx) * (1 - fy) + (z[k + w] * (1 - fx) + z[k + w + 1] * fx) * fy;
    };
    for (let j = 0, i = 0; j <= ny; j++) for (let c = 0; c <= nx; c++, i++) {
      const u = c / nx, v = j / ny;
      pos.set(unitAt(m.south + (m.north - m.south) * v, m.west + (m.east - m.west) * u), i * 3);
      uv.set([u, v], i * 2);
      aH[i] = at(u, v);
      aW[i] = smooth(clamp(Math.min(u * (m.east - m.west), (1 - u) * (m.east - m.west), v * (m.north - m.south), (1 - v) * (m.north - m.south)) / 2.5, 0, 1));
    }
    const idx = new Uint32Array(nx * ny * 6);
    for (let j = 0, k = 0; j < ny; j++) for (let c = 0; c < nx; c++) { const a = j * (nx + 1) + c, b = a + nx + 1; idx.set([a, a + 1, b, b, a + 1, b + 1], k); k += 6; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('aH', new THREE.BufferAttribute(aH, 1));
    geo.setAttribute('aW', new THREE.BufferAttribute(aW, 1));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const tex = reliefTexture(z, w, h, m), cast = castTexture(z, w, h, m);
    reliefMat = new THREE.ShaderMaterial({
      vertexShader: RELIEF_VERT, fragmentShader: RELIEF_FRAG, defines: support.software ? {} : { SOFT: 1 },
      uniforms: { ...shared, ...world, uRelief: { value: tex }, uCast: { value: cast }, uLow: { value: new THREE.Vector3(...LOW_SUN) }, uSize: { value: new THREE.Vector2(w, h) }, uBox: { value: new THREE.Vector4(m.west, m.east, m.south, m.north) }, uTall: { value: 1 }, uSteep: { value: 2.6 } },
    });
    const mesh = new THREE.Mesh(geo, reliefMat);
    mesh.frustumCulled = false;
    scene.add(mesh, dots);
    trash.push(geo, reliefMat, tex, cast);
    // A dot stands on the drawn ground: the highest node close to the peak.
    rows.forEach((r, i) => {
      const u = (r.lon - m.west) / (m.east - m.west), v = (r.lat - m.south) / (m.north - m.south);
      if (u <= 0 || u >= 1 || v <= 0 || v >= 1) return;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) ground[i] = Math.max(ground[i], at(clamp(u + a / w, 0, 1), clamp(v + b / h, 0, 1)));
    });
    isReady = true;
    if (document.visibilityState !== 'visible') root.classList.add('is-instant'); // a hidden page pauses the fade part way
    root.classList.add('is-ready');
    apply();
    onReady();
  }

  // ---------- camera ----------
  const requestRender = () => { dirty = true; if (!raf && !dead) raf = requestAnimationFrame(frame); };
  function clearBox() {
    // The widest free strip between the panels: the globe's middle is moved there.
    let l = 0, r = width, t = 0, b = height;
    for (const [x0, y0, x1, y1] of blocked) {
      const w = x1 - x0, h = y1 - y0;
      if (w < width * 0.6 && h > w * 0.8 && h > height * 0.3) { if (x0 < width / 2) l = Math.max(l, x1); else r = Math.min(r, x0); }
      else if (w > width * 0.5 && y1 < height * 0.4) t = Math.max(t, y1); else if (y0 > height * 0.3 && w > width * 0.6) b = Math.min(b, y0);
    }
    return r - l > 120 && b - t > 120 ? { l, r, t, b } : { l: 0, r: width, t: 0, b: height };
  }
  function apply() {
    const c = cameraAt(pose);
    camera.position.set(...c.position);
    camera.up.set(...c.up);
    camera.lookAt(...c.target);
    camera.aspect = width / height;
    camera.near = clamp(pose.distKm / 1000 * 0.15, 0.004, 2);
    const k = clearBox();
    camera.setViewOffset(width, height, width / 2 - (k.l + k.r) / 2, height / 2 - (k.t + k.b) / 2, width, height);
    camera.updateMatrixWorld();
    sky.position.copy(camera.position);
    // The day side is on the right of the picture, wherever the globe is turned to.
    shared.uSun.value.set(0.55, 0.30, 0.78).applyQuaternion(camera.quaternion).normalize();
    const tall = heightFactor(pose.distKm);
    if (reliefMat) { reliefMat.uniforms.uTall.value = tall; reliefMat.uniforms.uSteep.value = 1.7 + 0.46 * tall; }
    for (let i = 0; i < rows.length; i++) {
      const s = EARTH_R + (ground[i] * tall + 1) / 1000;
      dotPos[i * 3] = units[i][0] * s; dotPos[i * 3 + 1] = units[i][1] * s; dotPos[i * 3 + 2] = units[i][2] * s;
    }
    dotGeo.attributes.position.needsUpdate = true;
    requestRender();
  }
  const goHome = () => home({ width, height, clear: clearBox(), rows });

  function glide(to, { ms = GLIDE_MS, dip = false, after = null } = {}) {
    if (move?.after) move.after(false);
    if (reducedMotion() && !dip) { move = null; pose = { ...to }; apply(); after?.(true); return; }
    move = { from: { ...pose }, to, ms, dip, after, t0: null };
    requestRender();
  }

  function frame(now) {
    raf = 0;
    if (dead) return;
    if (move) {
      const m = move;
      m.t0 ??= now;
      const t = clamp((now - m.t0) / m.ms, 0, 1);
      pose = mixPose(m.from, m.to, m.dip ? smooth(t) * 0.65 + t * t * 0.35 : 1 - (1 - t) ** 3, { dip: m.dip });
      if (m.dip) shared.uHaze.value = 0.9 * smooth(clamp((t - 0.66) / 0.34, 0, 1));
      apply();
      if (t >= 1) { move = null; m.after?.(true); }
    }
    if (dirty) { dirty = false; renderer.render(scene, camera); if (isReady) layLabels(); }
    if (move && !raf) raf = requestAnimationFrame(frame);
  }

  // ---------- labels ----------
  const pen = document.createElement('canvas').getContext('2d');
  const pool = new Map(), v3 = new THREE.Vector3();
  let withHeights = true;
  const widths = new Map();
  function labelWidth(r) {
    if (!widths.has(r.id)) {
      const css = getComputedStyle(document.documentElement);
      pen.font = `600 13px ${css.getPropertyValue('--font-text')}`;
      let w = pen.measureText(r.name).width + 24;
      if (withHeights) { pen.font = `500 12px ${css.getPropertyValue('--font-mono')}`; w += pen.measureText(heightWords(r)).width + 9; }
      widths.set(r.id, Math.ceil(w));
    }
    return widths.get(r.id);
  }
  const heightWords = (r) => `${Math.round(r.heightM).toLocaleString('en-GB')} m`;
  function screen(i) {
    v3.set(dotPos[i * 3], dotPos[i * 3 + 1], dotPos[i * 3 + 2]).project(camera);
    return [(v3.x * 0.5 + 0.5) * width, (-v3.y * 0.5 + 0.5) * height];
  }
  function onScreen() {
    const cam = camera.position.toArray(), out = [];
    rows.forEach((r, i) => {
      if (!overHorizon(units[i], cam)) return;
      const [x, y] = screen(i);
      // A dot under a panel gets no label beside the panel.
      if (r.id !== selected && blocked.some((b) => x > b[0] && x < b[2] && y > b[1] && y < b[3])) return;
      if (x > -20 && y > -20 && x < width + 20 && y < height + 20) out.push({ id: r.id, x, y, rank: r.rank, w: labelWidth(r), row: r });
    });
    return out;
  }
  function layLabels() {
    const used = new Set();
    lines.replaceChildren();
    last = flying ? { groups: [], labels: [], rest: [] } : layoutLabels(onScreen(), {
      width, height, blocked, rowH: ROW_H,
      mergePx: pose.distKm < 800 ? 64 : 30, // close up, neighbours are listed together in one column
      selectedId: selected, max: width < 500 ? 14 : 32,
      open: (ids) => ids.length <= 6 && (ids.includes(selected) || pose.distKm < 800),
    });
    for (const l of last.labels) {
      const key = l.kind === 'group' ? `g:${l.id}` : l.id;
      used.add(key);
      let n = pool.get(key);
      const r = rows.find((q) => q.id === l.id);
      if (!n) {
        n = el('button', { type: 'button', class: 'globe-label', tabindex: '-1' }, el('span', { class: 'globe-label__plate' },
          el('span', { class: 'globe-label__name' }, r.name), withHeights && el('span', { class: 'globe-label__m' }, heightWords(r)), l.kind === 'group' && el('span', { class: 'globe-label__plus' })));
        n.addEventListener('click', () => { const now = last.labels.find((q) => pool.get(q.kind === 'group' ? `g:${q.id}` : q.id) === n); if (!now) return; if (now.ids.length > 1) spread(now.ids); else onPick(now.id); });
        n.addEventListener('pointerenter', () => hover(l.id));
        n.addEventListener('pointerleave', () => hover(null));
        pool.set(key, n);
        labels.append(n);
      }
      if (l.kind === 'group') { const p = n.querySelector('.globe-label__plus'); p.textContent = `+${l.ids.length - 1}`; n.title = `${r.name} and ${l.ids.length - 1} more close by. Press to move closer.`; }
      n.dataset.kind = l.kind;
      n.dataset.ids = l.ids.join(' ');
      n.classList.toggle('is-selected', l.ids.length === 1 && l.id === selected);
      n.style.transform = `translate(${Math.round(l.box[0])}px, ${Math.round(l.box[1])}px)`;
      n.style.width = `${l.box[2] - l.box[0]}px`;
      n.style.height = `${l.box[3] - l.box[1]}px`;
      if (l.stem) for (const cls of ['globe__line globe__line--under', 'globe__line']) lines.append(svg('line', { class: cls, x1: l.stem[0].toFixed(1), y1: l.stem[1].toFixed(1), x2: l.stem[2].toFixed(1), y2: l.stem[3].toFixed(1) }));
      if (l.from) {
        const y = (l.box[1] + l.box[3]) / 2, x = l.left ? l.box[2] : l.box[0], bend = x + (l.left ? 12 : -12);
        for (const cls of ['globe__line globe__line--under', 'globe__line']) lines.append(svg('polyline', { class: cls, points: `${l.from[0].toFixed(1)},${l.from[1].toFixed(1)} ${bend},${y} ${x},${y}` }));
      }
    }
    for (const [key, n] of pool) if (!used.has(key)) { n.remove(); pool.delete(key); }
  }

  let kindOf = () => 1, hovered = null;
  function paintKinds() {
    rows.forEach((r, i) => { dotKind[i] = r.id === selected || r.id === hovered ? 2 : kindOf(r); });
    dotGeo.attributes.aKind.needsUpdate = true;
    // Later ones are drawn over earlier ones: the lowest first, then up to the highest, the chosen last.
    const order = rows.map((_, i) => i).sort((a, b) => (dotKind[a] > 1.5) - (dotKind[b] > 1.5) || rows[b].rank - rows[a].rank);
    dotGeo.setIndex(order);
    requestRender();
  }
  function hover(id) { if (id === hovered) return; hovered = id; paintKinds(); }

  const byIds = (ids) => rows.filter((r) => ids.includes(r.id));
  /** Moves closer to peaks that share a label, until each can have its own. */
  function spread(ids) {
    const rs = byIds(ids);
    touched = true;
    glide({ ...pose, lat: rs.reduce((s, r) => s + r.lat, 0) / rs.length, lon: rs.reduce((s, r) => s + r.lon, 0) / rs.length, distKm: Math.max(420, Math.min(600, pose.distKm * 0.5)), pitchDeg: 44 });
  }

  // ---------- input ----------
  const kmPerPx = () => 2 * pose.distKm * Math.tan(VIEW.fovDeg * DEG / 2) / height;
  const nudge = (next) => { move = null; touched = true; pose = next; apply(); };
  const zoom = (f) => nudge({ ...pose, distKm: clamp(pose.distKm * f, VIEW.nearKm, VIEW.farKm) });
  const drag = (dx, dy) => { const k = Math.min(kmPerPx(), 12); nudge(slide(pose, -dx * k, dy * k / Math.max(0.5, Math.sin(pose.pitchDeg * DEG)))); };
  const turn = (dx, dy) => nudge({ ...pose, bearingDeg: pose.bearingDeg - dx * 0.3, pitchDeg: clamp(pose.pitchDeg + dy * 0.25, VIEW.minPitch, VIEW.maxPitch) });
  const fingers = new Map();
  let hold = null;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture?.(e.pointerId);
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    hold = { x: e.clientX, y: e.clientY, moved: false, turn: e.shiftKey || e.button === 2, gap: null };
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = fingers.get(e.pointerId);
    if (!p || !hold) { if (e.pointerType === 'mouse') { const id = nearest(e, 14); canvas.style.cursor = id ? 'pointer' : ''; hover(id); } return; }
    const dx = e.clientX - p[0], dy = e.clientY - p[1];
    p[0] = e.clientX; p[1] = e.clientY;
    if (Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 5) hold.moved = true;
    if (!hold.moved) return;
    if (fingers.size > 1) {
      const [a, b] = [...fingers.values()], gap = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (hold.gap) zoom(hold.gap / Math.max(1, gap));
      hold.gap = gap;
      drag(dx / 2, dy / 2);
    } else if (hold.turn) turn(dx, dy); else drag(dx, dy);
  });
  const up = (e) => {
    fingers.delete(e.pointerId);
    if (hold && !hold.moved && e.type === 'pointerup') { const id = nearest(e, e.pointerType === 'mouse' ? 14 : 22); if (id) onPick(id); }
    if (!fingers.size) hold = null; else if (hold) hold.gap = null;
  };
  canvas.addEventListener('pointerleave', () => hover(null));
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  root.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(clamp(e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0014), -0.6, 0.6))); }, { passive: false });
  canvas.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const s = 60, k = { ArrowLeft: () => drag(s, 0), ArrowRight: () => drag(-s, 0), ArrowUp: () => drag(0, s), ArrowDown: () => drag(0, -s), '+': () => zoom(0.8), '=': () => zoom(0.8), '-': () => zoom(1.25), _: () => zoom(1.25), Home: reset, 0: reset }[e.key];
    if (!k) return;
    k();
    e.preventDefault();
  });
  // The highest dot under the pointer. Dots without a label are pressed this way.
  function nearest(e, reach) {
    if (!isReady) return null;
    const o = canvas.getBoundingClientRect(), x = e.clientX - o.left, y = e.clientY - o.top;
    let best = null;
    for (const p of onScreen()) { const d = Math.hypot(p.x - x, p.y - y); if (d <= reach && (!best || d < best.d - 2 || (d < best.d + 2 && p.rank < best.rank))) best = { d, id: p.id, rank: p.rank }; }
    return best?.id ?? null;
  }
  function reset() { touched = false; glide(goHome()); }

  function resize() {
    const w = Math.max(1, Math.round(root.clientWidth)), h = Math.max(1, Math.round(root.clientHeight));
    if (w === width && h === height) return;
    width = w; height = h;
    const heights = w >= 760;
    if (heights !== withHeights) { withHeights = heights; widths.clear(); for (const n of pool.values()) n.remove(); pool.clear(); }
    renderer.setSize(w, h, false);
    lines.setAttribute('viewBox', `0 0 ${w} ${h}`);
    if (!touched && !flying) { move = null; pose = goHome(); }
    apply();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(root);
  resize();
  document.fonts?.ready.then(() => { widths.clear(); if (!dead) requestRender(); });
  // A shader or a picture that cannot be used must not leave a hole: the caller shows the list alone.
  const ready = build();

  return {
    root, canvas, ready,
    /** Panels lying over the picture, as elements: the globe is centred in what they leave free. */
    setFurniture(elements) {
      const o = root.getBoundingClientRect();
      const next = elements.filter((e) => e?.isConnected && !e.hidden).map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.height).map((r) => [r.left - o.left, r.top - o.top, r.right - o.left, r.bottom - o.top].map(Math.round));
      if (JSON.stringify(next) === JSON.stringify(blocked)) return;
      blocked = next;
      if (!touched && !flying && !selected) { move = null; pose = goHome(); }
      if (!flying) apply();
    },
    setKinds(fn) { kindOf = fn; paintKinds(); },
    /** The peak whose row or label is under the pointer: its dot is drawn as the chosen one's is. */
    hover,
    select(id) {
      selected = id;
      paintKinds();
      const r = rows.find((q) => q.id === id);
      if (r) { touched = true; glide({ ...pose, lat: r.lat, lon: r.lon, distKm: Math.min(pose.distKm, 740), pitchDeg: 40, bearingDeg: pose.bearingDeg }); }
      requestRender();
    },
    zoom, reset,
    /** The flight down to a mountain. Resolves when it is over; skip() ends it at once. */
    fly(id) {
      const r = rows.find((q) => q.id === id);
      flying = true;
      blocked = [];
      let done;
      const over = new Promise((res) => { done = res; });
      const to = { lat: r.lat, lon: r.lon, distKm: VIEW.minKm, pitchDeg: 30, bearingDeg: pose.bearingDeg };
      dotMat.uniforms.uFade.value = 0;
      glide(to, { ms: FLIGHT_MS, dip: true, after: done });
      return { over, skip() { if (move) { const m = move; move = null; m.after?.(true); } } };
    },
    get state() { return { pose: { ...pose }, ready: isReady, moving: Boolean(move), selected, width, height, labels: last.labels, rest: last.rest, groups: last.groups.length, software: support.software }; },
    render: requestRender,
    /** Where the dots are now, for the browser checks. */
    screenPoints: () => rows.map((r, i) => { const [x, y] = screen(i); return { id: r.id, x, y }; }),
    dispose() {
      dead = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      for (const d of trash) d.dispose();
      renderer.dispose();
      renderer.forceContextLoss?.();
      root.remove();
    },
  };
}

/**
 * The opening pose: the arc of the 8,000 m peaks across the free part of the picture, with room for
 * its labels and the curve of the Earth above it.
 */
export function highAsia({ width, height, clear, rows = [] }) {
  const k = clear ?? { l: 0, r: width, t: 0, b: height }, w = k.r - k.l, h = k.b - k.t;
  const tall = h > w * 0.9, phone = width < 760;
  const from = { lat: 31.5, lon: 81.5, distKm: 2600, pitchDeg: tall ? 42 : 41, bearingDeg: tall ? -15 : 3 };
  const points = rows.filter((r) => r.built);
  if (!points.length || w < 60) return from;
  const label = phone ? 84 : 200;
  return fitPose(from, points, {
    width, height, clear: k,
    box: tall ? { l: k.l + 40, r: k.r - (phone ? 56 : label), t: k.t + h * 0.30, b: k.b - (phone ? 66 : 110) }
      : { l: k.l + w * 0.11, r: k.r - Math.max(label, w * 0.16), t: k.t + h * 0.38, b: k.b - h * 0.14 },
  });
}
