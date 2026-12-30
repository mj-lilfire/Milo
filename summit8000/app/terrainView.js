// 3D terrain view: heightfield mesh at true vertical scale, rock and snow shaded from slope
// and altitude, sun with cast shadows, the route line draped on the ground, and HTML labels
// that follow the camera. Camera controls are written here (three.js is vendored without addons).
//
// Frames: the public API takes the local frame of core/terrain.js (xKm east, yKm north, metres
// up). Inside, three's y-up frame is used in kilometres: X = east, Y = up, Z = -north.

import * as THREE from '../../vendor/three-0.160.1.module.min.js';
import { toMeshData, lineOfSight, meshStepFor, meshSpacingNote, normalTextureSize, NORMAL_TEX_MAX, terrainWording, flagsFor, FLAGS as TERRAIN_FLAGS } from '../core/terrain.js';
import { routePlacement, placementNotes, waypointStatusLine, OSM_CREDIT, NO_MAPPED_LINE, STRAIGHT_LINK_LABEL } from '../core/routes.js';
import { webglAvailable } from './webgl.js';
import { openingCamera, freeFrame, routeInView as routeInViewOf } from './camera.js';
import { CONTROLS_HELP, summitHeightNote } from './ui.js';

const DEG = Math.PI / 180;
const LOOK_LINE_FADE_KM = 0.15; // route line is faded out within this distance of the eye in stand-here
const ROUTE_LIFT_KM = 0.006; // keeps the line and markers clear of the simplified mesh
const EYE_HEIGHT_KM = 0.0017;
const MIN_CLEARANCE_KM = 0.02;
const LABEL_DOT_PX = 22; // a waypoint dot sits this far in from the left edge and from the top of its label button
const SHADOW_SIZE = 512;
const HAZARD_SIZE = 512;

const COLOURS = {
  bg: '#0A0D10', accent: '#FFA23A', weather: '#7FD6FF', alert: '#FF7A5C', positive: '#6BE3B5',
};

export { CONTROLS_HELP };

const TERRAIN_VERT = /* glsl */`
varying vec3 vPos;
varying vec2 vUv;
void main() {
  vPos = position;
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const TERRAIN_FRAG = /* glsl */`
precision highp float;
uniform sampler2D uNormalMap;
uniform sampler2D uShadow;
uniform sampler2D uHazard;
uniform float uHazardOn;
uniform float uPx; // device pixels per CSS pixel
uniform vec2 uNormalTexel; // (size - 1) / size and 0.5 / size: grid nodes sit on texel centres
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uSkyCol;
uniform vec3 uFogCol;
uniform float uFogDensity;
uniform vec3 uCam;
uniform float uSnowLineKm;
varying vec3 vPos;
varying vec2 vUv;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  return 0.5 * noise(p) + 0.25 * noise(p * 2.03 + 7.1) + 0.125 * noise(p * 4.01 + 3.7) + 0.0625 * noise(p * 8.1 + 1.3);
}

// Hazard cells: colour, and in alpha how serious the type of ground is (0 = no cell). The outline
// has the limits the Unreal viewer uses: solid from 0.8, dashed from 0.5, dotted below.
const float HAZARD_CELLS = ${HAZARD_SIZE}.0;
float hazardBand(float level) { return level <= 0.0 ? -1.0 : level > 0.798 ? 2.0 : level > 0.498 ? 1.0 : 0.0; }
// One side of a cell. px: distance to it; along: position along it in cells; perPx: cells per pixel along it.
float hazardEdge(vec2 next, float band, float px, float along, float perPx) {
  if (hazardBand(texture2D(uHazard, (next + 0.5) / HAZARD_CELLS).a) == band) return 0.0;
  float on = 1.0;
  if (band < 1.5) {
    // The step doubles or halves with distance, so marks keep their size and do not swim.
    float period = exp2(floor(log2((band > 0.5 ? 13.0 : 5.5) * perPx) + 0.5));
    on = step(fract(along / period), band > 0.5 ? 0.62 : 0.5);
  }
  return on * (1.0 - smoothstep(1.3, 2.3, px));
}

void main() {
  vec3 n = normalize(texture2D(uNormalMap, vUv * uNormalTexel.x + uNormalTexel.y).xyz * 2.0 - 1.0);
  float slope = degrees(acos(clamp(n.y, 0.0, 1.0)));
  float alt = vPos.y;
  float nz = fbm(vPos.xz * 5.0);
  float fine = fbm(vPos.xz * 23.0 + 11.0);

  // Snow lies where the ground is gentle enough to hold it; the limit rises with altitude
  // and is broken up by noise. This is a generated impression, not observed snow cover.
  float hold = mix(31.0, 50.0, smoothstep(uSnowLineKm, uSnowLineKm + 2.6, alt)) + (nz - 0.47) * 13.0 + (fine - 0.47) * 20.0;
  float above = smoothstep(uSnowLineKm - 0.4, uSnowLineKm + 0.3, alt + (nz - 0.5) * 0.7);
  float snow = (1.0 - smoothstep(hold - 2.5, hold + 2.5, slope)) * above;

  vec3 rock = mix(vec3(0.125, 0.098, 0.075), vec3(0.235, 0.19, 0.15), fine);
  rock *= mix(0.8, 1.12, noise(vec2(alt * 38.0 + nz * 2.0, dot(vPos.xz, vec2(0.6, 0.8)) * 2.0)));
  vec3 scree = mix(vec3(0.16, 0.15, 0.14), vec3(0.26, 0.24, 0.22), fine);
  rock = mix(scree, rock, smoothstep(22.0, 38.0, slope));
  vec3 albedo = mix(rock, vec3(0.86, 0.89, 0.93), snow);

  float lit = texture2D(uShadow, vUv).r;
  float ndl = max(dot(n, uSunDir), 0.0) * lit;
  vec3 light = uSunCol * ndl + uSkyCol * (0.5 + 0.5 * n.y);
  // light bounced off sunlit snow keeps shaded faces from going flat
  light += uSunCol * 0.06 * snow * (1.0 - ndl);
  vec3 col = 1.0 - exp(-albedo * light * 1.35);

  if (uHazardOn > 0.5) {
    vec4 hz = texture2D(uHazard, vUv);
    vec2 q = vUv * HAZARD_CELLS, cell = floor(q), f = q - cell;
    vec2 perPx = max(vec2(length(vec2(dFdx(q.x), dFdy(q.x))), length(vec2(dFdx(q.y), dFdy(q.y)))) * uPx, vec2(1e-5));
    if (hz.a > 0.0) {
      // A flat fill, and an outline so that the class does not rest on colour alone.
      float band = hazardBand(hz.a), line = 0.0;
      line = max(line, hazardEdge(cell - vec2(1.0, 0.0), band, f.x / perPx.x, q.y, perPx.y));
      line = max(line, hazardEdge(cell + vec2(1.0, 0.0), band, (1.0 - f.x) / perPx.x, q.y, perPx.y));
      line = max(line, hazardEdge(cell - vec2(0.0, 1.0), band, f.y / perPx.y, q.x, perPx.x));
      line = max(line, hazardEdge(cell + vec2(0.0, 1.0), band, (1.0 - f.y) / perPx.y, q.x, perPx.x));
      col = mix(col, hz.rgb * hz.rgb, max(0.34, line));
    }
  }

  float d = distance(vPos, uCam);
  col = mix(col, uFogCol, 1.0 - exp(-d * uFogDensity));
  gl_FragColor = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}`;

const SKY_VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;

const SKY_FRAG = /* glsl */`
precision highp float;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float t = pow(clamp(d.y * 1.15 + 0.05, 0.0, 1.0), 0.55);
  vec3 col = mix(uHorizon, uZenith, t);
  // Under the horizon there is only ground this tile does not hold: a dull blue-grey haze, not more sky.
  col = mix(col, vec3(dot(uHorizon, vec3(0.34))) * vec3(0.50, 0.60, 0.72), smoothstep(-0.05, -0.32, d.y));
  float s = max(dot(d, uSunDir), 0.0);
  col += uSunCol * (0.02 * pow(s, 8.0) + 0.25 * pow(s, 600.0));
  gl_FragColor = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}`;

// Screen-space wide line: each point is doubled and pushed sideways in clip space.
const LINE_VERT = /* glsl */`
attribute vec3 prevP;
attribute vec3 nextP;
attribute float side;
attribute float along;
uniform vec2 uRes;
uniform float uWidth;
uniform float uBias;
varying float vDist;
varying float vAlong;
// Screen direction of the segment a->b. An end behind the camera is first moved along the
// segment to just in front of it; dividing by a negative w would mirror the direction.
vec2 segDir(vec4 a, vec4 b) {
  const float e = 1e-4;
  if (a.w < e && b.w < e) return vec2(0.0);
  if (a.w < e) a = mix(b, a, (b.w - e) / (b.w - a.w));
  if (b.w < e) b = mix(a, b, (a.w - e) / (a.w - b.w));
  vec2 d = (b.xy / b.w - a.xy / a.w) * uRes;
  return dot(d, d) > 1e-10 ? normalize(d) : vec2(0.0);
}
void main() {
  mat4 m = projectionMatrix * modelViewMatrix;
  vec4 c = m * vec4(position, 1.0);
  vec4 p = m * vec4(prevP, 1.0);
  vec4 q = m * vec4(nextP, 1.0);
  vec2 dir = segDir(p, c) + segDir(c, q);
  dir = dot(dir, dir) > 1e-8 ? normalize(dir) : vec2(1.0, 0.0);
  c.xy += vec2(-dir.y, dir.x) * side * uWidth / uRes * c.w;
  // Pull the depth toward the camera by a fraction of the distance, so the line is not
  // swallowed by the surface it lies on.
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vDist = length(mv.xyz);
  vAlong = along;
  mv.xyz *= 1.0 - uBias;
  vec4 cb = projectionMatrix * mv;
  c.z = cb.z / cb.w * c.w;
  gl_Position = c;
}`;

const LINE_FRAG = /* glsl */`
precision highp float;
uniform vec3 uColor;
uniform float uOpacity;
uniform float uNearFade;
uniform float uDash;
varying float vDist;
varying float vAlong;
void main() {
  // uDash: length of one dash and its gap, in kilometres along the line; 0 is a solid line.
  if (uDash > 0.0 && fract(vAlong / uDash) > 0.55) discard;
  // At eye level the lifted line passes over the camera; fade the stretch nearest the eye.
  float a = uNearFade > 0.0 ? smoothstep(uNearFade * 0.3, uNearFade, vDist) : 1.0;
  gl_FragColor = vec4(uColor, uOpacity * a);
}`;

function prefersReducedMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const shortName = (name) => String(name ?? '').replace(/\s*\(.*\)\s*$/, '');
const fmtM = (v) => Math.round(v).toLocaleString('en-GB');
function altText(w) {
  const lo = w.altMinM ?? w.altM, hi = w.altMaxM ?? w.altM;
  return Math.round(lo) === Math.round(hi) ? `${fmtM(w.altM)} m` : `${fmtM(lo)}\u2013${fmtM(hi)} m`;
}

function h(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

const NORMAL_TEX_MAX_SOFTWARE = 1024;

// Normals of the grid packed into a texture, so shading keeps the grid's detail while the mesh
// itself is decimated. Up to the cap one texel is one node; above it, each texel takes the
// normal at the node nearest to it.
function buildNormalTexture(terrain, cap = NORMAL_TEX_MAX) {
  const { cols, rows, data, elevScale } = terrain;
  const tw = normalTextureSize(cols, cap), th = normalTextureSize(rows, cap);
  const px = new Uint8Array(tw * th * 4);
  const sx = 1 / (2 * terrain.cellXKm * 1000 * elevScale), sy = 1 / (2 * terrain.cellYKm * 1000 * elevScale);
  const colOf = new Int32Array(tw);
  for (let i = 0; i < tw; i++) colOf[i] = tw === cols ? i : Math.round(i * (cols - 1) / (tw - 1));
  for (let j = 0; j < th; j++) {
    const rj = th === rows ? j : Math.round(j * (rows - 1) / (th - 1));
    const r = rows - 1 - rj; // texture row 0 is the south edge (v = 0)
    const rn = Math.max(0, r - 1), rs = Math.min(rows - 1, r + 1);
    const fy = (rs - rn) === 2 ? 1 : 2;
    for (let i = 0; i < tw; i++) {
      const c = colOf[i];
      const cw = Math.max(0, c - 1), ce = Math.min(cols - 1, c + 1);
      const fx = (ce - cw) === 2 ? 1 : 2;
      const dzdx = (data[r * cols + ce] - data[r * cols + cw]) * sx * fx;
      const dzdy = (data[rn * cols + c] - data[rs * cols + c]) * sy * fy;
      const len = Math.hypot(dzdx, 1, dzdy);
      const k = (j * tw + i) * 4;
      px[k] = (-dzdx / len * 0.5 + 0.5) * 255;
      px[k + 1] = (1 / len * 0.5 + 0.5) * 255;
      px[k + 2] = (dzdy / len * 0.5 + 0.5) * 255;
      px[k + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(px, tw, th, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

// Cast shadows: from each cell march toward the sun and see whether the ground rises above
// the ray. Soft edge from how far the ground pokes through, relative to distance.
function fillShadow(terrain, px, size, azimuthDeg, elevationDeg) {
  if (!(elevationDeg > 0.5)) { px.fill(0); for (let i = 3; i < px.length; i += 4) px[i] = 255; return; }
  const { cols, rows, data, elevScale, x0Km, y1Km, cellXKm, cellYKm } = terrain;
  const dx = Math.sin(azimuthDeg * DEG), dy = Math.cos(azimuthDeg * DEG);
  const risePerKm = Math.tan(elevationDeg * DEG) * 1000;
  const maxElev = terrain.meta.maxElevM ?? 9000;
  const wKm = terrain.x1Km - x0Km, hKm = y1Km - terrain.y0Km;
  for (let j = 0; j < size; j++) {
    const y = terrain.y0Km + (j / (size - 1)) * hKm;
    for (let i = 0; i < size; i++) {
      const x = x0Km + (i / (size - 1)) * wKm;
      const c0 = Math.round((x - x0Km) / cellXKm), r0 = Math.round((y1Km - y) / cellYKm);
      const h0 = data[r0 * cols + c0] / elevScale;
      let occl = 0;
      for (let d = 0.05; d < 24; d = d * 1.1 + 0.01) {
        const ray = h0 + d * risePerKm + 6;
        if (ray > maxElev) break;
        const c = Math.round((x + dx * d - x0Km) / cellXKm), r = Math.round((y1Km - (y + dy * d)) / cellYKm);
        if (c < 0 || r < 0 || c >= cols || r >= rows) break;
        const over = (data[r * cols + c] / elevScale - ray) / (d * 28);
        if (over > occl) { occl = over; if (occl >= 1) break; }
      }
      const k = (j * size + i) * 4;
      px[k] = px[k + 1] = px[k + 2] = (1 - Math.min(1, occl)) * 255;
      px[k + 3] = 255;
    }
  }
}

function parseColour(c) {
  const col = new THREE.Color(c);
  return [Math.round(col.r * 255), Math.round(col.g * 255), Math.round(col.b * 255)];
}

// Overlay colour for a hazard cell: an explicit colour wins, otherwise the kind/class name.
function hazardColour(cell) {
  if (cell.color) return parseColour(cell.color);
  const kind = String(cell.kind ?? cell.class ?? cell.type ?? '').toLowerCase();
  if (kind.includes('runout')) return parseColour(COLOURS.accent);
  if (kind.includes('wind') || kind.includes('lee')) return parseColour(COLOURS.weather);
  return parseColour(COLOURS.alert);
}

// How serious the type of ground is, 0 to 1; it decides the outline.
function hazardLevel(cell) {
  const v = cell.level ?? cell.value ?? cell.severity;
  if (!Number.isFinite(v)) return 0.8;
  return Math.min(1, Math.max(0, v > 1 ? v / 3 : v)); // 1..3 ordinal or 0..1 share
}

function makeLine(points, { color, width, opacity, depthTest, order, bias = 0.004 }) {
  const n = points.length;
  const pos = new Float32Array(n * 6), prev = new Float32Array(n * 6), next = new Float32Array(n * 6), side = new Float32Array(n * 2), along = new Float32Array(n * 2);
  let run = 0;
  for (let i = 0; i < n; i++) {
    const p = points[i], a = points[Math.max(0, i - 1)], b = points[Math.min(n - 1, i + 1)];
    if (i > 0) run += Math.hypot(p.x - a.x, p.y - a.y, p.z - a.z);
    for (let s = 0; s < 2; s++) {
      const k = (i * 2 + s) * 3;
      along[i * 2 + s] = run;
      pos.set([p.x, p.y, p.z], k);
      prev.set([a.x, a.y, a.z], k);
      next.set([b.x, b.y, b.z], k);
      side[i * 2 + s] = s ? 1 : -1;
    }
  }
  const idx = new Uint32Array(Math.max(0, n - 1) * 6);
  for (let i = 0; i < n - 1; i++) idx.set([i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3], i * 6);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('prevP', new THREE.BufferAttribute(prev, 3));
  geo.setAttribute('nextP', new THREE.BufferAttribute(next, 3));
  geo.setAttribute('side', new THREE.BufferAttribute(side, 1));
  geo.setAttribute('along', new THREE.BufferAttribute(along, 1));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const mat = new THREE.ShaderMaterial({
    vertexShader: LINE_VERT, fragmentShader: LINE_FRAG, transparent: true, depthTest, depthWrite: false, side: THREE.DoubleSide,
    uniforms: {
      uRes: { value: new THREE.Vector2(1, 1) }, uWidth: { value: width }, uBias: { value: bias },
      uColor: { value: new THREE.Color(color).convertLinearToSRGB() } /* the shader writes it as is */, uOpacity: { value: opacity }, uNearFade: { value: 0 }, uDash: { value: 0 },
    },
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  mesh.userData.widthPx = width;
  return mesh;
}

const MARK_WORDS = {
  sourced: 'position sourced: read from a named map object or page, not surveyed',
  derived: 'derived position, an estimate worked out on a mapped line',
  unverified: 'position has no source',
};

// Points the opening pose must hold: the mapped line (thinned) and then the placed waypoints,
// lowest first, so the approach bearing still runs from the bottom of the route to its top.
function framePoints(placement) {
  if (!placement) return [];
  const pts = [];
  const m = placement.mapped?.points ?? [];
  const stride = Math.max(1, Math.ceil(m.length / 24));
  const lowAlt = placement.placed[0]?.altM ?? 0;
  for (let i = 0; i < m.length; i += stride) pts.push({ x: m[i].x, y: m[i].y, altM: lowAlt, id: null });
  if (m.length && (m.length - 1) % stride) pts.push({ x: m[m.length - 1].x, y: m[m.length - 1].y, altM: lowAlt, id: null });
  return [...pts, ...placement.placed];
}

function waypointList(waypoints, className) {
  const list = h('ul', className);
  for (const w of waypoints) {
    const li = h('li', null, waypointStatusLine(w));
    li.dataset.wp = w.id;
    li.dataset.state = w.placed ? w.mark : 'not-placed';
    list.append(li);
  }
  return list;
}

function sunColours(elevationDeg) {
  const day = Math.min(1, Math.max(0, elevationDeg / 25));
  const up = Math.min(1, Math.max(0, (elevationDeg + 4) / 8)); // 0 at night, 1 once the sun is clear of the horizon
  const lerp3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const sun = lerp3([2.6, 1.55, 0.85], [2.5, 2.4, 2.25], day).map((v) => v * Math.min(1, Math.max(0, elevationDeg / 3)));
  const sky = lerp3([0.035, 0.05, 0.085], lerp3([0.2, 0.25, 0.36], [0.26, 0.33, 0.46], day), up);
  const zenith = lerp3([0.004, 0.006, 0.012], lerp3([0.03, 0.06, 0.15], [0.035, 0.1, 0.27], day), up);
  const horizon = lerp3([0.012, 0.018, 0.03], lerp3([0.42, 0.33, 0.3], [0.33, 0.5, 0.72], day), up);
  return { sun, sky, zenith, horizon };
}

/**
 * createTerrainView(containerEl, { terrain, route, peak })
 *   terrain: createTerrain() object, or null for the schematic no-terrain state.
 * Options: step (mesh decimation, default 2, 3 under software WebGL), webgl:false forces
 * the text fallback (used in tests). sky: the opening view keeps some sky above the summit.
 */
export function createTerrainView(container, { terrain = null, route = null, peak = null, step = null, webgl = true, straightLinks = false, sky: skyAbove = false } = {}) {
  if (!container) throw new TypeError('createTerrainView: container element is required');
  const root = h('div', 'tv');
  container.append(root);

  // Which waypoints may be drawn, and along what line (core/routes.js routePlacement). A
  // waypoint whose listed position does not match the ground is in the lists and nowhere else.
  const placement = route && peak ? routePlacement(route, peak, terrain) : null;
  const allWaypoints = placement?.waypoints ?? [];
  const poly = placement?.placed ?? [];
  // What the opening pose has to hold: the placed waypoints and the mapped line.
  let framePoly = framePoints(placement), focused = false;
  const pickListeners = new Set();
  const support = webgl === false ? null : webglAvailable();

  // ---------- text fallback ----------
  if (!support) {
    root.classList.add('tv--fallback');
    const box = h('div', 'tv__fallback');
    box.setAttribute('role', 'status');
    box.append(h('h3', null, '3D view unavailable'),
      h('p', null, 'WebGL could not start in this browser, so the terrain cannot be drawn. Route data is listed below.'));
    if (allWaypoints.length) {
      box.append(waypointList(allWaypoints, 'tv__fallback-list'), h('p', 'tv__fallback-note', 'Listed altitudes are the route data\'s figures.'));
      for (const t of placementNotes(placement)) box.append(h('p', 'tv__fallback-note', t));
    }
    const members = h('ul', 'tv__fallback-list');
    box.append(members);
    root.append(box);
    const noop = () => {};
    return {
      webgl: false, placement,
      setLayers: noop, setHazardCells: noop, setCamera: noop, setSun: noop, setWind: noop, flyTo: noop, resize: noop, setFurniture: noop, setFocus: noop,
      setPose: noop, setFlight: noop, setImportedTrack: noop, onUserMove: () => noop, drawn: () => ({}),
      setMarkers(markers) {
        members.replaceChildren(...(markers || []).map((m) => h('li', null,
          `${m.title ?? m.label ?? m.id}${Number.isFinite(m.altM) ? ` \u00b7 ${fmtM(m.altM)} m` : ''}${m.estimated ? ' (estimated position)' : ''}`)));
      },
      onPick(fn) { pickListeners.add(fn); return () => pickListeners.delete(fn); },
      pickAt: () => null,
      dispose() { pickListeners.clear(); root.remove(); },
    };
  }

  // ---------- scene ----------
  const canvas = h('canvas', 'tv__canvas');
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `3D ${terrain ? 'terrain' : 'schematic'} view${peak ? ` of ${peak.name}` : ''}${route ? `, ${route.name}` : ''}. ${CONTROLS_HELP}`);
  const overlay = h('div', 'tv__labels');
  root.append(canvas, overlay);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  const pixelRatio = support.software ? 1 : Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.setClearColor(COLOURS.bg, 1);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.01, 200);
  const disposables = [];

  const baseAltKm = poly.length ? Math.min(...poly.map((p) => p.altM)) / 1000 - 0.15 : 0;
  const groundKm = (x, z) => {
    if (!terrain) return baseAltKm;
    const e = terrain.elevationAt(x, -z);
    return Number.isFinite(e) ? e / 1000 : NaN;
  };
  // World position for a local-frame point, draped on the terrain where it exists.
  const worldAt = (xKm, yKm, altM, lift = ROUTE_LIFT_KM) => {
    const g = terrain ? terrain.elevationAt(xKm, yKm) : NaN;
    const y = Number.isFinite(g) ? g / 1000 : (Number.isFinite(altM) ? altM / 1000 : baseAltKm);
    return new THREE.Vector3(xKm, y + lift, -yKm);
  };

  const sunDir = new THREE.Vector3();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(100, 24, 12), new THREE.ShaderMaterial({
    vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, depthTest: false,
    uniforms: { uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uSunDir: { value: sunDir }, uSunCol: { value: new THREE.Color() } },
  }));
  sky.renderOrder = -10;
  sky.visible = Boolean(terrain); // the schematic state keeps the plain app background
  sky.frustumCulled = false;
  scene.add(sky);
  disposables.push(sky.geometry, sky.material);

  let drawnMeshStep = null;
  let terrainMat = null, shadowTex = null, shadowPx = null, hazardTex = null, hazardPx = null;
  if (terrain) {
    // The step grows with the grid, so a finer file is drawn with about as many triangles as a
    // 1,152-node one (663,552 at step 2); the normal texture carries the detail between them.
    const t0 = performance.now();
    const meshStep = step ?? meshStepFor(terrain, support.software ? 3 : 2);
    const md = toMeshData(terrain, { step: meshStep, verticalExaggeration: 1 });
    const t1 = performance.now();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(md.positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(md.normals, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(md.uvs, 2));
    geo.setIndex(new THREE.BufferAttribute(md.indices, 1));
    const texCap = Math.min(support.software ? NORMAL_TEX_MAX_SOFTWARE : NORMAL_TEX_MAX, renderer.capabilities?.maxTextureSize ?? NORMAL_TEX_MAX);
    const normalTex = buildNormalTexture(terrain, texCap);
    const normalSize = normalTex.image.width;
    // Read by the browser tests and useful when a peak is slow to open.
    root.dataset.meshStep = String(meshStep);
    drawnMeshStep = meshStep;
    root.dataset.meshTriangles = String(md.indices.length / 3);
    root.dataset.normalTexture = String(normalSize);
    root.dataset.gridNodes = String(terrain.cols);
    root.dataset.softwareWebgl = String(Boolean(support.software));
    root.dataset.meshMs = String(Math.round(t1 - t0));
    root.dataset.normalMs = String(Math.round(performance.now() - t1));
    shadowPx = new Uint8Array(SHADOW_SIZE * SHADOW_SIZE * 4);
    shadowTex = new THREE.DataTexture(shadowPx, SHADOW_SIZE, SHADOW_SIZE, THREE.RGBAFormat);
    shadowTex.magFilter = shadowTex.minFilter = THREE.LinearFilter;
    hazardPx = new Uint8Array(HAZARD_SIZE * HAZARD_SIZE * 4);
    hazardTex = new THREE.DataTexture(hazardPx, HAZARD_SIZE, HAZARD_SIZE, THREE.RGBAFormat);
    hazardTex.magFilter = hazardTex.minFilter = THREE.NearestFilter;
    hazardTex.needsUpdate = true;
    // Rough snowline for the generated snow cover: 2.9 km below the top of the terrain,
    // which puts it near 5,800 m on the Everest tile. An impression, not an observation.
    const snowLineKm = ((terrain.meta.maxElevM ?? 8500) - 2900) / 1000;
    terrainMat = new THREE.ShaderMaterial({
      vertexShader: TERRAIN_VERT, fragmentShader: TERRAIN_FRAG,
      uniforms: {
        uNormalMap: { value: normalTex }, uShadow: { value: shadowTex }, uHazard: { value: hazardTex }, uHazardOn: { value: 0 }, uPx: { value: pixelRatio },
        uNormalTexel: { value: new THREE.Vector2((normalSize - 1) / normalSize, 0.5 / normalSize) }, // tiles are square, of any size
        uSunDir: { value: sunDir }, uSunCol: { value: new THREE.Color() }, uSkyCol: { value: new THREE.Color() },
        uFogCol: { value: new THREE.Color() }, uFogDensity: { value: 0.016 }, uCam: { value: camera.position },
        uSnowLineKm: { value: snowLineKm },
      },
    });
    const mesh = new THREE.Mesh(geo, terrainMat);
    mesh.frustumCulled = false;
    scene.add(mesh);
    disposables.push(geo, terrainMat, normalTex, shadowTex, hazardTex);
  } else if (poly.length) {
    // Schematic state: a reference grid at the lowest waypoint and a stem under each waypoint.
    const xs = poly.map((p) => p.x), ys = poly.map((p) => p.y);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const half = Math.max(2, Math.ceil(Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2 + 1));
    const pts = [];
    for (let k = -half; k <= half; k++) {
      pts.push(cx + k, baseAltKm, -(cy - half), cx + k, baseAltKm, -(cy + half), cx - half, baseAltKm, -(cy + k), cx + half, baseAltKm, -(cy + k));
    }
    for (const p of poly) pts.push(p.x, baseAltKm, -p.y, p.x, p.altM / 1000, -p.y);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
    const mat = new THREE.LineBasicMaterial({ color: 0x4a5a68 });
    scene.add(new THREE.LineSegments(geo, mat));
    disposables.push(geo, mat);
  }

  // ---------- route line ----------
  const routeGroup = new THREE.Group();
  scene.add(routeGroup);
  const lineMeshes = [], routeSamples = [];
  // Draped on the terrain: a long straight stretch is given extra points so it follows the
  // ground. The stored vertices of a mapped line are all kept; none is moved or dropped.
  const drape = (pts, stepKm = 0.06) => {
    const dense = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const n = terrain ? Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / stepKm)) : 1;
      for (let k = i === 0 ? 0 : 1; k <= n; k++) {
        const t = k / n;
        const alt = Number.isFinite(a.altM) && Number.isFinite(b.altM) ? a.altM + (b.altM - a.altM) * t : NaN;
        dense.push(worldAt(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, alt));
      }
    }
    return dense;
  };
  const addLine = (pts, { wide = false, dashed = false } = {}) => {
    if (pts.length < 2) return;
    const dense = drape(pts);
    for (let i = 0; i < dense.length; i += Math.max(1, Math.round(dense.length / 160))) routeSamples.push(dense[i]);
    const made = [
      // faint pass without depth test: shows where the line runs behind terrain
      makeLine(dense, { color: COLOURS.accent, width: 2, opacity: terrain ? 0.3 : 0, depthTest: false, order: 5 }),
      makeLine(dense, { color: COLOURS.bg, width: wide ? 8 : 6, opacity: 0.75, depthTest: true, order: 6 }),
      makeLine(dense, { color: COLOURS.accent, width: wide ? 4 : 2.5, opacity: 1, depthTest: true, order: 7, bias: 0.005 }),
    ];
    for (const m of made) { m.userData.dashed = dashed; lineMeshes.push(m); routeGroup.add(m); disposables.push(m.geometry, m.material); }
  };
  // A track from a file of the user's own (app/gpx.js): white dashes on a dark line, never mistaken for the route.
  const importGroup = new THREE.Group();
  scene.add(importGroup);
  function setImportedTrack(segments, label = '') {
    for (const m of [...importGroup.children]) { importGroup.remove(m); m.geometry.dispose(); m.material.dispose(); lineMeshes.splice(lineMeshes.indexOf(m), 1); }
    items.get('im:0')?.el.remove(); items.delete('im:0');
    root.dataset.importedTrack = String(segments?.length ?? 0);
    if (segments?.length) {
      const km = segments.reduce((a, g) => a + g.reduce((b, p, i) => b + (i ? Math.hypot(p.x - g[i - 1].x, p.y - g[i - 1].y) : 0), 0), 0);
      const step = Math.max(0.06, km / 20000); // however wild the track, no more than about this many points on the ground
      for (const g of segments) {
        const dense = drape(g, step);
        for (const m of [makeLine(dense, { color: COLOURS.bg, width: 6, opacity: 0.85, depthTest: true, order: 8 }), makeLine(dense, { color: '#F4F7FA', width: 3, opacity: 1, depthTest: true, order: 9, bias: 0.005 })]) {
          m.userData.dashed = m.renderOrder === 9; lineMeshes.push(m); importGroup.add(m);
        }
      }
      const g = segments.reduce((a, b) => (b.length > a.length ? b : a)), p = g[Math.floor(g.length / 2)], tag = h('span', 'tv-link', label);
      overlay.append(tag);
      items.set('im:0', { el: tag, pos: worldAt(p.x, p.y, NaN), priority: 0.6, kind: 'link', id: 'im', occluded: false });
    }
    lineSize(width * pixelRatio, height * pixelRatio, pixelRatio);
    cameraChanged();
  }
  // The mapped line, whole, as stored (solid), and any stretch worked out from a derived
  // position (dashed). Straight links between camps are not the route: only a view that asks for
  // them (Plan) gets them, dashed and labelled. Everywhere else there is a gap.
  const links = straightLinks ? placement?.straightLinks ?? [] : [];
  if (placement) {
    for (const l of links) addLine(l.points, { dashed: true });
    for (const l of placement.lines) addLine(l.points, { wide: l.kind === 'mapped', dashed: l.kind !== 'mapped' });
    // Read by the browser checks. routeLegs: one letter per leg, base to summit (m mapped, c
    // straight, g gap), which is what figures are measured along and not what is drawn.
    root.dataset.routeLegs = placement.legs.map((l) => l.kind[0]).join('');
    root.dataset.routeLine = placement.mapped ? 'mapped' : 'none';
    root.dataset.straightLinks = String(links.length);
    root.dataset.waypointsPlaced = String(placement.counts.total - placement.counts.notPlaced);
    root.dataset.waypointsNotPlaced = String(placement.counts.notPlaced);
  }

  // ---------- HTML overlay items ----------
  const items = new Map(); // key -> { el, pos, priority, kind, id, textW }
  let layers = { route: true, tracks: true, hazards: false, wind: false, camps: true };

  const emitPick = (detail) => { for (const fn of [...pickListeners]) fn(detail); };

  const PRIORITY = { summit: 0, basecamp: 1, camp: 1, feature: 3 };
  const MARKER_PRIORITY = 2, MARKER_CLASH_PX = 26, MARKER_FAN_PX = 30, MARKER_LIFT_PX = 38, MARKER_INSET_PX = 16;
  for (const w of poly) {
    // Sourced: a solid dot (the style sheet's rule for it is still named tv-wp--verified). Derived: a dotted double ring and the word "derived". Unverified
    // but consistent with the ground: the dashed ring, as before.
    const btn = h('button', `tv-wp tv-wp--${w.kind} tv-wp--${w.mark}${w.mark === 'sourced' ? ' tv-wp--verified' : ''}`);
    btn.type = 'button';
    btn.dataset.wp = w.id;
    btn.dataset.mark = w.mark;
    const gap = `${w.lineGapText ? `. ${w.lineGapText.replace(/\.$/, '')}` : ''}${w.dispute ? `. ${w.dispute}` : w.lineGapText ? '.' : ''}`, short = w.disputeShort ?? w.lineGapShort;
    btn.title = `${shortName(w.name)}: ${MARK_WORDS[w.mark]}${gap}`;
    btn.setAttribute('aria-label', `${w.name}, ${altText(w)}, ${MARK_WORDS[w.mark]}${gap}`);
    const text = h('span', 'tv-wp__text');
    text.append(h('span', 'tv-wp__name', shortName(w.name)), h('span', 'tv-wp__alt', `${altText(w)}${w.mark === 'derived' ? ' \u00b7 derived' : ''}`));
    // Said on the picture too: without it the camp seems to be a mistake beside the line.
    if (short) { btn.classList.add('tv-wp--off'); text.append(h('span', 'tv-wp__alt tv-wp__gap', short)); }
    btn.append(h('span', 'tv-wp__dot'), text);
    // The word stays when the label text is dropped for room.
    if (w.mark === 'derived') btn.append(h('span', 'tv-wp__tag', 'derived'));
    btn.addEventListener('click', () => emitPick({ type: 'waypoint', id: w.id, xKm: w.x, yKm: w.y, altM: w.altM }));
    overlay.append(btn);
    items.set(`wp:${w.id}`, { el: btn, pos: worldAt(w.x, w.y, w.altM), priority: (w.lineGapShort && w.kind !== 'summit' ? 0.5 : PRIORITY[w.kind] ?? 3) - (w.kind === 'camp' ? w.index * 0.01 : 0) /* the highest camp first */, kind: 'waypoint', id: w.id, occluded: false });
  }

  // One label for each straight link at its middle, longest first: where two would overlap the
  // shorter one gives way. The caption says the same in words.
  [...links].sort((a, b) => b.lengthKm - a.lengthKm).forEach((l, i) => {
    const a = l.points[0], b = l.points[l.points.length - 1];
    const tag = h('span', 'tv-link', STRAIGHT_LINK_LABEL);
    overlay.append(tag);
    items.set(`ln:${i}`, { el: tag, pos: worldAt((a.x + b.x) / 2, (a.y + b.y) / 2, (a.altM + b.altM) / 2), priority: 4, kind: 'link', id: null, occluded: false });
  });

  function setMarkers(markers) {
    for (const [key, it] of items) if (it.kind === 'marker') { it.el.remove(); items.delete(key); }
    for (const m of markers || []) {
      if (!Number.isFinite(m.xKm) || !Number.isFinite(m.yKm)) continue;
      const btn = h('button', `tv-mk tv-mk--${String(m.kind ?? 'member').replace(/[^a-z0-9-]/gi, '')}${m.estimated ? ' tv-mk--estimated' : ''}`);
      btn.type = 'button';
      const name = m.title ?? m.label ?? m.id;
      btn.setAttribute('aria-label', `${name}${Number.isFinite(m.altM) ? `, ${fmtM(m.altM)} m` : ''}${m.estimated ? ', estimated position' : ''}`);
      btn.title = `${name}${m.estimated ? ' (estimated position)' : ''}`;
      btn.append(h('span', 'tv-mk__stem'), h('span', 'tv-mk__dot', String(m.label ?? '')));
      if (m.estimated) btn.append(h('span', 'tv-mk__est', 'est.'));
      btn.addEventListener('click', () => emitPick({ type: 'marker', id: m.id, xKm: m.xKm, yKm: m.yKm, altM: m.altM ?? null }));
      overlay.append(btn);
      items.set(`mk:${m.id}`, { el: btn, pos: worldAt(m.xKm, m.yKm, m.altM), priority: 2, kind: 'marker', id: m.id, occluded: false });
    }
    scheduleOcclusion();
    requestRender();
  }

  // HUD: zoom buttons, compass, wind readout, caption with the data limits.
  const hud = h('div', 'tv__hud');
  const mkBtn = (label, text, fn) => {
    const b = h('button', 'tv__btn', text);
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.title = label;
    b.addEventListener('click', fn);
    return b;
  };
  const compass = h('div', 'tv__compass');
  compass.setAttribute('aria-hidden', 'true');
  const needle = h('span', 'tv__needle', 'N');
  compass.append(needle);
  hud.append(compass, mkBtn('Zoom in', '+', () => zoomBy(0.8)), mkBtn('Zoom out', '\u2212', () => zoomBy(1.25)), mkBtn('Reset view', '\u2302', () => { userMoved(); setCamera({ preset: 'overview' }); }));
  const windBox = h('div', 'tv__wind');
  windBox.hidden = true;
  const windArrow = h('span', 'tv__wind-arrow', '\u2191');
  windArrow.setAttribute('aria-hidden', 'true');
  const windText = h('span', 'tv__wind-text');
  windBox.append(windArrow, windText);

  const caption = h('details', 'tv__caption');
  const words = terrain ? terrainWording(terrain) : null;
  const counts = placement?.counts ?? { sourced: 0, derived: 0, unverifiedDrawn: 0, notPlaced: 0, total: 0 };
  const summary = h('summary');
  // Each statement is an element of its own, so a small map can show one line of each while closed.
  const summaryText = h('span', 'tv__caption-text');
  summaryText.append(h('span', 'tv__caption-main', terrain
    ? `True vertical scale \u00b7 ${words.caption}`
    : `No terrain model for ${peak?.name ?? 'this peak'} yet \u00b7 waypoints at listed altitudes, true vertical scale`));
  if (terrain?.loadNote) {
    // Always visible: the finer file did not load and the 30 m model stands in for it.
    summaryText.append(h('span', 'tv__caption-key tv__caption-fallback', `Finer terrain not loaded \u00b7 ${words.grid} model shown instead`));
  }
  if (terrain?.gapFill?.maskNote) {
    // Always visible: the finer grid is shown without its fill mask, so the block rule is in use.
    summaryText.append(h('span', 'tv__caption-key tv__caption-fallback', 'Fill mask not loaded \u00b7 filled terrain marked by block'));
  }
  if (counts.total) {
    // Always visible, not only in the opened list: what the line is, and how sure the positions are.
    summaryText.append(h('span', 'tv__caption-key tv__caption-line', placement.mapped
      ? `Route line mapped in OpenStreetMap \u00b7 ${OSM_CREDIT}` : `${NO_MAPPED_LINE}${placement.usesOsm ? ` \u00b7 positions ${OSM_CREDIT}` : ''}`));
    if (links.length) summaryText.append(h('span', 'tv__caption-key tv__caption-links', `Dashed: ${STRAIGHT_LINK_LABEL}`));
    const key = h('span', 'tv__caption-key tv__caption-positions');
    if (counts.unverifiedDrawn) {
      const ring = h('span', 'tv__caption-ring');
      ring.setAttribute('aria-hidden', 'true');
      key.append(ring);
    }
    key.append(h('span', null, `Waypoint positions: ${[
      counts.sourced && `${counts.sourced} sourced`, counts.derived && `${counts.derived} derived`,
      counts.unverifiedDrawn && `${counts.unverifiedDrawn} unverified (dashed ring)`,
      counts.notPlaced && `${counts.notPlaced} not placed`].filter(Boolean).join(' \u00b7 ')}`));
    summaryText.append(key);
    const low = allWaypoints.find((w) => w.terrainLow);
    if (low) summaryText.append(h('span', 'tv__caption-key tv__caption-low', `Terrain model is low at the summit: ${fmtM(low.terrainM)} m, listed ${fmtM(low.altM)} m`));
  }
  summary.append(summaryText);
  caption.append(summary);
  caption.addEventListener('toggle', () => requestRender());
  const capList = h('ul');
  const capItems = terrain
    ? [
      'Rock and snow are generated from slope and altitude; they are not photographs or observed snow cover.',
      ...placementNotes(placement, { straightLinks }),
      'Labels show the route data\'s altitudes, which can differ from the terrain height under them. A waypoint more than 150 m of height off its listed range is left off the terrain and listed below, even when its position is sourced; a main summit with a cited position is drawn even where the terrain model is low there.',
      // The drawn surface is coarser than the grid; the figures are not.
      meshSpacingNote(terrain, drawnMeshStep),
      // A finer file that failed to load: the 30 m file is shown in its place, and this says so.
      terrain.loadNote ?? null,
      // What this terrain file says of itself: spacing, source, vertical shift, gap filling, allowance.
      ...flagsFor(terrain),
      // Picked by what they say, not by position: core adds flags to this list over time.
      ...TERRAIN_FLAGS.filter((f) => /^(profileAlong ascent\/descent sums)/.test(f)),
      summitHeightNote(peak, terrain, allWaypoints.at(-1)),
      `Source: ${terrain.meta.source ?? 'not stated'}.`,
      // Every credit the file carries: the NASA citation and the Copernicus attribution on a
      // finer file with filled gaps, the Copernicus attribution alone on a 30 m file.
      ...terrain.credits.map((c) => `${c.label}: ${c.text}.`),
      ...(terrain.meta.flags ?? []),
      ...(terrain.gapFillMeta?.flags ?? []).map((f) => `30 m model used for gap filling: ${f}`),
    ]
    : [
      'Only the route\'s waypoints and any mapped line are drawn, with a stem under each down to a reference grid (1 km squares) at the lowest waypoint.',
      'Waypoint positions cannot be checked against the ground without a terrain model. No slope, aspect, line-of-sight or terrain-derived hazard figures are available without one.',
      ...placementNotes(placement, { straightLinks }),
    ];
  for (const t of capItems.filter(Boolean)) capList.append(h('li', null, t));
  caption.append(capList);
  if (allWaypoints.length) {
    // Every waypoint, placed or not, with its listed altitude and how its position stands.
    const head = h('p', 'tv__wplist-head', 'Waypoints, base to summit');
    caption.append(head, waypointList(allWaypoints, 'tv__wplist'));
  }
  root.append(hud, windBox, caption);

  // ---------- camera ----------
  const state = { mode: 'orbit', target: new THREE.Vector3(), az: 0, polar: 60 * DEG, dist: 8, eye: new THREE.Vector3(), yaw: 0, pitch: 0, fov: 38 };
  let dirty = true, raf = 0, anim = null, disposed = false, width = 1, height = 1;
  let occlusionTimer = 0;
  let atOpening = false; // true until the user or a caller moves the camera off the opening pose
  let flight = null; // while a flyover moves the camera: the ids of the waypoints whose names show
  let shot = null; // while pictures are drawn at a size of their own the page's own frames wait
  const moveListeners = new Set(); // told when the user, not the program, moves the camera
  const userMoved = () => { for (const fn of [...moveListeners]) fn(); };

  function requestRender() {
    dirty = true;
    if (!raf && !disposed) raf = requestAnimationFrame(frame);
  }

  function applyCamera() {
    // Dashes keep about the same size on screen: their length follows the distance in steps of two.
    const dashKm = state.mode === 'look' ? 0.06 : 2 ** Math.round(Math.log2(Math.max(0.5, state.dist) * 0.025));
    for (const m of lineMeshes) {
      m.material.uniforms.uNearFade.value = state.mode === 'look' ? LOOK_LINE_FADE_KM : 0;
      m.material.uniforms.uDash.value = m.userData.dashed ? dashKm : 0;
    }
    if (state.mode === 'look') {
      camera.fov = state.fov;
      camera.position.copy(state.eye);
      const cp = Math.cos(state.pitch);
      camera.lookAt(state.eye.x + Math.sin(state.yaw) * cp, state.eye.y + Math.sin(state.pitch), state.eye.z - Math.cos(state.yaw) * cp);
      camera.near = 0.0005;
    } else {
      camera.fov = 38;
      const sp = Math.sin(state.polar);
      camera.position.set(
        state.target.x + state.dist * sp * Math.sin(state.az),
        state.target.y + state.dist * Math.cos(state.polar),
        state.target.z + state.dist * sp * Math.cos(state.az));
      const g = groundKm(camera.position.x, camera.position.z);
      if (Number.isFinite(g) && camera.position.y < g + MIN_CLEARANCE_KM) camera.position.y = g + MIN_CLEARANCE_KM;
      camera.lookAt(state.target);
      const above = Number.isFinite(g) ? camera.position.y - g : state.dist;
      camera.near = Math.min(0.05, Math.max(0.002, Math.min(above, state.dist) * 0.2));
    }
    camera.far = 220;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    sky.position.copy(camera.position);
  }

  function setOrbitFrom(position, target) {
    const d = new THREE.Vector3().subVectors(position, target);
    state.mode = 'orbit';
    state.target.copy(target);
    state.dist = Math.max(0.05, d.length());
    state.polar = Math.acos(Math.min(1, Math.max(-1, d.y / state.dist)));
    state.az = Math.atan2(d.x, d.z);
  }

  const toVec = (p) => (Array.isArray(p)
    ? new THREE.Vector3(p[0], p[1], p[2])
    : new THREE.Vector3(p.xKm ?? p.x, (p.altM ?? 0) / 1000, -(p.yKm ?? p.y)));

  // Opening pose from the route and the terrain (app/camera.js): every waypoint in the frame,
  // from the direction that hides least of the route line.
  // Fitted once per picture size and furniture, then reused: "Reset view" and "Free orbit"
  // return to the pose the view opened on even if a panel has since changed height.
  let openingPose = null;
  function overviewPose() {
    if (!openingPose) {
      const clear = clearFrame();
      // Air between the bar and the summit, with room there for a label over the summit.
      if (skyAbove && clear.insets) clear.insets = { ...clear.insets, top: clear.insets.top + Math.min(0.12, 0.3 * (1 - clear.insets.top - clear.insets.bottom)) };
      const pose = openingCamera(framePoly, terrain, { aspect: width / height, ...clear, sky: skyAbove, keepInside: focused, legs: focused ? null : poly });
      openingPose = { position: toVec(pose.position), target: toVec(pose.target) };
    }
    return { position: openingPose.position.clone(), target: openingPose.target.clone() };
  }

  // The part of the picture nothing lies over. A waypoint behind the caption, the buttons or a
  // panel of the host view is not in view, so the opening pose is fitted to what is left, with
  // room beside each waypoint for its label.
  let furniture = [];
  function clearFrame(more = []) { // more: elements over the picture besides the furniture
    const box = root.getBoundingClientRect();
    if (!(box.width > 0 && box.height > 0)) return { insets: { left: 0, right: 0, top: 0, bottom: 0 }, waypointPad: null };
    const over = [caption, hud, windBox, ...furniture, ...more]
      .filter((e) => e && e.isConnected && !e.hidden)
      .map((e) => e.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0);
    let labelW = 0;
    // Measured with their words, also those whose words are left out just now: the fit must not
    // depend on which labels the last picture had room for.
    for (const it of items.values()) {
      if (it.kind !== 'waypoint') continue;
      const bare = it.el.classList.contains('is-compact'), hidden = it.el.hidden;
      it.el.classList.remove('is-compact'); it.el.hidden = false;
      labelW = Math.max(labelW, it.el.offsetWidth);
      it.el.classList.toggle('is-compact', bare); it.el.hidden = hidden;
    }
    if (!labelW) labelW = 190; // labels not laid out yet: room for the longest usual one
    // The dot sits LABEL_DOT_PX in from the left edge of its label; frame units are 2 per picture.
    const waypointPad = {
      left: 2 * LABEL_DOT_PX / box.width, right: 2 * (labelW - LABEL_DOT_PX) / box.width,
      up: 2 * LABEL_DOT_PX / box.height, down: 2 * LABEL_DOT_PX / box.height,
    };
    // A clear part of 120 px is still worth fitting to: about what a phone leaves over a half-raised sheet.
    return { insets: freeFrame(box, over, { minShare: Math.min(0.25, 120 / Math.max(box.width, box.height)) }), waypointPad };
  }

  function findAnchor(id) {
    return items.get(`wp:${id}`) ?? items.get(`mk:${id}`) ?? null;
  }

  function setCamera(opts = {}) {
    anim = null;
    atOpening = opts.preset !== 'standHere' && !(opts.position && opts.target);
    if (opts.preset === 'standHere') {
      const it = findAnchor(opts.waypointId ?? poly[0]?.id);
      const base = it ? it.pos : new THREE.Vector3(0, groundKm(0, 0) || 0, 0);
      state.mode = 'look';
      state.eye.set(base.x, base.y - ROUTE_LIFT_KM + EYE_HEIGHT_KM, base.z);
      // Face the summit; from the summit itself, back down the route.
      const top = poly.length ? items.get(`wp:${poly[poly.length - 1].id}`).pos : new THREE.Vector3(0, base.y, -1);
      let look = top;
      if (top.distanceTo(base) < 0.05 && poly.length > 1) look = items.get(`wp:${poly[poly.length - 2].id}`).pos;
      const dx = look.x - base.x, dz = look.z - base.z, dy = look.y - base.y;
      state.yaw = Number.isFinite(opts.bearingDeg) ? opts.bearingDeg * DEG : Math.atan2(dx, -dz);
      state.pitch = Number.isFinite(opts.pitchDeg) ? opts.pitchDeg * DEG : Math.max(-0.5, Math.min(0.6, Math.atan2(dy, Math.hypot(dx, dz)) * 0.6));
      state.fov = opts.fovDeg ?? 55;
    } else if (opts.position && opts.target) {
      setOrbitFrom(toVec(opts.position), toVec(opts.target));
    } else {
      const pose = overviewPose();
      setOrbitFrom(pose.position, pose.target);
    }
    cameraChanged();
  }

  function cameraChanged() {
    applyCamera();
    scheduleOcclusion();
    requestRender();
  }

  function zoomBy(f) {
    atOpening = false;
    userMoved();
    if (state.mode === 'look') state.fov = Math.min(75, Math.max(15, state.fov * f));
    else state.dist = Math.min(70, Math.max(0.12, state.dist * f));
    cameraChanged();
  }

  function orbitBy(dAz, dPolar) {
    atOpening = false;
    userMoved();
    if (state.mode === 'look') {
      state.yaw += dAz;
      state.pitch = Math.min(1.45, Math.max(-1.45, state.pitch + dPolar));
    } else {
      state.az += dAz;
      state.polar = Math.min(Math.PI / 2 + 0.35, Math.max(0.05, state.polar + dPolar));
    }
    cameraChanged();
  }

  // Pan in the ground plane; the orbit pivot stays on the terrain surface.
  function panBy(right, forward) {
    if (state.mode === 'look') return;
    atOpening = false;
    userMoved();
    const s = Math.sin(state.az), c = Math.cos(state.az);
    state.target.x += c * right - s * forward;
    state.target.z += -s * right - c * forward;
    const g = groundKm(state.target.x, state.target.z);
    if (Number.isFinite(g) && terrain) state.target.y = g;
    cameraChanged();
  }

  function flyTo(id) {
    const it = findAnchor(id);
    if (!it) return false;
    atOpening = false;
    if (state.mode === 'look') {
      const pose = overviewPose();
      setOrbitFrom(pose.position, pose.target);
    }
    const to = { target: it.pos.clone(), dist: Math.min(state.dist, 2.4), polar: Math.min(state.polar, 66 * DEG) };
    if (prefersReducedMotion()) {
      state.target.copy(to.target); state.dist = to.dist; state.polar = to.polar;
      anim = null;
      cameraChanged();
      return true;
    }
    anim = { t0: performance.now(), ms: 700, from: { target: state.target.clone(), dist: state.dist, polar: state.polar }, to };
    requestRender();
    return true;
  }

  // ---------- sun ----------
  let sun = { azimuthDeg: 205, elevationDeg: 42 }, sunLabel = null; // sunLabel: the moment this light is for, in words, from whoever set it
  let shadowPending = false;
  function setSun({ azimuthDeg = sun.azimuthDeg, elevationDeg = sun.elevationDeg, label = null } = {}) {
    sun = { azimuthDeg, elevationDeg }; sunLabel = label;
    // Below the horizon the light direction is held just above it so faces keep some shape.
    const el = Math.max(elevationDeg, 2) * DEG, az = azimuthDeg * DEG;
    sunDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    const c = sunColours(elevationDeg);
    sky.material.uniforms.uZenith.value.setRGB(...c.zenith);
    sky.material.uniforms.uHorizon.value.setRGB(...c.horizon);
    sky.material.uniforms.uSunCol.value.setRGB(...c.sun);
    if (terrainMat) {
      terrainMat.uniforms.uSunCol.value.setRGB(...c.sun);
      terrainMat.uniforms.uSkyCol.value.setRGB(...c.sky);
      terrainMat.uniforms.uFogCol.value.setRGB(...c.horizon);
      shadowPending = true; // recomputed once per frame at most, however often the sun moves
    }
    requestRender();
  }

  // ---------- hazard overlay ----------
  let hazardCount = 0;
  function setHazardCells(cells) {
    if (!terrain || !hazardPx) return;
    hazardPx.fill(0);
    const list = Array.isArray(cells) ? cells : (cells?.cells ?? []);
    hazardCount = list.length;
    const wKm = terrain.x1Km - terrain.x0Km, hKm = terrain.y1Km - terrain.y0Km;
    for (const cell of list) {
      let x = cell.xKm ?? cell.x, y = cell.yKm ?? cell.y;
      if (!Number.isFinite(x) && Number.isInteger(cell.col) && Number.isInteger(cell.row)) ({ x, y } = terrain.gridToKm(cell.col, cell.row));
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      const half = (cell.sizeKm ?? cell.cellKm ?? terrain.cellXKm) / 2;
      const i0 = Math.max(0, Math.floor((x - half - terrain.x0Km) / wKm * HAZARD_SIZE));
      const i1 = Math.min(HAZARD_SIZE - 1, Math.ceil((x + half - terrain.x0Km) / wKm * HAZARD_SIZE) - 1);
      const j0 = Math.max(0, Math.floor((y - half - terrain.y0Km) / hKm * HAZARD_SIZE));
      const j1 = Math.min(HAZARD_SIZE - 1, Math.ceil((y + half - terrain.y0Km) / hKm * HAZARD_SIZE) - 1);
      const [r, g, b] = hazardColour(cell);
      const a = Math.max(1, Math.round(hazardLevel(cell) * 255));
      for (let j = j0; j <= Math.max(j0, j1); j++) {
        for (let i = i0; i <= Math.max(i0, i1); i++) {
          const k = (j * HAZARD_SIZE + i) * 4;
          if (hazardPx[k + 3] > a) continue;
          hazardPx[k] = r; hazardPx[k + 1] = g; hazardPx[k + 2] = b; hazardPx[k + 3] = a;
        }
      }
    }
    hazardTex.needsUpdate = true;
    requestRender();
  }

  // ---------- wind readout ----------
  let wind = null;
  function setWind(w) {
    wind = w && Number.isFinite(w.fromDeg) ? w : null;
    updateWind();
    requestRender();
  }
  function updateWind() {
    windBox.hidden = !(wind && layers.wind);
    if (windBox.hidden) return;
    const range = Array.isArray(wind.rangeKmh) ? ` (range ${Math.round(wind.rangeKmh[0])}\u2013${Math.round(wind.rangeKmh[1])})` : '';
    windText.textContent = `${wind.label ?? 'Wind'} from ${Math.round(wind.fromDeg)}\u00b0${Number.isFinite(wind.kmh) ? ` \u00b7 ${Math.round(wind.kmh)} km/h${range}` : ''}`;
  }

  function setLayers(next = {}) {
    layers = { ...layers, ...next };
    routeGroup.visible = layers.route !== false;
    if (terrainMat) terrainMat.uniforms.uHazardOn.value = layers.hazards ? 1 : 0;
    updateWind();
    requestRender();
  }

  // ---------- label layout ----------
  const proj = new THREE.Vector3();
  function layoutLabels() {
    const heading = state.mode === 'look' ? state.yaw : -state.az; // bearing the camera faces
    needle.style.transform = `rotate(${(-heading / DEG).toFixed(1)}deg)`;
    if (wind && layers.wind) windArrow.style.transform = `rotate(${(wind.fromDeg + 180 - heading / DEG).toFixed(1)}deg)`;
    const placed = [];
    const markers = [];
    // The caption and the wind readout lie over the terrain; a label under either would be unreadable.
    if (caption.offsetWidth && root.contains(caption)) placed.push([caption.offsetLeft, caption.offsetTop, caption.offsetLeft + caption.offsetWidth, caption.offsetTop + caption.offsetHeight]);
    const words = []; // the plates of the labels shown, for keeping markers off their text
    // Panels of the host view float over the picture: no label text or marker row is laid under one.
    if (furniture.length) {
      const o = root.getBoundingClientRect();
      for (const e of furniture) {
        if (!e.isConnected || e.hidden) continue;
        const r = e.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) placed.push([r.left - o.left, r.top - o.top, r.right - o.left, r.bottom - o.top]);
      }
    }
    if (hud.offsetWidth) placed.push([hud.offsetLeft, hud.offsetTop, hud.offsetLeft + hud.offsetWidth, hud.offsetTop + hud.offsetHeight]);
    if (!windBox.hidden && windBox.offsetWidth) placed.push([windBox.offsetLeft, windBox.offsetTop, windBox.offsetLeft + windBox.offsetWidth, windBox.offsetTop + windBox.offsetHeight]);
    const sorted = [...items.values()].sort((a, b) => a.priority - b.priority);
    let markersPlaced = false;
    const dots = layers.camps === false ? [] : sorted.filter((it) => it.kind === 'waypoint').map((it) => {
      proj.copy(it.pos).project(camera);
      return { it, x: (proj.x * 0.5 + 0.5) * width, y: (-proj.y * 0.5 + 0.5) * height, ok: Math.abs(proj.z) < 1 };
    }).filter((d) => d.ok);
    // The route as drawn, in points a few pixels apart, for keeping labels off it.
    const trail = layers.route === false ? [] : routeSamples.map((p) => { proj.copy(p).project(camera); return Math.abs(proj.z) < 1 ? [(proj.x * 0.5 + 0.5) * width, (-proj.y * 0.5 + 0.5) * height] : null; }).filter(Boolean);
    const onRoute = (b) => trail.reduce((n, p) => n + (p[0] > b[0] && p[0] < b[2] && p[1] > b[1] && p[1] < b[3] ? 1 : 0), 0) > 1;
    for (const it of sorted) {
      const on = it.kind === 'waypoint' ? layers.camps !== false : it.kind === 'link' ? it.id === 'im' || layers.route !== false : layers.tracks !== false;
      proj.copy(it.pos).project(camera);
      const visible = on && proj.z > -1 && proj.z < 1 && Math.abs(proj.x) < 1.05 && Math.abs(proj.y) < 1.05;
      it.el.hidden = !visible;
      if (!visible) continue;
      const x = (proj.x * 0.5 + 0.5) * width, y = (-proj.y * 0.5 + 0.5) * height;
      it.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      it.el.classList.toggle('is-occluded', it.occluded);
      if (it.kind === 'link') {
        if (!markersPlaced) { fanOutMarkers(markers, placed, words); markersPlaced = true; }
        it.textW ??= it.el.offsetWidth;
        // Beside the middle of the link: below, above, right, left, then further out.
        const half = it.textW / 2;
        const spots = [14, 40, 70].flatMap((d) => [[0, d], [0, -d], [half + d, 0], [-half - d, 0]]);
        const boxAt = ([dx, dy]) => [x + dx - half, y + dy - 10, x + dx + half, y + dy + 10];
        const spot = spots.find((sp) => { const bx = boxAt(sp); return bx[0] >= 4 && bx[2] <= width - 4 && bx[1] >= 4 && bx[3] <= height - 4 && !placed.some((p) => overlaps(bx, p)); });
        it.el.hidden = !spot;
        if (spot) {
          it.el.style.transform = `translate(${(x + spot[0] - half).toFixed(1)}px, ${(y + spot[1] - 10).toFixed(1)}px)`;
          placed.push(boxAt(spot));
        }
        continue;
      }
      if (it.kind !== 'waypoint') { markers.push({ it, x, y }); continue; }
      // Markers come after summit and camp labels and before feature labels (priority order).
      if (!markersPlaced && it.priority > MARKER_PRIORITY) { fanOutMarkers(markers, placed, words); markersPlaced = true; }
      // Drop the text of a label that would sit on top of a more important one or under the caption.
      it.textW ??= it.el.querySelector('.tv-wp__text').offsetWidth + 14;
      // The label goes right of the dot, or left of it where the right side would cover another
      // waypoint's dot or a label; with room on neither side the text is dropped.
      it.textH ??= Math.max(16, it.el.querySelector('.tv-wp__text').offsetHeight / 2 + 1); // a label of two lines stands taller
      const H = it.textH, W = it.textW, free = (b) => !placed.some((p) => overlaps(b, p));
      const noDots = (b) => !dots.some((d) => d.it !== it && overlaps(b, [d.x - 7, d.y - 7, d.x + 7, d.y + 7]));
      // box: what the label takes up; plate: the part of it with words. Beside the dot first, then above and below it.
      const at = (side, plate, box = plate) => ({ side, plate, box, up: 0, left: side === 'left' });
      const spots = [
        at('right', [x + 14, y - H, x + 12 + W, y + H], [x - 8, y - H, x + 12 + W, y + H]),
        at('left', [x - 12 - W, y - H, x - 14, y + H], [x - 12 - W, y - H, x + 8, y + H]),
        ...[-1, 1].flatMap((v) => [false, true].map((l) => {
          const cy = y + v * (H + 15), plate = l ? [x + 12 - W, cy - H, x + 10, cy + H] : [x - 10, cy - H, x - 12 + W, cy + H];
          return { side: l ? 'left' : 'right', left: l, up: v * (H + 15), plate, box: plate };
        })),
      ];
      // Above or below its own dot a label must not come to stand beside another one's.
      const nearOther = (b) => dots.some((d) => d.it !== it && overlaps(b, [d.x - 34, d.y - 12, d.x + 34, d.y + 12]));
      const inside = (s) => s.box[0] >= 4 && s.box[1] >= 4 && s.box[3] <= height - 4 && (s.up === 0 || s.box[2] <= width - 4);
      const quiet = flight && !flight.has(it.id); // in a flyover only the names being passed are written out
      const clear = quiet ? [] : spots.filter((s) => (s === spots[0] || inside(s)) && free(s.box) && noDots(s.box) && !(s.up && nearOther(s.plate)));
      // In a flyover a name keeps its side for as long as it can, so that it does not hop about.
      const held = flight && clear.includes(spots[it.side]) ? spots[it.side] : null;
      // Not over the route line where there is another place; then not over another dot; then anywhere free.
      const spot = held ?? clear.find((s) => !onRoute(s.plate)) ?? clear[0] ?? (!quiet && free(spots[0].box) ? spots[0] : null);
      it.side = spots.indexOf(spot);
      const side = spot?.side ?? null;
      it.el.classList.toggle('is-compact', side === null);
      it.el.classList.toggle('is-left', side === 'left');
      it.el.querySelector('.tv-wp__text').style.transform = spot?.up ? `translate(${spot.left ? 24 : -24}px, ${spot.up.toFixed(1)}px)` : '';
      // Where a label can only go over another waypoint's dot, the words win over the dot.
      it.el.style.zIndex = spot && !noDots(spot.box) ? '1' : '';
      if (side === 'left') it.el.style.transform = `translate(${(x - it.el.offsetWidth + 44).toFixed(1)}px, ${y.toFixed(1)}px)`;
      if (spot) words.push(spot.plate);
      // A compact derived waypoint keeps its word, left of the dot.
      const tagged = !spot && it.el.dataset.mark === 'derived', edge = x < 66; // the word would leave the picture on the left
      it.el.classList.toggle('is-edge', edge);
      placed.push(spot ? spot.box : [tagged && !edge ? x - 60 : x - 8, y - 8, tagged && edge ? x + 60 : x + 8, y + 8]);
      if (spot?.up) placed.push([x - 8, y - 8, x + 8, y + 8]);
    }
    if (!markersPlaced) fanOutMarkers(markers, placed, words);
  }

  const overlaps = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

  // Markers closer than their own width would hide each other. Each such group is moved into a
  // row beside the spot, with a stem from every marker back to its own position. The row goes
  // above, below, left or right: the first side that stays in the view, clear of the labels already placed.
  // words: label plates; a lone marker that would sit on one is moved aside like a group.
  function fanOutMarkers(markers, placed, words = []) {
    const groups = [];
    for (const mk of markers) {
      const g = groups.find((grp) => grp.some((o) => Math.hypot(o.x - mk.x, o.y - mk.y) < MARKER_CLASH_PX));
      if (g) g.push(mk); else groups.push([mk]);
    }
    for (const g of groups) {
      if (g.length === 1 && !words.some((w) => overlaps([g[0].x - 12, g[0].y - 12, g[0].x + 12, g[0].y + 12], w))) {
        const [mk] = g;
        mk.it.el.classList.remove('is-fanned');
        const stem = mk.it.el.querySelector('.tv-mk__stem');
        if (stem) { stem.style.width = '0'; stem.style.background = ''; stem.style.boxShadow = ''; }
        placed.push([mk.x - 13, mk.y - 13, mk.x + 13, mk.y + 13]);
        continue;
      }
      const cx = g.reduce((a, o) => a + o.x, 0) / g.length;
      const cy = g.reduce((a, o) => a + o.y, 0) / g.length;
      const half = MARKER_FAN_PX * (g.length - 1) / 2;
      const rowBox = (rx, ry) => [rx - half - 18, ry - 18, rx + half + 18, ry + 18]; // the ring of a chosen marker included
      const inView = (bx) => bx[0] >= 4 && bx[2] <= width - 4 && bx[1] >= MARKER_INSET_PX && bx[3] <= height - 4;
      const reach = MARKER_LIFT_PX + half;
      const sides = [[cx, cy - MARKER_LIFT_PX], [cx, cy + MARKER_LIFT_PX], [cx - reach, cy], [cx + reach, cy],
        [cx - reach, cy - MARKER_LIFT_PX], [cx - reach, cy + MARKER_LIFT_PX], [cx + reach, cy + MARKER_LIFT_PX],
        // Then the same sides further out, for a spot crowded with labels.
        ...[24, 60, 110].flatMap((d) => [[cx - reach - d, cy], [cx - reach - d, cy - MARKER_LIFT_PX], [cx - reach - d, cy + MARKER_LIFT_PX], [cx + reach + d, cy], [cx + reach + d, cy + MARKER_LIFT_PX]])];
      g.sort((a, b) => a.x - b.x || String(a.it.id).localeCompare(String(b.it.id)));
      // A stem is a white line: one that runs across a label already placed spoils the label's
      // contrast. The middle of each stem is tested (its end is at the marker's own position,
      // which is often beside a waypoint dot).
      const stemsClear = (rx, ry) => g.every((mk, i) => {
        const fx = rx + (i - (g.length - 1) / 2) * MARKER_FAN_PX;
        for (let t = 0.1; t <= 0.8; t += 0.1) {
          const px = fx + (mk.x - fx) * t, py = ry + (mk.y - ry) * t;
          if (placed.some((p) => px > p[0] && px < p[2] && py > p[1] && py < p[3])) return false;
        }
        return true;
      });
      const rowClear = ([rx, ry]) => inView(rowBox(rx, ry)) && !placed.some((p) => overlaps(rowBox(rx, ry), p));
      const spot = sides.find((sd) => rowClear(sd) && stemsClear(sd[0], sd[1]))
        ?? sides.find(rowClear)
        // A crowded picture: the nearest clear place in any direction.
        ?? [60, 90, 120, 160, 200, 250].flatMap((d) => Array.from({ length: 12 }, (_, k) => [cx + Math.cos(k * Math.PI / 6) * (d + half), cy + Math.sin(k * Math.PI / 6) * d])).find(rowClear)
        ?? sides.find(([rx, ry]) => inView(rowBox(rx, ry))) ?? sides[1];
      const labelBoxes = placed.slice(); // what was placed before this row: labels and single markers
      placed.push(rowBox(spot[0], spot[1]));
      g.forEach((mk, i) => {
        const fx = spot[0] + (i - (g.length - 1) / 2) * MARKER_FAN_PX, fy = spot[1];
        mk.it.el.classList.add('is-fanned');
        mk.it.el.style.transform = `translate(${fx.toFixed(1)}px, ${fy.toFixed(1)}px)`;
        const stem = mk.it.el.querySelector('.tv-mk__stem');
        if (stem) {
          const dx = mk.x - fx, dy = mk.y - fy;
          stem.style.width = `${Math.hypot(dx, dy).toFixed(1)}px`;
          stem.style.transform = `rotate(${Math.atan2(dy, dx).toFixed(4)}rad)`;
          // Where no side keeps the stems off the labels, the stem is not drawn across a label:
          // it is left out for the stretch that lies over one, so the label keeps its contrast.
          const N = 48, stops = [];
          // Nor across the other markers of the row, whose numbers it would strike through.
          const siblings = g.map((_, j) => spot[0] + (j - (g.length - 1) / 2) * MARKER_FAN_PX).filter((sx) => sx !== fx).map((sx) => [sx - 16, fy - 13, sx + 16, fy + 13]);
          let hiddenFrom = null;
          for (let k = 0; k <= N; k++) {
            const t = k / N, px = fx + dx * t, py = fy + dy * t;
            const over = (t > 0 && siblings.some((p) => px > p[0] && px < p[2] && py > p[1] && py < p[3])) || labelBoxes.some((p) => px > p[0] - 2 && px < p[2] + 2 && py > p[1] - 2 && py < p[3] + 2);
            if (over && hiddenFrom === null) hiddenFrom = t;
            if ((!over || k === N) && hiddenFrom !== null) { stops.push([hiddenFrom, over ? 1 : t]); hiddenFrom = null; }
          }
          if (stops.length) {
            const pc = (t) => `${(t * 100).toFixed(1)}%`;
            let css = 'linear-gradient(to right', at = 0;
            for (const [a, b] of stops) { css += `, #fff ${pc(at)} ${pc(a)}, transparent ${pc(a)} ${pc(b)}`; at = b; }
            stem.style.background = `${css}, #fff ${pc(at)} 100%)`;
            stem.style.boxShadow = 'none';
          } else { stem.style.background = ''; stem.style.boxShadow = ''; }
        }
      });
    }
  }

  // Which anchors are hidden behind terrain, by the geometric line of sight in core/terrain.js.
  function behindGround(cam, pos) {
    const camGround = terrain ? terrain.elevationAt(cam.x, -cam.z) : NaN;
    if (!Number.isFinite(camGround)) return false;
    return lineOfSight(terrain, { x: cam.x, y: -cam.z }, { x: pos.x, y: -pos.z },
      { heightAM: cam.y * 1000 - camGround, heightBM: 25, stepKm: 0.06 }).visible === false;
  }
  function scheduleOcclusion() {
    if (!terrain) return;
    if (flight && occlusionTimer) return; // the camera never rests in a flyover: checked at intervals instead
    clearTimeout(occlusionTimer);
    occlusionTimer = setTimeout(() => {
      occlusionTimer = 0;
      if (disposed) return;
      for (const it of items.values()) it.occluded = behindGround(camera.position, it.pos);
      requestRender();
    }, flight ? 240 : 140);
  }

  function castShadows() {
    if (!shadowPending || !terrain) return;
    shadowPending = false;
    fillShadow(terrain, shadowPx, SHADOW_SIZE, sun.azimuthDeg, sun.elevationDeg);
    shadowTex.needsUpdate = true;
  }

  // ---------- render loop (on demand) ----------
  function frame(now) {
    raf = 0;
    if (disposed || shot) return; // closing the shot asks for a frame
    if (anim) {
      const k = Math.min(1, (now - anim.t0) / anim.ms);
      const e = k * k * (3 - 2 * k);
      state.target.lerpVectors(anim.from.target, anim.to.target, e);
      state.dist = anim.from.dist + (anim.to.dist - anim.from.dist) * e;
      state.polar = anim.from.polar + (anim.to.polar - anim.from.polar) * e;
      applyCamera();
      if (k >= 1) { anim = null; scheduleOcclusion(); }
      dirty = true;
    }
    castShadows();
    if (dirty) {
      dirty = false;
      renderer.render(scene, camera);
      layoutLabels();
    }
    if (anim) raf = requestAnimationFrame(frame);
  }

  function lineSize(w, h2, scale) {
    for (const m of lineMeshes) {
      m.material.uniforms.uRes.value.set(w, h2);
      m.material.uniforms.uWidth.value = m.userData.widthPx * scale;
    }
  }

  // ---------- pictures at a size of their own ----------
  /**
   * Draws the scene, without any of the page, onto a 2D canvas of any size: in tiles, so that a
   * large picture needs no large buffer on the graphics card. The page's own frames wait until close().
   *   draw(ctx, { pose, fovDeg, window, route, lineScale })
   *     pose { position, target }: null for the camera as it stands. fovDeg: vertical field of view for a pose.
   *     window { left, right, bottom, top }: the part of the picture plane to show, as tangents of the
   *     angle from the camera's axis; instead of fovDeg. The same view cut to another shape needs only this.
   *   waypoints(): where the placed waypoints fell in the last picture drawn, and which the ground hides.
   */
  function openShot({ width: w, height: h2, tile = 2048 }) {
    if (shot) throw new Error('a picture is already being drawn');
    const cols = Math.ceil(w / tile), rows = Math.ceil(h2 / tile), tw = Math.ceil(w / cols), th = Math.ceil(h2 / rows);
    const cam = new THREE.PerspectiveCamera();
    const gl = renderer.getContext();
    shot = { cam };
    renderer.setPixelRatio(1);
    renderer.setSize(tw, th, false);
    const usable = gl.drawingBufferWidth === tw && gl.drawingBufferHeight === th && !gl.isContextLost();
    let win = null;
    const close = () => {
      if (!shot) return;
      shot = null;
      if (disposed) return;
      renderer.setPixelRatio(pixelRatio);
      if (terrainMat) terrainMat.uniforms.uCam.value = camera.position;
      renderer.setSize(width, height, false);
      lineSize(width * pixelRatio, height * pixelRatio, pixelRatio);
      routeGroup.visible = layers.route !== false;
      applyCamera();
      resize();
      dirty = true;
      frame(performance.now()); // at once, so that the page never shows an empty picture
    };
    if (!usable) { close(); throw new Error('the graphics card did not give a drawing area of this size'); }
    return {
      close,
      draw(ctx2d, { pose = null, fovDeg = 38, window: view = null, route: withRoute = true, lineScale = 1 } = {}) {
        if (disposed || gl.isContextLost()) throw new Error('the 3D view was closed or lost its drawing area');
        castShadows();
        if (pose) {
          cam.position.copy(toVec(pose.position));
          const g = groundKm(cam.position.x, cam.position.z);
          if (Number.isFinite(g) && cam.position.y < g + MIN_CLEARANCE_KM) cam.position.y = g + MIN_CLEARANCE_KM;
          cam.lookAt(toVec(pose.target));
        } else { cam.position.copy(camera.position); cam.quaternion.copy(camera.quaternion); }
        cam.updateMatrixWorld();
        const t = Math.tan(fovDeg * DEG / 2);
        win = view ?? { left: -t * w / h2, right: t * w / h2, bottom: -t, top: t };
        const g = groundKm(cam.position.x, cam.position.z);
        const near = pose ? Math.min(0.05, Math.max(0.002, (Number.isFinite(g) ? cam.position.y - g : 1) * 0.2)) : camera.near, far = 220;
        if (terrainMat) terrainMat.uniforms.uCam.value = cam.position;
        sky.position.copy(cam.position);
        routeGroup.visible = withRoute;
        lineSize(tw, th, lineScale);
        const px = (win.right - win.left) / w, py = (win.top - win.bottom) / h2;
        for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
          const l = win.left + i * tw * px, tp = win.top - j * th * py;
          cam.projectionMatrix.makePerspective(l * near, (l + tw * px) * near, tp * near, (tp - th * py) * near, near, far);
          cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
          renderer.render(scene, cam);
          ctx2d.drawImage(canvas, i * tw, j * th);
        }
      },
      waypoints() {
        const inv = cam.matrixWorld.clone().invert(), v = new THREE.Vector3();
        return poly.map((p) => {
          const it = items.get(`wp:${p.id}`);
          v.copy(it.pos).applyMatrix4(inv);
          const depth = -v.z, x = (v.x / depth - win.left) / (win.right - win.left) * w, y = (win.top - v.y / depth) / (win.top - win.bottom) * h2;
          return { id: p.id, name: shortName(p.name), altText: altText(p), kind: p.kind, mark: p.mark, gap: p.disputeShort ?? p.lineGapShort, index: p.index, x, y, inside: depth > 0 && x >= 0 && x <= w && y >= 0 && y <= h2, hidden: behindGround(cam.position, it.pos) };
        });
      },
    };
  }

  function resize() {
    if (shot) return; // done when the shot is closed
    const w = Math.max(1, Math.round(root.clientWidth)), hh = Math.max(1, Math.round(root.clientHeight));
    if (w === width && hh === height) return;
    width = w; height = hh;
    renderer.setSize(w, hh, false);
    camera.aspect = w / hh;
    lineSize(w * pixelRatio, hh * pixelRatio, pixelRatio);
    // The opening pose is fitted to the picture's shape, so it is refitted while still untouched.
    openingPose = null;
    for (const it of items.values()) { it.textW = undefined; it.textH = undefined; } // the label style may differ at this width
    if (atOpening) { const pose = overviewPose(); setOrbitFrom(pose.position, pose.target); }
    applyCamera();
    requestRender();
  }

  // ---------- picking ----------
  function pickTerrain(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector3(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1, 0.5);
    const dir = ndc.unproject(camera).sub(camera.position).normalize();
    const o = camera.position;
    let prev = 0;
    for (let t = 0.01; t < 90; t += Math.max(0.02, t * 0.012)) {
      const x = o.x + dir.x * t, y = o.y + dir.y * t, z = o.z + dir.z * t;
      const g = groundKm(x, z);
      if (Number.isFinite(g) && y <= g) {
        let lo = prev, hi = t;
        for (let i = 0; i < 12; i++) {
          const mid = (lo + hi) / 2;
          const gm = groundKm(o.x + dir.x * mid, o.z + dir.z * mid);
          if (Number.isFinite(gm) && o.y + dir.y * mid <= gm) hi = mid; else lo = mid;
        }
        const xKm = o.x + dir.x * hi, yKm = -(o.z + dir.z * hi);
        return { type: 'terrain', id: null, xKm, yKm, elevM: terrain.elevationAt(xKm, yKm), elevRangeM: terrain.elevRangeAt(xKm, yKm) };
      }
      prev = t;
    }
    return null;
  }

  // ---------- input ----------
  const pointers = new Map();
  let gesture = null;
  const onDown = (e) => {
    canvas.setPointerCapture?.(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    anim = null;
    gesture = { x0: e.clientX, y0: e.clientY, t0: performance.now(), moved: false, pan: e.button === 2 || e.button === 1 || e.shiftKey || e.ctrlKey, pinch: null };
  };
  const onMove = (e) => {
    const p = pointers.get(e.pointerId);
    if (!p || !gesture) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (Math.hypot(e.clientX - gesture.x0, e.clientY - gesture.y0) > 4) gesture.moved = true;
    const perPx = state.mode === 'look' ? 0 : (2 * state.dist * Math.tan(camera.fov * DEG / 2)) / height;
    if (pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (gesture.pinch) zoomBy(gesture.pinch / Math.max(1, d));
      gesture.pinch = d;
      panBy(-dx * perPx * 0.5, dy * perPx * 0.5);
    } else if (gesture.pan) {
      panBy(-dx * perPx, dy * perPx / Math.max(0.25, Math.cos(state.polar)));
    } else {
      orbitBy(-dx * 0.005, -dy * 0.004 * (state.mode === 'look' ? -1 : 1));
    }
  };
  const onUp = (e) => {
    pointers.delete(e.pointerId);
    if (gesture && !gesture.moved && performance.now() - gesture.t0 < 500 && terrain && pickListeners.size) {
      const hit = pickTerrain(e.clientX, e.clientY);
      if (hit) emitPick(hit);
    }
    if (pointers.size === 0) gesture = null; else if (gesture) gesture.pinch = null;
  };
  const onWheel = (e) => {
    e.preventDefault();
    zoomBy(Math.exp(Math.min(1, Math.max(-1, e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015)))));
  };
  const onKey = (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const stepPan = state.dist * 0.06;
    const k = e.key;
    if (k === 'ArrowLeft') e.shiftKey ? panBy(-stepPan, 0) : orbitBy(-6 * DEG, 0);
    else if (k === 'ArrowRight') e.shiftKey ? panBy(stepPan, 0) : orbitBy(6 * DEG, 0);
    else if (k === 'ArrowUp') e.shiftKey ? panBy(0, stepPan) : orbitBy(0, state.mode === 'look' ? 4 * DEG : -4 * DEG);
    else if (k === 'ArrowDown') e.shiftKey ? panBy(0, -stepPan) : orbitBy(0, state.mode === 'look' ? -4 * DEG : 4 * DEG);
    else if (k === '+' || k === '=') zoomBy(0.85);
    else if (k === '-' || k === '_') zoomBy(1 / 0.85);
    else if (k === 'Home' || k === '0') { userMoved(); setCamera({ preset: 'overview' }); }
    else return;
    e.preventDefault();
  };
  const onContext = (e) => e.preventDefault();
  const onLost = (e) => { e.preventDefault(); };
  const onRestored = () => requestRender();
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('keydown', onKey);
  canvas.addEventListener('contextmenu', onContext);
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => resize()) : null;
  ro?.observe(root);

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(raf);
    clearTimeout(occlusionTimer);
    ro?.disconnect();
    pickListeners.clear();
    moveListeners.clear();
    for (const m of importGroup.children) { m.geometry.dispose(); m.material.dispose(); }
    for (const d of disposables) d.dispose();
    renderer.dispose();
    // Browsers cap live WebGL contexts; views are remounted often, so release this one now.
    renderer.forceContextLoss();
    root.remove();
  }

  setSun(sun);
  setLayers(layers);
  resize();
  setCamera({ preset: 'overview' });

  const api = {
    webgl: true,
    hasTerrain: Boolean(terrain),
    setLayers, setMarkers, setHazardCells, setImportedTrack, setCamera, setSun, setWind, flyTo, resize, dispose,
    onPick(fn) {
      if (typeof fn !== 'function') throw new TypeError('onPick needs a function');
      pickListeners.add(fn);
      return () => pickListeners.delete(fn);
    },
    /** Told whenever the user moves the camera: a drag, a pinch, the wheel, a key or a button of the map. */
    onUserMove(fn) { moveListeners.add(fn); return () => moveListeners.delete(fn); },
    /** Puts the camera at a pose at once, without ending a flyover: { position, target }. */
    setPose(pose) { anim = null; atOpening = false; setOrbitFrom(toVec(pose.position), toVec(pose.target)); cameraChanged(); },
    /** While a flyover runs: the ids of the waypoints whose names are written out. null: over. */
    setFlight(names) { flight = names ? new Set(names) : null; requestRender(); },
    openShot,
    /** What a picture taken now would show that asks for words of its own (app/capture.js). Markers are page elements and never in one; this view draws clear weather only. */
    drawn: () => ({ light: `Light drawn for ${sunLabel ?? `a sun ${Math.abs(Math.round(sun.elevationDeg))}\u00b0 ${sun.elevationDeg < 0 ? 'below' : 'above'} the horizon`}`, dashed: routeGroup.children.some((m) => m.userData.dashed), imported: importGroup.children.length > 0, hazards: Boolean(terrainMat) && layers.hazards === true && hazardCount > 0, sample: false, look: false, warnings: [...caption.querySelectorAll('.tv__caption-fallback, .tv__caption-low')].map((n) => n.textContent) }),
    /** The clear part of the picture as tangents from the camera's axis: what openShot's window takes. */
    clearWindow(more = []) {
      const tv = Math.tan(camera.fov * DEG / 2), th = tv * width / height, i = clearFrame(more).insets;
      return { left: th * (2 * i.left - 1), right: th * (1 - 2 * i.right), bottom: tv * (2 * i.bottom - 1), top: tv * (1 - 2 * i.top) };
    },
    /** All that is needed to come back to this view (app/share.js). */
    getView() {
      const at = (v) => ({ xKm: v.x, yKm: -v.z, altM: v.y * 1000 });
      return state.mode === 'look' ? { mode: 'look', yawDeg: state.yaw / DEG, pitchDeg: state.pitch / DEG, fovDeg: state.fov }
        : { mode: 'orbit', position: at(camera.position), target: at(state.target) };
    },
    /** Terrain point under a screen position, or null. A reading only: no pick event, no gesture. */
    pickAt(clientX, clientY) { return terrain ? pickTerrain(clientX, clientY) ?? null : null; },
    /** How much of the route the present camera shows (app/camera.js routeInView). */
    routeInView() {
      const p = camera.position, t = state.mode === 'look' ? null : state.target;
      const dir = new THREE.Vector3();
      camera.getWorldDirection(dir);
      const target = t ? { xKm: t.x, yKm: -t.z, altM: t.y * 1000 } : { xKm: p.x + dir.x, yKm: -(p.z + dir.z), altM: (p.y + dir.y) * 1000 };
      const clear = clearFrame();
      return { ...routeInViewOf({ position: { xKm: p.x, yKm: -p.z, altM: p.y * 1000 }, target }, poly, terrain, { aspect: width / height, fovDeg: camera.fov, ...clear }), insets: clear.insets };
    },
    /**
     * Elements the host view has laid over this picture (panels, readouts). The opening pose
     * is fitted to the part they leave clear, and is refitted here while still untouched.
     */
    setFurniture(elements) {
      furniture = [...(elements ?? [])].filter(Boolean);
      openingPose = null;
      if (atOpening && state.mode === 'orbit' && !anim) { const pose = overviewPose(); setOrbitFrom(pose.position, pose.target); applyCamera(); }
      requestRender(); // the labels keep clear of the panels
    },
    /**
     * Frames part of the route instead of all of it, as the pose "Reset view" returns to, without
     * showing where the terrain model ends. points: [{ x, y, altM }] in the local frame; null for the whole route.
     */
    setFocus(points) {
      focused = Boolean(points?.length);
      framePoly = focused ? points : framePoints(placement);
      openingPose = null;
      setCamera({ preset: 'overview' });
    },
    /** Which waypoints are drawn and why the others are not (core/routes.js routePlacement). */
    placement,
    /** What was drawn of the route: a mapped line or not, and how many straight links. */
    drawnLine: { mapped: Boolean(placement?.mapped), straightLinks: links.length },
    /** Where the camera is and what it is turned to, as { position, target } in the local frame. */
    getPose() {
      const p = camera.position, d = camera.getWorldDirection(new THREE.Vector3());
      const at = (v) => ({ xKm: v.x, yKm: -v.z, altM: v.y * 1000 });
      return { position: at(p), target: at(d.multiplyScalar(5).add(p)) };
    },
    /** Camera pose in the local frame, for views that show bearing or altitude. */
    getCamera() {
      const p = camera.position;
      const heading = state.mode === 'look' ? state.yaw : -state.az;
      return { mode: state.mode, xKm: p.x, yKm: -p.z, altM: p.y * 1000, bearingDeg: ((heading / DEG) % 360 + 360) % 360, sun: { ...sun } };
    },
  };
  // For the browser checks: the view that owns this element.
  Object.defineProperty(root, 'terrainView', { value: api, configurable: true });
  return api;
}
