// Geometry of the opening globe, with no DOM and no three.js, so it can be tested in node:
// where a point is on the Earth, where a camera stands, how a flight moves, and which peaks
// get a label of their own, share one, or are left as a dot.
//
// Frame: Earth centre at the origin, units of 1,000 km, x towards 90 E, y towards the north
// pole, z towards 0 E.

const DEG = Math.PI / 180;
export const EARTH_R = 6.371;

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const smooth = (t) => t * t * (3 - 2 * t);
const wrap180 = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

/** Unit vector of a position. */
export function unitAt(lat, lon) {
  const c = Math.cos(lat * DEG);
  return [c * Math.sin(lon * DEG), Math.sin(lat * DEG), c * Math.cos(lon * DEG)];
}
/** East, north and up at a position. */
export function frameAt(lat, lon) {
  const up = unitAt(lat, lon), sl = Math.sin(lat * DEG);
  return {
    up,
    east: [Math.cos(lon * DEG), 0, -Math.sin(lon * DEG)],
    north: [-sl * Math.sin(lon * DEG), Math.cos(lat * DEG), -sl * Math.cos(lon * DEG)],
  };
}

/** Limits of the globe's camera. distKm is measured from the point looked at. */
export const VIEW = Object.freeze({ fovDeg: 34, minKm: 90, nearKm: 260, farKm: 15000, minPitch: 22, maxPitch: 88 });

/**
 * Where the camera stands for a pose { lat, lon, distKm, pitchDeg, bearingDeg }: pitch is the
 * angle above the ground at the point looked at, bearing the direction looked in. Far out the
 * pitch gives way to looking straight at the globe, so the whole of it stays in the picture.
 */
export function cameraAt(pose) {
  const { up, east, north } = frameAt(pose.lat, pose.lon);
  const far = smooth(clamp((pose.distKm - 4000) / 7000, 0, 1));
  const p = (pose.pitchDeg + (89.5 - pose.pitchDeg) * far) * DEG, b = pose.bearingDeg * DEG;
  const d = pose.distKm / 1000, cp = Math.cos(p), sp = Math.sin(p);
  const fwd = [0, 1, 2].map((i) => north[i] * Math.cos(b) + east[i] * Math.sin(b));
  return {
    target: up.map((v) => v * EARTH_R),
    position: up.map((v, i) => v * EARTH_R + d * (v * sp - fwd[i] * cp)),
    up: up.map((v, i) => v * cp + fwd[i] * sp),
  };
}

/** Heights are drawn taller from far away, or 9 km would not show; the page says so. */
export function heightFactor(distKm) {
  const t = clamp(Math.log(distKm / 200) / Math.log(3000 / 200), 0, 1);
  return 1.6 + (5.2 - 1.6) * t;
}

/** A pose part of the way from a to b: distance by its logarithm, so the ground grows evenly. */
export function mixPose(a, b, t, { dip = 0 } = {}) {
  const l = (x, y, k = t) => x + (y - x) * k;
  // Sideways movement is done early, then the camera goes straight down on the peak.
  const side = dip ? smooth(clamp(t * 1.35, 0, 1)) : t;
  return {
    lat: l(a.lat, b.lat, side),
    lon: a.lon + wrap180(b.lon - a.lon) * side,
    distKm: Math.exp(l(Math.log(a.distKm), Math.log(b.distKm))),
    pitchDeg: l(a.pitchDeg, b.pitchDeg),
    bearingDeg: a.bearingDeg + wrap180(b.bearingDeg - a.bearingDeg) * side,
  };
}

/** False for a point behind the curve of the Earth. */
export function overHorizon(unit, camera, margin = 0.004) {
  const d = Math.hypot(...camera);
  return (unit[0] * camera[0] + unit[1] * camera[1] + unit[2] * camera[2]) / d > EARTH_R / d + margin;
}

/** Slides the point looked at over the ground: right and forward in km, as seen by the camera. */
export function slide(pose, rightKm, forwardKm) {
  const b = pose.bearingDeg * DEG;
  const n = forwardKm * Math.cos(b) - rightKm * Math.sin(b), e = forwardKm * Math.sin(b) + rightKm * Math.cos(b);
  const lat = clamp(pose.lat + n / 111.2, -84, 84);
  return { ...pose, lat, lon: wrap180(pose.lon + e / (111.2 * Math.max(0.1, Math.cos(lat * DEG)))) };
}

/** Where a position on the ground falls in a picture whose middle has been moved to that of the free part, clear. */
export function toPicture(pose, lat, lon, { width, height, clear }) {
  const c = cameraAt(pose), p = unitAt(lat, lon).map((v, i) => v * EARTH_R - c.position[i]);
  const f = c.target.map((v, i) => v - c.position[i]), fl = Math.hypot(...f), fwd = f.map((v) => v / fl), up = c.up;
  const right = [fwd[1] * up[2] - fwd[2] * up[1], fwd[2] * up[0] - fwd[0] * up[2], fwd[0] * up[1] - fwd[1] * up[0]];
  const dot = (a) => p[0] * a[0] + p[1] * a[1] + p[2] * a[2], k = height / 2 / Math.tan(VIEW.fovDeg * DEG / 2) / dot(fwd);
  return [(clear.l + clear.r) / 2 + dot(right) * k, (clear.t + clear.b) / 2 - dot(up) * k];
}

/** The pose, looking in the direction of from, whose points fill box: as large as fits, and in its middle. */
export function fitPose(from, points, { width, height, clear, box }) {
  let pose = { ...from };
  for (let n = 0; n < 24; n++) {
    const at = points.map((p) => toPicture(pose, p.lat, p.lon, { width, height, clear }));
    const xs = at.map((a) => a[0]), ys = at.map((a) => a[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const km = 2 * pose.distKm * Math.tan(VIEW.fovDeg * DEG / 2) / height;
    pose = slide(pose, ((x0 + x1) / 2 - (box.l + box.r) / 2) * km, ((box.t + box.b) / 2 - (y0 + y1) / 2) * km / Math.sin(pose.pitchDeg * DEG));
    const over = Math.max((x1 - x0) / Math.max(40, box.r - box.l), (y1 - y0) / Math.max(40, box.b - box.t));
    pose.distKm = clamp(pose.distKm * over ** 0.8, 1200, 7000);
  }
  return pose;
}

// ---------- labels ----------

const hits = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/**
 * Which labels to draw. points: [{ id, x, y, rank, w }], rank 0 = most important (highest peak),
 * w = width of its label. Points closer than mergePx share one label under the name of the most
 * important of them ("K2 +3"). open(group) says whether a group is spread out instead: every
 * member then has a row of its own, joined to its dot by a line.
 * Returns { groups, labels, rest }: labels are { ids, id, kind: 'one' | 'group' | 'row', box,
 * from?: [x, y], stem?: [x1, y1, x2, y2] }; rest are the ids left as a dot, because their label had no free place.
 * No two boxes overlap, and none lies on a blocked rectangle or outside the picture.
 */
export function layoutLabels(points, opts = {}) {
  const first = place(points, opts);
  // With few places on screen, one left without a label is tried again before the others.
  if (!first.rest.length || first.groups.length > 20) return first;
  const again = place(points, { ...opts, early: new Set(first.rest) });
  return again.rest.length < first.rest.length ? again : first;
}

function place(points, { early = null, width, height, mergePx = 30, rowH = 44, plateH = 32, plusW = 34, blocked = [], open = () => false, max = 40, selectedId = null } = {}) {
  const order = [...points].sort((a, b) => (b.id === selectedId) - (a.id === selectedId) || a.rank - b.rank);
  const groups = [], cells = new Map(), key = (x, y) => `${Math.floor(x / mergePx)},${Math.floor(y / mergePx)}`;
  for (const p of order) {
    let home = null, best = mergePx;
    const cx = Math.floor(p.x / mergePx), cy = Math.floor(p.y / mergePx);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const g of cells.get(`${cx + i},${cy + j}`) ?? []) {
      const d = Math.hypot(g.x - p.x, g.y - p.y);
      if (d < best) { best = d; home = g; }
    }
    if (home) { home.members.push(p); continue; }
    const g = { x: p.x, y: p.y, members: [p] };
    groups.push(g);
    if (!cells.has(key(p.x, p.y))) cells.set(key(p.x, p.y), []);
    cells.get(key(p.x, p.y)).push(g);
  }
  // The group's own head is its highest member, also when a lower one is the chosen peak.
  const taken = blocked.slice(), labels = [], rest = [];
  const dots = groups.map((g) => [g.x - 7, g.y - 7, g.x + 7, g.y + 7]);
  const fits = (b, self) => b[0] >= 6 && b[1] >= 6 && b[2] <= width - 6 && b[3] <= height - 6 && !taken.some((t) => hits(b, t)) && !dots.some((d, i) => i !== self && hits(b, d));
  const put = (l) => { labels.push(l); taken.push(l.box); };
  // A spread group needs the most room, so it is placed first.
  const queue = groups.map((g, i) => ({ g, i, spread: g.members.length > 1 && open(g.members.map((m) => m.id)) }))
    .sort((a, b) => b.spread - a.spread || (early ? early.has(b.g.members[0].id) - early.has(a.g.members[0].id) : 0) || a.i - b.i);
  for (const { g, i, spread } of queue) {
    const ms = [...g.members].sort((a, b) => a.rank - b.rank);
    const head = ms[0];
    if (labels.length >= max) { rest.push(...ms.map((m) => m.id)); continue; }
    if (spread) {
      const w = Math.max(...ms.map((m) => m.w)), hh = ms.length * rowH;
      const rows = [...ms].sort((a, b) => a.y - b.y || a.rank - b.rank);
      const x0 = Math.min(...ms.map((m) => m.x)), x1 = Math.max(...ms.map((m) => m.x));
      const cy = ms.reduce((s, m) => s + m.y, 0) / ms.length;
      let box = null, left = false;
      for (const dx of [34, 64, 110]) for (const dy of [0, -hh / 3, hh / 3, -hh / 1.6, hh / 1.6]) for (const l of [false, true]) {
        if (box) break;
        const bx = l ? [x0 - dx - w, cy + dy - hh / 2, x0 - dx, cy + dy + hh / 2] : [x1 + dx, cy + dy - hh / 2, x1 + dx + w, cy + dy + hh / 2];
        if (fits(bx, i)) { box = bx; left = l; }
      }
      if (box) {
        rows.forEach((m, k) => {
          const top = box[1] + k * rowH;
          put({ kind: 'row', id: m.id, ids: [m.id], left, box: left ? [box[2] - m.w, top, box[2], top + rowH] : [box[0], top, box[0] + m.w, top + rowH], from: [m.x, m.y] });
        });
        continue;
      }
    }
    // No room to spread the group of the chosen peak: it alone is named, the others stay dots.
    const alone = spread && ms.find((m) => m.id === selectedId);
    if (alone) { rest.push(...ms.filter((m) => m !== alone).map((m) => m.id)); ms.splice(0, ms.length, alone); }
    const w = (alone || head).w + (ms.length > 1 ? plusW : 0);
    const h = plateH, y0 = g.y - h / 2;
    // Beside the dot, then above it on a stem, higher each time, then below.
    const spots = [[g.x + 12, y0], [g.x - 12 - w, y0]];
    for (const up of [16, 50, 86, 122, 158, 194]) for (const s of [0.5, 0.2, 0.8]) spots.push([g.x - w * s, g.y - up - h, true]);
    for (const dn of [14, 48, 82, 116]) for (const s of [0.5, 0.2, 0.8]) spots.push([g.x - w * s, g.y + dn, true]);
    const stemOf = ([, y]) => [g.x - 3, y < g.y ? y + h : g.y + 8, g.x + 3, y < g.y ? g.y - 8 : y];
    const spot = spots.find((sp) => fits([sp[0], sp[1], sp[0] + w, sp[1] + h], i) && (!sp[2] || (stemOf(sp)[1] >= stemOf(sp)[3] || (!taken.some((q) => hits(stemOf(sp), q)) && !dots.some((d, k) => k !== i && hits(stemOf(sp), d))))));
    if (!spot) { rest.push(...ms.map((m) => m.id)); continue; }
    const box = [spot[0], spot[1], spot[0] + w, spot[1] + h];
    if (spot[2]) taken.push([g.x - 3, Math.min(g.y, box[3]), g.x + 3, Math.max(g.y, box[1])]); // nothing is laid over the stem
    put({ kind: ms.length > 1 ? 'group' : 'one', id: (alone || head).id, ids: ms.map((m) => m.id), box, stem: spot[2] ? [g.x, g.y, g.x, spot[1] < g.y ? box[3] : box[1]] : null });
  }
  return { groups, labels, rest };
}
